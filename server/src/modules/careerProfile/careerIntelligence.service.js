import { createHash } from "node:crypto";
import { buildCareerDNASnapshot } from "./careerDNA.service.js";
import { buildCareerIntelligence } from "./careerIntelligence.algorithm.js";

const LIMIT = Object.freeze({
  resumes: 20,
  projects: 50,
  interviews: 50,
  assessments: 100,
  submissions: 150,
  jobs: 100,
  applications: 100,
  linkedIn: 20,
  roadmaps: 20,
  skills: 200,
  evidencePerSkill: 50,
});
const fingerprint = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export const loadCareerIntelligence = async (
  client,
  userId,
  now = new Date(),
  limitOverrides = {},
) => {
  const limits = { ...LIMIT, ...limitOverrides };
  const [
    profile,
    skills,
    resumes,
    projects,
    interviews,
    dsaAssessments,
    submissions,
    jobMatches,
    applications,
    linkedIn,
    roadmaps,
  ] = await Promise.all([
    client.careerProfile.findUnique({
      where: { userId },
      include: {
        goals: { orderBy: { updatedAt: "desc" }, take: 30 },
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 20,
        },
      },
    }),
    client.userSkill.findMany({
      where: { userId },
      include: {
        evidence: {
          orderBy: [{ sourceUpdatedAt: "desc" }, { createdAt: "desc" }],
          take: limits.evidencePerSkill,
        },
      },
      orderBy: { name: "asc" },
      take: limits.skills,
    }),
    client.resume.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        analyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            type: true,
            score: true,
            missingSkills: true,
            missingKeywords: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: limits.resumes,
    }),
    client.projectAnalysis.findMany({
      where: { userId },
      select: {
        id: true,
        githubUrl: true,
        projectScore: true,
        resumeValueScore: true,
        architectureReview: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: limits.projects,
    }),
    client.interview.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        company: true,
        status: true,
        finalScore: true,
        createdAt: true,
        updatedAt: true,
        feedback: {
          orderBy: { createdAt: "desc" },
          take: 3,
          select: {
            id: true,
            finalScore: true,
            communication: true,
            confidence: true,
            correctness: true,
            feedback: true,
            raw: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: limits.interviews,
    }),
    client.dSAAssessment.findMany({
      where: { userId },
      select: {
        id: true,
        topic: true,
        score: true,
        strengths: true,
        weaknesses: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: limits.assessments,
    }),
    client.codingSubmission.findMany({
      where: { userId },
      select: {
        id: true,
        problemId: true,
        topic: true,
        language: true,
        timeSpentSeconds: true,
        mistakes: true,
        score: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: limits.submissions,
    }),
    client.jobMatch.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        company: true,
        matchPercentage: true,
        extractedSkills: true,
        missingSkills: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ matchPercentage: "desc" }, { updatedAt: "desc" }],
      take: limits.jobs,
    }),
    client.placementApplication.findMany({
      where: { userId },
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: limits.applications,
    }),
    client.linkedInAnalysis.findMany({
      where: { userId },
      select: {
        id: true,
        headline: true,
        keywords: true,
        recruiterVisibilityScore: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: limits.linkedIn,
    }),
    client.roadmap.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        progress: true,
        updatedAt: true,
        steps: {
          select: {
            id: true,
            title: true,
            skills: true,
            completed: true,
            updatedAt: true,
          },
          orderBy: { order: "asc" },
          take: 50,
        },
      },
      orderBy: { updatedAt: "desc" },
      take: limits.roadmaps,
    }),
  ]);
  const intelligence = buildCareerIntelligence({
    profile,
    skills,
    resumes,
    projects,
    interviews,
    dsaAssessments,
    submissions,
    jobMatches,
    applications,
    linkedIn,
    roadmaps,
    now,
  });
  const sourceFingerprint = fingerprint({
    profile: profile && { id: profile.id, updatedAt: profile.updatedAt },
    skills: skills.map(({ id, updatedAt, evidence }) => [
      id,
      updatedAt,
      evidence.map((item) => [item.id, item.updatedAt]),
    ]),
    resumes: resumes.map(({ id, updatedAt, analyses }) => [
      id,
      updatedAt,
      analyses.map((item) => [item.id, item.updatedAt]),
    ]),
    projects: projects.map(({ id, updatedAt }) => [id, updatedAt]),
    interviews: interviews.map(({ id, updatedAt, feedback }) => [
      id,
      updatedAt,
      feedback.map((item) => [item.id, item.updatedAt]),
    ]),
    dsaAssessments: dsaAssessments.map(({ id, updatedAt }) => [id, updatedAt]),
    submissions: submissions.map(({ id, updatedAt }) => [id, updatedAt]),
    jobMatches: jobMatches.map(({ id, updatedAt }) => [id, updatedAt]),
    applications: applications.map(({ id, status, updatedAt }) => [
      id,
      status,
      updatedAt,
    ]),
    linkedIn: linkedIn.map(({ id, updatedAt }) => [id, updatedAt]),
    roadmaps: roadmaps.map(({ id, updatedAt, steps }) => [
      id,
      updatedAt,
      steps.map((step) => [step.id, step.completed, step.updatedAt]),
    ]),
  });
  intelligence.sourceFingerprint = sourceFingerprint;
  intelligence.data.linkedIn = linkedIn;
  intelligence.data.roadmaps = roadmaps;
  intelligence.dna = buildCareerDNASnapshot({
    profile,
    skills,
    resumes,
    projects,
    interviews,
    dsa: dsaAssessments,
    submissions,
    jobs: jobMatches,
    placements: applications,
    linkedIn,
    roadmaps,
    generatedAt: now,
  });
  return intelligence;
};

