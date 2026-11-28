import { callAIJson } from "./baseAI.service.js";
import { buildCareerProfileAnalysisPrompt } from "../../ai/prompts/careerProfile.prompt.js";

export const analyzeCareerProfileAI = async (profile) => {
  const result = await callAIJson({
    prompt: buildCareerProfileAnalysisPrompt(profile),
    schemaName: "careerProfileAnalysis",
  });
  const data = result.data;
  result.data = {
    ...data,
    weaknessAnalysis: data.weaknessAnalysis || {
      weakAreas: data.weakAreas || [],
      missingSkills: data.missingSkills || [],
      nextSteps: data.nextSteps || [],
    },
  };
  return result;
};
