import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import {
  calendarDate,
  currentPiece,
  cleanTrial,
  retainPreviews,
  timetable,
  versionNames,
  styles,
  type Experiment,
} from "@/lib/organic-trials";
import { pieceFields } from "@/lib/organic-run";
import { keyPattern, uploadTicket, inspectFile } from "@/lib/organic-storage";
import { publishingCheck } from "@/lib/trial-publish";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const conflict = () => fail("La ficha cambió. Actualiza el calendario antes de continuar.", 409);
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const ref = { id: key, revision: z.number().int().positive() };
const operations = z.discriminatedUnion("op", [
  z.object({ op: z.literal("ticket"), ext: z.enum(["mp4", "jpg"]) }),
  z.object({
    op: z.literal("draft"),
    pieceId: key,
    revision: z.number().int().min(0),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    keyword: z.string().trim().max(40),
    goal: z.enum(["leads", "follows", "shares"]),
    caption: z.string().trim().min(1).max(2200),
    ai: z.boolean(),
    cuts: z
      .array(
        z.object({
          video: z.string().regex(keyPattern).endsWith(".mp4"),
          cover: z.union([z.literal(""), z.string().regex(keyPattern).endsWith(".jpg")]),
          style: z.string().refine((x) => styles.includes(x)),
        }),
      )
      .min(2)
      .max(versionNames.length),
  }),
  z.object({ op: z.literal("approve"), ...ref, account: z.literal("fisiofitcross") }),
  z.object({ op: z.literal("cancel"), ...ref }),
  z.object({ op: z.literal("shared"), ...ref, name: z.enum(versionNames) }),
]);
export async function GET(req: Request) {
  if ((await getActiveProfessional())?.role !== "ceo") return fail("Solo dirección.", 403);
  const q = new URL(req.url).searchParams,
    id = q.get("id"),
    pieceId = q.get("piece");
  if (!key.safeParse(id || pieceId).success) return fail("Selecciona una pieza.");
  const row = await prisma.organicTrial.findUnique({ where: id ? { id } : { pieceId: pieceId! } });
  if (id && !row) return fail("Prueba no encontrada.", 404);
  const piece = await prisma.contentPiece.findUnique({
    where: { id: row?.pieceId || pieceId! },
    select: pieceFields,
  });
  if (!piece && !row) return fail("Pieza no encontrada.", 404);
  const data: Experiment | undefined = row ? JSON.parse(row.payload) : undefined;
  return reply({
    piece: piece
      ? {
          id: piece.id,
          title: piece.title,
          day: calendarDate(piece),
          caption: piece.caption,
          keyword: piece.dmKeyword,
        }
      : null,
    row:
      row && data
        ? {
            id: row.id,
            title: row.title,
            shareAt: row.shareAt,
            status: row.status,
            revision: row.revision,
            data: cleanTrial(data),
            valid: currentPiece(piece, row.shareAt),
          }
        : null,
  });
}
export async function POST(req: Request) {
  const actor = await getActiveProfessional();
  if (actor?.role !== "ceo") return fail("Solo dirección.", 403);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return fail("Origen no válido.", 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 32000
  )
    return fail("Petición no válida.");
  const parsed = operations.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Revisa el texto, los archivos y la hora del reel.");
  const op = parsed.data;
  try {
    if (op.op === "ticket") return reply(await uploadTicket(op.ext));
    if (op.op === "draft") {
      const piece = await prisma.contentPiece.findUnique({ where: { id: op.pieceId }, select: pieceFields });
      if (!piece) return fail("No encontramos la pieza.");
      const schedule = timetable(calendarDate(piece), op.time, op.cuts.length);
      if (!schedule || !currentPiece(piece, schedule.shareAt))
        return fail("Revisa fecha, estado y permisos de la pieza.");
      const keyword = op.goal === "leads" ? op.keyword.toUpperCase() : "";
      if (op.goal === "leads" && !/^[\p{L}\p{N}_]+$/u.test(keyword))
        return fail("Indica una sola palabra para contar los comentarios.");
      if (new Set(op.cuts.map((c) => c.video)).size !== op.cuts.length)
        return fail("Elige vídeos diferentes.");
      const data: Experiment = {
        keyword,
        goal: op.goal,
        caption: op.caption,
        ai: op.ai,
        cuts: op.cuts.map((c, i) => ({ ...c, phase: "queued", due: schedule.due[i], name: versionNames[i] })),
      };
      const fields = {
        pieceId: piece.id,
        title: piece.title || "Reel",
        shareAt: schedule.shareAt,
        payload: JSON.stringify(data),
      };
      if (!op.revision) {
        const created = await prisma.$transaction(
          async (tx) => {
            if (await tx.instagramPost.findUnique({ where: { pieceId: piece.id }, select: { id: true } }))
              return null;
            return tx.organicTrial.create({ data: fields });
          },
          { isolationLevel: "Serializable" },
        );
        if (!created)
          return fail(
            "Esta pieza tiene una publicación directa en Instagram. Cancélala y elimina su borrador antes de crear versiones.",
            409,
          );
        return reply({ id: created.id });
      }
      const previous = await prisma.organicTrial.findUnique({
        where: { pieceId: piece.id },
        select: { revision: true, payload: true, status: true },
      });
      if (!previous || previous.revision !== op.revision || previous.status !== "draft") return conflict();
      fields.payload = JSON.stringify(retainPreviews(data, JSON.parse(previous.payload)));
      const result = await prisma.organicTrial.updateMany({
        where: { pieceId: piece.id, revision: op.revision, status: "draft" },
        data: { ...fields, revision: { increment: 1 } },
      });
      if (!result.count) return conflict();
      return reply({ pieceId: piece.id });
    }
    const row = await prisma.organicTrial.findUnique({ where: { id: op.id } });
    if (!row || row.revision !== op.revision) return conflict();
    const data: Experiment = JSON.parse(row.payload),
      where = { id: row.id, revision: row.revision, status: row.status },
      revision = { increment: 1 };
    if (op.op === "approve") {
      if (row.status !== "draft") return conflict();
      const first = Date.parse(data.cuts[0].due);
      if (!Number.isFinite(first) || first < Date.now() + 15 * 60000)
        return fail("No queda margen para comparar a las 24 h. Cambia la hora o el día en el calendario.");
      if (!data.cuts.every((c) => c.phase === "queued" && !c.media && !c.container)) return conflict();
      const piece = await prisma.contentPiece.findUnique({ where: { id: row.pieceId }, select: pieceFields });
      if (!currentPiece(piece, row.shareAt)) return fail("El calendario cambió. Revisa y guarda de nuevo.");
      const check = await publishingCheck();
      if (!check.ok) return fail(check.message);
      await Promise.all(
        data.cuts
          .flatMap((c) => [c.video, c.cover])
          .filter(Boolean)
          .map(inspectFile),
      );
      const result = await prisma.organicTrial.updateMany({
        where,
        data: {
          revision,
          status: "active",
          approvedAt: new Date(),
          approvedBy: actor.id,
          nextAt: new Date(first - 10 * 60000),
        },
      });
      if (!result.count) return conflict();
      return reply({ ok: true });
    }
    if (op.op === "cancel") {
      if (row.status !== "active") return conflict();
      if (data.cuts.some((c) => c.phase === "sending"))
        return fail("Envío en curso. Espera a que termine antes de parar las demás versiones.");
      const started = data.cuts.some((c) => c.media || c.phase === "uncertain");
      for (const c of data.cuts) {
        if (!c.media && c.phase !== "uncertain") {
          c.phase = started ? "stopped" : "queued";
          delete c.container;
          delete c.gate;
          delete c.error;
        }
      }
      const result = await prisma.organicTrial.updateMany({
        where,
        data: {
          revision,
          nextAt: null,
          payload: JSON.stringify(data),
          status: started ? "cancelled" : "draft",
          ...(!started ? { approvedBy: null, approvedAt: null } : {}),
        },
      });
      if (!result.count) return conflict();
      return reply({ ok: true });
    }
    const cut = data.cuts.find((c) => c.name === op.name);
    if (row.status !== "review" || !cut?.media || !cut.url || data.issue)
      return fail("No se puede asociar esta publicación a la pieza.");
    const media = cut.media;
    data.shared = cut.name;
    data.sharedAt = new Date().toISOString();
    await prisma.$transaction(async (tx) => {
      if (await tx.contentPiece.findFirst({ where: { igMediaId: media }, select: { id: true } }))
        throw Error("conflict");
      const update = await tx.organicTrial.updateMany({
        where,
        data: { revision, status: "shared", payload: JSON.stringify(data) },
      });
      if (!update.count) throw Error("conflict");
      const p = await tx.contentPiece.findUnique({ where: { id: row.pieceId }, select: pieceFields });
      if (!currentPiece(p, row.shareAt)) throw Error("conflict");
      await tx.contentPiece.update({
        where: { id: row.pieceId, igMediaId: null },
        data: { igMediaId: media, status: "published" },
      });
    });
    return reply({ ok: true });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002" || (err as Error)?.message === "conflict")
      return conflict();
    return fail("No se pudo completar la operación. Comprueba los archivos y vuelve a intentarlo.", 503);
  }
}