const getSourceEvents = (intelligence) => {
  const events = [];
  const add = (eventType, sourceType, item, metadata = {}) => {
    if (!item?.id) return;
    events.push({
      eventType,
      sourceType,
      sourceId: item.id,
      dedupeKey: `${eventType}:${sourceType}:${item.id}:${item.updatedAt ? new Date(item.updatedAt).toISOString() : "created"}`,
      metadata,
    });
  };
  for (const resume of intelligence.data.resumes) {
    add("RESUME_UPDATED", "Resume", resume, { title: resume.title });
    for (const analysis of resume.analyses || [])
      add("RESUME_ANALYZED", "ResumeAnalysis", analysis, {
        resumeId: resume.id,
        type: analysis.type,
        score: analysis.score,
      });
  }
  for (const project of intelligence.data.projects)
    add("PROJECT_ANALYZED", "ProjectAnalysis", project);
  for (const interview of intelligence.data.interviews)
    if (interview.status === "COMPLETED" || interview.feedback?.length)
      add("INTERVIEW_COMPLETED", "Interview", interview, {
        role: interview.role,
      });
  for (const assessment of intelligence.data.dsa)
    add("DSA_SESSION_COMPLETED", "DSAAssessment", assessment, {
      topic: assessment.topic,
      score: assessment.score,
    });
  for (const submission of intelligence.data.submissions)
    add("DSA_SUBMISSION_REVIEWED", "CodingSubmission", submission, {
      topic: submission.topic,
      reviewed: Number.isFinite(submission.score),
    });
  for (const job of intelligence.data.jobs)
    add("JOB_SAVED", "JobMatch", job, {
      role: job.role,
      matchPercentage: job.matchPercentage,
    });
  for (const application of intelligence.data.placements) {
    const eventType =
      application.status === "REJECTED"
        ? "APPLICATION_REJECTED"
        : application.status === "OFFER"
          ? "OFFER_RECEIVED"
          : application.status === "APPLIED"
            ? "APPLICATION_SUBMITTED"
            : "APPLICATION_STAGE_UPDATED";
    add(eventType, "PlacementApplication", application, {
      company: application.company,
      role: application.role,
      status: application.status,
    });
  }
  for (const analysis of intelligence.data.linkedIn || [])
    add("LINKEDIN_ANALYZED", "LinkedInAnalysis", analysis, {
      headline: analysis.headline,
      recruiterVisibilityScore: analysis.recruiterVisibilityScore,
    });
  for (const roadmap of intelligence.data.roadmaps || [])
    for (const step of roadmap.steps || [])
      if (step.completed)
        events.push({
          eventType: "ROADMAP_STEP_COMPLETED",
          sourceType: "RoadmapStep",
          sourceId: step.id,
          dedupeKey: `ROADMAP_STEP_COMPLETED:RoadmapStep:${step.id}:${new Date(step.updatedAt).toISOString()}`,
          metadata: {
            roadmapId: roadmap.id,
            role: roadmap.role,
            title: step.title,
          },
        });
  for (const skill of intelligence.data.skills)
    for (const evidence of skill.evidence || [])
      add("SKILL_EVIDENCE_RECORDED", "CareerSkillEvidence", evidence, {
        skill: skill.name,
        origin: evidence.origin,
      });
  return events;
};

