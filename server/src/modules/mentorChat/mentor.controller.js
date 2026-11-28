import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { answerMentorAI } from "../../services/ai/mentorAI.service.js";
import {
  rankRelevantUserContext,
  selectTopKContext,
} from "../../shared/algorithms/ranking.algorithm.js";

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

export const mentorChat = asyncHandler(async (req, res) => {
  const body = z
    .object({
      message: z.string().trim().min(1).max(10000),
      contextItems: z
        .array(z.record(z.string(), z.unknown()))
        .max(50)
        .optional(),
      sessionId: z.string().optional(),
    })
    .strict()
    .parse(req.body);
  const rankedContext = rankRelevantUserContext(
    body.message,
    body.contextItems || [],
  );
  const selectedContext = selectTopKContext(rankedContext, 5);
  const ai = await answerMentorAI({ ...body, selectedContext });
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "MENTOR_CHAT",
    credits: CREDIT_COSTS.MENTOR_CHAT,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const session = body.sessionId
    ? await assertOwned("mentorChatSession", body.sessionId, req.prismaUserId)
    : await prisma.mentorChatSession.create({
        data: {
          userId: req.prismaUserId,
          title: body.message.slice(0, 60) || "Career mentor chat",
        },
      });
  await prisma.mentorChatMessage.createMany({
    data: [
      { sessionId: session.id, role: "user", content: body.message },
      {
        sessionId: session.id,
        role: "assistant",
        content: ai.data.answer,
        metadata: { ...ai.data, algorithmAnalysis: { selectedContext } },
      },
    ],
  });
  return successResponse(res, "Mentor response generated", {
    sessionId: session.id,
    ...ai.data,
    algorithmAnalysis: { selectedContext },
  });
});

export const listMentorSessions = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Mentor sessions fetched",
    await prisma.mentorChatSession.findMany({
      where: userWhere(req),
      include: { messages: true },
      orderBy: { updatedAt: "desc" },
    }),
  ),
);

export const getMentorSession = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Mentor session fetched",
    await assertOwned("mentorChatSession", req.params.id, req.prismaUserId, {
      messages: true,
    }),
  ),
);

export const deleteMentorSession = asyncHandler(async (req, res) => {
  const result = await prisma.mentorChatSession.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Mentor session not found"), {
      statusCode: 404,
    });
  return successResponse(res, "Mentor session deleted");
});
