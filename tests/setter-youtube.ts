// Solo respuestas simuladas. El test no utiliza secretos ni sale a Internet.
import test from "node:test";
import assert from "node:assert/strict";
import { youtubeNew, youtubeReply } from "../lib/setter-youtube";

const token = "fixture-token",
  channel = "UC" + "a".repeat(22),
  viewer = "UC" + "b".repeat(22);
const publishedAt = "2025-01-03T08:30:01Z",
  since = new Date("2025-01-03T08:30:00Z");
const video = "zzXX__00-AA",
  text = "¡Gracias por pasarte!";
function thread(id: string, top: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) {
  return {
    id: "thread-" + id,
    snippet: {
      channelId: channel,
      videoId: video,
      isPublic: true,
      canReply: true,
      totalReplyCount: 0,
      topLevelComment: {
        id,
        snippet: {
          authorChannelId: { value: viewer },
          channelId: channel,
          videoId: video,
          textDisplay: "Gracias",
          authorDisplayName: "Prueba",
          publishedAt,
          ...top,
        },
      },
      ...settings,
    },
  };
}
const reply = (parentId: string, id: string, value = viewer) => ({
  id,
  snippet: { parentId, authorChannelId: { value } },
});
const clip = (id = video, privacyStatus = "public", channelId = channel) => ({
  id,
  status: { privacyStatus },
  snippet: { channelId },
});
const root = thread("comment-a");
const list = (...items: unknown[]) => ({ items });
const mine = list({ id: channel });
const sample = [list(root), list(clip())];
const fresh = [mine, list(clip()), list(root), list()];
function fixture(t: import("node:test").TestContext) {
  const queue: unknown[] = [],
    calls: { url: URL; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (raw: string, init: RequestInit) => {
    const url = new URL(raw);
    calls.push({ url, init });
    const next = queue.shift();
    if (next instanceof Error) throw next;
    if (next instanceof Response) return next;
    if (next === undefined) throw Error("Prueba sin respuesta");
    return Response.json(next);
  });
  t.after(() => {
    assert.equal(queue.length, 0);
    for (const { url, init } of calls) {
      assert.equal(url.origin, "https://youtube.googleapis.com");
      assert.ok(!url.href.includes(token));
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + token);
      if (init.method === "GET") assert.equal(init.body, undefined);
    }
  });
  return { queue, calls, writes: () => calls.filter((c) => c.init.method === "POST") };
}

