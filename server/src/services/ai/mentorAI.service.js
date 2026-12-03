import { callAIJson } from "./baseAI.service.js";
import { buildMentorChatPrompt } from "../../ai/prompts/mentor.prompt.js";

export const answerMentorAI = async ({ message, context, chatHistory }) => {
  const result = await callAIJson({
    prompt: buildMentorChatPrompt({
      userProfile: context,
      chatHistory,
      userMessage: message,
    }),
    schemaName: "mentorChat",
  });
  const data = result.data;
  result.data = {
    ...data,
    answer: data.answer || data.reply,
  };
  return result;
};
