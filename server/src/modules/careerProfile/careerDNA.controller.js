import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import {
  getCareerDNA,
  recordCareerSkillEvidence,
  upsertCareerProfile,
} from "./careerDNA.service.js";
import {
  careerDNAUpdateSchema,
  careerGoalSchema,
  careerSkillCreateSchema,
  careerSkillUpdateSchema,
  targetRoleSchema,
} from "./careerDNA.validator.js";

const ensureProfile = (tx, userId) => upsertCareerProfile(tx, userId, {});
const careerSkillSelection = {
  id: true,
  name: true,
  category: true,
  level: true,
  source: true,
  confidenceScore: true,
  confidenceLevel: true,
  lastValidatedAt: true,
  trend: true,
  createdAt: true,
  updatedAt: true,
  evidence: {
    orderBy: [{ sourceUpdatedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      sourceType: true,
      sourceId: true,
      origin: true,
      claim: true,
      qualityScore: true,
      strengthScore: true,
      sourceUpdatedAt: true,
      createdAt: true,
    },
  },
};

export const getCareerDNAHandler = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Career DNA fetched",
    await getCareerDNA(prisma, req.prismaUserId),
  ),
);

export const updateCareerDNAHandler = asyncHandler(async (req, res) => {
  const data = careerDNAUpdateSchema.parse(req.body);
  const profile = await prisma.$transaction(
    (tx) => upsertCareerProfile(tx, req.prismaUserId, data),
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Career DNA saved", profile);
});

export const refreshCareerDNAHandler = asyncHandler(async (req, res) => {
  await prisma.$transaction(
    async (tx) => {
      const synced = await tx.careerSkillEvidence.findMany({
        where: {
          userId: req.prismaUserId,
          sourceType: { in: ["DSA", "INTERVIEW"] },
        },
        select: { sourceType: true, sourceId: true },
      });
      const dsaIds = synced
        .filter((item) => item.sourceType === "DSA")
        .map((item) => item.sourceId)
        .filter(Boolean);
      const interviewIds = synced
        .filter((item) => item.sourceType === "INTERVIEW")
        .map((item) => item.sourceId)
        .filter(Boolean);
      const [assessments, submissions, feedback] = await Promise.all([
        tx.dSAAssessment.findMany({
          where: { userId: req.prismaUserId, id: { notIn: dsaIds } },
          take: 500,
        }),
        tx.codingSubmission.findMany({
          where: {
            userId: req.prismaUserId,
            topic: { not: null },
            score: { not: null },
            id: { notIn: dsaIds },
          },
          select: { id: true, topic: true, score: true, updatedAt: true },
          take: 500,
        }),
        tx.interviewFeedback.findMany({
          where: {
            interview: { userId: req.prismaUserId },
            communication: { not: null },
            id: { notIn: interviewIds },
          },
          select: { id: true, communication: true, updatedAt: true },
          take: 500,
        }),
      ]);
      for (const assessment of assessments) {
        await recordCareerSkillEvidence(tx, {
          userId: req.prismaUserId,
          skillName: assessment.topic,
          category: "DSA",
          sourceType: "DSA",
          sourceId: assessment.id,
          origin: "HYBRID",
          claim: `DSA assessment in ${assessment.topic} scored ${assessment.score}/100.`,
          qualityScore: 70,
          strengthScore: assessment.score,
          sourceUpdatedAt: assessment.updatedAt,
        });
      }
      for (const submission of submissions) {
        await recordCareerSkillEvidence(tx, {
          userId: req.prismaUserId,
          skillName: submission.topic,
          category: "DSA",
          sourceType: "DSA",
          sourceId: submission.id,
          origin: "DETERMINISTIC",
          claim: `Reviewed coding submission in ${submission.topic} scored ${submission.score}/100.`,
          qualityScore: 80,
          strengthScore: submission.score,
          sourceUpdatedAt: submission.updatedAt,
        });
      }
      for (const item of feedback) {
        await recordCareerSkillEvidence(tx, {
          userId: req.prismaUserId,
          skillName: "Communication",
          category: "SOFT_SKILL",
          sourceType: "INTERVIEW",
          sourceId: item.id,
          origin: "AI_DERIVED",
          claim: `Interview communication evaluation scored ${item.communication}/100.`,
          qualityScore: 45,
          strengthScore: item.communication,
          sourceUpdatedAt: item.updatedAt,
        });
      }
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(
    res,
    "Career DNA refreshed from saved source data",
    await getCareerDNA(prisma, req.prismaUserId),
  );
});

export const listCareerSkillsHandler = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Career skills fetched",
    await prisma.userSkill.findMany({
      where: { userId: req.prismaUserId },
      select: careerSkillSelection,
      orderBy: { name: "asc" },
    }),
  ),
);

export const getCareerSkillHandler = asyncHandler(async (req, res) => {
  const skill = await prisma.userSkill.findFirst({
    where: { id: req.params.id, userId: req.prismaUserId },
    select: careerSkillSelection,
  });
  if (!skill)
    throw Object.assign(new Error("Skill not found"), { statusCode: 404 });
  return successResponse(res, "Career skill fetched", skill);
});

export const listCareerSkillEvidenceHandler = asyncHandler(async (req, res) => {
  const skill = await prisma.userSkill.findFirst({
    where: { id: req.params.id, userId: req.prismaUserId },
    select: { id: true },
  });
  if (!skill)
    throw Object.assign(new Error("Skill not found"), { statusCode: 404 });
  const evidence = await prisma.careerSkillEvidence.findMany({
    where: { userId: req.prismaUserId, skillId: skill.id },
    orderBy: [{ sourceUpdatedAt: "desc" }, { createdAt: "desc" }],
  });
  return successResponse(res, "Career skill evidence fetched", evidence);
});

export const createCareerSkillHandler = asyncHandler(async (req, res) => {
  const body = careerSkillCreateSchema.parse(req.body);
  const skill = await prisma.$transaction((tx) =>
    recordCareerSkillEvidence(tx, {
      userId: req.prismaUserId,
      skillName: body.name,
      category: body.category,
      proficiency: body.proficiency,
      sourceType: "USER_PROFILE",
      sourceId: "manual-skill-entry",
      origin: "USER_PROVIDED",
      claim: `User added ${body.name} to their career skills.`,
      qualityScore: 55,
    }),
  );
  return successResponse(res, "Career skill saved", skill, 201);
});

export const updateCareerSkillHandler = asyncHandler(async (req, res) => {
  const body = careerSkillUpdateSchema.parse(req.body);
  const existing = await prisma.userSkill.findFirst({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!existing)
    throw Object.assign(new Error("Skill not found"), { statusCode: 404 });
  const skill = await prisma.$transaction(async (tx) => {
    const updated = await tx.userSkill.update({
      where: { id: existing.id },
      data: {
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.proficiency !== undefined ? { level: body.proficiency } : {}),
      },
    });
    await recordCareerSkillEvidence(tx, {
      userId: req.prismaUserId,
      skillName: updated.name,
      category: updated.category,
      proficiency: updated.level,
      sourceType: "USER_PROFILE",
      sourceId: `manual-skill-entry:${updated.id}`,
      origin: "USER_PROVIDED",
      claim: `User confirmed ${updated.name}${updated.level ? ` at ${updated.level} proficiency` : ""}.`,
      qualityScore: 55,
    });
    return tx.userSkill.findFirst({
      where: { id: existing.id, userId: req.prismaUserId },
      select: careerSkillSelection,
    });
  });
  return successResponse(res, "Career skill updated", skill);
});

export const listCareerGoalsHandler = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
    select: { id: true },
  });
  const goals = profile
    ? await prisma.careerGoal.findMany({
        where: { profileId: profile.id },
        orderBy: [
          { status: "asc" },
          { targetDate: "asc" },
          { createdAt: "desc" },
        ],
      })
    : [];
  return successResponse(res, "Career goals fetched", goals);
});

