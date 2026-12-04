import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { IdentityError, validToken } from "./security";

export async function currentWodCapability() {
  const value = cookies().get("fisio-public-wod")?.value;
  if (!validToken(value)) return null;
  const row = await prisma.publicWodProfile.findUnique({ where: { tokenHash: createHash("sha256").update(value).digest("hex") } });
  return row && (row.expiresAt > new Date() || row.paidAccessAt || row.communityAccessAt) ? row : null;
}
export async function attachWod(tx: Prisma.TransactionClient, accountId: string, profileId: string | null) {
  if (!profileId) return;
  const account = await tx.identityAccount.findUniqueOrThrow({ where: { id: accountId } });
  const profile = await tx.publicWodProfile.findUnique({ where: { id: profileId }, include: { identityAccount: true } });
  if (!profile) throw new IdentityError(409, "El perfil ya no está disponible.");
  if ((profile.identityAccount && profile.identityAccount.id !== accountId) || (account.wodProfileId && account.wodProfileId !== profileId)) {
    throw new IdentityError(409, "Ya hay otro perfil vinculado. Contacta con FisioFit para conservar ambos historiales.", "already_linked");
  }
  await tx.identityAccount.update({ where: { id: accountId }, data: { wodProfileId: profileId, ...(!account.name ? { name: profile.name } : {}), ...(!account.phone ? { phone: profile.phone } : {}) } });
}
export type VerifiedIdentity = { provider: "google" | "apple"; subject: string; email: string; name: string; tokenCipher?: string };
export async function resolveIdentity(identity: VerifiedIdentity, boundAccountId: string | null, boundWodProfileId: string | null) {
  return prisma.$transaction(async tx => {
    const known = await tx.identityProvider.findUnique({ where: { provider_subject: { provider: identity.provider, subject: identity.subject } } });
    let accountId: string;
    if (known) {
      if (boundAccountId && known.accountId !== boundAccountId) throw new IdentityError(409, "Esta cuenta ya está vinculada a otro acceso de FisioFit.", "already_linked");
      accountId = known.accountId;
      if (identity.tokenCipher) await tx.identityProvider.update({ where: { id: known.id }, data: { tokenCipher: identity.tokenCipher } });
    } else {
      const current = boundAccountId ? await tx.identityAccount.findUnique({ where: { id: boundAccountId } }) : null;
      if (boundAccountId && !current) throw new IdentityError(401, "Tu sesión ha caducado. Vuelve a entrar.");
      if (current) accountId = current.id;
      else {
        const byEmail = await tx.identityAccount.findUnique({ where: { email: identity.email } });
        if (byEmail) throw new IdentityError(409, "Ya tienes una cuenta con ese correo. Entra con el código por email y vincula después Google o Apple.", "link_required");
        accountId = (await tx.identityAccount.create({ data: { email: identity.email, name: identity.name } })).id;
      }
      const other = await tx.identityProvider.findUnique({ where: { accountId_provider: { accountId, provider: identity.provider } } });
      if (other) throw new IdentityError(409, "Ya tienes otra cuenta de este proveedor vinculada.", "already_linked");
      await tx.identityProvider.create({ data: { accountId, provider: identity.provider, subject: identity.subject, tokenCipher: identity.tokenCipher } });
    }
    await attachWod(tx, accountId, boundWodProfileId);
    return accountId;
  });
}
