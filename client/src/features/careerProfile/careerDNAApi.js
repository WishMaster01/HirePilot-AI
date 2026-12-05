import api from "../../services/api";

export const getCareerDNA = () => api.get("/api/career/dna");
export const refreshCareerDNA = () => api.post("/api/career/dna/refresh");
export const getCareerGoals = () => api.get("/api/career/goals");
export const saveCareerGoals = (goals) =>
  api.put("/api/career/goals", { goals });
export const saveTargetRole = (role) =>
  api.put("/api/career/target-role", role);
export const createCareerSkill = (skill) =>
  api.post("/api/career/skills", skill);
