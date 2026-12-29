import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { blankTrial, type Variant } from "../../lib/trial-reels";
import { renderTrial } from "./trial-render";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const ffprobe = process.env.FFPROBE_PATH || join(dirname(ffmpeg), "ffprobe");
const trial = {
  ...blankTrial(),
  code: "TEST-1",
  hook: "¿Al recibir el snatch?",
  theme: "Snatch",
  visual: "Plan: barra, texto, crono",
  scenes: [],
  cta: "",
} satisfies Variant & { code: string };

type Result = Awaited<ReturnType<typeof renderTrial>>;

async function check(result: Result, path: string, insert: boolean, voiced = false) {
  const { mp4, jpg, seconds } = result;
  assert.ok(mp4.length > 10000 && mp4.length < 60_000_000);
  assert.ok(mp4.indexOf("moov") < mp4.indexOf("mdat"), "MP4 optimizado para reproducción progresiva");
  await writeFile(path, mp4);
  const probe = JSON.parse(
    execFileSync(ffprobe, ["-v", "error", "-show_streams", "-of", "json", path], { encoding: "utf8" }),
  );
  const [video, audio] = probe.streams;
  assert.equal(video.codec_name, "h264");
  assert.deepEqual([video.width, video.height, video.pix_fmt], [1080, 1920, "yuv420p"]);
  assert.equal(video.r_frame_rate, "24/1");
  assert.ok(Math.abs(Number(video.duration) - seconds) < 0.05);
  assert.equal(audio.codec_name, "aac");
  assert.ok(Math.abs(Number(audio.duration) - seconds) < 0.05);
  const pcm = execFileSync(ffmpeg, [
    "-v",
    "error",
    "-i",
    path,
    "-map",
    "0:a",
    "-ac",
    "1",
    "-ar",
    "8000",
    "-f",
    "s16le",
    "pipe:1",
  ]);
  assert.ok(pcm.length > 8000);
  assert.equal(
    pcm.some((sample) => sample !== 0),
    voiced,
    "Solo el avatar puede tener audio",
  );
  assert.equal(jpg.readUInt16BE(), 0xffd8);
  const image = await loadImage(jpg);
  assert.deepEqual([image.width, image.height], [1080, 1920]);
  const ctx = createCanvas(1080, 1920).getContext("2d");
  ctx.drawImage(image, 0, 0);
  const [red, green] = ctx.getImageData(510, 676, 1, 1).data;
  assert.equal(red > 190 && green < 80, insert, "El clip sustituye solo el panel central");
  for (const [y, h] of [
    [185, 90],
    [1030, 430],
    [1570, 80],
  ]) {
    const data = ctx.getImageData(55, y, 920, h).data;
    assert.ok(
      data.some((value, i) => i % 4 === 1 && value > 150),
      "Marca y textos visibles",
    );
  }
}

async function main() {
  const dir = await mkdtemp(join(tmpdir(), "trial-render-test-"));
  const old = process.env.TMPDIR;
  process.env.TMPDIR = dir;
  try {
    await assert.rejects(renderTrial({ ...trial, hook: "" }), /gancho/);
    await assert.rejects(renderTrial({ ...trial, body: "Otra repetición. ".repeat(70) }), /Acorta/);
    await assert.rejects(renderTrial(trial, Buffer.from("no es un MP4")), /FFmpeg/);
    const stop = new AbortController();
    const cancelled = renderTrial({ ...trial, scenes: ["Tirón.", "Recepción."] }, undefined, stop.signal);
    const timer = setTimeout(() => stop.abort(), 150);
    try {
      await assert.rejects(cancelled, { name: "AbortError" });
    } finally {
      clearTimeout(timer);
    }
    assert.deepEqual(await readdir(dir), [], "Una cancelación no deja archivos");
    const result = await renderTrial(trial);
    await check(result, join(dir, "motion.mp4"), false);
    const source = join(dir, "clip.mp4");
    // Una carta de color y ruido de control permiten detectar si el audio se ha filtrado.
    execFileSync(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=0xe63324:s=540x960:r=24:d=1.5",
      "-f",
      "lavfi",
      "-i",
      "anoisesrc=color=pink:seed=2:d=1.5:a=0.1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      source,
    ]);
    const clip = await readFile(source);
    const support = await renderTrial({ ...trial, format: "Planos de apoyo" }, clip);
    assert.equal(support.seconds, result.seconds);
    await check(support, join(dir, "support.mp4"), true);
    const avatar = await renderTrial({ ...trial, format: "Ilustración o avatar" }, clip);
    assert.equal(avatar.seconds, 1.5);
    await check(avatar, join(dir, "avatar.mp4"), true, true);
    assert.ok(
      (await readdir(dir)).every((name) => !name.startsWith("ffc-trial-")),
      "Limpieza tras exportar",
    );
    console.log("Trial Reels · render, portada, clip, audio y cancelación correctos");
  } finally {
    if (old === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = old;
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
