import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";

import { analyzeVideoAI } from "../../services/ai/videoAnalysisAI.service.js";

import {
  calculateCommunicationScore,
  calculatePauseScore,
  calculateWordsPerMinute,
  countFillerWords,
} from "../../shared/algorithms/videoMetrics.algorithm.js";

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

export const createVideoAnalysis = asyncHandler(async (req, res) => {
  const body = parse(z.object({ interviewId: z.string() }), req.body);
  const interview = await assertOwned(
    "interview",
    body.interviewId,
    req.prismaUserId,
  );
  const ai = await analyzeVideoAI({
    interviewId: body.interviewId,
    metadata: req.body,
  });
  const wpm = calculateWordsPerMinute(
    req.body.transcript || "",
    Number(req.body.durationSeconds) || 60,
  );
  const fillerCount = countFillerWords(req.body.transcript || "");
  const pauseScore = calculatePauseScore(req.body.pauses || []);
  const algorithmAnalysis = {
    wpm,
    fillerCount,
    pauseScore,
    communicationScore: calculateCommunicationScore({
      wpm,
      fillerCount,
      pauseScore,
      confidenceSignals: ai.data.confidence || 60,
    }),
  };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "VIDEO_ANALYSIS",
    credits: CREDIT_COSTS.VIDEO_ANALYSIS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const analysis = await prisma.videoAnalysis.upsert({
    where: { interviewId: interview.id },
    update: {
      ...ai.data,
      communicationSkills:
        ai.data.communicationSkills || algorithmAnalysis.communicationScore,
      report: { aiAnalysis: ai.data, algorithmAnalysis },
      fileUrl: req.file?.filename,
    },
    create: {
      ...ai.data,
      communicationSkills:
        ai.data.communicationSkills || algorithmAnalysis.communicationScore,
      report: { aiAnalysis: ai.data, algorithmAnalysis },
      userId: req.prismaUserId,
      interviewId: interview.id,
      fileUrl: req.file?.filename,
    },
  });
  return successResponse(
    res,
    "Video analysis saved",
    { ...analysis, algorithmAnalysis },
    201,
  );
});

export const enqueueVideoAnalysis = asyncHandler(async (req, res) => {
  const payloadSchema = z.object({
    interviewId: z.string().min(1),
    transcript: z.string().max(30000).default(""),
    durationSeconds: z.coerce.number().positive().max(7200).default(60),
    pauses: z
      .array(z.number().finite().nonnegative().max(7200))
      .max(500)
      .default([]),
    targetRole: z.string().max(160).optional(),
    interviewType: z.string().max(80).optional(),
    difficulty: z.string().max(80).optional(),
  });
  const payload = payloadSchema.parse(req.body);
  await assertOwned("interview", payload.interviewId, req.prismaUserId);
  const key = req.get("Idempotency-Key");
  if (key && (key.length > 128 || !/^[\w.:-]+$/.test(key)))
    throw Object.assign(
      new Error("Idempotency-Key must be 1 to 128 safe characters."),
      { statusCode: 400 },
    );
  let job;
  try {
    job = await prisma.aIJob.create({
      data: {
        userId: req.prismaUserId,
        feature: "VIDEO_ANALYSIS",
        idempotencyKey: key || null,
        payload,
      },
      select: { id: true, status: true, payload: true, createdAt: true },
    });
  } catch (error) {
    if (!key || error?.code !== "P2002") throw error;
    job = await prisma.aIJob.findUnique({
      where: {
        userId_feature_idempotencyKey: {
          userId: req.prismaUserId,
          feature: "VIDEO_ANALYSIS",
          idempotencyKey: key,
        },
      },
      select: { id: true, status: true, payload: true, createdAt: true },
    });
    if (!job) throw error;
    if (JSON.stringify(job.payload) !== JSON.stringify(payload))
      throw Object.assign(
        new Error(
          "This idempotency key was already used with different input.",
        ),
        { statusCode: 409 },
      );
  }
  return successResponse(
    res,
    "Video analysis queued",
    {
      id: job.id,
      status: job.status,
      createdAt: job.createdAt,
    },
    202,
  );
});

export const getVideoAnalysisJob = asyncHandler(async (req, res) => {
  const job = await prisma.aIJob.findFirst({
    where: {
      id: req.params.jobId,
      userId: req.prismaUserId,
      feature: "VIDEO_ANALYSIS",
    },
    select: {
      id: true,
      status: true,
      result: true,
      errorCode: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!job)
    throw Object.assign(new Error("Job not found"), { statusCode: 404 });
  if (job.status === "BLOCKED") {
    job.errorMessage =
      job.errorCode === "INSUFFICIENT_CREDITS"
        ? "There are not enough credits to run this analysis. Add credits and submit it again."
        : "This account cannot run the analysis. Contact support if you believe this is an error.";
  } else if (job.status === "FAILED") {
    job.errorMessage =
      "Video analysis could not be completed. Retry the request shortly.";
  }
  return successResponse(res, "Video analysis job fetched", job);
});

export const listVideoAnalysisJobs = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [jobs, total] = await Promise.all([
    prisma.aIJob.findMany({
      where: { userId: req.prismaUserId, feature: "VIDEO_ANALYSIS" },
      select: {
        id: true,
        status: true,
        errorCode: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.aIJob.count({
      where: { userId: req.prismaUserId, feature: "VIDEO_ANALYSIS" },
    }),
  ]);
  return paginatedResponse(
    res,
    "Video analysis jobs fetched",
    jobs.map((job) => ({
      ...job,
      ...(job.status === "FAILED"
        ? {
            errorMessage:
              "Video analysis could not be completed. Retry the request shortly.",
          }
        : {}),
      ...(job.status === "BLOCKED"
        ? {
            errorMessage:
              job.errorCode === "INSUFFICIENT_CREDITS"
                ? "There are not enough credits to run this analysis. Add credits and submit it again."
                : "This account cannot run the analysis. Contact support if you believe this is an error.",
          }
        : {}),
    })),
    total,
    page,
  );
});

export const getVideoAnalysis = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Video analysis fetched",
    await prisma.videoAnalysis.findFirst({
      where: { interviewId: req.params.interviewId, userId: req.prismaUserId },
    }),
  ),
);
