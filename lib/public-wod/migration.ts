// Additive, idempotent migration. No patient tables are modified.
export const PUBLIC_WOD_MIGRATION: string[] = [
  "CREATE TABLE IF NOT EXISTS \"PublicWodProfile\" (\n  \"id\" TEXT PRIMARY KEY, \"createdAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"updatedAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"lastUsedAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"tokenHash\" TEXT NOT NULL, \"expiresAt\" TIMESTAMP(3) NOT NULL,\n  \"name\" TEXT NOT NULL, \"phone\" TEXT NOT NULL, \"profileJson\" TEXT NOT NULL,\n  \"selfTestJson\" TEXT, \"healthConsentAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"consentVersion\" TEXT NOT NULL, \"marketingConsentAt\" TIMESTAMP(3),\n  \"sourceJson\" TEXT NOT NULL DEFAULT '{}', \"helpRequestedAt\" TIMESTAMP(3),\n  \"adaptationQuestionAt\" TIMESTAMP(3), \"whatsappClickedAt\" TIMESTAMP(3),\n  \"followUpStatus\" TEXT NOT NULL DEFAULT 'NEW', \"managedById\" TEXT\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_tokenHash_key\" ON \"PublicWodProfile\"(\"tokenHash\")",
  "CREATE INDEX IF NOT EXISTS \"PublicWodProfile_createdAt_idx\" ON \"PublicWodProfile\"(\"createdAt\")",
  "CREATE INDEX IF NOT EXISTS \"PublicWodProfile_lastUsedAt_idx\" ON \"PublicWodProfile\"(\"lastUsedAt\")",
  "CREATE INDEX IF NOT EXISTS \"PublicWodProfile_followUpStatus_idx\" ON \"PublicWodProfile\"(\"followUpStatus\")",
  "CREATE TABLE IF NOT EXISTS \"PublicWodEntry\" (\n  \"id\" TEXT PRIMARY KEY, \"profileId\" TEXT NOT NULL REFERENCES \"PublicWodProfile\"(\"id\") ON DELETE CASCADE,\n  \"requestId\" TEXT NOT NULL, \"createdAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  \"updatedAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, \"rawText\" TEXT NOT NULL,\n  \"readiness\" TEXT NOT NULL, \"inputJson\" TEXT NOT NULL, \"profileSnapshot\" TEXT NOT NULL,\n  \"resultJson\" TEXT NOT NULL, \"feedbackJson\" TEXT, \"completedAt\" TIMESTAMP(3), \"engineVersion\" TEXT NOT NULL\n)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodEntry_profileId_requestId_key\" ON \"PublicWodEntry\"(\"profileId\",\"requestId\")",
  "CREATE INDEX IF NOT EXISTS \"PublicWodEntry_profileId_createdAt_idx\" ON \"PublicWodEntry\"(\"profileId\",\"createdAt\")",
  "CREATE TABLE IF NOT EXISTS \"PublicWodRateLimit\" (\n  \"key\" TEXT PRIMARY KEY, \"count\" INTEGER NOT NULL DEFAULT 1, \"expiresAt\" TIMESTAMP(3) NOT NULL\n)",
  "CREATE INDEX IF NOT EXISTS \"PublicWodRateLimit_expiresAt_idx\" ON \"PublicWodRateLimit\"(\"expiresAt\")",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"trialStartedAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"communityAccessAt\" TIMESTAMP(3)",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"paidAccessAt\" TIMESTAMP(3)",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"checkoutSessionId\" TEXT",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"paidSessionId\" TEXT",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"paymentIntentId\" TEXT",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"paymentRevokedAt\" TIMESTAMP(3)",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"accessEmail\" TEXT",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"recoveryTokenHash\" TEXT",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"recoveryExpiresAt\" TIMESTAMP(3)",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_checkoutSessionId_key\" ON \"PublicWodProfile\"(\"checkoutSessionId\")",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_paidSessionId_key\" ON \"PublicWodProfile\"(\"paidSessionId\")",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_paymentIntentId_key\" ON \"PublicWodProfile\"(\"paymentIntentId\")",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_recoveryTokenHash_key\" ON \"PublicWodProfile\"(\"recoveryTokenHash\")"
];

// Additive account migration; existing profiles remain accessible until upgraded.
PUBLIC_WOD_MIGRATION.push(
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"loginEmail\" TEXT;",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"passwordHash\" TEXT;",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"passwordResetHash\" TEXT;",
  "ALTER TABLE \"PublicWodProfile\" ADD COLUMN IF NOT EXISTS \"passwordResetExpiresAt\" TIMESTAMP(3);",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_loginEmail_key\" ON \"PublicWodProfile\"(\"loginEmail\");",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodProfile_passwordResetHash_key\" ON \"PublicWodProfile\"(\"passwordResetHash\");",
  "CREATE TABLE IF NOT EXISTS \"PublicWodSession\" (\n  \"id\" TEXT PRIMARY KEY,\n  \"tokenHash\" TEXT NOT NULL,\n  \"profileId\" TEXT NOT NULL REFERENCES \"PublicWodProfile\"(\"id\") ON DELETE CASCADE,\n  \"expiresAt\" TIMESTAMP(3) NOT NULL,\n  \"createdAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP\n);",
  "CREATE UNIQUE INDEX IF NOT EXISTS \"PublicWodSession_tokenHash_key\" ON \"PublicWodSession\"(\"tokenHash\");",
  "CREATE INDEX IF NOT EXISTS \"PublicWodSession_profileId_idx\" ON \"PublicWodSession\"(\"profileId\");",
  "CREATE INDEX IF NOT EXISTS \"PublicWodSession_expiresAt_idx\" ON \"PublicWodSession\"(\"expiresAt\");"
);

PUBLIC_WOD_MIGRATION.push('ALTER TABLE "PublicWodProfile" ADD COLUMN IF NOT EXISTS "guidanceJson" TEXT NOT NULL DEFAULT \'{}\';');
