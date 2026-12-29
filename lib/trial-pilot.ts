import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { voiceDraft, autoUrl, config, mondayAt, nextWeek, shift, slot, type Options } from "./trial-schedule";
import { localDay, madridMinute } from "./trial-reels";
import { storeVariant, trialInput, unpack } from "./trial-store";
import { planWeek } from "./trial-plan";
import { trialSignals } from "./trial-signals";
import { trialReferences } from "./trial-references";

export class PilotError extends Error {}
export function ensure(
  condition: unknown,
  message = "Ha cambiado una ficha. Actualiza el lote y vuelve a comprobar la selección.",
): asserts condition {
  if (!condition) throw new PilotError(message);
}
export async function pilot(db: Prisma.TransactionClient = prisma) {
  const row = await db.trialPilot.findUniqueOrThrow({ where: { id: "main" } });
  return { ...row, config: config(row.settings) };
}
export async function lockPilot(tx: Prisma.TransactionClient) {
  // Serializar pausas, reservas de crédito y autorizaciones, sin mantener la transacción durante llamadas externas.
  await tx.$queryRaw`SELECT id FROM "TrialPilot" WHERE id='main' FOR UPDATE`;
  return pilot(tx);
}
export async function notice(
  tx: Prisma.TransactionClient,
  refKey: string,
  title: string,
  body: string,
  monday: string,
) {
  const ceos = await tx.professional.findMany({
    where: { role: "ceo", deletedAt: null },
    select: { id: true },
  });
  for (const p of ceos) {
    const id = "auto-" + refKey + "-" + p.id;
    await tx.teamNotification.upsert({
      where: { id },
      update: {},
      create: {
        id,
        refKey,
        type: "trial_pilot",
        targetProfessionalId: p.id,
        title,
        body,
        actionUrl: autoUrl + "?week=" + monday,
      },
    });
  }
}
export async function notifyWeek(monday: string, now = new Date()) {
  if (madridMinute(now.toISOString()) < monday + "T08:00") return;
  await prisma.$transaction(async (tx) => {
    const batch = await tx.trialWeek.findUnique({ where: { monday } });
    if (!batch || batch.notified || batch.state !== "ready") return;
    const jobs = await tx.trialJob.findMany({ where: { monday }, select: { phase: true } });
    const ready = jobs.filter((j) => j.phase === "ready").length;
    if (
      jobs.some((j) => ["queued", "rendering"].includes(j.phase)) &&
      madridMinute(now.toISOString()) < monday + "T09:00"
    )
      return;
    if (
      (await tx.trialWeek.updateMany({ where: { monday, notified: false }, data: { notified: true } })).count
    ) {
      await notice(
        tx,
        "review-" + monday,
        "Trial Reels · Revisión semanal",
        ready +
          " de " +
          jobs.length +
          " piezas por revisar. " +
          (jobs.some((j) => ["queued", "rendering", "failed"].includes(j.phase))
            ? "Hay montajes pendientes. Comprueba el Mac."
            : "Abre los vídeos y aprueba los que quieras programar."),
        monday,
      );
    }
  });
}
async function reserve(monday: string, now: Date) {
  return prisma.$transaction(async (tx) => {
    const p = await lockPilot(tx);
    if (!p.config.enabled) return;
    const week = await tx.trialWeek.findUnique({ where: { monday } });
    const lease = randomUUID();
    if (week) {
      if (
        week.state === "ready" ||
        (week.state === "planning" && week.updatedAt.getTime() > Date.now() - 12 * 60000)
      )
        return;
      await tx.trialWeek.update({ where: { monday }, data: { lease, state: "planning" } });
      return { lease, useAI: false, settings: p.config };
    }
    const chargeMonth = localDay(now).slice(0, 7);
    const spent = await tx.trialWeek.aggregate({ where: { chargeMonth }, _sum: { reserved: true } });
    const useAI = !!process.env.ANTHROPIC_API_KEY && (spent._sum.reserved ?? 0) < p.config.budget;
    await tx.trialWeek.create({
      data: { monday, chargeMonth, state: "planning", lease, reserved: useAI ? 1 : 0 },
    });
    return { lease, useAI, settings: p.config };
  });
}
function spaced<T>(items: T[]) {
  return items.filter((_, i) => !(i % 2)).concat(items.filter((_, i) => i % 2 === 1));
}
export async function prepareWeek(monday: string, now = new Date()) {
  const r = await reserve(monday, now);
  if (!r) return false;
  const { settings, lease, useAI } = r;
  try {
    const [history, signals, references] = await Promise.all([
      prisma.trialReel.findMany({ orderBy: { createdAt: "desc" }, take: 600 }),
      trialSignals().catch(() => ({})),
      trialReferences(prisma, now),
    ]);
    const plan = await planWeek({
      week: monday,
      count: settings.count,
      topics: settings.topics,
      series: settings.series && settings.mix[0] === 100,
      mix: settings.mix,
      minLeads: settings.minLeads,
      history: history.map(unpack),
      signals,
      references,
      useAI,
    });
    ensure(plan.items.length === settings.count, "La selección semanal está incompleta.");
    const records = spaced(plan.items.map((item, k) => ({ ...item, pair: Math.floor(k / 2) }))).map(
      (item, i) => {
        const due = slot(monday, i, settings);
        const value = trialInput.parse({
          ...item.value,
          planned: localDay(due),
          status: "En producción",
          instagram: "",
          published: "",
          m: {},
        });
        const id = "pilot-" + monday + "-" + i;
        const code = "TR-" + monday.replaceAll("-", "").slice(2) + "-" + String(i + 1).padStart(2, "0");
        return {
          reel: { id, code, batch: "pair-" + monday + "-" + item.pair, ...storeVariant(value) },
          job: {
            trialId: id,
            monday,
            position: i,
            due,
            source: item.source,
            caption: item.caption,
            reason: item.reason,
            score: item.score,
          },
        };
      },
    );
    await prisma.$transaction(
      async (tx) => {
        const p = await lockPilot(tx);
        ensure(p.config.enabled, "En pausa");
        const updated = await tx.trialWeek.updateMany({
          where: { monday, lease, state: "planning" },
          data: { state: "ready", summary: plan.summary, candidates: plan.ideas, usedAI: plan.usedAI },
        });
        ensure(updated.count);
        await tx.trialReel.createMany({ data: records.map((x) => x.reel) });
        await tx.trialJob.createMany({ data: records.map((x) => x.job) });
      },
      { timeout: 15000 },
    );
    return true;
  } catch (e) {
    await prisma.trialWeek.updateMany({
      where: { monday, lease, state: "planning" },
      data: {
        state: "failed",
        summary: "No se ha podido generar este lote. Reintenta la preparación sin consumir más cuota.",
      },
    });
    throw e;
  }
}
export async function planIfDue(now = new Date()) {
  const first = await prisma.trialWeek.findFirst({ orderBy: { monday: "desc" } });
  const monday = mondayAt(now);
  const next = nextWeek(now);
  const stamp = madridMinute(now.toISOString());
  if (
    first?.state === "planning" &&
    first.monday >= monday &&
    first.updatedAt.getTime() < Date.now() - 12 * 60000
  )
    return prepareWeek(first.monday, now);
  if (!first || (first.monday < next && stamp >= shift(monday, 4) + "T18:00")) return prepareWeek(next, now);
  if (first.monday < monday && stamp < monday + "T12:00") return prepareWeek(monday, now);
  return false;
}
export async function dashboard(requested?: string) {
  const now = new Date();
  const [p, weeks, spent, zapp] = await Promise.all([
    pilot(),
    prisma.trialWeek.findMany({
      orderBy: { monday: "desc" },
      take: 24,
      select: { monday: true, state: true, summary: true, candidates: true, usedAI: true },
    }),
    prisma.trialWeek.aggregate({
      where: { chargeMonth: localDay(now).slice(0, 7) },
      _sum: { reserved: true },
    }),
    prisma.skalexSyncState
      .findUnique({ where: { id: "singleton" }, select: { lastSuccessAt: true, lastError: true } })
      .catch(() => null),
  ]);
  const active =
    weeks.find((w) => w.monday === requested) ?? weeks.find((w) => w.monday === mondayAt(now)) ?? weeks[0];
  const jobs = active
    ? await prisma.trialJob.findMany({ where: { monday: active.monday }, orderBy: { position: "asc" } })
    : [];
  const reels = await prisma.trialReel.findMany({ where: { id: { in: jobs.map((j) => j.trialId) } } });
  return {
    zappAt: zapp?.lastSuccessAt?.toISOString() ?? null,
    zappWarning: !!zapp?.lastError,
    voiceConnected: !!JSON.parse(p.settings).voiceKey,
    avatarConnected: !!p.avatarKey,
    avatarTrial: p.avatarTrialId,
    enabled: p.config.enabled,
    settings: p.config,
    version: p.version,
    beat: p.heartbeat?.toISOString() ?? null,
    workerError: p.lastProblem,
    used: spent._sum.reserved ?? 0,
    weeks,
    active: active ?? null,
    next: nextWeek(now),
    jobs: jobs.map((job) => {
      const { lease, container, approvedBy, media, ...display } = job;
      const trial = unpack(reels.find((r) => r.id === job.trialId)!);
      return {
        ...display,
        approvedAt: job.approvedAt?.toISOString() ?? null,
        due: job.due.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
        trial,
      };
    }),
  };
}
export type Dashboard = Awaited<ReturnType<typeof dashboard>>;
export async function changeSettings(settings: Options, version: number) {
  await prisma.$transaction(async (tx) => {
    const p = await lockPilot(tx);
    ensure(p.version === version);
    await tx.trialPilot.update({
      where: { id: "main" },
      data: {
        settings: JSON.stringify({ ...settings, voiceKey: JSON.parse(p.settings).voiceKey }),
        version: { increment: 1 },
      },
    });
    if (!settings.enabled) {
      await tx.trialJob.updateMany({
        where: { phase: { in: ["approved", "creating", "processing"] } },
        data: {
          phase: "ready",
          approvedAt: null,
          approvedBy: null,
          container: null,
          revision: { increment: 1 },
          error: "En pausa. Vuelve a aprobar esta pieza para programarla.",
        },
      });
    }
  });
}

// Solo se guarda el texto cifrado para el equipo de montaje. El dashboard nunca lo devuelve.
export async function connectVoice(key: string | null, version: number) {
  return prisma.$transaction(async (tx) => {
    const p = await lockPilot(tx);
    ensure(p.version === version && p.config.series, "Actualiza el piloto y comprueba la serie animada.");
    await tx.trialPilot.update({
      where: { id: "main" },
      data: {
        settings: JSON.stringify({ ...p.config, voiceKey: key || undefined }),
        version: { increment: 1 },
      },
    });
    if (!key) return 0;
    // Conserva los vídeos de revisión hasta que se entregue la versión con voz.
    const queued = await tx.trialJob.updateMany({
      where: {
        phase: { in: ["ready", "failed"] },
        error: voiceDraft,
        source: "animation",
        approvedAt: null,
        approvedBy: null,
        due: { gt: new Date() },
        media: null,
        container: null,
      },
      data: { phase: "queued", retries: 0, lease: null, revision: { increment: 1 } },
    });
    return queued.count;
  });
}
