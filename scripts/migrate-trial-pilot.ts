import { PrismaClient } from "@prisma/client";
async function migrate() {
  if (process.env.VERCEL_ENV !== "production") return;
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "TrialPilot"(
    id TEXT PRIMARY KEY, "avatarKey" TEXT, "avatarTrialId" TEXT, settings TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 1,
    heartbeat TIMESTAMP(3), "lastProblem" TEXT NOT NULL DEFAULT '', "updatedAt" TIMESTAMP(3) NOT NULL)`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "TrialWeek"(
    monday TEXT PRIMARY KEY, state TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', candidates INTEGER NOT NULL DEFAULT 0,
    "usedAI" BOOLEAN NOT NULL DEFAULT false, reserved INTEGER NOT NULL DEFAULT 0, "chargeMonth" TEXT NOT NULL, lease TEXT NOT NULL,
    notified BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "TrialJob"(
    "trialId" TEXT PRIMARY KEY, monday TEXT NOT NULL, position INTEGER NOT NULL, due TIMESTAMP(3) NOT NULL,
    source TEXT NOT NULL, produced TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL, reason TEXT NOT NULL, score DOUBLE PRECISION NOT NULL,
    phase TEXT NOT NULL DEFAULT 'queued', revision INTEGER NOT NULL DEFAULT 1, "trialVersion" INTEGER NOT NULL DEFAULT 1, lease TEXT,
    retries INTEGER NOT NULL DEFAULT 0, video TEXT, cover TEXT, seconds DOUBLE PRECISION, error TEXT NOT NULL DEFAULT '',
    "approvedAt" TIMESTAMP(3), "approvedBy" TEXT, container TEXT UNIQUE, media TEXT UNIQUE,
    "updatedAt" TIMESTAMP(3) NOT NULL, UNIQUE(monday,position))`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "TrialJob_phase_due_idx" ON "TrialJob"(phase,due)`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "OrganicTrial"(
          id TEXT PRIMARY KEY, "pieceId" TEXT NOT NULL UNIQUE, title TEXT NOT NULL, "shareAt" TIMESTAMP(3) NOT NULL,
          "nextAt" TIMESTAMP(3), status TEXT NOT NULL DEFAULT 'draft', payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
          "approvedAt" TIMESTAMP(3), "approvedBy" TEXT, "notifiedAt" TIMESTAMP(3),
          "updatedAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "OrganicTrial_status_nextAt_idx" ON "OrganicTrial"(status,"nextAt")`;
        await tx.trialPilot.upsert({ where: { id: "main" }, create: { id: "main" }, update: {} });
      },
      { timeout: 30000 },
    );
  } finally {
    await db.$disconnect();
  }
}
migrate().catch(() => {
  console.error("Falló la instalación del piloto de Trial Reels");
  process.exitCode = 1;
});
