import prisma from "../../config/prisma.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";
import { generateProfileTrainingQuestionsAI } from "../../services/ai/contextualInterviewAI.service.js";
import { successResponse } from "../../shared/apiResponse.js";
import { rankCommunityPosts } from "../../shared/algorithms/ranking.algorithm.js";
import {
  calculateStreak,
  rankLeaderboard,
} from "../../shared/algorithms/gamification.algorithm.js";
import {
  awardEligibleBadge,
  recalculateUserXp,
} from "../gamification/gamification.service.js";
import {
  calculateDeadlineUrgency,
  rankNotifications,
} from "../../shared/algorithms/notificationPriority.algorithm.js";
import { calculatePlanUsagePercentage } from "../billing/billing.service.js";
import { PLAN_CONFIG } from "./platformCompatibility.constants.js";
import { z } from "zod";
import { createResumeRecord } from "./platformCompatibility.utils.js";

export {
  registerWithPassword,
  loginWithPassword,
  logoutWithPost,
} from "./passwordAuth.controller.js";

export const getCareerScores = async (req, res) => {
  const snapshot = await prisma.careerScoreSnapshot.findFirst({
    where: { userId: req.prismaUserId },
    orderBy: { createdAt: "desc" },
  });
  const scores = snapshot
    ? [
        {
          careerDnaScore: null,
          skillGapScore: null,
          employabilityScore: null,
          readinessScore: snapshot.readinessScore,
          confidence: snapshot.confidence,
          details: snapshot.dimensions,
          createdAt: snapshot.createdAt,
        },
      ]
    : [];
  return successResponse(res, "Career scores fetched", scores);
};

export const uploadResume = async (req, res) => {
  if (!req.file)
    throw Object.assign(new Error("Resume file is required."), {
      statusCode: 400,
    });
  const resume = await createResumeRecord(req);
  return successResponse(res, "Resume uploaded", resume, 201);
};

export const buildResume = async (req, res) => {
  const body = z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      content: z.string().max(100000).optional(),
      summary: z.string().max(100000).optional(),
    })
    .strict()
    .parse(req.body);
  const resume = await createResumeRecord(req, {
    title: body.title || "AI built resume",
    content: body.content || body.summary || "",
  });
  const version = await prisma.resumeVersion.create({
    data: {
      resumeId: resume.id,
      title: `${resume.title} v1`,
      content: resume.content || "",
      reason: "AI resume builder",
    },
  });
  return successResponse(res, "Resume built", { resume, version }, 201);
};

export const getRecommendedJobs = async (req, res) => {
  const matches = await prisma.jobMatch.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { matchPercentage: "desc" },
  });
  return successResponse(res, "Recommended jobs fetched", matches);
};

export const getJob = async (req, res) => {
  const job =
    (await prisma.jobMatch.findFirst({
      where: { id: req.params.id, userId: req.prismaUserId },
    })) ||
    (await prisma.jobListing.findFirst({
      where: {
        id: req.params.id,
        OR: [{ userId: null }, { userId: req.prismaUserId }],
      },
    }));
  if (!job) {
    return res.status(404).json({ success: false, message: "Job not found" });
  }
  return successResponse(res, "Job fetched", job);
};

export const getPlacementStats = async (req, res) => {
  const applications = await prisma.placementApplication.findMany({
    where: { userId: req.prismaUserId },
  });
  const byStatus = applications.reduce(
    (acc, item) => ({ ...acc, [item.status]: (acc[item.status] || 0) + 1 }),
    {},
  );
  const averageProbability = Math.round(
    applications.reduce(
      (sum, item) => sum + (item.successProbability || 0),
      0,
    ) / (applications.length || 1),
  );
  return successResponse(res, "Placement stats fetched", {
    total: applications.length,
    byStatus,
    averageProbability,
  });
};

export const prepareCompany = async (req, res) => {
  const body = z
    .object({
      company: z.string().trim().min(1).max(160),
      role: z.string().trim().min(1).max(160),
      resumeText: z.string().max(30000).optional(),
      techStack: z.string().max(5000).optional(),
      githubUrl: z.string().url().optional(),
    })
    .strict()
    .parse(req.body);
  const ai = await generateProfileTrainingQuestionsAI({
    targetRole: body.role,
    company: body.company,
    resumeText: body.resumeText,
    techStack: body.techStack,
    githubUrl: body.githubUrl,
  });
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "PROFILE_INTERVIEW_TRAINING",
    credits: CREDIT_COSTS.PROFILE_INTERVIEW_TRAINING,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
    metadata: { company: body.company, role: body.role },
  });
  const preparation = await prisma.companyPreparation.create({
    data: {
      userId: req.prismaUserId,
      company: body.company,
      role: body.role,
      plan: ai.data,
    },
  });
  return successResponse(
    res,
    "Company preparation generated",
    preparation,
    201,
  );
};

