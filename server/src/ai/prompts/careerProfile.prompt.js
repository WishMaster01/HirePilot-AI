const jsonRules = `Return JSON only. Do not use markdown. Do not include explanations outside JSON. Use scores from 0 to 100.`;

export const buildCareerProfileAnalysisPrompt = (profile) => `
You are HirePilot AI, a career-tech coach for Indian and global job seekers.
Analyze this career profile and return qualitative strengths, weaknesses, missing skills, role hypotheses, and next steps. Do not return numerical career readiness, employability, or career scores; those are calculated from persisted evidence by the Career Intelligence engine.
${jsonRules}

Profile:
${JSON.stringify(profile || {}, null, 2)}

JSON shape:
{
  "strongAreas": [],
  "weakAreas": [],
  "missingSkills": [],
  "recommendedRoles": [],
  "nextSteps": []
}
`;
