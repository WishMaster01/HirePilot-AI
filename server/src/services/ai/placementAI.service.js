import { callAIJson } from "./baseAI.service.js";
import { buildPlacementReportPrompt } from "../../ai/prompts/placementTracker.prompt.js";

export const generatePlacementReportAI = async ({ applications }) => {
  const result = await callAIJson({
    prompt: buildPlacementReportPrompt(applications),
    schemaName: "placementReport",
  });
  const data = result.data;
  result.data = {
    ...data,
    ...(data.weeklyProgress
      ? {}
      : {
          weeklyProgress: {
            report: data.weeklyProgressReport,
            stats: data.applicationStats || {},
            nextWeekPlan: data.nextWeekPlan || [],
          },
        }),
    risks: data.risks || data.weakStages,
  };
  return result;
};