export const persistCareerIntelligence = async (client, userId, intelligence) =>
  client.$transaction(
    async (tx) => {
      const sourceEvents = [
        ...getSourceEvents(intelligence),
        ...(intelligence.sourceSummary.profile?.targetRoles || []).map(
          (role) => ({
            eventType: "TARGET_ROLE_CHANGED",
            sourceType: "CareerTargetRole",
            sourceId: role.id,
            dedupeKey: `TARGET_ROLE_CHANGED:CareerTargetRole:${role.id}:${new Date(role.updatedAt).toISOString()}`,
            metadata: { roleTitle: role.roleTitle },
          }),
        ),
        ...(intelligence.sourceSummary.profile?.goals || []).map((goal) => ({
          eventType: "CAREER_GOAL_UPDATED",
          sourceType: "CareerGoal",
          sourceId: goal.id,
          dedupeKey: `CAREER_GOAL_UPDATED:CareerGoal:${goal.id}:${new Date(goal.updatedAt).toISOString()}`,
          metadata: { goalType: goal.goalType, status: goal.status },
        })),
      ].map((event) => ({ ...event, userId }));
      if (sourceEvents.length)
        await tx.careerEvent.createMany({
          data: sourceEvents,
          skipDuplicates: true,
        });
      await tx.careerScoreSnapshot.upsert({
        where: {
          userId_sourceFingerprint: {
            userId,
            sourceFingerprint: intelligence.sourceFingerprint,
          },
        },
        create: {
          userId,
          sourceFingerprint: intelligence.sourceFingerprint,
          readinessScore: intelligence.readiness.score,
          confidence: intelligence.readiness.confidence,
          dimensions: {
            items: intelligence.readiness.dimensions,
            weighting: intelligence.readiness.weightingMethod,
          },
          strengths: intelligence.readiness.strengths.map(
            (item) => item.dimension,
          ),
          weaknesses: intelligence.readiness.weaknesses.map(
            (item) => item.dimension,
          ),
        },
        update: {},
      });

      const activeActionKeys = intelligence.actions.map(
        (action) => action.actionKey,
      );
      if (activeActionKeys.length) {
        await tx.careerAction.updateMany({
          where: {
            userId,
            status: "ACTIVE",
            actionKey: { notIn: activeActionKeys },
          },
          data: { status: "DISMISSED" },
        });
      } else {
        await tx.careerAction.updateMany({
          where: { userId, status: "ACTIVE" },
          data: { status: "DISMISSED" },
        });
      }
      const persistedByKey = new Map();
      for (const action of intelligence.actions) {
        const previous = await tx.careerAction.findUnique({
          where: { userId_actionKey: { userId, actionKey: action.actionKey } },
        });
        if (previous?.status === "COMPLETED") continue;
        const persisted = await tx.careerAction.upsert({
          where: { userId_actionKey: { userId, actionKey: action.actionKey } },
          create: {
            userId,
            actionKey: action.actionKey,
            title: action.title,
            reason: action.reason,
            impact: action.impact,
            effort: action.effort,
            source: action.source,
            targetModule: action.targetModule,
            priority: action.priority,
            sourceFingerprint: intelligence.sourceFingerprint,
          },
          update: {
            title: action.title,
            reason: action.reason,
            impact: action.impact,
            effort: action.effort,
            source: action.source,
            targetModule: action.targetModule,
            priority: action.priority,
            sourceFingerprint: intelligence.sourceFingerprint,
          },
        });
        persistedByKey.set(action.actionKey, persisted);
      }
      if (intelligence.milestones.length) {
        await tx.careerMilestone.createMany({
          data: intelligence.milestones.map((milestone) => ({
            userId,
            ...milestone,
          })),
          skipDuplicates: true,
        });
      }
      const actions = await tx.careerAction.findMany({
        where: { userId, status: "ACTIVE" },
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        take: 20,
      });
      return { actions, persistedByKey };
    },
    { maxWait: 10000, timeout: 30000 },
  );

