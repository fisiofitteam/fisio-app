// node --import tsx tests/buffer-comments.ts. No usa cuentas ni base de datos.
import assert from "node:assert/strict";
import test from "node:test";
import type { Channel } from "../lib/buffer-transport";

test("Comentarios públicos de TikTok, revisión privada y un solo intento de publicación", async (t) => {
  const previousKey = process.env.ANTHROPIC_API_KEY;
  const previousPrisma = Reflect.get(globalThis, "prisma");
  const locks = new Set<string>();
  let open = true;
  const db = {
    landingConfig: { findUnique: async () => ({ content: JSON.stringify({ registrationOpen: open }) }) },
    bufferReplyLock: {
      async findMany({ where }: { where: { id: { in: string[] } } }) {
        return where.id.in.filter((id) => locks.has(id)).map((id) => ({ id }));
      },
      async findUnique({ where }: { where: { id: string } }) {
        return locks.has(where.id) ? { id: where.id } : null;
      },
      async create({ data }: { data: { id: string } }) {
        assert.deepEqual(Object.keys(data), ["id"]);
        assert.match(data.id, /^[a-f0-9]{64}$/);
        if (locks.has(data.id)) throw { code: "P2002" };
        locks.add(data.id);
      },
    },
  };
  Object.assign(globalThis, { prisma: db });
  t.after(() => {
    if (previousKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previousKey;
    if (previousPrisma === undefined) Reflect.deleteProperty(globalThis, "prisma");
    else Object.assign(globalThis, { prisma: previousPrisma });
  });
  const channel: Channel = {
    name: "Prueba",
    id: "canal-test",
    org: "org-test",
    service: "tiktok",
    blocked: false,
  };
  const item = {
    id: "test-1",
    channelId: channel.id,
    organizationId: channel.org,
    serviceType: "tiktok",
    parentId: null,
    status: "unreplied",
    text: "RECUPERA",
    isDeleted: false,
    isHidden: false,
    isOwnEngagement: false,
    author: { username: "test-anon-01" },
    postId: "post-test",
    publicUrl: "https://www.tiktok.com/@prueba/video/123",
    publishedAt: "2026-12-30T06:00:00Z",
  };
  const clinical = {
    ...item,
    id: "test-2",
    text: "RECUPERA. Me duele el hombro. 600000000",
    publicUrl: "https://evil.example.com",
  };
  const other = { ...item, id: "test-3", text: "Gracias" };
  let mutations = 0,
    ai = 0,
    lost = false,
    invalid = false;
  process.env.ANTHROPIC_API_KEY = "fixture-test";
  const posts = [
    item,
    clinical,
    other,
    { ...item, isDeleted: true },
    { ...item, isHidden: true },
    { ...item, isOwnEngagement: true },
    { ...item, channelId: "other" },
    { ...item, status: "replied" },
  ];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const payload = JSON.parse(String(options.body));
    if (url === "https://api.anthropic.com/v1/messages") {
      ai++;
      assert.equal(payload.model, "claude-haiku-4-5");
      assert.doesNotMatch(String(options.body), /test-anon|600000000|hombro|test-1|canal-test/);
      return Response.json({
        stop_reason: "end_turn",
        content: [{ text: "¡Vamos! Abre esta dirección en el navegador para apuntarte." }],
      });
    }
    assert.equal(url, "https://api.buffer.com");
    const { query, variables } = payload;
    const input = variables.input;
    assert.equal(input.engagementType, "comment");
    if (query.includes("engagementInboxByChannelIds")) {
      assert.deepEqual(input.channelIds, [channel.id]);
      assert.equal(input.organizationId, channel.org);
      assert.equal(input.filters.status, "unreplied");
      return Response.json({
        data: {
          engagementInboxByChannelIds: {
            edges: posts.map((node) => ({ node })),
            pageInfo: { endCursor: "next", hasNextPage: true },
          },
        },
      });
    }
    const comment = posts.find((p) => p.id === input.engagementId);
    if (query.includes("engagementById"))
      return Response.json({
        data: { engagementById: invalid ? { ...comment, channelId: "bad" } : comment },
      });
    if (query.includes("replyToEngagement")) {
      mutations++;
      if (lost) throw Error("secret-transport");
      return Response.json({
        data: {
          replyToEngagement: {
            __typename: "ReplyToEngagementSuccess",
            engagement: { id: input.engagementId, status: "replied" },
          },
        },
      });
    }
    throw Error("Consulta inesperada");
  });
  const { comments, manualSuggestion } = await import("../lib/buffer-comments");
  const { prisma } = await import("../lib/prisma");
  assert.equal(prisma, db);
  const handle = (body: unknown) => comments("fixture", channel, body);
  const youtube = { ...channel, service: "youtube" as const };
  const checkYoutube = async () =>
    (await comments("fixture", youtube, { op: "comments" })) as {
      items: { id: string; version: string; url: string | null; kind: string | null }[];
    };
  assert.equal((await checkYoutube()).items.length, 0);
  const y = {
    ...item,
    id: "youtube-id",
    text: "Me interesa el programa",
    serviceType: "youtube",
    publicUrl: "https://www.youtube.com/shorts/abc",
  };
  posts.push(y);
  const yt = (await checkYoutube()).items[0];
  assert.equal(yt.id, y.id);
  assert.equal(yt.kind, "programa");
  assert.equal(yt.url, y.publicUrl);
  await assert.rejects(handle({ op: "suggest", id: y.id, version: yt.version }));
  open = false;
  assert.match((await manualSuggestion("reto")).text, /cerradas/);
  await assert.rejects(manualSuggestion("dato sensible"));
  open = true;
  await assert.rejects(comments("fixture", { ...channel, blocked: true }, { op: "comments" }));
  const read = async () =>
    (await handle({ op: "comments" })) as {
      items: { id: string; version: string; url: string | null; locked: boolean; canSuggest: boolean }[];
      after: string;
    };
  const { items, after } = await read();
  assert.equal(items.length, 3);
  assert.equal(after, "next");
  assert.equal(items[1].url, null);
  assert.equal(items[1].canSuggest, false);
  const select = (index: number) => ({ id: items[index].id, version: items[index].version });
  await assert.rejects(handle({ op: "suggest", ...select(1) }));
  assert.equal(ai, 0);
  assert.match(
    ((await handle({ op: "suggest", ...select(0) })) as { text: string }).text,
    /fisiofitteam\.com\/reto/,
  );
  assert.equal(ai, 1);
  assert.equal(mutations, 0);
  const reply = { op: "reply", ...select(0), text: "¡Gracias!", confirmed: true };
  await assert.rejects(handle({ ...reply, confirmed: false }));
  await assert.rejects(handle({ ...reply, version: "0".repeat(64) }));
  invalid = true;
  await assert.rejects(handle(reply));
  invalid = false;
  assert.equal(mutations, 0);
  assert.equal(locks.size, 0);
  const both = await Promise.allSettled([handle(reply), handle(reply)]);
  assert.equal(both.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(mutations, 1);
  lost = true;
  const uncertain = { ...reply, ...select(2) };
  await assert.rejects(handle(uncertain), /no confirmó/);
  await assert.rejects(handle(uncertain), /Ya se intentó/);
  assert.equal(mutations, 2);
  lost = false;
  const publicReply = { op: "reply", id: y.id, version: yt.version, text: "¡Gracias!", confirmed: true };
  await assert.rejects(handle(publicReply));
  assert.deepEqual(await comments("fixture", youtube, publicReply), { accepted: true });
  assert.equal(mutations, 3);
  await assert.rejects(comments("fixture", youtube, publicReply));
  assert.match((await manualSuggestion("programa")).text, /fisiofitteam\.com\/metodo/);

  assert.deepEqual(
    (await read()).items.map((x) => x.locked),
    [true, false, true],
  );
});
