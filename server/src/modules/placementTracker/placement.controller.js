import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { generatePlacementReportAI } from "../../services/ai/placementAI.service.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";
import { recalculateCareerIntelligence } from "../careerProfile/careerIntelligence.service.js";

import {
  calculateApplicationStats,
  calculateSuccessProbability,
  detectWeakPlacementStage,
  generateWeeklyProgressMetrics,
} from "../../shared/algorithms/placementAnalytics.algorithm.js";

const idSchema = z.object({ id: z.string().min(1) });
const parse = (schema, value) => schema.parse(value);
const userWhere = (req) => ({ userId: req.prismaUserId });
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

export const createPlacement = asyncHandler(async (req, res) => {
  const body = z
    .object({
      company: z.string().trim().min(1).max(160),
      role: z.string().trim().min(1).max(160),
      status: z
        .enum([
          "APPLIED",
          "ASSESSMENT",
          "OA_SCHEDULED",
          "OA_CLEARED",
          "TECHNICAL",
          "HR",
          "INTERVIEW",
          "OFFER",
          "REJECTED",
        ])
        .default("APPLIED"),
      notes: z.string().max(10000).optional(),
    })
    .strict()
    .parse(req.body);
  const placement = await prisma.placementApplication.create({
    data: { ...body, userId: req.prismaUserId },
  });
  await recalculateCareerIntelligence(prisma, req.prismaUserId);
  return successResponse(res, "Placement saved", placement, 201);
});

export const listPlacements = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [placements, total] = await Promise.all([
    prisma.placementApplication.findMany({
      where: userWhere(req),
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.placementApplication.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(res, "Placements fetched", placements, total, page);
});

export const getPlacement = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Placement fetched",
    await assertOwned("placementApplication", req.params.id, req.prismaUserId),
  ),
);

export const updatePlacement = asyncHandler(async (req, res) => {
  await assertOwned("placementApplication", req.params.id, req.prismaUserId);
  const data = z
    .object({
      company: z.string().trim().min(1).max(160).optional(),
      role: z.string().trim().min(1).max(160).optional(),
      status: z
        .enum([
          "APPLIED",
          "ASSESSMENT",
          "OA_SCHEDULED",
          "OA_CLEARED",
          "TECHNICAL",
          "HR",
          "INTERVIEW",
          "OFFER",
          "REJECTED",
        ])
        .optional(),
      oaResult: z.string().max(1000).optional(),
      interviewRounds: z
        .array(z.record(z.string(), z.unknown()))
        .max(30)
        .optional(),
      notes: z.string().max(10000).optional(),
    })
    .strict()
    .parse(req.body);
  await prisma.placementApplication.updateMany({
    where: { id: req.params.id, userId: req.prismaUserId },
    data,
  });
  await recalculateCareerIntelligence(prisma, req.prismaUserId);
  return successResponse(
    res,
    "Placement updated",
    await assertOwned("placementApplication", req.params.id, req.prismaUserId),
  );
});

export const deletePlacement = asyncHandler(async (req, res) => {
  const result = await prisma.placementApplication.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Placement not found"), { statusCode: 404 });
  return successResponse(res, "Placement deleted");
});

export const placementReport = asyncHandler(async (req, res) => {
  const applications = await prisma.placementApplication.findMany({
    where: userWhere(req),
  });
  const algorithmAnalysis = {
    stats: calculateApplicationStats(applications),
    offerRate: calculateSuccessProbability(applications),
    weakStage: detectWeakPlacementStage(applications),
    weeklyProgress: generateWeeklyProgressMetrics(applications),
  };
  const ai = await generatePlacementReportAI({
    applications,
    algorithmAnalysis,
  });
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "PLACEMENT_REPORT",
    credits: CREDIT_COSTS.PLACEMENT_REPORT,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  return successResponse(res, "Placement report generated", {
    aiAnalysis: ai.data,
    algorithmAnalysis,
  });
});
