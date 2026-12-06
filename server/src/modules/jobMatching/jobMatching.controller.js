import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { analyzeJobMatchAI } from "../../services/ai/jobMatchAI.service.js";

import { rankJobsForUser } from "../../shared/algorithms/ranking.algorithm.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";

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

export const analyzeJobMatches = asyncHandler(async (req, res) => {
  const body = z
    .object({
      resumeText: z.string().max(100000).optional(),
      targetRoles: z.array(z.string().max(160)).max(30).optional(),
      jobs: z
        .array(
          z
            .object({
              title: z.string().trim().min(1).max(160).optional(),
              role: z.string().trim().min(1).max(160).optional(),
              company: z.string().max(160).optional(),
              description: z.string().max(30000).optional(),
              experience: z.string().max(1000).optional(),
              skills: z.array(z.string().max(100)).max(100).optional(),
              requiredSkills: z.array(z.string().max(100)).max(100).optional(),
            })
            .passthrough()
            .refine((job) => Boolean(job.title || job.role)),
        )
        .max(100)
        .optional(),
      resumeId: z.string().optional(),
    })
    .strict()
    .parse(req.body);
  const [profile, savedSkills, resume] = await Promise.all([
    prisma.careerProfile.findUnique({
      where: { userId: req.prismaUserId },
      include: {
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 10,
        },
      },
    }),
    prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: { name: true, level: true },
    }),
    body.resumeId
      ? prisma.resume.findFirst({
          where: { id: body.resumeId, userId: req.prismaUserId },
        })
      : prisma.resume.findFirst({
          where: { userId: req.prismaUserId },
          orderBy: { updatedAt: "desc" },
        }),
  ]);
  const primaryTargetRole =
    profile?.targetRoles?.find((item) => item.isPrimary) ||
    profile?.targetRoles?.[0] ||
    null;
  if (body.resumeId && !resume)
    throw Object.assign(new Error("Resume not found"), { statusCode: 404 });
  const careerDNA = {
    education: profile?.education,
    experience: profile?.experience,
    projects: profile?.projects || [],
    interests:
      profile?.targetRoles?.map((item) => item.roleTitle) ||
      profile?.interests ||
      [],
    skills: [
      ...new Set([
        ...(profile?.techStack || []),
        ...savedSkills.map((skill) => skill.name),
      ]),
    ],
  };
  const resumeText = resume?.content || body.resumeText;
  const targetRoles = body.targetRoles?.length
    ? body.targetRoles
    : primaryTargetRole
      ? [primaryTargetRole.roleTitle]
      : profile?.interests || [];
  careerDNA.targetRole = primaryTargetRole
    ? {
        roleTitle: primaryTargetRole.roleTitle,
        seniority: primaryTargetRole.seniority,
        requiredSkills: primaryTargetRole.requiredSkills,
        preferredTechnologies: primaryTargetRole.preferredTechnologies,
        locations: primaryTargetRole.locations,
        targetCompanies: primaryTargetRole.targetCompanies,
        employmentType: primaryTargetRole.employmentType,
      }
    : null;
  careerDNA.interests = targetRoles;
  const ai = await analyzeJobMatchAI({
    resumeText,
    targetRoles,
    jobs: body.jobs,
    userProfile: careerDNA,
  });
  const algorithmMatches = rankJobsForUser(
    careerDNA,
    body.jobs?.length ? body.jobs : ai.data.matches || [],
  );
  if (
    !algorithmMatches.length ||
    algorithmMatches.every((match) => match.matchScore === null)
  )
    throw Object.assign(
      new Error(
        "Add saved career skills, project details, target roles, or job skills so an evidence-based match can be calculated.",
      ),
      { statusCode: 400 },
    );
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "JOB_MATCH_ANALYZE",
    credits: CREDIT_COSTS.JOB_MATCH_ANALYZE,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const matches = await prisma.$transaction(
    (algorithmMatches.length ? algorithmMatches : ai.data.matches || []).map(
      (match) => {
        const explanation = (ai.data.matches || []).find(
          (item) =>
            (item.role || item.title || "").toLowerCase() ===
            (match.role || match.title || "").toLowerCase(),
        );
        return prisma.jobMatch.create({
          data: {
            userId: req.prismaUserId,
            resumeId: resume?.id,
            role: match.role || match.title || "Recommended Role",
            company: match.company,
            jobType: match.jobType,
            matchPercentage: match.matchScore,
            extractedSkills: match.matchedSkills || match.extractedSkills || [],
            missingSkills: match.missingSkills || [],
            suggestions: {
              ...(match.suggestions || {}),
              aiExplanation:
                explanation?.suggestions?.reason || explanation?.reason || null,
              source: explanation ? "HYBRID" : "ALGORITHMIC",
            },
            sourcePayload: {
              targetRoles,
              careerDNA,
              resumeId: resume?.id,
              algorithmAnalysis: { rankedMatches: algorithmMatches },
            },
          },
        });
      },
    ),
  );
  return successResponse(res, "Job matches analyzed", {
    matches,
    algorithmAnalysis: { rankedMatches: algorithmMatches },
  });
});

export const listJobMatches = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [matches, total] = await Promise.all([
    prisma.jobMatch.findMany({
      where: userWhere(req),
      select: {
        id: true,
        role: true,
        company: true,
        jobType: true,
        matchPercentage: true,
        extractedSkills: true,
        missingSkills: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.jobMatch.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(res, "Job matches fetched", matches, total, page);
});

export const getJobMatch = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Job match fetched",
    await assertOwned("jobMatch", req.params.id, req.prismaUserId),
  ),
);

export const deleteJobMatch = asyncHandler(async (req, res) => {
  const result = await prisma.jobMatch.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Job match not found"), { statusCode: 404 });
  return successResponse(res, "Job match deleted");
});
