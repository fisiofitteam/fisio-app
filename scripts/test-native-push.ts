import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, verify } from "node:crypto";
import { prisma } from "../lib/prisma";
import { pushPreview } from "../lib/push-preview";
import { teamPushPath } from "../lib/push-open";
import { NOTIFICATION_TYPES } from "../lib/notification-types";
import { dispatchPush } from "../lib/push-dispatch";
import { signApnsJwt } from "../lib/apns";
import { sendFcmPush } from "../lib/fcm";
import { sendNativePush } from "../lib/push-transport";
import { validPushToken, safePushPath, teamPushVisible, deliveryRetry } from "../lib/push-policy";

test("APNs JWT uses ES256 P1363, key ID and team issuer", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  for (const key of [pem, pem.replace(/\n/g, "\\n")]) {
    const [header, payload, signature] = signApnsJwt("TEAM", "KEY", key, 1234).split(".");
    assert.deepEqual(JSON.parse(Buffer.from(header, "base64url").toString()), { alg: "ES256", kid: "KEY" });
    assert.deepEqual(JSON.parse(Buffer.from(payload, "base64url").toString()), { iss: "TEAM", iat: 1234 });
    assert.equal(Buffer.from(signature, "base64url").length, 64);
    assert(verify("sha256", Buffer.from(header + "." + payload), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  }
});

test("tokens, links and retry policy reject malformed or external input", () => {
  assert(validPushToken("a0".repeat(32)));
  for (const token of [null, "1234", "z".repeat(64), "a".repeat(65)]) assert(!validPushToken(token));
  assert(validPushToken("AbCdEf_123:" + "XyZ-abc".repeat(20), "android"));
  for (const token of [null, "short", "a b".repeat(30), "x".repeat(4097), "x\n".repeat(30)]) assert(!validPushToken(token, "android"));
  assert(!validPushToken("aa".repeat(32), "web"));
  assert.equal(safePushPath("/fisio/soporte?id=123", "/fisio"), "/fisio/soporte?id=123");
  for (const path of ["https://evil.test", "//evil.test", "/\\evil.test", "/fisio/%5cevil", "/fisio/%", "/fisio/../../paciente/other", "/paciente/other"]) assert.equal(safePushPath(path, "/fisio"), "/fisio");
  assert.equal(deliveryRetry(400, 1), null);
  assert.equal(deliveryRetry(410, 1), null);
  assert.equal(deliveryRetry(503, 5), null);
  assert(deliveryRetry(429, 1)! > 0);
  assert(deliveryRetry(undefined, 1)! > 0);
});

test("FCM exchanges Vercel identity for scoped temporary credentials and handles errors without exposing tokens", async t => {
  const keys = ["FCM_PROJECT_ID", "FCM_CLIENT_EMAIL", "FCM_WORKLOAD_IDENTITY_PROVIDER", "VERCEL_OIDC_TOKEN", "VERCEL_OIDC_TOKEN_FILE"];
  const old = { ...process.env };
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  process.env.FCM_PROJECT_ID = "test-fisiofit";
  process.env.FCM_CLIENT_EMAIL = "sender@test-fisiofit.iam.gserviceaccount.com";
  process.env.FCM_WORKLOAD_IDENTITY_PROVIDER = "projects/123456/locations/global/workloadIdentityPools/fisiofit-vercel/providers/vercel";
  process.env.VERCEL_OIDC_TOKEN = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.synthetic-signature`;
  delete process.env.VERCEL_OIDC_TOKEN_FILE;
  const requests: { url: string; init: RequestInit }[] = [];
  let code = 200, fcmError = "";
  globalThis.fetch = async (input: any, init: any) => {
    requests.push({ url: String(input), init });
    if (String(input) === "https://sts.googleapis.com/v1/token") {
      const body = new URLSearchParams(init.body);
      assert.equal(body.get("subject_token"), process.env.VERCEL_OIDC_TOKEN);
      assert.equal(body.get("audience"), "//iam.googleapis.com/" + process.env.FCM_WORKLOAD_IDENTITY_PROVIDER);
      assert.equal(body.get("grant_type"), "urn:ietf:params:oauth:grant-type:token-exchange");
      assert.equal(init.headers.Authorization, undefined);
      return Response.json({ access_token: "synthetic-federated-token", expires_in: 3600 });
    }
    if (String(input) === "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/sender@test-fisiofit.iam.gserviceaccount.com:generateAccessToken") {
      assert.equal(init.headers.Authorization, "Bearer synthetic-federated-token");
      assert.deepEqual(JSON.parse(init.body), { scope: ["https://www.googleapis.com/auth/firebase.messaging"], lifetime: "3600s" });
      return Response.json({ accessToken: "synthetic-oauth-token", expireTime: new Date(Date.now() + 3600_000).toISOString() });
    }
    assert.equal(init.headers.Authorization, "Bearer synthetic-oauth-token");
    return Response.json(code === 200 ? { name: "sent" } : { error: { message: "PRIVATE_TOKEN", details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: fcmError }] } }, { status: code });
  };
  const message = { platform: "android", token: "AbCdEf:" + "XyZ".repeat(50), ...pushPreview("team", { type: "ceo_sofia_onboarding", title: "PRIVATE" }), data: { notificationId: "notice-a" }, collapseId: "unique-notification" };
  assert.deepEqual(await sendNativePush(message), { ok: true, status: 200 });
  assert.equal(requests[2].url, "https://fcm.googleapis.com/v1/projects/test-fisiofit/messages:send");
  const payload = JSON.parse(String(requests[2].init.body)).message;
  assert.equal(payload.token, message.token);
  assert.deepEqual(payload.notification, { title: message.title, body: message.body });
  assert.equal(payload.android.restricted_package_name, "com.fisiofitteam.app");
  assert.equal(payload.android.notification.channel_id, "fisiofit_alerts");
  assert.deepEqual(payload.data, { notificationId: "notice-a" });
  assert.equal(payload.android.notification.tag, message.collapseId);
  await sendFcmPush(message);
  assert.equal(requests.filter(r => r.url.includes("sts.googleapis")).length, 1);
  code = 404; fcmError = "UNREGISTERED";
  assert.deepEqual(await sendFcmPush(message), { ok: false, status: 410, reason: "Unregistered" });
  code = 429; fcmError = "QUOTA_EXCEEDED";
  assert(deliveryRetry((await sendFcmPush(message)).status, 1)! > 0);
  code = 400; fcmError = "PRIVATE TOKEN invalid";
  assert.deepEqual(await sendFcmPush(message), { ok: false, status: 400, reason: "FCM_HTTP_400" });
  code = 401;
  await sendFcmPush(message);
  code = 200;
  await sendFcmPush(message);
  assert.equal(requests.filter(r => r.url.includes("sts.googleapis")).length, 2);
  globalThis.fetch = async () => { throw new Error("PRIVATE_TOKEN"); };
  assert.deepEqual(await sendFcmPush(message), { ok: false, reason: "FCM_CONNECTION_ERROR" });
  assert.deepEqual(await sendNativePush({ ...message, platform: "web" }), { ok: false, status: 400, reason: "UNSUPPORTED_PLATFORM" });
  process.env.FCM_WORKLOAD_IDENTITY_PROVIDER = "https://untrusted.test/token";
  assert.deepEqual(await sendFcmPush(message), { ok: false, status: 400, reason: "FCM_INVALID_CONFIG" });
});

test("team recipient and preference rules do not widen direct recipients", () => {
  const p = { id: "sofia", role: "head_success", active: true, notificationPrefs: {} };
  const n = { targetProfessionalId: null, targetRole: "head_success", type: "support_reply" };
  assert(teamPushVisible(n, p));
  assert(!teamPushVisible({ ...n, targetProfessionalId: "other" }, p));
  assert(!teamPushVisible(n, { ...p, active: false }));
  assert(!teamPushVisible(n, { ...p, notificationPrefs: { support_reply: false } }));
  assert(!teamPushVisible(n, { ...p, role: "fisio" }));
  assert(teamPushVisible({ ...n, targetProfessionalId: "sofia" }, { ...p, role: "fisio" }));
});

test("lock-screen summaries cover team events and never forward arbitrary text to a phone", () => {
  const internal = { title: "PRIVATE · 997 €", body: "PRIVATE", actionUrl: "/fisio/paciente/PRIVATE" };
  const fallback = pushPreview("team", { ...internal, type: "unknown" });
  assert.equal(fallback.title, "FisioFit");
  const extra = ["trial_pilot", "ceo_buffer", "weekly_report_ready", "patient_calls_week", "patient_calls_week_ceo",
    "community_post_today", "community_post_assigned", "patient_call_new", "subscription_ended", "subscription_payment_failed"];
  for (const type of [...NOTIFICATION_TYPES.map(t => t.value), ...extra]) {
    const n = { type, ...internal };
    const preview = pushPreview("team", n);
    assert.notDeepEqual(preview, fallback, type);
    assert.doesNotMatch(JSON.stringify(preview), /PRIVATE|997|€|fisio\//);
    assert.deepEqual(pushPreview("patient", n), fallback);
  }
  assert.match(pushPreview("patient", { ...internal, type: "daily_reminder" }).body, /actividades pendientes/);
  const variants = [
    ["ceo_period_review", "Revisión semanal disponible", "Informe semanal del CEO IA ya disponible"],
    ["ceo_period_review", "Cierre mensual disponible", "Cierre mensual del CEO IA ya disponible"],
    ["ceo_period_review", "Cierre trimestral disponible", "Cierre trimestral del CEO IA ya disponible"],
    ["ceo_period_review", "PRIVATE", "Informe del CEO IA ya disponible"],
    ["ceo_instagram_post", "Publicado en Instagram", "Publicado en Instagram"],
    ["ceo_instagram_post", "Instagram · Publicación detenida", "Publicación de Instagram detenida"],
    ["ceo_organic_trial", "Reel para compartir · Versión B", "Trial Reels · Comparte la versión B"],
    ["ceo_buffer", "TikTok · Comentario para ti", "TikTok · Comentario para ti"],
    ["patient_call_new", "📞 Toca llamada de renovación", "Toca agendar una llamada de renovación"],
    ["patient_calls_week", "📞 Esta semana: 1 llamada", "1 llamada esta semana"],
    ["patient_calls_week_ceo", "📞 Llamadas del equipo esta semana (8)", "8 llamadas del equipo esta semana"],
    ["weekly_report_ready", "Nuevos resumenes semanales (7)", "7 resúmenes semanales disponibles"],
    ["patient_new_unassigned", "Nueva reserva de plaza", "Nueva reserva de plaza"],
  ];
  for (const [type, title, expected] of variants) {
    assert.equal(pushPreview("team", { type, title }).title, expected);
    assert.doesNotMatch(JSON.stringify(pushPreview("team", { type, title: title + " PRIVATE" })), /PRIVATE/);
  }
});

// Transactional query fixtures exercise the real dispatcher without a DB or Apple.
function matches(row: any, where: any = {}): boolean {
  return Object.entries(where).every(([k, v]: [string, any]) => {
    if (k === "OR") return v.some((part: any) => matches(row, part));
    const a = row?.[k];
    if (v === null || typeof v !== "object") return a === v;
    if (v instanceof Date) return +a === +v;
    return Object.entries(v).every(([op, b]: [string, any]) => {
      if (op === "in") return b.includes(a);
      if (op === "notIn") return !b.includes(a);
      if (op === "gte") return a >= b;
      if (op === "gt") return a > b;
      if (op === "lte") return a <= b;
      if (op === "lt") return a < b;
      return matches(a, { [op]: b });
    });
  });
}
test("dispatch isolates accounts, deduplicates concurrent runs, respects logout and retries safely", async t => {
  // Node 20 has no mock.property; restore environment explicitly.
  const old = { ...process.env };
  const envKeys = ["APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY", "APNS_BUNDLE_ID", "FCM_PROJECT_ID", "FCM_CLIENT_EMAIL", "FCM_WORKLOAD_IDENTITY_PROVIDER"];
  for (const key of envKeys) process.env[key] = "test";
  t.after(() => { for (const key of envKeys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  const now = Date.now();
  const patient = { id: "patient-a", dailyReminderEnabled: true };
  const device: any = { id: "device-a", platform: "ios", token: "aa".repeat(32), enabled: true, registeredAt: new Date(now - 10000), session: { patient, professional: null, expiresAt: new Date(now + 600000) } };
  let liveDevice: any = device;
  let receipts: any[] = [];
  const notification: any = { id: "notification-a", patientId: patient.id, type: "daily_reminder", createdAt: new Date(now - 1000), readAt: null, expiresAt: null, title: "PRIVATE", body: "PRIVATE" };
  let notifications = [notification, { ...notification, id: "other", patientId: "patient-b" }, { ...notification, id: "read", readAt: new Date() }, { ...notification, id: "old", createdAt: new Date(now - 20000) }];
  const patch = (delegate: any, method: string, value: any) => { const original = delegate[method]; delegate[method] = value; t.after(() => { delegate[method] = original; }); };
  patch(prisma.pushDevice, "findMany", async ({ where }: any) => liveDevice && matches(liveDevice, where) ? [liveDevice] : []);
  patch(prisma.pushDevice, "findUnique", async () => liveDevice);
  patch(prisma.pushDevice, "updateMany", async ({ data }: any) => { if (liveDevice) Object.assign(liveDevice, data); return { count: liveDevice ? 1 : 0 }; });
  patch(prisma.patientNotification, "findMany", async ({ where }: any) => notifications.filter(n => matches(n, where)));
  patch(prisma.patientNotification, "findUnique", async ({ where }: any) => notifications.find(n => n.id === where.id));
  patch(prisma.pushReceipt, "findMany", async ({ where }: any) => receipts.filter(r => matches(r, where)));
  patch(prisma.pushReceipt, "findUnique", async ({ where }: any) => receipts.find(r => r.id === where.id));
  patch(prisma.pushReceipt, "upsert", async ({ where, create }: any) => { if (!receipts.some(r => r.id === where.id)) receipts.push({ ...create, status: "pending", attempts: 0, nextAttemptAt: new Date(0), leaseUntil: null, createdAt: new Date() }); });
  patch(prisma.pushReceipt, "updateMany", async ({ where, data }: any) => {
    const rows = receipts.filter(r => matches(r, where));
    for (const row of rows) { const attempts = row.attempts; Object.assign(row, data); if (data.attempts?.increment) row.attempts = attempts + data.attempts.increment; }
    return { count: rows.length };
  });
  patch(prisma.pushReceipt, "deleteMany", async () => ({ count: 0 }));
  const sent: any[] = [];
  const transport = async (payload: any) => { sent.push(payload); return { ok: true, status: 200 }; };
  await Promise.all([dispatchPush(transport), dispatchPush(transport)]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].platform, "ios");
  assert.deepEqual(sent[0].data, { notificationId: notification.id });
  assert(!JSON.stringify(sent[0]).includes("PRIVATE"));
  await dispatchPush(transport);
  assert.equal(sent.length, 1);
  receipts = [];
  liveDevice.session.expiresAt = new Date(now - 1);
  await dispatchPush(transport);
  assert.equal(sent.length, 1);
  liveDevice.session.expiresAt = new Date(now + 600000);
  patient.dailyReminderEnabled = false;
  await dispatchPush(transport);
  assert.equal(sent.length, 1);
  assert.equal(receipts[0].status, "skipped");
  patient.dailyReminderEnabled = true;
  receipts = [];
  await dispatchPush(async () => ({ ok: false, status: 503, reason: "ServiceUnavailable" }));
  assert.equal(receipts[0].status, "pending");
  assert(receipts[0].nextAttemptAt > new Date());
  await dispatchPush(transport);
  assert.equal(sent.length, 1);
  receipts[0].nextAttemptAt = new Date(0);
  await dispatchPush(async () => ({ ok: false, status: 410, reason: "Unregistered" }));
  assert.equal(liveDevice.enabled, false);
  assert.equal(receipts[0].status, "failed");
  receipts = [];
  liveDevice.enabled = true;
  liveDevice.platform = "android";
  liveDevice.token = "AbCdEf:" + "XyZ".repeat(50);
  await dispatchPush(transport);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].platform, "android");
  assert.equal(sent[1].token, liveDevice.token);

  // The sale ID includes a patient ID. Neither that ID nor any private content
  // may leave the server. Both platforms must be able to open the two alerts.
  const pro = { id: "founder", active: true, role: "ceo", notificationPrefs: { chat_mention: false } };
  const sale = {
    id: "ceo_sofia_onboarding:PRIVATE", type: "ceo_sofia_onboarding",
    readAt: null, targetProfessionalId: pro.id, targetRole: null, createdAt: new Date(now - 1000),
    title: "Sofía ha cerrado una venta", body: "PRIVATE · 997 €", actionUrl: "/fisio/paciente/PRIVATE/info",
  };
  const review = { ...sale, id: "ceo-review:review-id", type: "ceo_period_review",
    title: "Revisión semanal disponible", actionUrl: "/fisio/ceo-ia?period=weekly&start=2026-12-21" };
  const team = [sale, review, { ...sale, id: "silenced", type: "chat_mention" },
    { ...sale, id: "someone-else", targetProfessionalId: "other" }, { ...sale, id: "already-read", readAt: new Date() }];
  patch(prisma.teamNotification, "findMany", async ({ where }: any) => team.filter(n => matches(n, where)).map(n => ({ id: n.id })));
  patch(prisma.teamNotification, "findUnique", async ({ where }: any) => team.find(n => n.id === where.id));
  patch(prisma.professional, "findUnique", async ({ where }: any) => ({ ...pro, id: where.id }));
  patch(prisma.pushReceipt, "findFirst", async ({ where }: any) => receipts.find(r => matches({ ...r, device: liveDevice }, where)));
  liveDevice.sessionId = "current-session";
  liveDevice.session = { patient: null, professional: pro, expiresAt: new Date(now + 600000) };
  for (const platform of ["ios", "android"]) {
    liveDevice.platform = platform;
    liveDevice.id = "team-" + platform;
    receipts = [];
    sent.length = 0;
    await dispatchPush(transport);
    await dispatchPush(transport);
    assert.equal(sent.length, 2);
    assert.equal(sent[0].title, "Sofía ha cerrado una venta");
    assert.equal(sent[1].title, "Informe semanal del CEO IA ya disponible");
    for (const [index, msg] of sent.entries()) {
      assert.equal(msg.platform, platform);
      assert.doesNotMatch(JSON.stringify(msg), /PRIVATE|€|ceo-review:|ceo_sofia_onboarding:|\/fisio/);
      const id = msg.data.notificationId;
      assert.match(id, /^[a-zA-Z0-9_-]{1,100}$/);
      assert.equal(await teamPushPath(id, liveDevice.sessionId, pro.id), team[index].actionUrl);
      assert.equal(await teamPushPath(id, "different-session", pro.id), "/fisio");
      assert.equal(await teamPushPath(id, liveDevice.sessionId, "other"), "/fisio");
    }
    const id = sent[0].data.notificationId;
    liveDevice.enabled = false;
    assert.equal(await teamPushPath(id, liveDevice.sessionId, pro.id), "/fisio");
    liveDevice.enabled = true;
    Object.assign(pro.notificationPrefs, { ceo_sofia_onboarding: false });
    assert.equal(await teamPushPath(id, liveDevice.sessionId, pro.id), "/fisio");
    Object.assign(pro.notificationPrefs, { ceo_sofia_onboarding: true });
    receipts = [];
    assert.equal(await teamPushPath(id, liveDevice.sessionId, pro.id), "/fisio");
    assert.equal(await teamPushPath("already-read", liveDevice.sessionId, pro.id), sale.actionUrl);
  }
});
