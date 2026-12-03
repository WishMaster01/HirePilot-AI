ALTER TABLE "CodingSubmission" ADD COLUMN "topic" TEXT;
ALTER TABLE "CodingSubmission" ADD COLUMN "timeSpentSeconds" INTEGER;
ALTER TABLE "CodingSubmission" ADD COLUMN "mistakes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
