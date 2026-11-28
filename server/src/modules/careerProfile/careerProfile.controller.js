import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";
import { analyzeCareerProfileAI } from "../../services/ai/careerProfileAI.service.js";

import {
  calculateCareerScore,
  calculateEmployabilityScore,
} from "../../shared/algorithms/weightedScoring.algorithm.js";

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

export const createCareerProfile = asyncHandler(async (req, res) => {
  const body = parse(
    z.object({
      education: z.string().optional(),
      techStack: z.array(z.string()).default([]),
      projects: z.array(z.string()).default([]),
      experience: z.string().optional(),
      interests: z.array(z.string()).default([]),
    }),
    req.body,
  );
  const profile = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: body,
    create: { ...body, userId: req.prismaUserId },
  });
  return successResponse(res, "Career profile saved", profile, 201);
});

export const getCareerProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
  });
  return successResponse(res, "Career profile fetched", profile);
});

export const updateCareerProfile = asyncHandler(async (req, res) => {
  const body = parse(
    z
      .object({
        education: z.string().max(10000).optional(),
        techStack: z.array(z.string().max(100)).max(100).optional(),
        projects: z.array(z.string().max(2000)).max(100).optional(),
        experience: z.string().max(20000).optional(),
        interests: z.array(z.string().max(200)).max(100).optional(),
      })
      .strict(),
    req.body,
  );
  const profile = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: body,
    create: {
      ...body,
      userId: req.prismaUserId,
      techStack: body.techStack || [],
      projects: body.projects || [],
      interests: body.interests || [],
    },
  });
  return successResponse(res, "Career profile updated", profile);
});

export const analyzeCareerProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
  });
  const body = z
    .object({
      education: z.string().max(10000).optional(),
      techStack: z.array(z.string().max(100)).max(100).optional(),
      projects: z.array(z.string().max(2000)).max(100).optional(),
      experience: z.string().max(20000).optional(),
      interests: z.array(z.string().max(200)).max(100).optional(),
    })
    .strict()
    .parse(req.body);
  const sourceProfile = profile || body;
  const algorithmAnalysis = {
    careerScore: calculateCareerScore(sourceProfile),
    employabilityScore: calculateEmployabilityScore(sourceProfile),
  };
  const ai = await analyzeCareerProfileAI(sourceProfile);
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "CAREER_PROFILE_ANALYZE",
    credits: CREDIT_COSTS.CAREER_PROFILE_ANALYZE,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const updated = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: {
      ...(!profile ? body : {}),
      careerScore: ai.data.careerScore ?? algorithmAnalysis.careerScore,
      strengthScore: ai.data.strengthScore,
      weaknessAnalysis: ai.data.weaknessAnalysis,
      employabilityScore:
        ai.data.employabilityScore ?? algorithmAnalysis.employabilityScore,
      readinessScore: ai.data.readinessScore,
      analysis: { aiAnalysis: ai.data, algorithmAnalysis },
    },
    create: {
      userId: req.prismaUserId,
      techStack: body.techStack || [],
      projects: body.projects || [],
      interests: body.interests || [],
      education: body.education,
      experience: body.experience,
      careerScore: ai.data.careerScore ?? algorithmAnalysis.careerScore,
      strengthScore: ai.data.strengthScore,
      weaknessAnalysis: ai.data.weaknessAnalysis,
      employabilityScore:
        ai.data.employabilityScore ?? algorithmAnalysis.employabilityScore,
      readinessScore: ai.data.readinessScore,
      analysis: { aiAnalysis: ai.data, algorithmAnalysis },
    },
  });
  return successResponse(res, "Career profile analyzed", {
    ...updated,
    algorithmAnalysis,
  });
});
