import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { identityEnabled, identityOrigin } from "./config";
import { digest, token, validToken, IdentityError } from "./security";

export const IDENTITY_COOKIE = "fisio-identity";
export const FLOW_COOKIE = "fisio-identity-flow";
export const EMAIL_COOKIE = "fisio-identity-email";
export const IDENTITY_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const lifetime = 90 * 86400;
export function setIdentityCookie(name: string, value: string, maxAge = lifetime, crossSite = false) {
  cookies().set(name, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: crossSite && process.env.NODE_ENV === "production" ? "none" : "lax", path: "/", maxAge });
}
export async function identityAccount() {
  if (!identityEnabled()) return null;
  const value = cookies().get(IDENTITY_COOKIE)?.value;
  if (!validToken(value)) return null;
  const session = await prisma.identitySession.findUnique({ where: { tokenHash: digest(value) }, include: { account: true } });
  return session && session.expiresAt > new Date() ? session.account : null;
}
export async function createIdentitySession(accountId: string) {
  const old = cookies().get(IDENTITY_COOKIE)?.value;
  if (validToken(old)) await prisma.identitySession.deleteMany({ where: { tokenHash: digest(old) } });
  const value = token();
  await prisma.identitySession.create({ data: { tokenHash: digest(value), accountId, expiresAt: new Date(Date.now() + lifetime * 1000) } });
  setIdentityCookie(IDENTITY_COOKIE, value);
  setIdentityCookie("fisio-public-wod", "", 0);
}
export async function logoutIdentity() {
  const value = cookies().get(IDENTITY_COOKIE)?.value;
  if (validToken(value) && identityEnabled()) await prisma.identitySession.deleteMany({ where: { tokenHash: digest(value) } });
  for (const name of [IDENTITY_COOKIE, FLOW_COOKIE, EMAIL_COOKIE, "fisio-public-wod"]) setIdentityCookie(name, "", 0);
}
export function identityJson(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: IDENTITY_HEADERS }); }
export function identityFailure(error: unknown) {
  if (error instanceof IdentityError) return identityJson({ error: error.message, code: error.code }, error.status);
  if (error && typeof error === "object" && "issues" in error) return identityJson({ error: "Revisa los datos e inténtalo de nuevo." }, 400);
  // Never log provider responses, codes, email addresses, or bearer tokens.
  console.error("[identity] Operation failed");
  return identityJson({ error: "No se ha podido completar el acceso. Inténtalo de nuevo." }, 503);
}
export function identityOriginCheck(req: NextRequest) {
  if (req.headers.get("origin") !== identityOrigin() || req.headers.get("sec-fetch-site") === "cross-site") throw new IdentityError(403, "Abre FisioFit y vuelve a intentarlo.");
}
export async function identityBody(req: NextRequest) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new IdentityError(415, "Formato no válido.");
  const reader = req.body?.getReader(); if (!reader) throw new IdentityError(400, "Faltan datos.");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) { const result = await reader.read(); if (result.done) break; size += result.value.byteLength; if (size > 6000) { await reader.cancel(); throw new IdentityError(413, "Demasiados datos."); } chunks.push(result.value); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new IdentityError(400, "Formato no válido."); }
}
export async function identityLimit(req: NextRequest, action: string, max: number, subject?: string) {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const bucket = Math.floor(Date.now() / 3600000);
  const key = digest(`identity:${action}:${subject || ip}:${bucket}`);
  const row = await prisma.publicWodRateLimit.upsert({ where: { key }, create: { key, count: 1, expiresAt: new Date((bucket + 1) * 3600000) }, update: { count: { increment: 1 } } });
  if (row.count > max) throw new IdentityError(429, "Has hecho varios intentos. Espera un poco antes de volver a probar.");
}
export function accountDTO(account: NonNullable<Awaited<ReturnType<typeof identityAccount>>>) {
  return { name: account.name, email: account.email, phone: account.phone, phoneVerified: false, marketingConsent: !!account.marketingConsentAt, hasWodProfile: !!account.wodProfileId };
}
