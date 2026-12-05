CREATE TYPE "CareerConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN');
CREATE TYPE "SkillTrend" AS ENUM ('IMPROVING', 'STABLE', 'DECLINING', 'UNKNOWN');
CREATE TYPE "SkillEvidenceSource" AS ENUM ('USER_PROFILE', 'RESUME', 'PROJECT', 'INTERVIEW', 'DSA', 'JOB_REQUIREMENT', 'PLACEMENT_OUTCOME');
CREATE TYPE "CareerDataOrigin" AS ENUM ('USER_PROVIDED', 'DETERMINISTIC', 'AI_DERIVED', 'HYBRID');
CREATE TYPE "CareerGoalType" AS ENUM ('SHORT_TERM', 'LONG_TERM', 'OTHER');
CREATE TYPE "CareerGoalStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED');

ALTER TABLE "CareerProfile"
  ADD COLUMN "degree" TEXT,
  ADD COLUMN "graduationYear" INTEGER,
  ADD COLUMN "experienceLevel" TEXT,
  ADD COLUMN "experienceOrigin" "CareerDataOrigin" NOT NULL DEFAULT 'USER_PROVIDED',
  ADD COLUMN "location" TEXT,
  ADD COLUMN "preferredLocations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "workPreference" TEXT;

ALTER TABLE "UserSkill"
  ADD COLUMN "confidenceScore" SMALLINT,
  ADD COLUMN "confidenceLevel" "CareerConfidence" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "lastValidatedAt" TIMESTAMP(3),
  ADD COLUMN "trend" "SkillTrend" NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE "CareerProfile"
  ADD CONSTRAINT "CareerProfile_graduationYear_check"
  CHECK ("graduationYear" IS NULL OR "graduationYear" BETWEEN 1950 AND 2100);
ALTER TABLE "UserSkill"
  ADD CONSTRAINT "UserSkill_confidenceScore_check"
  CHECK ("confidenceScore" IS NULL OR "confidenceScore" BETWEEN 0 AND 100);

CREATE TABLE "CareerGoal" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "goalType" "CareerGoalType" NOT NULL DEFAULT 'OTHER',
  "title" TEXT NOT NULL,
  "description" TEXT,
  "targetDate" TIMESTAMP(3),
  "status" "CareerGoalStatus" NOT NULL DEFAULT 'ACTIVE',
  "source" "CareerDataOrigin" NOT NULL DEFAULT 'USER_PROVIDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CareerGoal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CareerTargetRole" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "roleTitle" TEXT NOT NULL,
  "seniority" TEXT,
  "industry" TEXT,
  "targetCompanies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "locations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "employmentType" TEXT,
  "requiredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "preferredTechnologies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "source" "CareerDataOrigin" NOT NULL DEFAULT 'USER_PROVIDED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CareerTargetRole_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CareerSkillEvidence" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "skillId" TEXT NOT NULL,
  "sourceType" "SkillEvidenceSource" NOT NULL,
  "sourceId" TEXT,
  "origin" "CareerDataOrigin" NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "claim" TEXT NOT NULL,
  "qualityScore" SMALLINT NOT NULL,
  "strengthScore" SMALLINT,
  "sourceUpdatedAt" TIMESTAMP(3),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CareerSkillEvidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CareerSkillEvidence_qualityScore_check" CHECK ("qualityScore" BETWEEN 0 AND 100),
  CONSTRAINT "CareerSkillEvidence_strengthScore_check" CHECK ("strengthScore" IS NULL OR "strengthScore" BETWEEN 0 AND 100)
);

