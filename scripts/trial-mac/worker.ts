// Proceso independiente del Mac. Ejecutar desde su carpeta con node --import tsx scripts/trial-mac/worker.ts.
import {
  constants as cryptoConstants,
  createPrivateKey,
  privateDecrypt,
  sign,
  type KeyObject,
} from "node:crypto";
import { constants, readFileSync } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { join } from "node:path";
import { put } from "@vercel/blob/client";
import { makeAvatar } from "./avatar";
import { movementFor } from "../../lib/trial-series";
import { renderTrial } from "./trial-render";
import type { Variant } from "../../lib/trial-reels";

const endpoint = "https://app.fisiofitteam.com/api/integrations/trial-render";
const safeCode = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
type Target = { path: string; token: string };
type Job = {
  id: string;
  lease: string;
  code: string;
  series?: boolean;
  voiceKey?: string;
  source: "animation" | "clip" | "avatar" | "camera";
  avatarKey?: string;
  value: Variant;
  video: Target;
  cover: Target;
};
type Produced = "animation" | "clip" | "camera" | "avatar";
type Operation =
  | { op: "claim"; series: 1 }
  | {
      op: "done";
      id: string;
      lease: string;
      videoUrl: string;
      coverUrl: string;
      seconds: number;
      produced: Produced;
      avatarError?: true;
      narration?: "draft" | "full";
    }
  | { op: "fail"; id: string; lease: string; error: "render" | "upload" };

async function post(key: KeyObject, operation: Operation) {
  const body = JSON.stringify({ at: Date.now(), ...operation });
  const signature = sign(null, Buffer.from(body), key).toString("base64");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "x-trial-signature": signature },
    body,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(75_000),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  if (operation.op !== "claim") {
    await response.body?.cancel();
    return null;
  }
  const { job } = (await response.json()) as { job: Job | null };
  if (job === null) return null;
  if (!job || typeof job.id !== "string" || !job.id || typeof job.lease !== "string" || !job.lease) {
    throw new Error("Ficha incompleta");
  }
  return job;
}

import { availableClip } from "../../lib/trial-media";
function mediaName(job: Job) {
  if (job.source === "camera") return job.code + "-camara.mp4";
  if (job.source === "clip") return availableClip(job.value.theme);
}

async function localClip(job: Job) {
  const name = mediaName(job);
  if (!name) return;
  try {
    if (!(await lstat("media")).isDirectory()) return;
    const file = await open(
      join("media", name),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const info = await file.stat();
      if (!info.isFile() || !info.size || info.size > 60_000_000) return;
      return await file.readFile();
    } finally {
      await file.close();
    }
  } catch {
    return;
  }
}

async function produce(job: Job): Promise<{
  result: Awaited<ReturnType<typeof renderTrial>>;
  produced: Produced;
  narration?: "draft" | "full";
  avatarError?: true;
}> {
  const item = { ...job.value, code: job.code };
  if (job.series && job.source === "animation") {
    const movement = movementFor(item.theme);
    if (!movement) throw Error("Falta la animación del movimiento");
    const { renderSeries } = require("./series/render.cjs");
    const { narrator } = require("./series/voice.cjs");
    const result = await renderSeries(item, movement, narrator(job.code, job.voiceKey));
    return { result, produced: "animation", narration: result.full ? "full" : "draft" };
  }
  let avatarError: true | undefined;
  if (job.source === "avatar" && typeof job.avatarKey === "string" && job.avatarKey.trim()) {
    try {
      const key = privateDecrypt(
        {
          key: readFileSync("avatar.pem"),
          oaepHash: "sha256",
          padding: cryptoConstants.RSA_PKCS1_OAEP_PADDING,
        },
        Buffer.from(job.avatarKey, "base64"),
      )
        .toString("utf8")
        .trim();
      if (!key) throw new Error("Falta autorización");
      const { code, hook, body, cta } = item;
      const video = await makeAvatar({ code, hook, body, cta }, key);
      if (!video?.length) throw new Error("Falta el vídeo");
      const result = await renderTrial({ ...item, format: "Ilustración o avatar" }, video);
      return { result, produced: "avatar" };
    } catch {
      avatarError = true;
    }
  }
  const clip = await localClip(job);
  if (clip) {
    const camera = job.source === "camera";
    // El motor conserva la voz del avatar o del archivo de cámara
    // autorizado para la ficha. Las tomas de apoyo salen mudas.
    const format = camera ? "Ilustración o avatar" : "Planos de apoyo";
    try {
      const result = await renderTrial({ ...item, format }, clip);
      return { result, produced: camera ? "camera" : "clip" };
    } catch (error) {
      if (camera || (error instanceof Error && /^(Abort|Timeout)Error$/.test(error.name))) throw error;
      // Una toma de apoyo ilegible se puede sustituir por la animación.
    }
  }
  return {
    result: await renderTrial({ ...item, format: "Animación IA" }),
    produced: "animation",
    avatarError,
  };
}

async function upload(target: Target, data: Buffer, contentType: "video/mp4" | "image/jpeg") {
  if (!target?.path || !target.token) throw new Error("Falta autorización");
  const result = await put(target.path, data, {
    access: "public",
    contentType,
    token: target.token,
    abortSignal: AbortSignal.timeout(120_000),
  });
  if (result.pathname !== target.path || !result.url) throw new Error("Destino inesperado");
  return result.url;
}

async function main() {
  process.umask(0o077);
  const key = createPrivateKey(await readFile("device.pem"));
  let failures = 0;
  for (let i = 0; i < 14 && failures < 2; i++) {
    const start = Date.now();
    let job: Job | null = null;
    let error: "render" | "upload" = "render";
    try {
      job = await post(key, { op: "claim", series: 1 });
      if (!job) break;
      if (typeof job.code !== "string" || !safeCode.test(job.code)) throw new Error("Código no válido");
      const { result, produced, avatarError, narration } = await produce(job);
      error = "upload";
      const videoUrl = await upload(job.video, result.mp4, "video/mp4");
      const coverUrl = await upload(job.cover, result.jpg, "image/jpeg");
      await post(key, {
        op: "done",
        id: job.id,
        lease: job.lease,
        videoUrl,
        coverUrl,
        seconds: result.seconds,
        produced,
        avatarError,
        narration,
      });
      console.log(
        job.code,
        result.mp4.length + result.jpg.length + " B",
        result.seconds.toFixed(2) + " s",
        Date.now() - start + " ms",
      );
    } catch (issue) {
      failures++;
      if (job) {
        await post(key, { op: "fail", id: job.id, lease: job.lease, error }).catch(() => undefined);
      }
      const code = typeof job?.code === "string" && safeCode.test(job.code) ? job.code : "-";
      console.error(
        code,
        job ? error : "claim",
        issue instanceof Error && /^HTTP [0-9]{3}$/.test(issue.message) ? issue.message : "sin respuesta",
        Date.now() - start + " ms",
      );
    }
  }
  if (failures) process.exitCode = 1;
}

// Los errores del SDK pueden incluir credenciales o URL firmadas.
main().catch(() => {
  process.exitCode = 1;
});
