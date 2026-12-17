import assert from "node:assert/strict";
import { computeDeloadState, type DeloadPatient } from "../lib/deload-week";
import { todayForPatient } from "../lib/patient-dates";

const date = (d: number) => new Date(Date.UTC(2026, 2, 1 + d));
const patient: DeloadPatient = {
  programType: "CONSOLIDA", deloadRecupera: false, onboardingStatus: "active",
  subscriptionStartDate: date(0), programStartDate: null, programEndDate: null,
  renewals: [], programPauses: [],
};
const state = (d: number, patch: Partial<DeloadPatient> = {}) =>
  computeDeloadState({ ...patient, ...patch }, date(d));
const period = (start: number, end: number, programType = "CONSOLIDA", status = "active") => ({
  startDate: date(start), endDate: date(end), programType, status, isReservation: false,
});
const pause = (from: number, until: number, status = "ended", realEnd?: number) => ({
  startDate: date(from), endDate: date(until), status,
  actualEndDate: realEnd === undefined ? null : date(realEnd),
});

assert.equal(computeDeloadState(null, date(21)).active, false);
assert.equal(state(-1).week, null);
assert.equal(state(0).week, 1);
for (const d of [21, 49, 77]) {
  assert.equal(state(d - 1).active, false);
  assert.equal(state(d).active, true);
  assert.equal(state(d + 6).active, true);
  assert.equal(state(d + 7).active, false);
}
assert.equal(state(21, { programType: "RECUPERA" }).enabled, false);
assert.equal(state(21, { programType: "RECUPERA", deloadRecupera: true }).active, true);
assert.equal(state(21, { programType: "ADVANCE", deloadRecupera: true }).active, false);
for (const onboardingStatus of ["paused", "finished", "pending_assignment"]) {
  assert.equal(state(21, { onboardingStatus }).active, false);
}
assert.equal(state(21, { subscriptionStartDate: null }).active, false);
assert.equal(state(21, { subscriptionStartDate: null, programStartDate: date(0) }).active, true);
assert.equal(state(21, { programEndDate: date(21) }).active, false);

const programPauses = [
  pause(-20, -14), pause(-5, 2), pause(1, 4), pause(8, 24, "ended", 10),
  pause(12, 31, "cancelled"), pause(28, 38, "active"), pause(70, 77, "scheduled"),
];
assert.equal(state(26, { programPauses }).week, 3);
assert.equal(state(27, { programPauses }).active, true);
assert.equal(state(28, { programPauses }).active, false);
assert.equal(state(37, { programPauses }).week, 4);
assert.equal(state(38, { programPauses }).active, true);
assert.equal(state(44, { programPauses }).week, 5);

const renewals = [
  period(0, 60), period(-50, 0, "RECUPERA", "finished"), period(60, 120, "RECUPERA", "scheduled"),
];
assert.equal(state(21, { renewals, subscriptionStartDate: date(-50), programPauses: [pause(-10, -5)] }).active, true);
assert.equal(state(21, { renewals: [period(0, 60, "RECUPERA")] }).active, false);
assert.equal(state(21, { renewals: [period(0, 20)] }).active, false);
assert.equal(state(21, { renewals: [{ ...period(0, 60), isReservation: true }] }).active, false);
for (const status of ["scheduled", "reserved", "assessment_only", "finished", "lost"]) {
  assert.equal(state(21, { renewals: [period(0, 60, "CONSOLIDA", status)] }).active, false);
}
assert.equal(state(21, { renewals: [period(0, 14, "CONSOLIDA", "finished"), period(14, 70)] }).week, 4);
assert.equal(state(21, { renewals: [period(0, 10, "CONSOLIDA", "finished"), period(14, 70)] }).week, 2);

const instant = new Date("2026-03-21T23:30:00Z");
assert.equal(computeDeloadState(patient, todayForPatient("Europe/Madrid", instant)).active, true);
assert.equal(computeDeloadState(patient, todayForPatient("America/Bogota", instant)).active, false);
console.log("Deload weeks passed: program stages, pauses, opt-in and local dates.");
