// node --import tsx tests/buffer-transport.ts
// Datos sintéticos únicamente. Todo el tráfico saliente se sustituye por respuestas prefijadas.
import assert from "node:assert/strict";
import test from "node:test";
import type { Channel } from "../lib/buffer-transport";

test("Buffer · calendario orgánico y control de envíos inciertos", async (t) => {
  const key = "test-only";
  const file = "11111111-2222-4333-8444-555555555555.mp4";
  const source = "https://example.private.blob.vercel-storage.com/organic-trials/" + file;
  const modulePath = require.resolve("../lib/organic-storage");
  const original = require.cache[modulePath];
  const storage = require("../lib/organic-storage");
  require.cache[modulePath] = {
    ...require.cache[modulePath],
    exports: {
      ...storage,
      inspectFile: async (f: string) => {
        assert.equal(f, file);
        return { url: new URL(source), token: "private-test" };
      },
    },
  } as NodeModule;
  t.after(() => {
    if (original) require.cache[modulePath] = original;
    else delete require.cache[modulePath];
  });
  const requests: { url: string; init: RequestInit }[] = [];
  const responses: Array<Response | Error> = [];
  const json = (data: unknown) => Response.json({ data });
  t.mock.method(globalThis, "fetch", async (url: string | URL, init: RequestInit) => {
    requests.push({ url: String(url), init });
    const response = responses.shift();
    if (response instanceof Error) throw response;
    assert.ok(response);
    return response;
  });
  const { BufferError, graph, listChannels, uploadVideo, schedulePost, getPost, cancelPost } =
    await import("../lib/buffer-transport");
  const safe =
    (uncertain = false) =>
    (e: unknown) =>
      e instanceof BufferError &&
      e.uncertain === uncertain &&
      !/private-test|test-only|token=/.test(e.message);
  const channel = {
    id: "ch1",
    org: "org",
    service: "tiktok",
    name: "nombre",
    blocked: false,
    hasActiveMemberDevice: true,
  } satisfies Channel;
  const yt: Channel = { ...channel, id: "ch2", service: "youtube" };
  const config = {
    service: "tiktok",
    name: "nombre",
    displayName: null,
    isDisconnected: false,
    isLocked: false,
    isQueuePaused: false,
    hasActiveMemberDevice: true,
    allowedActions: ["scheduleUpdates"],
  };
  responses.push(
    json({ account: { organizations: [{ id: "org" }] } }),
    json({
      channels: [
        { ...config, id: "ch1" },
        { ...config, id: "ch2", service: "youtube", isQueuePaused: true },
        { ...config, id: "readonly", allowedActions: ["readUpdates"] },
        { ...config, id: "locked", isLocked: true },
        { ...config, id: "offline", isDisconnected: true },
        { ...config, id: "ig", service: "instagram" },
      ],
    }),
  );
  assert.deepEqual(await listChannels(key), [
    channel,
    { ...yt, blocked: true },
    ...["readonly", "locked", "offline"].map((id) => ({ ...channel, id, blocked: true })),
  ]);
  const upload = {
    id: "asset",
    type: "video",
    status: "ready",
    video: { durationMs: 10000, width: 1080, height: 1920 },
  };
  const sourceResponse = () =>
    new Response(new Uint8Array([0, 1, 2]), { headers: { "Content-Type": "video/mp4" } });
  responses.push(sourceResponse(), Response.json(upload, { status: 201 }));
  assert.deepEqual(await uploadVideo(key, "org", file), { id: "asset", ...upload.video });
  assert.equal(requests[2].url, source);
  assert.equal(new Headers(requests[2].init.headers).get("authorization"), "Bearer private-test");
  const destination = requests[3];
  assert.equal(destination.url, "https://uploads.buffer.com/uploads");
  const headers = new Headers(destination.init.headers);
  assert.equal(headers.get("authorization"), "Bearer " + key);
  assert.equal(headers.get("upload-length"), "3");
  assert.equal(headers.get("tus-resumable"), "1.0.0");
  assert.equal(headers.get("upload-metadata"), "filename cmVlbC5tcDQ=,organizationId b3Jn");
  await assert.rejects(uploadVideo(key, "org", "otro.mp4"), safe());
  responses.push(sourceResponse(), Response.json({ error: key }, { status: 403 }));
  await assert.rejects(uploadVideo(key, "org", file), safe());

  // Simular el tamaño real sin enviar ni duplicar el contenido en memoria.
  const large = Object.assign(sourceResponse(), {
    arrayBuffer: async () => new ArrayBuffer(101 * 1024 * 1024),
  });
  const created = (location: string) => new Response(null, { status: 201, headers: { Location: location } });
  const offset = (mb: number) =>
    new Response(null, { status: 204, headers: { "Upload-Offset": String(mb * 1024 * 1024) } });
  const firstChunk = requests.length;
  responses.push(large, created("/uploads/temp"), offset(48), offset(96), Response.json(upload));
  assert.equal((await uploadVideo(key, "org", file)).id, "asset");
  const parts = requests.slice(firstChunk + 2);
  assert.deepEqual(
    parts.map(({ init }) => new Headers(init.headers).get("Upload-Offset")),
    ["0", "50331648", "100663296"],
  );
  assert.deepEqual(
    parts.map(({ init }) => (init.body as Uint8Array).byteLength),
    [48 * 1024 * 1024, 48 * 1024 * 1024, 5 * 1024 * 1024],
  );
  for (const part of parts) {
    assert.equal(part.url, "https://uploads.buffer.com/uploads/temp");
    assert.equal(part.init.method, "PATCH");
  }
  responses.push(large, created("https://example.org/uploads/temp"));
  await assert.rejects(uploadVideo(key, "org", file), safe());

  const dueAt = "2099-01-03T19:00:00.000Z";
  const p = { channel, asset: "asset", text: "Texto", title: "Título", dueAt, promo: true, ai: false };
  const post = {
    id: "post",
    channelId: "ch1",
    channelService: "tiktok",
    status: "scheduled",
    dueAt,
    externalLink: null,
    schedulingType: "automatic",
    notificationStatus: null,
  };
  const success = (item: unknown) => json({ createPost: { __typename: "PostActionSuccess", post: item } });
  const body = () => JSON.parse(String(requests[requests.length - 1].init.body));
  responses.push(success(post));
  assert.equal((await schedulePost(key, p)).id, "post");
  assert.deepEqual(body().variables.input, {
    channelId: "ch1",
    assets: [{ video: { id: "asset" } }],
    mode: "customScheduled",
    dueAt,
    schedulingType: "automatic",
    needsApproval: false,
    text: "Texto",
    metadata: { tiktok: { isBrandOrganic: true, isBrandedContent: false, isAiGenerated: false } },
  });
  const youtube = { ...post, channelId: "ch2", channelService: "youtube", schedulingType: "notification" };
  responses.push(success(youtube));
  assert.equal(
    (await schedulePost(key, { ...p, channel: yt, schedulingType: "notification" })).schedulingType,
    "notification",
  );
  assert.deepEqual(body().variables.input.metadata.youtube, {
    type: "short",
    title: "Título",
    privacy: "public",
    madeForKids: false,
    isAiGenerated: false,
    categoryId: "17",
  });
  responses.push(json({ post: { ...youtube, status: "sent", notificationStatus: "notified" } }));
  assert.equal((await getPost(key, yt, "post"))?.notificationStatus, "notified");
  responses.push(json({ post: { ...youtube, status: "sent", notificationStatus: "markedAsPublished" } }));
  assert.equal((await getPost(key, yt, "post"))?.notificationStatus, "markedAsPublished");
  responses.push(success(youtube));
  assert.equal((await schedulePost(key, { ...p, channel: yt })).schedulingType, "notification");
  const auto = { ...youtube, schedulingType: "automatic" };
  responses.push(success(auto));
  assert.equal(
    (
      await schedulePost(key, {
        ...p,
        channel: { ...yt, hasActiveMemberDevice: false },
        schedulingType: "automatic",
        ai: true,
      })
    ).schedulingType,
    "automatic",
  );
  assert.equal(body().variables.input.metadata.youtube.isAiGenerated, true);
  assert.equal(body().variables.input.metadata.youtube.type, "short");
  const before = requests.length;
  await assert.rejects(
    schedulePost(key, {
      ...p,
      channel: { ...yt, hasActiveMemberDevice: false },
      schedulingType: "notification",
    }),
    safe(),
  );
  await assert.rejects(schedulePost(key, { ...p, text: "x".repeat(2201) }), safe());
  await assert.rejects(schedulePost(key, { ...p, text: "#a #b #c #d #e #f" }), safe());
  await assert.rejects(schedulePost(key, { ...p, channel: yt, title: "<x>" }), safe());
  await assert.rejects(schedulePost(key, { ...p, channel: { ...channel, blocked: true } }), safe());
  assert.equal(requests.length, before);
  responses.push(json({ createPost: { __typename: "LimitReachedError", message: key } }));
  await assert.rejects(schedulePost(key, p), safe());
  responses.push(Response.json({ errors: [{ extensions: { code: "FORBIDDEN" }, message: key }] }));
  await assert.rejects(graph(key, "query X {account{id}}", {}), safe());
  for (const failure of [
    new Error("token=" + key),
    new Response("invalid"),
    new Response(key, { status: 503 }),
    json({ createPost: null }),
    success(youtube),
    success({ ...post, schedulingType: "notification" }),
    Response.json({ data: { createPost: null }, errors: [{ message: key }] }),
  ]) {
    const count = requests.length;
    responses.push(failure);
    await assert.rejects(schedulePost(key, p), safe(true));
    assert.equal(requests.length, count + 1);
  }
  responses.push(
    json({ post: null }),
    json({ post: { ...post, status: "sent", externalLink: "https://tiktok.com.fake.example/test" } }),
  );
  assert.equal(await getPost(key, channel, "post"), null);
  assert.equal((await getPost(key, channel, "post"))?.externalLink, null);
  for (const other of [
    youtube,
    { ...post, status: "sent" },
    { ...post, status: "sending" },
    { ...post, id: "other" },
  ]) {
    const count = requests.length;
    responses.push(json({ post: other }));
    await assert.rejects(cancelPost(key, channel, "post"), safe());
    assert.equal(requests.length, count + 1);
  }
  responses.push(json({ post }), json({ deletePost: { __typename: "DeletePostSuccess", id: "post" } }));
  await cancelPost(key, channel, "post");
  assert.match(body().query, /deletePost/);
  assert.equal(responses.length, 0);
  for (const req of requests) {
    assert.equal(req.init.redirect, "error");
    if (req.url === source || req.url === destination.url || parts.includes(req)) continue;
    assert.equal(req.url, "https://api.buffer.com");
    assert.equal(req.init.method, "POST");
    assert.ok(!String(req.init.body).includes(key));
  }
});
