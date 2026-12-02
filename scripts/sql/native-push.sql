BEGIN;
ALTER TABLE "PatientNotification" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "PatientNotification_dedupeKey_key" ON "PatientNotification"("dedupeKey");
CREATE TABLE IF NOT EXISTS "PushDevice" (
  "id" TEXT PRIMARY KEY,
  "token" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastScannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
ALTER TABLE "PushDevice" ADD COLUMN IF NOT EXISTS "platform" TEXT NOT NULL DEFAULT 'ios';
CREATE UNIQUE INDEX IF NOT EXISTS "PushDevice_token_key" ON "PushDevice"("token");
CREATE INDEX IF NOT EXISTS "PushDevice_sessionId_idx" ON "PushDevice"("sessionId");
CREATE INDEX IF NOT EXISTS "PushDevice_enabled_lastScannedAt_idx" ON "PushDevice"("enabled", "lastScannedAt");
CREATE TABLE IF NOT EXISTS "PushReceipt" (
  "id" TEXT PRIMARY KEY,
  "deviceId" TEXT NOT NULL REFERENCES "PushDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "notificationId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lease" TEXT,
  "leaseUntil" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "PushReceipt_deviceId_source_notificationId_key" ON "PushReceipt"("deviceId", "source", "notificationId");
CREATE INDEX IF NOT EXISTS "PushReceipt_deviceId_status_idx" ON "PushReceipt"("deviceId", "status");
CREATE INDEX IF NOT EXISTS "PushReceipt_createdAt_idx" ON "PushReceipt"("createdAt");
COMMIT;
