// Motor local de producción. Ejecutar en Node con el directorio de trabajo
// del proceso de renderizado, sin importar estas dependencias en la web.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas, GlobalFonts, Image } from "@napi-rs/canvas";
import { drawMotion, inferStyle, motionPlan, timeline } from "../../lib/trial-motion";
import type { Variant } from "../../lib/trial-reels";

const FPS = 24;
const MAX_SECONDS = 75;
const MAX_BYTES = 60_000_000;
const width = 1080;
const height = 1920;
let registered = false;

function loadType() {
  if (registered) return;
  const font = join(
    process.cwd(),
    "node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff",
  );
  if (!GlobalFonts.registerFromPath(font, "Barlow Condensed")) {
    throw new Error("No se pudo cargar la fuente Barlow Condensed del motor local.");
  }
  registered = true;
}

type FrameSource = { count: number; read: (index: number) => Buffer };

// Se escribe un fotograma cada vez. canvas.data() comparte la memoria de
// Skia y el siguiente dibujo debe esperar a que FFmpeg consuma el anterior.
async function run(args: string[], signal: AbortSignal, frames?: FrameSource) {
  signal.throwIfAborted();
  const child = spawn(
    process.env.FFMPEG_PATH || "ffmpeg",
    ["-hide_banner", "-nostdin", "-nostats", "-max_alloc", "134217728", ...args],
    { stdio: ["pipe", "ignore", "pipe"], signal, killSignal: "SIGKILL" },
  );
  let diagnostic = "";
  let problem: unknown;
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    diagnostic = (diagnostic + chunk).slice(-16384);
  });
  const closed = new Promise<number | null>((resolve) => {
    child.once("error", (e) => {
      problem = e;
    });
    child.once("close", resolve);
  });
  child.stdin.on("error", (e) => {
    problem ??= e;
  });
  try {
    if (frames) {
      for (let i = 0; i < frames.count; i++) {
        signal.throwIfAborted();
        const raw = frames.read(i);
        await new Promise<void>((resolve, reject) => {
          child.stdin.write(raw, (error) => (error ? reject(error) : resolve()));
        });
      }
    }
    child.stdin.end();
  } catch (error) {
    problem ??= error;
    child.kill("SIGKILL");
  }
  const status = await closed;
  signal.throwIfAborted();
  if (status !== 0 || problem) {
    const missing = (problem as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
    throw new Error(
      missing
        ? "No se encuentra FFmpeg. Comprueba FFMPEG_PATH o el PATH del motor local."
        : "FFmpeg no pudo procesar el vídeo. Comprueba el clip y la instalación local.",
      {
        cause: problem ?? diagnostic.trim(),
      },
    );
  }
  return diagnostic;
}

// Solo se admiten vídeos MP4/MOV locales. Nunca se pasa a FFmpeg una URL,
// una ruta proporcionada por el usuario ni una lista de reproducción.
function clipInput(path: string) {
  return [
    "-protocol_whitelist",
    "file",
    "-enable_drefs",
    "0",
    "-max_pixels",
    "9000000",
    "-threads",
    "2",
    "-f",
    "mov",
    "-i",
    path,
  ];
}

