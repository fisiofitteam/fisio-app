import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { identityEnabled, requireEnabled } from "@/lib/identity/config";
import { revokeApple } from "@/lib/identity/oauth";
import { attachWod, currentWodCapability } from "@/lib/identity/accounts";
import { IdentityError, normalizePhone, validPhone } from "@/lib/identity/security";
import { accountDTO, identityAccount, identityBody, identityFailure, identityJson, identityLimit, identityOriginCheck, logoutIdentity } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET() {
  try {
    if (!identityEnabled()) return identityJson({ enabled: false, account: null });
    const account = await identityAccount();
    const providers = account ? await prisma.identityProvider.findMany({ where: { accountId: account.id }, select: { provider: true } }) : [];
    return identityJson({ enabled: true, account: account ? { ...accountDTO(account), providers: providers.map(p => p.provider) } : null });
  } catch (e) { return identityFailure(e); }
}
const schema = z.object({ name: z.string().trim().min(2).max(100), phone: z.string().transform(normalizePhone).refine(validPhone), marketingConsent: z.boolean().optional() }).strict();
export async function PATCH(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req); await identityLimit(req, "contact", 30);
    const account = await identityAccount(); if (!account) throw new IdentityError(401, "Entra en tu cuenta para guardar los datos.");
    const data = schema.parse(await identityBody(req));
    const updated = await prisma.$transaction(async tx => {
      const result = await tx.identityAccount.update({ where: { id: account.id }, data: { name: data.name, phone: data.phone, ...(data.marketingConsent !== undefined ? { marketingConsentAt: data.marketingConsent ? account.marketingConsentAt || new Date() : null, marketingConsentVersion: "whatsapp-2026-12-04" } : {}) } });
      if (account.wodProfileId) await tx.publicWodProfile.update({ where: { id: account.wodProfileId }, data: { name: data.name, phone: data.phone, ...(data.marketingConsent !== undefined ? { marketingConsentAt: result.marketingConsentAt } : {}) } });
      return result;
    });
    return identityJson({ account: accountDTO(updated) });
  } catch (e) { return identityFailure(e); }
}
export async function POST(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req);
    const data = z.object({ action: z.enum(["logout", "link-wod"]) }).strict().parse(await identityBody(req));
    if (data.action === "logout") { await logoutIdentity(); return identityJson({ ok: true }); }
    const account = await identityAccount(), wod = await currentWodCapability();
    if (!account || !wod) throw new IdentityError(401, "Abre tu perfil e inicia sesión para vincularlo.");
    await prisma.$transaction(tx => attachWod(tx, account.id, wod.id));
    return identityJson({ ok: true });
  } catch (e) { return identityFailure(e); }
}
export async function DELETE(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req);
    const data = z.object({ confirm: z.literal("ELIMINAR") }).strict().parse(await identityBody(req));
    const account = await identityAccount(); if (!account) throw new IdentityError(401, "Inicia sesión.");
    // Keep an existing WOD profile safe: its own delete flow also cancels open checkouts.
    if (account.wodProfileId) throw new IdentityError(409, "Borra primero tu perfil e historial desde el adaptador y vuelve aquí para eliminar tu acceso.");
    const apple = await prisma.identityProvider.findFirst({ where: { accountId: account.id, provider: "apple" } });
    if (apple?.tokenCipher) await revokeApple(apple.tokenCipher);
    await prisma.identityAccount.delete({ where: { id: account.id } });
    await logoutIdentity();
    return identityJson({ ok: data.confirm === "ELIMINAR" });
  } catch (e) { return identityFailure(e); }
}
