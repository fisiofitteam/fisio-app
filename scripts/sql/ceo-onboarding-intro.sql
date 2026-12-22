BEGIN;
ALTER TABLE "CeoPreferences" ADD COLUMN IF NOT EXISTS "founderGroupIntroTemplate" TEXT;
COMMIT;
