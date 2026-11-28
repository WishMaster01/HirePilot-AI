import { callAIJson } from "./baseAI.service.js";
import {
  buildContextualVideoInterviewPrompt,
  buildProfileTrainingQuestionPrompt,
} from "../../ai/prompts/interview.prompt.js";

export const generateContextualVideoInterviewAI = async (payload) => {
  const result = await callAIJson({
    prompt: buildContextualVideoInterviewPrompt(payload),
    schemaName: "contextualVideoInterview",
  });
  result.data.questions = result.data.questions.map((question, index) => ({
    question: question.question,
    source: question.source,
    type: question.type,
    difficulty: question.difficulty || payload.difficulty,
    expectedAnswerPoints: question.expectedAnswerPoints || [],
    followUps: question.followUps || [],
    evaluationCriteria: question.evaluationCriteria || [],
    timeLimit: question.timeLimit,
    order: index,
  }));
  return result;
};

export const generateProfileTrainingQuestionsAI = (payload) =>
  callAIJson({
    prompt: buildProfileTrainingQuestionPrompt(payload),
    schemaName: "profileTrainingQuestions",
  });
