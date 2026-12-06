const DIMENSION_WEIGHTS = Object.freeze({
  technicalSkills: 20,
  resume: 15,
  projects: 15,
  dsa: 15,
  interview: 15,
  jobCompatibility: 5,
  communication: 5,
  consistency: 5,
  linkedIn: 5,
});

const clamp = (value, min = 0, max = 100) =>
  Math.max(min, Math.min(max, Math.round(value)));
const validScore = (value) =>
  Number.isFinite(value) && value >= 0 && value <= 100;
const normalized = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const average = (values) =>
  values.length
    ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null;
const dateValue = (value) => {
  const date = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(date) ? date : null;
};
const proficiencyRank = (level) =>
  ({
    BEGINNER: 1,
    DEVELOPING: 2,
    INTERMEDIATE: 2,
    ADEQUATE: 3,
    ADVANCED: 4,
    STRONG: 4,
    EXPERT: 5,
  })[String(level || "").toUpperCase()] || 0;
const rankLabel = (rank) =>
  ["MISSING", "WEAK", "DEVELOPING", "ADEQUATE", "STRONG", "ADVANCED"][rank] ||
  "MISSING";
const confidence = (count, diversity = 1) => {
  if (count >= 5 && diversity >= 2) return "HIGH";
  if (count >= 3 || (count >= 2 && diversity >= 2)) return "MEDIUM";
  return count ? "LOW" : "UNKNOWN";
};

const dimension = ({
  key,
  title,
  score,
  evidence = [],
  count = evidence.length,
  diversity = 1,
  explanation,
  strengths = [],
  weaknesses = [],
}) => ({
  key,
  title,
  score: validScore(score) ? clamp(score) : null,
  confidence: confidence(count, diversity),
  evidence,
  strengths,
  weaknesses,
  explanation:
    score === null || score === undefined
      ? "Not enough saved evidence to calculate this dimension."
      : explanation,
  source: "HYBRID",
});

const skillState = (skill) => {
  if (!skill) return { rank: 0, label: "MISSING" };
  const rank =
    proficiencyRank(skill.level) ||
    (() => {
      const independentEvidence = (skill.evidence || []).filter(
        (item) => item.origin !== "AI_DERIVED",
      );
      if (!independentEvidence.length) return 0;
      const sourceCount = new Set(
        independentEvidence.map((item) => item.sourceType),
      ).size;
      return independentEvidence.length >= 2 && sourceCount >= 2 ? 2 : 1;
    })();
  return { rank, label: rankLabel(rank) };
};

export const analyzeTargetRoleGaps = ({
  targetRole,
  skills = [],
  jobMatches = [],
}) => {
  const skillIndex = new Map(
    skills.map((skill) => [normalized(skill.name), skill]),
  );
  const jobGapCounts = new Map();
  for (const match of jobMatches) {
    for (const missing of match.missingSkills || []) {
      const key = normalized(missing);
      if (key) jobGapCounts.set(key, (jobGapCounts.get(key) || 0) + 1);
    }
  }
  const requirements = new Map();
  for (const name of targetRole?.requiredSkills || []) {
    const key = normalized(name);
    if (key)
      requirements.set(key, {
        name: name.trim(),
        importance: "HIGH",
        sources: ["TARGET_ROLE"],
      });
  }
  for (const name of targetRole?.preferredTechnologies || []) {
    const key = normalized(name);
    if (key && !requirements.has(key))
      requirements.set(key, {
        name: name.trim(),
        importance: "MEDIUM",
        sources: ["TARGET_ROLE_PREFERENCE"],
      });
  }
  for (const [key, count] of jobGapCounts) {
    if (!requirements.has(key)) {
      const match = jobMatches.find((item) =>
        (item.missingSkills || []).some((skill) => normalized(skill) === key),
      );
      requirements.set(key, {
        name:
          match?.missingSkills?.find((skill) => normalized(skill) === key) ||
          key,
        importance: count >= 3 ? "HIGH" : "MEDIUM",
        sources: [`${count} SAVED JOB MATCH${count === 1 ? "" : "ES"}`],
      });
    }
  }

  const gaps = [...requirements.entries()]
    .map(([key, requirement]) => {
      const skill = skillIndex.get(key);
      const state = skillState(skill);
      const shortfall = Math.max(0, 3 - state.rank);
      const gapStatus = state.label;
      const jobFrequency = jobGapCounts.get(key) || 0;
      const impact =
        requirement.importance === "HIGH" || jobFrequency >= 3
          ? "HIGH"
          : "MEDIUM";
      const effortHours =
        shortfall === 0 ? 0 : shortfall === 1 ? 2 : shortfall === 2 ? 5 : 8;
      return {
        skill: requirement.name,
        currentLevel: skill?.level || gapStatus,
        status: gapStatus,
        targetLevel: "ADEQUATE",
        evidence: (skill?.evidence || []).map((item) => ({
          sourceType: item.sourceType,
          sourceId: item.sourceId,
          origin: item.origin,
          claim: item.claim,
          confidence: skill.confidenceLevel,
        })),
        importance: requirement.importance,
        impact,
        effortHours,
        effort: effortHours
          ? `${effortHours}–${effortHours + 2} hours`
          : "Maintenance",
        recommendation:
          state.rank === 0
            ? `Build and document a small ${requirement.name} example, then add it to a project.`
            : `Practice ${requirement.name} in a role-relevant project and record stronger evidence.`,
        source: [
          ...requirement.sources,
          ...(jobFrequency ? [`JOB_MATCH_GAPS:${jobFrequency}`] : []),
        ],
        priority: clamp(
          (requirement.importance === "HIGH" ? 45 : 25) +
            shortfall * 10 +
            Math.min(jobFrequency, 4) * 5,
        ),
      };
    })
    .sort((a, b) => b.priority - a.priority || a.skill.localeCompare(b.skill));

  const covered = gaps.filter((item) =>
    ["ADEQUATE", "STRONG", "ADVANCED"].includes(item.status),
  ).length;
  return {
    targetRole: targetRole
      ? {
          id: targetRole.id,
          roleTitle: targetRole.roleTitle,
          seniority: targetRole.seniority,
          source: targetRole.source,
        }
      : null,
    requirementCount: gaps.length,
    coveredCount: covered,
    coverageScore: gaps.length
      ? Math.round((covered / gaps.length) * 100)
      : null,
    confidence: gaps.length
      ? confidence(
          gaps.reduce(
            (sum, item) =>
              sum +
              (skillIndex.get(normalized(item.skill))?.evidence?.length || 0),
            gaps.filter((item) => item.status === "MISSING").length,
          ),
          1,
        )
      : "UNKNOWN",
    gaps,
    source: "HYBRID",
    explanation: gaps.length
      ? "Requirements come from the saved target role and repeated missing skills in saved job matches. Coverage requires saved proficiency or accumulated skill evidence."
      : "Add required skills to a target role or save job matches to calculate role coverage.",
  };
};

