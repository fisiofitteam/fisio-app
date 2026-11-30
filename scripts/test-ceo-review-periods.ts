import assert from "node:assert/strict";
import { automaticReviewsDue, latestClosedPeriod, periodFromKey, periodFromStart, reviewKey, reviewWindow } from "../lib/ceo-review-periods";
import { calendarEvidence } from "../lib/ceo-agents/review-evidence";
import { allFacts, scopeEvidence, type Evidence } from "../lib/ceo-agents/contract";
const weekly = latestClosedPeriod("weekly", new Date("2026-11-30T07:00:00Z"));
assert.equal(weekly.startDay, "2026-11-23"); assert.equal(weekly.endDay, "2026-11-29");
assert.equal(weekly.availableAt, "2026-11-30T07:00:00.000Z");
assert.equal(automaticReviewsDue(new Date("2026-11-30T06:59:00Z")).length, 0);
assert.equal(automaticReviewsDue(new Date("2026-11-30T07:00:00Z")).length, 1);
assert.deepEqual(automaticReviewsDue(new Date("2026-12-01T07:01:00Z")).map(p => p.kind), ["weekly", "monthly"]);
const month = latestClosedPeriod("monthly", new Date("2026-11-30T23:30:00Z"));
assert.equal(month.startDay, "2026-11-01"); assert.equal(month.endDay, "2026-11-30");
assert.equal(month.previousStartDay, "2026-10-01");
assert.equal(reviewWindow(month).start.toISOString(), "2026-10-31T23:00:00.000Z");
assert.equal(reviewWindow(month).end.toISOString(), "2026-11-30T22:59:59.999Z");
const q = latestClosedPeriod("quarterly", new Date("2027-01-01T08:00:00Z"));
assert.equal(q.startDay, "2026-10-01"); assert.equal(q.endDay, "2026-12-31"); assert.equal(q.previousStartDay, "2026-07-01");
assert.deepEqual(automaticReviewsDue(new Date("2027-01-01T08:00:00Z")).map(p => p.kind), ["weekly", "monthly", "quarterly"]);
assert.equal(periodFromStart("monthly", "2028-02-01").endDay, "2028-02-29");
assert.equal(periodFromStart("monthly", "2027-02-01").endDay, "2027-02-28");
for (const [start, hours] of [["2026-03-23", 167], ["2026-10-19", 169]] as const) {
  const p = periodFromStart("weekly", start), w = reviewWindow(p);
  assert.equal((w.end.getTime() + 1 - w.start.getTime()) / 3600000, hours);
  assert.equal(new Date(p.availableAt).toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" }), "08");
}
assert.throws(() => periodFromStart("weekly", "2026-11-24"));
assert.throws(() => periodFromStart("quarterly", "2026-11-01"));
assert.throws(() => periodFromStart("monthly", "2026-02-30"));
assert.equal(periodFromKey("review:weekly:2026-11-23:ceo")?.startDay, weekly.startDay);
assert.equal(periodFromKey("arbitrary:weekly:2026-11-23:ceo"), null);
assert.equal(reviewKey(weekly), "review:weekly:2026-11-23");
const f = { label: "Cobrado", value: 100000, unit: "EUR_cents" as const, quality: "confirmed" as const, period: "closed", asOf: null, definition: "" };
const evidence: Evidence = { version: 1, tools: {
  finance: { facts: [{ ...f, key: "income30" }, { ...f, key: "previous_income30", value: 80000 }], limitations: [] },
  banking: { facts: [{ ...f, key: "cash", period: "Saldo actual" }], limitations: [] },
  objectives: { facts: [{ ...f, key: "target_income30", value: 900000 }, { ...f, key: "deviation_income30", value: -800000 }, { ...f, key: "target_cash" }], limitations: [] },
} };
const result = calendarEvidence(evidence, month), facts = allFacts(result);
assert.equal(facts.find(f => f.key === "periodIncome")?.value, 100000);
assert.equal(facts.find(f => f.key === "deviation_periodIncome")?.value, 20000);
assert(!facts.some(f => f.key === "target_income30" || f.key === "deviation_income30"));
assert.equal(facts.find(f => f.key === "cash")?.period, "Saldo actual");
assert.equal(allFacts(evidence)[0].key, "income30", "must not mutate shared evidence");
assert.equal(scopeEvidence(result, "cfo").review?.startDay, "2026-11-01");
assert(!allFacts(scopeEvidence(result, "cso")).some(f => f.key === "periodIncome"));
console.log("CEO review calendar: natural periods, Madrid DST, leap years, due gates, comparisons and scope passed.");