export const saveCareerGoalsHandler = asyncHandler(async (req, res) => {
  const { goals } = z
    .object({ goals: z.array(careerGoalSchema).max(30) })
    .strict()
    .parse(req.body);
  const saved = await prisma.$transaction(async (tx) => {
    const profile = await ensureProfile(tx, req.prismaUserId);
    const results = [];
    for (const goal of goals) {
      const { id, ...data } = goal;
      if (id) {
        const owned = await tx.careerGoal.findFirst({
          where: { id, profileId: profile.id },
          select: { id: true },
        });
        if (!owned)
          throw Object.assign(new Error("Career goal not found"), {
            statusCode: 404,
          });
        results.push(await tx.careerGoal.update({ where: { id }, data }));
      } else {
        results.push(
          await tx.careerGoal.upsert({
            where: {
              profileId_goalType_title: {
                profileId: profile.id,
                goalType: data.goalType,
                title: data.title,
              },
            },
            create: { ...data, profileId: profile.id },
            update: data,
          }),
        );
      }
    }
    return results;
  });
  return successResponse(res, "Career goals saved", saved);
});

export const getTargetRolesHandler = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
    select: { id: true },
  });
  const roles = profile
    ? await prisma.careerTargetRole.findMany({
        where: { profileId: profile.id },
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
      })
    : [];
  return successResponse(res, "Target roles fetched", roles);
});