export const createInterview = async (req, res) => {
  const body = z
    .object({
      role: z.string().trim().min(1).max(160).optional(),
      mode: z.string().trim().min(1).max(80).optional(),
      company: z.string().trim().max(160).optional(),
      difficulty: z
        .enum(["EASY", "MEDIUM", "HARD", "easy", "medium", "hard"])
        .optional(),
    })
    .strict()
    .parse(req.body);
  const interview = await prisma.interview.create({
    data: {
      userId: req.prismaUserId,
      role: body.role || "Software Developer",
      mode: body.mode || "Technical Interview",
      company: body.company,
      difficulty: body.difficulty,
      status: "DRAFT",
    },
  });
  return successResponse(res, "Interview created", interview, 201);
};

export const getVideo = async (req, res) => {
  const analysis = await prisma.videoAnalysis.findFirst({
    where: { interviewId: req.params.interviewId, userId: req.prismaUserId },
  });
  return successResponse(res, "Video analysis fetched", analysis);
};

export const getDsaProgress = async (req, res) => {
  const progress = await prisma.dSAProgress.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { updatedAt: "desc" },
  });
  return successResponse(res, "DSA progress fetched", progress);
};

export const getLinkedInHistory = async (req, res) => {
  const history = await prisma.linkedInAnalysis.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { createdAt: "desc" },
  });
  return successResponse(res, "LinkedIn history fetched", history);
};

export const getDailyRecommendations = async (req, res) => {
  const existing = await prisma.dailyRecommendation.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { priority: "desc" },
    take: 5,
  });
  if (existing.length) {
    return successResponse(res, "Daily recommendations fetched", existing);
  }
  const defaults = await Promise.all(
    [
      "Run one ATS check",
      "Solve two DSA problems",
      "Practice one mock interview",
    ].map((title, index) =>
      prisma.dailyRecommendation.create({
        data: {
          userId: req.prismaUserId,
          title,
          detail: "Recommended by HirePilot AI",
          priority: 90 - index * 10,
        },
      }),
    ),
  );
  return successResponse(res, "Daily recommendations fetched", defaults);
};

export const reactToCommunityPost = async (req, res) => {
  const { type } = z
    .object({
      type: z.enum(["like", "LIKE", "helpful", "HELPFUL"]).default("like"),
    })
    .strict()
    .parse(req.body);
  const reaction = await prisma.communityReaction.upsert({
    where: {
      postId_userId_type: {
        postId: req.params.id,
        userId: req.prismaUserId,
        type,
      },
    },
    update: {},
    create: {
      postId: req.params.id,
      userId: req.prismaUserId,
      type,
    },
  });
  return successResponse(res, "Reaction saved", reaction);
};

export const getCommunityLeaderboard = async (req, res) => {
  const posts = await prisma.communityPost.findMany({
    include: {
      comments: true,
      reactions: true,
      user: { select: { id: true, name: true, imageUrl: true } },
    },
  });
  return successResponse(
    res,
    "Community leaderboard fetched",
    rankCommunityPosts(posts).slice(0, 20),
  );
};

export const createPeerInterview = async (req, res) => {
  const body = z
    .object({
      peerEmail: z.string().email().max(254).optional(),
      role: z.string().trim().max(160).optional(),
      scheduledAt: z.coerce.date().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    })
    .strict()
    .parse(req.body);
  const peerInterview = await prisma.peerInterview.create({
    data: {
      userId: req.prismaUserId,
      peerEmail: body.peerEmail,
      role: body.role,
      scheduledAt: body.scheduledAt,
      metadata: body.metadata,
    },
  });
  return successResponse(res, "Peer interview requested", peerInterview, 201);
};

export const awardXp = async (req, res) => {
  const updated = await recalculateUserXp(req.prismaUserId);
  return successResponse(res, "XP recalculated from completed usage", updated);
};

export const unlockBadge = async (req, res) => {
  const { key } = z
    .object({ key: z.string().min(1).max(80) })
    .strict()
    .parse(req.body);
  return successResponse(
    res,
    "Badge unlocked",
    await awardEligibleBadge(req.prismaUserId, key),
  );
};

export const getGamificationLeaderboard = async (req, res) => {
  const users = await prisma.userXP.findMany({
    include: { user: { select: { id: true, name: true, imageUrl: true } } },
  });
  return successResponse(
    res,
    "Gamification leaderboard fetched",
    rankLeaderboard(users).slice(0, 50),
  );
};

