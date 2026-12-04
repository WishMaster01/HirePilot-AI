import prisma from "../../config/prisma.js";
import { analyzeVideoAI } from "../../services/ai/videoAnalysisAI.service.js";
import { CREDIT_COSTS } from "../../services/credit.service.js";
import {
  calculateCommunicationScore,
  calculatePauseScore,
  calculateWordsPerMinute,
  countFillerWords,
} from "../../shared/algorithms/videoMetrics.algorithm.js";

const LEASE_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const claimNextVideoAnalysisJob = async () => {
  const staleBefore = new Date(Date.now() - LEASE_MS);
  await prisma.aIJob.updateMany({
    where: {
      feature: "VIDEO_ANALYSIS",
      status: "PROCESSING",
      attempts: { gte: MAX_ATTEMPTS },
      claimedAt: { lt: staleBefore },
    },
    data: {
      status: "FAILED",
      claimedAt: null,
      errorCode: "AI_ANALYSIS_FAILED",
      payload: {},
    },
  });
  return prisma.$transaction(async (tx) => {
    const candidates = await tx.aIJob.findMany({
      where: {
        feature: "VIDEO_ANALYSIS",
        OR: [
          { status: "PENDING" },
          { status: "PROCESSING", claimedAt: { lt: staleBefore } },
        ],
        attempts: { lt: MAX_ATTEMPTS },
      },
      orderBy: { createdAt: "asc" },
      take: 5,
    });
    for (const candidate of candidates) {
      const claimed = await tx.aIJob.updateMany({
        where: {
          id: candidate.id,
          OR: [
            { status: "PENDING" },
            { status: "PROCESSING", claimedAt: { lt: staleBefore } },
          ],
        },
        data: {
          status: "PROCESSING",
          claimedAt: new Date(),
          attempts: { increment: 1 },
        },
      });
      if (claimed.count === 1)
        return tx.aIJob.findUnique({ where: { id: candidate.id } });
    }
    return null;
  });
};

