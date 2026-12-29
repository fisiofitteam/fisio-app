import assert from "node:assert/strict";

// Node con tsx. Prisma y el transporte se sustituyen antes de importar el módulo.
async function test() {
  const winter = new Date("2026-12-29T04:00:00Z");
  let lastSuccessAt: Date | null = null;
  let lastRunAt: Date | null = null;
  let daily: string | null = null;
  let cursor: string | null = null;
  let reads = 0;
  let activityFailure = false,
    forwardFailure = false;
  const mock = {
    skalexSyncState: {
      async findUnique({ where }: { where: { id: string } }) {
        reads++;
        assert.equal(where.id, "singleton");
        return { lastSuccessAt, lastRunAt, cursor };
      },
      async createMany({ data, skipDuplicates }: { data: unknown; skipDuplicates: boolean }) {
        assert.deepEqual(data, [{ id: "trial-bulk" }]);
        assert.ok(skipDuplicates);
      },
      async updateMany({
        where,
        data,
      }: {
        where: { id: string; cursor?: string; OR?: unknown[] };
        data: { cursor?: string };
      }) {
        assert.equal(where.id, "trial-bulk");
        if (data.cursor) {
          assert.deepEqual(where.OR, [{ cursor: null }, { cursor: { lt: data.cursor } }]);
          if (daily && daily >= data.cursor) return { count: 0 };
          daily = data.cursor;
        } else assert.equal(where.cursor, daily);
        return { count: 1 };
      },
      async upsert({ where }: { where: { id: string } }) {
        assert.equal(where.id, "singleton");
      },
      async update({ where, data }: { where: { id: string }; data: { cursor?: string } }) {
        assert.equal(where.id, "singleton");
        if (data.cursor) cursor = data.cursor;
      },
    },
    lead: {
      async findMany() {
        if (forwardFailure) throw new Error("mock-private");
        return [];
      },
    },
    patient: {
      async findMany() {
        return [];
      },
    },
  };
  Object.assign(globalThis, { prisma: mock });
  const paths: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    paths.push(url);
    if (activityFailure && url.pathname.endsWith("/active")) throw new Error("mock-private");
    return Response.json({ conversations: [] });
  };
  process.env.SKALEX_BASE_URL = "https://qa.example.invalid/api/v1";
  delete process.env.SKALEX_API_KEY;
  const { prisma } = await import("@/lib/prisma");
  assert.equal(prisma, mock);
  const { refreshTrialBulk } = await import("@/lib/trial-bulk");
  assert.equal((await refreshTrialBulk(winter)).status, "unconfigured");
  assert.equal(reads, 0);
  process.env.SKALEX_API_KEY = "test-only";
  lastSuccessAt = new Date(winter.getTime() - 12 * 3600000 + 1);
  assert.equal((await refreshTrialBulk(winter)).status, "fresh");
  lastSuccessAt = new Date(winter.getTime() - 12 * 3600000);
  lastRunAt = new Date(winter.getTime() - 60_000);
  assert.equal((await refreshTrialBulk(winter)).status, "busy");
  assert.equal(paths.length, 0);
  lastRunAt = null;
  const race = await Promise.all([refreshTrialBulk(winter), refreshTrialBulk(winter)]);
  assert.deepEqual(race.map((r) => r.status).sort(), ["already_run", "ok"]);
  assert.equal((await refreshTrialBulk(winter)).status, "already_run");
  assert.equal(paths.length, 4);
  assert.equal(paths.filter((u) => u.pathname.endsWith("/active")).length, 1);
  assert.equal(
    paths.filter((u) => u.pathname.endsWith("/started") && u.searchParams.get("tzOffset") === "+01:00")
      .length,
    3,
  );
  const saved = cursor;
  activityFailure = true;
  assert.deepEqual(await refreshTrialBulk(new Date("2027-07-12T04:00:00Z")), {
    status: "partial",
    errors: 1,
  });
  assert.equal(cursor, saved);
  assert.equal(
    paths.filter((u) => u.pathname.endsWith("/started") && u.searchParams.get("tzOffset") === "+02:00")
      .length,
    3,
  );
  forwardFailure = true;
  assert.deepEqual(await refreshTrialBulk(new Date("2027-07-13T04:00:00Z")), { status: "failed", errors: 2 });
  assert.ok(
    paths.every(
      (u) =>
        u.origin === "https://qa.example.invalid" &&
        ["/api/v1/conversations/started", "/api/v1/conversations/active"].includes(u.pathname),
    ),
  );
  console.log("Trial bulk OK. Solo actividad e inicios con Skalex y Prisma simulados.");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
