import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeTargetRoleGaps,
  buildCareerIntelligence,
  collectCareerMilestones,
  scoreActionPriority,
} from "../src/modules/careerProfile/careerIntelligence.algorithm.js";

test("readiness is withheld until at least two real scored dimensions exist", () => {
  const empty = buildCareerIntelligence({
    now: new Date("2026-12-05T00:00:00Z"),
  });
  assert.equal(empty.readiness.score, null);
  assert.equal(empty.readiness.confidence, "UNKNOWN");
  assert.equal(empty.readiness.dimensions.length, 0);
  assert.match(empty.readiness.explanation, /Not enough data/i);

  const oneDimension = buildCareerIntelligence({
    resumes: [
      {
        id: "r1",
        title: "Resume",
        updatedAt: new Date("2026-12-01"),
        analyses: [{ id: "a1", score: 88, type: "ATS" }],
      },
    ],
    now: new Date("2026-12-05T00:00:00Z"),
  });
  assert.equal(oneDimension.readiness.score, null);
});

test("readiness normalizes justified weights over available evidence and explains contributions", () => {
  assert.equal(
    Object.values(buildCareerIntelligence({}).readiness.weightingMethod).reduce(
      (sum, value) => sum + value,
      0,
    ),
    100,
  );
  const result = buildCareerIntelligence({
    resumes: [
      {
        id: "r1",
        title: "Resume",
        updatedAt: new Date("2026-12-01"),
        analyses: [{ id: "a1", score: 80, type: "ATS" }],
      },
    ],
    dsaAssessments: [
      {
        id: "d1",
        topic: "Graphs",
        score: 60,
        createdAt: new Date("2026-12-02"),
      },
    ],
    now: new Date("2026-12-05T00:00:00Z"),
  });
  assert.equal(result.readiness.score, 61);
  assert.equal(result.readiness.confidence, "MEDIUM");
  assert.equal(result.readiness.dimensions.length, 3);
  const totalWeightedScore = result.readiness.dimensions.reduce(
    (sum, item) => sum + item.weightedContribution,
    0,
  );
  assert.ok(Math.abs(totalWeightedScore - result.readiness.score) < 0.5);
  assert.ok(
    result.readiness.dimensions.every((item) => item.evidence.length > 0),
  );
  assert.equal(result.source, "HYBRID");
});

test("target-role gaps use saved requirements and skill evidence without inventing proficiency", () => {
  const analysis = analyzeTargetRoleGaps({
    targetRole: {
      id: "role-1",
      roleTitle: "Backend Engineer",
      requiredSkills: ["PostgreSQL", "Node.js"],
      preferredTechnologies: ["Redis"],
      isPrimary: true,
    },
    skills: [
      {
        name: "Node.js",
        level: "ADVANCED",
        confidenceLevel: "MEDIUM",
        evidence: [
          {
            sourceType: "PROJECT",
            origin: "DETERMINISTIC",
            claim: "Declared dependency",
          },
        ],
      },
      {
        name: "Redis",
        level: null,
        confidenceLevel: "LOW",
        evidence: [
          {
            sourceType: "RESUME",
            origin: "AI_DERIVED",
            claim: "Resume mentioned Redis",
          },
        ],
      },
    ],
  });
  assert.equal(analysis.coverageScore, 33);
  assert.equal(
    analysis.gaps.find((item) => item.skill === "PostgreSQL").status,
    "MISSING",
  );
  assert.equal(
    analysis.gaps.find((item) => item.skill === "Node.js").status,
    "STRONG",
  );
  assert.equal(
    analysis.gaps.find((item) => item.skill === "Redis").status,
    "MISSING",
  );
  assert.equal(
    analysis.gaps.find((item) => item.skill === "Redis").targetLevel,
    "ADEQUATE",
  );
  assert.ok(analysis.gaps[0].recommendation.length > 0);
});

