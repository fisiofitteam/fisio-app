import { PrismaClient } from "@prisma/client";

async function install() {
  if (process.env.VERCEL_ENV !== "production") return;
  const db = new PrismaClient();
  try {
    await db.$transaction([
      db.$executeRaw`CREATE TABLE IF NOT EXISTS "InstagramPost"(
      "id" TEXT PRIMARY KEY, "pieceId" TEXT NOT NULL UNIQUE, "owner" TEXT NOT NULL,
      "kind" TEXT NOT NULL, "due" TIMESTAMP(3) NOT NULL, "phase" TEXT NOT NULL DEFAULT 'draft',
      "payload" TEXT NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1, "approvedAt" TIMESTAMP(3),
      "nextAt" TIMESTAMP(3), "gate" TEXT, "container" TEXT, "mediaId" TEXT UNIQUE, "link" TEXT,
      "issue" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      db.$executeRaw`CREATE INDEX IF NOT EXISTS "InstagramPost_phase_nextAt_idx" ON "InstagramPost"("phase","nextAt")`,
    ]);
  } finally {
    await db.$disconnect();
  }
}
install().catch(() => {
  console.error("Error al preparar la programación en Instagram");
  process.exitCode = 1;
});
