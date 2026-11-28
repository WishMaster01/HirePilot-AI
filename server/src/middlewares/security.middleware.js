import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { ipKeyGenerator } from "express-rate-limit";
import prisma from "../config/prisma.js";

const parseOrigins = () => {
  const configured =
    process.env.ALLOWED_ORIGINS ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173";
  return configured
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
});

export const corsMiddleware = cors({
  origin(origin, callback) {
    const allowlist = parseOrigins();
    if (!origin || allowlist.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error("CORS origin denied"));
  },
  credentials: true,
});

export const apiLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  limit: Number(process.env.RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
});

const aiRateLimit = rateLimit({
  windowMs: Number(process.env.AI_RATE_LIMIT_WINDOW_MS || 900000),
  limit: Number(process.env.AI_RATE_LIMIT_MAX || 20),
  keyGenerator: (req) => req.userId || ipKeyGenerator(req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI requests",
    error: "Please wait before using another AI feature.",
  },
});

const getFeatureName = (path = "") => {
  const normalized = path.toLowerCase();
  if (normalized.includes("resume")) return "RESUME_AI";
  if (normalized.includes("career")) return "CAREER_PROFILE_ANALYZE";
  if (normalized.includes("job")) return "JOB_MATCH_ANALYZE";
  if (normalized.includes("video")) return "VIDEO_ANALYSIS";
  if (normalized.includes("interview") && normalized.includes("feedback"))
    return "INTERVIEW_FEEDBACK";
  if (normalized.includes("interview")) return "INTERVIEW_AI";
  if (normalized.includes("roadmap")) return "ROADMAP_GENERATE";
  if (normalized.includes("dsa") || normalized.includes("code"))
    return "DSA_AI";
  if (normalized.includes("project")) return "PROJECT_ANALYSIS";
  if (normalized.includes("linkedin")) return "LINKEDIN_ANALYSIS";
  if (normalized.includes("mentor")) return "MENTOR_CHAT";
  return "AI_REQUEST";
};

export const aiLimiter = (req, res, next) => {
  const startedAt = Date.now();
  res.once("finish", () => {
    if (res.statusCode < 500 || !req.prismaUserId) return;
    prisma.aICreditUsage
      .create({
        data: {
          userId: req.prismaUserId,
          featureName: getFeatureName(req.path),
          creditsConsumed: 0,
          status: "FAILED",
          provider: process.env.AI_PROVIDER || "gemini",
          model:
            process.env.AI_PROVIDER === "openrouter"
              ? process.env.OPENROUTER_MODEL
              : process.env.GEMINI_MODEL,
          requestId: req.id,
          latencyMs: Date.now() - startedAt,
          metadata: { httpStatus: res.statusCode },
        },
      })
      .catch(() => {});
  });
  return aiRateLimit(req, res, next);
};

export const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS || 900000),
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX || 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts",
    error: "Please wait before trying again.",
  },
});
