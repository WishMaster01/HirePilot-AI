import { callAIJson } from "./baseAI.service.js";
import { buildLinkedInAnalysisPrompt } from "../../ai/prompts/linkedin.prompt.js";

export const analyzeLinkedInAI = async ({ profileUrl, profileText, targetRoleKeywords = [] }) => {
  const result = await callAIJson({
    prompt: buildLinkedInAnalysisPrompt(
      profileText || profileUrl,
      targetRoleKeywords.length ? targetRoleKeywords.join(", ") : "target role",
    ),
    schemaName: "linkedInAnalysis",
  });
  const data = result.data;
  result.data = {
    ...data,
    about: data.about || data.aboutSection,
    suggestions: data.suggestions || data.improvements,
  };
  return result;
};
