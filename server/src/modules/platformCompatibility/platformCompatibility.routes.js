import express from "express";
import isAuth from "../../middlewares/auth.middleware.js";
import {
  attachPrismaUser,
  requireRole,
} from "../../middlewares/prismaAuth.middleware.js";
import {
  aiLimiter,
  authLimiter,
} from "../../middlewares/security.middleware.js";
import { resumeUpload } from "../../middlewares/upload.middleware.js";
import asyncHandler from "../../shared/asyncHandler.js";
import {
  createOrder,
  getCreditUsage,
  getMySubscription,
  verifyPayment,
} from "../billing/billing.controller.js";
import {
  awardXp,
  buildResume,
  createDailyGoal,
  createEmailReport,
  createInterview,
  createPeerInterview,
  getAdminAiUsage,
  getAdminRevenue,
  getBillingCredits,
  getBillingPlans,
  getCareerScores,
  getCommunityLeaderboard,
  getContentModeration,
  getDailyGoals,
  getDailyRecommendations,
  getDsaProgress,
  getGamificationLeaderboard,
  getJob,
  getLinkedInHistory,
  getPlacementStats,
  getRankedNotifications,
  getRecommendedJobs,
  getReminders,
  getStreaks,
  getSystemHealth,
  loginWithPassword,
  logoutWithPost,
  prepareCompany,
  reactToCommunityPost,
  registerWithPassword,
  unlockBadge,
  updateUserSecurity,
  uploadResume,
} from "./platformCompatibility.controller.js";

const router = express.Router();
const protectedRoute = [isAuth, attachPrismaUser];
const aiRoute = [isAuth, attachPrismaUser, aiLimiter];
const adminRoute = [isAuth, attachPrismaUser, requireRole("ADMIN")];
const run = (controller) => asyncHandler(controller);

router.post("/auth/register", authLimiter, run(registerWithPassword));
router.post("/auth/login", authLimiter, run(loginWithPassword));
router.post("/auth/logout", protectedRoute, run(logoutWithPost));

router.get("/career/scores", protectedRoute, run(getCareerScores));

router.post(
  "/resume/upload",
  protectedRoute,
  resumeUpload.single("resume"),
  run(uploadResume),
);
router.post("/resume/build", protectedRoute, run(buildResume));
router.get("/jobs/recommended", protectedRoute, run(getRecommendedJobs));
router.get("/jobs/:id", protectedRoute, run(getJob));

router.get("/placements/stats", protectedRoute, run(getPlacementStats));
router.post("/company/prepare", aiRoute, run(prepareCompany));

router.post("/interviews/create", protectedRoute, run(createInterview));
// The canonical interview router owns this legacy endpoint alias.

// Video aliases are handled by the canonical video analysis module.

router.get("/dsa/progress", protectedRoute, run(getDsaProgress));
// Code review is handled by the canonical DSA module.

// Portfolio analysis aliases are handled by the canonical project module.
router.get("/linkedin/history", protectedRoute, run(getLinkedInHistory));

router.get(
  "/mentor/daily-recommendations",
  protectedRoute,
  run(getDailyRecommendations),
);

router.post(
  "/community/posts/:id/react",
  protectedRoute,
  run(reactToCommunityPost),
);
router.get(
  "/community/leaderboard",
  protectedRoute,
  run(getCommunityLeaderboard),
);
router.post(
  "/community/peer-interview",
  protectedRoute,
  run(createPeerInterview),
);

router.post("/gamification/award-xp", protectedRoute, run(awardXp));
router.post("/gamification/unlock-badge", protectedRoute, run(unlockBadge));
router.get(
  "/gamification/leaderboard",
  protectedRoute,
  run(getGamificationLeaderboard),
);
router.get("/gamification/streaks", protectedRoute, run(getStreaks));

router.get("/billing/plans", protectedRoute, run(getBillingPlans));
router.get("/billing/subscription", protectedRoute, getMySubscription);
router.post("/billing/create-order", protectedRoute, createOrder);
router.post("/billing/verify-payment", protectedRoute, verifyPayment);
router.get("/billing/usage", protectedRoute, getCreditUsage);
router.get("/billing/credits", protectedRoute, run(getBillingCredits));

router.post("/productivity/daily-goal", protectedRoute, run(createDailyGoal));
router.get("/productivity/daily-goals", protectedRoute, run(getDailyGoals));
router.post(
  "/productivity/email-report",
  protectedRoute,
  run(createEmailReport),
);
router.get("/productivity/reminders", protectedRoute, run(getReminders));

router.get("/notifications", protectedRoute, run(getRankedNotifications));

router.get("/admin/ai-usage", adminRoute, run(getAdminAiUsage));
router.get("/admin/revenue", adminRoute, run(getAdminRevenue));
router.get("/admin/system-health", adminRoute, run(getSystemHealth));
router.get("/admin/content-moderation", adminRoute, run(getContentModeration));

router.patch("/users/security", protectedRoute, run(updateUserSecurity));

export default router;
