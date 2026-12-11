import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { COOKIE, PublicWodError, clearCookie, failure, hashToken, json, profileDTO, rateLimit, readJson, requireOrigin, requireProfile, setCookie, touchProfile } from "@/lib/public-wod/server";
import { hasPermanentAccess } from "@/lib/public-wod/access";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); await rateLimit(req, "session", 15, 3600);
    const data = z.discriminatedUnion("action", [z.object({ action: z.literal("restore"), key: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict(), z.object({ action: z.literal("recovery") }).strict(), z.object({ action: z.literal("logout") }).strict()]).parse(await readJson(req));
    if (data.action === "logout") { const token = cookies().get(COOKIE)?.value; if (token) await prisma.publicWodSession.deleteMany({ where: { tokenHash: hashToken(token) } }); clearCookie(); return json({ ok: true }); }
    if (data.action === "recovery") { const row = await requireProfile(); if (row.passwordHash) throw new PublicWodError(400, "Tu acceso ya es con email y contraseña."); return json({ recoveryKey: cookies().get(COOKIE)!.value }); }
    const row = await prisma.publicWodProfile.findUnique({ where: { tokenHash: hashToken(data.key) } });
    if (!row || row.passwordHash || (!hasPermanentAccess(row) && row.expiresAt <= new Date())) throw new PublicWodError(401, "Este enlace ya no está disponible. Si creaste tu contraseña, inicia sesión con tu email.");
    setCookie(data.key); await touchProfile(row.id);
    return json(await profileDTO(row));
  } catch (e) { return failure(e); }
}
