import assert from "node:assert/strict";
import { contentMetrics, metricPeriod } from "../lib/content-metrics-summary";

type Piece = Parameters<typeof contentMetrics>[0][number];
const now = new Date("2026-12-31T23:15:00Z");
const january = metricPeriod("month", undefined, undefined, now);
assert.equal(january.start, Date.parse("2027-01-01"));
assert.equal(january.end, Date.parse("2027-01-31"));
assert.equal(january.previous, Date.parse("2026-12-01"));
const march = metricPeriod("month", undefined, undefined, new Date("2027-03-15"));
assert.equal(march.previous, Date.parse("2027-02-01"));
const lastThree = metricPeriod("quarter", undefined, undefined, new Date("2027-03-31"));
assert.equal(lastThree.start, Date.parse("2027-01-01"));
assert.equal(lastThree.end, Date.parse("2027-03-31"));
const week = metricPeriod("week", undefined, undefined, new Date("2027-03-28T22:30:00Z"));
assert.equal(week.start, Date.parse("2027-03-29"));
assert.equal(week.end, Date.parse("2027-04-04"));
assert.equal(metricPeriod("custom", "2027-02-30", "2027-03-01").range, "month");
assert.equal(metricPeriod("custom", "2027-03-01", "2027-02-01").range, "month");

function piece(id: string, dayOfWeek: number, patch: Partial<Piece> = {}): Piece {
  return {
    id,
    dayOfWeek,
    hook: id,
    format: "reel",
    status: "published",
    week: {
      id: "w53",
      startDate: new Date("2026-12-28"),
      year: 2026,
      weekNumber: 53,
      centralTheme: "Gimnásticos",
      bodyZone: "hombro",
      weekType: "educativa",
      kpiName: "DMs",
      kpiTarget: 1,
    },
    metricsReach: 100,
    metricsSaves: 10,
    metricsComments: 0,
    metricsShares: null,
    metricsDmKeyword: null,
    metricsConversions: null,
    ...patch,
  };
}

const sample = [
  piece("dec", 4, { metricsReach: 1000, metricsDmKeyword: 230, format: "carousel" }),
  piece("first", 5, { metricsDmKeyword: 0 }),
  piece("second", 6, { metricsDmKeyword: 3 }),
  piece("pending", 7, { metricsReach: null, metricsSaves: null }),
  piece("draft", 5, { metricsConversions: 12, status: "edited" }),
];
const report = contentMetrics(sample, january);
assert.equal(report.piecesCount, 3);
assert.equal(report.formatRows.length, 1);
assert.equal(report.formatRows[0].count, 3);
assert.equal(report.formatRows[0].avgReach, 100);
assert.equal(report.formatRows[0].avgDmKeyword, 1.5);
assert.equal(report.formatRows[0].avgComments, 0);
assert.equal(report.formatRows[0].avgConversions, null);
assert.equal(report.zoneRows[0].totalConversions, null);
assert.equal(report.zoneRows[0].totalDmKeyword, 3);
assert.equal(report.totals.reach, 200);
assert.equal(report.totals.comments, 0);
assert.equal(report.totals.conversions, null);
assert.equal(report.coverage.conversions, 0);
assert.equal(report.coverage.dmKeyword, 2);
assert.equal(report.deltas.dmKeyword, null);
assert.equal(report.deltas.reach, null);
assert.deepEqual(
  report.topHooks.map((h) => h.pieceId),
  ["second", "first"],
);
assert.equal(report.weeklyComparison[0].kpiActual, 3);
assert.equal(report.weeklyComparison[0].kpiStatus, "unknown");

const oneDay = contentMetrics(sample, metricPeriod("custom", "2027-01-01", "2027-01-01"));
assert.equal(oneDay.piecesCount, 1);
assert.equal(oneDay.totals.dmKeyword, 0);
assert.equal(oneDay.deltas.dmKeyword, -100);
assert.equal(oneDay.deltas.reach, -90);
const empty = contentMetrics(sample, metricPeriod("custom", "2027-04-01", "2027-04-01"));
assert.equal(empty.piecesCount, 0);
assert.equal(empty.totals.reach, null);
assert.equal(empty.topHooks.length, 0);
assert.equal(empty.weeklyComparison.length, 0);
const completedWeek = [piece("goal", 2, { metricsDmKeyword: 1 })];
const active = metricPeriod("week", undefined, undefined, now);
assert.equal(contentMetrics(completedWeek, active).weeklyComparison[0].kpiStatus, "met");
assert.equal(contentMetrics(completedWeek, active, true).weeklyComparison[0].kpiStatus, "unknown");
console.log("Content metrics OK");

import { postCounters } from "../lib/meta";
assert.deepEqual(
  postCounters({
    comments_count: 0,
    insights: {
      data: [
        { name: "shares", values: [{ value: null }] },
        { name: "reach", total_value: { value: 300 } },
        { name: "saved", values: [{ value: 0 }] },
      ],
    },
  }),
  { likes: undefined, comments: 0, reach: 300, shares: undefined, saved: 0 },
);
