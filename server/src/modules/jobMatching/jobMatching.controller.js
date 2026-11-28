import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { analyzeJobMatchAI } from "../../services/ai/jobMatchAI.service.js";

import { rankJobsForUser } from "../../shared/algorithms/ranking.algorithm.js";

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
      userProfile: z.record(z.string(), z.unknown()).optional(),
      profile: z.record(z.string(), z.unknown()).optional(),
      jobs: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
      resumeId: z.string().optional(),
    })
    .strict()
    .parse(req.body);
  if (
    body.resumeId &&
    !(await prisma.resume.findFirst({
      where: { id: body.resumeId, userId: req.prismaUserId },
      select: { id: true },
    }))
  )
    throw Object.assign(new Error("Resume not found"), { statusCode: 404 });
  const ai = await analyzeJobMatchAI(body);
  const algorithmMatches = rankJobsForUser(
    body.userProfile || body.profile || {},
    body.jobs || ai.data.matches || [],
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
      (match) =>
        prisma.jobMatch.create({
          data: {
            userId: req.prismaUserId,
            resumeId: body.resumeId,
            role: match.role || match.title || "Recommended Role",
            company: match.company,
            jobType: match.jobType,
            matchPercentage: match.matchPercentage || match.matchScore || 0,
            extractedSkills: match.extractedSkills || [],
            missingSkills: match.missingSkills || [],
            suggestions: match.suggestions || {},
            sourcePayload: {
              ...body,
              algorithmAnalysis: { rankedMatches: algorithmMatches },
            },
          },
        }),
    ),
  );
  return successResponse(res, "Job matches analyzed", {
    matches,
    algorithmAnalysis: { rankedMatches: algorithmMatches },
  });
});

export const listJobMatches = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Job matches fetched",
    await prisma.jobMatch.findMany({
      where: userWhere(req),
      orderBy: { createdAt: "desc" },
    }),
  ),
);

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
