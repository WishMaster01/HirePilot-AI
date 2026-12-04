import express from "express";
import isAuth from "../../middlewares/auth.middleware.js";
import { attachPrismaUser } from "../../middlewares/prismaAuth.middleware.js";
import { aiLimiter } from "../../middlewares/security.middleware.js";
import { mediaUpload } from "../../middlewares/upload.middleware.js";
import {
  createVideoAnalysis,
  getVideoAnalysis,
  enqueueVideoAnalysis,
  getVideoAnalysisJob,
  listVideoAnalysisJobs,
} from "./videoAnalysis.controller.js";

const videoAnalysisRouter = express.Router();
const protectedRoute = [isAuth, attachPrismaUser];
const aiRoute = [isAuth, attachPrismaUser, aiLimiter];

videoAnalysisRouter.post("/video-analysis/jobs", aiRoute, enqueueVideoAnalysis);
videoAnalysisRouter.get("/video-analysis/jobs", protectedRoute, listVideoAnalysisJobs);
videoAnalysisRouter.get("/video-analysis/jobs/:jobId", protectedRoute, getVideoAnalysisJob);

videoAnalysisRouter.post(
  "/video-analysis",
  aiRoute,
  mediaUpload.single("media"),
  createVideoAnalysis,
);
videoAnalysisRouter.post(
  "/video/analyze",
  aiRoute,
  mediaUpload.single("media"),
  createVideoAnalysis,
);
videoAnalysisRouter.get(
  "/video-analysis/:interviewId",
  protectedRoute,
  getVideoAnalysis,
);
videoAnalysisRouter.get(
  "/video/:interviewId",
  protectedRoute,
  getVideoAnalysis,
);

export default videoAnalysisRouter;
