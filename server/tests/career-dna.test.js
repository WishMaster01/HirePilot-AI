import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateSkillEvidenceSummary,
  buildCareerDNASnapshot,
  extractDeclaredTechnologies,
  normalizeSkillName,
  recordCareerSkillEvidence,
} from "../src/modules/careerProfile/careerDNA.service.js";
import {
  careerDNAUpdateSchema,
  careerGoalSchema,
  careerSkillCreateSchema,
  targetRoleSchema,
} from "../src/modules/careerProfile/careerDNA.validator.js";

test("skill confidence requires accumulated evidence and separates confidence from proficiency", () => {
  assert.deepEqual(calculateSkillEvidenceSummary([]), {
    confidenceScore: null,
    confidenceLevel: "UNKNOWN",
    lastValidatedAt: null,
    trend: "UNKNOWN",
  });
  const oneAiClaim = calculateSkillEvidenceSummary([
    {
      sourceType: "RESUME",
      origin: "AI_DERIVED",
      qualityScore: 90,
      createdAt: "2026-01-01",
    },
  ]);
  assert.equal(oneAiClaim.confidenceLevel, "LOW");
  assert.equal(oneAiClaim.trend, "UNKNOWN");

  const repeatedValidatedEvidence = calculateSkillEvidenceSummary([
    {
      sourceType: "DSA",
      origin: "DETERMINISTIC",
      qualityScore: 80,
      strengthScore: 85,
      createdAt: "2026-02-01",
    },
    {
      sourceType: "DSA",
      origin: "HYBRID",
      qualityScore: 75,
      strengthScore: 70,
      createdAt: "2026-01-01",
    },
    {
      sourceType: "PROJECT",
      origin: "DETERMINISTIC",
      qualityScore: 75,
      createdAt: "2025-12-01",
    },
  ]);
  assert.equal(repeatedValidatedEvidence.confidenceLevel, "HIGH");
  assert.equal(repeatedValidatedEvidence.trend, "IMPROVING");
  assert.equal(
    repeatedValidatedEvidence.lastValidatedAt.toISOString(),
    "2026-02-01T00:00:00.000Z",
  );
});

test("Career DNA schemas reject malformed fields and accept structured profile data", () => {
  assert.equal(
    careerDNAUpdateSchema.safeParse({
      degree: "BSc",
      graduationYear: 2024,
      targetRoles: ["Backend Engineer"],
    }).success,
    true,
  );
  assert.equal(
    careerDNAUpdateSchema.safeParse({ graduationYear: 1800 }).success,
    false,
  );
  assert.equal(
    careerDNAUpdateSchema.safeParse({ unexpected: true }).success,
    false,
  );
  assert.equal(
    careerGoalSchema.safeParse({
      title: "Practice system design",
      goalType: "SHORT_TERM",
    }).success,
    true,
  );
  assert.equal(careerGoalSchema.safeParse({ title: "" }).success, false);
  assert.equal(
    targetRoleSchema.safeParse({
      roleTitle: "Platform Engineer",
      requiredSkills: ["Go"],
    }).success,
    true,
  );
  assert.equal(
    careerSkillCreateSchema.safeParse({
      name: "React",
      proficiency: "ADVANCED",
    }).success,
    true,
  );
  assert.equal(
    careerSkillCreateSchema.safeParse({ name: "React", proficiency: "MASTER" })
      .success,
    false,
  );
});

test("technology evidence comes only from declared package dependencies", () => {
  assert.deepEqual(
    extractDeclaredTechnologies({
      dependencies: { react: "^19", express: "^5" },
      devDependencies: { react: "^19", vite: "^7" },
    }),
    ["react", "express", "vite"],
  );
  assert.deepEqual(
    extractDeclaredTechnologies({ dependencies: "not-an-object" }),
    [],
  );
  assert.equal(normalizeSkillName("  Node.js   "), "Node.js");
  assert.equal(normalizeSkillName(null), "");
});

