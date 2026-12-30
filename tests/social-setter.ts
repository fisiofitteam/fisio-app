import test from "node:test";
import assert from "node:assert/strict";

test("CEO, selección, filtros, avisos y reserva única en las dos redes", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("La prueba no puede salir a Internet");
  });
  type Row = Record<string, any>;
  const setters: Row[] = [],
    history: Row[] = [],
    alerts: Row[] = [],
    sent: string[] = [];
  const channels = ["tiktok", "youtube"].map((service) => ({
    id: service,
    name: service,
    service,
    org: "org",
    blocked: false,
  }));
  const selected = { tiktok: "tiktok", youtube: "youtube" };
  const match = (row: Row, where: Row) =>
    Object.entries(where).every(([k, v]) =>
      v?.lte
        ? row[k] != null && row[k] <= v.lte
        : v?.lt
          ? row[k] < v.lt
          : v?.in
            ? v.in.includes(row[k])
            : row[k] === v,
    );
  const table = (rows: Row[]) => ({
    create: async ({ data }: Row) => rows.push({ ...data, revision: 1 }),
    findUnique: async ({ where }: Row) => rows.find((x) => match(x, where.owner_network)),
    findFirst: async ({ where }: Row) => rows.find((x) => match(x, where)),
    findMany: async ({ where }: Row) => rows.filter((x) => match(x, where)).map((x) => ({ ...x })),
    createMany: async ({ data }: Row) => {
      if (rows.some((x) => x.id === data[0].id)) return { count: 0 };
      rows.push({ createdAt: new Date(), ...data[0] });
      return { count: 1 };
    },
    update: async ({ where, data }: Row) => Object.assign(rows.find((x) => match(x, where))!, data),
    updateMany: async ({ where, data }: Row) => {
      const a = rows.filter((x) => match(x, where));
      for (const row of a)
        Object.assign(row, data, { revision: data.revision?.increment ? row.revision + 1 : row.revision });
      return { count: a.length };
    },
    deleteMany: async ({ where }: Row) => {
      const old = rows.length;
      for (let i = old - 1; i >= 0; i--) if (match(rows[i], where)) rows.splice(i, 1);
      return { count: old - rows.length };
    },
  });
  const db = {
    $transaction: async (fn: Function) => fn(db),
    professional: { findFirst: async ({ where }: Row) => where.id === "ceo" },
    socialSetter: table(setters),
    socialReply: table(history),
    teamNotification: table(alerts),
    bufferConnection: {
      findUnique: async () => ({ secret: "secret", channels: JSON.stringify({ channels, selected }) }),
    },
  };
  function mock(name: string, exports: Row) {
    const path = require.resolve("../lib/" + name),
      saved = require.cache[path];
    require.cache[path] = { ...saved, exports } as NodeModule;
    t.after(() => {
      if (saved) require.cache[path] = saved;
      else delete require.cache[path];
    });
  }
  const start = Date.now() - 40000;
  const msg = (id: string, text = "RECUPERA", options: Row = {}) => ({
    id,
    text,
    topLevel: true,
    version: "123",
    url: null,
    publishedAt: new Date(start + 1000).toISOString(),
    ...options,
  });
  let list = [
    msg("info", "Info"),
    msg("link"),
    msg("old", "info", { publishedAt: new Date(start - 500).toISOString() }),
    msg("child", "gracias", { topLevel: false }),
    msg("bad", "info", { locked: true }),
    msg("nodate", "gracias", { publishedAt: null }),
    msg("clinical", "Me duele el hombro"),
    msg("critic", "Vaya timo"),
    msg("unknown", "¡Ales!"),
    msg("doubt", "Gracias"),
  ];
  let open = true;
  mock("prisma", { prisma: db });
  mock("encryption", {
    encrypt: (v: string) => "mock:" + v,
    decrypt: (v: string) => (v.startsWith("mock:") ? v.slice(5) : "token"),
  });
  let revoked = false;
  mock("setter-oauth", {
    youtubeAccess: async () => "access",
    YouTubeRevoked: class extends Error {},
    youtubeRevoke: async (s: string) => {
      assert.equal(s, "topsecret");
      revoked = true;
    },
  });
  mock("buffer-comments", {
    registrationAvailable: async () => open,
    comments: async (_: string, c: Row, body: Row, check: () => Promise<boolean>) => {
      if (body.op === "comments") return { items: list, after: null };
      if (body.id === "closed") open = false;
      if (body.id === "paused") setters[0].enabled = false;
      if (!(await check())) throw Error("detenido");
      sent.push(body.id);
      if (body.id === "doubt") throw Error("sin confirmación");
      return { accepted: true };
    },
  });
  mock("setter-youtube", {
    youtubeNew: async () => [{ ...msg("yt", "Mil gracias"), videoId: "video", threadId: "thread" }],
    youtubeReply: async (
      _: string,
      channel: string,
      c: Row,
      answer: string,
      check: () => Promise<boolean>,
    ) => {
      assert.equal(channel, "UCtest");
      assert.equal(c.threadId, "thread");
      if (!(await check())) throw Error("detenido");
      sent.push(c.id);
    },
  });
  const { classify } = require("../lib/setter-claude");
  mock("setter-claude", { classify, compose: async (kind: string) => ({ text: kind, source: "Claude" }) });
  const { handleSetter, checkSetters } = await import("../lib/social-setter");
  const enable = (network: string, revision: number, channel = network) =>
    handleSetter("ceo", { op: "toggleSetter", network, enabled: true, revision, channel });
  await assert.rejects(handleSetter("wrong", { op: "setter" }));
  await assert.rejects(enable("tiktok", 0, "wrong"));
  await assert.rejects(enable("youtube", 0));
  const result = await enable("tiktok", 0);
  assert.equal(result.accounts[0].enabled, true);
  await assert.rejects(enable("tiktok", 0));
  process.env.GOOGLE_REDIRECT_URI = "https://app.example.org/api/google/callback";
  process.env.GOOGLE_CLIENT_ID = "123456789-test.apps.googleusercontent.com";
  const upload = {
    op: "youtubeClient",
    revision: 0,
    channel: "youtube",
    web: {
      client_id: "987654321-testing11.apps.googleusercontent.com",
      client_secret: "fake-secret-123456",
      redirect_uris: [process.env.GOOGLE_REDIRECT_URI],
    },
  };
  await assert.rejects(
    handleSetter("ceo", { ...upload, web: { ...upload.web, redirect_uris: ["https://invalid.example"] } }),
  );
  await assert.rejects(
    handleSetter("ceo", {
      ...upload,
      web: { ...upload.web, client_id: "123456789-testing11.apps.googleusercontent.com" },
    }),
  );
  const config = await handleSetter("ceo", upload);
  assert.equal(config.projectNumber, "987654321");
  assert.equal(config.accounts[1].connected, false);
  assert.ok(!JSON.stringify(config).includes("fake-secret"));
  await assert.rejects(handleSetter("ceo", upload));
  Object.assign(setters[1], {
    owner: "ceo",
    channel: "youtube",
    network: "youtube",
    youtubeId: "UCtest",
    refreshSecret: "topsecret",
    enabled: false,
    revision: 2,
  });
  assert.ok(!JSON.stringify(await enable("youtube", 2)).includes("topsecret"));
  for (const r of setters) r.since = new Date(start);
  const tick = async () => {
    for (const r of setters) r.nextCheck = new Date(0);
    return checkSetters();
  };
  await Promise.all([checkSetters(), checkSetters()]);
  assert.deepEqual(sent.sort(), ["doubt", "info", "link", "yt"]);
  assert.equal(history.filter((x) => x.phase === "review").length, 3);
  assert.equal(history.filter((x) => x.phase === "uncertain").length, 1);
  assert.equal(alerts.length, 4);
  assert.ok(!JSON.stringify([history, alerts]).includes("hombro"));
  assert.equal((await checkSetters()).checked, 0);
  await tick();
  assert.equal(sent.length, 4);
  list = [msg("closed"), msg("paused", "Info")];
  await tick();
  assert.equal(sent.length, 4);
  assert.equal(alerts.length, 6);
  await handleSetter("ceo", { op: "disconnectYoutube", revision: 3 });
  assert.equal(revoked, true);
  assert.ok(history.length > 0 && history.every((r) => r.network === "tiktok"));
  assert.equal(setters[1].enabled, false);
  assert.equal(setters[1].refreshSecret, null);
  assert.equal((await tick()).checked, 0);
  await enable("tiktok", 1);
  selected.tiktok = "new";
  assert.equal((await tick()).errors, 1);
  assert.equal(sent.length, 4);
});
