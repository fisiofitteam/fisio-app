import assert from "node:assert/strict";
import { blankTrial, type TrialsMetrics } from "../lib/trial-reels";

// node --import tsx tests/trial-signals.ts
async function test() {
  const start = Date.parse("2026-04-04T10:00:00Z");
  const day = 86400000;
  const t = (n: number) => new Date(start + n * day);
  let now = t(7).getTime() - 1;
  Date.now = () => now;
  const mediaId = "18880000000000001";
  const trial = (code: string, m: TrialsMetrics = {}) => ({
    id: code,
    code,
    mediaId: code === "D1" ? mediaId : null,
    published: t(0),
    status: "Publicado",
    version: 1,
    payload: JSON.stringify({
      ...blankTrial(),
      m,
      hook: "Prueba",
      status: "Publicado",
      published: t(0).toISOString(),
    }),
    captures: JSON.stringify({ views: t(1).toISOString() }),
  });
  const rows = [
    trial("D1"),
    trial("D2"),
    trial("D3", { dms: null, qualified: 0, booked: null, calls: 0, sales: 9 }),
    trial("D4", { dms: 0, booked: 0 }),
    trial("D5"),
    trial("D6"),
  ];
  const values = (i: number) => JSON.parse(rows[i].payload).m;
  const label = (name: string, day: number) => ({ name, addedAt: t(day) });
  const contact = (
    igUserId: string | null,
    leadId: string | null,
    code = "D1",
    extra: ReturnType<typeof label>[] = [],
  ) => ({
    externalCreatedAt: t(1),
    lastMessageAt: t(5),
    igUserId,
    leadId,
    labels: [label("TRIAL:" + code, 2), ...extra],
  });
  const contacts = [
    contact("a", "lead1", "D1", [label("TRIAL:" + mediaId, 3), label("CONSULTA CUALIFICADA", 4)]),
    contact("a", "lead1", mediaId, [label("Interesado", 6)]),
    contact("b", "lead2", mediaId, [
      label("Interesado", 1),
      label("No interesado", 3),
      label("Agendó llamada", 8),
    ]),
    contact("c", null, "D1", [label("Agendó llamada", 7)]),
    contact("d", "lead3", "D1", [label("Interesado", 2)]),
    contact("e", "lead4", "D1", [label("Interesado", 3)]),
    contact("f", null, "D1", [label("TRIAL:D2", 3)]),
    contact("g", "ambiguous"),
    contact("g", null, "D2"),
    contact("h", "same"),
    contact("i", "same", "D2"),
    contact("j", "unknown", "D1", [label("TRIAL:desconocido", 4)]),
    contact("k", null, "D10"),
    contact(null, null),
    { ...contact("l", null), externalCreatedAt: t(-2), lastMessageAt: t(-1) },
    { ...contact("m", null), externalCreatedAt: t(-2), lastMessageAt: t(10) },
    { ...contact("n", null), labels: [label("TRIAL:D1", -1)] },
    { ...contact("o", null), labels: [label("TRIAL:D1", 7.01)] },
    contact("p", "lead5", "D3", [label("Interesado", 3)]),
    contact("q", "lead6", "D4", [label("Interesado", 4)]),
    contact("r", null, "D5", [label("¿Interesado?", 4)]),
    contact("s", null, "D6"),
  ];
  const sale = { createdAt: t(12), paidAt: t(13) };
  const lead = (id: string) => ({
    id,
    bookedAt: t(8),
    createdAt: t(8),
    status: "won",
    callScheduledAt: t(10),
    decidedAt: t(10.2),
    sales: [sale, sale],
  });
  const leads = [
    lead("lead1"),
    { ...lead("lead2"), bookedAt: null, status: "no_show", sales: [] },
    { ...lead("lead3"), bookedAt: t(1), sales: [{ ...sale, paidAt: t(22) }] },
    { ...lead("lead4"), callScheduledAt: t(22), decidedAt: t(22), sales: [{ ...sale, createdAt: t(1) }] },
    lead("lead5"),
    { ...lead("lead6"), sales: [] },
  ];
  let leadQueries = 0;
  const db = {
    skalexConversation: {
      async findMany({ where, select }: { where: Record<string, unknown>; select: Record<string, boolean> }) {
        if (select.aiAnalysis) {
          assert.deepEqual(select, { aiAnalysis: true });
          const range = { gte: new Date(now - 30 * day), lte: new Date(now) };
          assert.deepEqual(where.OR, [{ aiUpdatedAt: range }, { aiUpdatedAt: null, lastMessageAt: range }]);
          return [
            { aiAnalysis: "Miedo, hombro, hombro y snatch. Dominadas. Solo una lumbar. @precio" },
            { aiAnalysis: "Temor al snatch de hombros. Pull-ups. Lumbar." },
            { aiAnalysis: "Hombro con miedo a la arrancada y kipping. https://example.test/precio" },
            { aiAnalysis: "Texto libre. @precio y datos@example.test" },
          ];
        }
        assert.deepEqual(Object.keys(select).sort(), [
          "externalCreatedAt",
          "igUserId",
          "labels",
          "lastMessageAt",
          "leadId",
        ]);
        assert.ok(where.platform && where.labels);
        return contacts;
      },
    },
    trialReel: {
      async findMany({ where }: { where: { status: string; published: { lte: Date } } }) {
        assert.equal(where.status, "Publicado");
        assert.equal(where.published.lte.getTime(), now - 7 * day);
        return rows.filter((r) => r.published <= where.published.lte);
      },
      async updateMany({
        where,
        data,
      }: {
        where: { id: string; status: string; version: number };
        data: { payload: string; captures: string; version: { increment: number } };
      }) {
        const row = rows.find((t) => t.id === where.id)!;
        assert.deepEqual(where, { id: row.id, status: "Publicado", version: row.version });
        if (row.id === "D6") return { count: 0 };
        assert.equal(data.version.increment, 1);
        Object.assign(row, { ...data, version: row.version + 1 });
        return { count: 1 };
      },
    },
    lead: {
      async findMany({
        where,
        select,
      }: {
        where: { id: { in: string[] } };
        select: { sales: { where: unknown } };
      }) {
        leadQueries++;
        assert.deepEqual(
          where.id.in.sort(),
          leads.map((l) => l.id),
        );
        assert.deepEqual(select.sales.where, {
          status: "paid",
          isReservation: false,
          refundedAt: null,
          paidAt: { not: null },
        });
        return leads;
      },
    },
  };
  Object.assign(globalThis, { prisma: db });
  const { prisma } = await import("@/lib/prisma");
  assert.equal(prisma, db);
  const { attributeTrials, trialSignals } = await import("../lib/trial-signals");
  assert.deepEqual(await trialSignals(), { miedo: 3, hombro: 3, snatch: 3, dominadas: 3 });
  assert.equal(await attributeTrials(), 0);
  now = t(7).getTime();
  assert.equal(await attributeTrials(), 2);
  assert.deepEqual(values(0), { dms: 5, qualified: 3 });
  assert.deepEqual(values(1), {});
  assert.deepEqual(values(2), { dms: null, qualified: 0, booked: null, calls: 0, sales: 9 });
  assert.deepEqual(values(3), { dms: 0, booked: 0 });
  assert.deepEqual(values(4), { dms: 1 });
  assert.deepEqual(values(5), {});
  assert.equal(leadQueries, 0);
  now = t(21).getTime() - 1;
  assert.equal(await attributeTrials(), 0);
  assert.equal(leadQueries, 0);
  now++;
  assert.equal(await attributeTrials(), 1);
  assert.deepEqual(values(0), { dms: 5, qualified: 3, booked: 3, calls: 1, sales: 1 });
  assert.deepEqual(JSON.parse(rows[0].captures), {
    views: t(1).toISOString(),
    dms: t(7).toISOString(),
    qualified: t(7).toISOString(),
    booked: t(21).toISOString(),
    calls: t(21).toISOString(),
    sales: t(21).toISOString(),
  });
  assert.deepEqual(values(2), { dms: null, qualified: 0, booked: null, calls: 0, sales: 9 });
  assert.deepEqual(values(3), { dms: 0, booked: 0 });
  assert.deepEqual(values(4), { dms: 1 });
  assert.equal(await attributeTrials(), 0);
  assert.equal(rows[0].version, 3);
  console.log("Trial signals OK. Skalex y CRM simulados.");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
