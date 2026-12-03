import { callGeminiProvider } from "./providers/gemini.provider.js";
import { callOpenRouterProvider } from "./providers/openrouter.provider.js";
import { z } from "zod";

const score = z.coerce.number().finite().min(0).max(100);
const stringList = z.array(z.string().max(2000)).max(200);
const outputSchemas = {
  resumeAnalysis: z
    .object({
      score: score.optional(),
      missingSkills: stringList.optional(),
      missingKeywords: stringList.optional(),
      missingProjects: stringList.optional(),
      certifications: stringList.optional(),
      suggestions: z.unknown().optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [data.score, data.resumeScore, data.atsScore].some(
          (value) => value !== undefined,
        ),
      "A resume score is required.",
    ),
  resumeRewrite: z
    .object({
      rewrittenContent: z.string().min(1).optional(),
      improvedSummary: z.string().min(1).optional(),
      score: score.optional(),
      suggestions: z.unknown().optional(),
    })
    .passthrough()
    .refine(
      (data) => Boolean(data.rewrittenContent || data.improvedSummary),
      "Rewritten resume content is required.",
    ),
  keywordOptimization: z
    .object({
      score: score.optional(),
      missingKeywords: stringList.optional(),
      suggestions: z.unknown().optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        data.score !== undefined ||
        data.missingKeywords !== undefined ||
        data.suggestions !== undefined,
      "Keyword analysis is required.",
    ),
  careerProfileAnalysis: z
    .object({
      careerScore: score.optional(),
      strengthScore: score.optional(),
      employabilityScore: score.optional(),
      readinessScore: score.optional(),
      weaknessAnalysis: z.unknown().optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [
          data.careerScore,
          data.employabilityScore,
          data.readinessScore,
          data.strengthScore,
          data.weaknessAnalysis,
        ].some((value) => value !== undefined),
      "Career analysis fields are required.",
    ),
  jobMatching: z
    .object({
      matches: z.array(z.unknown()).optional(),
      matchedJobs: z.array(z.unknown()).optional(),
    })
    .passthrough()
    .refine(
      (data) => Boolean(data.matches?.length || data.matchedJobs?.length),
      "At least one job match is required.",
    ),
  contextualVideoInterview: z
    .object({
      questions: z
        .array(z.object({ question: z.string().min(1) }).passthrough())
        .min(1),
      interviewTitle: z.string().optional(),
    })
    .passthrough(),
  profileTrainingQuestions: z
    .object({
      topicBuckets: z
        .array(
          z
            .object({
              topic: z.string().min(1),
              questions: z
                .array(z.object({ question: z.string().min(1) }).passthrough())
                .min(1),
            })
            .passthrough(),
        )
        .min(1),
    })
    .passthrough(),
  interviewQuestions: z
    .object({
      questions: z
        .array(
          z.union([
            z
              .string()
              .min(1)
              .transform((question) => ({ question })),
            z.object({ question: z.string().min(1) }).passthrough(),
          ]),
        )
        .length(5),
    })
    .passthrough(),
  resumeExtraction: z.object({
    role: z.string().max(160).optional(),
    experience: z.string().max(100).optional(),
    projects: z.array(z.string().max(500)).max(30).default([]),
    skills: z.array(z.string().max(100)).max(100).default([]),
  }),
  interviewFeedback: z
    .object({
      confidence: score.optional(),
      communication: score.optional(),
      correctness: score.optional(),
      finalScore: score.optional(),
      feedback: z.string().trim().min(1).optional(),
      strengths: stringList.optional(),
      improvementTips: stringList.optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [data.finalScore, data.score].some((value) => value !== undefined) &&
        Boolean(
          data.feedback?.trim() ||
          data.strengths?.some((item) => item.trim()) ||
          data.improvementTips?.some((item) => item.trim()),
        ),
      "Interview scores and feedback are required.",
    ),
  roadmap: z
    .object({
      role: z.string().optional(),
      targetRole: z.string().optional(),
      summary: z.string().optional(),
      timeline: z.string().optional(),
      steps: z
        .array(
          z.union([
            z
              .string()
              .min(1)
              .transform((title) => ({ title })),
            z.object({ title: z.string().min(1) }).passthrough(),
          ]),
        )
        .optional(),
      phases: z
        .array(
          z
            .object({
              phaseTitle: z.string().min(1),
              duration: z.string().optional(),
              milestones: z.array(z.string()).optional(),
              skills: stringList.optional(),
              topics: stringList.optional(),
              resources: stringList.optional(),
              certifications: stringList.optional(),
              projects: stringList.optional(),
            })
            .passthrough(),
        )
        .optional(),
    })
    .passthrough()
    .refine(
      (data) => Boolean(data.steps?.length || data.phases?.length),
      "Roadmap steps are required.",
    ),
  videoAnalysis: z
    .object({
      eyeContact: score.optional(),
      speakingSpeed: score.optional(),
      confidence: score.optional(),
      facialExpression: score.optional(),
      communicationSkills: score.optional(),
      professionalismScore: score.optional(),
      fillerWords: z.union([score, stringList]).optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [
          data.eyeContact,
          data.eyeContactScore,
          data.speakingSpeed,
          data.speakingSpeedScore,
          data.confidence,
          data.confidenceScore,
          data.facialExpression,
          data.facialExpressionScore,
          data.communicationSkills,
          data.communicationScore,
          data.professionalismScore,
        ].some((value) => value !== undefined),
      "Video metrics are required.",
    ),
  dsaAssessment: z
    .object({
      score: score.optional(),
      strengths: stringList.optional(),
      weaknesses: stringList.optional(),
    })
    .passthrough()
    .refine(
      (data) => data.score !== undefined || data.dsaScore !== undefined,
      "DSA score is required.",
    ),
  codeReview: z
    .object({ score: score.optional(), review: z.unknown().optional() })
    .passthrough()
    .refine(
      (data) =>
        data.score !== undefined ||
        data.codeQualityScore !== undefined ||
        data.review !== undefined ||
        data.summary !== undefined,
      "Code review feedback is required.",
    ),
  projectAnalyzer: z
    .object({
      projectScore: score.optional(),
      resumeValueScore: score.optional(),
      suggestions: z.unknown().optional(),
      architectureReview: z.unknown().optional(),
      interviewQuestions: stringList.optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [
          data.projectScore,
          data.architectureScore,
          data.resumeValueScore,
          data.architectureReview,
          data.suggestions,
        ].some((value) => value !== undefined),
      "Project analysis is required.",
    ),
  linkedInAnalysis: z
    .object({
      recruiterVisibilityScore: score.optional(),
      keywords: stringList.optional(),
      skills: stringList.optional(),
      headline: z.string().optional(),
      about: z.string().optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        [
          data.recruiterVisibilityScore,
          data.headline,
          data.about,
          data.skills,
        ].some((value) => value !== undefined),
      "LinkedIn analysis is required.",
    ),
  placementReport: z
    .object({
      successProbability: score.optional(),
      risks: stringList.optional(),
      weeklyProgress: z.unknown().optional(),
    })
    .passthrough()
    .refine(
      (data) =>
        data.successProbability !== undefined ||
        data.risks !== undefined ||
        data.weeklyProgress !== undefined,
      "Placement report content is required.",
    ),
  mentorChat: z
    .object({
      answer: z.string().min(1).optional(),
      reply: z.string().min(1).optional(),
      suggestedActions: stringList.optional(),
    })
    .passthrough()
    .refine(
      (data) => Boolean(data.answer || data.reply),
      "Mentor answer is required.",
    ),
};
export const validateStructuredOutput = (value, schemaName) => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("AI response must be a JSON object.");
  const schema = outputSchemas[schemaName];
  if (!schema)
    throw new Error(
      `No validation schema is registered for AI output: ${schemaName || "unknown"}.`,
    );
  const output = schema.parse(value);
  const scoreFields = [
    "score",
    "resumeScore",
    "atsScore",
    "careerScore",
    "strengthScore",
    "employabilityScore",
    "readinessScore",
    "matchPercentage",
    "matchScore",
    "confidence",
    "confidenceScore",
    "communication",
    "communicationScore",
    "correctness",
    "technicalScore",
    "finalScore",
    "eyeContact",
    "eyeContactScore",
    "speakingSpeed",
    "speakingSpeedScore",
    "facialExpression",
    "facialExpressionScore",
    "communicationSkills",
    "professionalismScore",
    "projectScore",
    "resumeValueScore",
    "architectureScore",
    "productionReadinessScore",
    "dsaScore",
    "codeQualityScore",
    "recruiterVisibilityScore",
  ];
  for (const field of scoreFields)
    if (output[field] !== undefined) output[field] = score.parse(output[field]);
  const listFields = [
    "missingSkills",
    "missingKeywords",
    "missingProjects",
    "certifications",
    "suggestions",
    "strengths",
    "weaknesses",
    "keywords",
    "skills",
    "projects",
    "questions",
    "steps",
    "matches",
    "recommendations",
    "improvements",
    "practicePlan",
  ];
  for (const field of listFields)
    if (output[field] !== undefined && !Array.isArray(output[field]))
      throw new Error(`AI field ${field} must be an array.`);
  for (const field of [
    "missingSkills",
    "missingKeywords",
    "missingProjects",
    "certifications",
    "suggestions",
    "strengths",
    "weaknesses",
    "keywords",
    "skills",
    "projects",
    "improvements",
    "practicePlan",
  ])
    if (Array.isArray(output[field]))
      output[field] = stringList.parse(output[field]);
  if (
    schemaName === "interviewQuestions" &&
    (!Array.isArray(output.questions) ||
      output.questions.length < 1 ||
      output.questions.some((item) =>
        typeof item === "string"
          ? !item.trim()
          : !item || typeof item.question !== "string" || !item.question.trim(),
      ))
  )
    throw new Error("AI interview questions have an invalid structure.");
  if (
    schemaName === "jobMatching" &&
    output.matches !== undefined &&
    output.matches.some(
      (item) =>
        !item ||
        (typeof item.role !== "string" && typeof item.title !== "string"),
    )
  )
    throw new Error("AI job matches have an invalid structure.");
  if (
    schemaName === "jobMatching" &&
    output.matchedJobs !== undefined &&
    output.matchedJobs.some(
      (item) =>
        !item ||
        (typeof item.role !== "string" && typeof item.title !== "string"),
    )
  )
    throw new Error("AI matched jobs have an invalid structure.");
  if (
    schemaName === "roadmap" &&
    output.steps !== undefined &&
    output.steps.some((item) => !item || typeof item.title !== "string")
  )
    throw new Error("AI roadmap steps have an invalid structure.");
  return output;
};

const stripCodeFences = (text = "") =>
  String(text)
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

const extractJsonCandidate = (text = "") => {
  const cleaned = stripCodeFences(text);
  if (cleaned.startsWith("{") || cleaned.startsWith("[")) {
    return cleaned;
  }

  const objectStart = cleaned.indexOf("{");
  const objectEnd = cleaned.lastIndexOf("}");
  if (objectStart !== -1 && objectEnd !== -1 && objectEnd > objectStart) {
    return cleaned.slice(objectStart, objectEnd + 1);
  }

  const arrayStart = cleaned.indexOf("[");
  const arrayEnd = cleaned.lastIndexOf("]");
  if (arrayStart !== -1 && arrayEnd !== -1 && arrayEnd > arrayStart) {
    return cleaned.slice(arrayStart, arrayEnd + 1);
  }

  return cleaned;
};

export const safeJsonParse = (rawText) => {
  try {
    return JSON.parse(extractJsonCandidate(rawText));
  } catch (error) {
    const parseError = new Error("AI response was not valid JSON.");
    parseError.cause = error;
    throw parseError;
  }
};

const buildRepairPrompt = ({ rawText, schemaName }) => `
You are repairing an AI response for HirePilot AI.
Return only valid JSON. Do not use markdown. Do not add explanations.
Schema name: ${schemaName || "unknown"}

Broken response:
${rawText}
`;

export const callAIProvider = async ({ provider, prompt }) => {
  const selectedProvider = String(
    provider || process.env.AI_PROVIDER || "gemini",
  ).toLowerCase();

  if (selectedProvider === "openrouter") {
    return callOpenRouterProvider(prompt);
  }

  if (selectedProvider === "gemini") {
    return callGeminiProvider(prompt);
  }

  throw new Error(`Unsupported AI provider: ${selectedProvider}`);
};

export const generateAIResponse = async ({
  provider,
  prompt,
  schemaName,
} = {}) => {
  try {
    if (!prompt || !String(prompt).trim()) {
      throw new Error("AI prompt is required.");
    }

    const firstResponse = await callAIProvider({ provider, prompt });
    const raw = firstResponse.text;

    try {
      return {
        success: true,
        data: validateStructuredOutput(safeJsonParse(raw), schemaName),
        raw,
        provider: String(
          provider || process.env.AI_PROVIDER || "gemini",
        ).toLowerCase(),
        model: firstResponse.model,
        tokensUsed: firstResponse.tokensUsed,
        estimatedCostUsd: firstResponse.estimatedCostUsd,
      };
    } catch {
      const repairPrompt = buildRepairPrompt({ rawText: raw, schemaName });
      const repairResponse = await callAIProvider({
        provider,
        prompt: repairPrompt,
      });
      const repairedRaw = repairResponse.text;
      const repairedData = validateStructuredOutput(
        safeJsonParse(repairedRaw),
        schemaName,
      );
      return {
        success: true,
        data: repairedData,
        raw: repairedRaw,
        provider: String(
          provider || process.env.AI_PROVIDER || "gemini",
        ).toLowerCase(),
        model: repairResponse.model,
        tokensUsed:
          (firstResponse.tokensUsed || 0) + (repairResponse.tokensUsed || 0) ||
          undefined,
        estimatedCostUsd: [
          firstResponse.estimatedCostUsd,
          repairResponse.estimatedCostUsd,
        ].every(Number.isFinite)
          ? firstResponse.estimatedCostUsd + repairResponse.estimatedCostUsd
          : undefined,
      };
    }
  } catch (error) {
    return {
      success: false,
      message: "AI generation failed",
      error: error.message || "Unknown AI error",
    };
  }
};
