import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateATSScore,
  extractKeywordFrequency,
  findMatchedAndMissingKeywords,
  findMissingLinkedInKeywords,
} from "../src/shared/algorithms/keywordMatching.algorithm.js";
import {
  calculateJobMatchScore,
  calculateTrendingScore,
  rankRecommendedRoles,
} from "../src/shared/algorithms/ranking.algorithm.js";
import {
  calculateCareerScore,
  calculateEmployabilityScore,
  calculateInterviewScore,
  calculateProjectResumeValue,
} from "../src/shared/algorithms/weightedScoring.algorithm.js";
import {
  calculateDSAScore,
  calculatePracticeStreak,
  classifyComplexity,
  detectWeakTopics,
  recommendProblemsByWeakTopics,
} from "../src/shared/algorithms/dsaProgress.algorithm.js";
import {
  calculateApplicationStats,
  calculateSuccessProbability,
} from "../src/shared/algorithms/placementAnalytics.algorithm.js";
import {
  calculateUserLevel,
  calculateXP,
  rankLeaderboard,
  unlockBadges,
} from "../src/shared/algorithms/gamification.algorithm.js";
import {
  calculateDeadlineUrgency,
  calculateNotificationPriority,
  rankNotifications,
} from "../src/shared/algorithms/notificationPriority.algorithm.js";
import { CREDIT_COSTS } from "../src/services/credit.service.js";

test("ATS scoring and keyword matching handle valid and empty inputs", () => {
  const res = calculateATSScore(
    "Senior Node.js TypeScript PostgreSQL Prisma developer building REST APIs",
    "Looking for Node.js TypeScript PostgreSQL Docker engineer",
  );
  assert.ok(res.atsScore > 0 && res.atsScore <= 100);
  assert.ok(res.matchedKeywords.includes("node.js"));
  assert.ok(res.matchedKeywords.includes("typescript"));
  assert.ok(res.missingKeywords.includes("docker"));

  const emptyRes = calculateATSScore("", "");
  assert.equal(emptyRes.atsScore, 0);
  assert.deepEqual(extractKeywordFrequency(null), {});
  assert.deepEqual(findMatchedAndMissingKeywords(null, ["react"]), {
    matchedKeywords: [],
    missingKeywords: ["react"],
  });
  assert.deepEqual(
    findMissingLinkedInKeywords("React developer", ["React", "GraphQL"]),
    ["graphql"],
  );
});

test("job matching and ranking score skills accurately and handle missing data", () => {
  const match = calculateJobMatchScore(
    { skills: ["React", "Node.js", "PostgreSQL"] },
    { skills: ["React", "Node.js", "Docker"] },
  );
  assert.equal(match.matchScore, 67);
  assert.deepEqual(match.matchedSkills, ["react", "node.js"]);
  assert.deepEqual(match.missingSkills, ["docker"]);

  const noJobSkills = calculateJobMatchScore(
    { skills: ["React"] },
    { skills: [] },
  );
  assert.equal(noJobSkills.matchScore, null);

  const ranked = rankRecommendedRoles({ skills: ["React", "Node.js"] }, [
    { title: "Backend", skills: ["Go", "Rust"] },
    { title: "Fullstack", skills: ["React", "Node.js"] },
  ]);
  assert.equal(ranked[0].title, "Fullstack");
  assert.ok(
    calculateTrendingScore({ createdAt: new Date(), commentCount: 5 }) > 0,
  );
});

test("career readiness and project scoring withhold results when evidence is absent", () => {
  assert.equal(calculateCareerScore({}), null);
  assert.equal(calculateEmployabilityScore({}), null);
  assert.equal(calculateInterviewScore([]), 0);
  assert.equal(calculateProjectResumeValue({}), null);

  const career = calculateCareerScore({
    skillsCount: 8,
    projectsCount: 3,
    resumeScore: 85,
    interviewAverage: 78,
    dsaScore: 72,
  });
  assert.ok(career > 50 && career <= 100);
});

test("DSA analysis, complexity classification, and streaks handle valid and edge cases", () => {
  assert.equal(calculateDSAScore([]), 0);
  assert.equal(calculateDSAScore([{ score: 80 }, { score: 90 }]), 85);

  const weak = detectWeakTopics({
    Graphs: { score: 40 },
    Arrays: { score: 85 },
    DP: 55,
  });
  assert.deepEqual(weak, ["Graphs", "DP"]);

  const recs = recommendProblemsByWeakTopics(weak, [
    { id: "1", topic: "Graphs" },
    { id: "2", topic: "Arrays" },
  ]);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].id, "1");

  assert.equal(classifyComplexity("return a + b;"), "O(1)");
  assert.equal(
    classifyComplexity("for (let i = 0; i < n; i++) { sum += i; }"),
    "O(n)",
  );
  assert.equal(
    classifyComplexity(
      "for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) {} }",
    ),
    "O(n^2)",
  );

  const today = new Date().toISOString();
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  assert.equal(calculatePracticeStreak([today, yesterday]), 2);
  assert.equal(calculatePracticeStreak([]), 0);
});

test("placement analytics compute funnel rates and reject empty funnels", () => {
  assert.equal(calculateSuccessProbability([]), null);
  const apps = [
    { status: "APPLIED" },
    { status: "ASSESSMENT" },
    { status: "TECHNICAL" },
    { status: "OFFER" },
  ];
  const stats = calculateApplicationStats(apps);
  assert.equal(stats.total, 4);
  assert.equal(stats.offer, 1);
  assert.equal(stats.assessment, 1);
  assert.equal(stats.technicalInterview, 1);
  assert.equal(calculateSuccessProbability(apps), 25);
});

test("credit costs, gamification, and notification priority behave deterministically", () => {
  assert.ok(CREDIT_COSTS.VIDEO_ANALYSIS > 0);
  assert.ok(CREDIT_COSTS.RESUME_ANALYZE > 0);
  assert.equal(calculateXP({ type: "interview" }), 80);
  assert.equal(calculateXP({ type: "unknown" }), 10);
  assert.equal(calculateUserLevel(-10), 1);
  assert.equal(calculateUserLevel(16000), 50);

  const badges = unlockBadges({
    interviews: 5,
    dsaSolved: 30,
    resumeScore: 90,
    streak: 7,
  });
  assert.deepEqual(badges, [
    "interview-starter",
    "dsa-builder",
    "resume-ready",
    "weekly-streak",
  ]);
  assert.equal(
    rankLeaderboard([
      { id: "a", totalXP: 10 },
      { id: "b", totalXP: 50 },
    ])[0].id,
    "b",
  );

  assert.equal(calculateDeadlineUrgency(null), 0);
  assert.equal(
    calculateDeadlineUrgency(new Date(Date.now() - 1000).toISOString()),
    100,
  );
  const rankedNotifs = rankNotifications([
    { id: "low", type: "community_update", read: true },
    {
      id: "high",
      type: "payment_failure",
      read: false,
      deadline: new Date().toISOString(),
    },
  ]);
  assert.equal(rankedNotifs[0].id, "high");
  assert.ok(calculateNotificationPriority({ type: "interview_reminder" }) > 50);
});
