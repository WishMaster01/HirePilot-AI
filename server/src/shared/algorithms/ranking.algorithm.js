import {
  calculateCosineSimilarity,
  calculateSkillOverlap,
} from "./similarity.algorithm.js";

export const getTopKMatches = (items = [], k = 5, scoreKey = "score") => {
  if (!Array.isArray(items)) return [];
  return [...items]
    .sort((a, b) => (Number(b?.[scoreKey]) || 0) - (Number(a?.[scoreKey]) || 0))
    .slice(0, Math.max(0, k));
};

export const rankRecommendedRoles = (profile = {}, roleDatabase = []) => {
  if (!Array.isArray(roleDatabase)) return [];
  const skills = profile.skills || profile.techStack || [];
  return roleDatabase
    .map((role) => ({
      ...role,
      score: calculateSkillOverlap(
        skills,
        role.skills || role.requiredSkills || [],
      ).score,
    }))
    .sort((a, b) => b.score - a.score);
};

export const calculateJobMatchScore = (userProfile = {}, job = {}) => {
  const userSkills = userProfile.skills || userProfile.techStack || [];
  const requiredSkills = job.skills || job.requiredSkills || [];
  const overlap = calculateSkillOverlap(userSkills, requiredSkills);
  const roleText = job.role || job.title || "";
  const components = {
    skillMatch:
      userSkills.length && requiredSkills.length ? overlap.score : null,
    experienceMatch:
      job.experience && userProfile.experience
        ? calculateCosineSimilarity(userProfile.experience, job.experience)
        : null,
    projectMatch:
      (userProfile.projects || []).length && job.description
        ? calculateCosineSimilarity(
            (userProfile.projects || []).join(" "),
            job.description,
          )
        : null,
    roleMatch:
      (userProfile.interests || []).length && roleText
        ? calculateCosineSimilarity(
            (userProfile.interests || []).join(" "),
            roleText,
          )
        : null,
  };
  const weights = {
    skillMatch: 0.5,
    experienceMatch: 0.2,
    projectMatch: 0.2,
    roleMatch: 0.1,
  };
  const available = Object.entries(components).filter(
    ([, score]) => score !== null,
  );
  const denominator = available.reduce((sum, [key]) => sum + weights[key], 0);
  const matchScore = denominator
    ? Math.round(
        available.reduce((sum, [key, score]) => sum + score * weights[key], 0) /
          denominator,
      )
    : null;
  return {
    matchScore,
    components,
    matchedSkills: overlap.matchedSkills,
    missingSkills: userSkills.length ? overlap.missingSkills : [],
    source: "ALGORITHMIC",
  };
};

export const rankJobsForUser = (userProfile = {}, jobs = []) =>
  (Array.isArray(jobs) ? jobs : [])
    .map((job) => ({ ...job, ...calculateJobMatchScore(userProfile, job) }))
    .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));

export const rankRelevantUserContext = (userMessage = "", contextItems = []) =>
  (Array.isArray(contextItems) ? contextItems : [])
    .map((item) => ({
      ...item,
      relevanceScore: calculateCosineSimilarity(
        userMessage,
        item.text || item.content || JSON.stringify(item),
      ),
    }))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

export const selectTopKContext = (contextItems = [], k = 5) =>
  getTopKMatches(contextItems, k, "relevanceScore");

export const calculateTrendingScore = ({
  likes = 0,
  comments = 0,
  commentCount: providedCommentCount,
  shares = 0,
  createdAt,
} = {}) => {
  const ageHours = createdAt
    ? Math.max(1, (Date.now() - new Date(createdAt).getTime()) / 36e5)
    : 24;
  const commentCount = Number.isFinite(Number(providedCommentCount))
    ? Number(providedCommentCount)
    : Array.isArray(comments)
      ? comments.length
      : Number(comments) || 0;
  return Math.round(
    (Number(likes) * 2 + commentCount * 3 + Number(shares) * 4) /
      Math.pow(ageHours, 0.35),
  );
};

export const rankCommunityPosts = (posts = []) =>
  (Array.isArray(posts) ? posts : [])
    .map((post) => ({ ...post, trendingScore: calculateTrendingScore(post) }))
    .sort((a, b) => b.trendingScore - a.trendingScore);

export const recommendPeers = (userProfile = {}, users = []) =>
  (Array.isArray(users) ? users : [])
    .map((user) => ({
      ...user,
      peerScore: calculateSkillOverlap(
        userProfile.skills || [],
        user.skills || [],
      ).score,
    }))
    .sort((a, b) => b.peerScore - a.peerScore);

export const rankUsersByXP = (users = []) =>
  (Array.isArray(users) ? users : []).sort(
    (a, b) =>
      (Number(b.xp || b.totalXP) || 0) - (Number(a.xp || a.totalXP) || 0),
  );
