import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { analyzeLinkedInAI } from "../../services/ai/linkedInAI.service.js";

import { findMissingLinkedInKeywords } from "../../shared/algorithms/keywordMatching.algorithm.js";
import { calculateLinkedInScore } from "../../shared/algorithms/weightedScoring.algorithm.js";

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

export const analyzeLinkedIn = asyncHandler(async (req, res) => {
  const body = z
    .object({
      profileUrl: z.string().url().max(500).optional(),
      headline: z.string().max(500).optional(),
      about: z.string().max(20000).optional(),
      profileText: z.string().max(30000).optional(),
      keywords: z.array(z.string().max(100)).max(200).optional(),
      targetRoleKeywords: z.array(z.string().max(100)).max(200).optional(),
    })
    .strict()
    .parse(req.body);
  const ai = await analyzeLinkedInAI(body);
  const profileText = [body.headline, body.about, body.profileText]
    .filter(Boolean)
    .join(" ");
  const keywords =
    body.keywords || body.targetRoleKeywords || ai.data.keywords || [];
  const algorithmAnalysis = {
    linkedInScore: calculateLinkedInScore(profileText, keywords),
    missingKeywords: findMissingLinkedInKeywords(profileText, keywords),
  };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "LINKEDIN_ANALYSIS",
    credits: CREDIT_COSTS.LINKEDIN_ANALYSIS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const analysis = await prisma.linkedInAnalysis.create({
    data: {
      userId: req.prismaUserId,
      profileUrl: body.profileUrl,
      ...ai.data,
      recruiterVisibilityScore:
        ai.data.recruiterVisibilityScore ?? algorithmAnalysis.linkedInScore,
      suggestions: { ...(ai.data.suggestions || {}), algorithmAnalysis },
    },
  });
  return successResponse(
    res,
    "LinkedIn analyzed",
    { ...analysis, algorithmAnalysis },
    201,
  );
});

export const listLinkedInAnalyses = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "LinkedIn analyses fetched",
    await prisma.linkedInAnalysis.findMany({
      where: userWhere(req),
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const getLinkedInAnalysis = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "LinkedIn analysis fetched",
    await assertOwned("linkedInAnalysis", req.params.id, req.prismaUserId),
  ),
);
