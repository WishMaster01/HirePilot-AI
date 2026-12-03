const stages = ["applied", "assessment", "onlineAssessment", "technicalInterview", "hrInterview", "offer", "rejected"];

export const calculateApplicationStats = (applications = []) => {
  const stats = Object.fromEntries(stages.map((stage) => [stage, 0]));
  (Array.isArray(applications) ? applications : []).forEach((app) => {
    const status = String(app.status || "APPLIED").toUpperCase();
    const stage = ({ APPLIED: "applied", ASSESSMENT: "assessment", OA_SCHEDULED: "onlineAssessment", OA_CLEARED: "onlineAssessment", TECHNICAL: "technicalInterview", INTERVIEW: "technicalInterview", HR: "hrInterview", OFFER: "offer", REJECTED: "rejected" })[status] || "applied";
    stats[stage] += 1;
  });
  return { total: Array.isArray(applications) ? applications.length : 0, ...stats };
};

export const calculateSuccessProbability = (applications = []) => {
  const stats = calculateApplicationStats(applications);
  if (!stats.total) return null;
  return Math.round((stats.offer / stats.total) * 100);
};

export const detectWeakPlacementStage = (applications = []) => {
  const stats = calculateApplicationStats(applications);
  if (stats.onlineAssessment < stats.applied * 0.25) return "onlineAssessment";
  if (stats.technicalInterview < stats.onlineAssessment * 0.35) return "technicalInterview";
  if (stats.offer < stats.hrInterview * 0.25) return "offer";
  return "none";
};

export const sortApplicationsByDeadline = (applications = []) =>
  (Array.isArray(applications) ? applications : []).sort((a, b) => new Date(a.deadline || 8640000000000000) - new Date(b.deadline || 8640000000000000));

export const generateWeeklyProgressMetrics = (applications = []) => {
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekly = (Array.isArray(applications) ? applications : []).filter((app) => new Date(app.createdAt || app.updatedAt || 0).getTime() >= oneWeekAgo);
  return { newApplications: weekly.length, offerRate: calculateSuccessProbability(weekly), weakStage: detectWeakPlacementStage(applications) };
};
