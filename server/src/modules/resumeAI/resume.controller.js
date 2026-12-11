import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import {
  analyzeResumeAI,
  optimizeKeywordsAI,
  rewriteResumeAI,
} from "../../services/ai/resumeAI.service.js";
import { callAIJson } from "../../services/ai/baseAI.service.js";
import { uploadFileToStorage } from "../../services/storage.service.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";
import { recordCareerSkillEvidence } from "../careerProfile/careerDNA.service.js";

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
  const hasExplicitTarget = Array.isArray(body.targetKeywords)
    ? body.targetKeywords.some((item) => item.trim())
    : Boolean(body.targetKeywords?.trim() || body.jobDescription?.trim());
  const [targetRole] = !hasExplicitTarget
    ? await prisma.careerTargetRole.findMany({
        where: { profile: { userId: req.prismaUserId } },
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        take: 1,
        select: {
          roleTitle: true,
          requiredSkills: true,
          preferredTechnologies: true,
        },
      })
    : [];
  const targetKeywords = Array.isArray(body.targetKeywords)
    ? body.targetKeywords.filter((item) => item.trim()).join(", ") ||
      body.jobDescription ||
      (targetRole
        ? [
            targetRole.roleTitle,
            ...targetRole.requiredSkills,
            ...targetRole.preferredTechnologies,
          ].join(", ")
        : undefined)
    : body.targetKeywords ||
      body.jobDescription ||
      (targetRole
        ? [
            targetRole.roleTitle,
            ...targetRole.requiredSkills,
            ...targetRole.preferredTechnologies,
          ].join(", ")
        : undefined);
  const ai = await aiFactory({ content: resume.content, targetKeywords });
  const extracted = await callAIJson({
    system:
      "Extract only career facts explicitly present. Do not infer skills. Return current role, experience, projects and skills.",
    user: resume.content.slice(0, 30000),
    schemaName: "resumeExtraction",
  });
  const algorithmAnalysis =
    body.jobDescription || targetKeywords
      ? calculateATSScore(
          resume.content || "",
          body.jobDescription || targetKeywords,
        )
      : null;
  if (algorithmAnalysis)
    algorithmAnalysis.resumeKeywordFrequency = extractKeywordFrequency(
      resume.content || "",
    );
  await consumeCredits({
    userId: req.prismaUserId,
    featureName,
    credits: CREDIT_COSTS[featureName],
    tokensUsed: (ai.tokensUsed || 0) + (extracted.tokensUsed || 0),
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: (ai.latencyMs || 0) + (extracted.latencyMs || 0),
    estimatedCostUsd:
      ai.estimatedCostUsd == null || extracted.estimatedCostUsd == null
        ? undefined
        : ai.estimatedCostUsd + extracted.estimatedCostUsd,
    metadata: { resumeId: resume.id },
  });
  await syncCareerDNA(
    req.prismaUserId,
    resume.id,
    extracted.data,
    resume.updatedAt,
  );
  if (type === "REWRITE" && ai.data.rewrittenContent) {
    await prisma.$transaction(async (tx) => {
      await tx.resumeVersion.create({
        data: {
          resumeId: resume.id,
          title: resume.title,
          content: resume.content,
          reason: "Before AI rewrite",
        },
      });
      await tx.resume.updateMany({
        where: { id: resume.id, userId: req.prismaUserId },
        data: { content: ai.data.rewrittenContent },
      });
    });
  }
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
      suggestions: {
        ...(ai.data.suggestions || ai.data),
        algorithmAnalysis,
        aiAnalysis: ai.data,
        careerExtraction: extracted.data,
      },
    },
  });
};

