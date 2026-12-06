import express from "express";
import isAuth from "../../middlewares/auth.middleware.js";
import { attachPrismaUser } from "../../middlewares/prismaAuth.middleware.js";
import {
  createCareerProfile,
  getCareerProfile,
  updateCareerProfile,
} from "./careerProfile.controller.js";
import {
  completeCareerActionHandler,
  getCareerActionsHandler,
  getCareerDashboardHandler,
  getCareerIntelligenceHandler,
  getCareerMilestonesHandler,
  getCareerProgressHandler,
  getCareerReadinessHandler,
  getCareerSkillGapsHandler,
  getCareerTimelineHandler,
  recalculateCareerHandler,
} from "./careerIntelligence.controller.js";
import {
  createCareerSkillHandler,
  createTargetRoleHandler,
  getCareerDNAHandler,
  getPrimaryTargetRoleHandler,
  getCareerSkillHandler,
  getTargetRolesHandler,
  listCareerGoalsHandler,
  listCareerSkillEvidenceHandler,
  listCareerSkillsHandler,
  refreshCareerDNAHandler,
  saveCareerGoalsHandler,
  saveTargetRoleHandler,
  updateCareerDNAHandler,
  updateCareerSkillHandler,
  updateTargetRoleHandler,
} from "./careerDNA.controller.js";

const careerProfileRouter = express.Router();
const protectedRoute = [isAuth, attachPrismaUser];

careerProfileRouter.get(
  "/career/intelligence",
  protectedRoute,
  getCareerIntelligenceHandler,
);
careerProfileRouter.get(
  "/career/readiness",
  protectedRoute,
  getCareerReadinessHandler,
);
careerProfileRouter.get(
  "/career/skill-gaps",
  protectedRoute,
  getCareerSkillGapsHandler,
);
careerProfileRouter.get(
  "/career/actions",
  protectedRoute,
  getCareerActionsHandler,
);
careerProfileRouter.get(
  "/career/progress",
  protectedRoute,
  getCareerProgressHandler,
);
careerProfileRouter.get(
  "/career/timeline",
  protectedRoute,
  getCareerTimelineHandler,
);
careerProfileRouter.get(
  "/career/milestones",
  protectedRoute,
  getCareerMilestonesHandler,
);
careerProfileRouter.post(
  "/career/recalculate",
  protectedRoute,
  recalculateCareerHandler,
);
careerProfileRouter.post(
  "/career/actions/:id/complete",
  protectedRoute,
  completeCareerActionHandler,
);

careerProfileRouter.get("/career/dna", protectedRoute, getCareerDNAHandler);
careerProfileRouter.put("/career/dna", protectedRoute, updateCareerDNAHandler);
careerProfileRouter.post(
  "/career/dna/refresh",
  protectedRoute,
  refreshCareerDNAHandler,
);
careerProfileRouter.get(
  "/career/skills",
  protectedRoute,
  listCareerSkillsHandler,
);
careerProfileRouter.post(
  "/career/skills",
  protectedRoute,
  createCareerSkillHandler,
);
careerProfileRouter.get(
  "/career/skills/:id/evidence",
  protectedRoute,
  listCareerSkillEvidenceHandler,
);
careerProfileRouter.get(
  "/career/skills/:id",
  protectedRoute,
  getCareerSkillHandler,
);
careerProfileRouter.patch(
  "/career/skills/:id",
  protectedRoute,
  updateCareerSkillHandler,
);
careerProfileRouter.get(
  "/career/goals",
  protectedRoute,
  listCareerGoalsHandler,
);
careerProfileRouter.put(
  "/career/goals",
  protectedRoute,
  saveCareerGoalsHandler,
);
careerProfileRouter.get(
  "/career/target-role",
  protectedRoute,
  getPrimaryTargetRoleHandler,
);
careerProfileRouter.put(
  "/career/target-role",
  protectedRoute,
  saveTargetRoleHandler,
);
careerProfileRouter.get(
  "/career/target-roles",
  protectedRoute,
  getTargetRolesHandler,
);
careerProfileRouter.post(
  "/career/target-roles",
  protectedRoute,
  createTargetRoleHandler,
);
careerProfileRouter.patch(
  "/career/target-roles/:id",
  protectedRoute,
  updateTargetRoleHandler,
);

careerProfileRouter.post(
  "/career-profile",
  protectedRoute,
  createCareerProfile,
);
careerProfileRouter.get("/career-profile/me", protectedRoute, getCareerProfile);
careerProfileRouter.get(
  "/career-intelligence",
  protectedRoute,
  getCareerDashboardHandler,
);
careerProfileRouter.patch(
  "/career-profile",
  protectedRoute,
  updateCareerProfile,
);
careerProfileRouter.get("/career/profile", protectedRoute, getCareerProfile);
careerProfileRouter.post(
  "/career/profile",
  protectedRoute,
  createCareerProfile,
);
careerProfileRouter.patch(
  "/career/profile",
  protectedRoute,
  updateCareerProfile,
);

export default careerProfileRouter;
