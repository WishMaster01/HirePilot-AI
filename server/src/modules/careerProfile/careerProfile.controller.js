import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";
import { analyzeCareerProfileAI } from "../../services/ai/careerProfileAI.service.js";

import {
  calculateCareerScore,
  calculateEmployabilityScore,
} from "../../shared/algorithms/weightedScoring.algorithm.js";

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

export const createCareerProfile = asyncHandler(async (req, res) => {
  const body = parse(
    z.object({
      education: z.string().optional(),
      techStack: z.array(z.string()).default([]),
      projects: z.array(z.string()).default([]),
      experience: z.string().optional(),
      interests: z.array(z.string()).default([]),
    }),
    req.body,
  );
  const profile = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: body,
    create: { ...body, userId: req.prismaUserId },
  });
  return successResponse(res, "Career profile saved", profile, 201);
});

export const getCareerProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
  });
  return successResponse(res, "Career profile fetched", profile);
});

const scoreCard = (
  score,
  evidence,
  explanation,
  recommendation,
  nextAction,
  source = "ALGORITHMIC",
) => ({
  score: evidence.length ? score : null,
  evidence,
  explanation: evidence.length
    ? explanation
    : "Not enough saved activity to calculate this score yet.",
  recommendation,
  nextAction,
  source,
});

