import { IdentityError } from "./security";

const googleConfigured = () => !!process.env.IDENTITY_GOOGLE_CLIENT_ID && !!process.env.IDENTITY_GOOGLE_CLIENT_SECRET;
const appleConfigured = () => !!process.env.IDENTITY_APPLE_CLIENT_ID && !!process.env.IDENTITY_APPLE_TEAM_ID && !!process.env.IDENTITY_APPLE_KEY_ID && !!process.env.IDENTITY_APPLE_PRIVATE_KEY && !!process.env.ENCRYPTION_KEY;
export const identityEnabled = () => process.env.IDENTITY_LOGIN_ENABLED === "true" && (googleConfigured() || appleConfigured() || !!process.env.RESEND_API_KEY);
export function identityOrigin() {
  const origin = new URL(process.env.IDENTITY_ORIGIN || "https://app.fisiofitteam.com");
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") throw new Error("HTTPS required");
  return origin.origin;
}
export function providers() {
  const enabled = identityEnabled();
  return {
    enabled,
    google: enabled && googleConfigured(),
    apple: enabled && appleConfigured(),
    email: enabled && !!process.env.RESEND_API_KEY,
  };
}
export function requireEnabled() {
  if (!identityEnabled()) throw new IdentityError(503, "El acceso rápido todavía no está disponible. Puedes usar tu acceso habitual.");
}
export type Provider = "google" | "apple";
export function providerConfig(provider: Provider) {
  if (!providers()[provider]) throw new IdentityError(503, "Esta opción de acceso todavía no está disponible.");
  return provider === "google" ? {
    clientId: process.env.IDENTITY_GOOGLE_CLIENT_ID!, authorization: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", jwks: "https://www.googleapis.com/oauth2/v3/certs", issuer: ["https://accounts.google.com", "accounts.google.com"],
  } : {
    clientId: process.env.IDENTITY_APPLE_CLIENT_ID!, authorization: "https://appleid.apple.com/auth/authorize", token: "https://appleid.apple.com/auth/token", jwks: "https://appleid.apple.com/auth/keys", issuer: ["https://appleid.apple.com"],
  };
}
