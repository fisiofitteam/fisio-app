import assert from "node:assert/strict";
import { NextRequest } from "next/server";

// node --import tsx tests/trial-reservations.ts
async function test() {
  const id = "123456789011";
  const slugId = "123456789012";
  const feedId = "123456789013";
  const stamp = "2026-12-27T23:15:00Z"; // lunes en Madrid
  const link = "https://www.instagram.com/reel/Abc_123/";
  const post = { id: slugId, timestamp: stamp, mediaType: "VIDEO", permalink: link + "?igsh=X" };
  const feed = { ...post, id: feedId, permalink: "https://www.instagram.com/reel/Feed1/" };
  const startDate = new Date("2026-12-28T00:00:00Z");
  const rows = [
    { mediaId: id, mediaKey: "id:" + id, published: null },
    { mediaId: null, mediaKey: "slug:Abc_123", published: new Date(stamp) },
  ];
  const pieces = [{ id: "p1", week: { startDate }, dayOfWeek: 1, format: "reel" }];
  const writes: string[] = [];
  const db = {
    organicTrial: { findMany: async () => [] },
    trialReel: { findMany: async () => rows },
    contentPiece: {
      findMany: async ({ where }: { where: { status?: string } }) =>
        where.status ? pieces : [{ id: "old", igMediaId: id }],
      update: async () => {
        writes.push("old");
      },
      updateMany: async ({ data }: { data: { igMediaId: string } }) => {
        writes.push(data.igMediaId);
        return { count: 1 };
      },
    },
  };
  Object.assign(globalThis, { prisma: db });
  process.env.META_ACCESS_TOKEN = "test";
  process.env.META_IG_USER_ID = "123456789015";
  process.env.CRON_SECRET = "test";
  process.env.META_GRAPH_VERSION = "v24.0";
  globalThis.fetch = async (url) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/media"))
      return Response.json({ data: [post, feed].map((m) => ({ ...m, media_type: m.mediaType })) });
    if (path.endsWith("/" + slugId)) return Response.json({ ...post, media_type: post.mediaType });
    throw new Error("Consulta inesperada");
  };
  const { prisma } = await import("@/lib/prisma");
  assert.equal(prisma, db);
  const { trialReservations, matchesFeedPost, feedDay } = await import("../lib/trial-reservations");
  const trials = trialReservations(rows);
  assert.equal(trials.reserved(post), true);
  assert.equal(trials.reserved(feed), false);
  assert.equal(await trials.reservedId(id), true);
  assert.equal(await trials.reservedId(slugId), true);
  assert.equal(await trialReservations([]).reservedId(feedId), false);
  assert.equal(matchesFeedPost(post, feedDay(startDate, 1), "reel"), true);
  assert.equal(matchesFeedPost(post, feedDay(startDate, 2), "reel"), false);
  assert.equal(matchesFeedPost(post, feedDay(startDate, 1), "carousel"), false);
  const noLink = trialReservations([{ mediaId: null, mediaKey: null, published: new Date(stamp) }]);
  assert.equal(noLink.reserved(post), true);
  assert.equal(noLink.reserved({ ...post, mediaType: "IMAGE" }), false);
  const later = { ...post, timestamp: "2026-12-28T11:00:00Z" };
  assert.equal(noLink.reserved(later), true);
  assert.equal(noLink.reserved(later, false), false);

  const { GET } = await import("../app/api/cron/sync-content-metrics/route");
  const run = () =>
    GET(
      new NextRequest("https://example.test/api/cron/sync-content-metrics", {
        headers: { authorization: "Bearer test" },
      }),
    );
  const result = await (await run()).json();
  assert.equal(result.refreshed, 0);
  assert.equal(result.matched, 1);
  assert.deepEqual(writes, [feedId]);
  pieces.push({ ...pieces[0], id: "p2" });
  assert.equal((await (await run()).json()).ambiguous, 2);
  assert.deepEqual(writes, [feedId]);
  console.log("Trial reservations OK. Meta y Prisma simulados.");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
