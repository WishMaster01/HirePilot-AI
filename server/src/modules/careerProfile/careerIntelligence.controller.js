import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import {
  completeCareerAction,
  getCareerActions,
  getCareerProgress,
  loadCareerIntelligence,
  recalculateCareerIntelligence,
} from "./careerIntelligence.service.js";

const timelineQuery = z
  .object({ limit: z.coerce.number().int().min(1).max(100).default(50) })
  .strict();
const actionQuery = z
  .object({
    status: z
      .enum(["ACTIVE", "COMPLETED", "DISMISSED", "ALL"])
      .default("ACTIVE"),
  })
  .strict();

export const getCareerIntelligenceHandler = asyncHandler(async (req, res) => {
  const intelligence = await loadCareerIntelligence(prisma, req.prismaUserId);
  const persistedActions = await getCareerActions(
    prisma,
    req.prismaUserId,
    "ACTIVE",
  );
  return successResponse(res, "Career intelligence fetched", {
    ...intelligence,
    actions: persistedActions.length ? persistedActions : intelligence.actions,
  });
});

export const getCareerDashboardHandler = asyncHandler(async (req, res) => {
  const intelligence = await recalculateCareerIntelligence(
    prisma,
    req.prismaUserId,
  );
  const dimensions = Object.fromEntries(
    intelligence.readiness.dimensions.map((item) => [
      item.key,
      {
        ...item,
        nextAction:
          intelligence.actions.find(
            (action) =>
              action.targetModule === item.key ||
              (item.key === "technicalSkills" &&
                action.targetModule === "career"),
          )?.title || `Review ${item.title.toLowerCase()} evidence`,
        recommendation: item.weaknesses[0] || item.explanation,
      },
    ]),
  );
  const applications = intelligence.data.placements;
  const denominator = applications.length;
  const advanced = applications.filter((item) =>
    ["INTERVIEW", "TECHNICAL", "HR", "OFFER"].includes(item.status),
  ).length;
  return successResponse(res, "Career intelligence fetched", {
    data: {
      ...intelligence.data,
      placementMetrics: {
        applications: denominator,
        interviewConversion: denominator
          ? Math.round((advanced / denominator) * 100)
          : null,
        offerRate: denominator
          ? Math.round(
              (applications.filter((item) => item.status === "OFFER").length /
                denominator) *
                100,
            )
          : null,
        responseRate: denominator
          ? Math.round(
              (applications.filter((item) => item.status !== "APPLIED").length /
                denominator) *
                100,
            )
          : null,
        rejectionRate: denominator
          ? Math.round(
              (applications.filter((item) => item.status === "REJECTED")
                .length /
                denominator) *
                100,
            )
          : null,
        source: "ALGORITHMIC",
      },
    },
    dna: intelligence.dna,
    readiness: {
      score: intelligence.readiness.score,
      confidence: intelligence.readiness.confidence,
      source: "HYBRID",
      explanation: intelligence.readiness.explanation,
    },
    dimensions,
    targetRoleAnalysis: intelligence.targetRoleAnalysis,
    risks: intelligence.risks,
    opportunities: intelligence.opportunities,
    placementPatterns: intelligence.placementPatterns,
    nextBestAction: intelligence.actions[0] || null,
  });
});

export const getCareerReadinessHandler = asyncHandler(async (req, res) => {
  const { readiness, sourceFingerprint, generatedAt } =
    await loadCareerIntelligence(prisma, req.prismaUserId);
  return successResponse(res, "Career readiness fetched", {
    ...readiness,
    sourceFingerprint,
    generatedAt,
  });
});

export const getCareerSkillGapsHandler = asyncHandler(async (req, res) => {
  const { targetRoleAnalysis, sourceFingerprint, generatedAt } =
    await loadCareerIntelligence(prisma, req.prismaUserId);
  return successResponse(res, "Career skill gaps fetched", {
    ...targetRoleAnalysis,
    sourceFingerprint,
    generatedAt,
  });
});

export const getCareerActionsHandler = asyncHandler(async (req, res) => {
  const { status } = actionQuery.parse(req.query);
  const actions = await getCareerActions(
    prisma,
    req.prismaUserId,
    status === "ALL" ? null : status,
  );
  return successResponse(res, "Career actions fetched", actions);
});

export const getCareerProgressHandler = asyncHandler(async (req, res) => {
  const { limit } = timelineQuery.parse(req.query);
  const progress = await getCareerProgress(prisma, req.prismaUserId, limit);
  const [latest, previous] = progress.snapshots.slice(-2);
  const numericScore = (dimension) =>
    dimension &&
    typeof dimension === "object" &&
    Number.isFinite(dimension.score)
      ? dimension.score
      : null;
  const dimensionChanges = [];
  const previousDimensions = Array.isArray(previous?.dimensions?.items)
    ? previous.dimensions.items
    : Object.entries(previous?.dimensions?.items || {}).map(([key, item]) => ({
        key,
        ...item,
      }));
  const latestDimensions = Array.isArray(latest?.dimensions?.items)
    ? latest.dimensions.items
    : Object.entries(latest?.dimensions?.items || {}).map(([key, item]) => ({
        key,
        ...item,
      }));
  for (const item of latestDimensions) {
    const before = numericScore(
      previousDimensions.find((value) => value.key === item.key),
    );
    const after = numericScore(item);
    if (before !== null && after !== null)
      dimensionChanges.push({
        key: item.key,
        before,
        after,
        change: after - before,
      });
  }
  return successResponse(res, "Career progress fetched", {
    ...progress,
    dimensionChanges,
  });
});

export const getCareerTimelineHandler = asyncHandler(async (req, res) => {
  const { limit } = timelineQuery.parse(req.query);
  const events = await prisma.careerEvent.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return successResponse(res, "Career timeline fetched", events);
});

export const getCareerMilestonesHandler = asyncHandler(async (req, res) => {
  const { limit } = timelineQuery.parse(req.query);
  const milestones = await prisma.careerMilestone.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { achievedAt: "desc" },
    take: limit,
  });
  return successResponse(res, "Career milestones fetched", milestones);
});

export const recalculateCareerHandler = asyncHandler(async (req, res) => {
  const result = await recalculateCareerIntelligence(prisma, req.prismaUserId);
  return successResponse(
    res,
    "Career intelligence recalculated from saved evidence",
    {
      ...result,
      persistedActions: result.persistedActions,
    },
  );
});

export const completeCareerActionHandler = asyncHandler(async (req, res) => {
  const params = z
    .object({ id: z.string().min(1).max(128) })
    .strict()
    .parse(req.params);
  const result = await completeCareerAction(
    prisma,
    req.prismaUserId,
    params.id,
  );
  return successResponse(res, "Career action completed", result);
});
