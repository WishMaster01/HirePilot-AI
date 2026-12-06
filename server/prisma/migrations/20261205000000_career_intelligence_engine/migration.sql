CREATE TYPE "CareerActionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'DISMISSED');

CREATE TABLE "CareerScoreSnapshot" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readinessScore" SMALLINT,
  "confidence" "CareerConfidence" NOT NULL DEFAULT 'UNKNOWN',
  "dimensions" JSONB NOT NULL,
  "strengths" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "weaknesses" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "sourceFingerprint" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CareerScoreSnapshot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CareerScoreSnapshot_readinessScore_check" CHECK ("readinessScore" IS NULL OR "readinessScore" BETWEEN 0 AND 100)
);

CREATE TABLE "CareerAction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actionKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "impact" TEXT NOT NULL,
  "effort" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "targetModule" TEXT NOT NULL,
  "priority" SMALLINT NOT NULL,
  "status" "CareerActionStatus" NOT NULL DEFAULT 'ACTIVE',
  "sourceFingerprint" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "CareerAction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CareerAction_priority_check" CHECK ("priority" BETWEEN 0 AND 100)
);

CREATE TABLE "CareerActionOutcome" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actionId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sourceFingerprintBefore" TEXT NOT NULL,
  "sourceFingerprintAfter" TEXT NOT NULL,
  "newEvidenceAvailable" BOOLEAN NOT NULL DEFAULT false,
  "details" JSONB,
  CONSTRAINT "CareerActionOutcome_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CareerEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "sourceType" TEXT,
  "sourceId" TEXT,
  "dedupeKey" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CareerEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CareerMilestone" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "source" "CareerDataOrigin" NOT NULL,
  "achievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" JSONB,
  CONSTRAINT "CareerMilestone_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CareerScoreSnapshot_userId_sourceFingerprint_key" ON "CareerScoreSnapshot"("userId", "sourceFingerprint");
CREATE INDEX "CareerScoreSnapshot_userId_createdAt_idx" ON "CareerScoreSnapshot"("userId", "createdAt");
CREATE UNIQUE INDEX "CareerAction_userId_actionKey_key" ON "CareerAction"("userId", "actionKey");
CREATE UNIQUE INDEX "CareerAction_id_userId_key" ON "CareerAction"("id", "userId");
CREATE INDEX "CareerAction_userId_status_priority_idx" ON "CareerAction"("userId", "status", "priority");
CREATE UNIQUE INDEX "CareerActionOutcome_actionId_key" ON "CareerActionOutcome"("actionId");
CREATE UNIQUE INDEX "CareerActionOutcome_actionId_userId_key" ON "CareerActionOutcome"("actionId", "userId");
CREATE INDEX "CareerActionOutcome_userId_completedAt_idx" ON "CareerActionOutcome"("userId", "completedAt");
CREATE UNIQUE INDEX "CareerEvent_userId_dedupeKey_key" ON "CareerEvent"("userId", "dedupeKey");
CREATE INDEX "CareerEvent_userId_createdAt_idx" ON "CareerEvent"("userId", "createdAt");
CREATE INDEX "CareerEvent_userId_eventType_createdAt_idx" ON "CareerEvent"("userId", "eventType", "createdAt");
CREATE UNIQUE INDEX "CareerMilestone_userId_code_key" ON "CareerMilestone"("userId", "code");
CREATE INDEX "CareerMilestone_userId_achievedAt_idx" ON "CareerMilestone"("userId", "achievedAt");

ALTER TABLE "CareerScoreSnapshot" ADD CONSTRAINT "CareerScoreSnapshot_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerAction" ADD CONSTRAINT "CareerAction_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerActionOutcome" ADD CONSTRAINT "CareerActionOutcome_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerActionOutcome" ADD CONSTRAINT "CareerActionOutcome_actionId_userId_fkey"
  FOREIGN KEY ("actionId", "userId") REFERENCES "CareerAction"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerEvent" ADD CONSTRAINT "CareerEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CareerMilestone" ADD CONSTRAINT "CareerMilestone_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
