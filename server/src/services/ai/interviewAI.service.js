import { callAIJson } from "./baseAI.service.js";
import {
  buildInterviewFeedbackPrompt,
  buildInterviewQuestionPrompt,
} from "../../ai/prompts/interview.prompt.js";

export const generateInterviewQuestionsAI = async ({
  role,
  experience,
  mode,
  company,
  difficulty,
  careerContext,
}) => {
  const result = await callAIJson({
    prompt: buildInterviewQuestionPrompt({
      role,
      interviewType: mode,
      company,
      difficulty,
      techStack: [
        ...(careerContext?.skills || []).map((item) =>
          typeof item === "string" ? item : item.name,
        ),
        ...(careerContext?.suppliedSkills || []),
      ],
      experience: careerContext?.experience || experience,
      careerContext,
    }),
    schemaName: "interviewQuestions",
  });
  const data = result.data;
  result.data = {
    ...data,
    questions: data.questions.map((item, index) => ({
      question: item.question,
      difficulty:
        item.difficulty ||
        (index < 2 ? "easy" : index < 4 ? "medium" : difficulty || "hard"),
      timeLimit: item.timeLimit || [60, 60, 90, 90, 120][index] || 90,
      order: item.order ?? index,
    })),
  };
  return result;
};

export const generateInterviewFeedbackAI = async ({ question, answer }) => {
  const result = await callAIJson({
    prompt: buildInterviewFeedbackPrompt({ question, answer }),
    schemaName: "interviewFeedback",
  });
  const data = result.data;
  const feedback =
    data.feedback ||
    [...(data.strengths || []), ...(data.improvementTips || [])]
      .slice(0, 3)
      .join(" ");
  result.data = Object.fromEntries(
    Object.entries({
      topic: data.topic,
      confidence: data.confidence ?? data.confidenceScore,
      communication: data.communication ?? data.communicationScore,
      correctness: data.correctness ?? data.technicalScore,
      finalScore: data.finalScore ?? data.score,
      feedback,
      weaknesses: data.weaknesses,
      strengths: data.strengths,
      improvementTips: data.improvementTips ?? data.areasToImprove,
    }).filter(([, value]) => value !== undefined),
  );
  return result;
};
