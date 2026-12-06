import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { analyzeLinkedInAI } from "../../services/ai/linkedInAI.service.js";

import { findMissingLinkedInKeywords } from "../../shared/algorithms/keywordMatching.algorithm.js";
import { calculateLinkedInScore } from "../../shared/algorithms/weightedScoring.algorithm.js";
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

export const analyzeLinkedIn = asyncHandler(async (req, res) => {
  const body = z
    .object({
      profileUrl: z.string().url().max(500).optional(),
      headline: z.string().max(500).optional(),
      about: z.string().max(20000).optional(),
      profileText: z.string().max(30000).optional(),
      keywords: z.array(z.string().max(100)).max(200).optional(),
      targetRoleKeywords: z.array(z.string().max(100)).max(200).optional(),
    })
    .strict()
    .parse(req.body);
  if (
    ![body.headline, body.about, body.profileText].some((value) =>
      value?.trim(),
    )
  )
    throw Object.assign(
      new Error(
        "Provide your headline, about section, or profile text. A profile URL is not fetched.",
      ),
      { statusCode: 400 },
    );
  const [careerProfile, skills, resume, projects] = await Promise.all([
    prisma.careerProfile.findUnique({
      where: { userId: req.prismaUserId },
      include: {
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 10,
        },
      },
    }),
    prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: { name: true },
    }),
    prisma.resume.findFirst({
      where: { userId: req.prismaUserId },
      orderBy: { updatedAt: "desc" },
      select: { content: true },
    }),
    prisma.projectAnalysis.findMany({
      where: { userId: req.prismaUserId },
      select: {
        githubUrl: true,
        projectScore: true,
        resumeValueScore: true,
        architectureReview: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 3,
    }),
  ]);
  const primaryRole =
    careerProfile?.targetRoles?.find((item) => item.isPrimary) ||
    careerProfile?.targetRoles?.[0] ||
    null;
  const linkedinText = [body.headline, body.about, body.profileText]
    .filter(Boolean)
    .join(" ");
  const projectContext = projects.map((project) =>
    JSON.stringify({
      githubUrl: project.githubUrl,
      projectScore: project.projectScore,
      resumeValueScore: project.resumeValueScore,
      analysis: project.architectureReview,
    }).slice(0, 1800),
  );
  const profileText = [
    linkedinText.slice(0, 10000),
    resume?.content?.slice(0, 14000),
    ...projectContext,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 30000);
  const roleKeywords = [
    ...(primaryRole?.roleTitle ? [primaryRole.roleTitle] : []),
    ...(primaryRole?.requiredSkills || []),
    ...(primaryRole?.preferredTechnologies || []),
  ];
  const keywords = [
    ...new Set([
      ...(body.keywords || []),
      ...(body.targetRoleKeywords || []),
      ...roleKeywords,
      ...skills.map((item) => item.name),
    ]),
  ];
  const ai = await analyzeLinkedInAI({
    ...body,
    profileText,
    targetRoleKeywords: [
      ...new Set([
        ...(body.targetRoleKeywords || []),
        ...roleKeywords,
        ...(!roleKeywords.length ? careerProfile?.interests || [] : []),
      ]),
    ],
  });
  const algorithmAnalysis = {
    linkedInScore: calculateLinkedInScore(linkedinText, keywords),
    missingKeywords: findMissingLinkedInKeywords(linkedinText, keywords),
  };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "LINKEDIN_ANALYSIS",
    credits: CREDIT_COSTS.LINKEDIN_ANALYSIS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const analysis = await prisma.linkedInAnalysis.create({
    data: {
      userId: req.prismaUserId,
      profileUrl: body.profileUrl,
      ...ai.data,
      recruiterVisibilityScore: algorithmAnalysis.linkedInScore,
      suggestions: {
        ...(ai.data.suggestions || {}),
        algorithmAnalysis,
        aiGeneratedReview: ai.data,
        intelligenceSource: "CAREER_DNA_RESUME_PROJECTS",
        targetRole: primaryRole?.roleTitle || null,
        evidenceSources: {
          resumeIncluded: Boolean(resume?.content),
          projectAnalysisCount: projects.length,
          savedSkillCount: skills.length,
        },
      },
    },
  });
  return successResponse(
    res,
    "LinkedIn analyzed",
    { ...analysis, algorithmAnalysis },
    201,
  );
});

export const listLinkedInAnalyses = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [analyses, total] = await Promise.all([
    prisma.linkedInAnalysis.findMany({
      where: userWhere(req),
      select: {
        id: true,
        profileUrl: true,
        headline: true,
        keywords: true,
        recruiterVisibilityScore: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.linkedInAnalysis.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(
    res,
    "LinkedIn analyses fetched",
    analyses,
    total,
    page,
  );
});

export const getLinkedInAnalysis = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "LinkedIn analysis fetched",
    await assertOwned("linkedInAnalysis", req.params.id, req.prismaUserId),
  ),
);
