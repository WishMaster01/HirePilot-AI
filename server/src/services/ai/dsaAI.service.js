import { callAIJson } from "./baseAI.service.js";
import {
  buildDSAAssessmentPrompt,
  buildDSAFeedbackPrompt,
} from "../../ai/prompts/dsa.prompt.js";
import { buildCodeReviewPrompt } from "../../ai/prompts/codeReview.prompt.js";

export const assessDsaAI = async ({ topic, answers }) => {
  const result = await callAIJson({
    prompt: buildDSAAssessmentPrompt({ solvedTopics: topic || answers }),
    schemaName: "dsaAssessment",
  });
  const data = result.data;
  result.data = {
    ...data,
    topic: data.topic || topic || "DSA",
    score: data.score ?? data.dsaScore,
    strengths: data.strengths || data.strongTopics || [],
    weaknesses: data.weaknesses || data.weakTopics || [],
  };
  return result;
};

export const reviewCodeAI = async ({ code, language }) => {
  const result = await callAIJson({
    prompt:
      code?.length > 200
        ? buildCodeReviewPrompt({
            code,
            language,
            projectContext: "DSA solution review",
          })
        : buildDSAFeedbackPrompt({ code, language }),
    schemaName: "codeReview",
  });
  const data = result.data;
  result.data = {
    ...data,
    score: data.score ?? data.codeQualityScore ?? data.dsaScore,
    review: data.review || {
      correctness: data.solutionFeedback || data.summary,
      complexity: [data.timeComplexity, data.spaceComplexity]
        .filter(Boolean)
        .join(" / "),
      readability: data.bestPracticeSuggestions || data.optimizedApproach,
      bugs: data.bugs || [],
      securityIssues: data.securityIssues || [],
      performanceIssues: data.performanceIssues || [],
      language,
    },
  };
  return result;
};
