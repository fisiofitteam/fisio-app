import { prisma } from "./prisma";
import type { TrialJob, Prisma } from "@prisma/client";
import { ensure, lockPilot, notice, pilot, PilotError } from "./trial-pilot";
import { eligible, stale } from "./trial-schedule";
import { createTrialContainer, publishContainer, readContainer, readPublished } from "./trial-publish";
import { storeVariant, trialInput } from "./trial-store";
import { localDay } from "./trial-reels";

export const ref = (job: TrialJob) => ({ trialId: job.trialId, revision: job.revision, phase: job.phase });
export const increment = { increment: 1 };
export const reset = {
  approvedAt: null,
  approvedBy: null,
  container: null,
  lease: null,
  error: "",
  revision: increment,
};
async function advance(job: TrialJob, phase: string, data: Prisma.TrialJobUpdateManyMutationInput = {}) {
  const x = await prisma.trialJob.updateMany({
    where: ref(job),
    data: { phase, revision: increment, ...data },
  });
  return x.count > 0;
}
async function block(job: TrialJob, error: string, phase = "blocked") {
  await prisma.$transaction(async (tx) => {
    const result = await tx.trialJob.updateMany({
      where: ref(job),
      data: { phase, error, revision: increment },
    });
    if (result.count)
      await notice(tx, "stop-" + job.trialId + "-" + job.revision, "Revisa un Trial Reel", error, job.monday);
  });
}
// Manual resolution requires an exact numeric media ID owned by the account.
// No guessing by position in the feed, caption or approximate time alone.
export async function connectPublished(job: TrialJob, id: string) {
  const ig = await readPublished(id);
  ensure(
    job.approvedAt && new Date(ig.published).getTime() >= job.approvedAt.getTime() - 60000,
    "El reel es anterior a la aprobación.",
  );
  ensure(
    Math.abs(Date.parse(ig.published) - job.due.getTime()) < 3 * 3600000,
    "La hora de Instagram no corresponde a esta prueba.",
  );
  await prisma.$transaction(async (tx) => {
    ensure(
      !(await tx.contentPiece.findFirst({ where: { igMediaId: id }, select: { id: true } })),
      "Este reel ya está en el feed.",
    );
    const row = await tx.trialReel.findUniqueOrThrow({ where: { id: job.trialId } });
    ensure(!row.published && row.version === job.trialVersion);
    const v = trialInput.parse({
      ...JSON.parse(row.payload),
      status: "Publicado",
      instagram: ig.permalink,
      published: ig.published,
    });
    const result = await tx.trialJob.updateMany({
      where: ref(job),
      data: { phase: "posted", media: id, revision: increment, trialVersion: increment, error: "" },
    });
    ensure(result.count);
    await tx.trialReel.update({
      where: { id: row.id, version: row.version },
      data: { ...storeVariant(v), mediaId: id, version: increment },
    });
  });
}
async function allowed(job: TrialJob, phase: "creating" | "sending") {
  return prisma.$transaction(async (tx) => {
    const p = await lockPilot(tx);
    const row = await tx.trialReel.findUniqueOrThrow({ where: { id: job.trialId } });
    if (
      row.published ||
      row.mediaKey ||
      row.status !== "Listo" ||
      JSON.parse(row.payload).asset !== job.video
    )
      return false;
    if (
      !eligible(
        { ...job, phase: "approved" },
        row.version,
        p.config.enabled,
        Date.now() + (phase === "creating" ? 5 * 60000 : 0),
      )
    )
      return false;
    const result = await tx.trialJob.updateMany({
      where: { ...ref(job), media: null },
      data: { phase, revision: increment },
    });
    return result.count === 1;
  });
}
const uncertain =
  "No hay confirmación de publicación. Comprueba Instagram y vincula el ID si existe. La app no repetirá el envío.";
async function dispatch(job: TrialJob) {
  if (job.phase === "linking" && job.media) {
    try {
      await connectPublished(job, job.media);
    } catch {
      await block(job, "El vídeo se publicó. Falta confirmar hora y enlace en Instagram.", "uncertain");
    }
    return;
  }
  if (job.phase === "sending") {
    await block(job, uncertain, "uncertain");
    return;
  }
  if (job.phase === "creating") {
    await block(job, "Se interrumpió la creación del contenedor. Vuelve a revisar la pieza.");
    return;
  }
  if (stale(job.due)) {
    await block(job, "La hora de publicación ha pasado. Elige otro hueco y vuelve a aprobar.", "expired");
    return;
  }
  if (job.phase === "approved") {
    if (!(await allowed(job, "creating"))) return;
    const locked = { ...job, phase: "creating", revision: job.revision + 1 };
    try {
      const container = await createTrialContainer({
        videoUrl: job.video!,
        coverUrl: job.cover!,
        caption: job.caption,
        ai: true,
      });
      await advance(locked, "processing", { container });
    } catch {
      await block(
        locked,
        "Instagram no preparó el vídeo. Comprueba los permisos, la cuota y la disponibilidad del modo Prueba.",
      );
    }
    return;
  }
  if (job.phase !== "processing" || !job.container || job.due.getTime() > Date.now()) return;
  let state;
  try {
    state = await readContainer(job.container);
  } catch {
    if (Date.now() > job.due.getTime() + 10 * 60000)
      await block(job, "No se pudo consultar el contenedor. Revisa la conexión.");
    return;
  }
  if (state.status === "PUBLISHED") {
    await block(job, uncertain, "uncertain");
    return;
  }
  if (state.status !== "FINISHED") {
    if (state.status !== "IN_PROGRESS" || Date.now() > job.due.getTime() + 10 * 60000)
      await block(job, state.message);
    return;
  }
  // Irreversible boundary. The persistent sending state is never retried, even if the request times out.
  if (!(await allowed(job, "sending"))) return;
  const sending = { ...job, phase: "sending", revision: job.revision + 1 };
  let media: string;
  try {
    media = await publishContainer(job.container);
  } catch {
    await block(sending, uncertain, "uncertain");
    return;
  }
  if (await advance(sending, "linking", { media })) {
    const linking = { ...sending, phase: "linking", revision: sending.revision + 1, media };
    try {
      await connectPublished(linking, media);
    } catch {
      /* A later run may retry the lookup, never the publication. */
    }
  }
}
export async function dispatchDue() {
  const now = Date.now();
  const jobs = await prisma.trialJob.findMany({
    where: {
      OR: [
        { phase: "approved", due: { lte: new Date(now + 5 * 60000) } },
        { phase: "processing", due: { lte: new Date(now) } },
        { phase: { in: ["linking", "sending", "creating"] }, updatedAt: { lt: new Date(now - 3 * 60000) } },
      ],
    },
    orderBy: { due: "asc" },
    take: 3,
  });
  for (const job of jobs) await dispatch(job);
  return jobs.length;
}
