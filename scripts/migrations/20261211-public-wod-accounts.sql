ALTER TABLE "PublicWodProfile" ADD COLUMN IF NOT EXISTS "loginEmail" TEXT;
ALTER TABLE "PublicWodProfile" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
ALTER TABLE "PublicWodProfile" ADD COLUMN IF NOT EXISTS "passwordResetHash" TEXT;
ALTER TABLE "PublicWodProfile" ADD COLUMN IF NOT EXISTS "passwordResetExpiresAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "PublicWodProfile_loginEmail_key" ON "PublicWodProfile"("loginEmail");
CREATE UNIQUE INDEX IF NOT EXISTS "PublicWodProfile_passwordResetHash_key" ON "PublicWodProfile"("passwordResetHash");
CREATE TABLE IF NOT EXISTS "PublicWodSession" (
  "id" TEXT PRIMARY KEY,
  "tokenHash" TEXT NOT NULL,
  "profileId" TEXT NOT NULL REFERENCES "PublicWodProfile"("id") ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "PublicWodSession_tokenHash_key" ON "PublicWodSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "PublicWodSession_profileId_idx" ON "PublicWodSession"("profileId");
CREATE INDEX IF NOT EXISTS "PublicWodSession_expiresAt_idx" ON "PublicWodSession"("expiresAt");
