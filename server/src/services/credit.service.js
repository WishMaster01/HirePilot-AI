import prisma from "../config/prisma.js";

export const CREDIT_COSTS = {
  INTERVIEW_QUESTIONS: 5,
  CAREER_PROFILE_ANALYZE: 3,
  RESUME_ANALYZE: 2,
  RESUME_ATS_CHECK: 2,
  RESUME_REWRITE: 3,
  RESUME_KEYWORD_OPTIMIZE: 2,
  JOB_MATCH_ANALYZE: 3,
  INTERVIEW_FEEDBACK: 5,
  CONTEXTUAL_VIDEO_INTERVIEW: 6,
  PROFILE_INTERVIEW_TRAINING: 4,
  VIDEO_ANALYSIS: 8,
  ROADMAP_GENERATE: 3,
  DSA_ASSESSMENT: 3,
  DSA_REVIEW: 2,
  PROJECT_ANALYSIS: 4,
  LINKEDIN_ANALYSIS: 3,
  PLACEMENT_REPORT: 2,
  MENTOR_CHAT: 1,
};

export const consumeCreditsWithClient = async (
  client,
  {
    userId,
    featureName,
    credits,
    tokensUsed,
    estimatedCostUsd,
    provider,
    model,
    requestId,
    latencyMs,
    metadata,
  },
) => {
  const amount = Number(credits);
  if (!Number.isInteger(amount) || amount <= 0)
    throw Object.assign(new Error("Credit amount must be a positive integer"), {
      statusCode: 400,
    });
  const result = await client.$transaction(async (tx) => {
    const debit = await tx.user.updateMany({
      where: { id: userId, isActive: true, credits: { gte: amount } },
      data: { credits: { decrement: amount } },
    });
    if (debit.count !== 1) {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (user)
        await tx.aICreditUsage.create({
          data: {
            userId,
            featureName,
            creditsConsumed: amount,
            tokensUsed,
            estimatedCostUsd,
            provider,
            model,
            requestId,
            latencyMs,
            status: "BLOCKED",
            metadata,
          },
        });
      return { blocked: true };
    }
    const updatedUser = await tx.user.findUnique({ where: { id: userId } });
    const usage = await tx.aICreditUsage.create({
      data: {
        userId,
        featureName,
        creditsConsumed: amount,
        tokensUsed,
        estimatedCostUsd,
        provider,
        model,
        requestId,
        latencyMs,
        status: "SUCCESS",
        metadata,
      },
    });
    return { updatedUser, usage };
  });
  if (result.blocked)
    throw Object.assign(new Error("Insufficient AI credits"), {
      statusCode: 402,
    });
  return result;
};

export const consumeCredits = (args) => consumeCreditsWithClient(prisma, args);
