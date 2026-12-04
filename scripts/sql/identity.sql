CREATE TABLE IF NOT EXISTS "IdentityAccount" (
  "id" TEXT PRIMARY KEY, "email" TEXT NOT NULL, "name" TEXT NOT NULL DEFAULT '', "phone" TEXT NOT NULL DEFAULT '',
  "marketingConsentAt" TIMESTAMP(3), "marketingConsentVersion" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  "wodProfileId" TEXT REFERENCES "PublicWodProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityAccount_email_key" ON "IdentityAccount"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityAccount_wodProfileId_key" ON "IdentityAccount"("wodProfileId");
CREATE TABLE IF NOT EXISTS "IdentityProvider" (
  "id" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL REFERENCES "IdentityAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider" TEXT NOT NULL, "subject" TEXT NOT NULL, "tokenCipher" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityProvider_provider_subject_key" ON "IdentityProvider"("provider", "subject");
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityProvider_accountId_provider_key" ON "IdentityProvider"("accountId", "provider");
CREATE TABLE IF NOT EXISTS "IdentitySession" (
  "tokenHash" TEXT PRIMARY KEY, "accountId" TEXT NOT NULL REFERENCES "IdentityAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IdentitySession_expiresAt_idx" ON "IdentitySession"("expiresAt");
CREATE TABLE IF NOT EXISTS "IdentityAttempt" (
  "stateHash" TEXT PRIMARY KEY, "provider" TEXT NOT NULL, "nonce" TEXT NOT NULL, "verifier" TEXT NOT NULL,
  "cookieHash" TEXT NOT NULL, "returnTo" TEXT NOT NULL, "boundAccountId" TEXT, "boundWodProfileId" TEXT,
  "nativeChallenge" TEXT, "finishCodeHash" TEXT, "accountId" TEXT, "payloadCipher" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL, "consumedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "IdentityAttempt_finishCodeHash_key" ON "IdentityAttempt"("finishCodeHash");
CREATE INDEX IF NOT EXISTS "IdentityAttempt_expiresAt_idx" ON "IdentityAttempt"("expiresAt");
CREATE TABLE IF NOT EXISTS "IdentityEmailChallenge" (
  "id" TEXT PRIMARY KEY, "email" TEXT NOT NULL, "codeHash" TEXT NOT NULL, "cookieHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0, "boundWodProfileId" TEXT, "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IdentityEmailChallenge_expiresAt_idx" ON "IdentityEmailChallenge"("expiresAt");
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "identityAccountId" TEXT;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Lead_identityAccountId_fkey') THEN
  ALTER TABLE "Lead" ADD CONSTRAINT "Lead_identityAccountId_fkey" FOREIGN KEY ("identityAccountId") REFERENCES "IdentityAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
 END IF;
END $$;