export const getPrimaryTargetRoleHandler = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
    select: { id: true },
  });
  const role = profile
    ? await prisma.careerTargetRole.findFirst({
        where: { profileId: profile.id, isPrimary: true },
      })
    : null;
  return successResponse(res, "Primary target role fetched", role);
});

export const createTargetRoleHandler = asyncHandler(async (req, res) => {
  const body = targetRoleSchema.parse(req.body);
  const role = await prisma.$transaction(
    async (tx) => {
      const profile = await ensureProfile(tx, req.prismaUserId);
      if (body.isPrimary)
        await tx.careerTargetRole.updateMany({
          where: { profileId: profile.id },
          data: { isPrimary: false },
        });
      const saved = await tx.careerTargetRole.upsert({
        where: {
          profileId_roleTitle: {
            profileId: profile.id,
            roleTitle: body.roleTitle,
          },
        },
        create: { ...body, profileId: profile.id },
        update: body,
      });
      const roles = await tx.careerTargetRole.findMany({
        where: { profileId: profile.id },
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        select: { roleTitle: true },
      });
      await tx.careerProfile.update({
        where: { id: profile.id },
        data: { interests: roles.map((item) => item.roleTitle) },
      });
      return saved;
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Target role saved", role, 201);
});

export const updateTargetRoleHandler = asyncHandler(async (req, res) => {
  const body = targetRoleSchema.parse(req.body);
  const existing = await prisma.careerTargetRole.findFirst({
    where: { id: req.params.id, profile: { userId: req.prismaUserId } },
    select: { id: true, profileId: true },
  });
  if (!existing)
    throw Object.assign(new Error("Target role not found"), {
      statusCode: 404,
    });
  const role = await prisma.$transaction(
    async (tx) => {
      if (body.isPrimary)
        await tx.careerTargetRole.updateMany({
          where: { profileId: existing.profileId },
          data: { isPrimary: false },
        });
      const updated = await tx.careerTargetRole.update({
        where: { id: existing.id },
        data: body,
      });
      const roles = await tx.careerTargetRole.findMany({
        where: { profileId: existing.profileId },
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        select: { roleTitle: true },
      });
      await tx.careerProfile.update({
        where: { id: existing.profileId },
        data: { interests: roles.map((item) => item.roleTitle) },
      });
      return updated;
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Target role updated", role);
});

export const saveTargetRoleHandler = asyncHandler(async (req, res) => {
  const body = targetRoleSchema.parse(req.body);
  const role = await prisma.$transaction(
    async (tx) => {
      const profile = await ensureProfile(tx, req.prismaUserId);
      if (body.isPrimary)
        await tx.careerTargetRole.updateMany({
          where: { profileId: profile.id },
          data: { isPrimary: false },
        });
      const saved = await tx.careerTargetRole.upsert({
        where: {
          profileId_roleTitle: {
            profileId: profile.id,
            roleTitle: body.roleTitle,
          },
        },
        create: { ...body, profileId: profile.id },
        update: body,
      });
      const roles = await tx.careerTargetRole.findMany({
        where: { profileId: profile.id },
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        select: { roleTitle: true },
      });
      await tx.careerProfile.update({
        where: { id: profile.id },
        data: { interests: roles.map((item) => item.roleTitle) },
      });
      return saved;
    },
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Target role saved", role);
});