test("readiness and career actions use observed risk, job opportunities, and recent activity", () => {
  const now = new Date("2026-12-05T00:00:00Z");
  const result = buildCareerIntelligence({
    profile: {
      education: "BSc",
      experience: "Junior",
      targetRoles: [
        {
          id: "tr1",
          roleTitle: "Backend Engineer",
          isPrimary: true,
          requiredSkills: ["PostgreSQL"],
        },
      ],
    },
    skills: [],
    resumes: [
      {
        id: "r1",
        title: "Resume",
        updatedAt: new Date("2026-01-01"),
        analyses: [{ id: "a1", score: 55, type: "ATS" }],
      },
    ],
    dsaAssessments: [
      {
        id: "d1",
        topic: "Graphs",
        score: 48,
        createdAt: new Date("2026-12-01"),
      },
    ],
    projects: [
      { id: "p1", projectScore: 70, updatedAt: new Date("2026-12-01") },
    ],
    jobMatches: [
      {
        id: "j1",
        role: "Backend Engineer",
        company: "Example",
        matchPercentage: 82,
        missingSkills: ["PostgreSQL"],
        updatedAt: new Date("2026-12-01"),
      },
    ],
    applications: [
      {
        id: "app1",
        company: "Example",
        role: "Backend Engineer",
        status: "APPLIED",
        updatedAt: new Date("2026-10-01"),
      },
    ],
    now,
  });
  assert.ok(result.risks.some((item) => item.code === "STALE_RESUME"));
  assert.ok(
    result.risks.some((item) => item.code === "APPLICATION_INACTIVITY"),
  );
  assert.ok(
    result.opportunities.some(
      (item) =>
        item.code === "SAVED_JOB_MATCH:j1" &&
        item.classification === "OBSERVED_FACT",
    ),
  );
  assert.ok(
    result.actions.some((item) => item.actionKey === "skill-gap:postgresql"),
  );
  assert.ok(
    result.actions[0].priority >= 0 && result.actions[0].priority <= 100,
  );
});

test("action priorities reward impact, relevance, urgency and confidence while accounting for effort", () => {
  const highValue = scoreActionPriority({
    impact: "HIGH",
    relevance: 3,
    urgency: 3,
    confidence: 90,
    effortHours: 1,
  });
  const lowValue = scoreActionPriority({
    impact: "LOW",
    relevance: 1,
    urgency: 1,
    confidence: 30,
    effortHours: 4,
  });
  assert.ok(highValue > lowValue);
});

test("milestones require persisted evidence rather than user clicks", () => {
  assert.deepEqual(collectCareerMilestones({}), []);
  const milestones = collectCareerMilestones({
    resumes: [{ id: "r1", analyses: [{ id: "a1", score: 92 }] }],
    interviews: [{ feedback: [{ finalScore: 80 }] }],
    applications: [{ status: "OFFER" }],
    readinessScore: 72,
  });
  assert.deepEqual(
    milestones.map((item) => item.code),
    ["ATS_90", "FIRST_INTERVIEW_FEEDBACK", "READINESS_70", "OFFER_RECEIVED"],
  );
});

test("skill gaps do not treat one AI-only mention as skill capability", () => {
  const analysis = analyzeTargetRoleGaps({
    targetRole: { roleTitle: "Engineer", requiredSkills: ["React"] },
    skills: [
      {
        name: "React",
        evidence: [
          {
            sourceType: "RESUME",
            origin: "AI_DERIVED",
            claim: "Mentioned in resume",
          },
        ],
      },
    ],
  });
  assert.equal(analysis.gaps[0].status, "MISSING");
  assert.equal(analysis.coverageScore, 0);
});

test("LinkedIn and placement outcomes contribute only when saved evidence exists", () => {
  const applications = [
    ...Array.from({ length: 3 }, (_, index) => ({
      id: `a${index}`,
      role: "Frontend Engineer",
      status: "TECHNICAL",
    })),
    ...Array.from({ length: 2 }, (_, index) => ({
      id: `b${index}`,
      role: "Frontend Engineer",
      status: "REJECTED",
    })),
  ];
  const result = buildCareerIntelligence({
    linkedIn: [
      {
        id: "li1",
        recruiterVisibilityScore: 74,
        updatedAt: new Date("2026-12-01"),
      },
    ],
    applications,
    now: new Date("2026-12-05T00:00:00Z"),
  });
  assert.equal(
    result.readiness.dimensions.find((item) => item.key === "linkedIn").score,
    74,
  );
  assert.equal(result.placementPatterns.length, 1);
  assert.equal(result.placementPatterns[0].sampleSize, 5);
  assert.equal(result.placementPatterns[0].interviewConversion, 60);
});

test("roadmap completion milestones require completed saved steps", () => {
  assert.equal(
    collectCareerMilestones({ roadmaps: [{ steps: [{ completed: false }] }] })
      .length,
    0,
  );
  assert.ok(
    collectCareerMilestones({
      roadmaps: [{ steps: [{ completed: true }] }],
    }).some((item) => item.code === "ROADMAP_STEP_COMPLETED"),
  );
});

test("interview weaknesses remain labeled hypotheses and gain evidence through repeated interviews", () => {
  const result = buildCareerIntelligence({
    interviews: [
      {
        id: "i1",
        role: "Backend Engineer",
        feedback: [{ raw: { weaknesses: ["Explain database trade-offs"] } }],
      },
      {
        id: "i2",
        role: "Backend Engineer",
        feedback: [{ raw: { weaknesses: ["Explain database trade-offs"] } }],
      },
    ],
  });
  assert.equal(result.interviewWeaknessSignals[0].occurrences, 2);
  assert.equal(result.interviewWeaknessSignals[0].source, "AI_HYPOTHESIS");
  assert.equal(result.interviewWeaknessSignals[0].confidence, "LOW");
});
