import api from "../../services/api";

export const getCareerIntelligence = () => api.get("/api/career/intelligence");
export const recalculateCareerIntelligence = () =>
  api.post("/api/career/recalculate");
export const getCareerProgress = () => api.get("/api/career/progress");
export const getCareerTimeline = () => api.get("/api/career/timeline");
export const getCareerMilestones = () => api.get("/api/career/milestones");
export const completeCareerAction = (id) =>
  api.post(`/api/career/actions/${encodeURIComponent(id)}/complete`);