export const recalculateCareerIntelligence = async (
  client,
  userId,
  now = new Date(),
) => {
  const intelligence = await loadCareerIntelligence(client, userId, now);
  const persisted = await persistCareerIntelligence(
    client,
    userId,
    intelligence,
  );
  intelligence.persistedActions = persisted.actions;
  intelligence.actions = intelligence.actions.map(
    (action) => persisted.persistedByKey.get(action.actionKey) || action,
  );
  return intelligence;
};

export const completeCareerAction = async (
  client,
  userId,
  actionId,
  now = new Date(),
) => {
  const intelligence = await loadCareerIntelligence(client, userId, now);
  return client.$transaction(async (tx) => {
    const action = await tx.careerAction.findFirst({
      where: { id: actionId, userId },
    });
    if (!action)
      throw Object.assign(new Error("Career action not found"), {
        statusCode: 404,
      });
    const existingOutcome = await tx.careerActionOutcome.findFirst({
      where: { actionId, userId },
    });
    if (existingOutcome) return { action, outcome: existingOutcome };
    const updated = await tx.careerAction.updateMany({
      where: { id: actionId, userId, status: "ACTIVE" },
      data: { status: "COMPLETED", completedAt: now },
    });
    if (!updated.count) {
      const concurrentOutcome = await tx.careerActionOutcome.findFirst({
        where: { actionId, userId },
      });
      if (concurrentOutcome)
        return {
          action: {
            ...action,
            status: "COMPLETED",
            completedAt: concurrentOutcome.completedAt,
          },
          outcome: concurrentOutcome,
        };
      throw Object.assign(new Error("Career action is no longer active"), {
        statusCode: 409,
      });
    }
    const evidenceChanged =
      action.sourceFingerprint !== intelligence.sourceFingerprint;
    const outcome = await tx.careerActionOutcome.upsert({
      where: { actionId },
      create: {
        userId,
        actionId,
        completedAt: now,
        sourceFingerprintBefore: action.sourceFingerprint,
        sourceFingerprintAfter: intelligence.sourceFingerprint,
        newEvidenceAvailable: false,
        details: {
          status: "COMPLETION_RECORDED",
          sourceFingerprintUnchanged: !evidenceChanged,
          evidenceRequiredForProgress: true,
          readinessScoreChanged: false,
        },
      },
      update: {},
    });
    await tx.careerEvent.createMany({
      data: [
        {
          userId,
          eventType: "CAREER_ACTION_COMPLETED",
          sourceType: "CareerAction",
          sourceId: action.id,
          dedupeKey: `CAREER_ACTION_COMPLETED:CareerAction:${action.id}`,
          metadata: { newEvidenceAvailable: evidenceChanged },
        },
      ],
      skipDuplicates: true,
    });
    return {
      action: { ...action, status: "COMPLETED", completedAt: now },
      outcome,
    };
  });
};

export const getCareerProgress = async (client, userId, limit = 30) => {
  const snapshots = await client.careerScoreSnapshot.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(100, Math.max(1, limit)),
  });
  const latest = snapshots[0] || null;
  const previous = snapshots[1] || null;
  return {
    snapshots: snapshots.reverse(),
    latest,
    previous,
    change:
      latest &&
      previous &&
      latest.readinessScore !== null &&
      previous.readinessScore !== null
        ? latest.readinessScore - previous.readinessScore
        : null,
    dimensions: latest?.dimensions || null,
    explanation:
      latest && previous
        ? "Progress compares distinct saved Career DNA/source fingerprints; completion clicks do not change scores."
        : "At least two distinct evidence snapshots are needed to compare progress.",
  };
};

export const getCareerActions = async (client, userId, status = "ACTIVE") => {
  const where = { userId, ...(status ? { status } : {}) };
  return client.careerAction.findMany({
    where,
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    take: 50,
    include: { outcome: { where: { userId } } },
  });
};
