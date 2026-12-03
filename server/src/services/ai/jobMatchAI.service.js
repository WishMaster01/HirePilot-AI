import { callAIJson } from "./baseAI.service.js";
import { buildJobMatchingPrompt } from "../../ai/prompts/jobMatching.prompt.js";

export const analyzeJobMatchAI = async ({ resumeText, targetRoles = [], jobs = [], userProfile = {} }) => {
  const roles = targetRoles;
  if (!roles.length && !jobs.length) throw Object.assign(new Error("Provide at least one target role or job listing."), { statusCode: 400 });
  const result = await callAIJson({
    prompt: buildJobMatchingPrompt(
      { ...userProfile, targetRoles },
      resumeText,
      jobs.length ? jobs : roles.map((role) => ({ title: role, company: "" })),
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