CREATE UNIQUE INDEX "CareerGoal_profileId_goalType_title_key" ON "CareerGoal"("profileId", "goalType", "title");
CREATE INDEX "CareerGoal_profileId_status_idx" ON "CareerGoal"("profileId", "status");
CREATE UNIQUE INDEX "CareerTargetRole_profileId_roleTitle_key" ON "CareerTargetRole"("profileId", "roleTitle");
CREATE INDEX "CareerTargetRole_profileId_isPrimary_idx" ON "CareerTargetRole"("profileId", "isPrimary");
CREATE UNIQUE INDEX "CareerTargetRole_one_primary_per_profile_idx" ON "CareerTargetRole"("profileId") WHERE "isPrimary" = true;
CREATE UNIQUE INDEX "UserSkill_id_userId_key" ON "UserSkill"("id", "userId");
CREATE UNIQUE INDEX "CareerSkillEvidence_userId_dedupeKey_key" ON "CareerSkillEvidence"("userId", "dedupeKey");
CREATE INDEX "CareerSkillEvidence_skillId_createdAt_idx" ON "CareerSkillEvidence"("skillId", "createdAt");
CREATE INDEX "CareerSkillEvidence_userId_sourceType_sourceId_idx" ON "CareerSkillEvidence"("userId", "sourceType", "sourceId");

ALTER TABLE "CareerGoal" ADD CONSTRAINT "CareerGoal_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "CareerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerTargetRole" ADD CONSTRAINT "CareerTargetRole_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "CareerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerSkillEvidence" ADD CONSTRAINT "CareerSkillEvidence_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerSkillEvidence" ADD CONSTRAINT "CareerSkillEvidence_skillId_userId_fkey"
  FOREIGN KEY ("skillId", "userId") REFERENCES "UserSkill"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve existing profile skill and target-role data while moving it into the structured domain.
INSERT INTO "UserSkill" ("id", "userId", "name", "source", "createdAt", "updatedAt")
SELECT 'legacy_profile_skill_' || md5(cp."userId" || ':' || lower(trim(skill))), cp."userId", trim(skill), 'career_profile', cp."createdAt", cp."updatedAt"
FROM "CareerProfile" cp CROSS JOIN LATERAL unnest(cp."techStack") AS skill
WHERE trim(skill) <> ''
ON CONFLICT ("userId", "name") DO NOTHING;

INSERT INTO "CareerSkillEvidence" ("id", "userId", "skillId", "sourceType", "sourceId", "origin", "dedupeKey", "claim", "qualityScore", "createdAt", "updatedAt")
SELECT 'legacy_skill_evidence_' || md5(us."id"), us."userId", us."id",
  CASE WHEN lower(coalesce(us."source", '')) LIKE '%resume%' THEN 'RESUME'::"SkillEvidenceSource" ELSE 'USER_PROFILE'::"SkillEvidenceSource" END,
  NULL,
  CASE WHEN lower(coalesce(us."source", '')) LIKE '%resume%' THEN 'AI_DERIVED'::"CareerDataOrigin" ELSE 'USER_PROVIDED'::"CareerDataOrigin" END,
  'legacy:' || us."id",
  'Previously saved skill: ' || us."name",
  CASE WHEN lower(coalesce(us."source", '')) LIKE '%resume%' THEN 35 ELSE 45 END,
  us."createdAt", us."updatedAt"
FROM "UserSkill" us
ON CONFLICT ("userId", "dedupeKey") DO NOTHING;

UPDATE "UserSkill" us SET
  "confidenceScore" = evidence."score",
  "confidenceLevel" = 'LOW',
  "lastValidatedAt" = evidence."validatedAt"
FROM (
  SELECT "skillId", round(avg("qualityScore"))::SMALLINT AS "score", max(coalesce("sourceUpdatedAt", "createdAt")) AS "validatedAt"
  FROM "CareerSkillEvidence"
  GROUP BY "skillId"
) evidence
WHERE us."id" = evidence."skillId";

INSERT INTO "CareerTargetRole" ("id", "profileId", "roleTitle", "isPrimary", "createdAt", "updatedAt")
SELECT 'legacy_target_role_' || md5(cp."id" || ':' || lower(trim(roleTitle))), cp."id", trim(roleTitle),
  row_number() OVER (PARTITION BY cp."id" ORDER BY role_ordinality) = 1,
  cp."createdAt", cp."updatedAt"
FROM "CareerProfile" cp
CROSS JOIN LATERAL unnest(cp."interests") WITH ORDINALITY AS roles(roleTitle, role_ordinality)
WHERE trim(roleTitle) <> ''
ON CONFLICT ("profileId", "roleTitle") DO NOTHING;
