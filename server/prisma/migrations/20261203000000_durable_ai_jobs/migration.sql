CREATE TYPE "AIJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'BLOCKED');

CREATE TABLE "AIJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "feature" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "status" "AIJobStatus" NOT NULL DEFAULT 'PENDING',
  "payload" JSONB NOT NULL,
  "result" JSONB,
  "errorCode" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "claimedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AIJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AIJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AIJob_status_createdAt_idx" ON "AIJob"("status", "createdAt");
CREATE INDEX "AIJob_userId_createdAt_idx" ON "AIJob"("userId", "createdAt");
CREATE INDEX "AIJob_feature_createdAt_idx" ON "AIJob"("feature", "createdAt");
CREATE UNIQUE INDEX "AIJob_userId_feature_idempotencyKey_key" ON "AIJob"("userId", "feature", "idempotencyKey");
