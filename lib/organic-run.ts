import type { OrganicTrial } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "./prisma";
import { createTrialContainer, publishContainer, readContainer, readPublished } from "./trial-publish";
import { type Experiment, type Cut, hour, currentPiece, verdict } from "./organic-trials";
import { readOrganicInsights } from "./organic-insights";
import { notifyOrganicTrial } from "./organic-notify";

const minute = 60000;
const pending = ["queued", "preparing", "processing", "sending"];
const unclear = "Instagram no confirmó el envío. Comprueba la prueba en Instagram. No se reenviará.";
export const pieceFields = {
  week: { select: { startDate: true } },
  title: true,
  caption: true,
  dmKeyword: true,
  dayOfWeek: true,
  format: true,
  status: true,
  assignedCaseId: true,
  consentSigned: true,
  igMediaId: true,
  id: true,
} as const;
const again = (t: number) => new Date(t + 4 * minute);
export function nextStep(data: Experiment, shareAt: Date, now: number) {
  const times = [+shareAt];
  for (const c of data.cuts) {
    if (c.phase === "queued") times.push(Date.parse(c.due) - 10 * minute);
    if (c.phase === "processing") times.push(Math.max(Date.parse(c.due), now + minute));
    if (c.phase === "posted" && c.posted) {
      const cutoff = Date.parse(c.posted) + 24 * hour;
      if (!c.url && now < Date.parse(c.posted) + hour) times.push(now + 4 * minute);
      if (now < cutoff + 30 * minute && (!c.sample?.reach || c.sample[data.goal] == null))
        times.push(Math.max(cutoff, now + minute));
    }
  }
  return new Date(Math.min(...times));
}

async function runOne(row: OrganicTrial) {
  if (!row.approvedBy || !row.approvedAt || row.status !== "active") return;
  const data: Experiment = JSON.parse(row.payload);
  // La revisión es el cerrojo. No se guarda ningún estado nuevo sobre una cancelación.
  let revision = row.revision;
  async function persist(nextAt: Date | null, status = "active") {
    const changed = await prisma.organicTrial.updateMany({
      where: { id: row.id, status: "active", revision },
      data: {
        payload: JSON.stringify(data),
        revision: { increment: 1 },
        status,
        nextAt,
        ...(status === "review" ? { notifiedAt: new Date() } : {}),
      },
    });
    if (!changed.count) throw Error("La prueba cambió.");
    revision++;
  }
  await persist(again(Date.now()));
  const valid = async () =>
    currentPiece(
      await prisma.contentPiece.findUnique({ where: { id: row.pieceId }, select: pieceFields }),
      row.shareAt,
    );
  function stop(c: Cut, error: string, phase: "stopped" | "uncertain" = "stopped") {
    c.phase = phase;
    c.error = error;
    delete c.gate;
  }
  async function runCut(c: Cut) {
    const now = Date.now(),
      due = Date.parse(c.due);
    if (c.phase === "sending") {
      stop(c, unclear, "uncertain");
      return;
    }
    if (c.phase === "preparing") {
      stop(c, "La preparación se interrumpió. Revisa el vídeo.");
      return;
    }
    if (c.phase === "posted" && c.media && c.posted) {
      if (!c.url) {
        try {
          const item = await readPublished(c.media);
          c.url = item.permalink;
          c.posted = item.published;
        } catch {}
      }
      const elapsed = now - Date.parse(c.posted);
      if (
        elapsed >= 24 * hour &&
        elapsed <= 24.5 * hour &&
        (!c.sample?.reach || c.sample[data.goal] == null)
      ) {
        try {
          const m = await readOrganicInsights(c.media, data.goal === "leads" ? data.keyword : "");
          if (!c.sample || (m.reach && m[data.goal] != null)) {
            c.sample = m;
            c.measured = new Date().toISOString();
          }
          if (m.permalink) c.url = m.permalink;
        } catch {
          /* El siguiente ciclo puede volver a leer. No se altera una captura completa. */
        }
      }
      return;
    }
    if (!pending.includes(c.phase) || now < due - 10 * minute) return;
    if (now > due + 15 * minute || now >= +row.shareAt - 24 * hour) {
      stop(c, "La ventana de prueba ha pasado.");
      return;
    }
    if (!(await valid())) {
      stop(c, "Revisa la fecha o el estado de la pieza.");
      return;
    }
    if (c.phase === "queued") {
      c.gate = randomUUID();
      c.phase = "preparing";
      await persist(again(now));
      const url =
        "https://app.fisiofitteam.com/api/integrations/organic-media?id=" +
        encodeURIComponent(row.id) +
        "&gate=" +
        c.gate;
      try {
        c.container = await createTrialContainer({
          videoUrl: url,
          coverUrl: c.cover ? url + "&cover=1" : "",
          caption: data.caption,
          ai: data.ai,
        });
        c.phase = "processing";
      } catch {
        stop(c, "Instagram no preparó el vídeo. Revisa el formato, la cuota y la cuenta.");
      }
      return;
    }
    if (c.phase !== "processing" || !c.container || now < due) return;
    const check = await readContainer(c.container).catch(() => null);
    if (!check || check.status === "IN_PROGRESS") return;
    if (check.status === "PUBLISHED") {
      stop(c, unclear, "uncertain");
      return;
    }
    if (check.status !== "FINISHED") {
      stop(c, check.message);
      return;
    }
    if (!(await valid())) {
      stop(c, "La pieza se movió o ya figura publicada.");
      return;
    }
    // Antes del único paso irreversible se persiste el intento. Nunca se reintenta un envío.
    c.phase = "sending";
    await persist(again(Date.now()));
    try {
      c.media = await publishContainer(c.container);
    } catch {
      stop(c, unclear, "uncertain");
      return;
    }
    c.phase = "posted";
    c.posted = new Date().toISOString();
    delete c.gate;
    await persist(again(Date.now()));
    try {
      const ig = await readPublished(c.media);
      c.url = ig.permalink;
      c.posted = ig.published;
    } catch {}
  }
  if (data.cuts.some((c) => pending.includes(c.phase)) && !(await valid())) {
    data.issue = "La pieza cambió de fecha o estado. Se han detenido los envíos pendientes.";
  }
  for (const c of data.cuts) {
    if (data.issue && pending.includes(c.phase))
      stop(c, c.phase === "sending" ? unclear : data.issue, c.phase === "sending" ? "uncertain" : "stopped");
    else await runCut(c);
  }
  if (Date.now() >= +row.shareAt || data.issue) {
    if (!data.issue && !(await valid()))
      data.issue = "El calendario ha cambiado. Revisa la pieza antes de compartir.";
    await persist(again(Date.now()));
    await notifyOrganicTrial({ id: row.id, title: row.title, ...verdict(data) });
    await persist(null, "review");
  } else await persist(nextStep(data, row.shareAt, Date.now()));
}

export async function runOrganic(now = new Date()) {
  const rows = await prisma.organicTrial.findMany({
    where: { status: "active", nextAt: { lte: now } },
    orderBy: { nextAt: "asc" },
    take: 8,
  });
  let errors = 0;
  for (const row of rows) {
    try {
      await runOne(row);
    } catch {
      errors++;
    }
  }
  return { checked: rows.length, errors };
}
