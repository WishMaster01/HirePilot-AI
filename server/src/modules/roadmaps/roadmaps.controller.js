import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { generateRoadmapAI } from "../../services/ai/roadmapAI.service.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";

import {
  buildSkillGraph,
  generateLearningPath,
  topologicalSortSkills,
} from "../../shared/algorithms/roadmapGraph.algorithm.js";
import { recordCareerSkillEvidence } from "../careerProfile/careerDNA.service.js";

const idSchema = z.object({ id: z.string().min(1) });
const parse = (schema, value) => schema.parse(value);
const userWhere = (req) => ({ userId: req.prismaUserId });
const normalizePlacementStatus = (status = "APPLIED") =>
  String(status).toUpperCase().replaceAll(" ", "_");

const assertOwned = async (model, id, userId, include) => {
  const record = await prisma[model].findFirst({
    where: { id, userId },
    include,
  });
  if (!record) {
    const error = new Error("Resource not found");
    error.statusCode = 404;
    throw error;
  }
  return record;
};

export const generateRoadmap = asyncHandler(async (req, res) => {
  const body = z
    .object({
      role: z.string().trim().min(1).max(160).optional(),
      timeline: z.string().max(80).optional(),
      skillsWithPrerequisites: z
        .array(
          z
            .object({
              name: z.string().min(1).optional(),
              skill: z.string().min(1).optional(),
              prerequisites: z.array(z.string()).optional(),
            })
            .passthrough()
            .refine((skill) => Boolean(skill.name || skill.skill)),
        )
        .max(200)
        .optional(),
      knownSkills: z.array(z.string().max(100)).max(200).optional(),
      requiredSkills: z.array(z.string().max(100)).max(200).optional(),
    })
    .strict()
    .refine(
      (value) => value.role || value.requiredSkills?.length,
      "A target role or required skills are needed.",
    )
    .parse(req.body);
  const [
    profile,
    skills,
    interviews,
    dsaAssessments,
    previousRoadmaps,
    projects,
  ] = await Promise.all([
    prisma.careerProfile.findUnique({
      where: { userId: req.prismaUserId },
      include: {
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 10,
        },
        goals: {
          where: { status: "ACTIVE" },
          orderBy: { updatedAt: "desc" },
          take: 5,
        },
      },
    }),
    prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: {
        name: true,
        level: true,
        confidenceLevel: true,
        evidence: {
          select: { sourceType: true, origin: true, metadata: true },
          take: 30,
        },
      },
    }),
    prisma.interview.findMany({
      where: { userId: req.prismaUserId },
      select: {
        role: true,
        feedback: {
          select: { feedback: true, raw: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.dSAAssessment.findMany({
      where: { userId: req.prismaUserId },
      select: { topic: true, score: true, weaknesses: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.roadmap.findMany({
      where: { userId: req.prismaUserId },
      select: {
        role: true,
        progress: true,
        steps: {
          select: { title: true, skills: true, completed: true },
          orderBy: { order: "asc" },
          take: 30,
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 3,
    }),
    prisma.projectAnalysis.findMany({
      where: { userId: req.prismaUserId },
      select: {
        githubUrl: true,
        projectScore: true,
        resumeValueScore: true,
        architectureReview: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 3,
    }),
  ]);
  const knownSkills = [
    ...new Set([
      ...(profile?.techStack || []),
      ...skills
        .filter(
          (item) =>
            item.level ||
            item.evidence.some(
              (evidence) =>
                evidence.origin === "USER_PROVIDED" &&
                evidence.metadata?.evidenceKind !== "LEARNING_ACTIVITY",
            ),
        )
        .map((item) => item.name),
    ]),
  ];
  const primaryRole =
    profile?.targetRoles?.find((item) => item.isPrimary) ||
    profile?.targetRoles?.[0] ||
    null;
  const role = body.role || primaryRole?.roleTitle || profile?.interests?.[0];
  if (!role)
    throw Object.assign(
      new Error(
        "Add a target role to Career Profile before generating a roadmap.",
      ),
      { statusCode: 400 },
    );
  const requiredSkills = body.requiredSkills || [
    ...(primaryRole?.requiredSkills || []),
    ...(primaryRole?.preferredTechnologies || []),
  ];
  const careerContext = {
    targetRole: primaryRole
      ? {
          title: primaryRole.roleTitle,
          seniority: primaryRole.seniority,
          requiredSkills: primaryRole.requiredSkills,
          preferredTechnologies: primaryRole.preferredTechnologies,
        }
      : { title: role },
    skills: skills.map(({ name, level, confidenceLevel, evidence }) => ({
      name,
      level,
      confidence: confidenceLevel,
      evidenceSources: [...new Set(evidence.map((item) => item.sourceType))],
    })),
    completedLearning: previousRoadmaps
      .flatMap((roadmap) =>
        roadmap.steps
          .filter((step) => step.completed)
          .map((step) => ({
            role: roadmap.role,
            step: step.title,
            skills: step.skills,
          })),
      )
      .slice(0, 12),
    skillGaps: requiredSkills.map((name) => ({
      skill: name,
      currentLevel:
        skills.find((item) => item.name.toLowerCase() === name.toLowerCase())
          ?.level || "UNVERIFIED",
    })),
    interviewWeaknesses: interviews
      .flatMap((item) => {
        const raw = item.feedback?.[0]?.raw;
        const statements = [
          ...(Array.isArray(raw?.weaknesses) ? raw.weaknesses : []),
          ...(Array.isArray(raw?.areasToImprove) ? raw.areasToImprove : []),
          ...(Array.isArray(raw?.improvementTips) ? raw.improvementTips : []),
        ]
          .filter((value) => typeof value === "string")
          .slice(0, 5);
        if (!statements.length && item.feedback?.[0]?.feedback)
          statements.push(item.feedback[0].feedback.slice(0, 500));
        return statements.map((weakness) => ({ role: item.role, weakness }));
      })
      .slice(0, 10),
    dsaPerformance: dsaAssessments
      .slice(0, 8)
      .map(({ topic, score, weaknesses }) => ({ topic, score, weaknesses })),
    projects: projects.map((project) => ({
      githubUrl: project.githubUrl,
      projectScore: project.projectScore,
      resumeValueScore: project.resumeValueScore,
      architectureScore:
        project.architectureReview?.algorithmAnalysis?.architectureScore,
      securityFindings: (
        project.architectureReview?.algorithmAnalysis?.securityFindings || []
      ).slice(0, 5),
      strengths: (
        project.architectureReview?.aiAnalysis?.strengths || []
      ).slice(0, 5),
      weaknesses: (
        project.architectureReview?.aiAnalysis?.weaknesses || []
      ).slice(0, 5),
    })),
    goals: (profile?.goals || []).map(({ title, description }) => ({
      title,
      description,
    })),
  };
  const ai = await generateRoadmapAI({
    ...body,
    role,
    knownSkills,
    currentSkills: skills.map(({ name, level, confidenceLevel }) => ({
      name,
      level,
      confidence: confidenceLevel,
    })),
    experienceLevel: profile?.experienceLevel,
    careerContext,
    requiredSkills,
  });
  const skillGraph = buildSkillGraph(body.skillsWithPrerequisites || []);
  const orderedSkills = topologicalSortSkills(skillGraph);
  const algorithmAnalysis = generateLearningPath(
    role,
    knownSkills,
    orderedSkills.length ? orderedSkills : requiredSkills,
  );
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "ROADMAP_GENERATE",
    credits: CREDIT_COSTS.ROADMAP_GENERATE,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const roadmap = await prisma.roadmap.create({
    data: {
      userId: req.prismaUserId,
      role: ai.data.role || role,
      summary: ai.data.summary,
      timeline: ai.data.timeline || algorithmAnalysis.learningPath.join(" -> "),
      steps: { create: (ai.data.steps || []).map((step) => ({ ...step })) },
    },
    include: { steps: true },
  });
  return successResponse(
    res,
    "Roadmap generated",
    { ...roadmap, algorithmAnalysis },
    201,
  );
});

export const listRoadmaps = asyncHandler(async (req, res) => {
  const page = getPagination(req.query, {
    defaultPageSize: 20,
    maxPageSize: 30,
  });
  const [roadmaps, total] = await Promise.all([
    prisma.roadmap.findMany({
      where: userWhere(req),
      select: {
        id: true,
        role: true,
        summary: true,
        timeline: true,
        progress: true,
        createdAt: true,
        updatedAt: true,
        steps: {
          select: {
            id: true,
            title: true,
            order: true,
            completed: true,
            updatedAt: true,
          },
          orderBy: { order: "asc" },
          take: 50,
        },
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.roadmap.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(res, "Roadmaps fetched", roadmaps, total, page);
});

export const getRoadmap = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Roadmap fetched",
    await assertOwned("roadmap", req.params.id, req.prismaUserId, {
      steps: true,
    }),
  ),
);

export const updateRoadmapProgress = asyncHandler(async (req, res) => {
  parse(
    z.object({ progress: z.coerce.number().int().min(0).max(100) }).strict(),
    req.body,
  );
  const roadmap = await assertOwned(
    "roadmap",
    req.params.id,
    req.prismaUserId,
    { steps: true },
  );
  const progress = roadmap.steps.length
    ? Math.round(
        (roadmap.steps.filter((step) => step.completed).length /
          roadmap.steps.length) *
          100,
      )
    : 0;
  await prisma.roadmap.updateMany({
    where: { id: roadmap.id, userId: req.prismaUserId },
    data: { progress },
  });
  return successResponse(
    res,
    "Roadmap progress updated",
    await assertOwned("roadmap", req.params.id, req.prismaUserId, {
      steps: true,
    }),
  );
});

export const updateRoadmapStep = asyncHandler(async (req, res) => {
  const params = z
    .object({ id: z.string().min(1), stepId: z.string().min(1) })
    .strict()
    .parse(req.params);
  const { completed } = z
    .object({ completed: z.boolean() })
    .strict()
    .parse(req.body);
  const result = await prisma.$transaction(
    async (tx) => {
      const step = await tx.roadmapStep.findFirst({
        where: {
          id: params.stepId,
          roadmapId: params.id,
          roadmap: { userId: req.prismaUserId },
        },
        include: { roadmap: { select: { id: true, role: true } } },
      });
      if (!step)
        throw Object.assign(new Error("Roadmap step not found"), {
          statusCode: 404,
        });
      const updatedStep =
        step.completed === completed
          ? step
          : await tx.roadmapStep.update({
              where: { id: step.id },
              data: { completed },
            });
      const steps = await tx.roadmapStep.findMany({
        where: { roadmapId: step.roadmapId },
        select: { id: true, completed: true },
      });
      const progress = steps.length
        ? Math.round(
            (steps.filter((item) => item.completed).length / steps.length) *
              100,
          )
        : 0;
      await tx.roadmap.updateMany({
        where: { id: step.roadmapId, userId: req.prismaUserId },
        data: { progress },
      });
      if (completed && !step.completed) {
        for (const skillName of [
          ...new Set([...step.skills, ...step.technologies]),
        ]) {
          await recordCareerSkillEvidence(tx, {
            userId: req.prismaUserId,
            skillName,
            category: "LEARNING",
            sourceType: "USER_PROFILE",
            sourceId: step.id,
            origin: "USER_PROVIDED",
            claim: `User marked roadmap learning step “${step.title}” complete; this records learning activity, not proficiency.`,
            qualityScore: 45,
            sourceUpdatedAt: updatedStep.updatedAt,
            metadata: {
              roadmapId: step.roadmapId,
              role: step.roadmap.role,
              evidenceKind: "LEARNING_ACTIVITY",
            },
          });
        }
        await tx.careerEvent.createMany({
          data: [
            {
              userId: req.prismaUserId,
              eventType: "ROADMAP_STEP_COMPLETED",
              sourceType: "RoadmapStep",
              sourceId: step.id,
              dedupeKey: `ROADMAP_STEP_COMPLETED:RoadmapStep:${step.id}:${updatedStep.updatedAt.toISOString()}`,
              metadata: {
                roadmapId: step.roadmapId,
                role: step.roadmap.role,
                title: step.title,
              },
            },
          ],
          skipDuplicates: true,
        });
      }
      const roadmap = await tx.roadmap.findFirst({
        where: { id: step.roadmapId, userId: req.prismaUserId },
        include: { steps: { orderBy: { order: "asc" } } },
      });
      return { roadmap, updatedStep };
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Roadmap step updated", result);
});

export const deleteRoadmap = asyncHandler(async (req, res) => {
  const result = await prisma.roadmap.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Roadmap not found"), { statusCode: 404 });
  return successResponse(res, "Roadmap deleted");
});
