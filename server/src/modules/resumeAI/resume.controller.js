import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import {
  analyzeResumeAI,
  optimizeKeywordsAI,
  rewriteResumeAI,
} from "../../services/ai/resumeAI.service.js";

import {
  calculateATSScore,
  extractKeywordFrequency,
} from "../../shared/algorithms/keywordMatching.algorithm.js";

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

export const createResumeAnalysis = async (
  req,
  type,
  featureName,
  aiFactory,
) => {
  const body = z
    .object({
      resumeId: z.string().optional(),
      targetKeywords: z
        .union([z.string(), z.array(z.string().max(100)).max(100)])
        .optional(),
      jobDescription: z.string().max(30000).optional(),
      content: z.string().max(100000).optional(),
      resumeText: z.string().max(100000).optional(),
    })
    .strict()
    .parse(req.body);
  const id = req.params.id ? parse(idSchema, req.params).id : null;
  let resume;
  if (id) resume = await assertOwned("resume", id, req.prismaUserId);
  else if (body.resumeId) {
    resume = await prisma.resume.findFirst({
      where: { id: body.resumeId, userId: req.prismaUserId },
    });
    if (!resume)
      throw Object.assign(new Error("Resume not found"), { statusCode: 404 });
  } else {
    resume = await prisma.resume.create({
      data: {
        userId: req.prismaUserId,
        title: "Resume analysis",
        content: body.content || body.resumeText || "",
      },
    });
  }
  if (!resume.content)
    throw Object.assign(new Error("Resume content is required"), {
      statusCode: 400,
    });
  const targetKeywords = Array.isArray(body.targetKeywords)
    ? body.targetKeywords.join(", ")
    : body.targetKeywords || body.jobDescription;
  const ai = await aiFactory({ content: resume.content, targetKeywords });
  const algorithmAnalysis = calculateATSScore(
    resume.content || "",
    body.jobDescription || targetKeywords || "",
  );
  algorithmAnalysis.resumeKeywordFrequency = extractKeywordFrequency(
    resume.content || "",
  );
  await consumeCredits({
    userId: req.prismaUserId,
    featureName,
    credits: CREDIT_COSTS[featureName],
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
    metadata: { resumeId: resume.id },
  });
  return prisma.resumeAnalysis.create({
    data: {
      resumeId: resume.id,
      type,
      score: ai.data.score,
      missingSkills: ai.data.missingSkills || [],
      missingKeywords: ai.data.missingKeywords || [],
      missingProjects: ai.data.missingProjects || [],
      certifications: ai.data.certifications || [],
      rewrittenContent: ai.data.rewrittenContent,
      suggestions: { ...(ai.data.suggestions || ai.data), algorithmAnalysis },
    },
  });
};

export const createResume = asyncHandler(async (req, res) => {
  if (!req.file)
    throw Object.assign(new Error("Resume file is required."), {
      statusCode: 400,
    });
  const body = parse(
    z
      .object({
        title: z.string().trim().min(1).max(160),
        content: z.string().max(100000).optional(),
      })
      .strict(),
    req.body,
  );
  const resume = await prisma.resume.create({
    data: {
      ...body,
      userId: req.prismaUserId,
      fileName: req.file?.filename,
      fileType: req.file?.mimetype,
      fileSize: req.file?.size,
      fileUrl: req.file?.filename,
    },
  });
  return successResponse(res, "Resume created", resume, 201);
});

export const listResumes = asyncHandler(async (req, res) => {
  const resumes = await prisma.resume.findMany({
    where: userWhere(req),
    orderBy: { createdAt: "desc" },
  });
  return successResponse(res, "Resumes fetched", resumes);
});

export const getResume = asyncHandler(async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const resume = await assertOwned("resume", id, req.prismaUserId, {
    analyses: true,
  });
  return successResponse(res, "Resume fetched", resume);
});

export const updateResume = asyncHandler(async (req, res) => {
  const { id } = parse(idSchema, req.params);
  await assertOwned("resume", id, req.prismaUserId);
  const body = parse(
    z
      .object({
        title: z.string().trim().min(1).max(160).optional(),
        content: z.string().max(100000).optional(),
      })
      .strict(),
    req.body,
  );
  await prisma.resume.updateMany({
    where: { id, userId: req.prismaUserId },
    data: body,
  });
  const resume = await assertOwned("resume", id, req.prismaUserId);
  return successResponse(res, "Resume updated", resume);
});

export const deleteResume = asyncHandler(async (req, res) => {
  const { id } = parse(idSchema, req.params);
  await assertOwned("resume", id, req.prismaUserId);
  await prisma.resume.deleteMany({ where: { id, userId: req.prismaUserId } });
  return successResponse(res, "Resume deleted");
});

export const analyzeResume = asyncHandler(async (req, res) => {
  const analysis = await createResumeAnalysis(
    req,
    "ANALYZE",
    "RESUME_ANALYZE",
    analyzeResumeAI,
  );
  return successResponse(res, "Resume analyzed", analysis);
});

export const analyzeResumeGaps = analyzeResume;

export const atsCheckResume = asyncHandler(async (req, res) => {
  const analysis = await createResumeAnalysis(
    req,
    "ATS_CHECK",
    "RESUME_ATS_CHECK",
    analyzeResumeAI,
  );
  return successResponse(res, "ATS check complete", analysis);
});

export const rewriteResume = asyncHandler(async (req, res) => {
  const analysis = await createResumeAnalysis(
    req,
    "REWRITE",
    "RESUME_REWRITE",
    rewriteResumeAI,
  );
  return successResponse(res, "Resume rewritten", analysis);
});

export const keywordOptimizeResume = asyncHandler(async (req, res) => {
  const analysis = await createResumeAnalysis(
    req,
    "KEYWORD_OPTIMIZE",
    "RESUME_KEYWORD_OPTIMIZE",
    optimizeKeywordsAI,
  );
  return successResponse(res, "Resume keywords optimized", analysis);
});