async function inspect(path: string, signal: AbortSignal) {
  const log = await run(
    [...clipInput(path), "-map", "0:v:0", "-frames:v", "1", "-c:v", "copy", "-f", "null", "-"],
    signal,
  );
  const input = log.split("Output #")[0];
  const stamp = input.match(/^\s*Duration:\s*(\d+):(\d+):([\d.]+)/m);
  const seconds = stamp ? Number(stamp[1]) * 3600 + Number(stamp[2]) * 60 + Number(stamp[3]) : 0;
  if (!Number.isFinite(seconds) || seconds < 0.25 || seconds > MAX_SECONDS) {
    throw new Error("El clip debe durar entre 0,25 y " + MAX_SECONDS + " segundos.");
  }
  return { seconds, audio: /^\s*Stream #0:\d+[^\n]*: Audio:/m.test(input) };
}

export async function renderTrial(
  t: Variant & { code: string },
  clip?: Buffer,
  signal?: AbortSignal,
): Promise<{ mp4: Buffer; jpg: Buffer; seconds: number }> {
  signal?.throwIfAborted();
  if (!t.hook.trim()) throw new Error("Falta el gancho para renderizar el vídeo.");
  if (clip && (!clip.byteLength || clip.byteLength > MAX_BYTES)) {
    throw new Error("El clip debe ser un MP4 válido de hasta 60 MB.");
  }
  loadType();
  const timeout = AbortSignal.timeout(240_000);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const dir = await mkdtemp(join(tmpdir(), "ffc-trial-"));
  const source = join(dir, "source.mp4");
  const output = join(dir, "reel.mp4");
  const cover = join(dir, "cover.jpg");
  try {
    let voice = 0;
    if (clip) {
      await writeFile(source, clip, { signal: stop, mode: 0o600 });
      const info = await inspect(source, stop);
      if (t.format === "Ilustración o avatar" && info.audio) voice = info.seconds;
    }
    const sequence = motionPlan(t.visual);
    const plan = timeline(t, sequence[0] || inferStyle(t), voice, 1, sequence);
    if (!plan.shots.length || !Number.isFinite(plan.duration) || plan.duration > MAX_SECONDS) {
      throw new Error("Acorta el guion para que el vídeo dure hasta " + MAX_SECONDS + " segundos.");
    }
    const count = Math.ceil(plan.duration * FPS);
    const seconds = count / FPS;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;

    // El panel de imagen de drawMotion sustituye la animación central.
    // El clip se compone dentro del panel, sin invadir marca ni subtítulos.
    const panel = clip ? new Image() : undefined;
    if (panel) {
      panel.src = createCanvas(824, 560).toBuffer("image/png");
      await panel.decode();
    }
    const args = [
      "-loglevel",
      "error",
      "-filter_threads",
      "2",
      "-filter_complex_threads",
      "2",
      "-f",
      "rawvideo",
      "-pixel_format",
      "rgba",
      "-video_size",
      width + "x" + height,
      "-framerate",
      String(FPS),
      "-i",
      "pipe:0",
    ];
    if (clip) {
      if (!voice) args.push("-stream_loop", "-1");
      args.push(...clipInput(source));
    }
    if (!voice) args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
    if (clip) {
      // Se conserva el plano completo (incluidos los pies y la barra). El
      // fondo suavizado rellena los márgenes de los vídeos verticales.
      args.push(
        "-filter_complex",
        "[1:v:0]setpts=PTS-STARTPTS,split[scene][bg];" +
          "[bg]scale=188:128,boxblur=8:2,eq=brightness=-0.16:saturation=0.65,scale=756:514,setsar=1[blur];" +
          "[scene]scale=756:514:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[fit];" +
          "[blur][fit]overlay=x=(W-w)/2:y=(H-h)/2[insert];" +
          "[0:v:0][insert]overlay=x=510-overlay_w/2:y=676-overlay_h/2:eof_action=repeat[composite]",
        "-map",
        "[composite]",
      );
    } else {
      args.push("-map", "0:v:0");
    }
    args.push("-map", clip && !voice ? "2:a:0" : "1:a:0");
    if (voice) args.push("-af", "aresample=async=1:first_pts=0,apad");
    args.push(
      "-t",
      seconds.toFixed(6),
      "-map_metadata",
      "-1",
      "-map_chapters",
      "-1",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-maxrate",
      "5000k",
      "-bufsize",
      "7500k",
      "-g",
      String(FPS * 2),
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      output,
    );
    await run(args, stop, {
      count,
      read(index) {
        drawMotion(ctx, plan, index / FPS, panel as unknown as HTMLImageElement | undefined);
        return canvas.data();
      },
    });
    const size = (await stat(output)).size;
    if (!size || size > MAX_BYTES) throw new Error("El MP4 generado debe ocupar entre 1 byte y 60 MB.");
    // La portada debe incluir también el fotograma del avatar o del plano.
    const stamp = Math.min(0.85, plan.shots[0].end * 0.55);
    await run(
      [
        "-loglevel",
        "error",
        "-ss",
        stamp.toFixed(4),
        "-i",
        output,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        "-update",
        "1",
        cover,
      ],
      stop,
    );
    const [mp4, jpg] = await Promise.all([
      readFile(output, { signal: stop }),
      readFile(cover, { signal: stop }),
    ]);
    return { mp4, jpg, seconds };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
