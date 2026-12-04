import { decrypt } from "@/lib/encryption";
import { resolveIdentity, type VerifiedIdentity } from "@/lib/identity/accounts";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireEnabled } from "@/lib/identity/config";
import { digest, equal, IdentityError } from "@/lib/identity/security";
import { identityAccount, createIdentitySession, identityBody, identityFailure, identityJson, identityLimit, identityOriginCheck } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req); await identityLimit(req, "exchange", 20);
    const data = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{43}$/), verifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict().parse(await identityBody(req));
    const row = await prisma.identityAttempt.findUnique({ where: { finishCodeHash: digest(data.code) } });
    if (!row?.payloadCipher || !row.nativeChallenge || row.expiresAt <= new Date() || !equal(digest(data.verifier), row.nativeChallenge)) throw new IdentityError(400, "Este acceso ha caducado o pertenece a otro dispositivo.");
    const current = await identityAccount();
    if ((current?.id || null) !== row.boundAccountId) throw new IdentityError(400, "La sesión ha cambiado. Vuelve a iniciar el acceso.");
    const removed = await prisma.identityAttempt.deleteMany({ where: { stateHash: row.stateHash, finishCodeHash: digest(data.code), expiresAt: { gt: new Date() } } });
    if (!removed.count) throw new IdentityError(400, "El acceso ya se ha utilizado.");
    const accountId = await resolveIdentity(JSON.parse(decrypt(row.payloadCipher)) as VerifiedIdentity, row.boundAccountId, row.boundWodProfileId);
    await createIdentitySession(accountId);
    return identityJson({ returnTo: row.returnTo });
  } catch (e) { return identityFailure(e); }
}
