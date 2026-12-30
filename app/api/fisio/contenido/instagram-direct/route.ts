import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRealProfessional } from "@/lib/auth";
import { getActiveProfessional } from "@/lib/session";
import { publishingCheck } from "@/lib/trial-publish";
import { calendarDate } from "@/lib/organic-trials";
import { instagramKind } from "@/lib/instagram-format";
import { inspectFile, keyPattern } from "@/lib/organic-storage";
import {
  blocked,
  cancellable,
  dateTime,
  directFields,
  fingerprint,
  invalidFiles,
  localDue,
  minute,
  operation,
  payloadSchema,
  pieceKey,
} from "@/lib/instagram-direct";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const conflict = () => fail("La pieza ha cambiado. Vuelve a abrirla para revisar la última versión.", 409);
const checkAccount = async () =>
  process.env.VERCEL_ENV === "production"
    ? publishingCheck()
    : { ok: false, account: "", message: "Solo se puede programar desde la aplicación de producción." };

async function view(pieceId: string, owner: string) {
  const where = { pieceId };
  const [piece, row, trial, alternatives] = await Promise.all([
    prisma.contentPiece.findUnique({ where: { id: pieceId }, select: directFields }),
    prisma.instagramPost.findUnique({ where }),
    prisma.organicTrial.findUnique({ where, select: { id: true } }),
    prisma.bufferPublication.findMany({
      where: { pieceId, owner },
      select: { data: true, scheduled: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  if (!piece && !row) return fail("Pieza no encontrada.", 404);
  if (row && row.owner !== owner) return fail("Esta publicación pertenece a otra cuenta.", 403);
  const kind = piece && instagramKind(piece.format);
  if (!kind && !row) return fail("El formato no admite publicación directa.");
  const date = piece ? calendarDate(piece) : dateTime(row!.due).date;
  let time = "20:00",
    files: string[] = [],
    ai = false;
  // Sugerir el montaje único ya subido. Ninguna otra red autoriza el envío a Instagram.
  if (!row && !trial && kind === "reel")
    for (const other of alternatives) {
      const src = JSON.parse(other.data);
      if (src.source !== "single" || !keyPattern.test(src.video) || !src.video.endsWith(".mp4")) continue;
      files = [src.video];
      ai = src.ai === true;
      if (dateTime(other.scheduled).date === date) time = dateTime(other.scheduled).time;
      break;
    }
  const editing = !row || row.phase === "draft";
  const data = row ? payloadSchema.parse(JSON.parse(row.payload)) : null;
  const check = editing ? await checkAccount() : { ok: true, account: "fisiofitcross", message: "" };
  const issue =
    row?.issue ||
    (editing && data && piece && data.snapshot !== fingerprint(piece)
      ? "La ficha ha cambiado desde que guardaste el borrador. Revisa la fecha, los archivos y el texto."
      : check.ok
        ? ""
        : check.message);
  return reply({
    piece: {
      id: pieceId,
      title: piece?.title || "Publicación de Instagram",
      format: piece?.format || row?.kind,
      status: piece?.status || "",
    },
    kind: editing && kind ? kind : row?.kind,
    date: !editing && row ? dateTime(row.due).date : date,
    time: row ? dateTime(row.due).time : time,
    files: data?.files ?? files,
    cover: data?.cover || "",
    ai: data?.ai ?? ai,
    caption: data?.caption ?? (kind === "story" ? "" : piece?.caption || ""),
    phase: row?.phase || "draft",
    revision: row?.revision || 0,
    issue,
    link: row?.link || "",
    blocked: row?.phase === "posted" ? "" : blocked(piece, !!trial),
    ready: check.ok,
    account: check.account || "fisiofitcross",
  });
}
export async function GET(req: Request) {
  const actor = await getActiveProfessional();
  if (actor?.role !== "ceo") return fail("Solo dirección.", 403);
  const q = new URL(req.url).searchParams;
  if (q.get("list") === "1") {
    const [posts, trials] = await Promise.all([
      prisma.instagramPost.findMany({
        where: { owner: actor.id },
        select: { pieceId: true, phase: true, due: true, link: true },
      }),
      prisma.organicTrial.findMany({ select: { pieceId: true } }),
    ]);
    return reply({
      posts: posts.map(({ due, link, ...item }) => ({ ...item, ...dateTime(due), link: link || "" })),
      trials: trials.map((t) => t.pieceId),
    });
  }
  const id = pieceKey.safeParse(q.get("pieceId"));
  if (!id.success) return fail("Selecciona una pieza.");
  return view(id.data, actor.id);
}
export async function POST(req: Request) {
  const actor = await getActiveProfessional();
  if (actor?.role !== "ceo") return fail("Solo dirección.", 403);
  const origin = req.headers.get("origin");
  if (
    !origin ||
    origin !== new URL(req.url).origin ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return fail("Abre FisioFit desde su dirección habitual.", 403);
  const real = await getRealProfessional();
  if (real?.role !== "ceo" || real.id !== actor.id) return fail("Usa tu propia sesión de dirección.", 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 32000
  )
    return fail("Petición no válida.");
  const parsed = operation.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Revisa el texto, los archivos, la fecha y la hora.");
  const op = parsed.data;
  const { pieceId, revision } = op,
    owner = actor.id;
  const where = { pieceId, revision, owner, mediaId: null };
  try {
    if (op.op === "cancel") {
      const changed = await prisma.instagramPost.updateMany({
        where: { ...where, phase: { in: cancellable } },
        data: {
          phase: "draft",
          revision: { increment: 1 },
          nextAt: null,
          gate: null,
          container: null,
          approvedAt: null,
          issue: null,
        },
      });
      if (!changed.count) return conflict();
    } else if (op.op === "delete") {
      const changed = await prisma.instagramPost.deleteMany({ where: { ...where, phase: "draft" } });
      if (!changed.count) return conflict();
    } else if ("files" in op) {
      const schedule = op.op === "schedule";
      const due = localDue(op.date, op.time);
      if (!due) return fail("Esa hora no existe o se repite por el cambio horario de Madrid.");
      if (schedule && +due < Date.now() + 10 * minute)
        return fail("Deja al menos 10 minutos para preparar la publicación.");
      if (schedule && !op.rights) return fail("Confirma el uso de los archivos y que no existe otro envío.");
      const piece = await prisma.contentPiece.findUnique({ where: { id: pieceId }, select: directFields });
      if (!piece || calendarDate(piece) !== op.date) return conflict();
      const kind = instagramKind(piece.format);
      if (!kind) return fail("No se puede programar ese formato.");
      const reason = blocked(piece, false) || invalidFiles(kind, op, schedule);
      if (reason) return fail(reason);
      if (schedule) {
        const check = await checkAccount();
        if (!check.ok) return fail(check.message);
      }
      try {
        await Promise.all([...op.files, op.cover].filter(Boolean).map(inspectFile));
      } catch {
        return fail("No se puede leer algún archivo. Vuelve a subirlo antes de guardar.");
      }
      const snapshot = fingerprint(piece);
      const fields = {
        owner,
        kind,
        due,
        phase: schedule ? "queued" : "draft",
        payload: JSON.stringify(payloadSchema.parse({ ...op, snapshot, rights: schedule && op.rights })),
        approvedAt: schedule ? new Date() : null,
        nextAt: schedule ? new Date(+due - 10 * minute) : null,
        issue: null,
      };
      // Las dos rutas comprueban la tabla opuesta en una transacción serializable.
      const result = await prisma.$transaction(
        async (tx) => {
          const current = await tx.contentPiece.findUnique({ where: { id: pieceId }, select: directFields });
          if (!current || blocked(current, false) || snapshot !== fingerprint(current)) return false;
          if (await tx.organicTrial.findUnique({ where: { pieceId }, select: { id: true } })) return false;
          if (!revision) {
            await tx.instagramPost.create({ data: { ...fields, pieceId } });
            return true;
          }
          const updated = await tx.instagramPost.updateMany({
            where: { ...where, phase: "draft" },
            data: { ...fields, revision: { increment: 1 } },
          });
          return updated.count === 1;
        },
        { isolationLevel: "Serializable" },
      );
      if (!result) return conflict();
    }
    return await view(pieceId, owner);
  } catch (e) {
    if (["P2002", "P2034"].includes((e as { code?: string })?.code || "")) return conflict();
    return fail("No se pudo confirmar la operación. Actualiza el calendario para comprobar el estado.", 503);
  }
}
