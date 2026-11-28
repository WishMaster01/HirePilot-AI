import prisma from "../../config/prisma.js";
import {
  calculateUserLevel,
  calculateXP,
} from "../../shared/algorithms/gamification.algorithm.js";

export const recalculateUserXp = async (userId) => {
  const activities = await prisma.aICreditUsage.groupBy({
    by: ["featureName"],
    where: { userId, status: "SUCCESS" },
    _count: { _all: true },
  });
  const xp = activities.reduce(
    (total, item) =>
      total + calculateXP({ featureName: item.featureName }) * item._count._all,
    0,
  );
  return prisma.$transaction(async (tx) => {
    const existing = await tx.userXP.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing)
      return tx.userXP.update({
        where: { userId },
        data: { xp, level: calculateUserLevel(xp) },
      });
    try {
      return await tx.userXP.create({
        data: { userId, xp, level: calculateUserLevel(xp) },
      });
    } catch (error) {
      if (error.code !== "P2002") throw error;
      return tx.userXP.update({
        where: { userId },
        data: { xp, level: calculateUserLevel(xp) },
      });
    }
  });
};

export const awardEligibleBadge = async (userId, key) => {
  const badge = await prisma.badge.findUnique({ where: { key } });
  if (!badge)
    throw Object.assign(new Error("Badge not found"), { statusCode: 404 });

  let eligible = false;
  if (key === "first_interview")
    eligible =
      (await prisma.interview.count({
        where: { userId, status: "COMPLETED" },
      })) >= 1;
  if (key === "interview-starter")
    eligible =
      (await prisma.interview.count({
        where: { userId, status: "COMPLETED" },
      })) >= 5;
  if (key === "dsa-builder") {
    const progress = await prisma.dSAProgress.aggregate({
      where: { userId },
      _sum: { solved: true },
    });
    eligible = (progress._sum.solved || 0) >= 25;
  }
  if (key === "resume-ready") {
    const result = await prisma.resumeAnalysis.findFirst({
      where: { resume: { userId }, score: { gte: 85 } },
      select: { id: true },
    });
    eligible = Boolean(result);
  }
  if (key === "weekly-streak")
    eligible =
      (await prisma.userStreak.findFirst({
        where: { userId, type: "practice", count: { gte: 7 } },
        select: { id: true },
      })) !== null;
  if (!eligible)
    throw Object.assign(new Error("Badge requirements have not been met"), {
      statusCode: 403,
    });

  const userBadge = await prisma.userBadge.upsert({
    where: { userId_badgeId: { userId, badgeId: badge.id } },
    update: {},
    create: { userId, badgeId: badge.id },
  });
  return { badge, userBadge };
};
