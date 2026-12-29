import assert from "node:assert/strict";
import { config, defaults, slot, shift, nextWeek, mondayAt, eligible } from "../lib/trial-schedule";
import { madridMinute } from "../lib/trial-reels";
import { availableClip } from "../lib/trial-media";
assert.equal(availableClip("Dominadas · Enlace de kipping"), "dominadas.mov");
assert.equal(availableClip("Clean y jerk"), undefined);
assert.equal(availableClip("Peso muerto"), undefined);
assert.equal(availableClip("Clean y snatch"), undefined);
assert.deepEqual(config("{}"), defaults);
for (const opts of [{ count: 15 }, { mix: [50, 50, 50, 0] }, { times: ["13:00", "13:00"] }, { budget: -1 }]) {
  assert.throws(() => config(JSON.stringify(opts)));
}
assert.equal(nextWeek(new Date("2026-12-29T11:20:00Z")), "2027-01-04");
assert.equal(mondayAt(new Date("2027-01-03T23:15:00Z")), "2027-01-04");
for (const week of ["2027-01-04", "2027-03-22", "2027-07-12", "2027-10-25"]) {
  for (let count = 1; count <= 14; count++) {
    const slots = Array.from({ length: count }, (_, i) =>
      slot(week, i, { ...defaults, count }).toISOString(),
    );
    assert.deepEqual(slots, [...new Set(slots)].sort());
    for (const stamp of slots) {
      const t = madridMinute(stamp);
      assert.ok(t >= week && t < shift(week, 7));
      assert.ok(defaults.times.includes(t.slice(11)));
    }
  }
}
const due = new Date();
const row = {
  phase: "approved",
  due,
  approvedBy: "test",
  approvedAt: due,
  trialVersion: 3,
  video: "final.mp4",
  cover: "final.jpg",
};
const now = due.getTime();
assert.ok(eligible(row, 3, true, now));
for (const patch of [
  { phase: "ready" },
  { approvedAt: null },
  { approvedBy: null },
  { cover: null },
  { video: null },
  { trialVersion: 2 },
]) {
  assert.ok(!eligible({ ...row, ...patch }, 3, true, now));
}
assert.ok(!eligible(row, 3, false, now));
assert.ok(!eligible(row, 3, true, now - 1));
assert.ok(!eligible(row, 3, true, now + 91 * 60000));
console.log("Trial Reels · programación, horarios de Madrid y permisos correctos");
