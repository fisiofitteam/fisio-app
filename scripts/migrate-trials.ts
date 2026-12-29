import { PrismaClient } from "@prisma/client";
import { pilot } from "../lib/trial-reels";

async function install() {
  if (process.env.VERCEL_ENV !== "production") return;
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "TrialReel" (
     "id" TEXT PRIMARY KEY, "code" TEXT NOT NULL UNIQUE, "batch" TEXT NOT NULL, "payload" TEXT NOT NULL,
     "planned" TEXT, "status" TEXT NOT NULL, "published" TIMESTAMP(3), "mediaKey" TEXT UNIQUE, "mediaId" TEXT UNIQUE,
     "captures" TEXT NOT NULL DEFAULT '{}', "version" INTEGER NOT NULL DEFAULT 1,
     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
   )`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "TrialReel_planned_idx" ON "TrialReel" ("planned")`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "TrialReel_status_published_idx" ON "TrialReel" ("status","published")`;
        await tx.trialReel.createMany({
          data: pilot.map(({ code, v }) => ({
            id: "trial-2027-" + code,
            code,
            batch: "pilot-" + code,
            payload: JSON.stringify(v),
            planned: v.planned,
            status: v.status,
          })),
          skipDuplicates: true,
        });
      },
      { timeout: 30000 },
    );
  } finally {
    await db.$disconnect();
  }
}
install().catch(() => {
  console.error("Falló la instalación de Trial Reels");
  process.exitCode = 1;
});
