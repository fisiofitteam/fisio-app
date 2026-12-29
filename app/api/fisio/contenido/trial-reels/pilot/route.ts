import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveProfessional } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import {
  connectVoice,
  dashboard,
  prepareWeek,
  changeSettings,
  ensure,
  PilotError,
  lockPilot,
} from "@/lib/trial-pilot";
import { voiceDraft, options, editable, nextWeek, shift, sources } from "@/lib/trial-schedule";
import { connectPublished, ref, increment, reset } from "@/lib/trial-dispatch";
import { publishingCheck } from "@/lib/trial-publish";
import { defaultCTA, fromMadrid, localDay } from "@/lib/trial-reels";
import { trialInput, storeVariant, unpack } from "@/lib/trial-store";
import { followCaption } from "@/lib/trial-cta";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;
const rev = z.number().int().positive();
const reference = z.object({ id: z.string().min(1).max(80), revision: rev });
const one = reference.shape;
const command = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("voice"),
    version: rev,
    key: z
      .string()
      .regex(/^[A-Za-z0-9+/]{512}$/)
      .nullable(),
  }),
  z.object({ op: z.literal("settings"), version: rev, value: options }),
  z.object({ op: z.literal("prepare") }),
  z.object({ op: z.literal("meta") }),
  z.object({
    op: z.literal("follow"),
    monday: z.iso.date(),
    items: z
      .array(reference.extend({ trialVersion: rev }))
      .min(1)
      .max(14),
  }),
  z.object({
    op: z.literal("approve"),
    monday: z.iso.date(),
    confirm: z.literal("fisiofitcross"),
    items: z.array(reference).min(1).max(14),
  }),
  z.object({
    op: z.literal("edit"),
    ...one,
    due: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
    source: z.enum(sources),
    caption: z.string().trim().min(1).max(2200),
    hook: z.string().trim().min(1).max(220),
    scenes: z.array(z.string().trim().min(1).max(180)).max(6),
    cta: z.string().trim().max(300),
  }),
  z.object({ op: z.literal("cancel"), ...one }),
  z.object({ op: z.literal("restore"), ...one }),
  z.object({ op: z.literal("render"), ...one }),
  z.object({ op: z.literal("resolve"), ...one, media: z.string().regex(/^\d{10,30}$/) }),
  z.object({
    op: z.literal("avatar"),
    ...one,
    key: z.string().regex(/^[A-Za-z0-9+/]{512}$/),
    oneVideo: z.literal(true),
  }),
  z.object({ op: z.literal("disconnect") }),
]);
function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
const isCEO = async () => {
  const u = await getActiveProfessional();
  return u?.role === "ceo" ? u : null;
};
export async function GET(req: Request) {
  if (!(await isCEO())) return fail("Solo dirección.", 403);
  return NextResponse.json(await dashboard(new URL(req.url).searchParams.get("week") || undefined), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function POST(req: Request) {
  const who = await isCEO();
  if (!who) return fail("Solo dirección puede aprobar la publicación.", 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 64000
  )
    return fail("Petición no válida.");
  if (req.headers.get("sec-fetch-site") === "cross-site") return fail("Origen no válido.", 403);
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Revisa los campos, horarios y porcentajes del lote.");
  const c = parsed.data;
  try {
    if (c.op === "voice") {
      ensure(process.env.VERCEL_ENV === "production", "Conecta la voz desde producción.");
      const queued = await connectVoice(c.key, c.version);
      return NextResponse.json({
        message: c.key
          ? "Clave cifrada guardada. El Mac comprobará saldo y permisos. Vídeos pendientes de locución · " +
            queued
          : "Clave de voz retirada. Las peticiones ya iniciadas pueden terminar.",
      });
    }
    if (c.op === "meta") return NextResponse.json(await publishingCheck());
    if (c.op === "prepare") {
      const monday = nextWeek(new Date());
      const created = await prepareWeek(monday);
      return NextResponse.json({
        message: created
          ? "Semana preparada. El Mac montará los vídeos."
          : "El lote ya existe, está en preparación o el piloto está en pausa.",
        monday,
      });
    }
    if (c.op === "settings") {
      await changeSettings(c.value, c.version);
      return NextResponse.json({
        message: c.value.enabled
          ? "Configuración guardada. Los cambios de producción se aplican al siguiente lote."
          : "Piloto en pausa. Las aprobaciones pendientes se han retirado.",
      });
    }
    if (c.op === "follow") {
      await prisma.$transaction(
        async (tx) => {
          const p = await lockPilot(tx);
          ensure(!p.config.enabled, "Pon en pausa el piloto antes de cambiar los cierres.");
          const week = await tx.trialWeek.findUnique({ where: { monday: c.monday } });
          ensure(week?.state === "ready");
          const ids = c.items.map((x) => x.id);
          const jobs = await tx.trialJob.findMany({ where: { monday: c.monday, trialId: { in: ids } } });
          ensure(jobs.length === ids.length);
          const rows = await tx.trialReel.findMany({ where: { id: { in: ids } } });
          for (const job of jobs) {
            const item = c.items.find((x) => x.id === job.trialId);
            const row = rows.find((r) => r.id === job.trialId);
            ensure(
              row &&
                row.version === item?.trialVersion &&
                item.revision === job.revision &&
                !row.published &&
                !row.mediaKey &&
                !job.media &&
                !job.lease &&
                !job.container &&
                !job.approvedBy,
            );
            const trial = unpack(row);
            const caption = followCaption(job, trial, p.avatarTrialId, Date.now());
            ensure(caption && row.status === trial.status);
            const value = trialInput.parse({
              ...trial,
              cta: defaultCTA,
              status: "En producción",
              asset: "",
            });
            await tx.trialJob.update({
              where: { ...ref(job), trialVersion: row.version, monday: c.monday },
              data: {
                ...reset,
                phase: "queued",
                caption,
                video: null,
                cover: null,
                produced: "",
                seconds: null,
                retries: 0,
                trialVersion: increment,
              },
            });
            await tx.trialReel.update({
              where: { id: row.id, version: row.version },
              data: { payload: JSON.stringify(value), status: value.status, version: increment },
            });
          }
        },
        { timeout: 15000 },
      );
      return NextResponse.json({
        message: "Cierres actualizados en " + c.items.length + " fichas. El piloto sigue en pausa.",
        monday: c.monday,
      });
    }
    if (c.op === "approve") {
      ensure(
        process.env.VERCEL_ENV === "production",
        "Solo se permite programar desde la app de producción.",
      );
      const check = await publishingCheck();
      ensure(check.ok && check.account === "fisiofitcross", check.message);
      const now = new Date();
      await prisma.$transaction(
        async (tx) => {
          const p = await lockPilot(tx);
          ensure(p.config.enabled, "El piloto está en pausa.");
          const jobs = await tx.trialJob.findMany({
            where: { monday: c.monday, trialId: { in: c.items.map((item) => item.id) } },
          });
          ensure(jobs.length === c.items.length);
          ensure(
            new Set(jobs.map((j) => j.due.getTime())).size === jobs.length,
            "Hay dos pruebas a la misma hora. Cambia una de ellas antes de aprobar.",
          );
          const reserved = await tx.trialJob.count({
            where: {
              due: { in: jobs.map((j) => j.due) },
              phase: {
                in: ["approved", "processing", "creating", "sending", "linking", "posted", "uncertain"],
              },
            },
          });
          ensure(reserved === 0, "Ya hay una publicación en uno de esos horarios.");
          const rows = await tx.trialReel.findMany({ where: { id: { in: c.items.map((item) => item.id) } } });
          for (const job of jobs) {
            const row = rows.find((r) => r.id === job.trialId);
            ensure(
              row &&
                row.version === job.trialVersion &&
                !row.published &&
                !row.mediaKey &&
                row.status === "Listo" &&
                job.video &&
                job.cover &&
                job.video === JSON.parse(row.payload).asset,
            );
            ensure(
              job.phase === "ready" &&
                job.error !== voiceDraft &&
                job.revision === c.items.find((item) => item.id === job.trialId)?.revision,
            );
            ensure(
              job.due.getTime() > Date.now() + 5 * 60000,
              "Hay horarios vencidos o demasiado próximos. Elige un hueco con más de cinco minutos de margen.",
            );
            const result = await tx.trialJob.updateMany({
              where: ref(job),
              data: {
                phase: "approved",
                approvedBy: who.id,
                approvedAt: now,
                revision: increment,
                error: "",
              },
            });
            ensure(result.count);
          }
        },
        { timeout: 15000 },
      );
      return NextResponse.json({
        message:
          c.items.length +
          (c.items.length === 1 ? " programado" : " programados") +
          " en modo Prueba. El paso al feed sigue siendo manual.",
      });
    }
    if (c.op === "resolve") {
      const j = await prisma.trialJob.findUniqueOrThrow({ where: { trialId: c.id } });
      ensure(j.revision === c.revision && j.phase === "uncertain" && (!j.media || j.media === c.media));
      await connectPublished(j, c.media);
      return NextResponse.json({ message: "Publicación existente verificada y vinculada." });
    }
    const message = await prisma.$transaction(async (tx) => {
      const p = await lockPilot(tx);
      if (c.op === "disconnect") {
        await tx.trialPilot.update({ where: { id: "main" }, data: { avatarKey: null, version: increment } });
        return "Clave retirada. Una generación ya enviada a HeyGen podría terminar.";
      }
      const job = await tx.trialJob.findUniqueOrThrow({ where: { trialId: c.id } });
      ensure(job.revision === c.revision);
      const row = await tx.trialReel.findUniqueOrThrow({ where: { id: c.id } });
      ensure(row.version === job.trialVersion && !row.published && !job.media);
      const v = trialInput.parse(JSON.parse(row.payload));
      if (c.op === "cancel") {
        const release = ["approved", "creating", "processing"].includes(job.phase);
        ensure(release || ["queued", "failed", "ready", "blocked", "expired"].includes(job.phase));
        await tx.trialJob.update({
          where: ref(job),
          data: {
            ...reset,
            ...(job.error === voiceDraft ? { error: voiceDraft } : {}),
            phase: release ? "ready" : "cancelled",
            trialVersion: increment,
          },
        });
        const status = release ? "Listo" : "Archivado";
        await tx.trialReel.update({
          where: { id: c.id, version: row.version },
          data: { ...storeVariant({ ...v, status }), version: increment },
        });
        return release ? "Programación retirada. El vídeo se conserva." : "Se ha descartado la pieza.";
      }
      ensure(editable.includes(job.phase) && job.phase !== "rendering");
      if (c.op === "restore") ensure(["cancelled", "blocked", "expired"].includes(job.phase));
      const stamp = c.op === "edit" ? fromMadrid(c.due) : job.due.toISOString();
      ensure(
        stamp && Date.parse(stamp) > Date.now() + 300000,
        "Elige un horario futuro con más de cinco minutos de margen.",
      );
      const due = new Date(stamp);
      const planned = localDay(due);
      ensure(planned >= job.monday && planned <= shift(job.monday, 6), "Selecciona un día de esta semana.");
      if (c.op === "edit" || c.op === "restore" || job.phase === "cancelled") {
        const others = await tx.trialJob.findMany({
          where: { monday: job.monday, trialId: { not: job.trialId }, phase: { not: "cancelled" } },
          select: { due: true },
        });
        ensure(
          !others.some((j) => j.due.getTime() === due.getTime()),
          "Elige una hora diferente de los otros vídeos.",
        );
      }
      if (c.op === "avatar") {
        ensure(
          job.source === "avatar" && p.config.enabled && job.phase === "ready",
          "Elige una propuesta de avatar lista para revisar.",
        );
        ensure(
          !p.avatarTrialId || p.avatarTrialId === job.trialId,
          "El piloto está limitado a una única pieza de avatar.",
        );
        ensure(job.produced !== "avatar", "La pieza de prueba ya está lista.");
        const script = [v.hook, v.body, v.cta].join(" ").trim().replace(/\s+/gu, " ").normalize("NFC");
        ensure(
          v.hook &&
            v.body &&
            v.cta &&
            script.length <= 480 &&
            script.split(" ").length <= 75 &&
            !/[<>\[\]{}@]|https?:|www\.|\d{4}|\.{4}|\p{C}/iu.test(script),
          "El avatar necesita gancho, desarrollo y cierre. Máximo 75 palabras y 480 caracteres, sin enlaces ni etiquetas.",
        );
        await tx.trialPilot.update({
          where: { id: "main" },
          data: { avatarTrialId: c.id, avatarKey: c.key, version: increment },
        });
      }
      if (c.op === "edit" && p.config.series && c.source === "animation" && v.scenes.length === 5) {
        ensure(
          c.scenes.length === 5,
          "La animación tiene cinco escenas. Mantén una por línea para que el dibujo y la voz coincidan.",
        );
      }
      const edit = c.op === "edit";
      const again =
        c.op === "render" ||
        c.op === "avatar" ||
        !job.video ||
        !job.cover ||
        (edit &&
          (v.hook !== c.hook ||
            v.cta !== c.cta ||
            JSON.stringify(v.scenes) !== JSON.stringify(c.scenes) ||
            job.source !== c.source));
      ensure(
        !again || job.produced !== "avatar",
        "La prueba de pago ya está montada. Puedes cambiar la hora y el texto de Instagram.",
      );
      const status = again ? "En producción" : "Listo";
      const value = trialInput.parse({
        ...v,
        status,
        planned,
        asset: again ? "" : job.video,
        ...(edit && again
          ? {
              hook: c.hook,
              cta: c.cta,
              body: JSON.stringify(v.scenes) === JSON.stringify(c.scenes) ? v.body : c.scenes.join(" "),
              scenes: c.scenes,
            }
          : {}),
      });
      await tx.trialJob.update({
        where: ref(job),
        data: {
          ...reset,
          ...(job.error === voiceDraft ? { error: voiceDraft } : {}),
          due,
          trialVersion: increment,
          retries: 0,
          ...(edit ? { caption: c.caption, source: c.source } : {}),
          ...(again
            ? { phase: "queued", produced: "", video: null, cover: null, seconds: null }
            : { phase: "ready" }),
        },
      });
      await tx.trialReel.update({
        where: { id: row.id, version: row.version },
        data: { ...storeVariant(value), version: increment },
      });
      return again
        ? "En cola de montaje. Revisa la versión final antes de aprobarla."
        : "Pieza lista para tu revisión.";
    });
    return NextResponse.json({ message });
  } catch (e) {
    return fail(
      e instanceof PilotError
        ? e.message
        : "No se ha podido completar la operación. Actualiza la semana y revisa el estado.",
      409,
    );
  }
}
