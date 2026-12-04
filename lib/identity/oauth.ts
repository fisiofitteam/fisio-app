import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { encrypt, decrypt } from "@/lib/encryption";
import { identityOrigin, providerConfig, type Provider } from "./config";
import { digest, equal, IdentityError } from "./security";
import type { VerifiedIdentity } from "./accounts";

const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function appleSecret() {
  const key = await importPKCS8(process.env.IDENTITY_APPLE_PRIVATE_KEY!.replace(/\\n/g, "\n"), "ES256");
  return new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: process.env.IDENTITY_APPLE_KEY_ID! }).setIssuer(process.env.IDENTITY_APPLE_TEAM_ID!).setSubject(process.env.IDENTITY_APPLE_CLIENT_ID!).setAudience("https://appleid.apple.com").setIssuedAt().setExpirationTime("5m").sign(key);
}
export function authorizationUrl(provider: Provider, state: string, nonce: string, verifier: string) {
  const c = providerConfig(provider), url = new URL(c.authorization);
  url.search = new URLSearchParams({ client_id: c.clientId, redirect_uri: `${identityOrigin()}/api/identity/callback/${provider}`, response_type: "code", scope: provider === "google" ? "openid email profile" : "name email", state, nonce }).toString();
  if (provider === "google") { url.searchParams.set("code_challenge", digest(verifier)); url.searchParams.set("code_challenge_method", "S256"); url.searchParams.set("prompt", "select_account"); }
  else url.searchParams.set("response_mode", "form_post");
  return url.toString();
}
export async function verifyIdentityToken(provider: Provider, raw: string, nonce: string, overrideKeys?: JWTVerifyGetKey): Promise<VerifiedIdentity> {
  const c = providerConfig(provider);
  if (!keys.has(c.jwks)) keys.set(c.jwks, createRemoteJWKSet(new URL(c.jwks), { timeoutDuration: 10000 }));
  const { payload } = await jwtVerify(raw, overrideKeys || keys.get(c.jwks)!, { issuer: c.issuer, audience: c.clientId, algorithms: ["RS256"], requiredClaims: ["sub", "exp", "iat", "nonce"], maxTokenAge: "10m", clockTolerance: 30 });
  if (!payload.sub || typeof payload.nonce !== "string" || !equal(payload.nonce, nonce) || (payload.azp && payload.azp !== c.clientId)) throw new IdentityError(400, "La respuesta de acceso no es válida.");
  const verified = payload.email_verified === true || payload.email_verified === "true";
  const email = z.email().max(254).parse(payload.email).toLowerCase();
  if (!verified || (provider === "google" && !email.endsWith("@gmail.com") && typeof payload.hd !== "string")) throw new IdentityError(400, "Para verificar este correo, utiliza Continuar con email.", "verify_email");
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 100) : "";
  return { provider, subject: payload.sub, email, name };
}
export async function exchangeIdentity(provider: Provider, code: string, nonce: string, verifier: string, appleUser?: string) {
  const c = providerConfig(provider);
  const body = new URLSearchParams({ grant_type: "authorization_code", client_id: c.clientId, client_secret: provider === "google" ? process.env.IDENTITY_GOOGLE_CLIENT_SECRET! : await appleSecret(), code, redirect_uri: `${identityOrigin()}/api/identity/callback/${provider}` });
  if (provider === "google") body.set("code_verifier", verifier);
  const response = await fetch(c.token, { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!response.ok) throw new IdentityError(400, "No se ha podido validar el acceso. Vuelve a empezar.");
  const result = await response.json();
  if (typeof result.id_token !== "string") throw new IdentityError(400, "No se ha podido validar tu cuenta.");
  const identity = await verifyIdentityToken(provider, result.id_token, nonce);
  if (provider === "apple") {
    if (appleUser) {
      try { const user = JSON.parse(appleUser); identity.name = [user.name?.firstName, user.name?.lastName].filter(v => typeof v === "string").join(" ").trim().slice(0, 100); } catch { /* name is optional, editable display data */ }
    }
    if (typeof result.refresh_token === "string") identity.tokenCipher = encrypt(result.refresh_token);
  }
  return identity;
}
export async function revokeApple(tokenCipher: string) {
  const response = await fetch("https://appleid.apple.com/auth/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.IDENTITY_APPLE_CLIENT_ID!, client_secret: await appleSecret(), token: decrypt(tokenCipher), token_type_hint: "refresh_token" }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new IdentityError(503, "Apple no ha confirmado la desvinculación. Inténtalo de nuevo más tarde.");
}
