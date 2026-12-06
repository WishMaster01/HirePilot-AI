const jsonRules = `Return JSON only. Do not use markdown. Do not include explanations outside JSON. Use scores from 0 to 100.`;

export const buildRoadmapPrompt = ({
  currentSkills,
  targetRole,
  timeline,
  experienceLevel,
  careerContext,
} = {}) => `
Create a practical career roadmap for a job seeker.
Include skill phases, projects, resources, milestones, and weekly execution.
${jsonRules}

Context:
${JSON.stringify({ currentSkills, targetRole, timeline, experienceLevel, careerContext }, null, 2)}

Use saved evidence and the supplied gaps and weak areas to prioritize the plan. Treat completed roadmap steps as learning activity, not proof of mastery. Do not claim the user has skills absent from currentSkills. Keep the order adaptive and role-specific; include concrete deliverables and practice.
Use completedLearning to avoid repeating completed work when it is no longer a current gap. If evidence still shows a gap, recommend the next level of practice rather than claiming the gap is closed.

JSON shape:
{
  "targetRole": "",
  "timeline": "",
  "roadmapScore": 0,
  "phases": [
    {
      "phaseTitle": "",
      "duration": "",
      "skills": [],
      "topics": [],
      "projects": [],
      "resources": [],
      "milestones": []
    }
  ],
  "certifications": [],
  "finalProjects": [],
  "weeklyPlan": []
}
`;
