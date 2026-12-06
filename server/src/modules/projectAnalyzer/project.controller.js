import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { analyzeProjectAI } from "../../services/ai/projectAnalyzerAI.service.js";

import {
  calculateArchitectureScore,
  detectMissingProjectFiles,
  detectProjectLayers,
  traverseProjectTree,
} from "../../shared/algorithms/projectTree.algorithm.js";
import { detectHardcodedSecrets } from "../../shared/algorithms/securityRisk.algorithm.js";
import { calculateProjectResumeValue } from "../../shared/algorithms/weightedScoring.algorithm.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";
import {
  extractDeclaredTechnologies,
  recordCareerSkillEvidence,
} from "../careerProfile/careerDNA.service.js";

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

export const analyzeProject = asyncHandler(async (req, res) => {
  const body = z
    .object({
      githubUrl: z.string().url().max(500),
      filePaths: z.array(z.string().max(500)).max(2000).optional(),
      fileTree: z.array(z.unknown()).max(2000).optional(),
      readme: z.string().max(30000).optional(),
      packageJson: z.record(z.string(), z.unknown()).optional(),
      fileContents: z
        .array(
          z
            .object({
              path: z.string().max(500),
              content: z.string().max(100000),
            })
            .passthrough(),
        )
        .max(200)
        .optional(),
    })
    .strict()
    .parse(req.body);
  if (
    !body.readme &&
    !body.packageJson &&
    !body.filePaths?.length &&
    !body.fileTree?.length &&
    !body.fileContents?.length
  )
    throw Object.assign(
      new Error(
        "Provide repository evidence (README, package manifest, file structure, or source files). A URL alone is not fetched or analyzed.",
      ),
      { statusCode: 400 },
    );
  const [careerProfile, savedSkills] = await Promise.all([
    prisma.careerProfile.findUnique({
      where: { userId: req.prismaUserId },
      include: {
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 5,
        },
      },
    }),
    prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: { name: true, level: true, confidenceLevel: true },
      take: 100,
    }),
  ]);
  const primaryRole =
    careerProfile?.targetRoles?.find((item) => item.isPrimary) ||
    careerProfile?.targetRoles?.[0] ||
    null;
  const ai = await analyzeProjectAI({
    ...body,
    careerContext: {
      targetRole: primaryRole
        ? {
            roleTitle: primaryRole.roleTitle,
            seniority: primaryRole.seniority,
            requiredSkills: primaryRole.requiredSkills,
            preferredTechnologies: primaryRole.preferredTechnologies,
          }
        : null,
      existingSkills: savedSkills.map(({ name, level, confidenceLevel }) => ({
        name,
        level,
        confidence: confidenceLevel,
      })),
    },
  });
  const filePaths = body.filePaths || traverseProjectTree(body.fileTree || []);
  const hasFileStructure = Boolean(
    body.filePaths?.length || body.fileTree?.length,
  );
  const architectureScore = hasFileStructure
    ? calculateArchitectureScore({ filePaths })
    : null;
  const securityFindings = detectHardcodedSecrets(body.fileContents || []);
  const algorithmAnalysis = {
    filePaths,
    layers: detectProjectLayers(filePaths),
    missingFiles: hasFileStructure ? detectMissingProjectFiles(filePaths) : [],
    architectureScore,
    securityFindings,
    resumeValueScore: hasFileStructure
      ? calculateProjectResumeValue({
          architectureScore,
          completenessScore:
            100 - detectMissingProjectFiles(filePaths).length * 20,
          securityRiskScore: securityFindings.length * 25,
        })
      : null,
  };
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "PROJECT_ANALYSIS",
    credits: CREDIT_COSTS.PROJECT_ANALYSIS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const technologies = extractDeclaredTechnologies(body.packageJson);
  const analysis = await prisma.$transaction(
    async (tx) => {
      const saved = await tx.projectAnalysis.create({
        data: {
          userId: req.prismaUserId,
          githubUrl: body.githubUrl,
          ...ai.data,
          projectScore: algorithmAnalysis.architectureScore,
          resumeValueScore: algorithmAnalysis.resumeValueScore,
          suggestions: {
            ...(ai.data.suggestions || {}),
            aiGeneratedReview: ai.data,
          },
          architectureReview: {
            aiAnalysis: ai.data.architectureReview,
            algorithmAnalysis,
          },
        },
      });
      for (const skillName of technologies) {
        await recordCareerSkillEvidence(tx, {
          userId: req.prismaUserId,
          skillName,
          category: "TECHNOLOGY",
          sourceType: "PROJECT",
          sourceId: saved.id,
          origin: "DETERMINISTIC",
          claim: `Declared dependency in analyzed project manifest: ${skillName}.`,
          qualityScore: 75,
          sourceUpdatedAt: saved.updatedAt,
        });
      }
      return saved;
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(
    res,
    "Project analyzed",
    { ...analysis, algorithmAnalysis },
    201,
  );
});

export const generatePortfolioSuggestions = asyncHandler(async (req, res) => {
  const body = z
    .object({
      githubUrl: z.string().url().max(500),
      role: z.string().max(160).optional(),
    })
    .strict()
    .parse(req.body);
  const ai = await analyzeProjectAI({
    githubUrl: body.githubUrl,
    role: body.role,
  });
  const raw = ai.data.suggestions;
  const suggestions = (
    Array.isArray(raw)
      ? raw
      : [
          ...(raw?.missingFeatures || []),
          ...(raw?.scalabilitySuggestions || []),
          ...(raw?.improvementRoadmap || []),
        ]
  )
    .map((item) =>
      typeof item === "string" ? item : item?.title || item?.description || "",
    )
    .filter(Boolean)
    .slice(0, 20);
  if (!suggestions.length)
    throw Object.assign(
      new Error("AI did not return usable portfolio suggestions"),
      { statusCode: 502 },
    );
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "PROJECT_ANALYSIS",
    credits: CREDIT_COSTS.PROJECT_ANALYSIS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const records = await prisma.portfolioSuggestion.createMany({
    data: suggestions.map((title, index) => ({
      userId: req.prismaUserId,
      title: title.slice(0, 200),
      description: `Suggested for ${body.role || "your target role"} based on project ${body.githubUrl}.`,
      priority: Math.max(1, 90 - index * 4),
      metadata: { githubUrl: body.githubUrl },
    })),
  });
  return successResponse(res, "Portfolio suggestions generated", {
    count: records.count,
    suggestions,
  });
});

export const listProjectAnalyses = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [analyses, total] = await Promise.all([
    prisma.projectAnalysis.findMany({
      where: userWhere(req),
      select: {
        id: true,
        githubUrl: true,
        projectScore: true,
        resumeValueScore: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.projectAnalysis.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(
    res,
    "Project analyses fetched",
    analyses,
    total,
    page,
  );
});

export const getProjectAnalysis = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Project analysis fetched",
    await assertOwned("projectAnalysis", req.params.id, req.prismaUserId),
  ),
);

export const deleteProjectAnalysis = asyncHandler(async (req, res) => {
  const result = await prisma.projectAnalysis.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Project analysis not found"), {
      statusCode: 404,
    });
  return successResponse(res, "Project analysis deleted");
});
