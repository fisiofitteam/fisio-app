import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { WOD_ORIGIN } from "@/lib/public-wod/payments";
import { hasPermanentAccess } from "@/lib/public-wod/access";
import { failure, hashToken, json, newToken, profileDTO, PublicWodError, rateLimit, readJson, requireOrigin, setCookie, expiresAt } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
const schema = z.discriminatedUnion("action", [z.object({ action: z.literal("request"), email: z.string().trim().email().max(254) }).strict(), z.object({ action: z.literal("redeem"), key: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict()]);
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); await rateLimit(req, "email-recovery-ip", 10, 3600);
    const input = schema.parse(await readJson(req));
    if (input.action === "request") {
      if (!process.env.RESEND_API_KEY) throw new PublicWodError(503, "La recuperación por email no está disponible en este momento. Usa tu enlace privado o contacta con nosotros.");
      const email = input.email.toLowerCase(); await rateLimit(req, "email-recovery-address", 3, 3600, hashToken(email));
      const rows = await prisma.publicWodProfile.findMany({ where: { passwordHash: null, accessEmail: email, OR: [{ paidAccessAt: { not: null } }, { communityAccessAt: { not: null } }] }, orderBy: { createdAt: "desc" }, take: 5 });
      if (rows.length) {
        const links: string[] = [];
        for (const row of rows) {
          const token = newToken(); await prisma.publicWodProfile.update({ where: { id: row.id }, data: { recoveryTokenHash: hashToken(token), recoveryExpiresAt: new Date(Date.now() + 30 * 60000) } });
          links.push(`${WOD_ORIGIN}/adaptador-wod#recuperar=${token}`);
        }
        const { Resend } = await import("resend");
        const result = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM || "FisioFit App <noreply@fisiofitteam.com>", to: email, subject: "Tu acceso al adaptador de WODs", text: `Has solicitado recuperar tu acceso. Abre tu enlace en los próximos 30 minutos. Cada enlace sirve una sola vez. No lo compartas.\n\n${links.join("\n\n")}\n\nSi no lo has solicitado, puedes ignorar este mensaje.`, html: `<p>Has solicitado recuperar tu acceso al adaptador de WODs.</p><p>Los enlaces sirven una sola vez y caducan en 30 minutos. No los compartas.</p>${links.map((url, i) => `<p><a href="${url}">Abrir mi perfil${links.length > 1 ? ` ${i + 1}` : ""}</a></p>`).join("")}<p>Si no lo has solicitado, ignora este mensaje.</p>` });
        if (result.error) throw new PublicWodError(503, "No se ha podido enviar el enlace. Inténtalo más tarde.");
      }
      return json({ ok: true, message: "Si hay un acceso permanente asociado a ese email, recibirás un enlace para recuperarlo. Revisa también spam." });
    }
    const row = await prisma.publicWodProfile.findUnique({ where: { recoveryTokenHash: hashToken(input.key) } });
    if (!row || row.passwordHash || !hasPermanentAccess(row) || !row.recoveryExpiresAt || row.recoveryExpiresAt <= new Date()) throw new PublicWodError(400, "Este enlace ha caducado o ya se ha utilizado. Solicita otro.");
    const token = newToken();
    const changed = await prisma.publicWodProfile.updateMany({ where: { id: row.id, passwordHash: null, recoveryTokenHash: hashToken(input.key), recoveryExpiresAt: { gt: new Date() } }, data: { tokenHash: hashToken(token), recoveryTokenHash: null, recoveryExpiresAt: null, expiresAt: expiresAt(), lastUsedAt: new Date() } });
    if (!changed.count) throw new PublicWodError(400, "El enlace ya se ha utilizado. Solicita otro.");
    setCookie(token); return json({ profile: await profileDTO((await prisma.publicWodProfile.findUnique({ where: { id: row.id } }))!), recoveryKey: token });
  } catch (e) { return failure(e); }
}
