import assert from "node:assert/strict";
import type { TrialReel } from "@prisma/client";
import { blankTrial, igKey, type TrialsMetrics } from "../lib/trial-reels";

// node --import tsx tests/trial-sync.ts
// Ambos servicios se sustituyen antes de importar el módulo de sincronización.
const start = Date.parse("2026-01-10T12:00:00Z");
const hour = 3600000;
const id = "12345678901234567";
const account = "12345678901111222";
const link = "https://www.instagram.com/reel/Ab_C-1/";
function row(m: TrialsMetrics = {}, instagram = id, offset = 0): TrialReel {
  const published = new Date(start + offset);
  const v = { ...blankTrial(), status: "Publicado", published: published.toISOString(), m, instagram };
  return {
    id: "p1",
    code: "T-P1",
    batch: "b1",
    payload: JSON.stringify(v),
    status: v.status,
    published,
    mediaKey: igKey(instagram),
    mediaId: instagram === id ? id : null,
    planned: null,
    version: 3,
    captures: "{}",
    createdAt: published,
    updatedAt: published,
  };
}

async function test() {
  let now = start;
  Date.now = () => now;
  const reel = { id, permalink: link, timestamp: new Date(start).toISOString(), media_product_type: "REELS" };
  let owner = account;
  let received: unknown[] = [];
  let followerData: unknown[] | null = null;
  const requested: string[] = [];
  let latency = 0,
    lists = 0,
    queries = 0,
    writes = 0,
    insights = 0;
  let fail = false,
    conflict = false;
  const mock = {
    trialReel: {
      async update({
        where,
        data,
      }: {
        where: unknown;
        data: Pick<TrialReel, "captures" | "payload" | "mediaId"> & { version: { increment: number } };
      }) {
        assert.deepEqual(where, { id: "p1", version: 3 });
        assert.equal(data.version.increment, 1);
        if (conflict) throw Object.assign(new Error(), { code: "P2025" });
        writes++;
        return { ...row(), ...data, version: 4 };
      },
      async findMany(params: { take: number; where: { OR: unknown[] } }) {
        queries++;
        assert.equal(params.take, 60);
        assert.equal(params.where.OR.length, 3);
        return [row({ views: null }), row({ views: 0 }), row({}, link)];
      },
    },
  };
  Object.assign(globalThis, { prisma: mock });
  process.env.META_ACCESS_TOKEN = "test-token";
  process.env.META_IG_USER_ID = account;
  process.env.META_GRAPH_VERSION = "v24.0";
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.host, "graph.facebook.com");
    assert.equal(url.searchParams.has("access_token"), false);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-token");
    if (fail) return Response.json({ error: { message: "test-token" } }, { status: 403 });
    if (url.pathname === "/v24.0/" + account + "/media") {
      lists++;
      assert.equal(url.searchParams.get("limit"), "50");
      return Response.json({ data: [reel] });
    }
    if (url.pathname === "/v24.0/" + id) {
      return Response.json({ ...reel, owner: owner ? { id: owner } : undefined });
    }
    assert.equal(url.pathname, "/v24.0/" + id + "/insights");
    insights++;
    now += latency;
    const metric = url.searchParams.get("metric") ?? "";
    requested.push(metric);
    if (metric === "follows") {
      if (followerData === null) return Response.json({ error: {} }, { status: 400 });
      return Response.json({ data: followerData });
    }
    assert.ok(!metric.includes("follows"));
    return Response.json({ data: received });
  };
  const { prisma } = await import("@/lib/prisma");
  assert.equal(prisma, mock);
  const { syncTrial, createTrialSync } = await import("../lib/trial-sync");
  const { GET } = await import("../app/api/cron/trial-reels/route");
  for (const hours of [23.999, 27, 71.999, 75, 167.999, 171, 504]) {
    now = start + hours * hour;
    assert.equal((await syncTrial(row())).row.version, 3);
  }
  assert.equal(insights, 0);
  now = start + 24 * hour;
  received = [
    { name: "views", values: [{ value: 0 }] },
    { name: "sales", values: [{ value: 2000 }] },
  ];
  const sync = createTrialSync();
  const first = await sync(row({}, link + "?igsh=abc"));
  assert.equal(first.row.mediaId, id);
  assert.deepEqual(JSON.parse(first.row.payload).m, { views: 0 });
  assert.deepEqual(JSON.parse(first.row.captures), { views: new Date(now).toISOString() });
  await sync(row({}, "https://www.instagram.com/reel/other/"));
  assert.equal(lists, 1);
  assert.equal(writes, 1);
  for (const views of [null, 0, 100]) await syncTrial(row({ views }));
  assert.equal(insights, 1);
  assert.match((await syncTrial(row({}, id, 16 * 60000))).message, /fecha/);
  owner = "9999999999999";
  assert.match((await syncTrial(row())).message, /cuenta/);
  owner = "";
  reel.media_product_type = "FEED";
  await syncTrial(row());
  assert.equal(lists, 2);
  assert.equal(writes, 1);
  reel.media_product_type = "REELS";
  owner = account;
  now = start + 27 * hour - 1;
  latency = 1;
  await syncTrial(row());
  assert.equal(writes, 1);
  latency = 0;
  now = start + 72 * hour;
  received = [
    { name: "shares", total_value: { value: 40 } },
    { name: "saved", values: [{ value: 16 }] },
  ];
  const both = await syncTrial(row());
  assert.deepEqual(JSON.parse(both.row.payload).m, { shares: 40, saves: 16 });
  const partial = await syncTrial(row({ shares: null }));
  assert.deepEqual(JSON.parse(partial.row.payload).m, { shares: null, saves: 16 });
  assert.deepEqual(Object.keys(JSON.parse(partial.row.captures)), ["saves"]);
  received.push({ name: "reach", values: [{ value: 1600 }] });
  const unsupported = await syncTrial(row());
  assert.deepEqual(requested.slice(-2), ["shares,saved,reach", "follows"]);
  assert.deepEqual(JSON.parse(unsupported.row.payload).m, { shares: 40, saves: 16, reach72: 1600 });
  assert.match(unsupported.message, /seguidores/);
  followerData = [{ name: "follows", values: [{ value: 0 }] }];
  const retried = await syncTrial(row(JSON.parse(unsupported.row.payload).m));
  assert.equal(requested.at(-1), "follows");
  assert.equal(JSON.parse(retried.row.payload).m.follows, 0);
  assert.equal(JSON.parse(retried.row.captures).follows, new Date(now).toISOString());
  followerData = [{ name: "follows", total_value: { value: 8 } }];
  const full = await syncTrial(row());
  assert.deepEqual(JSON.parse(full.row.payload).m, { shares: 40, saves: 16, reach72: 1600, follows: 8 });
  assert.equal(JSON.parse(full.row.captures).reach72, new Date(now).toISOString());
  for (const follows of [null, 0, 3]) {
    const manual = await syncTrial(row({ follows, reach72: 2500 }));
    assert.equal(requested.at(-1), "shares,saved");
    assert.deepEqual(JSON.parse(manual.row.payload).m, { follows, shares: 40, saves: 16, reach72: 2500 });
    assert.deepEqual(Object.keys(JSON.parse(manual.row.captures)), ["shares", "saves"]);
  }
  for (const data of [
    [],
    [{ name: "follows", values: [{ value: "9" }] }],
    [{ name: "follows", period: "day", total_value: { value: 8 } }],
  ]) {
    followerData = data;
    assert.equal(JSON.parse((await syncTrial(row())).row.payload).m.follows, undefined);
  }
  now = start + 168 * hour;
  for (const value of [undefined, null, "8", -1, 0.1, 4, 1e11]) {
    received = [{ name: "reach", values: [{ value }] }];
    assert.equal((await syncTrial(row({ cold: 5 }))).row.version, 3);
  }
  received = [{ name: "reach", period: "lifetime", values: [{ value: 60 }] }];
  assert.deepEqual(JSON.parse((await syncTrial(row({ reach72: 50, follows: 3 }))).row.payload).m, {
    reach72: 50,
    follows: 3,
    reach: 60,
  });
  assert.deepEqual(JSON.parse((await syncTrial(row({ cold: 5 }))).row.payload).m, { cold: 5, reach: 60 });
  conflict = true;
  await assert.rejects(syncTrial(row()), { code: "P2025" });
  conflict = false;
  fail = true;
  await assert.rejects(syncTrial(row()), { message: "No se pudo consultar Instagram." });
  fail = false;
  const cron = (token: string) =>
    GET(
      new Request("https://example.test/api/cron/trial-reels", {
        headers: { authorization: "Bearer " + token },
      }),
    );
  delete process.env.CRON_SECRET;
  assert.equal((await cron("undefined")).status, 401);
  process.env.CRON_SECRET = "test-secret";
  assert.equal((await cron("invalid")).status, 401);
  assert.equal(queries, 0);
  now = start + 24 * hour;
  received = [{ name: "views", values: [{ value: 6 }] }];
  assert.deepEqual(await (await cron("test-secret")).json(), { ok: true, checked: 1, updated: 1, failed: 0 });
  assert.equal(queries, 1);
  console.log("Trial sync OK. Meta y Prisma simulados.");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
