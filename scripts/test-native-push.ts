import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, verify } from "node:crypto";
import { prisma } from "../lib/prisma";
import { dispatchPush } from "../lib/push-dispatch";
import { signApnsJwt } from "../lib/apns";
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
  assert.equal(safePushPath("/fisio/soporte?id=123", "/fisio"), "/fisio/soporte?id=123");
  for (const path of ["https://evil.test", "//evil.test", "/\\evil.test", "/fisio/%5cevil", "/fisio/%", "/fisio/../../paciente/other", "/paciente/other"]) assert.equal(safePushPath(path, "/fisio"), "/fisio");
  assert.equal(deliveryRetry(400, 1), null);
  assert.equal(deliveryRetry(410, 1), null);
  assert.equal(deliveryRetry(503, 5), null);
  assert(deliveryRetry(429, 1)! > 0);
  assert(deliveryRetry(undefined, 1)! > 0);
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
  for (const key of ["APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY", "APNS_BUNDLE_ID"]) process.env[key] = "test";
  t.after(() => { for (const key of ["APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY", "APNS_BUNDLE_ID"]) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  const now = Date.now();
  const patient = { id: "patient-a", dailyReminderEnabled: true };
  const device: any = { id: "device-a", token: "aa".repeat(32), enabled: true, registeredAt: new Date(now - 10000), session: { patient, professional: null, expiresAt: new Date(now + 600000) } };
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
});
