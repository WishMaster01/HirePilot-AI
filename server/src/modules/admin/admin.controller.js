import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { getPagination, paginatedResponse } from "../../shared/pagination.js";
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

export const adminUsers = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [users, total] = await Promise.all([
    prisma.user.findMany({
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
      skip: page.skip,
      take: page.take,
    }),
    prisma.user.count(),
  ]);
  return paginatedResponse(res, "Users fetched", users, total, page);
});

export const adminAnalytics = asyncHandler(async (req, res) => {
  const [
    userCount,
    interviews,
    resumes,
    aiRequests,
    revenue,
    subscriptions,
    activeSubscriptions,
    usersByPlanRows,
    aiUsageByFeatureRows,
    creditsByUser,
    aiLatencyRows,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.interview.count(),
    prisma.resumeAnalysis.count(),
    prisma.aICreditUsage.count(),
    prisma.payment.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true },
      _avg: { amount: true },
      _count: { _all: true },
    }),
    prisma.subscription.groupBy({ by: ["plan"], _count: true }),
    prisma.subscription.count({ where: { status: "ACTIVE" } }),
    prisma.$queryRaw`
      WITH latest_subscriptions AS (
        SELECT DISTINCT ON ("userId") "userId", "plan"
        FROM "Subscription"
        ORDER BY "userId", "createdAt" DESC, "id" DESC
      )
      SELECT COALESCE(latest_subscriptions."plan"::text, 'FREE') AS plan,
        COUNT("User"."id")::int AS count
      FROM "User"
      LEFT JOIN latest_subscriptions ON latest_subscriptions."userId" = "User"."id"
      GROUP BY 1
    `,
    prisma.aICreditUsage.groupBy({
      by: ["featureName"],
      _count: { _all: true },
      _sum: { creditsConsumed: true, tokensUsed: true },
    }),
    prisma.aICreditUsage.groupBy({
      by: ["userId"],
      _sum: { creditsConsumed: true },
    }),
    prisma.$queryRaw`
      SELECT "featureName", "latencyMs", "status"
      FROM (
        SELECT "featureName", "latencyMs", "status",
          ROW_NUMBER() OVER (PARTITION BY "featureName" ORDER BY "createdAt" DESC) AS row_num
        FROM "AICreditUsage"
        WHERE "latencyMs" IS NOT NULL
      ) latest
      WHERE row_num <= 1000
    `,
  ]);
  const userCreditTotals = creditsByUser.map((item) => ({
    userId: item.userId,
    credits: item._sum.creditsConsumed || 0,
  }));
  const averageUserCredits = userCreditTotals.length
    ? userCreditTotals.reduce((sum, item) => sum + item.credits, 0) /
      userCreditTotals.length
    : 0;
  const aiUsageByFeature = Object.fromEntries(
    aiUsageByFeatureRows.map((item) => [
      item.featureName || "unknown",
      {
        requests: item._count._all,
        creditsConsumed: item._sum.creditsConsumed || 0,
        tokensUsed: item._sum.tokensUsed || 0,
      },
    ]),
  );
  const latencyByFeature = {};
  for (const sample of aiLatencyRows) {
    const key = sample.featureName || "unknown";
    latencyByFeature[key] ||= {
      count: 0,
      successCount: 0,
      totalMs: 0,
      samples: [],
    };
    const bucket = latencyByFeature[key];
    bucket.count += 1;
    bucket.successCount += sample.status === "SUCCESS" ? 1 : 0;
    bucket.totalMs += sample.latencyMs;
    bucket.samples.push(sample.latencyMs);
  }
  const aiPerformance = Object.fromEntries(
    Object.entries(latencyByFeature).map(([feature, bucket]) => {
      const sorted = bucket.samples.sort((a, b) => a - b);
      const percentile = (p) =>
        sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] ||
        0;
      return [
        feature,
        {
          samples: bucket.count,
          successRate: Math.round((bucket.successCount / bucket.count) * 100),
          averageLatencyMs: Math.round(bucket.totalMs / bucket.count),
          p95LatencyMs: percentile(0.95),
        },
      ];
    }),
  );
  const totalRevenue = revenue._sum.amount || 0;
  const paidPayments = revenue._count._all;
  const algorithmAnalysis = {
    usersByPlan: Object.fromEntries(
      usersByPlanRows.map((item) => [item.plan, item.count]),
    ),
    aiUsageByFeature,
    aiPerformance,
    revenueMetrics: {
      totalRevenue,
      paidPayments,
      averageOrderValue: paidPayments
        ? Math.round(revenue._avg.amount || 0)
        : 0,
    },
    abnormalAIUsage: userCreditTotals.filter(
      (item) => item.credits > averageUserCredits * 3,
    ),
    kpis: {
      users: userCount,
      revenue: totalRevenue,
      aiRequests,
      activeSubscriptions,
    },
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

export const adminInterviews = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [interviews, total] = await Promise.all([
    prisma.interview.findMany({
      select: {
        id: true,
        role: true,
        company: true,
        status: true,
        finalScore: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        feedback: { select: { finalScore: true }, take: 10 },
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.interview.count(),
  ]);
  return paginatedResponse(
    res,
    "Admin interviews fetched",
    interviews,
    total,
    page,
  );
});

export const adminReports = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [reports, total] = await Promise.all([
    prisma.aICreditUsage.findMany({
      select: {
        id: true,
        featureName: true,
        creditsConsumed: true,
        status: true,
        provider: true,
        model: true,
        latencyMs: true,
        estimatedCostUsd: true,
        tokensUsed: true,
        requestId: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.aICreditUsage.count(),
  ]);
  return paginatedResponse(res, "Admin reports fetched", reports, total, page);
});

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
