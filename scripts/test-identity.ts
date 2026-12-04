import assert from "node:assert/strict";
import Module from "node:module";
import { NextRequest } from "next/server";
import { generateKeyPair, SignJWT } from "jose";
import { digest, token, safeReturnTo, validPhone } from "../lib/identity/security";

// No live database, mail, calendar, provider or patient data is used.
process.env.IDENTITY_LOGIN_ENABLED = "true";
process.env.IDENTITY_ORIGIN = "https://app.fisiofitteam.com";
process.env.IDENTITY_GOOGLE_CLIENT_ID = "identity-test-client";
process.env.IDENTITY_GOOGLE_CLIENT_SECRET = "test-only";
process.env.IDENTITY_APPLE_CLIENT_ID = "identity-test-apple";
process.env.IDENTITY_APPLE_TEAM_ID = "test-team";
process.env.IDENTITY_APPLE_KEY_ID = "test-key";
process.env.IDENTITY_APPLE_PRIVATE_KEY = "test-only";
process.env.ENCRYPTION_KEY = "12".repeat(32);
process.env.RESEND_API_KEY = "test-only";
const jar = new Map<string, string>();
const tables: Record<string, Map<string, any>> = {};
let sequence = 0, tokenExchanges = 0;
const db: any = {};
function match(row: any, where: any): boolean {
  return Object.entries(where || {}).every(([key, value]: any) => {
    if (key === "provider_subject" || key === "accountId_provider") return match(row, value);
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("lt" in value) return row[key] < value.lt;
      if ("gt" in value) return row[key] > value.gt;
    }
    return row[key] === value;
  });
}
for (const name of ["identityAccount", "identityProvider", "identitySession", "identityAttempt", "identityEmailChallenge", "publicWodProfile", "publicWodRateLimit"]) {
  const rows = tables[name] = new Map();
  const decorate = (row: any, include: any) => row ? { ...row,
    ...(include?.account ? { account: tables.identityAccount.get(row.accountId) } : {}),
    ...(include?.identityAccount ? { identityAccount: [...tables.identityAccount.values()].find(a => a.wodProfileId === row.id) || null } : {}),
  } : null;
  const find = (where: any) => [...rows.values()].find(r => match(r, where));
  function update(row: any, data: any) { for (const [k, v] of Object.entries(data) as any) row[k] = v && typeof v === "object" && "increment" in v ? row[k] + v.increment : v; return { ...row }; }
  db[name] = {
    findUnique: async ({ where, include }: any) => decorate(find(where), include),
    findUniqueOrThrow: async ({ where, include }: any) => { const r = decorate(find(where), include); if (!r) throw Error("Missing test row"); return r; },
    findFirst: async ({ where }: any) => find(where) || null,
    findMany: async ({ where }: any) => [...rows.values()].filter(r => match(r, where)),
    create: async ({ data }: any) => {
      const row = { id: `row-${++sequence}`, name: "", phone: "", wodProfileId: null, boundAccountId: null, boundWodProfileId: null, consumedAt: null, marketingConsentAt: null, attempts: 0, ...data };
      const key = row.stateHash || row.tokenHash || row.key || row.id;
      rows.set(key, row); return { ...row };
    },
    update: async ({ where, data }: any) => { const r = find(where); if (!r) throw Error("Missing test row"); return update(r, data); },
    updateMany: async ({ where, data }: any) => { const found = [...rows.values()].filter(r => match(r, where)); found.forEach(r => update(r, data)); return { count: found.length }; },
    delete: async ({ where }: any) => { const pair = [...rows].find(([, r]) => match(r, where)); if (!pair) throw Error("Missing test row"); rows.delete(pair[0]); return pair[1]; },
    deleteMany: async ({ where }: any) => { const found = [...rows].filter(([, r]) => match(r, where)); found.forEach(([k]) => rows.delete(k)); return { count: found.length }; },
    upsert: async ({ where, create, update: changes }: any) => { const row = find(where); return row ? update(row, changes) : db[name].create({ data: create }); },
  };
}
db.$transaction = async (fn: any) => fn(db);
const original = (Module as any)._load;
let stubExchange = false;
(Module as any)._load = function (name: string, ...args: any[]) {
  if (name === "next/headers") return { cookies: () => ({ get: (key: string) => jar.has(key) ? { value: jar.get(key) } : undefined, set: (key: string, value: string) => jar.set(key, value) }) };
  if (/\/lib\/prisma(?:\.ts)?$/.test(name)) return { prisma: db };
  if (stubExchange && /\/lib\/identity\/oauth(?:\.ts)?$/.test(name)) return { exchangeIdentity: async () => { tokenExchanges++; return { provider: "google", subject: "new-native-person", email: "native@gmail.com", name: "Native" }; } };
  return original.call(this, name, ...args);
};
const origin = process.env.IDENTITY_ORIGIN;
function request(path: string, body?: any, method = "POST", requestOrigin = origin) {
  return new NextRequest(`${origin}/api/identity/${path}`, { method, headers: { origin: requestOrigin, "Content-Type": "application/json", "x-real-ip": "identity-test" }, body: method === "GET" ? undefined : JSON.stringify(body) });
}
async function main() {
  const oauth = await import("../lib/identity/oauth");
  const accounts = await import("../lib/identity/accounts");
  const session = await import("../lib/identity/session");
  const config = await import("../lib/identity/config");
  const { encrypt } = await import("../lib/encryption");
  for (const bad of ["https://evil.test", "//evil.test", "/fisio", "javascript:alert(1)", "/api/identity/session", "/agenda/../fisio"]) assert.equal(safeReturnTo(bad), "/adaptador-wod");
  assert.equal(safeReturnTo("/agenda?utm_source=ig&ref=friend&redirect=evil#secret"), "/agenda?utm_source=ig&ref=friend");
  assert(validPhone("+34 600 111 222")); assert(!validPhone("600111222")); assert(!validPhone("+0001"));
  const auth = new URL(oauth.authorizationUrl("google", "state", "nonce", "verifier"));
  assert.equal(auth.searchParams.get("code_challenge"), digest("verifier"));
  assert.equal(auth.searchParams.get("scope"), "openid email profile");
  assert(!auth.toString().includes("calendar"));
  assert.equal(new URL(oauth.authorizationUrl("apple", "s", "n", "v")).searchParams.get("response_mode"), "form_post");

  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const { privateKey: impostor } = await generateKeyPair("RS256");
  async function signed(overrides: any = {}, key = privateKey) { const now = Math.floor(Date.now() / 1000); return new SignJWT({ sub: "provider-user", iss: "https://accounts.google.com", aud: "identity-test-client", email: "person@gmail.com", email_verified: true, nonce: "test-nonce", iat: now, exp: now + 300, ...overrides }).setProtectedHeader({ alg: "RS256" }).sign(key); }
  const verified = await oauth.verifyIdentityToken("google", await signed(), "test-nonce", async () => publicKey);
  assert.equal(verified.email, "person@gmail.com");
  for (const payload of [{ iss: "https://evil.test" }, { aud: "other-app" }, { nonce: "other-nonce" }, { exp: 1 }, { email_verified: false }, { email: "user@unverified-external.test" }, { azp: "other-app" }, { sub: "" }]) await assert.rejects(oauth.verifyIdentityToken("google", await signed(payload), "test-nonce", async () => publicKey));
  await assert.rejects(oauth.verifyIdentityToken("google", await signed({}, impostor), "test-nonce", async () => publicKey));
  await oauth.verifyIdentityToken("apple", await signed({ iss: "https://appleid.apple.com", aud: "identity-test-apple", email: "opaque@privaterelay.appleid.com", email_verified: "true" }), "test-nonce", async () => publicKey);

  const a = await accounts.resolveIdentity(verified, null, null);
  assert.equal(await accounts.resolveIdentity(verified, null, null), a);
  await assert.rejects(accounts.resolveIdentity({ ...verified, subject: "different-google-user" }, null, null), /Ya tienes una cuenta/);
  const b = await db.identityAccount.create({ data: { email: "other@test.test", name: "B" } });
  await assert.rejects(accounts.resolveIdentity(verified, b.id, null), /otro acceso/);
  const wod = await db.publicWodProfile.create({ data: { name: "Wod", phone: "+34600111222", expiresAt: new Date(Date.now() + 60000) } });
  await accounts.attachWod(db, a, wod.id);
  await assert.rejects(accounts.attachWod(db, b.id, wod.id), /otro perfil/);
  const wod2 = await db.publicWodProfile.create({ data: { name: "Wod2", phone: "+34600111222" } });
  await assert.rejects(accounts.attachWod(db, a, wod2.id), /otro perfil/);
  await session.createIdentitySession(a);
  const sessionValue = jar.get(session.IDENTITY_COOKIE)!;
  assert.equal((await session.identityAccount())?.id, a);
  assert(tables.identitySession.has(digest(sessionValue))); assert(!tables.identitySession.has(sessionValue));
  tables.identitySession.get(digest(sessionValue)).expiresAt = new Date(0);
  assert.equal(await session.identityAccount(), null);
  jar.clear();

  const start = await import("../app/api/identity/start/route");
  assert.equal((await start.POST(request("start", { provider: "google" }, "POST", "https://evil.test"))).status, 403);
  process.env.IDENTITY_LOGIN_ENABLED = "false";
  assert.equal((await start.POST(request("start", { provider: "google" }))).status, 503);
  assert.equal(config.providers().google, false);
  process.env.IDENTITY_LOGIN_ENABLED = "true";
  const started = await start.POST(request("start", { provider: "google", returnTo: "/agenda?utm_source=instagram" }));
  assert.equal(started.status, 200);
  const state = new URL((await started.json()).url).searchParams.get("state")!;
  const cookie = jar.get(session.FLOW_COOKIE)!;
  stubExchange = true;
  const callback = await import("../app/api/identity/callback/[provider]/route");
  const callbackReq = (s: string) => new NextRequest(`${origin}/api/identity/callback/google?state=${s}&code=test-provider-code`);
  jar.delete(session.FLOW_COOKIE);
  await callback.GET(callbackReq(state), { params: { provider: "google" } });
  assert.equal(tokenExchanges, 0, "stolen state cannot create a web session without the binding cookie");
  jar.set(session.FLOW_COOKIE, cookie);
  const good = await callback.GET(callbackReq(state), { params: { provider: "google" } });
  assert.equal(good.headers.get("location"), `${origin}/agenda?utm_source=instagram`);
  await callback.GET(callbackReq(state), { params: { provider: "google" } });
  assert.equal(tokenExchanges, 1, "callback is one-use");
  await session.logoutIdentity();
  stubExchange = false;

  const native = await import("../app/api/identity/native-exchange/route");
  const nativeCode = token(), verifier = token(), nativeState = token();
  const before = tables.identityAccount.size;
  await db.identityAttempt.create({ data: { stateHash: nativeState, finishCodeHash: digest(nativeCode), nativeChallenge: digest(verifier), payloadCipher: encrypt(JSON.stringify({ provider: "google", subject: "native-2", email: "native2@gmail.com", name: "Native2" })), returnTo: "/adaptador-wod", expiresAt: new Date(Date.now() + 60000) } });
  assert.equal((await native.POST(request("native-exchange", { code: nativeCode, verifier: token() }))).status, 400);
  assert.equal(tables.identityAccount.size, before, "intercepted custom scheme cannot create/link an account without proof");
  assert.equal((await native.POST(request("native-exchange", { code: nativeCode, verifier }))).status, 200);
  assert.equal((await native.POST(request("native-exchange", { code: nativeCode, verifier }))).status, 400);
  await session.logoutIdentity();

  const email = await import("../app/api/identity/email/route");
  async function challenge(expiresAt = new Date(Date.now() + 60000)) { const id = token(), binding = token(); jar.set(session.EMAIL_COOKIE, binding); await db.identityEmailChallenge.create({ data: { id, email: "email@test.test", codeHash: digest(`${id}:123456`), cookieHash: digest(binding), expiresAt } }); return id; }
  const expired = await challenge(new Date(0));
  assert.equal((await email.POST(request("email", { action: "verify", id: expired, code: "123456" }))).status, 400);
  const wrongBrowser = await challenge(); jar.set(session.EMAIL_COOKIE, token());
  assert.equal((await email.POST(request("email", { action: "verify", id: wrongBrowser, code: "123456" }))).status, 400);
  const exhausted = await challenge();
  for (let i = 0; i < 5; i++) assert.equal((await email.POST(request("email", { action: "verify", id: exhausted, code: "000000" }))).status, 400);
  assert.equal((await email.POST(request("email", { action: "verify", id: exhausted, code: "123456" }))).status, 400);
  const valid = await challenge();
  const results = await Promise.all([email.POST(request("email", { action: "verify", id: valid, code: "123456" })), email.POST(request("email", { action: "verify", id: valid, code: "123456" }))]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400], "only one concurrent redemption can succeed");
  assert.equal((await session.identityAccount())?.email, "email@test.test");
  const sessionRoute = await import("../app/api/identity/session/route");
  const contact = await sessionRoute.PATCH(request("session", { name: "Test Contact", phone: "+34 600 111 222", marketingConsent: false }, "PATCH"));
  assert.equal(contact.status, 200);
  assert.equal((await contact.json()).account.phone, "+34600111222");
  assert.equal((await session.identityAccount())?.marketingConsentAt, null);
  assert.equal((await sessionRoute.PATCH(request("session", { name: "Test Contact", phone: "123" }, "PATCH"))).status, 400);
  await session.logoutIdentity(); assert.equal(await session.identityAccount(), null);
  console.log("Identity: signed-token validation, isolated scopes, account linking, session expiry, CSRF, redirects, callback replay, native proof, OTP attempts/replay and optional consent passed.");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
