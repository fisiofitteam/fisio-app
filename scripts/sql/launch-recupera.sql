-- Additive, idempotent. Does not alter patient or WOD data.
CREATE TABLE IF NOT EXISTS "LaunchAccount" (
  "id" TEXT PRIMARY KEY, "email" TEXT NOT NULL, "name" TEXT NOT NULL,
  "passwordHash" TEXT, "resetHash" TEXT, "resetExpiresAt" TIMESTAMP(3),
  "patientId" TEXT REFERENCES "Patient"("id") ON DELETE CASCADE,
  "wodProfileId" TEXT REFERENCES "PublicWodProfile"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchAccount_email_key" ON "LaunchAccount"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchAccount_resetHash_key" ON "LaunchAccount"("resetHash");
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchAccount_patientId_key" ON "LaunchAccount"("patientId");
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchAccount_wodProfileId_key" ON "LaunchAccount"("wodProfileId");
CREATE TABLE IF NOT EXISTS "LaunchSession" (
  "id" TEXT PRIMARY KEY, "tokenHash" TEXT NOT NULL,
  "accountId" TEXT NOT NULL REFERENCES "LaunchAccount"("id") ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchSession_tokenHash_key" ON "LaunchSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "LaunchSession_accountId_idx" ON "LaunchSession"("accountId");
CREATE INDEX IF NOT EXISTS "LaunchSession_expiresAt_idx" ON "LaunchSession"("expiresAt");
CREATE TABLE IF NOT EXISTS "LaunchEnrollment" (
  "id" TEXT PRIMARY KEY, "campaignId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL REFERENCES "LaunchAccount"("id") ON DELETE CASCADE,
  "consentVersion" TEXT NOT NULL, "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "welcomeCompletedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchEnrollment_campaignId_accountId_key" ON "LaunchEnrollment"("campaignId", "accountId");
CREATE INDEX IF NOT EXISTS "LaunchEnrollment_campaignId_createdAt_idx" ON "LaunchEnrollment"("campaignId", "createdAt");
ALTER TABLE "LaunchEnrollment" ADD COLUMN IF NOT EXISTS "whatsappClicked" BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS "LaunchResponse" (
  "id" TEXT PRIMARY KEY, "enrollmentId" TEXT NOT NULL REFERENCES "LaunchEnrollment"("id") ON DELETE CASCADE,
  "activityId" TEXT NOT NULL, "answersJson" TEXT NOT NULL DEFAULT '{}', "step" INTEGER NOT NULL DEFAULT 0,
  "revision" INTEGER NOT NULL DEFAULT 0, "completedAt" TIMESTAMP(3), "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "LaunchResponse_enrollmentId_activityId_key" ON "LaunchResponse"("enrollmentId", "activityId");
ALTER TABLE "LaunchEnrollment" ADD COLUMN IF NOT EXISTS "fromLanding" BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS "LaunchVisit" (
  "id" TEXT PRIMARY KEY, "campaignId" TEXT NOT NULL, "consentVersion" TEXT NOT NULL,
  "converted" BOOLEAN NOT NULL DEFAULT FALSE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "LaunchVisit_campaignId_converted_idx" ON "LaunchVisit"("campaignId", "converted");
CREATE TABLE IF NOT EXISTS "LaunchAudience" (
  "campaignId" TEXT PRIMARY KEY, "views" INTEGER NOT NULL DEFAULT 0, "visitors" INTEGER NOT NULL DEFAULT 0
);
