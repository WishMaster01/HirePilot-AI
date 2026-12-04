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
  const [profile, skills] = await Promise.all([
    prisma.careerProfile.findUnique({ where: { userId: req.prismaUserId } }),
    prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: { name: true },
    }),
  ]);
  const knownSkills = [
    ...new Set([
      ...(body.knownSkills || []),
      ...(profile?.techStack || []),
      ...skills.map((item) => item.name),
    ]),
  ];
  const role = body.role || profile?.interests?.[0];
  if (!role)
    throw Object.assign(
      new Error(
        "Add a target role to Career Profile before generating a roadmap.",
      ),
      { statusCode: 400 },
    );
  const ai = await generateRoadmapAI({
    ...body,
    role,
    knownSkills,
    requiredSkills: body.requiredSkills || profile?.interests || [],
  });
  const skillGraph = buildSkillGraph(body.skillsWithPrerequisites || []);
  const orderedSkills = topologicalSortSkills(skillGraph);
  const algorithmAnalysis = generateLearningPath(
    role,
    knownSkills,
    orderedSkills.length ? orderedSkills : body.requiredSkills || [],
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
  await assertOwned("roadmap", req.params.id, req.prismaUserId);
  const body = parse(
    z.object({ progress: z.coerce.number().int().min(0).max(100) }).strict(),
    req.body,
  );
  await prisma.roadmap.updateMany({
    where: { id: req.params.id, userId: req.prismaUserId },
    data: body,
  });
  return successResponse(
    res,
    "Roadmap progress updated",
    await assertOwned("roadmap", req.params.id, req.prismaUserId, {
      steps: true,
    }),
  );
});

export const deleteRoadmap = asyncHandler(async (req, res) => {
  const result = await prisma.roadmap.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Roadmap not found"), { statusCode: 404 });
  return successResponse(res, "Roadmap deleted");
});
