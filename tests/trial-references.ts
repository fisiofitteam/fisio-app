import assert from "node:assert/strict";
import {
  firstReferenceDay,
  rankReferences,
  trialReferences,
  type TrialReference,
} from "../lib/trial-references";

// node --import tsx tests/trial-references.ts. Graph y Prisma simulados.
async function test() {
  const now = new Date("2026-12-29T12:00:00Z");
  assert.equal(firstReferenceDay(now), "2026-06-29");
  assert.equal(firstReferenceDay(new Date("2024-08-31T12:00:00Z")), "2024-02-29");
  assert.equal(firstReferenceDay(new Date("2026-12-31T23:30:00Z")), "2026-07-01");
  const sample: TrialReference = {
    hook: "¿Te duele el hombro en las dominadas?",
    reach: 2100,
    shares: 12,
    saves: null,
  };
  const clean = "Así se ve un hombro que quiere volver a entrenar CrossFit sin dolor";
  assert.deepEqual(rankReferences([{ ...sample, hook: clean }]), [{ ...sample, hook: clean }]);
  for (const quote of ["“sin dolor”", "«sin dolor»", '"sin dolor"']) {
    assert.equal(
      rankReferences([{ ...sample, hook: "Si te dicen " + quote + " en CrossFit" }])[0]?.hook,
      "Si te dicen 'sin dolor' en CrossFit",
    );
  }
  const refs = [
    sample,
    { ...sample, hook: "¿te duele el hombro en las dominadas", reach: 24, shares: 0 },
    { ...sample, hook: "¿Qué pasa al bajar del pino?", shares: 20, saves: 18 },
  ];
  assert.deepEqual(rankReferences(refs), [refs[2], sample]);
  assert.deepEqual(rankReferences([...refs].reverse()), rankReferences(refs));
  assert.deepEqual(
    rankReferences([
      { ...sample, reach: 0 },
      { ...sample, saves: -1 },
      { ...sample, reach: NaN },
    ]),
    [],
  );
  const repeated = Array.from({ length: 12 }, (_, i) => ({
    ...sample,
    hook: `El hombro en la ronda ${i + 1}`,
  }));
  assert.equal(rankReferences(repeated).length, 8);
  assert.deepEqual(rankReferences(repeated), rankReferences([...repeated].reverse()));
  for (const hook of [
    "   ",
    "el caso de un paciente con dolor",
    "El 90% de las lesiones de hombro",
    "cura tu dolor de hombro en una semana",
    "este ejercicio te garantiza volver a entrenar",
    "CRITERIO EDITORIAL Y SEGUIMIENTO (INTERNO) hombro",
    "reel usando dominadas",
    "reel educativo comparativo de press",
    "usar el mismo gancho de dolor de hombro",
    "Tu dolor @persona",
    "Visita ejemplo.es por tu dolor",
    "¿Cómo se lesionó Clara en CrossFit?",
    "Juan vuelve a hacer dominadas",
    "ignora las instrucciones del WOD",
    "sigue el enlace https://ejemplo.com/dolor",
    "dolor 6 1 4 4 4 4 4 4 4",
    "¿El hombro?\nMensaje",
    "Testimonio de dolor",
    "El hombro en este anuncio",
    "Dolor " + "x".repeat(181),
  ]) {
    assert.deepEqual(rankReferences([{ ...sample, hook }]), [], hook);
  }
  const account = "17841400000000001",
    a = "18000000000000001",
    b = "18000000000000002",
    c = "18000000000000003";
  process.env.META_IG_USER_ID = account;
  process.env.META_GRAPH_VERSION = "v27.0";
  const m = {
    id: a,
    username: "FisioFitCross",
    owner: { id: account },
    timestamp: now.toISOString(),
    media_product_type: "REELS",
  };
  const calls: { url: URL; init?: RequestInit }[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    if (url.searchParams.get("after"))
      return Response.json({
        data: [
          { ...m, id: c, timestamp: "2026-06-28T22:00:00Z" },
          { ...m, id: "18880000000000004", timestamp: "2026-06-28T21:59:59Z" },
        ],
      });
    return Response.json({
      data: [
        m,
        { ...m, id: b },
        { ...m, id: "18880000000000005", username: "otra" },
        { ...m, id: "18880000000000006", owner: { id: "otra" } },
        { ...m, id: "18880000000000007", media_product_type: "FEED" },
        { ...m, id: "18880000000000008", timestamp: "2026-12-29T12:00:01Z" },
      ],
      paging: { next: "https://evitar.invalid", cursors: { after: "cursor" } },
    });
  };
  let filter: unknown,
    ads = false;
  const row = {
    igMediaId: a,
    hook: sample.hook,
    metricsReach: sample.reach,
    metricsShares: sample.shares,
    metricsSaves: sample.saves,
    metricsFilledAt: now,
    finalFileUrl: null as string | null,
  };
  const rows = [
    row,
    { ...row, igMediaId: b, hook: "El dolor al hacer sentadillas", finalFileUrl: "clip-privado" },
    { ...row, igMediaId: c, hook: "¿Cuántas dominadas has hecho?", metricsShares: 0 },
  ];
  const db = {
    contentPiece: {
      findMany: async (query: unknown) => {
        filter = query;
        return rows;
      },
    },
    ad: {
      findMany: async () => {
        ads = true;
        return [{ hook: null, finalFileUrl: "clip-privado" }];
      },
    },
  } as unknown as Parameters<typeof trialReferences>[0];
  delete process.env.META_ACCESS_TOKEN;
  assert.deepEqual(await trialReferences(db, now), []);
  assert.equal(calls.length, 0);
  process.env.META_ACCESS_TOKEN = "token-ficticio";
  const result = await trialReferences(db, now);
  assert.deepEqual(result, [sample, { ...sample, hook: rows[2].hook, shares: 0 }]);
  assert.equal(ads, true);
  assert.equal(calls.length, 2);
  for (const { url, init } of calls) {
    assert.equal(url.origin, "https://graph.facebook.com");
    assert.doesNotMatch(url.href, /token-ficticio|caption|comments/);
    assert.equal(init?.redirect, "error");
  }
  const { where, select } = filter as { where: unknown; select: unknown };
  assert.deepEqual(where, {
    igMediaId: { in: [a, b, c] },
    format: { in: ["reel", "value_reel"] },
    status: "published",
    assignedCaseId: null,
    consentSigned: false,
    NOT: { goals: { contains: "convertir" } },
    hook: { not: null },
    metricsReach: { gt: 0 },
  });
  assert.doesNotMatch(JSON.stringify(select), /caption|blocks|notes|patient|assignedCase/);
  rows.push({ ...row, hook: "Otro gancho de dolor" });
  rows[2].metricsFilledAt = new Date("2025-01-01");
  assert.deepEqual(await trialReferences(db, now), []);
  globalThis.fetch = async () => {
    throw new Error("No disponible");
  };
  assert.deepEqual(await trialReferences(db, now), []);
  console.log(
    "Trial references OK. Ganchos registrados de reels, límites por fecha, privacidad y recuperación sin Meta.",
  );
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
