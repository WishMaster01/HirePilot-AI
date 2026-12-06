const confidenceFrom = (score, evidenceCount, origins) => {
  if (!evidenceCount) return "UNKNOWN";
  if (evidenceCount >= 3 && origins >= 2 && score >= 75) return "HIGH";
  if (evidenceCount >= 2 && score >= 60) return "MEDIUM";
  return "LOW";
};

export const calculateSkillEvidenceSummary = (evidence = []) => {
  const usable = evidence.filter(
    (item) => Number.isFinite(item.qualityScore) && item.qualityScore >= 0,
  );
  if (!usable.length) {
    return {
      confidenceScore: null,
      confidenceLevel: "UNKNOWN",
      lastValidatedAt: null,
      trend: "UNKNOWN",
    };
  }

  const averageQuality =
    usable.reduce((sum, item) => sum + item.qualityScore, 0) / usable.length;
  const distinctOrigins = new Set(usable.map((item) => item.origin)).size;
  const confidenceScore = Math.min(
    100,
    Math.round(
      averageQuality +
        Math.min(20, (usable.length - 1) * 10) +
        Math.min(15, (distinctOrigins - 1) * 7),
    ),
  );
  const ordered = [...usable].sort(
    (left, right) =>
      new Date(right.sourceUpdatedAt || right.createdAt || 0) -
      new Date(left.sourceUpdatedAt || left.createdAt || 0),
  );
  const latestTimestamp = ordered[0].sourceUpdatedAt || ordered[0].createdAt;
  const comparable = ordered.filter(
    (item) =>
      item.sourceType === ordered[0].sourceType &&
      Number.isFinite(item.strengthScore),
  );
  let trend = "UNKNOWN";
  if (comparable.length >= 2) {
    const difference =
      comparable[0].strengthScore - comparable[1].strengthScore;
    trend =
      difference >= 5 ? "IMPROVING" : difference <= -5 ? "DECLINING" : "STABLE";
  }

  return {
    confidenceScore,
    confidenceLevel: confidenceFrom(
      confidenceScore,
      usable.length,
      distinctOrigins,
    ),
    lastValidatedAt: latestTimestamp ? new Date(latestTimestamp) : null,
    trend,
  };
};

export const normalizeSkillName = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

const skillDedupeKey = ({ sourceType, sourceId, origin, skillName }) =>
  [
    sourceType,
    sourceId || "no-source-id",
    origin,
    skillName.toLowerCase(),
  ].join(":");

export const recordCareerSkillEvidence = async (
  tx,
  {
    userId,
    skillName,
    category,
    proficiency,
    sourceType,
    sourceId,
    origin,
    claim,
    qualityScore,
    strengthScore,
    sourceUpdatedAt,
    metadata,
  },
) => {
  const name = normalizeSkillName(skillName);
  if (!name) return null;

  let skill = await tx.userSkill.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" } },
  });
  if (!skill) {
    skill = await tx.userSkill.create({
      data: {
        userId,
        name,
        category: category || null,
        level: origin === "USER_PROVIDED" ? proficiency || null : null,
        source: sourceType.toLowerCase(),
      },
    });
  } else if (
    category !== undefined ||
    (origin === "USER_PROVIDED" && proficiency !== undefined)
  ) {
    skill = await tx.userSkill.update({
      where: { id: skill.id },
      data: {
        ...(category !== undefined ? { category } : {}),
        ...(origin === "USER_PROVIDED" && proficiency !== undefined
          ? { level: proficiency || null }
          : {}),
      },
    });
  }

  const dedupeKey = skillDedupeKey({
    sourceType,
    sourceId,
    origin,
    skillName: name,
  });
  await tx.careerSkillEvidence.upsert({
    where: { userId_dedupeKey: { userId, dedupeKey } },
    create: {
      userId,
      skillId: skill.id,
      sourceType,
      sourceId: sourceId || null,
      origin,
      dedupeKey,
      claim: claim.trim(),
      qualityScore,
      strengthScore: strengthScore ?? null,
      sourceUpdatedAt: sourceUpdatedAt || null,
      metadata,
    },
    update: {
      claim: claim.trim(),
      qualityScore,
      strengthScore: strengthScore ?? null,
      sourceUpdatedAt: sourceUpdatedAt || null,
      metadata,
    },
  });

  const evidence = await tx.careerSkillEvidence.findMany({
    where: { userId, skillId: skill.id },
    select: {
      sourceType: true,
      origin: true,
      qualityScore: true,
      strengthScore: true,
      sourceUpdatedAt: true,
      createdAt: true,
    },
  });
  const summary = calculateSkillEvidenceSummary(evidence);
  return tx.userSkill.update({
    where: { id: skill.id },
    data: summary,
  });
};

