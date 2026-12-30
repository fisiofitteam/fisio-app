import {uploadTicket} from "@/lib/organic-storage";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { head } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensure, lockPilot, planIfDue, PilotError, notice } from "@/lib/trial-pilot";
import { previewTicket, sampleKey } from "@/lib/trial-preview";
import { validSignature } from "@/lib/trial-device";
import { unpack } from "@/lib/trial-store";
import { voiceDraft } from "@/lib/trial-schedule";
import { localDay } from "@/lib/trial-reels";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;
const ref = { at: z.number().int(), id: z.string().min(1).max(80), lease: z.string().uuid() };
const command = z.discriminatedUnion("op", [
  z.object({ op: z.literal("organicUpload"), at: z.number().int(), ext: z.enum(["mp4","jpg"]) }).strict(),
  z.object({ op: z.literal("sample"), at: z.number().int(), key: sampleKey }).strict(),
  z.object({ op: z.literal("claim"), at: z.number().int(), series: z.literal(1).optional() }),
  z.object({ ...ref, op: z.literal("fail"), error: z.enum(["render", "upload"]) }),
  z.object({
    ...ref,
    op: z.literal("done"),
    videoUrl: z.string().max(512),
    coverUrl: z.string().max(512),
    seconds: z.number().min(3).max(75.1),
    produced: z.enum(["animation", "clip", "avatar", "camera"]),
    avatarError: z.boolean().optional(),
    narration: z.enum(["draft", "full"]).optional(),
  }),
]);
function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
async function ticket(lease: string, kind: "mp4" | "jpg") {
  const path = "trial-reels/" + lease + "/final." + kind;
  const token = await generateClientTokenFromReadWriteToken({
    pathname: path,
    validUntil: Date.now() + 12 * 60000,
    allowedContentTypes: [kind === "mp4" ? "video/mp4" : "image/jpeg"],
    allowOverwrite: false,
    addRandomSuffix: false,
    maximumSizeInBytes: kind === "mp4" ? 60000000 : 4000000,
  });
  return { path, token };
}
async function check(url: string, lease: string, kind: "mp4" | "jpg") {
  const u = new URL(url);
  ensure(
    /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url) &&
      u.pathname === "/trial-reels/" + lease + "/final." + kind &&
      !u.search &&
      !u.hash,
  );
  const f = await head(url);
  ensure(f.size > 0 && f.url === url && f.contentType === (kind === "mp4" ? "video/mp4" : "image/jpeg"));
}
async function claim(supportsSeries: boolean) {
  const now = new Date();
  const job = await prisma.$transaction(async (tx) => {
    const p = await lockPilot(tx);
    if (!p.config.enabled || (p.config.series && !supportsSeries)) return null;
    const abandoned = { phase: "rendering", updatedAt: { lt: new Date(Date.now() - 12 * 60000) } };
    await tx.trialJob.updateMany({
      where: { ...abandoned, retries: { gte: 3 } },
      data: {
        phase: "failed",
        error: "Se interrumpió el montaje. Vuelve a ponerlo en cola.",
        lease: null,
        revision: { increment: 1 },
      },
    });
    const row = await tx.trialJob.findFirst({
      where: { due: { gt: now }, retries: { lt: 3 }, OR: [{ phase: "queued" }, abandoned] },
      orderBy: { due: "asc" },
    });
    if (!row) return null;
    const t = await tx.trialReel.findUniqueOrThrow({ where: { id: row.trialId } });
    ensure(t.version === row.trialVersion && !t.published);
    const lease = randomUUID();
    const changed = await tx.trialJob.updateMany({
      where: { trialId: t.id, revision: row.revision },
      data: { lease, phase: "rendering", revision: { increment: 1 }, retries: { increment: 1 } },
    });
    ensure(changed.count);
    const { theme, problem, angle, hook, body, cta, visual, scenes, format, kind } = unpack(t);
    const avatarKey = row.source === "avatar" && p.avatarTrialId === t.id ? p.avatarKey : null;
    return {
      id: t.id,
      code: t.code,
      lease,
      source: row.source,
      avatarKey,
      ...(p.config.series && row.source === "animation"
        ? {
            series: true,
            voiceKey: JSON.parse(p.settings).voiceKey || null,
            replaceDraft: row.error === voiceDraft,
          }
        : {}),
      value: { theme, problem, angle, hook, body, cta, visual, scenes, format, kind },
    };
  });
  if (!job) return reply({ job: null });
  const [video, cover] = await Promise.all([ticket(job.lease, "mp4"), ticket(job.lease, "jpg")]);
  return reply({ job: { ...job, video, cover } });
}
export async function POST(req: Request) {
  if (process.env.VERCEL_ENV !== "production" || Number(req.headers.get("content-length")) > 8192)
    return reply({}, 403);
  const raw = await req.text();
  if (raw.length > 8192 || !validSignature(raw, req.headers.get("x-trial-signature") || ""))
    return reply({}, 401);
  const parsed = command.safeParse(JSON.parse(raw));
  if (!parsed.success) return reply({}, 400);
  const c = parsed.data;
  // El Mac puede subir montajes privados. No puede autorizar ni programar la publicación.
  if(c.op==="organicUpload"){
    try{return reply(await uploadTicket(c.ext));}catch{return reply({},503);}
  }
  try {
    const fresh = await prisma.trialPilot.updateMany({
      where: { id: "main", OR: [{ heartbeat: null }, { heartbeat: { lt: new Date(c.at) } }] },
      data: { heartbeat: new Date(c.at) },
    });
    if (!fresh.count) return reply({}, 409);
    if (c.op === "sample") return reply(await previewTicket(c.key));
    if (c.op === "claim") {
      const cfg = await prisma.trialPilot.findUniqueOrThrow({ where: { id: "main" } });
      if (JSON.parse(cfg.settings).enabled === false) return reply({ job: null });
      if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error();
      await planIfDue();
      return await claim(c.series === 1);
    }
    const where = { trialId: c.id, lease: c.lease, phase: "rendering" };
    const job = await prisma.trialJob.findFirst({ where });
    ensure(job);
    if (c.op === "fail") {
      const error =
        c.error === "upload"
          ? "Ha fallado la subida al banco de vídeo."
          : "El Mac no ha podido montar esta versión.";
      await prisma.trialJob.updateMany({
        where,
        data: {
          phase: job.retries >= 3 ? "failed" : "queued",
          lease: null,
          error: job.error === voiceDraft ? voiceDraft : error,
          revision: { increment: 1 },
        },
      });
      return reply({ ok: true });
    }
    await Promise.all([check(c.videoUrl, c.lease, "mp4"), check(c.coverUrl, c.lease, "jpg")]);
    await prisma.$transaction(async (tx) => {
      const p = await lockPilot(tx);
      ensure(
        c.produced !== "avatar" || (p.avatarTrialId === c.id && !!p.avatarKey && job.source === "avatar"),
      );
      ensure(c.produced === job.source || c.produced === "animation");
      const row = await tx.trialReel.findUniqueOrThrow({ where: { id: c.id } });
      ensure(row.version === job.trialVersion && !row.published);
      const v = JSON.parse(row.payload);
      v.status = "Listo";
      v.asset = c.videoUrl;
      v.format = {
        animation: "Animación IA",
        clip: "Planos de apoyo",
        avatar: "Ilustración o avatar",
        camera: "A cámara",
      }[c.produced];
      ensure(!p.config.series || job.source !== "animation" || !!c.narration, "Falta verificar la locución.");
      const draft = c.narration === "draft";
      const error = draft
        ? voiceDraft
        : c.avatarError
          ? "HeyGen no confirmó el vídeo de pago. Se preparó una animación sin marca. Comprueba el saldo y la plantilla."
          : "";
      const done = await tx.trialJob.updateMany({
        where,
        data: {
          phase: "ready",
          produced: c.produced,
          video: c.videoUrl,
          cover: c.coverUrl,
          seconds: c.seconds,
          error,
          lease: null,
          revision: { increment: 1 },
          trialVersion: { increment: 1 },
        },
      });
      ensure(done.count);
      await tx.trialReel.update({
        where: { id: c.id, version: row.version },
        data: { version: { increment: 1 }, status: v.status, payload: JSON.stringify(v) },
      });
      if (
        draft &&
        JSON.parse(p.settings).voiceKey &&
        !job.video &&
        !job.error &&
        job.retries === 1 &&
        p.updatedAt > job.updatedAt
      ) {
        // Una clave conectada durante un montaje no debe dejarlo varado.
        await tx.trialJob.update({
          where: { trialId: c.id },
          data: { phase: "queued", revision: { increment: 1 } },
        });
      }
      const problem =
        draft && JSON.parse(p.settings).voiceKey
          ? "No se pudo completar la voz. Comprueba los permisos, el saldo y la recarga automática de HeyGen."
          : "";
      await tx.trialPilot.update({ where: { id: "main" }, data: { lastProblem: problem } });
      if (c.produced === "avatar" || c.avatarError) {
        await tx.trialPilot.update({ where: { id: "main" }, data: { avatarKey: null } });
        await notice(
          tx,
          "avatar-" + c.id,
          "Prueba de avatar",
          error || "La primera prueba privada de avatar está lista para revisión.",
          job.monday,
        );
      }
    });
    return reply({ ok: true });
  } catch (e) {
    if (e instanceof PilotError) return reply({}, 409);
    if (c.op === "sample") return reply({}, 503);
    await prisma.trialPilot
      .updateMany({
        where: { id: "main" },
        data: {
          lastProblem:
            "No se ha podido completar la conexión con el montaje. Comprueba el estado de las fichas.",
        },
      })
      .catch(() => {});
    return reply({}, 503);
  }
}
