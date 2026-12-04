import { callAIJson } from "./baseAI.service.js";
import { buildVideoAnalysisPrompt } from "../../ai/prompts/videoAnalysis.prompt.js";

export const analyzeVideoAI = async ({ interviewId, metadata }) => {
  const transcript = String(metadata?.transcript || "");
  const safeMetadata = {
    targetRole: metadata?.targetRole,
    interviewType: metadata?.interviewType,
    difficulty: metadata?.difficulty,
    durationSeconds: metadata?.durationSeconds,
  };
  const result = await callAIJson({
    prompt: buildVideoAnalysisPrompt(transcript, {
      interviewId,
      ...safeMetadata,
    }),
    schemaName: "videoAnalysis",
  });
  const data = result.data;
  result.data = {
    eyeContact: data.eyeContact ?? data.eyeContactScore,
    speakingSpeed: data.speakingSpeed ?? data.speakingSpeedScore,
    confidence: data.confidence ?? data.confidenceScore,
    facialExpression: data.facialExpression ?? data.facialExpressionScore,
    fillerWords: Array.isArray(data.fillerWords)
      ? data.fillerWords.length
      : data.fillerWords,
    communicationSkills: data.communicationSkills ?? data.communicationScore,
    professionalismScore: data.professionalismScore,
    report: data.report,
  };
  return result;
};
