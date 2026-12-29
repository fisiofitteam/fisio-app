import assert from "node:assert/strict";
import {
  aggregate,
  alternative,
  blankTrial,
  defaultCTA,
  dueAt,
  followsPerThousand,
  fromMadrid,
  igKey,
  legacyCTA,
  localDay,
  madridMinute,
  nextCut,
  pilot,
  rates,
  suggestion,
  type Trial,
} from "../lib/trial-reels";
import { trialInput, storeVariant } from "../lib/trial-store";
import { timeline, motionPlan } from "../lib/trial-motion";
assert.equal(pilot.length, 8);
assert.equal(defaultCTA, "Sígueme para aprender a gestionar el dolor y las lesiones en CrossFit.");
assert.equal(blankTrial().cta, defaultCTA);
assert.equal(new Set(pilot.map((r) => r.code)).size, 8);
assert.equal(pilot.filter((r) => r.v.repeat).length, 2);
for (const { v, code } of pilot) {
  assert.equal(v.cta, defaultCTA);
  assert.deepEqual(trialInput.parse(v), v);
  assert.equal(storeVariant(v).planned, v.planned);
  if (!v.repeat) {
    const plan = motionPlan(v.visual);
    assert.equal(plan.length, v.scenes.length + 1);
    const shots = timeline({ ...v, code }, "board", 0, 1, plan).shots;
    assert.equal(shots[0].style, plan[0]);
    assert.equal(shots[0].text, v.hook);
    assert.equal(shots[shots.length - 1].text, v.cta);
    assert.ok(shots.length > 2);
  }
}
assert.equal(igKey("https://www.instagram.com/reel/Ab_c-d/?igsh=x"), "slug:Ab_c-d");
assert.equal(igKey("https://instagram.com/fisiofitcross/reels/zzxxx/"), "slug:zzxxx");
assert.equal(igKey("https://fakeinstagram.com/reel/Ab_c-d/"), "");
assert.equal(igKey("12345678901234567"), "id:12345678901234567");
assert.equal(fromMadrid("2027-01-30T09:30"), "2027-01-30T08:30:00.000Z");
assert.equal(fromMadrid("2027-03-28T02:25"), "");
assert.equal(madridMinute("2027-06-01T22:15:00Z"), "2027-06-02T00:15");
assert.equal(localDay(new Date("2027-01-01T23:30:00Z")), "2027-01-02");
const t: Trial = {
  ...blankTrial(),
  theme: "Prueba",
  status: "Publicado",
  published: "2020-01-01T23:30:00.000Z",
  hook: "Apertura",
  id: "a",
  code: "A",
  batch: "1",
  version: 1,
  mediaId: null,
  captures: {},
  minutes: 15,
  m: { views: 0, retention: null, reach: 1000, qualified: 2, visits: 20 },
};
assert.equal(nextCut(t)?.h, 72);
assert.equal(followsPerThousand({ ...t, m: { follows: 5, reach72: 400, reach: 3000 } }), 12.5);
assert.equal(followsPerThousand({ ...t, m: { follows: 0, reach72: 640 } }), 0);
assert.equal(followsPerThousand({ ...t, m: { follows: 2, reach: 3000 } }), null);
assert.equal(followsPerThousand({ ...t, m: { reach72: 500 } }), null);
assert.equal(followsPerThousand({ ...t, m: { follows: null, reach72: 500 } }), null);
assert.equal(followsPerThousand({ ...t, m: { follows: 0, reach72: 0 } }), null);
assert.equal(followsPerThousand({ ...t, m: { follows: 101, reach72: 100 } }), null);
const atAge = (h: number) => ({
  ...t,
  published: new Date(Date.now() - h * 3600000).toISOString(),
  m: { follows: 5, reach72: 400 },
});
assert.equal(trialInput.safeParse(atAge(71)).success, false);
assert.equal(trialInput.safeParse(atAge(73)).success, true);
assert.equal(trialInput.safeParse({ ...atAge(73), m: { reach: 400 } }).success, false);
assert.equal(storeVariant(t).planned, "2020-01-02");
assert.equal(suggestion(t, dueAt(t.published, 24)), "Esperar 7 días");
assert.equal(suggestion(t, dueAt(t.published, 168)), "Probar otro gancho");
assert.deepEqual(rates(t), { leads: 2, visits: 20, hourly: 8 });
const repeat = { ...t, repeat: true };
const empty = { ...t, minutes: null, m: {} };
assert.deepEqual(rates(empty), { leads: null, visits: null, hourly: null });
assert.equal(aggregate([t, repeat]).leads, 2);
assert.equal(aggregate([t], dueAt(t.published, 167)).count, 0);
assert.equal(aggregate([t], dueAt(t.published, 168)).count, 1);
assert.equal(aggregate([t], dueAt(t.published, 168)).closed, 0);
assert.equal(aggregate([t], dueAt(t.published, 504)).closed, 1);
assert.equal(aggregate([t, empty]).leads, null);
assert.equal(aggregate([t, { ...t, m: { qualified: 0, reach: 3000 } }]).leads, 0.5);
assert.deepEqual(alternative(t, {}).m, {});
assert.equal(alternative(t, {}).published, "");
const old = { ...t, cta: legacyCTA };
assert.equal(alternative(old, {}, true).cta, defaultCTA);
assert.equal(alternative(old, { cta: " " }).cta, defaultCTA);
assert.equal(
  alternative(old, { cta: "Sígueme para aprender a adaptar tu WOD." }).cta,
  "Sígueme para aprender a adaptar tu WOD.",
);
assert.equal(alternative({ ...old, cta: "Cierre propio" }, {}).cta, "Cierre propio");
assert.equal(old.cta, legacyCTA);
assert.equal(trialInput.safeParse(t).success, true);
for (const bad of [
  { m: { dms: 0, qualified: 1 } },
  { minutes: -2 },
  { instagram: "123" },
  { m: { retention: 101 } },
  { m: { reach: 0, cold: 2 } },
  { m: { views: 0.1 } },
  { published: "" },
  { published: new Date().toISOString() },
])
  assert.equal(trialInput.safeParse({ ...t, ...bad }).success, false);
console.log("Trial Reels OK. Fechas, pilotos, vídeo, guardado y comparación.");
