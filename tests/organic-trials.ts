import assert from "node:assert/strict";
import {
  type Experiment,
  type Cut,
  rate,
  organicReservations,
  verdict,
  timetable,
  cleanTrial,
  retainPreviews,
  currentPiece,
  hour,
} from "../lib/organic-trials";
import { madridMinute } from "../lib/trial-reels";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
const plan = timetable("2027-01-04", "20:00", 2)!;
assert.deepEqual(plan.due.map(madridMinute), ["2027-01-03T11:00", "2027-01-03T12:00"]);
assert.equal(timetable("2027-03-28", "02:45", 2), null);
assert.equal(timetable("2027-01-04", "20:00", 4), null);
const piece = {
  format: "reel",
  status: "recorded",
  week: { startDate: new Date("2027-01-04") },
  dayOfWeek: 1,
  igMediaId: null,
  assignedCaseId: null,
  consentSigned: false,
};
assert.ok(currentPiece(piece, plan.shareAt));
for (const update of [
  { status: "published" },
  { format: "story" },
  { igMediaId: "101" },
  { dayOfWeek: 2 },
  { assignedCaseId: "c" },
])
  assert.equal(currentPiece({ ...piece, ...update }, plan.shareAt), false);
const cut = (i: number, leads: number | null, reach: number): Cut => ({
  name: "AB"[i],
  style: "Otro",
  video: "test",
  cover: "",
  phase: "posted",
  media: String(i + 1),
  due: plan.due[i],
  gate: "hidden",
  container: "hidden",
  posted: plan.due[i],
  measured: new Date(Date.parse(plan.due[i]) + 24 * hour).toISOString(),
  url: "https://instagram.com/reel/12345/",
  sample: {
    leads,
    reach,
    comments: 40,
    shares: null,
    follows: null,
    saves: null,
    views: 8000,
    permalink: null,
  },
});
const data: Experiment = {
  keyword: "RECUPERA",
  caption: "",
  ai: false,
  goal: "leads",
  cuts: [cut(0, 4, 500), cut(1, 7, 2000)],
};
const originals = {
  ...data,
  cuts: data.cuts.map((c, i) => ({ ...c, video: "source" + i, preview: "copy" + i })),
};
const revised = retainPreviews(
  {
    ...data,
    cuts: [
      { ...originals.cuts[1], cover: "new.jpg", preview: "wrong.mp4" },
      { ...originals.cuts[0], video: "changed.mp4" },
    ],
  },
  originals,
);
assert.equal(revised.cuts[0].video, "source1");
assert.equal(revised.cuts[0].preview, "copy1");
assert.equal(revised.cuts[1].preview, undefined);
assert.equal(cleanTrial(originals).cuts[0].preview, "copy0");
assert.equal(rate(data.cuts[0], "leads"), 8);
assert.equal(verdict(data).version, "A");
assert.ok(!JSON.stringify(cleanTrial(data)).includes("hidden"));
assert.deepEqual(
  organicReservations({ ...data, shared: "A" }).map((c) => c.mediaId),
  ["2"],
);
assert.equal(verdict({ ...data, goal: "follows" }).version, null);
for (const other of [
  cut(1, 8, 1000),
  cut(1, 30, 90),
  cut(1, null, 1000),
  { ...cut(1, 1, 1000), measured: plan.shareAt.toISOString() },
])
  assert.equal(verdict({ ...data, cuts: [data.cuts[0], other] }).version, null);
process.env.FISIO_DEV_BYPASS = "false";
for (const [path, method, ok] of [
  ["/api/cron/organic-trials", "GET", true],
  ["/api/cron/organic-trials", "POST", false],
  ["/api/integrations/organic-media", "HEAD", true],
  ["/api/integrations/organic-media", "GET", true],
  ["/api/integrations/organic-media", "POST", false],
  ["/api/fisio/contenido/organic", "GET", false],
] as const) {
  const r = middleware(new NextRequest("https://app.fisiofitteam.com" + path, { method }));
  assert.equal(r.headers.get("x-middleware-next") === "1", ok);
}
console.log("Calendario, permisos, muestras y tasas por alcance OK");