export const processVideoAnalysisJob = async (job) => {
  const payload = job.payload;
  const interview = await prisma.interview.findFirst({
    where: { id: payload.interviewId, userId: job.userId },
    select: { id: true },
  });
  if (!interview) {
    await prisma.aIJob.update({
      where: { id: job.id },
      data: { status: "FAILED", errorCode: "INTERVIEW_NOT_FOUND", payload: {} },
    });
    return null;
  }
  const ai = await analyzeVideoAI({
    interviewId: payload.interviewId,
    metadata: payload,
  });
  const wpm = calculateWordsPerMinute(
    payload.transcript || "",
    Number(payload.durationSeconds) || 60,
  );
  const fillerCount = countFillerWords(payload.transcript || "");
  const pauseScore = calculatePauseScore(payload.pauses || []);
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
  const result = await prisma.$transaction(async (tx) => {
    const existingUsage = await tx.aICreditUsage.findFirst({
      where: { requestId: job.id },
    });
    if (existingUsage?.status === "SUCCESS") {
      const saved = await tx.videoAnalysis.findFirst({
        where: { interviewId: payload.interviewId, userId: job.userId },
      });
      if (saved) {
        const completed = { ...saved, algorithmAnalysis };
        await tx.aIJob.update({
          where: { id: job.id },
          data: {
            status: "SUCCEEDED",
            result: completed,
            errorCode: null,
            payload: {},
          },
        });
        return completed;
      }
      const retryDebit = await tx.user.updateMany({
        where: {
          id: job.userId,
          isActive: true,
          credits: { gte: CREDIT_COSTS.VIDEO_ANALYSIS },
        },
        data: { credits: { decrement: CREDIT_COSTS.VIDEO_ANALYSIS } },
      });
      if (retryDebit.count !== 1) {
        const activeUser = await tx.user.findFirst({
          where: { id: job.userId, isActive: true },
          select: { id: true },
        });
        if (!existingUsage)
          await tx.aICreditUsage.create({
            data: {
              userId: job.userId,
              featureName: "VIDEO_ANALYSIS",
              creditsConsumed: CREDIT_COSTS.VIDEO_ANALYSIS,
              tokensUsed: ai.tokensUsed,
              estimatedCostUsd: ai.estimatedCostUsd,
              provider: ai.provider,
              model: ai.model,
              requestId: job.id,
              latencyMs: ai.latencyMs,
              status: "BLOCKED",
              metadata: {
                reason: activeUser
                  ? "INSUFFICIENT_CREDITS_AFTER_RECOVERY"
                  : "INACTIVE_USER",
              },
            },
          });
        await tx.aIJob.update({
          where: { id: job.id },
          data: {
            status: "BLOCKED",
            errorCode: activeUser ? "INSUFFICIENT_CREDITS" : "ACCOUNT_INACTIVE",
            payload: {},
          },
        });
        return null;
      }
      const retryResult = await tx.videoAnalysis.upsert({
        where: { interviewId: payload.interviewId },
        update: {
          ...ai.data,
          communicationSkills:
            ai.data.communicationSkills || algorithmAnalysis.communicationScore,
          report: { aiAnalysis: ai.data, algorithmAnalysis },
        },
        create: {
          ...ai.data,
          communicationSkills:
            ai.data.communicationSkills || algorithmAnalysis.communicationScore,
          report: { aiAnalysis: ai.data, algorithmAnalysis },
          userId: job.userId,
          interviewId: payload.interviewId,
        },
      });
      const recovered = { ...retryResult, algorithmAnalysis };
      await tx.aIJob.update({
        where: { id: job.id },
        data: {
          status: "SUCCEEDED",
          result: recovered,
          errorCode: null,
          payload: {},
        },
      });
      return recovered;
    }

    const debit = await tx.user.updateMany({
      where: {
        id: job.userId,
        isActive: true,
        credits: { gte: CREDIT_COSTS.VIDEO_ANALYSIS },
      },
      data: { credits: { decrement: CREDIT_COSTS.VIDEO_ANALYSIS } },
    });
    if (debit.count !== 1) {
      const activeUser = await tx.user.findFirst({
        where: { id: job.userId, isActive: true },
        select: { id: true },
      });
      await tx.aICreditUsage.create({
        data: {
          userId: job.userId,
          featureName: "VIDEO_ANALYSIS",
          creditsConsumed: CREDIT_COSTS.VIDEO_ANALYSIS,
          tokensUsed: ai.tokensUsed,
          estimatedCostUsd: ai.estimatedCostUsd,
          provider: ai.provider,
          model: ai.model,
          requestId: job.id,
          latencyMs: ai.latencyMs,
          status: "BLOCKED",
          metadata: {
            reason: activeUser ? "INSUFFICIENT_CREDITS" : "INACTIVE_USER",
          },
        },
      });
      await tx.aIJob.update({
        where: { id: job.id },
        data: {
          status: "BLOCKED",
          errorCode: activeUser ? "INSUFFICIENT_CREDITS" : "ACCOUNT_INACTIVE",
          payload: {},
        },
      });
      return null;
    }

    await tx.aICreditUsage.create({
      data: {
        userId: job.userId,
        featureName: "VIDEO_ANALYSIS",
        creditsConsumed: CREDIT_COSTS.VIDEO_ANALYSIS,
        tokensUsed: ai.tokensUsed,
        estimatedCostUsd: ai.estimatedCostUsd,
        provider: ai.provider,
        model: ai.model,
        requestId: job.id,
        latencyMs: ai.latencyMs,
        status: "SUCCESS",
      },
    });
    const data = {
      ...ai.data,
      communicationSkills:
        ai.data.communicationSkills || algorithmAnalysis.communicationScore,
      report: { aiAnalysis: ai.data, algorithmAnalysis },
    };
    const analysis = await tx.videoAnalysis.upsert({
      where: { interviewId: payload.interviewId },
      update: data,
      create: { ...data, userId: job.userId, interviewId: payload.interviewId },
    });
    const completed = { ...analysis, algorithmAnalysis };
    await tx.aIJob.update({
      where: { id: job.id },
      data: {
        status: "SUCCEEDED",
        result: completed,
        errorCode: null,
        payload: {},
      },
    });
    return completed;
  });
  return result;
};

export const runVideoAnalysisWorker = async ({ signal } = {}) => {
  console.info(
    JSON.stringify({ type: "worker_started", worker: "video_analysis" }),
  );
  while (!signal?.aborted) {
    try {
      const job = await claimNextVideoAnalysisJob();
      if (!job) {
        await delay(1000);
        continue;
      }
      try {
        await processVideoAnalysisJob(job);
      } catch (error) {
        const retry = job.attempts < MAX_ATTEMPTS && error?.statusCode !== 402;
        await prisma.aIJob.updateMany({
          where: { id: job.id, status: "PROCESSING" },
          data: {
            status: retry ? "PENDING" : "FAILED",
            claimedAt: null,
            errorCode: "AI_ANALYSIS_FAILED",
            ...(retry ? {} : { payload: {} }),
          },
        });
        console.error(
          JSON.stringify({
            type: "ai_job_failed",
            jobId: job.id,
            feature: job.feature,
            attempts: job.attempts,
            retry,
          }),
        );
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          type: "ai_worker_error",
          message: error?.message || "worker error",
        }),
      );
      await delay(2000);
    }
  }
  console.info(
    JSON.stringify({ type: "worker_stopped", worker: "video_analysis" }),
  );
};
