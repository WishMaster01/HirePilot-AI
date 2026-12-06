import { callAIJson } from "./baseAI.service.js";
import { buildRoadmapPrompt } from "../../ai/prompts/roadmap.prompt.js";

export const generateRoadmapAI = async ({
  role,
  timeline = "4 months",
  currentSkills = [],
  experienceLevel,
  careerContext = {},
}) => {
  const result = await callAIJson({
    prompt: buildRoadmapPrompt({
      targetRole: role,
      timeline,
      currentSkills,
      experienceLevel,
      careerContext,
    }),
    schemaName: "roadmap",
  });
  const data = result.data;
  result.data = {
    ...data,
    role: data.role || data.targetRole || role,
    steps: data.steps?.length
      ? data.steps
      : data.phases.map((phase, index) => ({
          title: phase.phaseTitle || `Phase ${index + 1}`,
          description:
            `${phase.duration || ""} ${phase.milestones?.join(", ") || ""}`.trim(),
          skills: phase.skills || [],
          technologies: phase.topics || [],
          courses: phase.resources || [],
          certifications: data.certifications || [],
          projects: phase.projects || [],
          order: index + 1,
        })),
  };
  return result;
};
