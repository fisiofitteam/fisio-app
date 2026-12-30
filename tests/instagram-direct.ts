import test from "node:test";
import assert from "node:assert/strict";
import type { InstagramPost } from "@prisma/client";
import {
  blocked,
  dateTime,
  directFile,
  fingerprint,
  invalidFiles,
  localDue,
  minute,
  operation,
  type Piece,
} from "../lib/instagram-direct";
import { runPost } from "../lib/instagram-run";
import { instagramKind } from "../lib/instagram-format";

const due = localDue("2027-01-05", "13:00")!;
const mp4 = "25972494-6842-4c48-b365-17e655a93920.mp4",
  cover = mp4.replace("mp4", "jpg");
const draft = { files: [mp4], cover, caption: "RECUPERA", ai: false };
test("La hora de Madrid es explícita. Evita minutos inexistentes y ambiguos.", () => {
  assert.equal(due.toISOString(), "2027-01-05T12:00:00.000Z");
  assert.equal(localDue("2027-06-05", "20:37")!.toISOString(), "2027-06-05T18:37:00.000Z");
  assert.equal(localDue("2027-03-28", "02:35"), null);
  assert.equal(localDue("2027-10-31", "02:00"), null);
  assert.deepEqual(dateTime(due), { date: "2027-01-05", time: "13:00" });
});
test("Solo archivos privados válidos y compatibles. Sin importación de enlaces", () => {
  assert.equal(instagramKind("infographic"), "image");
  assert.equal(instagramKind("live"), null);
  assert.equal(instagramKind("case_reel"), "reel");
  assert.equal(instagramKind("value_carousel"), "carousel");
  const save = { ...draft, op: "save", pieceId: "a", revision: 0, ...dateTime(due) };
  assert.ok(operation.safeParse(save).success);
  assert.ok(!operation.safeParse({ ...save, files: ["https://example.org"] }).success);
  assert.ok(invalidFiles("image", draft, true));
  assert.ok(invalidFiles("carousel", { ...draft, cover: "", files: [cover, cover] }, true));
  assert.equal(
    invalidFiles("carousel", { ...draft, cover: "", files: [cover, "b" + cover.slice(1)] }, true),
    "",
  );
  assert.ok(invalidFiles("story", draft, true));
  assert.equal(invalidFiles("story", { ...draft, caption: "", cover: "" }, true), "");
  assert.ok(invalidFiles("reel", { ...draft, files: [] }, true));
  assert.equal(invalidFiles("reel", draft, true), "");
});
function fixture() {
  const p: Piece = {
    id: "test",
    title: "A",
    format: "reel",
    dayOfWeek: 2,
    week: { startDate: new Date("2027-01-04") },
    caption: null,
    finalFileUrl: null,
    dmKeyword: null,
    status: "recorded",
    igMediaId: null,
    assignedCaseId: null,
    consentSigned: false,
  };
  const row: InstagramPost = {
    id: "post",
    pieceId: p.id,
    phase: "queued",
    due,
    revision: 1,
    owner: "ceo",
    nextAt: new Date(+due - 10 * minute),
    payload: JSON.stringify({ ...draft, snapshot: fingerprint(p), rights: true }),
    gate: null,
    issue: null,
    link: null,
    approvedAt: new Date(+due - 60 * minute),
    mediaId: null,
    container: null,
    kind: "reel",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const ctx = {
    t: +due - 10 * minute,
    trial: false,
    notices: 0,
    sends: 0,
    creates: 0,
    status: "FINISHED",
    timeout: false,
    loseLink: false,
  };
  const db = {
    contentPiece: {
      findUnique: async () => p,
      findFirst: async () => null,
      updateMany: async ({ data }: any) => {
        Object.assign(p, data);
        return { count: 1 };
      },
    },
    organicTrial: { findUnique: async () => (ctx.trial ? { id: "A" } : null) },
    professional: { findFirst: async () => ({ id: "ceo" }) },
    instagramPost: {
      updateMany: async ({ where, data }: any) => {
        if (where.id !== row.id || where.phase !== row.phase || where.revision !== row.revision)
          return { count: 0 };
        Object.assign(row, data, { revision: row.revision + 1 });
        return { count: 1 };
      },
    },
    teamNotification: {
      createMany: async ({ data }: any) => {
        assert.equal(data[0].targetProfessionalId, "ceo");
        ctx.notices++;
      },
    },
    $transaction: async (fn: any) => fn(db),
  };
  const api = {
    createDirectContainer: async (args: any) => {
      assert.equal(args.caption, "RECUPERA");
      assert.ok(args.urls[0].includes("direct=1"));
      ctx.creates++;
      return "container";
    },
    readContainer: async () => ({ status: ctx.status, message: "" }),
    publishContainer: async () => {
      ctx.sends++;
      if (ctx.timeout) throw Error("timeout");
      return "media";
    },
    readDirectPublished: async () => {
      if (ctx.loseLink) throw Error();
      return { permalink: "https://instagram.com/reel/abc", published: due.toISOString() };
    },
  };
  return { ctx, row, p, tick: () => runPost({ ...row }, db as any, api, () => ctx.t) };
}
test("Doble cron, preparación privada y un único envío, vínculo y aviso a la hora prevista", async () => {
  const { ctx, row, p, tick } = fixture();
  ctx.t -= 1;
  await tick();
  assert.equal(ctx.creates, 0);
  ctx.t++;
  await Promise.all([tick(), tick()]);
  assert.equal(ctx.creates, 1);
  assert.equal(row.phase, "processing");
  assert.equal(ctx.sends, 0);
  const gate = row.gate!;
  assert.equal(directFile(row, gate, "0", ctx.t), mp4);
  assert.equal(directFile(row, gate, "cover", ctx.t), cover);
  assert.equal(directFile(row, "otro", "0", ctx.t), null);
  assert.equal(directFile(row, gate, "1", ctx.t), null);
  assert.equal(directFile(row, gate, "0", ctx.t + 50 * minute), null);
  ctx.t = +due - 1;
  await tick();
  assert.equal(ctx.sends, 0);
  ctx.t++;
  await Promise.all([tick(), tick()]);
  await tick();
  assert.equal(ctx.sends, 1);
  assert.equal(ctx.notices, 1);
  assert.equal(p.status, "published");
  assert.equal(p.igMediaId, "media");
  assert.equal(row.phase, "posted");
  assert.equal(row.nextAt, null);
  assert.equal(directFile(row, gate, "0", ctx.t), null);
});
test("Si cambian permisos, fecha, contenido, pruebas o estado se detiene antes del envío", async () => {
  for (const key of [
    "case",
    "date",
    "content",
    "trial",
    "published",
    "late",
    "rights",
    "invalid",
    "paused",
  ]) {
    const { ctx, row, p, tick } = fixture();
    assert.equal(blocked(p, false), "");
    await tick();
    ctx.t = +due;
    if (key === "case") p.assignedCaseId = "case";
    if (key === "date") p.dayOfWeek++;
    if (key === "content") p.caption = "Otro";
    if (key === "trial") ctx.trial = true;
    if (key === "published") p.igMediaId = "x";
    if (key === "late") ctx.t += 16 * minute;
    if (key === "rights") row.approvedAt = null;
    if (key === "invalid") ctx.status = "ERROR";
    if (key === "paused") p.status = "archived";
    await tick();
    assert.equal(ctx.sends, 0, key);
    assert.equal(row.phase, "stopped", key);
    assert.equal(row.gate, null);
    assert.equal(ctx.notices, 1);
  }
});
test("Un timeout o un envío interrumpido no se reintenta a ciegas. Se reanuda con ID si existe", async () => {
  for (const mode of ["timeout", "interrupted", "confirmed", "link", "already", "cancel"]) {
    const { ctx, row, p, tick } = fixture();
    await tick();
    ctx.t = +due;
    if (mode === "cancel") {
      row.revision++;
      row.phase = "draft";
      row.approvedAt = null;
      row.nextAt = null;
    }
    if (mode === "already") ctx.status = "PUBLISHED";
    if (mode === "timeout") ctx.timeout = true;
    if (mode === "link") ctx.loseLink = true;
    if (mode === "interrupted" || mode === "confirmed") row.phase = "sending";
    if (mode === "confirmed") row.mediaId = "media";
    await tick();
    ctx.t += 7 * minute;
    await tick();
    assert.equal(ctx.sends, mode === "timeout" || mode === "link" ? 1 : 0);
    if (mode === "cancel") {
      assert.equal(ctx.notices, 0);
      continue;
    }
    const confirmed = mode === "confirmed" || mode === "link";
    assert.equal(row.phase, confirmed ? "posted" : "uncertain");
    assert.equal(ctx.notices, 1);
    assert.equal(p.igMediaId, confirmed ? "media" : null);
  }
});
test("Espera el procesamiento de Meta sin publicar antes de tiempo", async () => {
  const { ctx, row, tick } = fixture();
  await tick();
  ctx.t = +due;
  ctx.status = "IN_PROGRESS";
  await tick();
  assert.equal(ctx.sends, 0);
  assert.equal(row.phase, "processing");
  ctx.t += minute;
  ctx.status = "FINISHED";
  await tick();
  assert.equal(ctx.sends, 1);
});
