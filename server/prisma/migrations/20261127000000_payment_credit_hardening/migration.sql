ALTER TABLE "Payment" ADD COLUMN "providerPaymentId" TEXT;
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");
CREATE UNIQUE INDEX "Payment_providerId_key" ON "Payment"("providerId");
ALTER TABLE "AICreditUsage" ADD COLUMN "provider" TEXT;
ALTER TABLE "AICreditUsage" ADD COLUMN "model" TEXT;
ALTER TABLE "AICreditUsage" ADD COLUMN "requestId" TEXT;
ALTER TABLE "AICreditUsage" ADD COLUMN "latencyMs" INTEGER;
CREATE INDEX "AICreditUsage_status_createdAt_idx" ON "AICreditUsage"("status", "createdAt");
CREATE INDEX "AICreditUsage_requestId_idx" ON "AICreditUsage"("requestId");
