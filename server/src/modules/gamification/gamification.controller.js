import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import {
  calculateUserLevel,
  calculateXP,
  unlockBadges,
} from "../../shared/algorithms/gamification.algorithm.js";
import { awardEligibleBadge } from "./gamification.service.js";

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

export const gamificationStats = asyncHandler(async (req, res) => {
  const [badges, usage, completedInterviews, solved, bestResume, streak] =
    await Promise.all([
      prisma.userBadge.findMany({
        where: userWhere(req),
        include: { badge: true },
      }),
      prisma.aICreditUsage.groupBy({
        by: ["featureName"],
        where: { ...userWhere(req), status: "SUCCESS" },
        _count: { _all: true },
      }),
      prisma.interview.count({
        where: { userId: req.prismaUserId, status: "COMPLETED" },
      }),
      prisma.dSAProgress.aggregate({
        where: userWhere(req),
        _sum: { solved: true },
      }),
      prisma.resumeAnalysis.aggregate({
        where: { resume: { userId: req.prismaUserId } },
        _max: { score: true },
      }),
      prisma.userStreak.findFirst({
        where: { userId: req.prismaUserId, type: "practice" },
        select: { count: true },
      }),
    ]);
  const activityXP = usage.reduce(
    (total, item) =>
      total + calculateXP({ featureName: item.featureName }) * item._count._all,
    0,
  );
  const badgeXP = badges.reduce((sum, item) => sum + item.badge.xp, 0);
  const xp = badgeXP + activityXP;
  const algorithmAnalysis = {
    unlockedBadgeKeys: unlockBadges({
      interviews: completedInterviews,
      resumeScore: bestResume._max.score || 0,
      dsaSolved: solved._sum.solved || 0,
      streak: streak?.count || 0,
    }),
  };
  return successResponse(res, "Gamification stats fetched", {
    xp,
    level: calculateUserLevel(xp),
    badges,
    algorithmAnalysis,
  });
});

export const listBadges = asyncHandler(async (req, res) =>
  successResponse(res, "Badges fetched", await prisma.badge.findMany()),
);

export const awardBadge = asyncHandler(async (req, res) => {
  const { key } = z
    .object({ key: z.string().min(1).max(80) })
    .strict()
    .parse(req.body);
  return successResponse(
    res,
    "Badge awarded",
    await awardEligibleBadge(req.prismaUserId, key),
  );
});
