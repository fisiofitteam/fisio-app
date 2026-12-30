// Integración local con ffmpeg. node --import tsx tests/organic-codec.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { checkOrganicVideo } from "../lib/organic-codec";

function make(input: string, ...args: string[]) {
  const data = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    input,
    ...args,
    "-movflags",
    "+empty_moov+frag_keyframe",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  return new File([new Uint8Array(data)], "ejemplo.mp4", { type: "video/mp4" });
}

async function main() {
  const video = "color=blue:s=64x96:d=0.25";
  await checkOrganicVideo(make(video, "-c:v", "libx264", "-pix_fmt", "yuv420p"));
  await assert.rejects(
    checkOrganicVideo(make(video, "-c:v", "libx264", "-pix_fmt", "yuv420p10le")),
    /perfil.*H.264 SDR/,
  );
  await assert.rejects(
    checkOrganicVideo(
      make(video, "-c:v", "libx264", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc"),
    ),
    /perfil.*H.264 SDR/,
  );
  await assert.rejects(checkOrganicVideo(make("anullsrc=d=0.2", "-c:a", "aac")), /Falta la pista/);
  await assert.rejects(checkOrganicVideo(new File(["MP4 inválido"], "reel.mp4")), /H.264 SDR/);
  await assert.rejects(
    checkOrganicVideo(make(video, "-c:v", "libx264", "-frames:v", "1")),
    /Faltan fotogramas/,
  );
  console.log("OK · AVC de 8 bits, High 10, HDR, solo audio, archivo dañado y fotograma único");
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
