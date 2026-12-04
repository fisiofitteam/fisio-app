import { cookies } from "next/headers";
import { randomInt } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireEnabled } from "@/lib/identity/config";
import { attachWod, currentWodCapability } from "@/lib/identity/accounts";
import { digest, equal, token, IdentityError } from "@/lib/identity/security";
import { createIdentitySession, EMAIL_COOKIE, identityBody, identityFailure, identityJson, identityLimit, identityOriginCheck, setIdentityCookie } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), email: z.email().max(254), linkWod: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("verify"), id: z.string().regex(/^[A-Za-z0-9_-]{43}$/), code: z.string().regex(/^\d{6}$/) }).strict(),
]);
export async function POST(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req); await identityLimit(req, "email", 20);
    const data = schema.parse(await identityBody(req));
    if (data.action === "request") {
      if (!process.env.RESEND_API_KEY) throw new IdentityError(503, "El acceso por correo no está disponible en este momento.");
      const email = data.email.trim().toLowerCase(); await identityLimit(req, "email-address", 3, digest(email));
      const id = token(), binding = token(), code = randomInt(0, 1000000).toString().padStart(6, "0");
      const wod = data.linkWod ? await currentWodCapability() : null;
      await prisma.identityEmailChallenge.create({ data: { id, email, codeHash: digest(`${id}:${code}`), cookieHash: digest(binding), boundWodProfileId: wod?.id, expiresAt: new Date(Date.now() + 10 * 60000) } });
      const { Resend } = await import("resend");
      const result = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM || "FisioFit App <noreply@fisiofitteam.com>", to: email, subject: "Tu código de acceso a FisioFit", text: `Tu código es ${code}. Caduca en 10 minutos. No lo compartas. Si no has solicitado entrar en FisioFit, ignora este correo.` });
      if (result.error) { await prisma.identityEmailChallenge.delete({ where: { id } }); throw new IdentityError(503, "No se ha podido enviar el código. Inténtalo más tarde."); }
      setIdentityCookie(EMAIL_COOKIE, binding, 600);
      return identityJson({ id, message: "Te hemos enviado un código. Revisa también spam." });
    }
    const binding = cookies().get(EMAIL_COOKIE)?.value;
    const row = await prisma.identityEmailChallenge.findUnique({ where: { id: data.id } });
    const invalid = () => new IdentityError(400, "El código no es válido, ha caducado o se han agotado los intentos.");
    if (!row || !binding || row.expiresAt <= new Date() || !equal(digest(binding), row.cookieHash)) throw invalid();
    const attempt = await prisma.identityEmailChallenge.updateMany({ where: { id: row.id, attempts: { lt: 5 }, expiresAt: { gt: new Date() } }, data: { attempts: { increment: 1 } } });
    if (!attempt.count || !equal(digest(`${row.id}:${data.code}`), row.codeHash)) throw invalid();
    const accountId = await prisma.$transaction(async tx => {
      const used = await tx.identityEmailChallenge.deleteMany({ where: { id: row.id, expiresAt: { gt: new Date() } } });
      if (!used.count) throw invalid();
      const account = await tx.identityAccount.upsert({ where: { email: row.email }, create: { email: row.email }, update: {} });
      await attachWod(tx, account.id, row.boundWodProfileId);
      return account.id;
    });
    await createIdentitySession(accountId); setIdentityCookie(EMAIL_COOKIE, "", 0);
    return identityJson({ ok: true });
  } catch (e) { return identityFailure(e); }
}