export const getCareerIntelligence = asyncHandler(async (req, res) => {
  const userId = req.prismaUserId;
  const [
    user,
    profile,
    resumes,
    interviews,
    dsa,
    submissions,
    projects,
    placements,
    placementStatusCounts,
    skills,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: {
          select: {
            resumes: true,
            interviews: true,
            dsaAssessments: true,
            codingSubmissions: true,
            projectAnalyses: true,
            placementApplications: true,
          },
        },
      },
    }),
    prisma.careerProfile.findUnique({
      where: { userId },
      select: {
        education: true,
        techStack: true,
        projects: true,
        experience: true,
        interests: true,
        updatedAt: true,
      },
    }),
    prisma.resume.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        fileName: true,
        fileSize: true,
        createdAt: true,
        updatedAt: true,
        analyses: {
          select: { score: true, suggestions: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.interview.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        feedback: { select: { finalScore: true }, take: 10 },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.dSAAssessment.findMany({
      where: { userId },
      select: { topic: true, score: true, weaknesses: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.codingSubmission.findMany({
      where: { userId },
      select: {
        id: true,
        score: true,
        language: true,
        topic: true,
        timeSpentSeconds: true,
        mistakes: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.projectAnalysis.findMany({
      where: { userId },
      select: { id: true, architectureReview: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.placementApplication.findMany({
      where: { userId },
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.placementApplication.groupBy({
      by: ["status"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.userSkill.findMany({
      where: { userId },
      select: { name: true, level: true, source: true },
      orderBy: { name: "asc" },
      take: 200,
    }),
  ]);
  const latestResume = resumes[0];
  const latestResumeAnalysis = latestResume?.analyses?.[0];
  const resumeAlgorithm = latestResumeAnalysis?.suggestions?.algorithmAnalysis;
  const resumeScore =
    resumeAlgorithm?.keywordScore ?? resumeAlgorithm?.atsScore;
  const feedback = interviews.flatMap((item) => item.feedback || []);
  const averageInterviewScore = feedback.length
    ? Math.round(
        feedback.reduce((sum, item) => sum + (item.finalScore || 0), 0) /
          feedback.length,
      )
    : null;
  const reviewedSubmissions = submissions.filter((item) =>
    Number.isFinite(item.score),
  );
  const dsaScores = [
    ...dsa.map((item) => item.score),
    ...reviewedSubmissions.map((item) => item.score),
  ];
  const averageDsa = dsaScores.length
    ? Math.round(
        dsaScores.reduce((sum, score) => sum + score, 0) / dsaScores.length,
      )
    : null;
  const projectEvidence = projects
    .map(
      (item) => item.architectureReview?.algorithmAnalysis?.architectureScore,
    )
    .filter(Number.isFinite);
  const projectScore = projectEvidence.length
    ? Math.round(
        projectEvidence.reduce((sum, value) => sum + value, 0) /
          projectEvidence.length,
      )
    : null;
  const data = {
    user,
    profile,
    resumes,
    interviews,
    dsa,
    submissions,
    projects,
    placements,
    placementMetrics: {
      applications: user?._count.placementApplications || 0,
      interviewConversion: user?._count.placementApplications
        ? Math.round(
            (placementStatusCounts
              .filter((item) =>
                ["INTERVIEW", "TECHNICAL", "HR", "OFFER"].includes(item.status),
              )
              .reduce((sum, item) => sum + item._count._all, 0) /
              user._count.placementApplications) *
              100,
          )
        : null,
      offerRate: user?._count.placementApplications
        ? Math.round(
            ((placementStatusCounts.find((item) => item.status === "OFFER")
              ?._count._all || 0) /
              user._count.placementApplications) *
              100,
          )
        : null,
      responseRate: user?._count.placementApplications
        ? Math.round(
            ((user._count.placementApplications -
              (placementStatusCounts.find((item) => item.status === "APPLIED")
                ?._count._all || 0)) /
              user._count.placementApplications) *
              100,
          )
        : null,
      rejectionRate: user?._count.placementApplications
        ? Math.round(
            ((placementStatusCounts.find((item) => item.status === "REJECTED")
              ?._count._all || 0) /
              user._count.placementApplications) *
              100,
          )
        : null,
      source: "ALGORITHMIC",
    },
    skills,
  };
  const profileFields = [
    profile?.education,
    profile?.experience,
    profile?.techStack?.length,
    profile?.projects?.length,
    profile?.interests?.length,
    skills.length,
  ].filter(Boolean).length;
  const cards = {
    technicalSkills: scoreCard(
      null,
      skills.map(
        (item) => `${item.name}${item.level ? ` (${item.level})` : ""}`,
      ),
      "Skills are saved, but no proficiency or target-role evidence is available to calculate a defensible score.",
      "Record proficiency and add target roles with required skills.",
      "Update skills and target roles",
    ),
    dsa: scoreCard(
      averageDsa,
      [
        ...dsa.map((item) => `${item.topic}: ${item.score}/100 assessment`),
        ...reviewedSubmissions.map(
          (item) =>
            `${item.topic || item.language} code review: ${item.score}/100`,
        ),
        ...submissions
          .filter((item) => !Number.isFinite(item.score))
          .map(
            (item) =>
              `${item.topic || item.language} attempt saved, not yet reviewed`,
          ),
      ],
      "Average of saved AI evaluated assessments and code reviews. Unreviewed attempts are listed as activity, not scored.",
      "Review saved attempts and practice the topics where scored history is weaker.",
      "Submit code for review or complete a DSA assessment",
      "AI_GENERATED",
    ),
    resume: scoreCard(
      resumeScore ?? null,
      latestResumeAnalysis && resumeAlgorithm
        ? [
            `${latestResume.title}: ${resumeAlgorithm.matchedKeywords?.length || 0} matched target keywords`,
          ]
        : [],
      "Algorithmically calculated keyword coverage from the latest saved analysis and its target keywords.",
      "Run analysis against a specific job description to measure relevant keyword coverage.",
      "Analyze a resume against a target role",
    ),
    projects: scoreCard(
      projectScore,
      projectEvidence.map(
        (value) => `Repository architecture checklist: ${value}/100`,
      ),
      "Algorithmic score from saved file structure evidence; AI review scores are not substituted.",
      "Add project structure and address detected architecture gaps.",
      "Analyze a project",
    ),
    interview: scoreCard(
      averageInterviewScore,
      feedback.map(
        (item) => `Interview feedback: ${item.finalScore ?? "scored"}`,
      ),
      "Average of persisted AI interview feedback scores.",
      "Use feedback weaknesses to choose your next practice session.",
      "Complete an interview and request feedback",
      "AI_GENERATED",
    ),
    profileCompleteness: scoreCard(
      Math.round((profileFields / 6) * 100),
      [
        profile?.education && "education saved",
        profile?.experience && "experience saved",
        skills.length && `${skills.length} skills saved`,
        profile?.projects?.length &&
          `${profile.projects.length} projects saved`,
        profile?.interests?.length && "interests saved",
      ].filter(Boolean),
      "Counts populated profile sections and saved skills; it measures completeness, not ability.",
      "Fill the missing profile sections to personalize recommendations.",
      "Complete your Career Profile",
    ),
    jobReadiness: scoreCard(
      null,
      [],
      "No validated job readiness formula is available yet; this is withheld rather than guessed.",
      "Build evidence across your profile, resume, projects, and interview practice.",
      "Add profile information and complete your first analysis",
    ),
  };
  const readinessEvidence = [
    cards.dsa,
    cards.resume,
    cards.projects,
    cards.interview,
  ].filter((card) => card.score !== null);
  const jobReadinessScore =
    readinessEvidence.length >= 2
      ? Math.round(
          readinessEvidence.reduce((sum, card) => sum + card.score, 0) /
            readinessEvidence.length,
        )
      : null;
  cards.jobReadiness = scoreCard(
    jobReadinessScore,
    readinessEvidence.map((card) => `${card.source}: ${card.explanation}`),
    "Average of at least two saved DSA, resume, project, or interview measures. Missing measures are excluded.",
    "Improve the lowest evidence-backed area and build evidence in missing areas.",
    "Review the lowest scored dimension and its next action",
    "HYBRID",
  );
  const dna = {
    targetRoles: profile?.interests || [],
    education: profile?.education || null,
    experience: profile?.experience || null,
    skills: [
      ...new Map([
        ...skills.map((item) => [
          item.name.toLowerCase(),
          { name: item.name, level: item.level, source: item.source },
        ]),
        ...(profile?.techStack || []).map((name) => [
          name.toLowerCase(),
          { name, level: null, source: "career profile" },
        ]),
      ]).values(),
    ],
    projects: profile?.projects || [],
    evidence: {
      resumes: user?._count.resumes || 0,
      interviews: user?._count.interviews || 0,
      dsaAssessments: user?._count.dsaAssessments || 0,
      reviewedSubmissions: user?._count.codingSubmissions || 0,
      projectAnalyses: user?._count.projectAnalyses || 0,
      applications: user?._count.placementApplications || 0,
    },
    updatedAt: profile?.updatedAt || null,
  };
  return successResponse(res, "Career intelligence fetched", {
    data,
    dna,
    dimensions: cards,
    readiness: {
      score: jobReadinessScore,
      source: "HYBRID",
      explanation:
        "Average of at least two evidence-backed DSA, resume, project, or interview measures. Missing dimensions are excluded; profile completeness is reported separately.",
    },
  });
});

export const updateCareerProfile = asyncHandler(async (req, res) => {
  const body = parse(
    z
      .object({
        education: z.string().max(10000).optional(),
        techStack: z.array(z.string().max(100)).max(100).optional(),
        projects: z.array(z.string().max(2000)).max(100).optional(),
        experience: z.string().max(20000).optional(),
        interests: z.array(z.string().max(200)).max(100).optional(),
      })
      .strict(),
    req.body,
  );
  const profile = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: body,
    create: {
      ...body,
      userId: req.prismaUserId,
      techStack: body.techStack || [],
      projects: body.projects || [],
      interests: body.interests || [],
    },
  });
  return successResponse(res, "Career profile updated", profile);
});

export const analyzeCareerProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
  });
  const body = z
    .object({
      education: z.string().max(10000).optional(),
      techStack: z.array(z.string().max(100)).max(100).optional(),
      projects: z.array(z.string().max(2000)).max(100).optional(),
      experience: z.string().max(20000).optional(),
      interests: z.array(z.string().max(200)).max(100).optional(),
    })
    .strict()
    .parse(req.body);
  const sourceProfile = profile || body;
  const algorithmAnalysis = {
    careerScore: calculateCareerScore(sourceProfile),
    employabilityScore: calculateEmployabilityScore(sourceProfile),
  };
  const ai = await analyzeCareerProfileAI(sourceProfile);
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "CAREER_PROFILE_ANALYZE",
    credits: CREDIT_COSTS.CAREER_PROFILE_ANALYZE,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
  });
  const updated = await prisma.careerProfile.upsert({
    where: { userId: req.prismaUserId },
    update: {
      ...(!profile ? body : {}),
      careerScore: ai.data.careerScore ?? algorithmAnalysis.careerScore,
      strengthScore: ai.data.strengthScore,
      weaknessAnalysis: ai.data.weaknessAnalysis,
      employabilityScore:
        ai.data.employabilityScore ?? algorithmAnalysis.employabilityScore,
      readinessScore: ai.data.readinessScore,
      analysis: { aiAnalysis: ai.data, algorithmAnalysis },
    },
    create: {
      userId: req.prismaUserId,
      techStack: body.techStack || [],
      projects: body.projects || [],
      interests: body.interests || [],
      education: body.education,
      experience: body.experience,
      careerScore: ai.data.careerScore ?? algorithmAnalysis.careerScore,
      strengthScore: ai.data.strengthScore,
      weaknessAnalysis: ai.data.weaknessAnalysis,
      employabilityScore:
        ai.data.employabilityScore ?? algorithmAnalysis.employabilityScore,
      readinessScore: ai.data.readinessScore,
      analysis: { aiAnalysis: ai.data, algorithmAnalysis },
    },
  });
  return successResponse(res, "Career profile analyzed", {
    ...updated,
    algorithmAnalysis,
  });
});
