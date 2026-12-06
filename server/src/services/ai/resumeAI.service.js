import { callAIJson } from "./baseAI.service.js";
import {
  buildKeywordOptimizationPrompt,
  buildResumeAnalysisPrompt,
  buildResumeRewritePrompt,
} from "../../ai/prompts/resume.prompt.js";

export const analyzeResumeAI = async ({ content, targetKeywords }) => {
  const result = await callAIJson({
    prompt: buildResumeAnalysisPrompt(content, targetKeywords),
    schemaName: "resumeAnalysis",
  });
  const data = result.data;
  result.data = {
    ...data,
    score: data.score ?? data.resumeScore ?? data.atsScore,
    certifications: data.certifications || data.missingCertifications,
    suggestions: data.suggestions || data.actionPlan || data.weaknesses,
    rewrittenContent: data.rewrittenContent || data.improvedSummary,
  };
  return result;
};

export const rewriteResumeAI = async ({ content, targetKeywords }) => {
  const result = await callAIJson({
    prompt: buildResumeRewritePrompt(content, targetKeywords || "target role"),
    schemaName: "resumeRewrite",
  });
  const data = result.data;
  result.data = {
    ...data,
    score: data.score ?? data.resumeScore ?? data.atsScore,
    rewrittenContent: data.rewrittenContent || data.improvedSummary,
    suggestions: data.suggestions || data.bulletImprovements || data.actionPlan,
  };
  return result;
};

export const optimizeKeywordsAI = async ({ content, targetKeywords }) => {
  const result = await callAIJson({
    prompt: buildKeywordOptimizationPrompt(content, targetKeywords),
    schemaName: "keywordOptimization",
  });
  const data = result.data;
  result.data = {
    ...data,
    score: data.score ?? data.resumeScore ?? data.atsScore,
    suggestions: data.suggestions || data.actionPlan,
  };
  return result;
};