export const buildCareerIntelligence = ({
  profile,
  skills = [],
  resumes = [],
  projects = [],
  interviews = [],
  dsaAssessments = [],
  submissions = [],
  jobMatches = [],
  applications = [],
  linkedIn = [],
  roadmaps = [],
  now = new Date(),
}) => {
  const primaryRole =
    profile?.targetRoles?.find((role) => role.isPrimary) ||
    profile?.targetRoles?.[0] ||
    null;
  const targetRoleAnalysis = analyzeTargetRoleGaps({
    targetRole: primaryRole,
    skills,
    jobMatches,
  });
  const latestResume = resumes[0] || null;
  const latestAnalysis = latestResume?.analyses?.[0] || null;
  const technicalSkillsScore = targetRoleAnalysis.requirementCount
    ? Math.round(
        (targetRoleAnalysis.coveredCount /
          targetRoleAnalysis.requirementCount) *
          100,
      )
    : average(
        skills
          .map(
            (skill) =>
              ({ BEGINNER: 25, INTERMEDIATE: 50, ADVANCED: 75, EXPERT: 90 })[
                String(skill.level || "").toUpperCase()
              ],
          )
          .filter(Number.isFinite),
      );
  const scoredProjectValues = projects
    .map(
      (item) =>
        item.projectScore ??
        item.architectureReview?.algorithmAnalysis?.architectureScore,
    )
    .filter(validScore);
  const feedback = interviews.flatMap((interview) =>
    (interview.feedback || []).map((item) => ({
      ...item,
      role: interview.role,
      interviewId: interview.id,
    })),
  );
  const dsaValues = [
    ...dsaAssessments.map((item) => item.score),
    ...submissions.map((item) => item.score),
  ].filter(validScore);
  const jobValues = jobMatches
    .map((item) => item.matchPercentage)
    .filter(validScore);
  const communicationValues = feedback
    .map((item) => item.communication)
    .filter(validScore);
  const latestLinkedIn = linkedIn[0] || null;
  const weaknessEvidence = new Map();
  for (const item of feedback) {
    const raw = item.raw && typeof item.raw === "object" ? item.raw : {};
    const statements = [
      ...(Array.isArray(raw.weaknesses) ? raw.weaknesses : []),
      ...(Array.isArray(raw.improvementTips) ? raw.improvementTips : []),
    ].filter((value) => typeof value === "string" && value.trim());
    for (const statement of new Set(statements.map((value) => value.trim()))) {
      const key = normalized(statement);
      const entry = weaknessEvidence.get(key) || {
        weakness: statement.trim(),
        roles: new Set(),
        interviewIds: new Set(),
      };
      entry.roles.add(item.role);
      if (item.interviewId) entry.interviewIds.add(item.interviewId);
      weaknessEvidence.set(key, entry);
    }
  }
  const interviewWeaknessSignals = [...weaknessEvidence.values()]
    .map((item) => ({
      weakness: item.weakness,
      roles: [...item.roles],
      occurrences: item.interviewIds.size,
      confidence: item.interviewIds.size >= 3 ? "MEDIUM" : "LOW",
      source: "AI_HYPOTHESIS",
    }))
    .sort((a, b) => b.occurrences - a.occurrences)
    .slice(0, 10);
  const practiceDates = [...dsaAssessments, ...submissions]
    .map((item) => dateValue(item.createdAt))
    .filter((time) => time !== null && time >= now.getTime() - 30 * 86400000)
    .map((time) => new Date(time).toISOString().slice(0, 10));
  const practiceDays = new Set(practiceDates).size;
  const dimensions = [
    dimension({
      key: "technicalSkills",
      title: "Target skill coverage",
      score: technicalSkillsScore,
      count: Math.max(
        targetRoleAnalysis.requirementCount ? 1 : 0,
        skills.reduce(
          (sum, skill) =>
            sum + (skill.evidence?.length || (skill.level ? 1 : 0)),
          0,
        ),
      ),
      diversity:
        new Set(
          skills
            .flatMap((skill) => skill.evidence || [])
            .map((item) => item.sourceType),
        ).size || 1,
      evidence: targetRoleAnalysis.requirementCount
        ? [
            `${targetRoleAnalysis.coveredCount} of ${targetRoleAnalysis.requirementCount} saved role requirements are adequately covered`,
          ]
        : skills
            .filter((skill) => skill.level)
            .map((skill) => `${skill.name}: ${skill.level}`),
      explanation: targetRoleAnalysis.requirementCount
        ? "Adequate coverage is based on evidence-backed skills against the saved role requirements."
        : "Average of explicitly saved proficiency levels; ungraded skill mentions are not scored.",
      strengths: targetRoleAnalysis.gaps
        .filter((item) =>
          ["ADEQUATE", "STRONG", "ADVANCED"].includes(item.status),
        )
        .map((item) => item.skill),
      weaknesses: targetRoleAnalysis.gaps
        .filter(
          (item) => !["ADEQUATE", "STRONG", "ADVANCED"].includes(item.status),
        )
        .map((item) => item.skill),
    }),
    dimension({
      key: "resume",
      title: "Resume analysis",
      score: latestAnalysis?.score,
      count: latestAnalysis ? 1 : 0,
      evidence: latestAnalysis
        ? [`${latestResume.title}: saved ${latestAnalysis.type} analysis`]
        : [],
      explanation: "Latest persisted resume analysis score.",
      strengths:
        latestAnalysis?.score >= 70
          ? ["Latest resume analysis is at least 70/100"]
          : [],
      weaknesses:
        latestAnalysis && latestAnalysis.score < 60
          ? ["Latest resume analysis is below 60/100"]
          : [],
    }),
    dimension({
      key: "projects",
      title: "Project evidence",
      score: average(scoredProjectValues),
      count: scoredProjectValues.length,
      evidence: scoredProjectValues.map(
        (score, index) => `Saved project analysis ${index + 1}: ${score}/100`,
      ),
      explanation: "Average of persisted project architecture scores.",
      strengths:
        scoredProjectValues.length && average(scoredProjectValues) >= 70
          ? ["Project analysis average is at least 70/100"]
          : [],
      weaknesses:
        scoredProjectValues.length && average(scoredProjectValues) < 60
          ? ["Project analysis average is below 60/100"]
          : [],
    }),
    dimension({
      key: "dsa",
      title: "DSA practice",
      score: average(dsaValues),
      count: dsaValues.length,
      evidence: [
        ...dsaAssessments.map(
          (item) => `${item.topic}: assessment ${item.score}/100`,
        ),
        ...submissions
          .filter((item) => validScore(item.score))
          .map(
            (item) =>
              `${item.topic || item.language}: code review ${item.score}/100`,
          ),
      ],
      explanation:
        "Average of persisted DSA assessments and scored coding reviews; unreviewed submissions are excluded.",
      strengths:
        dsaValues.length && average(dsaValues) >= 70
          ? ["Scored DSA history averages at least 70/100"]
          : [],
      weaknesses:
        dsaValues.length && average(dsaValues) < 60
          ? ["Scored DSA history averages below 60/100"]
          : [],
    }),
    dimension({
      key: "interview",
      title: "Interview performance",
      score: average(
        feedback.map((item) => item.finalScore).filter(validScore),
      ),
      count: feedback.filter((item) => validScore(item.finalScore)).length,
      evidence: feedback
        .filter((item) => validScore(item.finalScore))
        .map((item) => `${item.role}: feedback ${item.finalScore}/100`),
      explanation: "Average of persisted interview feedback scores.",
      strengths:
        feedback.length &&
        average(feedback.map((item) => item.finalScore).filter(validScore)) >=
          70
          ? ["Interview feedback average is at least 70/100"]
          : [],
      weaknesses:
        feedback.length &&
        average(feedback.map((item) => item.finalScore).filter(validScore)) < 60
          ? ["Interview feedback average is below 60/100"]
          : [],
    }),
    dimension({
      key: "jobCompatibility",
      title: "Saved job compatibility",
      score: average(jobValues),
      count: jobValues.length,
      evidence: jobMatches
        .slice(0, 10)
        .map(
          (item) =>
            `${item.role}${item.company ? ` at ${item.company}` : ""}: saved match ${item.matchPercentage}%`,
        ),
      explanation:
        "Average of saved job-match results; this reflects saved listings, not the whole job market.",
      strengths:
        jobValues.length && average(jobValues) >= 70
          ? ["Saved job matches average at least 70%"]
          : [],
      weaknesses:
        jobValues.length && average(jobValues) < 50
          ? ["Saved job matches average below 50%"]
          : [],
    }),
    dimension({
      key: "communication",
      title: "Communication feedback",
      score: average(communicationValues),
      count: communicationValues.length,
      evidence: feedback
        .filter((item) => validScore(item.communication))
        .map((item) => `${item.role}: communication ${item.communication}/100`),
      explanation:
        "Average communication ratings from saved interview feedback.",
      strengths:
        communicationValues.length && average(communicationValues) >= 70
          ? ["Interview communication feedback averages at least 70/100"]
          : [],
      weaknesses:
        communicationValues.length && average(communicationValues) < 60
          ? ["Interview communication feedback averages below 60/100"]
          : [],
    }),
    dimension({
      key: "consistency",
      title: "Recent practice consistency",
      score: practiceDays ? clamp((practiceDays / 12) * 100) : null,
      count: practiceDays,
      evidence: practiceDays
        ? [
            `Practice activity on ${practiceDays} distinct days in the last 30 days`,
          ]
        : [],
      explanation:
        "Distinct days with saved DSA assessments or coding submissions divided by a 12-day practice reference over 30 days.",
      strengths:
        practiceDays >= 8
          ? [
              "Practice activity occurred on at least 8 days in the last 30 days",
            ]
          : [],
      weaknesses:
        practiceDays > 0 && practiceDays < 3
          ? [
              "Practice activity occurred on fewer than 3 days in the last 30 days",
            ]
          : [],
    }),
    dimension({
      key: "linkedIn",
      title: "LinkedIn role alignment",
      score: latestLinkedIn?.recruiterVisibilityScore,
      count: latestLinkedIn ? 1 : 0,
      evidence: latestLinkedIn
        ? [
            `Latest saved LinkedIn analysis${latestLinkedIn.updatedAt ? ` updated ${new Date(latestLinkedIn.updatedAt).toISOString().slice(0, 10)}` : ""}.`,
          ]
        : [],
      explanation:
        "Deterministic keyword and profile-completeness score from the latest saved LinkedIn analysis.",
      strengths:
        latestLinkedIn?.recruiterVisibilityScore >= 70
          ? ["Latest LinkedIn analysis scored at least 70/100"]
          : [],
      weaknesses:
        latestLinkedIn?.recruiterVisibilityScore < 60
          ? ["Latest LinkedIn analysis scored below 60/100"]
          : [],
    }),
  ];

  const available = dimensions.filter((item) => item.score !== null);
  const totalWeight = available.reduce(
    (sum, item) => sum + DIMENSION_WEIGHTS[item.key],
    0,
  );
  const readinessScore =
    available.length >= 2
      ? clamp(
          available.reduce(
            (sum, item) => sum + item.score * DIMENSION_WEIGHTS[item.key],
            0,
          ) / totalWeight,
        )
      : null;
  const sampleCount = available.reduce(
    (sum, item) =>
      sum +
      (item.confidence === "HIGH"
        ? 5
        : item.confidence === "MEDIUM"
          ? 3
          : item.confidence === "LOW"
            ? 1
            : 0),
    0,
  );
  const readinessConfidence =
    readinessScore === null
      ? "UNKNOWN"
      : confidence(sampleCount, available.length);
  const strengths = available
    .filter((item) => item.score >= 70)
    .map((item) => ({
      dimension: item.title,
      score: item.score,
      explanation: item.strengths[0] || item.explanation,
    }));
  const weaknesses = available
    .filter((item) => item.score < 60)
    .map((item) => ({
      dimension: item.title,
      score: item.score,
      explanation: item.weaknesses[0] || item.explanation,
    }));
  const contributions = available
    .map((item) => ({
      ...item,
      contributionPoints:
        readinessScore === null
          ? null
          : ((item.score - readinessScore) * DIMENSION_WEIGHTS[item.key]) /
            totalWeight,
      weightedContribution:
        readinessScore === null
          ? null
          : (item.score * DIMENSION_WEIGHTS[item.key]) / totalWeight,
    }))
    .sort((a, b) => (b.contributionPoints || 0) - (a.contributionPoints || 0));

  if (available.some((item) => item.key === "resume" && item.score >= 90))
    strengths.push({
      dimension: "Resume strength",
      score: available.find((item) => item.key === "resume").score,
      explanation: "Latest persisted resume analysis scored at least 90/100.",
    });
  if (available.some((item) => item.key === "dsa" && item.score >= 70))
    strengths.push({
      dimension: "DSA readiness",
      score: available.find((item) => item.key === "dsa").score,
      explanation:
        "Saved DSA assessments and scored reviews average at least 70/100.",
    });
  if (
    targetRoleAnalysis.gaps.some((item) =>
      ["ADEQUATE", "STRONG", "ADVANCED"].includes(item.status),
    )
  )
    strengths.push({
      dimension: "Target-role skills",
      score: targetRoleAnalysis.coverageScore,
      explanation: `${targetRoleAnalysis.coveredCount} of ${targetRoleAnalysis.requirementCount} saved requirements are adequately covered.`,
    });
  if (available.some((item) => item.key === "interview" && item.score >= 70))
    strengths.push({
      dimension: "Interview readiness",
      score: available.find((item) => item.key === "interview").score,
      explanation: "Saved interview feedback averages at least 70/100.",
    });
  if (available.some((item) => item.key === "projects" && item.score >= 70))
    strengths.push({
      dimension: "Project evidence",
      score: available.find((item) => item.key === "projects").score,
      explanation: "Saved project architecture scores average at least 70/100.",
    });
  const highRequirementGaps = targetRoleAnalysis.gaps.filter(
    (item) =>
      item.importance === "HIGH" &&
      !["ADEQUATE", "STRONG", "ADVANCED"].includes(item.status),
  );
  if (highRequirementGaps.length)
    weaknesses.push({
      dimension: "Target-role skill gaps",
      score: targetRoleAnalysis.coverageScore,
      explanation: `${highRequirementGaps.length} high-importance saved requirements remain below adequate evidence.`,
    });
  if (available.some((item) => item.key === "consistency" && item.score < 25))
    weaknesses.push({
      dimension: "Practice consistency",
      score: available.find((item) => item.key === "consistency").score,
      explanation:
        "Saved DSA activity occurred on fewer than 3 days in the last 30 days.",
    });

  const risks = [];
  const opportunities = [];
  const latestResumeTime = dateValue(latestResume?.updatedAt);
  if (
    latestResumeTime !== null &&
    now.getTime() - latestResumeTime > 180 * 86400000
  )
    risks.push({
      code: "STALE_RESUME",
      title: "Resume may be out of date",
      explanation: `The latest saved resume was updated ${Math.floor((now.getTime() - latestResumeTime) / 86400000)} days ago.`,
      source: "ALGORITHMIC",
      targetModule: "resume",
    });
  if (applications.length) {
    const latestApplicationTime = Math.max(
      ...applications.map((item) => dateValue(item.updatedAt) ?? 0),
    );
    if (
      latestApplicationTime &&
      now.getTime() - latestApplicationTime > 45 * 86400000
    )
      risks.push({
        code: "APPLICATION_INACTIVITY",
        title: "Application activity has paused",
        explanation: "No saved application has changed in the last 45 days.",
        source: "ALGORITHMIC",
        targetModule: "placements",
      });
  }
  if (
    targetRoleAnalysis.gaps.filter(
      (item) => item.status === "MISSING" && item.importance === "HIGH",
    ).length
  )
    risks.push({
      code: "TARGET_SKILL_GAPS",
      title: "Required target-role skills are missing",
      explanation: `${targetRoleAnalysis.gaps.filter((item) => item.status === "MISSING" && item.importance === "HIGH").length} high-importance role requirements have no saved skill evidence.`,
      source: "ALGORITHMIC",
      targetModule: "career",
    });
  const sortedFeedback = feedback
    .filter((item) => validScore(item.finalScore))
    .sort(
      (a, b) => (dateValue(b.createdAt) || 0) - (dateValue(a.createdAt) || 0),
    );
  if (sortedFeedback.length >= 6) {
    const recent = average(
      sortedFeedback.slice(0, 3).map((item) => item.finalScore),
    );
    const previous = average(
      sortedFeedback.slice(3, 6).map((item) => item.finalScore),
    );
    if (previous - recent >= 8)
      risks.push({
        code: "INTERVIEW_SCORE_DECLINE",
        title: "Recent interview scores have declined",
        explanation: `The latest three feedback scores average ${recent}; the previous three average ${previous}.`,
        source: "ALGORITHMIC",
        targetModule: "interviews",
      });
  }
  if (
    targetRoleAnalysis.requirementCount &&
    targetRoleAnalysis.coverageScore !== null &&
    targetRoleAnalysis.coverageScore < 40
  ) {
    risks.push({
      code: "TARGET_ROLE_MISMATCH",
      title: "Saved evidence covers a small share of target-role requirements",
      explanation: `${targetRoleAnalysis.coveredCount} of ${targetRoleAnalysis.requirementCount} saved requirements are adequately covered.`,
      source: "ALGORITHMIC",
      targetModule: "career",
    });
  }
  const latestDsaTime = Math.max(
    ...[...dsaAssessments, ...submissions].map(
      (item) => dateValue(item.createdAt) || 0,
    ),
  );
  if (latestDsaTime && now.getTime() - latestDsaTime > 30 * 86400000)
    risks.push({
      code: "DSA_INACTIVITY",
      title: "No recent DSA activity",
      explanation:
        "No DSA assessment or coding submission has been saved in the last 30 days.",
      source: "ALGORITHMIC",
      targetModule: "dsa",
    });
  const latestLinkedInTime = dateValue(
    latestLinkedIn?.updatedAt || latestLinkedIn?.createdAt,
  );
  if (
    latestLinkedInTime !== null &&
    now.getTime() - latestLinkedInTime > 180 * 86400000
  )
    risks.push({
      code: "STALE_LINKEDIN_ANALYSIS",
      title: "LinkedIn profile analysis may be out of date",
      explanation:
        "The latest saved LinkedIn analysis is more than 180 days old.",
      source: "ALGORITHMIC",
      targetModule: "linkedin",
    });
  for (const match of jobMatches
    .filter((item) => item.matchPercentage >= 75)
    .slice(0, 3))
    opportunities.push({
      code: `SAVED_JOB_MATCH:${match.id}`,
      title: `Strong saved match: ${match.role}`,
      explanation: `A saved job match scored ${match.matchPercentage}%${match.company ? ` at ${match.company}` : ""}.`,
      evidence: { jobMatchId: match.id, score: match.matchPercentage },
      classification: "OBSERVED_FACT",
      source: "ALGORITHMIC",
      targetModule: "jobs",
    });
  if (targetRoleAnalysis.coverageScore >= 75)
    opportunities.push({
      code: "TARGET_ROLE_COVERAGE",
      title: `Strong evidence coverage for ${primaryRole.roleTitle}`,
      explanation: `${targetRoleAnalysis.coveredCount} of ${targetRoleAnalysis.requirementCount} saved requirements are adequately covered.`,
      evidence: { coverageScore: targetRoleAnalysis.coverageScore },
      classification: "ALGORITHMIC_INFERENCE",
      source: "ALGORITHMIC",
      targetModule: "jobs",
    });

  const actionCandidates = [];
  const addAction = (action) => {
    if (
      !actionCandidates.some(
        (candidate) => candidate.actionKey === action.actionKey,
      )
    )
      actionCandidates.push(action);
  };
  const topGap = targetRoleAnalysis.gaps.find(
    (item) =>
      item.status === "MISSING" ||
      item.status === "WEAK" ||
      item.status === "DEVELOPING",
  );
  if (topGap)
    addAction({
      actionKey: `skill-gap:${normalized(topGap.skill)}`,
      title: `Build evidence for ${topGap.skill}`,
      reason: `${topGap.skill} is ${topGap.status.toLowerCase()} against ${primaryRole?.roleTitle || "saved job requirements"}; ${topGap.source.join(", ")}.`,
      impact: topGap.impact,
      effort: topGap.effort,
      source: "TARGET_ROLE_AND_JOB_EVIDENCE",
      targetModule: "roadmap",
      priorityFactors: {
        impact: topGap.impact === "HIGH" ? 3 : 2,
        relevance: 3,
        urgency: topGap.status === "MISSING" ? 3 : 2,
        confidence: topGap.status === "MISSING" ? 85 : 65,
        effortHours: topGap.effortHours || 1,
      },
    });
  if (risks.some((item) => item.code === "STALE_RESUME") || !latestAnalysis)
    addAction({
      actionKey: "resume:analyze",
      title: latestAnalysis
        ? "Refresh your resume analysis"
        : "Analyze your resume",
      reason: latestAnalysis
        ? "The latest resume may be stale."
        : "No saved resume analysis is available yet.",
      impact: "HIGH",
      effort: "20–30 minutes",
      source: "RESUME_DATA",
      targetModule: "resume",
      priorityFactors: {
        impact: 3,
        relevance: 3,
        urgency: latestAnalysis ? 2 : 3,
        confidence: 90,
        effortHours: 1,
      },
    });
  const lowestDimension = [...available].sort((a, b) => a.score - b.score)[0];
  if (lowestDimension && lowestDimension.score < 70)
    addAction({
      actionKey: `dimension:${lowestDimension.key}`,
      title:
        lowestDimension.key === "dsa"
          ? "Practice a focused DSA session"
          : lowestDimension.key === "interview" ||
              lowestDimension.key === "communication"
            ? "Complete a targeted mock interview"
            : lowestDimension.key === "projects"
              ? "Strengthen a project and record the result"
              : lowestDimension.key === "jobCompatibility"
                ? "Review the gaps in your saved job matches"
                : lowestDimension.key === "resume"
                  ? "Improve and reanalyze your resume"
                  : lowestDimension.key === "linkedIn"
                    ? "Refresh your LinkedIn profile analysis"
                    : "Add evidence for your technical skills",
      reason: `${lowestDimension.title} is the lowest measured readiness dimension at ${lowestDimension.score}/100.`,
      impact: "HIGH",
      effort: "30–60 minutes",
      source: "READINESS_DIMENSION",
      targetModule:
        lowestDimension.key === "dsa"
          ? "dsa"
          : lowestDimension.key === "interview" ||
              lowestDimension.key === "communication"
            ? "interviews"
            : lowestDimension.key === "linkedIn"
              ? "linkedin"
              : lowestDimension.key,
      priorityFactors: {
        impact: 3,
        relevance: 2,
        urgency: lowestDimension.score < 50 ? 3 : 2,
        confidence:
          lowestDimension.confidence === "HIGH"
            ? 90
            : lowestDimension.confidence === "MEDIUM"
              ? 70
              : 45,
        effortHours: 1,
      },
    });
  if (!profile?.education || !profile?.experience)
    addAction({
      actionKey: "profile:complete",
      title: "Complete your career profile",
      reason:
        "Education or experience details are missing, limiting role-specific analysis.",
      impact: "MEDIUM",
      effort: "10–15 minutes",
      source: "PROFILE_COMPLETENESS",
      targetModule: "career",
      priorityFactors: {
        impact: 2,
        relevance: 2,
        urgency: 2,
        confidence: 95,
        effortHours: 1,
      },
    });
  if (!interviews.length)
    addAction({
      actionKey: "interview:first",
      title: "Complete your first mock interview",
      reason:
        "There is no saved interview feedback to measure interview readiness.",
      impact: "HIGH",
      effort: "30–45 minutes",
      source: "MISSING_INTERVIEW_EVIDENCE",
      targetModule: "interviews",
      priorityFactors: {
        impact: 3,
        relevance: 2,
        urgency: 2,
        confidence: 95,
        effortHours: 1,
      },
    });
  const maxRawPriority = Math.max(
    1,
    ...actionCandidates.map(
      (item) =>
        (item.priorityFactors.impact *
          item.priorityFactors.relevance *
          item.priorityFactors.urgency *
          item.priorityFactors.confidence) /
        item.priorityFactors.effortHours,
    ),
  );
  const actions = actionCandidates
    .map((item) => ({
      ...item,
      priority: clamp(
        ((item.priorityFactors.impact *
          item.priorityFactors.relevance *
          item.priorityFactors.urgency *
          item.priorityFactors.confidence) /
          item.priorityFactors.effortHours /
          maxRawPriority) *
          100,
      ),
      sourceFingerprint: null,
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 5);

  const sourceSummary = {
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
  };
  const data = {
    profile,
    resumes,
    projects,
    interviews,
    dsa: dsaAssessments,
    submissions,
    placements: applications,
    jobs: jobMatches,
    skills,
    linkedIn,
    roadmaps,
  };
  const placementGroups = applications.reduce((groups, item) => {
    if (!item.role?.trim()) return groups;
    const key = normalized(item.role);
    const group = groups.get(key) || {
      role: item.role.trim(),
      applications: 0,
      interviews: 0,
      offers: 0,
      rejections: 0,
    };
    group.applications += 1;
    if (
      ["OA_CLEARED", "TECHNICAL", "HR", "INTERVIEW", "OFFER"].includes(
        item.status,
      )
    )
      group.interviews += 1;
    if (item.status === "OFFER") group.offers += 1;
    if (item.status === "REJECTED") group.rejections += 1;
    groups.set(key, group);
    return groups;
  }, new Map());
  const placementPatterns = [...placementGroups.values()]
    .filter((item) => item.applications >= 5)
    .map((item) => ({
      ...item,
      interviewConversion: Math.round(
        (item.interviews / item.applications) * 100,
      ),
      sampleSize: item.applications,
      source: "ALGORITHMIC",
    }));
  return {
    generatedAt: now,
    source: "HYBRID",
    data,
    sourceSummary,
    readiness: {
      score: readinessScore,
      confidence: readinessConfidence,
      explanation:
        readinessScore === null
          ? "Not enough data. Readiness requires at least two scored dimensions from persisted user activity."
          : `Weighted average of ${available.length} evidence-backed dimensions. Dimension weights are normalized over available evidence; missing dimensions are excluded.`,
      weightingMethod: DIMENSION_WEIGHTS,
      evidenceCount: sampleCount,
      dimensions: contributions,
      strengths,
      weaknesses,
      largestOpportunity: targetRoleAnalysis.gaps[0] || null,
    },
    targetRoleAnalysis,
    risks,
    opportunities,
    actions,
    placementPatterns,
    interviewWeaknessSignals,
    milestones: collectCareerMilestones({
      profile,
      resumes,
      interviews,
      dsaAssessments,
      submissions,
      applications,
      roadmaps,
      targetRoleAnalysis,
      readinessScore,
    }),
    practiceDaysLast30: practiceDays,
  };
};

export const collectCareerMilestones = ({
  profile,
  resumes = [],
  interviews = [],
  dsaAssessments = [],
  submissions = [],
  applications = [],
  roadmaps = [],
  targetRoleAnalysis,
  readinessScore,
}) => {
  const milestones = [];
  const latestAnalysis = resumes[0]?.analyses?.[0];
  if (latestAnalysis?.score >= 90)
    milestones.push({
      code: "ATS_90",
      title: "90+ resume analysis",
      description: `A saved resume analysis scored ${latestAnalysis.score}/100.`,
      source: "DETERMINISTIC",
      metadata: { analysisId: latestAnalysis.id, score: latestAnalysis.score },
    });
  if (interviews.some((item) => (item.feedback || []).length))
    milestones.push({
      code: "FIRST_INTERVIEW_FEEDBACK",
      title: "First mock interview completed",
      description: "Saved interview feedback is available.",
      source: "DETERMINISTIC",
    });
  const reviewedProblemIds = new Set(
    submissions
      .filter((item) => validScore(item.score) && item.problemId)
      .map((item) => item.problemId),
  );
  if (reviewedProblemIds.size >= 100)
    milestones.push({
      code: "100_REVIEWED_DSA_PROBLEMS",
      title: "100 reviewed DSA problems",
      description: "At least 100 distinct problems have a saved scored review.",
      source: "DETERMINISTIC",
      metadata: { count: reviewedProblemIds.size },
    });
  if (readinessScore !== null && readinessScore >= 70)
    milestones.push({
      code: "READINESS_70",
      title: "Career readiness reached 70",
      description:
        "The current evidence-backed readiness score is at least 70.",
      source: "DETERMINISTIC",
      metadata: { score: readinessScore },
    });
  if (applications.length >= 10)
    milestones.push({
      code: "TEN_APPLICATIONS",
      title: "10 applications tracked",
      description: "Ten or more saved placement applications are tracked.",
      source: "DETERMINISTIC",
      metadata: { count: applications.length },
    });
  if (applications.some((item) => item.status === "OFFER"))
    milestones.push({
      code: "OFFER_RECEIVED",
      title: "Offer recorded",
      description: "An offer is recorded in placement tracking.",
      source: "USER_PROVIDED",
    });
  const completedRoadmapSteps = roadmaps.flatMap((roadmap) =>
    (roadmap.steps || [])
      .filter((step) => step.completed)
      .map((step) => ({ roadmap, step })),
  );
  if (completedRoadmapSteps.length)
    milestones.push({
      code: "ROADMAP_STEP_COMPLETED",
      title: "Career roadmap progress",
      description: `${completedRoadmapSteps.length} roadmap learning step${completedRoadmapSteps.length === 1 ? "" : "s"} completed.`,
      source: "DETERMINISTIC",
      metadata: { completedSteps: completedRoadmapSteps.length },
    });
  const completedStepSkills = new Set(
    completedRoadmapSteps.flatMap(({ step }) =>
      [...(step.skills || []), ...(step.technologies || [])].map(normalized),
    ),
  );
  for (const gap of targetRoleAnalysis?.gaps || [])
    if (
      gap.importance === "HIGH" &&
      completedStepSkills.has(normalized(gap.skill))
    )
      milestones.push({
        code: `HIGH_PRIORITY_GAP_LEARNING:${normalized(gap.skill)}`,
        title: `Learning step completed for ${gap.skill}`,
        description: `A roadmap learning step related to the high-priority ${gap.skill} gap was marked complete. Further evidence is needed to establish proficiency.`,
        source: "HYBRID",
        metadata: { skill: gap.skill, learningEvidenceOnly: true },
      });
  const interviewScores = interviews
    .flatMap((item) => item.feedback || [])
    .filter((item) => validScore(item.finalScore))
    .sort(
      (a, b) => (dateValue(a.createdAt) || 0) - (dateValue(b.createdAt) || 0),
    );
  if (interviewScores.length >= 6) {
    const prior = average(
      interviewScores.slice(-6, -3).map((item) => item.finalScore),
    );
    const recent = average(
      interviewScores.slice(-3).map((item) => item.finalScore),
    );
    if (recent - prior >= 8)
      milestones.push({
        code: "INTERVIEW_IMPROVEMENT",
        title: "Interview performance improved",
        description: `The latest three interview scores average ${recent}, up from ${prior}.`,
        source: "DETERMINISTIC",
        metadata: { recentAverage: recent, previousAverage: prior },
      });
  }
  if (profile?.targetRoles?.length && resumes.length)
    milestones.push({
      code: "ROLE_AND_RESUME",
      title: "Target role and resume connected",
      description:
        "A target role and at least one saved resume are available for role analysis.",
      source: "DETERMINISTIC",
    });
  return milestones;
};

export const scoreActionPriority = ({
  impact,
  relevance,
  urgency,
  confidence: confidenceScore,
  effortHours,
}) => {
  const impactValue = { LOW: 1, MEDIUM: 2, HIGH: 3 }[impact] || 1;
  const effort = Math.max(1, Number(effortHours) || 1);
  return (
    (impactValue *
      relevance *
      urgency *
      Math.max(0, Math.min(100, confidenceScore))) /
    effort
  );
};