export const recordProfileSkillEvidence = async (tx, userId, names = []) => {
  const normalizedNames = [
    ...new Map(
      (Array.isArray(names) ? names : [])
        .map(normalizeSkillName)
        .filter(Boolean)
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  ];
  for (const skillName of normalizedNames) {
    await recordCareerSkillEvidence(tx, {
      userId,
      skillName,
      sourceType: "USER_PROFILE",
      sourceId: "career-profile",
      origin: "USER_PROVIDED",
      claim: `User listed ${skillName} in their career profile.`,
      qualityScore: 55,
      sourceUpdatedAt: new Date(),
    });
  }
};

export const upsertCareerProfile = async (tx, userId, input) => {
  const { targetRoles, ...profileInput } = input;
  const profileData =
    targetRoles === undefined
      ? profileInput
      : { ...profileInput, interests: targetRoles };
  if (profileInput.experience !== undefined)
    profileData.experienceOrigin = "USER_PROVIDED";
  const profile = await tx.careerProfile.upsert({
    where: { userId },
    update: profileData,
    create: {
      ...profileData,
      userId,
      techStack: profileData.techStack || [],
      projects: profileData.projects || [],
      interests: profileData.interests || [],
      preferredLocations: profileData.preferredLocations || [],
    },
  });

  if (profileInput.techStack !== undefined) {
    await recordProfileSkillEvidence(tx, userId, profileInput.techStack);
  }
  const roles = targetRoles ?? profileInput.interests;
  if (roles !== undefined) {
    await tx.careerTargetRole.deleteMany({
      where: {
        profileId: profile.id,
        ...(roles.length ? { roleTitle: { notIn: roles } } : {}),
      },
    });
    await tx.careerTargetRole.updateMany({
      where: { profileId: profile.id },
      data: { isPrimary: false },
    });
    for (const [index, roleName] of roles.entries()) {
      const roleTitle = normalizeSkillName(roleName);
      if (!roleTitle) continue;
      await tx.careerTargetRole.upsert({
        where: { profileId_roleTitle: { profileId: profile.id, roleTitle } },
        create: {
          profileId: profile.id,
          roleTitle,
          isPrimary: index === 0,
        },
        update: index === 0 ? { isPrimary: true } : {},
      });
    }
  }
  return profile;
};

export const extractDeclaredTechnologies = (packageJson = {}) => {
  const groups = [packageJson.dependencies, packageJson.devDependencies];
  return [
    ...new Map(
      groups
        .flatMap((group) =>
          group && typeof group === "object" && !Array.isArray(group)
            ? Object.keys(group)
            : [],
        )
        .map(normalizeSkillName)
        .filter(Boolean)
        .map((name) => [name.toLowerCase(), name]),
    ).values(),
  ];
};

export const buildCareerDNASnapshot = ({
  profile,
  skills = [],
  resumes = [],
  projects = [],
  interviews = [],
  dsa = [],
  submissions = [],
  jobs = [],
  placements = [],
  linkedIn = [],
  roadmaps = [],
  generatedAt = new Date(),
}) => {
  const goals = profile?.goals || [];
  const targetRoles = profile?.targetRoles || [];
  const safeProfile = profile
    ? {
        education: profile.education,
        degree: profile.degree,
        graduationYear: profile.graduationYear,
        experience: profile.experience,
        experienceOrigin: profile.experienceOrigin,
        experienceLevel: profile.experienceLevel,
        location: profile.location,
        preferredLocations: profile.preferredLocations,
        workPreference: profile.workPreference,
        techStack: profile.techStack,
        projects: profile.projects,
        interests: profile.interests,
        updatedAt: profile.updatedAt,
      }
    : null;
  const sources = {
    profile: safeProfile,
    resumes: resumes.map(({ id, title, createdAt, updatedAt }) => ({
      id,
      title,
      createdAt,
      updatedAt,
    })),
    projects: projects.map(
      ({
        id,
        githubUrl,
        projectScore,
        resumeValueScore,
        architectureReview,
        updatedAt,
      }) => {
        const algorithm = architectureReview?.algorithmAnalysis || {};
        const deploymentFiles = (algorithm.filePaths || []).filter((file) =>
          /(^|\/)(dockerfile|docker-compose|\.github\/workflows|vercel\.json|netlify\.toml|render\.yaml|fly\.toml)/i.test(
            String(file).replaceAll("\\", "/"),
          ),
        );
        return {
          id,
          githubUrl,
          projectScore,
          resumeValueScore,
          evidence: {
            architectureScore:
              algorithm.architectureScore ?? projectScore ?? null,
            architectureLayers: algorithm.layers || [],
            declaredSecurityFindings: algorithm.securityFindings || [],
            deploymentFiles,
            aiReviewAvailable: Boolean(architectureReview?.aiAnalysis),
          },
          updatedAt,
        };
      },
    ),
    interviews: interviews.map(
      ({ id, role, status, finalScore, updatedAt }) => ({
        id,
        role,
        status,
        finalScore,
        updatedAt,
      }),
    ),
    dsa: [
      ...dsa.map(({ id, topic, score, updatedAt }) => ({
        id,
        kind: "ASSESSMENT",
        topic,
        score,
        updatedAt,
      })),
      ...submissions.map(({ id, topic, language, score, updatedAt }) => ({
        id,
        kind: "SUBMISSION",
        topic,
        language,
        score,
        updatedAt,
      })),
    ],
    jobs: jobs.map(({ id, role, company, matchPercentage, updatedAt }) => ({
      id,
      role,
      company,
      matchPercentage,
      updatedAt,
    })),
    placements: placements.map(({ id, company, role, status, updatedAt }) => ({
      id,
      company,
      role,
      status,
      updatedAt,
    })),
    linkedIn: linkedIn.map(
      ({ id, headline, recruiterVisibilityScore, updatedAt }) => ({
        id,
        headline,
        recruiterVisibilityScore,
        updatedAt,
      }),
    ),
    roadmaps: roadmaps.map(({ id, role, progress, updatedAt, steps = [] }) => ({
      id,
      role,
      progress,
      updatedAt,
      steps: steps.map(
        ({
          id: stepId,
          title,
          skills,
          completed,
          updatedAt: stepUpdatedAt,
        }) => ({
          id: stepId,
          title,
          skills,
          completed,
          updatedAt: stepUpdatedAt,
        }),
      ),
    })),
  };
  const profileHasData = Boolean(
    safeProfile &&
    [
      safeProfile.education,
      safeProfile.degree,
      safeProfile.graduationYear,
      safeProfile.experience,
      safeProfile.experienceLevel,
      safeProfile.location,
      safeProfile.workPreference,
      safeProfile.techStack?.length,
      safeProfile.projects?.length,
      safeProfile.interests?.length,
      safeProfile.preferredLocations?.length,
    ].some(Boolean),
  );
  const sourceCount =
    (profileHasData ? 1 : 0) +
    goals.length +
    targetRoles.length +
    skills.length +
    Object.entries(sources)
      .filter(([key]) => key !== "profile")
      .reduce(
        (sum, [, value]) => sum + (Array.isArray(value) ? value.length : 0),
        0,
      );
  const freshnessCandidates = [
    profile?.updatedAt,
    ...goals.map((goal) => goal.updatedAt),
    ...targetRoles.map((role) => role.updatedAt),
    ...skills.map((skill) => skill.lastValidatedAt),
    ...Object.values(sources)
      .filter(Array.isArray)
      .flatMap((items) => items.map((item) => item.updatedAt)),
  ]
    .filter(Boolean)
    .map((value) => new Date(value));
  const lastUpdatedAt = freshnessCandidates.length
    ? new Date(Math.max(...freshnessCandidates.map((date) => date.getTime())))
    : null;

  return {
    profile: safeProfile,
    skills: skills.map(({ evidence = [], userId: _userId, ...skill }) => ({
      ...skill,
      evidence: evidence.map((item) => ({
        id: item.id,
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        origin: item.origin,
        claim: item.claim,
        qualityScore: item.qualityScore,
        strengthScore: item.strengthScore,
        sourceUpdatedAt: item.sourceUpdatedAt,
        createdAt: item.createdAt,
      })),
    })),
    goals,
    targetRoles,
    sources,
    confidenceModel:
      "Evidence count, source diversity, and evidence quality; a single AI-derived claim remains LOW confidence.",
    generatedAt,
    lastUpdatedAt,
    hasEnoughData: sourceCount > 0,
  };
};

export const getCareerDNA = async (client, userId) => {
  const [
    profile,
    skills,
    resumes,
    projects,
    interviews,
    dsa,
    submissions,
    jobs,
    placements,
    linkedIn,
    roadmaps,
  ] = await Promise.all([
    client.careerProfile.findUnique({
      where: { userId },
      include: {
        goals: { orderBy: [{ status: "asc" }, { updatedAt: "desc" }] },
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        },
      },
    }),
    client.userSkill.findMany({
      where: { userId },
      include: {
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
      },
      orderBy: { name: "asc" },
    }),
    client.resume.findMany({
      where: { userId },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.projectAnalysis.findMany({
      where: { userId },
      select: {
        id: true,
        githubUrl: true,
        projectScore: true,
        resumeValueScore: true,
        architectureReview: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.interview.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        status: true,
        finalScore: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.dSAAssessment.findMany({
      where: { userId },
      select: { id: true, topic: true, score: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.codingSubmission.findMany({
      where: { userId },
      select: {
        id: true,
        topic: true,
        language: true,
        score: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.jobMatch.findMany({
      where: { userId },
      select: {
        id: true,
        role: true,
        company: true,
        matchPercentage: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.placementApplication.findMany({
      where: { userId },
      select: {
        id: true,
        company: true,
        role: true,
        status: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    }),
    client.linkedInAnalysis.findMany({
      where: { userId },
      select: {
        id: true,
        headline: true,
        recruiterVisibilityScore: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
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
      take: 20,
    }),
  ]);

  return buildCareerDNASnapshot({
    profile,
    skills,
    resumes,
    projects,
    interviews,
    dsa,
    submissions,
    jobs,
    placements,
    linkedIn,
    roadmaps,
  });
};
