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
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "SocialSetter"(
"owner" TEXT NOT NULL, "network" TEXT NOT NULL,"channel" TEXT NOT NULL, "enabled" BOOLEAN NOT NULL DEFAULT false,
"since" TIMESTAMP(3) NOT NULL, "youtubeId" TEXT, "refreshSecret" TEXT, "lastCheck" TIMESTAMP(3),
"nextCheck" TIMESTAMP(3), "issue" TEXT, "revision" INTEGER NOT NULL DEFAULT 1, PRIMARY KEY ("owner","network"))`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "SocialSetter_enabled_nextCheck_idx" ON "SocialSetter"("enabled","nextCheck")`;
        await tx.$executeRaw`ALTER TABLE "SocialSetter" ADD COLUMN IF NOT EXISTS "clientSecret" TEXT`;
        await tx.$executeRaw`CREATE TABLE IF NOT EXISTS "SocialReply"(
"id" TEXT PRIMARY KEY, "owner" TEXT NOT NULL,"network" TEXT NOT NULL,"channel" TEXT NOT NULL,
"kind" TEXT NOT NULL,"phase" TEXT NOT NULL,"source" TEXT,"answer" TEXT,"link" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`;
        await tx.$executeRaw`CREATE INDEX IF NOT EXISTS "SocialReply_owner_createdAt_idx" ON "SocialReply"("owner","createdAt")`;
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
