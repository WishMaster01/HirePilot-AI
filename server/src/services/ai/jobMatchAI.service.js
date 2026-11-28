import { callAIJson } from "./baseAI.service.js";
import { buildJobMatchingPrompt } from "../../ai/prompts/jobMatching.prompt.js";

export const analyzeJobMatchAI = async ({ resumeText, targetRoles = [] }) => {
  const roles = targetRoles.length
    ? targetRoles
    : ["Frontend Developer Intern", "Graduate SDE", "Full Stack Developer"];
  const result = await callAIJson({
    prompt: buildJobMatchingPrompt(
      { targetRoles },
      resumeText,
      roles.map((role) => ({ title: role, company: "" })),
    ),
    schemaName: "jobMatching",
  });
  const data = result.data;
  result.data = {
    ...data,
    matches: data.matches?.length
      ? data.matches
      : data.matchedJobs.map((job) => ({
          role: job.title,
          company: job.company,
          jobType: "Recommended Role",
          matchPercentage: job.matchPercentage,
          extractedSkills: job.matchedSkills || [],
          missingSkills: job.missingSkills || [],
          suggestions: {
            reason: job.reason,
            improvementPlan: data.improvementPlan || [],
          },
        })),
  };
  return result;
};
