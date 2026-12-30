import type { InstagramPost, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "./prisma";
import { createDirectContainer, readContainer, publishContainer, readDirectPublished } from "./trial-publish";
import { directFields, invalidPost, minute, payloadSchema, type PostData } from "./instagram-direct";
import type { InstagramKind } from "./instagram-format";

const active = ["queued", "preparing", "processing", "sending"];
const unclear =
  "Meta no confirmó el resultado del envío. Comprueba Instagram. FisioFit no repetirá la publicación.";
const tooLate = "Han pasado más de 15 minutos desde la hora prevista. Elige otra hora.";
const pending = ["queued", "processing"];
const transport = { createDirectContainer, readContainer, publishContainer, readDirectPublished };
const lease = 4 * minute;
export async function runPost(row: InstagramPost, db = prisma, api = transport, clock = Date.now) {
  if (!active.includes(row.phase) || !row.nextAt || +row.nextAt > clock()) return;
  const due = +row.due;
  let revision = row.revision,
    phase = row.phase;
  const where = () => ({ id: row.id, phase, revision });
  const advance = async (next: string, fields: Prisma.InstagramPostUpdateManyMutationInput) => {
    const changed = await db.instagramPost.updateMany({
      where: where(),
      data: { ...fields, phase: next, revision: { increment: 1 } },
    });
    if (!changed.count) return false;
    phase = next;
    revision++;
    return true;
  };
  const again = () => new Date(clock() + lease);
  const pieceId = row.pieceId;
  async function check(data: PostData) {
    const [piece, trial, owner] = await Promise.all([
      db.contentPiece.findUnique({ where: { id: pieceId }, select: directFields }),
      db.organicTrial.findUnique({ where: { pieceId }, select: { id: true } }),
      db.professional.findFirst({
        where: { id: row.owner, role: "ceo", active: true, deletedAt: null },
        select: { id: true },
      }),
    ]);
    if (!owner) return "La cuenta que autorizó esta publicación ya no tiene acceso.";
    return invalidPost(row, data, piece, !!trial);
  }
  async function finish(
    result: "uncertain" | "stopped" | "posted",
    reason: string,
    mediaId?: string,
    link?: string,
  ) {
    await db.$transaction(async (tx) => {
      const piece = await tx.contentPiece.findUnique({ where: { id: pieceId }, select: directFields });
      let issue = reason;
      const changed = await tx.instagramPost.updateMany({
        where: where(),
        data: {
          phase: result,
          issue: issue || null,
          mediaId: mediaId || null,
          link: link || null,
          gate: null,
          nextAt: null,
          revision: { increment: 1 },
        },
      });
      if (!changed.count) return;
      if (result === "posted" && mediaId) {
        const used = await tx.contentPiece.findFirst({
          where: { igMediaId: mediaId, id: { not: pieceId } },
          select: { id: true },
        });
        const count =
          piece && !used
            ? (
                await tx.contentPiece.updateMany({
                  where: { id: pieceId, OR: [{ igMediaId: null }, { igMediaId: mediaId }] },
                  data: { status: "published", igMediaId: mediaId },
                })
              ).count
            : 0;
        if (!count) {
          issue = "Publicado en Instagram. Revisa la vinculación de las métricas en el calendario.";
          await tx.instagramPost.update({ where: { id: row.id }, data: { issue } });
        }
      }
      const key = "ig-" + row.id + "-" + revision;
      await tx.teamNotification.createMany({
        skipDuplicates: true,
        data: [
          {
            id: key,
            refKey: "ceo_instagram_post:" + key,
            type: "ceo_instagram_post",
            targetProfessionalId: row.owner,
            targetRole: null,
            title:
              result === "posted"
                ? "Publicado en Instagram"
                : result === "stopped"
                  ? "Instagram · Publicación detenida"
                  : "Instagram · Comprueba el envío",
            body: [piece?.title || "Calendario de contenido", issue || "Publicado en @fisiofitcross."]
              .join(" · ")
              .slice(0, 480),
            actionUrl: "/fisio/contenido/calendario?instagram=" + encodeURIComponent(pieceId),
          },
        ],
      });
    });
  }
  // Una ejecución interrumpida tras bloquear el envío nunca vuelve a hacer POST a Meta.
  if (phase === "sending") {
    if (!row.mediaId) return finish("uncertain", unclear);
    const item = await api.readDirectPublished(row.mediaId, row.kind as InstagramKind).catch(() => null);
    return finish("posted", "", row.mediaId, item?.permalink);
  }
  if (phase === "preparing")
    return finish("stopped", "La preparación se interrumpió. Revisa los archivos y vuelve a programar.");
  if (!pending.includes(phase) || clock() < due - 10 * minute) return;
  if (clock() > due + 15 * minute) return finish("stopped", tooLate);
  const parsed = payloadSchema.safeParse(JSON.parse(row.payload));
  if (!parsed.success) return finish("stopped", "Revisa y guarda de nuevo los archivos de esta publicación.");
  const data = parsed.data;
  const problem = await check(data);
  if (problem) return finish("stopped", problem);
  const kind = row.kind as InstagramKind;
  let container = row.container;
  if (phase === "queued") {
    const gate = randomUUID();
    if (!(await advance("preparing", { gate, nextAt: again() }))) return;
    const url = (index: string | number) => {
      const q = new URLSearchParams({ direct: "1", id: row.id, gate, index: String(index) });
      return "https://app.fisiofitteam.com/api/integrations/organic-media?" + q;
    };
    try {
      container = await api.createDirectContainer({
        kind,
        urls: data.files.map((_, i) => url(i)),
        coverUrl: data.cover ? url("cover") : "",
        caption: data.caption,
        ai: data.ai,
        storyVideo: kind === "story" && data.files[0].endsWith(".mp4"),
      });
    } catch {
      return finish(
        "stopped",
        kind === "story"
          ? "Meta no preparó la historia. Revisa el archivo y la cuenta de empresa."
          : "No se pudo preparar la publicación en Meta. Revisa los archivos y la conexión.",
      );
    }
    if (!(await advance("processing", { container, nextAt: new Date(Math.max(due, clock())) }))) return;
  }
  if (clock() < due) return;
  if (!container) return finish("stopped", "No hay archivos preparados en Instagram.");
  const info = await api.readContainer(container).catch(() => null);
  if (info?.status === "PUBLISHED") return finish("uncertain", unclear);
  if (!info || info.status === "IN_PROGRESS") {
    await advance("processing", { nextAt: new Date(clock() + 30000) });
    return;
  }
  if (info.status !== "FINISHED")
    return finish("stopped", "Meta no pudo procesar los archivos. Revisa la publicación.");
  const lastCheck = await check(data);
  if (lastCheck) return finish("stopped", lastCheck);
  if (clock() > due + 15 * minute) return finish("stopped", tooLate);
  if (clock() < due || !(await advance("sending", { nextAt: again() }))) return;
  let media: string;
  try {
    media = await api.publishContainer(container);
  } catch {
    return finish("uncertain", unclear);
  }
  // Persistir el ID antes de consultar el enlace para poder recuperar una ejecución interrumpida.
  if (!(await advance("sending", { mediaId: media, nextAt: again() }))) return;
  const item = await api.readDirectPublished(media, kind).catch(() => null);
  return finish("posted", "", media, item?.permalink);
}
export async function runInstagram() {
  const rows = await prisma.instagramPost.findMany({
    where: { phase: { in: active }, nextAt: { lte: new Date() } },
    orderBy: { nextAt: "asc" },
    take: 12,
  });
  let errors = 0;
  for (let i = 0; i < rows.length; i += 3) {
    const results = await Promise.allSettled(rows.slice(i, i + 3).map((row) => runPost(row)));
    errors += results.filter((x) => x.status === "rejected").length;
  }
  return { checked: rows.length, errors };
}
