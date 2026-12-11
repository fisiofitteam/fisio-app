import { sendPasswordResetEmail } from "@/lib/public-wod/account-email";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { accountEmail, accountPassword } from "@/lib/public-wod/account-contracts";
import { hashPassword, verifyPassword } from "@/lib/public-wod/passwords";
import { createAccountSession, expiresAt, failure, hashToken, json, newToken, profileDTO, PublicWodError, rateLimit, readJson, requireOrigin, requireProfile, setCookie } from "@/lib/public-wod/server";
import { WOD_ORIGIN } from "@/lib/public-wod/payments";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), email: accountEmail, password: z.string().min(1).max(128) }).strict(),
  z.object({ action: z.literal("setup"), email: accountEmail, password: accountPassword }).strict(),
  z.object({ action: z.literal("request-reset"), email: accountEmail }).strict(),
  z.object({ action: z.literal("reset"), key: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: accountPassword }).strict(),
]);
const invalidReset = () => new PublicWodError(400, "Este enlace ha caducado o ya se ha usado. Solicita otro desde «He olvidado mi contraseña».");
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req);
    await rateLimit(req, "account-ip", 30, 900);
    const input = schema.parse(await readJson(req, 5000));
    if (input.action === "request-reset") {
      await rateLimit(req, "password-reset-email", 3, 3600, hashToken(input.email));
      if (!process.env.RESEND_API_KEY) throw new PublicWodError(503, "No podemos enviar el correo en este momento. Inténtalo más tarde.");
      const row = await prisma.publicWodProfile.findUnique({ where: { loginEmail: input.email } });
      if (row?.passwordHash) {
        const key = newToken();
        await prisma.publicWodProfile.update({ where: { id: row.id }, data: { passwordResetHash: hashToken(key), passwordResetExpiresAt: new Date(Date.now() + 30 * 60000) } });
        const link = `${WOD_ORIGIN}/adaptador-wod/entrar#clave=${key}`;
        if (!await sendPasswordResetEmail(input.email, link)) throw new PublicWodError(503, "No se ha podido enviar el correo. Inténtalo más tarde.");
      }
      return json({ message: "Si hay una cuenta con ese email, recibirás un enlace para cambiar la contraseña. Revisa también spam." });
    }
    if (input.action === "login") {
      await rateLimit(req, "password-login-email", 10, 900, hashToken(input.email));
      const row = await prisma.publicWodProfile.findUnique({ where: { loginEmail: input.email } });
      const matches = await verifyPassword(input.password, row?.passwordHash || null);
      if (!row || !matches) throw new PublicWodError(401, "El email o la contraseña no son correctos.");
      const token = await prisma.$transaction(async tx => {
        // Lock/check the credential used so a concurrent reset cannot mint a stale session.
        const valid = await tx.publicWodProfile.updateMany({ where: { id: row.id, passwordHash: row.passwordHash }, data: { lastUsedAt: new Date(), expiresAt: expiresAt() } });
        if (!valid.count) throw new PublicWodError(401, "La contraseña ha cambiado. Vuelve a iniciar sesión.");
        return createAccountSession(tx, row.id);
      });
      setCookie(token);
      return json({ profile: await profileDTO(row) });
    }
    if (input.action === "setup") {
      const row = await requireProfile();
      if (row.passwordHash) throw new PublicWodError(409, "Tu cuenta ya tiene contraseña. Puedes cambiarla con «He olvidado mi contraseña».");
      await rateLimit(req, "password-setup-profile", 5, 3600, row.id);
      const passwordHash = await hashPassword(input.password);
      const token = await prisma.$transaction(async tx => {
        const changed = await tx.publicWodProfile.updateMany({ where: { id: row.id, passwordHash: null }, data: { loginEmail: input.email, passwordHash, tokenHash: hashToken(newToken()), recoveryTokenHash: null, recoveryExpiresAt: null, lastUsedAt: new Date(), expiresAt: expiresAt() } });
        if (!changed.count) throw new PublicWodError(409, "Ya se ha configurado la contraseña. Inicia sesión.");
        return createAccountSession(tx, row.id);
      });
      setCookie(token);
      return json({ profile: await profileDTO((await prisma.publicWodProfile.findUnique({ where: { id: row.id } }))!) });
    }
    const row = await prisma.publicWodProfile.findUnique({ where: { passwordResetHash: hashToken(input.key) } });
    if (!row?.passwordHash || !row.passwordResetExpiresAt || row.passwordResetExpiresAt <= new Date()) throw invalidReset();
    const passwordHash = await hashPassword(input.password);
    await prisma.$transaction(async tx => {
      const changed = await tx.publicWodProfile.updateMany({ where: { id: row.id, passwordResetHash: hashToken(input.key), passwordResetExpiresAt: { gt: new Date() } }, data: { passwordHash, passwordResetHash: null, passwordResetExpiresAt: null, recoveryTokenHash: null, recoveryExpiresAt: null, tokenHash: hashToken(newToken()) } });
      if (!changed.count) throw invalidReset();
      await tx.publicWodSession.deleteMany({ where: { profileId: row.id } });
    });
    return json({ message: "Contraseña guardada. Ya puedes iniciar sesión con tu email y tu nueva contraseña." });
  } catch (e: any) {
    if (e?.code === "P2002") return failure(new PublicWodError(409, "Ese email ya tiene una cuenta. Usa otro email para este perfil o inicia sesión en la cuenta existente."));
    return failure(e);
  }
}