test("YouTube solo ofrece comentarios de terceros posteriores al inicio en vídeos públicos propios", async (t) => {
  const { calls, queue, writes } = fixture(t);
  const v2 = "a".repeat(11),
    v3 = "b".repeat(11),
    v4 = "c".repeat(11);
  queue.push(
    {
      ...list(
        root,
        thread("old", { publishedAt: since.toISOString() }),
        thread("rejected", { moderationStatus: "heldForReview" }),
        thread("hidden", {}, { isPublic: false }),
        thread("closed", {}, { canReply: false }),
        thread("mine", { authorChannelId: { value: channel } }),
        thread("missing", { authorChannelId: null }),
        thread("foreign", { channelId: viewer }),
        thread("bad", {}, { channelId: viewer }),
        thread("child", { parentId: "root" }),
        thread("tampered", { videoId: "invalid?id" }, { videoId: "invalid?id" }),
        thread("unlisted", { videoId: v2 }, { videoId: v2 }),
        thread("private", { videoId: v3 }, { videoId: v3 }),
        thread("wrong", { videoId: v4 }, { videoId: v4 }),
        {
          ...thread("seen", {}, { totalReplyCount: 1 }),
          replies: { comments: [reply("seen", "r", channel)] },
        },
        { ...thread("partial", {}, { totalReplyCount: 2 }), replies: { comments: [reply("partial", "r1")] } },
      ),
      nextPageToken: "next",
    },
    list(root, thread("other")),
    list(clip(), clip(v2, "unlisted"), clip(v3, "private"), clip(v4, "public", viewer)),
    list(reply("partial", "r1"), reply("partial", "r2", channel)),
  );
  const result = await youtubeNew(token, channel, since);
  assert.deepEqual(
    result.map((c) => c.id),
    ["comment-a", "other"],
  );
  assert.equal(result[0].url, "https://www.youtube.com/watch?v=" + video + "&lc=comment-a");
  assert.equal(result[0].author, "Prueba");
  assert.match(result[0].version, /^[0-9a-f]{64}$/);
  assert.equal(calls[0].url.searchParams.get("allThreadsRelatedToChannelId"), channel);
  assert.equal(calls[0].url.searchParams.get("moderationStatus"), "published");
  assert.equal(calls[0].url.searchParams.get("textFormat"), "plainText");
  assert.equal(calls[1].url.searchParams.get("pageToken"), "next");
  assert.equal(calls[3].url.searchParams.get("parentId"), "partial");
  assert.equal(writes().length, 0);
});
test("YouTube acota los hilos parciales y el número de consultas", async (t) => {
  const { queue, calls } = fixture(t);
  for (let p = 0; p < 2; p++)
    queue.push({
      items: Array.from({ length: 100 }, (_, i) => thread("h" + p + "_" + i, {}, { totalReplyCount: 7 })),
      nextPageToken: "another",
    });
  queue.push(list(clip()), ...Array.from({ length: 5 }, () => ({ ...list(), nextPageToken: "more" })));
  assert.deepEqual(await youtubeNew(token, channel, since), []);
  assert.equal(calls.length, 8);
});
test("YouTube vuelve a comprobar canal, vídeo, hilo y respuestas antes de enviar una sola vez", async (t) => {
  const { queue, calls, writes } = fixture(t);
  queue.push(...sample);
  const [c] = await youtubeNew(token, channel, since);
  let confirmed = 0;
  const send = () =>
    youtubeReply(token, channel, c, text, async () => {
      confirmed++;
      return true;
    });
  queue.push(list({ id: viewer }));
  await assert.rejects(send, /conectar/);
  queue.push(mine, list(clip(video, "unlisted")));
  await assert.rejects(send, /cambiado/);
  queue.push(mine, list(clip()), list(thread("comment-a", { textDisplay: "Cambiado" })));
  await assert.rejects(send, /cambiado/);
  queue.push(mine, list(clip()), list(thread("comment-a", { updatedAt: "2025-01-03T09:00:00Z" })));
  await assert.rejects(send, /cambiado/);
  queue.push(mine, list(clip()), list());
  await assert.rejects(send, /cambiado/);
  queue.push(mine, list(clip()), list(root), list(reply(c.id, "first", channel)));
  await assert.rejects(send, /cambiado/);
  queue.push(mine, list(clip()), list(root), { ...list(), nextPageToken: "other" });
  await assert.rejects(send, /cambiado/);
  assert.equal(confirmed, 0);
  queue.push(...fresh);
  await assert.rejects(
    youtubeReply(token, channel, c, text, async () => false),
    /detenido/,
  );
  assert.equal(writes().length, 0);
  queue.push(...fresh, reply(c.id, "new", channel));
  await send();
  assert.equal(confirmed, 1);
  assert.equal(writes().length, 1);
  assert.equal(calls.at(-3)?.url.searchParams.get("id"), root.id);
  assert.equal(calls.at(-2)?.url.searchParams.get("parentId"), c.id);
  const published = writes()[0];
  assert.equal(published.url.pathname, "/youtube/v3/comments");
  assert.equal(published.url.searchParams.get("part"), "snippet");
  assert.deepEqual(JSON.parse(String(published.init.body)), {
    snippet: { parentId: c.id, textOriginal: text },
  });
  queue.push(...fresh, new Error("secret-transport"));
  await assert.rejects(send, /no ha confirmado/);
  assert.equal(writes().length, 2);
  queue.push(...fresh, reply("another", "wrong", channel));
  await assert.rejects(send, /no ha confirmado/);
  assert.equal(writes().length, 3);
});
test("Errores seguros de configuración, cuota y permisos de YouTube", async (t) => {
  const { queue, writes } = fixture(t);
  for (const [reason, expected] of [
    ["SERVICE_DISABLED", /Habilita YouTube/],
    ["ACCESS_TOKEN_SCOPE_INSUFFICIENT", /youtube.force-ssl/],
    ["quotaExceeded", /límite/],
  ] as const) {
    queue.push(Response.json({ error: { message: token, details: [{ reason }] } }, { status: 403 }));
    await assert.rejects(
      youtubeNew(token, channel, since),
      (e) => e instanceof Error && expected.test(e.message) && !e.message.includes(token),
    );
  }
  assert.equal(writes().length, 0);
});
