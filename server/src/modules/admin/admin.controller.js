import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import {
  aggregateAIUsageByFeature,
  aggregateUsersByPlan,
  calculateDashboardKPIs,
  calculateRevenueMetrics,
  detectAbnormalAIUsage,
} from "../../shared/algorithms/adminAnalytics.algorithm.js";
import { adminRoleSchema } from "./admin.validator.js";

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

export const adminUsers = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Users fetched",
    await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        credits: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { plan: true, status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const adminAnalytics = asyncHandler(async (req, res) => {
  const [
    userCount,
    interviews,
    resumes,
    aiRequests,
    revenue,
    subscriptions,
    users,
    payments,
    aiUsage,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.interview.count(),
    prisma.resumeAnalysis.count(),
    prisma.aICreditUsage.count(),
    prisma.payment.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true },
    }),
    prisma.subscription.groupBy({ by: ["plan"], _count: true }),
    prisma.user.findMany({
      select: {
        id: true,
        role: true,
        createdAt: true,
        credits: true,
        subscriptions: { select: { plan: true, status: true } },
        interviews: { select: { status: true } },
      },
    }),
    prisma.payment.findMany({
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.aICreditUsage.findMany({
      select: {
        userId: true,
        featureName: true,
        creditsConsumed: true,
        status: true,
        createdAt: true,
        tokensUsed: true,
      },
    }),
  ]);
  const algorithmAnalysis = {
    usersByPlan: aggregateUsersByPlan(users),
    aiUsageByFeature: aggregateAIUsageByFeature(aiUsage),
    revenueMetrics: calculateRevenueMetrics(payments),
    abnormalAIUsage: detectAbnormalAIUsage(aiUsage),
    kpis: calculateDashboardKPIs({ users, payments, aiUsage, subscriptions }),
  };
  return successResponse(res, "Analytics fetched", {
    users: userCount,
    interviews,
    resumesAnalyzed: resumes,
    aiRequests,
    revenue: revenue._sum.amount || 0,
    subscriptions,
    algorithmAnalysis,
  });
});

export const adminInterviews = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Admin interviews fetched",
    await prisma.interview.findMany({
      include: {
        user: { select: { id: true, name: true, email: true } },
        feedback: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const adminReports = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Admin reports fetched",
    await prisma.aICreditUsage.findMany({
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const adminUpdateUserRole = asyncHandler(async (req, res) => {
  const { id } = idSchema.parse(req.params);
  if (id === req.prismaUserId)
    throw Object.assign(
      new Error("You cannot change your own administrator role."),
      { statusCode: 400 },
    );
  const { role } = adminRoleSchema.parse(req.body);
  const updated = await prisma.user.update({ where: { id }, data: { role } });
  const { passwordHash, ...safeUser } = updated;
  return successResponse(res, "User role updated", safeUser);
});

export const adminDeleteUser = asyncHandler(async (req, res) => {
  const { id } = idSchema.parse(req.params);
  await prisma.user.delete({ where: { id } });
  return successResponse(res, "User deleted");
});
