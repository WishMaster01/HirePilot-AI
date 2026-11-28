import { callAIJson } from "./baseAI.service.js";
import { buildProjectAnalyzerPrompt } from "../../ai/prompts/projectAnalyzer.prompt.js";

export const analyzeProjectAI = async ({ githubUrl }) => {
  const result = await callAIJson({
    prompt: buildProjectAnalyzerPrompt({ githubUrl }),
    schemaName: "projectAnalyzer",
  });
  const data = result.data;
  result.data = {
    projectScore: data.projectScore,
    architectureReview:
      data.architectureReview ||
      (data.architectureScore !== undefined ||
      data.productionReadinessScore !== undefined ||
      data.strengths ||
      data.weaknesses ||
      data.securityIssues
        ? {
            architectureScore: data.architectureScore,
            productionReadinessScore: data.productionReadinessScore,
            strengths: data.strengths || [],
            weaknesses: data.weaknesses || [],
            securityIssues: data.securityIssues || [],
          }
        : undefined),
    resumeValueScore: data.resumeValueScore,
    suggestions:
      data.suggestions ||
      (data.missingFeatures ||
      data.scalabilitySuggestions ||
      data.improvementRoadmap ||
      data.resumeDescription
        ? {
            missingFeatures: data.missingFeatures || [],
            scalabilitySuggestions: data.scalabilitySuggestions || [],
            improvementRoadmap: data.improvementRoadmap || [],
            resumeDescription: data.resumeDescription,
          }
        : undefined),
    interviewQuestions: data.interviewQuestions,
  };
  return result;
};
