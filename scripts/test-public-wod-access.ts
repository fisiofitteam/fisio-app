import assert from "node:assert/strict";
import Module from "node:module";
import { accessState, hasPermanentAccess, WOD_PRODUCT } from "../lib/public-wod/access";
const start = new Date("2026-12-03T10:00:00Z"), boundary = new Date("2026-12-10T10:00:00Z");
const base = { createdAt: start, trialStartedAt: start, communityAccessAt: null, paidAccessAt: null };
assert.equal(accessState(base, true, new Date(boundary.getTime() - 1), 7).allowed, true);
assert.equal(accessState(base, true, boundary, 7).allowed, false);
assert.equal(accessState(base, false, boundary).allowed, true);
assert.equal(accessState(base, true, start).allowed, false, "no trial by default");
assert.equal(accessState({ ...base, communityAccessAt: start }, true, new Date("2040-01-01")).allowed, true);
assert.equal(accessState({ ...base, paidAccessAt: start }, true, new Date("2040-01-01")).allowed, true);
let row: any = { id: "profile-qa", ...base, checkoutSessionId: "cs_test_expected", paidSessionId: null, paymentIntentId: null, paymentRevokedAt: null, accessEmail: null };
let updates = 0;
const db = {
  landingConfig: { findUnique: async () => ({ content: JSON.stringify({ enabled: true, communityUrl: "https://chat.whatsapp.com/test", communityKey: "s".repeat(43) }) }) },
  publicWodProfile: {
    findUnique: async ({ where }: any) => where.id === row.id ? row : null,
    updateMany: async ({ where, data }: any) => { if (where.paymentIntentId && where.paymentIntentId !== row.paymentIntentId) return { count: 0 }; Object.assign(row, data); updates++; return { count: 1 }; },
  },
};
let charge = { refunded: false, disputed: false };
let checkoutStatus = "open", expired = 0;
const stripe = { checkout: { sessions: { retrieve: async (id: string) => ({ id, status: checkoutStatus }), expire: async () => { expired++; } } }, paymentIntents: { retrieve: async () => ({ status: "succeeded", latest_charge: charge }) } };
const original = (Module as any)._load;
(Module as any)._load = function (name: string, ...args: any[]) {
  if (name.endsWith("/lib/prisma") || name.endsWith("/lib/prisma.ts")) return { prisma: db };
  if (name.endsWith("/lib/stripe") || name.endsWith("/lib/stripe.ts")) return { stripe };
  return original.call(this, name, ...args);
};
async function main() {
  const { getWodAccessConfig, validCommunityKey } = await import("../lib/public-wod/access-server");
  assert(validCommunityKey("s".repeat(43), (await getWodAccessConfig()).communityKey));
  assert(!validCommunityKey("wrong", "s".repeat(43)));
  assert(!validCommunityKey("", ""));
  const { fulfillWodPayment, revokeWodPayment, isPaidWodSession, closeOpenWodCheckout } = await import("../lib/public-wod/payments");
  await closeOpenWodCheckout({}); assert.equal(expired, 0);
  await closeOpenWodCheckout({ checkoutSessionId: "cs_test_expected" }); assert.equal(expired, 1);
  checkoutStatus = "complete"; await closeOpenWodCheckout({ checkoutSessionId: "cs_test_expected" }); assert.equal(expired, 1);
  const session: any = { id: "cs_test_expected", metadata: { productType: WOD_PRODUCT, profileId: row.id }, client_reference_id: row.id, mode: "payment", status: "complete", payment_status: "paid", currency: "eur", amount_total: 2700, payment_intent: "pi_test_expected", customer_details: { email: "QA@EXAMPLE.TEST" } };
  assert(!isPaidWodSession(session, "someone-else"));
  for (const patch of [{ amount_total: 1 }, { amount_total: 0 }, { currency: "usd" }, { payment_status: "unpaid" }, { status: "open" }, { mode: "subscription" }, { client_reference_id: "someone-else" }, { metadata: { productType: "sale", profileId: row.id } }]) {
    assert.equal(await fulfillWodPayment({ ...session, ...patch }), false); assert.equal(updates, 0);
  }
  assert.equal(await fulfillWodPayment({ ...session, id: "cs_test_other" }), false);
  assert.equal(await fulfillWodPayment(session), true);
  const paidAt = row.paidAccessAt;
  assert(hasPermanentAccess(row)); assert.equal(row.accessEmail, "qa@example.test");
  assert.equal(await fulfillWodPayment(session), true); assert.equal(row.paidAccessAt, paidAt, "duplicate webhook preserves grant timestamp");
  await revokeWodPayment("pi_unrelated"); assert(hasPermanentAccess(row));
  await revokeWodPayment("pi_test_expected"); assert(!hasPermanentAccess(row));
  assert.equal(await fulfillWodPayment(session), false, "old checkout webhook cannot undo refund");
  row.communityAccessAt = start; assert(hasPermanentAccess(row), "independent community grant survives refund");
  row.checkoutSessionId = "cs_test_second";
  charge = { refunded: true, disputed: false };
  assert.equal(await fulfillWodPayment({ ...session, id: "cs_test_second", payment_intent: "pi_test_second" }), false);
  charge = { refunded: false, disputed: true };
  assert.equal(await fulfillWodPayment({ ...session, id: "cs_test_second", payment_intent: "pi_test_second" }), false);
  charge = { refunded: false, disputed: false };
  assert.equal(await fulfillWodPayment({ ...session, id: "cs_test_second", payment_intent: "pi_test_second" }), true);
  assert(row.paidAccessAt); assert.equal(row.paymentRevokedAt, null);
  console.log("PASS: exact 7-day boundary, permanent community/purchase access, private code validation, server-verified payment amount/currency/owner/state, unrelated sessions, idempotency, refunds/disputes, replay protection and independent free access.");
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { (Module as any)._load = original; });
