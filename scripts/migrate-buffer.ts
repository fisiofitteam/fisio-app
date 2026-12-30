import { PrismaClient } from "@prisma/client";
async function install() {
  if (process.env.VERCEL_ENV !== "production") return;
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "BufferConnection"(
"owner" TEXT PRIMARY KEY, "secret" TEXT NOT NULL,"channels" TEXT NOT NULL DEFAULT '[]',"youtubeMode" TEXT NOT NULL DEFAULT 'notification',"revision" INTEGER NOT NULL DEFAULT 1,"updatedAt" TIMESTAMP(3) NOT NULL)`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "BufferPublication"(
"id" TEXT PRIMARY KEY, "owner" TEXT NOT NULL,"pieceId" TEXT NOT NULL,"network" TEXT NOT NULL,
"scheduled" TIMESTAMP(3) NOT NULL,"data" TEXT NOT NULL,"revision" INTEGER NOT NULL DEFAULT 1,"phase" TEXT NOT NULL DEFAULT 'draft',
"channelId" TEXT,"remoteId" TEXT UNIQUE,"link" TEXT,"detail" TEXT,"approvedAt" TIMESTAMP(3),"nextCheck" TIMESTAMP(3),"updatedAt" TIMESTAMP(3) NOT NULL, UNIQUE("pieceId","network"))`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "BufferPublication_phase_nextCheck_idx" ON "BufferPublication"("phase","nextCheck")`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "BufferReplyLock"("id" TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`;
      },
      { timeout: 20000 },
    );
  } finally {
    await db.$disconnect();
  }
}
install().catch(() => {
  console.error("No se pudo preparar Buffer");
  process.exitCode = 1;
});
