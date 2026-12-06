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
import { loadCareerIntelligence } from "../careerProfile/careerIntelligence.service.js";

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
  const intelligence = await loadCareerIntelligence(
    prisma,
    req.prismaUserId,
    new Date(),
    {
      resumes: 3,
      projects: 10,
      interviews: 10,
      assessments: 20,
      submissions: 30,
      jobs: 30,
      applications: 30,
      linkedIn: 3,
      roadmaps: 3,
      skills: 100,
      evidencePerSkill: 30,
    },
  );
  const profile = intelligence.sourceSummary.profile;
  const goals = profile?.goals || [];
  const targetRoles = profile?.targetRoles || [];
  const resumes = intelligence.data.resumes;
  const interviews = intelligence.data.interviews;
  const dsa = intelligence.data.dsa;
  const placements = intelligence.data.placements;
  const roadmaps = intelligence.data.roadmaps || [];
  const skills = intelligence.data.skills;
  const contextItems = [
    {
      type: "career-goals-and-target-role",
      text: JSON.stringify({
        targetRole:
          targetRoles.find((item) => item.isPrimary) || targetRoles[0] || null,
        goals: goals.filter((item) => item.status === "ACTIVE").slice(0, 3),
        education: profile?.education,
        experienceLevel: profile?.experienceLevel,
      }),
    },
    {
      type: "skills-and-evidence",
      text: JSON.stringify(
        skills
          .slice(0, 40)
          .map(({ name, level, confidenceLevel, evidence }) => ({
            name,
            level,
            confidence: confidenceLevel,
            sources: [
              ...new Set((evidence || []).map((item) => item.sourceType)),
            ],
          })),
      ),
    },
    {
      type: "career-intelligence-summary",
      text: JSON.stringify({
        readiness: {
          score: intelligence.readiness.score,
          confidence: intelligence.readiness.confidence,
        },
        strengths: intelligence.readiness.strengths.slice(0, 4),
        weaknesses: intelligence.readiness.weaknesses.slice(0, 4),
        largestSkillGaps: intelligence.targetRoleAnalysis.gaps.slice(0, 5),
        interviewWeaknessSignals: intelligence.interviewWeaknessSignals.slice(
          0,
          5,
        ),
        nextBestAction: intelligence.actions[0] || null,
        risks: intelligence.risks.slice(0, 3),
      }),
    },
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
    ...intelligence.data.projects.slice(0, 3).map((item) => ({
      type: "project-evidence",
      text: JSON.stringify({
        githubUrl: item.githubUrl,
        projectScore: item.projectScore,
        resumeValueScore: item.resumeValueScore,
        architectureReview: item.architectureReview,
      }),
    })),
    ...intelligence.data.jobs.slice(0, 5).map((item) => ({
      type: "job-match",
      text: JSON.stringify({
        role: item.role,
        company: item.company,
        matchPercentage: item.matchPercentage,
        missingSkills: item.missingSkills,
      }),
    })),
    ...(intelligence.data.linkedIn || []).slice(0, 1).map((item) => ({
      type: "linkedin-analysis",
      text: JSON.stringify({
        headline: item.headline,
        keywords: item.keywords,
        recruiterVisibilityScore: item.recruiterVisibilityScore,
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
