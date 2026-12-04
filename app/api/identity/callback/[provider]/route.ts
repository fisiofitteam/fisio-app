import { encrypt } from "@/lib/encryption";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { identityOrigin, requireEnabled, type Provider } from "@/lib/identity/config";
import { exchangeIdentity } from "@/lib/identity/oauth";
import { resolveIdentity } from "@/lib/identity/accounts";
import { digest, equal, token, validToken, IdentityError } from "@/lib/identity/security";
import { createIdentitySession, FLOW_COOKIE, IDENTITY_HEADERS, setIdentityCookie } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
async function callback(req: NextRequest, { params }: { params: { provider: string } }) {
  let returnTo = "/adaptador-wod";
  try {
    requireEnabled();
    const provider = params.provider as Provider;
    if (provider !== "google" && provider !== "apple") throw new IdentityError(400, "Proveedor no válido.");
    if ((provider === "apple" && req.method !== "POST") || (provider === "google" && req.method !== "GET")) throw new IdentityError(400, "Respuesta no válida.");
    let form: URLSearchParams;
    if (req.method === "POST") {
      if (!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) throw new IdentityError(400, "Respuesta no válida.");
      const reader = req.body?.getReader(); let size = 0; const chunks: Uint8Array[] = [];
      if (!reader) throw new IdentityError(400, "Respuesta vacía.");
      while (true) { const result = await reader.read(); if (result.done) break; size += result.value.byteLength; if (size > 16000) { await reader.cancel(); throw new IdentityError(413, "Respuesta demasiado grande."); } chunks.push(result.value); }
      form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
    } else form = req.nextUrl.searchParams;
    const state = form.get("state");
    if (!validToken(state)) throw new IdentityError(400, "Vuelve a iniciar el acceso.");
    const attempt = await prisma.identityAttempt.findUnique({ where: { stateHash: digest(state) } });
    if (!attempt || attempt.provider !== provider || attempt.expiresAt <= new Date() || attempt.consumedAt) throw new IdentityError(400, "El acceso ha caducado. Vuelve a empezar.");
    returnTo = attempt.returnTo;
    const binding = cookies().get(FLOW_COOKIE)?.value;
    if (!attempt.nativeChallenge && (!binding || !equal(digest(binding), attempt.cookieHash))) throw new IdentityError(400, "Abre el acceso desde el mismo navegador.");
    const claimed = await prisma.identityAttempt.updateMany({ where: { stateHash: attempt.stateHash, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } });
    if (!claimed.count) throw new IdentityError(400, "Este acceso ya se ha utilizado.");
    if (form.get("error")) throw new IdentityError(400, "Has cancelado el acceso. Puedes elegir otra opción.", "cancelled");
    const code = form.get("code"); if (!code || code.length > 4096) throw new IdentityError(400, "Respuesta no válida.");
    const identity = await exchangeIdentity(provider, code, attempt.nonce, attempt.verifier, form.get("user") || undefined);
    if (attempt.nativeChallenge) {
      const finish = token();
      await prisma.identityAttempt.update({ where: { stateHash: attempt.stateHash }, data: { payloadCipher: encrypt(JSON.stringify(identity)), finishCodeHash: digest(finish), verifier: "", expiresAt: new Date(Date.now() + 60000) } });
      return NextResponse.redirect(new URL(`/acceder/volver#code=${finish}`, identityOrigin()), { status: 303, headers: IDENTITY_HEADERS });
    }
    const accountId = await resolveIdentity(identity, attempt.boundAccountId, attempt.boundWodProfileId);
    await prisma.identityAttempt.delete({ where: { stateHash: attempt.stateHash } });
    await createIdentitySession(accountId); setIdentityCookie(FLOW_COOKIE, "", 0);
    return NextResponse.redirect(new URL(returnTo, identityOrigin()), { status: 303, headers: IDENTITY_HEADERS });
  } catch (e) {
    const url = new URL("/acceder", identityOrigin());
    url.searchParams.set("returnTo", returnTo);
    url.searchParams.set("error", e instanceof IdentityError ? e.code : "identity_error");
    return NextResponse.redirect(url, { status: 303, headers: IDENTITY_HEADERS });
  }
}
export const GET = callback;
export const POST = callback;
