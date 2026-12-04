import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const token = () => randomBytes(32).toString("base64url");
export const digest = (value: string) => createHash("sha256").update(value).digest("base64url");
export function equal(a: string, b: string) {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export const validToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const normalizePhone = (value: string) => value.trim().replace(/[\s().-]/g, "");
export const validPhone = (value: string) => /^\+[1-9]\d{7,14}$/.test(normalizePhone(value));
export function safeReturnTo(value: unknown) {
  if (typeof value !== "string") return "/adaptador-wod";
  try {
    const url = new URL(value, "https://app.fisiofitteam.com");
    if (url.origin !== "https://app.fisiofitteam.com" || !["/adaptador-wod", "/adaptador-wod/entrar", "/agenda"].includes(url.pathname)) return "/adaptador-wod";
    // Keep attribution and entry intent, never arbitrary callback URLs or capabilities.
    const search = new URLSearchParams();
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ref", "nuevo", "comprar"]) {
      const v = url.searchParams.get(key); if (v) search.set(key, v.slice(0, 100));
    }
    return url.pathname + (search.size ? `?${search}` : "");
  } catch { return "/adaptador-wod"; }
}
export class IdentityError extends Error {
  constructor(public status: number, message: string, public code = "identity_error") { super(message); }
}
