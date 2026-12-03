const clampScore = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

export const calculateWeightedScore = (scores = {}, weights = {}) => {
  const keys = Object.keys(weights || {}).filter((key) => Number.isFinite(Number(scores?.[key])) && scores?.[key] !== null && scores?.[key] !== "");
  if (!keys.length) return null;
  const totalWeight = keys.reduce((sum, key) => sum + Math.max(0, Number(weights[key]) || 0), 0) || 1;
  const score = keys.reduce((sum, key) => sum + clampScore(scores[key]) * (Number(weights[key]) || 0), 0) / totalWeight;
  return clampScore(score);
};

const countScore = (items, target = 6) => clampScore(((Array.isArray(items) ? items.length : 0) / target) * 100);

export const calculateCareerScore = (profile = {}) =>
  calculateWeightedScore(
    {
      skills: Array.isArray(profile.skills || profile.techStack) && (profile.skills || profile.techStack).length ? countScore(profile.skills || profile.techStack, 8) : null,
      projects: Array.isArray(profile.projects) && profile.projects.length ? countScore(profile.projects, 4) : null,
      resume: Number.isFinite(profile.resumeScore) ? profile.resumeScore : Number.isFinite(profile.resume?.score) ? profile.resume.score : null,
      interviews: Number.isFinite(profile.interviewScore) ? profile.interviewScore : Number.isFinite(profile.interviews) ? profile.interviews : null,
      dsa: Number.isFinite(profile.dsaScore) ? profile.dsaScore : Number.isFinite(profile.dsa) ? profile.dsa : null,
    },
    { skills: 25, projects: 20, resume: 20, interviews: 15, dsa: 10 }
  );

export const calculateEmployabilityScore = (profile = {}) =>
  calculateWeightedScore(
    {
      career: calculateCareerScore(profile),
      projectDepth: Array.isArray(profile.projects) && profile.projects.length ? countScore(profile.projects, 5) : null,
      marketFit: Array.isArray(profile.interests) && profile.interests.length ? countScore(profile.interests, 4) : null,
      stackDepth: Array.isArray(profile.techStack || profile.skills) && (profile.techStack || profile.skills).length ? countScore(profile.techStack || profile.skills, 8) : null,
    },
    { career: 40, projectDepth: 25, marketFit: 15, stackDepth: 20 }
  );

export const calculateInterviewScore = (feedbackList = []) => {
  if (!Array.isArray(feedbackList) || !feedbackList.length) return 0;
  const average = feedbackList.reduce((sum, item) => sum + (Number(item.finalScore ?? item.score) || 0), 0) / feedbackList.length;
  return clampScore(average);
};

export const calculateProjectResumeValue = (projectData = {}) =>
  calculateWeightedScore(
    {
      architecture: projectData.architectureScore,
      completeness: projectData.completenessScore,
      security: Number.isFinite(projectData.securityRiskScore) ? 100 - clampScore(projectData.securityRiskScore) : null,
      businessValue: projectData.businessValueScore,
    },
    { architecture: 35, completeness: 25, security: 20, businessValue: 20 }
  );

export const calculateLinkedInScore = (profileText = "", targetRoleKeywords = []) => {
  const text = typeof profileText === "string" ? profileText.toLowerCase() : "";
  const keywords = Array.isArray(targetRoleKeywords) ? targetRoleKeywords : [];
  if (!text.trim() || !keywords.length) return null;
  const matched = keywords.filter((keyword) => text.includes(String(keyword).toLowerCase()));
  return clampScore((matched.length / (keywords.length || 1)) * 100);
};
