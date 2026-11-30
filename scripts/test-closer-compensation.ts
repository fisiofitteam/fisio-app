import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { prisma } from "../lib/prisma";
import { getCloserCallBonus, parseCallBonus } from "../lib/closer-call-compensation";
import { computeMonthlySalary, DEFAULT_COMPENSATION } from "../lib/compensation";

// No database or external service is used. Exercise real salary/sales helpers
// against fixtures, applying their query filters to catch attribution regressions.
const start = new Date("2026-11-01T00:00:00Z");
const end = new Date("2026-12-01T00:00:00Z");
const now = new Date("2026-11-30T12:00:00Z");
const config = { callBlockAmount: 50, callsPerBlock: 10, callBonusStartMonth: "2026-11" };
function patch(t: TestContext, delegate: any, method: string, handler: (...args: any[]) => any) {
  const original = delegate[method]; delegate[method] = handler;
  t.after(() => { delegate[method] = original; });
}
function matches(row: any, where: any): boolean {
  return Object.entries(where ?? {}).every(([key, value]: [string, any]) => {
    if (key === "AND") return value.every((v: any) => matches(row, v));
    if (key === "OR") return value.some((v: any) => matches(row, v));
    if (key === "NOT") return !matches(row, value);
    const actual = row?.[key];
    if (value === null || typeof value !== "object") return actual === value;
    if (value instanceof Date) return +actual === +value;
    return Object.entries(value).every(([op, expected]: [string, any]) => {
      if (op === "in") return expected.includes(actual);
      if (op === "gte") return actual >= expected;
      if (op === "lte") return actual <= expected;
      if (op === "lt") return actual < expected;
      if (op === "startsWith") return typeof actual === "string" && actual.startsWith(expected);
      return matches(actual, { [op]: expected });
    });
  });
}
const lead = (overrides: any = {}) => ({
  id: "call", closerId: "sofia", status: "lost", callScheduledAt: start,
  inFollowUp: false, convertedPatientId: null, aiSummary: null, ...overrides,
});
test("validate call compensation without accepting invalid blocks or dates", () => {
  assert.deepEqual(parseCallBonus({}), { callBlockAmount: 0, callsPerBlock: 0, callBonusStartMonth: null });
  assert.deepEqual(parseCallBonus({ ...config, callBlockAmount: "50.25", callsPerBlock: "10" }), { ...config, callBlockAmount: 50.25 });
  for (const invalid of [
    { callBlockAmount: -1 }, { callBlockAmount: "NaN" }, { callBlockAmount: Infinity },
    { callsPerBlock: 0 }, { callsPerBlock: -1 }, { callsPerBlock: 1.5 },
    { callBonusStartMonth: "2026-13" }, { callBonusStartMonth: null },
  ]) assert.throws(() => parseCallBonus({ ...config, ...invalid }));
});
test("complete monthly blocks at 9/10/21 calls, exact cents, no carryover", async t => {
  let count = 9;
  patch(t, prisma.lead, "count", async () => count);
  assert.equal((await getCloserCallBonus("sofia", config, start, end, now)).amount, 0);
  count = 10;
  assert.equal((await getCloserCallBonus("sofia", config, start, end, now)).amount, 50);
  count = 21;
  assert.deepEqual(await getCloserCallBonus("sofia", { ...config, callBlockAmount: 50.25 }, start, end, now), {
    eligibleCalls: 21, completedBlocks: 2, remainingCalls: 1, amount: 100.5, applicable: true,
  });
  count = 0;
  assert.equal((await getCloserCallBonus("sofia", config, end, new Date("2027-01-01"), new Date("2026-12-31"))).amount, 0);
});
test("no bonus before start month, for disabled conditions, or future months", async t => {
  patch(t, prisma.lead, "count", async () => { throw new Error("Must not read calls"); });
  for (const c of [DEFAULT_COMPENSATION, { ...config, callBonusStartMonth: "2026-12" }, { ...config, callBonusStartMonth: null }]) {
    assert.equal((await getCloserCallBonus("sofia", c, start, end, now)).amount, 0);
  }
  assert.equal((await getCloserCallBonus("sofia", config, end, new Date("2027-01-01"), now)).amount, 0);
});
test("own attended pipeline calls use appointment month and exclude no-shows, cancelled, test and payment placeholders", async t => {
  const rows = [
    lead(), lead({ status: "won", decidedAt: end }), lead({ status: "reserved" }),
    lead({ status: "scheduled", inFollowUp: true }),
    lead({ closerId: "other" }), lead({ status: "no_show", inFollowUp: true }),
    lead({ status: "cancelled", inFollowUp: true }), lead({ status: "scheduled" }),
    lead({ callScheduledAt: new Date(+start - 1) }), lead({ callScheduledAt: end }),
    lead({ callScheduledAt: new Date(+now + 1) }),
    lead({ convertedPatientId: "ghost", convertedPatient: { isTest: true } }),
    lead({ aiSummary: "Alta manual con link de pago Stripe (Demo)" }),
  ];
  patch(t, prisma.lead, "count", async ({ where }: any) => rows.filter(row => matches(row, where)).length);
  assert.equal((await getCloserCallBonus("sofia", { ...config, callsPerBlock: 2 }, start, end, now)).amount, 100);
});
test("salary adds own call blocks and own sales to physio pay; earned call bonus is not reduced for leave", async t => {
  patch(t, prisma.compensation, "findUnique", async () => ({
    ...DEFAULT_COMPENSATION, ...config, callBonusStartMonth: "2025-11", perActivePatient: 45, renewalOwnPct: 10, newSaleCommissionPct: 10,
  }));
  patch(t, prisma.patient, "count", async () => 15);
  patch(t, prisma.subscriptionRenewal, "findMany", async () => []);
  patch(t, prisma.professionalLeave, "findMany", async () => [{ startDate: new Date("2025-11-01"), endDate: new Date("2025-11-05") }]);
  patch(t, prisma.payrollAdjustment, "findMany", async () => []);
  patch(t, prisma.lead, "count", async ({ where }: any) => { assert.equal(where.closerId, "sofia"); return 21; });
  const saleLead = (closerId: string, amount: number) => lead({
    id: closerId, closerId, status: "won", decidedAt: new Date("2025-11-15"),
    convertedPatient: { id: closerId, fullName: "Synthetic", programType: "RECUPERA", subscriptions: [], renewals: [{ amountPaid: amount, notes: null }] },
  });
  patch(t, prisma.lead, "findMany", async ({ where }: any) => [saleLead("sofia", 1000), saleLead("other", 9000)].filter(row => matches(row, where)));
  const result = await computeMonthlySalary("sofia", 2025, 10);
  assert.equal(result.breakdown.patients, 675);
  assert.equal(result.breakdown.newSales, 100);
  assert.equal(result.newSaleCount, 1);
  assert.equal(result.breakdown.calls, 100);
  assert.equal(result.grossTotal, 875);
  assert.equal(result.breakdown.vacation, -(775 / 30 * 5));
  assert.equal(result.total, 875 - 775 / 30 * 5);
});
