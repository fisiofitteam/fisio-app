// node --import tsx tests/organic-run.ts
// Ni el cliente de Prisma ni el transporte de Instagram se usan en esta prueba.
import assert from "node:assert/strict";
import test from "node:test";
import type { OrganicTrial } from "@prisma/client";
import { hour, timetable, versionNames, type Experiment } from "../lib/organic-trials";

test("Desde la aprobación hasta el aviso de compartir, sin publicar en el feed ni reenviar a ciegas", async (t) => {
  const account = "17840000000000001",
    founder = "test-founder";
  const minute = 60000;
  const config = {
    META_ACCESS_TOKEN: "test-token",
    META_IG_USER_ID: account,
    META_GRAPH_VERSION: "v27.0",
    GROK_CEO_FOUNDER_ID: founder,
  };
  const old = { ...process.env };
  Object.assign(process.env, config);
  const oldPrisma = Reflect.get(globalThis, "prisma");
  t.after(() => {
    for (const key of Object.keys(config)) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
    if (oldPrisma === undefined) Reflect.deleteProperty(globalThis, "prisma");
    else Object.assign(globalThis, { prisma: oldPrisma });
  });

  let row: OrganicTrial;
  let dayOfWeek = 1;
  const state = (): Experiment => JSON.parse(row.payload);
  const notices: { title: string; body: string; actionUrl: string; targetProfessionalId: string }[] = [];
  const db = {
    organicTrial: {
      async findMany({ where }: { where: { status: string; nextAt: { lte: Date } } }) {
        return row.status === where.status && row.nextAt && row.nextAt <= where.nextAt.lte
          ? [{ ...row }]
          : [];
      },
      async updateMany({
        where,
        data,
      }: {
        where: Pick<OrganicTrial, "revision" | "id" | "status">;
        data: Partial<Omit<OrganicTrial, "revision">> & { revision: { increment: number } };
      }) {
        if (row.id !== where.id || row.revision !== where.revision || row.status !== where.status)
          return { count: 0 };
        row = { ...row, ...data, revision: row.revision + data.revision.increment };
        return { count: 1 };
      },
    },
    contentPiece: {
      async findUnique() {
        return {
          id: "piece",
          week: { startDate: new Date("2027-01-04T00:00:00Z") },
          dayOfWeek,
          format: "reel",
          status: "ready",
          igMediaId: null,
          assignedCaseId: null,
          consentSigned: false,
        };
      },
    },
    professional: {
      async findMany() {
        return [{ id: founder, fullName: "Test" }];
      },
    },
    teamNotification: {
      async createMany({ data }: { data: typeof notices }) {
        notices.push(...data);
        return { count: data.length };
      },
    },
  };
  Object.assign(globalThis, { prisma: db });

  const created: Record<string, unknown>[] = [],
    sent: string[] = [],
    committed: string[] = [];
  const containers = ["17000000000000001", "17000000000000002", "17000000000000003"];
  const ids = ["18000000000000001", "18000000000000002"];
  const sampled: number[] = [];
  const unknown: string[] = [];
  const json = (v: unknown) => Response.json(v);
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    const url = new URL(String(input)),
      path = url.pathname.replace(/^\/v27\.0\//, "");
    if (url.origin !== "https://graph.facebook.com") unknown.push(url.origin);
    if (init.method === "POST") {
      const body = JSON.parse(String(init.body));
      if (path === account + "/media") {
        created.push(body);
        return json({ id: containers[created.length - 1] });
      }
      if (path === account + "/media_publish") {
        const container = body.creation_id;
        sent.push(container);
        committed.push(state().cuts.find((c) => c.container === container)?.phase ?? "missing");
        if (row.id === "lost" && container === containers[2]) throw Error("Respuesta perdida · test-token");
        return json({ id: ids[containers.indexOf(container)] });
      }
    } else {
      if (path === account) return json({ id: account, username: "fisiofitcross" });
      if (path === account + "/content_publishing_limit")
        return json({ data: [{ quota_usage: 0, config: { quota_total: 10 } }] });
      if (containers.includes(path)) return json({ id: path, status_code: "FINISHED" });
      const [id, edge] = path.split("/");
      const index = ids.indexOf(id);
      if (index >= 0) {
        if (!edge)
          return json({
            id,
            username: "fisiofitcross",
            owner: { id: account },
            media_product_type: "REELS",
            permalink: "https://www.instagram.com/reel/trial_" + index + "/",
            timestamp: state().cuts[index].due,
          });
        if (edge === "insights") {
          if (url.searchParams.get("metric") === "follows") return json({ data: [] });
          sampled.push(Date.now());
          return json({
            data: [
              { name: "shares", values: [{ value: index === 4 ? 12 : index ? 5 : 6 }] },
              { name: "reach", values: [{ value: index ? 500 : 2000 }] },
            ],
          });
        }
      }
    }
    unknown.push(path);
    throw Error("Petición imprevista");
  });
  const { prisma } = await import("../lib/prisma");
  assert.equal(prisma, db);
  const { runOrganic, nextStep } = await import("../lib/organic-run");

  const { shareAt, due } = timetable("2027-01-04", "20:00", 2)!;
  const [a, b] = due.map((s) => Date.parse(s));
  const setup = (id: string, times = due): OrganicTrial => {
    const data: Experiment = {
      caption: "Prueba",
      keyword: "",
      goal: "shares",
      ai: false,
      cuts: times.map((time, i) => ({
        name: versionNames[i],
        style: "Otro",
        video: "clip" + i,
        cover: "",
        due: time,
        phase: "queued",
      })),
    };
    return {
      id,
      pieceId: "piece",
      title: "Ejemplo",
      status: "active",
      revision: 1,
      approvedBy: founder,
      approvedAt: new Date(a - hour),
      notifiedAt: null,
      createdAt: new Date(a - hour),
      updatedAt: new Date(a - hour),
      shareAt,
      nextAt: nextStep(data, shareAt, a - hour),
      payload: JSON.stringify(data),
    };
  };
  t.mock.timers.enable({ apis: ["Date"], now: a - hour });
  async function tick(time: number, checked = 1) {
    t.mock.timers.setTime(time);
    assert.deepEqual(await runOrganic(), { checked, errors: 0 });
  }

  row = setup("success");
  row.approvedAt = null;
  await tick(a - 10 * minute);
  assert.equal(created.length, 0);
  row = setup("success");
  await tick(a - 10 * minute);
  assert.equal(state().cuts[0].phase, "processing");
  await tick(a - 5 * minute, 0);
  assert.equal(sent.length, 0);
  await tick(a);
  assert.equal(state().cuts[0].phase, "posted");
  assert.equal(state().cuts[0].gate, undefined);
  await tick(b - 10 * minute);
  await tick(b);
  assert.deepEqual(sent, containers.slice(0, 2));
  assert.equal(created.length, 2);
  assert.equal(sampled.length, 0);

  await tick(a + 24 * hour - 1, 0);
  await tick(a + 24 * hour);
  assert.equal(state().cuts[1].sample, undefined);
  await tick(b + 24 * hour);
  assert.deepEqual(sampled, [a + 24 * hour, b + 24 * hour]);
  await tick(+shareAt - 1, 0);
  assert.equal(notices.length, 0);
  await tick(+shareAt);
  assert.equal(row.status, "review");
  assert.equal(row.notifiedAt?.getTime(), +shareAt);
  assert.equal(notices[0].targetProfessionalId, founder);
  assert.match(notices[0].title, /Versión B/); // 5/500 supera a 6/2000.
  assert.match(notices[0].body, /Compartir con todos/);
  assert.equal(notices[0].actionUrl, "/fisio/contenido/calendario?organic=success");
  await tick(+shareAt + 5 * minute, 0);
  assert.equal(notices.length, 1);

  row = setup("lost");
  await tick(a - 10 * minute);
  await tick(a);
  assert.equal(state().cuts[0].phase, "uncertain");
  assert.doesNotMatch(row.payload, /test-token/);
  const uncertain = row;
  // Incluso si se vuelve a seleccionar la misma fila, nunca hay otro envío.
  row = { ...uncertain, nextAt: new Date(a + minute) };
  await tick(a + minute);
  assert.equal(state().cuts[0].phase, "uncertain");
  dayOfWeek = 2;
  await tick(b - 10 * minute);
  assert.equal(state().cuts[1].phase, "stopped");
  assert.equal(notices.length, 2);
  assert.match(notices[1].title, /sin ganadora/);
  assert.deepEqual(sent, containers);
  assert.deepEqual(committed, ["sending", "sending", "sending"]);
  assert.equal(created.length, 3);
  for (const body of created) {
    assert.equal(body.media_type, "REELS");
    assert.equal(body.share_to_feed, false);
    assert.deepEqual(body.trial_params, { graduation_strategy: "MANUAL" });
    assert.match(
      String(body.video_url),
      /^https:\/\/app\.fisiofitteam\.com\/api\/integrations\/organic-media\?id=\w+&gate=[0-9a-f-]{36}$/,
    );
  }
  // Los cinco envíos y las cinco lecturas se simulan sin contactar con Meta.
  dayOfWeek = 1;
  sent.length = created.length = sampled.length = notices.length = 0;
  containers.splice(0, containers.length, ...versionNames.map((_, i) => "1750000000000000" + (i + 1)));
  ids.push("18000000000000003", "18000000000000004", "18000000000000005");
  const five = timetable("2027-01-04", "20:00", 5)!;
  row = setup("five", five.due);
  for (const date of five.due) {
    await tick(Date.parse(date) - 10 * minute);
    await tick(Date.parse(date));
  }
  assert.deepEqual(sent, containers);
  assert.equal(created.length, 5);
  assert.deepEqual(
    state().cuts.map((c) => c.media),
    ids,
  );
  for (const date of five.due) await tick(Date.parse(date) + 24 * hour);
  assert.deepEqual(
    sampled,
    five.due.map((d) => Date.parse(d) + 24 * hour),
  );
  assert.equal(notices.length, 0);
  await tick(+five.shareAt);
  await tick(+five.shareAt + 5 * minute, 0);
  assert.equal(notices.length, 1);
  assert.match(notices[0].title, /Versión E/);
  assert.equal(row.status, "review");
  assert.equal(sent.length, 5);
  assert.deepEqual(unknown, []);
});