const syncCareerDNA = async (userId, resumeId, extracted, resumeUpdatedAt) =>
  prisma.$transaction(
    async (tx) => {
      const existing = await tx.careerProfile.findUnique({
        where: { userId },
        select: { experience: true },
      });
      for (const skillName of extracted.skills || []) {
        await recordCareerSkillEvidence(tx, {
          userId,
          skillName,
          sourceType: "RESUME",
          sourceId: resumeId,
          origin: "AI_DERIVED",
          claim: `Resume extraction detected ${skillName}.`,
          qualityScore: 35,
          sourceUpdatedAt: resumeUpdatedAt,
        });
      }
      return tx.careerProfile.upsert({
        where: { userId },
        update: {
          ...(extracted.experience && !existing?.experience
            ? {
                experience: extracted.experience,
                experienceOrigin: "AI_DERIVED",
              }
            : {}),
        },
        create: {
          userId,
          techStack: [],
          projects: [],
          interests: [],
          experience: extracted.experience,
          experienceOrigin: "AI_DERIVED",
        },
      });
    },
    { maxWait: 10000, timeout: 30000 },
  );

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
  const extension = path.extname(req.file.originalname).toLowerCase();
  let content = body.content || "";
  if (extension === ".pdf" && req.file.mimetype === "application/pdf") {
    const bytes = await fs.readFile(req.file.path);
    const document = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) })
      .promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const text = await page.getTextContent();
      pages.push(text.items.map((item) => item.str).join(" "));
    }
    content = pages.join(" ").replace(/\s+/g, " ").trim();
  } else if (extension === ".txt" && req.file.mimetype === "text/plain") {
    content = (await fs.readFile(req.file.path, "utf8")).slice(0, 100000);
  } else if (!content) {
    throw Object.assign(
      new Error(
        "Upload a text based PDF or plain text resume, or provide extracted text.",
      ),
      { statusCode: 400 },
    );
  }
  if (!content.trim())
    throw Object.assign(
      new Error("The uploaded resume contains no extractable text."),
      { statusCode: 400 },
    );
  const extracted = await callAIJson({
    system:
      "Extract only career facts explicitly present in this resume. Never infer proficiency or invent details. Return role, experience, projects and skills.",
    user: content.slice(0, 30000),
    schemaName: "resumeExtraction",
  });
  const stored = await uploadFileToStorage({
    filePath: req.file.path,
    fileName: req.file.filename,
    mimeType: req.file.mimetype,
  });
  const resume = await prisma.$transaction(async (tx) => {
    const createdResume = await tx.resume.create({
      data: {
        ...body,
        content: content.slice(0, 100000),
        userId: req.prismaUserId,
        fileName: req.file.filename,
        fileType: req.file.mimetype,
        fileSize: req.file.size,
        fileUrl: stored.fileUrl,
      },
    });
    return createdResume;
  });
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "RESUME_ANALYZE",
    credits: CREDIT_COSTS.RESUME_ANALYZE,
    tokensUsed: extracted.tokensUsed,
    provider: extracted.provider,
    model: extracted.model,
    requestId: req.id,
    latencyMs: extracted.latencyMs,
    estimatedCostUsd: extracted.estimatedCostUsd,
    metadata: { stage: "resume_extraction" },
  });
  await syncCareerDNA(
    req.prismaUserId,
    resume.id,
    extracted.data,
    resume.updatedAt,
  );
  return successResponse(res, "Resume created", resume, 201);
});

export const listResumes = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [resumes, total] = await Promise.all([
    prisma.resume.findMany({
      where: userWhere(req),
      select: {
        id: true,
        title: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        createdAt: true,
        updatedAt: true,
        analyses: {
          select: {
            id: true,
            type: true,
            score: true,
            missingSkills: true,
            missingKeywords: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        _count: { select: { versions: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.resume.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(res, "Resumes fetched", resumes, total, page);
});

export const getResume = asyncHandler(async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const resume = await assertOwned("resume", id, req.prismaUserId, {
    analyses: true,
    versions: { orderBy: { createdAt: "desc" } },
  });
  return successResponse(res, "Resume fetched", resume);
});

export const updateResume = asyncHandler(async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const current = await assertOwned("resume", id, req.prismaUserId);
  const body = parse(
    z
      .object({
        title: z.string().trim().min(1).max(160).optional(),
        content: z.string().max(100000).optional(),
      })
      .strict(),
    req.body,
  );
  if (body.content !== undefined && body.content !== current.content) {
    await prisma.$transaction(async (tx) => {
      await tx.resumeVersion.create({
        data: {
          resumeId: id,
          title: current.title,
          content: current.content,
          reason: "Before manual edit",
        },
      });
      await tx.resume.updateMany({
        where: { id, userId: req.prismaUserId },
        data: body,
      });
    });
  } else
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
