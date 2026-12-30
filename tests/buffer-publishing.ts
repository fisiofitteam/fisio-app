import assert from "node:assert/strict";
import test from "node:test";
import type { RemotePost, Channel } from "../lib/buffer-transport";
test("Solo orgánicos, versión A, confirmación, concurrencia y estado independiente por red", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("La prueba no puede salir a Internet");
  });
  const fakeKey = "buffer-test-personal";
  const a = "11111111-2222-4333-8444-555555555555.mp4",
    b = "11111111-2222-4333-8444-555555555556.mp4";
  const trial = {
    pieceId: "piece",
    shareAt: new Date("2099-01-03T19:00Z"),
    payload: JSON.stringify({
      cuts: [
        { name: "B", video: b },
        { name: "A", video: a },
      ],
      shared: "B",
      caption: "hecho",
      ai: false,
    }),
  };
  const p = {
    id: "piece",
    week: { startDate: new Date("2098-12-29") },
    dayOfWeek: 6,
    title: "Test",
    hook: "hook",
    caption: "test",
    assignedCaseId: null as string | null,
    consentSigned: false,
  };
  const channels: Channel[] = [
    { id: "tk", name: "test", service: "tiktok", org: "org", blocked: false },
    { id: "yt", name: "canal", service: "youtube", org: "org", blocked: false, hasActiveMemberDevice: true },
  ];
  const connection = {
    owner: "ceo",
    revision: 4,
    youtubeMode: "notification",
    secret: "encrypted",
    channels: JSON.stringify({ channels, selected: { tiktok: "tk", youtube: "yt" } }),
  };
  const rows: any[] = [];
  const uploads: string[] = [],
    sends: string[] = [];
  const db = {
    contentPiece: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where.format.in, ["reel", "value_reel"]);
        return [p];
      },
    },
    organicTrial: { findMany: async () => [trial] },
    bufferConnection: { findUnique: async () => connection },
    bufferPublication: {
      findMany: async ({ where }: any) =>
        rows.filter((r) => !where.owner || where.owner === r.owner).map((r) => ({ ...r })),
      create: async ({ data }: any) => {
        rows.push({ ...data, id: "post" + rows.length, revision: 1 });
      },
      updateMany: async ({ where, data }: any) => {
        const row = rows.find((r) =>
          Object.entries(where).every(([k, v]) =>
            v && typeof v === "object" ? (v as any).in.includes(r[k]) : r[k] === v,
          ),
        );
        if (!row) return { count: 0 };
        Object.assign(row, {
          ...data,
          revision: data.revision?.increment ? row.revision + 1 : data.revision,
        });
        return { count: 1 };
      },
    },
    teamNotification: { createMany: async () => ({ count: 1 }) },
    $transaction: async (fn: Function) => fn(db),
  };
  const mock = (name: string, overrides: object) => {
    const path = require.resolve("../lib/" + name);
    const saved = require.cache[path];
    const prev = name === "prisma" ? {} : require(path);
    require.cache[path] = { ...require.cache[path], exports: { ...prev, ...overrides } } as NodeModule;
    t.after(() => {
      if (saved) require.cache[path] = saved;
      else delete require.cache[path];
    });
  };
  mock("prisma", { prisma: db });
  mock("encryption", { decrypt: () => fakeKey });
  mock("organic-storage", { inspectFile: async () => ({}) });
  const { BufferError } = require("../lib/buffer-transport");
  mock("buffer-transport", {
    listChannels: async () => channels,
    uploadVideo: async (_k: string, _o: string, file: string) => {
      uploads.push(file);
      return { id: "asset", durationMs: 43000, height: 1920, width: 1080 };
    },
    schedulePost: async (_k: string, plan: any) => {
      sends.push(plan.channel.service + ":" + plan.schedulingType);
      if (plan.channel.service === "youtube") throw new BufferError("timeout", true);
      return {
        id: "post-tt",
        channelId: "tk",
        status: "scheduled",
        dueAt: plan.dueAt,
        externalLink: null,
        schedulingType: "automatic",
      };
    },
  });
  const { handleBuffer, remoteState, sourceOf, nextBufferCheck, renewalDay } =
    await import("../lib/buffer-publishing");
  const checkTime = new Date("2027-01-26T08:00:00Z");
  assert.equal(renewalDay("2027-01-29", checkTime), true);
  assert.equal(renewalDay("2027-01-30", checkTime), false);
  assert.equal(renewalDay("2027-01-29", new Date("2027-01-26T07:59:00Z")), false);
  assert.equal(nextBufferCheck(checkTime, true, +checkTime + 72 * 3600000), null);
  assert.equal(
    nextBufferCheck(checkTime, true, +checkTime + 25 * 3600000)?.getTime(),
    +checkTime + 37 * 3600000,
  );
  const run = (o: object) => handleBuffer("ceo", o);
  const list = JSON.stringify(await run({ op: "list" }));
  assert.ok(!list.includes(fakeKey) && !list.includes("encrypted") && !list.includes(b));
  assert.equal(sourceOf(p, trial, []).video, a);
  assert.equal(
    sourceOf(p, { ...trial, payload: JSON.stringify({ cuts: [{ name: "B", video: b }] }) }, []).video,
    "",
  );
  const items = ["tiktok", "youtube"].map((network) => ({
    network,
    at: "2099-01-03T20:00",
    text: "Hola",
    title: "Saludo",
    promo: true,
    ai: false,
    revision: 0,
  }));
  const save = { op: "save", pieceId: p.id, video: a, items };
  await assert.rejects(run({ ...save, video: b }));
  await assert.rejects(run({ ...save, items: [items[0], items[0]] }));
  await assert.rejects(run({ ...save, promo: true }));
  await assert.rejects(run({ ...save, items: [{ ...items[0], at: "2027-03-28T02:30" }] }));
  await run(save);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].scheduled.toISOString(), "2099-01-03T19:00:00.000Z");
  assert.equal(sends.length + uploads.length, 0);
  const schedule = {
    op: "schedule",
    pieceId: p.id,
    revision: 4,
    reviewed: true,
    items: items.map((x) => ({ network: x.network, revision: 1 })),
  };
  await assert.rejects(run({ ...schedule, reviewed: false }));
  await assert.rejects(run({ ...schedule, revision: 3 }));
  p.assignedCaseId = "without-consent";
  await assert.rejects(run(schedule));
  p.assignedCaseId = null;
  const previous = trial.payload;
  trial.payload = JSON.stringify({ cuts: [{ name: "A", video: b }] });
  await assert.rejects(run(schedule));
  trial.payload = previous;
  assert.equal(sends.length + uploads.length, 0);
  await run(schedule);
  assert.deepEqual(uploads, [a]);
  assert.deepEqual(sends, ["tiktok:automatic", "youtube:notification"]);
  assert.deepEqual(
    rows.map((x) => x.phase),
    ["scheduled", "review"],
  );
  await assert.rejects(run(schedule));
  assert.equal(sends.length, 2);
  const sent: RemotePost = {
    id: "x",
    channelId: "yt",
    dueAt: null,
    status: "sent",
    externalLink: null,
    notificationStatus: "notified",
  };
  assert.equal(remoteState(sent, "notification", new Date()).phase, "notice");
  assert.equal(
    remoteState({ ...sent, notificationStatus: "markedAsPublished" }, "notification", new Date()).phase,
    "sent",
  );
  assert.equal(remoteState({ ...sent, notificationStatus: null }, "automatic", new Date()).phase, "sent");
  assert.equal(remoteState({ ...sent, status: "error" }, "automatic", new Date()).phase, "failed");
});
