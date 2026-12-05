import express from "express";
import isAuth from "../../middlewares/auth.middleware.js";
import { attachPrismaUser } from "../../middlewares/prismaAuth.middleware.js";
import { aiLimiter } from "../../middlewares/security.middleware.js";
import {
  analyzeCareerProfile,
  createCareerProfile,
  getCareerProfile,
  getCareerIntelligence,
  updateCareerProfile,
} from "./careerProfile.controller.js";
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
const aiRoute = [isAuth, attachPrismaUser, aiLimiter];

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
  getCareerIntelligence,
);
careerProfileRouter.patch(
  "/career-profile",
  protectedRoute,
  updateCareerProfile,
);
careerProfileRouter.post(
  "/career-profile/analyze",
  aiRoute,
  analyzeCareerProfile,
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
careerProfileRouter.post("/career/analyze", aiRoute, analyzeCareerProfile);

export default careerProfileRouter;
