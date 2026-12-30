// Se importa solo al montar. Los brutos permanecen en el dispositivo.
import { versionNames } from "./organic-trials";
import {
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  QTFF,
  VideoSampleSink,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";

const fps = 30,
  width = 1080,
  height = 1920;
const rate = 48000,
  bitrate = 7_500_000;
const unsupported =
  "Hace falta un navegador con codificación H.264 y AAC. Prueba en Chrome actualizado en el Mac o carga los MP4 ya editados.";

async function readClip(input: Input, name: string, signal: AbortSignal) {
  const video = await input.getPrimaryVideoTrack();
  const audio = await input.getPrimaryAudioTrack();
  if (!video || !audio || !(await video.canDecode()) || !(await audio.canDecode()))
    throw new Error(name + " debe tener vídeo y audio compatibles. Prueba con MP4 H.264 y AAC.");
  const start = await video.getFirstTimestamp();
  const duration = (await video.computeDuration()) - start;
  const frames = Math.round(duration * fps);
  if (!Number.isFinite(duration) || frames < 1 || duration > 120)
    throw new Error("Comprueba la duración de " + name + ".");
  if ((await video.getDisplayWidth()) >= (await video.getDisplayHeight()))
    throw new Error(name + " debe ser vertical.");

  // Respetar los tiempos de cada pista, incluidos los desfases y el priming del AAC.
  // Normalizar por separado permite juntar grabaciones mono/estéreo a 44,1 y 48 kHz.
  let pcm: AudioBuffer | undefined;
  const context = new OfflineAudioContext(2, (frames * rate) / fps, rate);
  for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers()) {
    signal.throwIfAborted();
    if (buffer.numberOfChannels > 2 || buffer.sampleRate > 96000)
      throw new Error("Usa clips con audio mono o estéreo de hasta 96 kHz.");
    pcm ??= new AudioBuffer({
      sampleRate: buffer.sampleRate,
      numberOfChannels: buffer.numberOfChannels,
      length: Math.ceil((buffer.sampleRate * frames) / fps),
    });
    const pos = Math.round((timestamp - start) * buffer.sampleRate);
    if (pos >= pcm.length || pos + buffer.length <= 0) continue;
    for (let c = 0; c < pcm.numberOfChannels; c++)
      pcm.copyToChannel(buffer.getChannelData(c).subarray(Math.max(0, -pos)), c, Math.max(0, pos));
  }
  if (!pcm) throw new Error("Falta el audio de " + name + ".");
  const node = context.createBufferSource();
  node.buffer = pcm;
  node.connect(context.destination);
  node.start();
  const voice = await context.startRendering();
  if (![0, 1].some((c) => voice.getChannelData(c).some((n) => Math.abs(n) > 0.0001)))
    throw new Error(name + " se escucha en silencio. Comprueba el sonido del clip.");
  return { video, start, duration, frames, voice };
}
type Clip = Awaited<ReturnType<typeof readClip>>;

async function combine(
  hook: Clip,
  body: Clip,
  letter: string,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const frames = hook.frames + body.frames;
  if (frames < 3 * fps || frames > 120 * fps)
    throw new Error("Cada gancho con su explicación debe durar de 3 a 120 segundos en total.");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error(unsupported);
  const target = new BufferTarget();
  const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: "in-memory" }) });
  const image = new CanvasSource(canvas, { codec: "avc", bitrate });
  const sound = new AudioBufferSource({ codec: "aac", bitrate: 128000 });
  output.addVideoTrack(image, { frameRate: fps });
  output.addAudioTrack(sound);
  try {
    await output.start();
    let count = 0;
    for (const clip of [hook, body]) {
      signal.throwIfAborted();
      await sound.add(clip.voice);
      // Un único reloj para ambos clips. Ningún fotograma procede del reloj de la pestaña.
      const times = Array.from(
        { length: clip.frames },
        (_, i) => clip.start + (i * clip.duration) / clip.frames,
      );
      let first = true;
      for await (const sample of new VideoSampleSink(clip.video).samplesAtTimestamps(times)) {
        if (!sample) throw new Error("Faltan fotogramas. Revisa las grabaciones.");
        try {
          signal.throwIfAborted();
          sample.drawWithFit(ctx, { fit: "cover" });
          await image.add(count / fps, 1 / fps, first ? { keyFrame: true } : undefined);
          first = false;
          if (++count % 10 === 0) progress(count / frames);
        } finally {
          sample.close();
        }
      }
    }
    if (count !== frames) throw new Error("No se pudieron leer todos los fotogramas.");
    image.close();
    sound.close();
    await output.finalize();
    if (!target.buffer?.byteLength || target.buffer.byteLength > 150_000_000)
      throw new Error("El montaje no se ha podido guardar dentro del límite de 150 MB.");
    return new File([target.buffer], "Trial-" + letter + ".mp4", { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
}

export async function makeMontages(
  common: File,
  hooks: File[],
  signal: AbortSignal,
  report: (letter: string, percent: number) => void,
): Promise<File[]> {
  if (hooks.length < 2 || hooks.length > versionNames.length)
    throw new Error("Elige entre dos y cinco ganchos.");
  if (
    !(await canEncodeVideo("avc", { width, height, bitrate, frameRate: fps })) ||
    !(await canEncodeAudio("aac", { sampleRate: rate, numberOfChannels: 2, bitrate: 128000 }))
  )
    throw new Error(unsupported);
  const open = (file: File) => new Input({ source: new BlobSource(file), formats: [MP4, QTFF] });
  const base = open(common);
  try {
    const body = await readClip(base, "El cuerpo común", signal);
    const files: File[] = [];
    for (const [i, file] of hooks.entries()) {
      signal.throwIfAborted();
      const letter = versionNames[i];
      report(letter, 0);
      const input = open(file);
      try {
        const hook = await readClip(input, "El gancho " + letter, signal);
        files.push(await combine(hook, body, letter, signal, (n) => report(letter, Math.floor(100 * n))));
      } finally {
        input.dispose();
      }
    }
    signal.throwIfAborted();
    return files;
  } finally {
    base.dispose();
  }
}
