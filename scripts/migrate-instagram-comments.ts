import { PrismaClient } from "@prisma/client";
async function install() {
  if (process.env.VERCEL_ENV !== "production") return;
  const db = new PrismaClient();
  try {
    await db.$executeRaw`CREATE TABLE IF NOT EXISTS "InstagramCommentCheck"(
  "owner" TEXT NOT NULL, "item" TEXT NOT NULL, "signature" TEXT NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1,
  "state" TEXT NOT NULL, "ruleUrl" TEXT NOT NULL DEFAULT '', "ruleName" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '', "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("owner","item"))`;
  } finally {
    await db.$disconnect();
  }
}
install().catch(() => {
  console.error("No se pudo preparar el registro de comentarios de Instagram.");
  process.exitCode = 1;
});
