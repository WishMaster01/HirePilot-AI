import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { assessDsaAI, reviewCodeAI } from "../../services/ai/dsaAI.service.js";

import {
  calculateDSAScore,
  classifyComplexity,
  detectWeakTopics,
} from "../../shared/algorithms/dsaProgress.algorithm.js";
import { recordCareerSkillEvidence } from "../careerProfile/careerDNA.service.js";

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

export const listCodingProblems = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Coding problems fetched",
    await prisma.codingProblem.findMany({ orderBy: { createdAt: "desc" } }),
  ),
);

export const getCodingProblem = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Coding problem fetched",
    await prisma.codingProblem.findUnique({ where: { id: req.params.id } }),
  ),
);

export const createDsaAssessment = asyncHandler(async (req, res) => {
  const body = z
    .object({
      topic: z.string().trim().min(1).max(120).optional(),
      answers: z.array(z.unknown()).max(200).optional(),
      submissions: z
        .array(z.object({ score: z.number().min(0).max(100) }).passthrough())
        .max(200)
        .optional(),
      topicStats: z.record(z.string(), z.number().min(0).max(100)).optional(),
    })
    .strict()
    .parse(req.body);
  const ai = await assessDsaAI(body);
  const algorithmAnalysis = {
    dsaScore: calculateDSAScore(body.submissions || [{ score: ai.data.score }]),
    weakTopics: detectWeakTopics(
      body.topicStats || {
        [body.topic || ai.data.topic || "general"]: ai.data.score,
      },
    ),
  };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "DSA_ASSESSMENT",
    credits: CREDIT_COSTS.DSA_ASSESSMENT,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const assessment = await prisma.$transaction(async (tx) => {
    const saved = await tx.dSAAssessment.create({
      data: {
        userId: req.prismaUserId,
        topic: ai.data.topic || body.topic || "general",
        score: ai.data.score ?? algorithmAnalysis.dsaScore,
        strengths: ai.data.strengths || [],
        weaknesses: ai.data.weaknesses || algorithmAnalysis.weakTopics,
        raw: { aiAnalysis: ai.data, algorithmAnalysis },
      },
    });
    await recordCareerSkillEvidence(tx, {
      userId: req.prismaUserId,
      skillName: saved.topic,
      category: "DSA",
      sourceType: "DSA",
      sourceId: saved.id,
      origin: "HYBRID",
      claim: `DSA assessment in ${saved.topic} scored ${saved.score}/100.`,
      qualityScore: 70,
      strengthScore: saved.score,
      sourceUpdatedAt: saved.updatedAt,
    });
    return saved;
  });
  return successResponse(res, "DSA assessment saved", assessment, 201);
});

export const createCodingSubmission = asyncHandler(async (req, res) => {
  const body = z
    .object({
      problemId: z.string().optional(),
      code: z.string().min(1).max(100000),
      language: z.string().trim().min(1).max(40).default("javascript"),
      topic: z.string().trim().max(120).optional(),
      timeSpentSeconds: z.number().int().min(0).max(86400).optional(),
      mistakes: z.array(z.string().trim().max(500)).max(50).default([]),
    })
    .strict()
    .parse(req.body);
  if (
    body.problemId &&
    !(await prisma.codingProblem.findUnique({
      where: { id: body.problemId },
      select: { id: true },
    }))
  )
    throw Object.assign(new Error("Coding problem not found"), {
      statusCode: 404,
    });
  return successResponse(
    res,
    "Coding submission saved",
    await prisma.codingSubmission.create({
      data: { ...body, userId: req.prismaUserId },
    }),
    201,
  );
});

export const listCodingSubmissions = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Coding submissions fetched",
    await prisma.codingSubmission.findMany({
      where: userWhere(req),
      include: { problem: true },
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const reviewCodingSubmission = asyncHandler(async (req, res) => {
  const submission = await assertOwned(
    "codingSubmission",
    req.params.id,
    req.prismaUserId,
  );
  const ai = await reviewCodeAI(submission);
  const algorithmAnalysis = { complexity: classifyComplexity(submission.code) };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "DSA_REVIEW",
    credits: CREDIT_COSTS.DSA_REVIEW,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const reviewed = await prisma.$transaction(async (tx) => {
    const updated = await tx.codingSubmission.update({
      where: { id: submission.id },
      data: {
        score: ai.data.score,
        review: { ...(ai.data.review || ai.data), algorithmAnalysis },
      },
    });
    if (updated.topic && Number.isFinite(updated.score)) {
      await recordCareerSkillEvidence(tx, {
        userId: req.prismaUserId,
        skillName: updated.topic,
        category: "DSA",
        sourceType: "DSA",
        sourceId: updated.id,
        origin: "HYBRID",
        claim: `Reviewed coding submission in ${updated.topic} scored ${updated.score}/100.`,
        qualityScore: 75,
        strengthScore: updated.score,
        sourceUpdatedAt: updated.updatedAt,
      });
    }
    return updated;
  });
  return successResponse(res, "Coding submission reviewed", reviewed);
});

export const analyzeCodeSnippet = asyncHandler(async (req, res) => {
  const body = z
    .object({
      code: z.string().min(1).max(100000),
      language: z.string().trim().min(1).max(40).default("javascript"),
    })
    .strict()
    .parse(req.body);
  const ai = await reviewCodeAI(body);
  const usage = {
    userId: req.prismaUserId,
    featureName: "DSA_REVIEW",
    credits: CREDIT_COSTS.DSA_REVIEW,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  };
  await consumeCredits(usage);
  const review = await prisma.codeReview.create({
    data: {
      userId: req.prismaUserId,
      code: body.code,
      language: body.language,
      complexity: classifyComplexity(body.code),
      score: ai.data.score,
      feedback: ai.data.review,
    },
  });
  return successResponse(res, "Code reviewed", review, 201);
});