test("Career DNA snapshots connect saved source families without inventing missing profile data", () => {
  const dna = buildCareerDNASnapshot({
    profile: null,
    resumes: [
      { id: "resume-1", title: "Main", updatedAt: new Date("2026-01-01") },
    ],
    projects: [
      {
        id: "project-1",
        githubUrl: "https://example.com/project",
        projectScore: 82,
        resumeValueScore: 78,
        architectureReview: {
          aiAnalysis: { strengths: ["Layered API"] },
          algorithmAnalysis: {
            architectureScore: 82,
            layers: ["api", "services"],
            securityFindings: [],
            filePaths: ["Dockerfile", ".github/workflows/deploy.yml"],
          },
        },
      },
    ],
    interviews: [
      {
        id: "interview-1",
        role: "Backend Engineer",
        status: "COMPLETED",
        finalScore: 82,
      },
    ],
    dsa: [{ id: "dsa-1", topic: "Graphs", score: 75 }],
    jobs: [
      {
        id: "match-1",
        role: "Backend Engineer",
        company: "Example",
        matchPercentage: 70,
      },
    ],
    placements: [
      {
        id: "app-1",
        company: "Example",
        role: "Backend Engineer",
        status: "APPLIED",
      },
    ],
    linkedIn: [
      {
        id: "linkedin-1",
        headline: "Backend Engineer",
        recruiterVisibilityScore: 73,
      },
    ],
    roadmaps: [
      {
        id: "roadmap-1",
        role: "Backend Engineer",
        progress: 100,
        steps: [
          {
            id: "step-1",
            title: "Node.js APIs",
            skills: ["Node.js"],
            completed: true,
          },
        ],
      },
    ],
  });
  assert.equal(dna.profile, null);
  assert.equal(dna.hasEnoughData, true);
  assert.equal(dna.sources.resumes[0].id, "resume-1");
  assert.equal(dna.sources.projects[0].evidence.architectureScore, 82);
  assert.equal(dna.sources.projects[0].evidence.deploymentFiles.length, 2);
  assert.equal(dna.sources.projects[0].evidence.aiReviewAvailable, true);
  assert.equal(dna.sources.linkedIn[0].recruiterVisibilityScore, 73);
  assert.equal(dna.sources.roadmaps[0].steps[0].completed, true);
  assert.deepEqual(dna.targetRoles, []);
});

test("an empty persisted profile is not reported as sufficient Career DNA data", () => {
  const dna = buildCareerDNASnapshot({
    profile: {
      education: null,
      degree: null,
      graduationYear: null,
      experience: null,
      experienceLevel: null,
      location: null,
      workPreference: null,
      preferredLocations: [],
      techStack: [],
      projects: [],
      interests: [],
      goals: [],
      targetRoles: [],
    },
  });
  assert.equal(dna.hasEnoughData, false);
});

test("AI evidence cannot set a skill proficiency level", async () => {
  const rows = [];
  let createdSkill;
  const tx = {
    userSkill: {
      findFirst: async () => null,
      create: async ({ data }) => {
        createdSkill = { id: "skill-1", ...data };
        return createdSkill;
      },
      update: async ({ data }) => ({ ...createdSkill, ...data }),
    },
    careerSkillEvidence: {
      upsert: async ({ create }) => {
        rows.push({
          id: "evidence-1",
          createdAt: new Date("2026-01-01"),
          ...create,
        });
        return rows[0];
      },
      findMany: async () => rows,
    },
  };

  const skill = await recordCareerSkillEvidence(tx, {
    userId: "user-1",
    skillName: " React ",
    proficiency: "ADVANCED",
    sourceType: "RESUME",
    sourceId: "resume-1",
    origin: "AI_DERIVED",
    claim: "Resume extraction detected React.",
    qualityScore: 35,
  });
  assert.equal(createdSkill.name, "React");
  assert.equal(createdSkill.level, null);
  assert.equal(skill.confidenceLevel, "LOW");
  assert.equal(rows[0].origin, "AI_DERIVED");
});
