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
import { getPagination, paginatedResponse } from "../../shared/pagination.js";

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
  const [profile, resumes, interviews, dsa, placements, roadmaps, skills] =
    await Promise.all([
      prisma.careerProfile.findUnique({ where: { userId: req.prismaUserId } }),
      prisma.resume.findMany({
        where: { userId: req.prismaUserId },
        include: { analyses: { orderBy: { createdAt: "desc" }, take: 1 } },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
      prisma.interview.findMany({
        where: { userId: req.prismaUserId },
        include: { feedback: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.dSAAssessment.findMany({
        where: { userId: req.prismaUserId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.placementApplication.findMany({
        where: { userId: req.prismaUserId },
        orderBy: { updatedAt: "desc" },
        take: 30,
      }),
      prisma.roadmap.findMany({
        where: { userId: req.prismaUserId },
        include: { steps: true },
        orderBy: { updatedAt: "desc" },
        take: 3,
      }),
      prisma.userSkill.findMany({
        where: { userId: req.prismaUserId },
        select: { name: true, level: true, category: true },
      }),
    ]);
  const contextItems = [
    { type: "career-profile", text: JSON.stringify(profile || {}) },
    { type: "skills", text: JSON.stringify(skills) },
    ...resumes.map((item) => ({
      type: "resume",
      text: JSON.stringify({ title: item.title, analysis: item.analyses[0] }),
    })),
    ...interviews.map((item) => ({
      type: "interview",
      text: JSON.stringify({
        role: item.role,
        status: item.status,
        feedback: item.feedback,
      }),
    })),
    ...dsa.map((item) => ({
      type: "dsa",
      text: JSON.stringify({
        topic: item.topic,
        score: item.score,
        weaknesses: item.weaknesses,
      }),
    })),
    ...placements.map((item) => ({
      type: "placement",
      text: JSON.stringify({
        company: item.company,
        role: item.role,
        status: item.status,
      }),
    })),
    ...roadmaps.map((item) => ({
      type: "roadmap",
      text: JSON.stringify({
        role: item.role,
        progress: item.progress,
        steps: item.steps,
      }),
    })),
  ];
  const rankedContext = rankRelevantUserContext(body.message, contextItems);
  const selectedContext = selectTopKContext(rankedContext, 5);
  const session = body.sessionId
    ? await assertOwned("mentorChatSession", body.sessionId, req.prismaUserId, {
        messages: { orderBy: { createdAt: "desc" }, take: 12 },
      })
    : null;
  const ai = await answerMentorAI({
    message: body.message,
    context: selectedContext,
    chatHistory: session?.messages?.reverse() || [],
  });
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
  const activeSession =
    session ||
    (await prisma.mentorChatSession.create({
      data: {
        userId: req.prismaUserId,
        title: body.message.slice(0, 60) || "Career mentor chat",
      },
    }));
  await prisma.mentorChatMessage.createMany({
    data: [
      { sessionId: activeSession.id, role: "user", content: body.message },
      {
        sessionId: activeSession.id,
        role: "assistant",
        content: ai.data.answer,
        metadata: { ...ai.data, algorithmAnalysis: { selectedContext } },
      },
    ],
  });
  return successResponse(res, "Mentor response generated", {
    sessionId: activeSession.id,
    ...ai.data,
    algorithmAnalysis: { selectedContext },
  });
});

export const listMentorSessions = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [sessions, total] = await Promise.all([
    prisma.mentorChatSession.findMany({
      where: userWhere(req),
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.mentorChatSession.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(
    res,
    "Mentor sessions fetched",
    sessions,
    total,
    page,
  );
});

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