export const getStreaks = async (req, res) => {
  const usage = await prisma.aICreditUsage.findMany({
    where: { userId: req.prismaUserId },
    select: { createdAt: true },
  });
  const streak = await prisma.userStreak.upsert({
    where: { userId_type: { userId: req.prismaUserId, type: "practice" } },
    update: {
      count: calculateStreak(usage.map((item) => item.createdAt)),
      lastAt: new Date(),
    },
    create: {
      userId: req.prismaUserId,
      type: "practice",
      count: calculateStreak(usage.map((item) => item.createdAt)),
      lastAt: new Date(),
    },
  });
  return successResponse(res, "Streaks fetched", streak);
};

export const getBillingPlans = async (req, res) =>
  successResponse(res, "Plans fetched", PLAN_CONFIG);

export const getBillingCredits = async (req, res) => {
  const subscription = await prisma.subscription.findFirst({
    where: { userId: req.prismaUserId },
    orderBy: { createdAt: "desc" },
  });
  const usage = await prisma.aICreditUsage.aggregate({
    where: { userId: req.prismaUserId },
    _sum: { creditsConsumed: true },
  });
  const used = usage._sum.creditsConsumed || 0;
  return successResponse(res, "Credits fetched", {
    credits: req.prismaUser.credits,
    used,
    usagePercentage: calculatePlanUsagePercentage(
      used,
      subscription?.monthlyCreditLimit || req.prismaUser.credits,
    ),
  });
};

export const createDailyGoal = async (req, res) => {
  const body = z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      target: z.number().int().min(1).max(100).optional(),
      dueDate: z.coerce.date().optional(),
    })
    .strict()
    .parse(req.body);
  const goal = await prisma.dailyGoal.create({
    data: {
      userId: req.prismaUserId,
      title: body.title || "Daily preparation goal",
      target: body.target || 1,
      dueDate: body.dueDate,
    },
  });
  return successResponse(res, "Daily goal created", goal, 201);
};

export const getDailyGoals = async (req, res) =>
  successResponse(
    res,
    "Daily goals fetched",
    await prisma.dailyGoal.findMany({
      where: { userId: req.prismaUserId },
      orderBy: { createdAt: "desc" },
    }),
  );

export const createEmailReport = async (req, res) => {
  const body = z
    .object({
      subject: z.string().trim().max(200).optional(),
      body: z.string().trim().max(20000).optional(),
    })
    .strict()
    .parse(req.body);
  const report = await prisma.emailReport.create({
    data: {
      userId: req.prismaUserId,
      subject: body.subject || "HirePilot AI report",
      body: body.body || "Your career preparation report is ready.",
      sentAt: new Date(),
    },
  });
  return successResponse(res, "Email report queued", report, 201);
};

export const getReminders = async (req, res) => {
  const reminders = await prisma.reminder.findMany({
    where: { userId: req.prismaUserId },
    orderBy: { dueAt: "asc" },
  });
  return successResponse(
    res,
    "Reminders fetched",
    reminders.map((item) => ({
      ...item,
      urgencyScore: calculateDeadlineUrgency(item.dueAt),
    })),
  );
};

export const getRankedNotifications = async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.prismaUserId },
  });
  return successResponse(
    res,
    "Notifications fetched",
    rankNotifications(notifications),
  );
};

export const getAdminAiUsage = async (req, res) =>
  successResponse(
    res,
    "AI usage fetched",
    await prisma.aICreditUsage.groupBy({
      by: ["featureName"],
      _sum: { creditsConsumed: true },
      _count: true,
    }),
  );

export const getAdminRevenue = async (req, res) =>
  successResponse(
    res,
    "Revenue fetched",
    await prisma.payment.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true },
      _count: true,
    }),
  );

export const getSystemHealth = async (req, res) => {
  const data = {
    status: "OK",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
  return successResponse(res, "System health fetched", data);
};

export const getContentModeration = async (req, res) =>
  successResponse(
    res,
    "Moderation queue fetched",
    await prisma.moderationQueue.findMany({
      orderBy: [{ riskScore: "desc" }, { createdAt: "desc" }],
    }),
  );

export const updateUserSecurity = async (req, res) => {
  const body = z
    .object({ twoFactorEnabled: z.boolean().optional() })
    .strict()
    .parse(req.body);
  const security = await prisma.accountSecurity.upsert({
    where: { userId: req.prismaUserId },
    update: {
      twoFactorEnabled: body.twoFactorEnabled ?? false,
    },
    create: {
      userId: req.prismaUserId,
      twoFactorEnabled: body.twoFactorEnabled ?? false,
    },
  });
  return successResponse(res, "Security settings updated", security);
};
