"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "@fontsource/barlow-condensed/latin-700.css";
import {
  drawMotion,
  inferStyle,
  motionPlan,
  timeline,
  type MotionInput,
  type MotionStyle,
  type Timeline,
} from "../lib/trial-motion";

type Props = MotionInput & {
  audioUrl?: string;
  variants?: (Pick<MotionInput, "code" | "hook"> & Partial<MotionInput>)[];
};
const styles: Record<MotionStyle, string> = {
  timer: "Cronómetro",
  board: "Pizarra del box",
  plates: "Barra y discos",
  type: "Texto en movimiento",
};
const button =
  "rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-slate-100 hover:border-amber-300 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40";
const input = "w-full rounded-lg border border-white/20 bg-neutral-900 px-2 py-2 text-sm text-slate-100";
const fileInput =
  "block w-full text-xs text-slate-300 file:mr-2 file:rounded-md file:border-0 file:bg-neutral-700 file:px-2 file:py-1.5 file:text-slate-100";
const seconds = (v: number) => v.toFixed(1).replace(".", ",") + " s";
const stem = (id: string) => "FFC_" + (id.replace(/[^\w-]/g, "_").slice(0, 55) || "Trial");
function videoType(voice: boolean) {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return "";
  return (
    [
      voice ? 'video/mp4;codecs="avc1.42E028,mp4a.40.2"' : 'video/mp4;codecs="avc1.42E028"',
      voice ? 'video/mp4;codecs="avc1.42E028,opus"' : 'video/mp4;codecs="avc1"',
      "video/mp4",
      voice ? "video/webm;codecs=vp8,opus" : "video/webm;codecs=vp8",
      "video/webm",
    ].find((type) => MediaRecorder.isTypeSupported(type)) || ""
  );
}
function surface() {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Este navegador no permite dibujar el vídeo.");
  return ctx;
}
function cover(plan: Timeline, image: HTMLImageElement | null) {
  const ctx = surface();
  drawMotion(ctx, plan, Math.min(0.85, plan.shots[0].end * 0.55), image);
  return new Promise<Blob>((resolve, reject) => {
    ctx.canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo crear la portada."))),
      "image/jpeg",
      0.96,
    );
  });
}

type Voice = { context: AudioContext; source: AudioBufferSourceNode };
function speak(audio: AudioBuffer): Voice {
  const context = new AudioContext(),
    source = context.createBufferSource();
  source.buffer = audio;
  return { context, source };
}
function requireVisible() {
  if (document.hidden) throw new Error("Vuelve a intentarlo con esta pestaña visible para evitar cortes.");
}
async function record(
  plan: Timeline,
  image: HTMLImageElement | null,
  audio: AudioBuffer | null,
  mime: string,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  requireVisible();
  signal.throwIfAborted();
  const ctx = surface();
  const stream = ctx.canvas.captureStream(30);
  let voice: Voice | undefined,
    frame = 0;
  try {
    if (audio) {
      voice = speak(audio);
      const sink = voice.context.createMediaStreamDestination();
      voice.source.connect(sink);
      stream.addTrack(sink.stream.getAudioTracks()[0]);
      await voice.context.resume();
    }
    signal.throwIfAborted();
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const parts: Blob[] = [];
    return await new Promise<Blob>((resolve, reject) => {
      function finish(error?: Error) {
        cancelAnimationFrame(frame);
        signal.removeEventListener("abort", cancel);
        document.removeEventListener("visibilitychange", visibility);
        if (error) reject(error);
        if (recorder.state !== "inactive") recorder.stop();
      }
      function cancel() {
        finish(new Error("Exportación cancelada."));
      }
      function visibility() {
        if (document.hidden)
          finish(new Error("Se ha ocultado la pestaña. Repite la exportación con la vista abierta."));
      }
      recorder.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      recorder.onerror = () =>
        finish(new Error("No se pudo codificar el vídeo. Prueba en Chrome de escritorio."));
      recorder.onstop = () => {
        if (parts.length) resolve(new Blob(parts, { type: mime.split(";")[0] }));
        else reject(new Error("No se recibió vídeo. Comprueba los permisos del navegador."));
      };
      recorder.start(1000);
      signal.addEventListener("abort", cancel, { once: true });
      document.addEventListener("visibilitychange", visibility);
      const started = performance.now();
      voice?.source.start();
      let last = -1,
        notice = -1;
      function draw() {
        const elapsed = (performance.now() - started) / 1000;
        try {
          if (elapsed >= plan.duration) {
            finish();
            return;
          }
          if (elapsed - last >= 0.03) {
            drawMotion(ctx, plan, elapsed, image);
            last = elapsed;
            if (last - notice > 0.24) {
              notice = last;
              progress(elapsed / plan.duration);
            }
          }
          frame = requestAnimationFrame(draw);
        } catch {
          finish(new Error("No se ha podido dibujar una escena del vídeo."));
        }
      }
      draw();
    });
  } finally {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach((track) => track.stop());
    if (voice) void voice.context.close();
  }
}

export default function TrialMotion({
  hook,
  body,
  cta,
  code,
  scenes,
  theme,
  visual,
  variants,
  audioUrl,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const task = useRef<AbortController | null>(null);
  const [style, setStyle] = useState<MotionStyle | "auto">("auto");
  const [pace, setPace] = useState(1);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [audio, setAudio] = useState<AudioBuffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [job, setJob] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ url: string; name: string } | null>(null);
  const [format, setFormat] = useState<string | null>(null);
  const [mode, setMode] = useState<"hooks" | "full">("hooks");
  const [batchPage, setBatchPage] = useState(0);
  const [fontReady, setFontReady] = useState(false);
  const load = useRef(0);
  // The host can pass a freshly allocated array each render. Keep playback
  // stable as long as its actual contents haven't changed.
  const key = JSON.stringify({ code, hook, body, cta, scenes, theme, visual });
  const current = useMemo<MotionInput>(() => JSON.parse(key), [key]);
  const directions = useMemo(() => motionPlan(current.visual), [current]);
  const activeStyle = style === "auto" ? directions[0] || inferStyle(current) : style;
  const plan = useMemo(
    () => timeline(current, activeStyle, audio?.duration, pace, style === "auto" ? directions : []),
    [current, activeStyle, audio, pace, style, directions],
  );
  const batch = [current, ...(variants || []).map((v) => ({ ...current, ...v }))].filter(
    (item, i, all) => item.hook.trim() && all.findIndex((v) => v.hook.trim() === item.hook.trim()) === i,
  );
  const pageSize = 6,
    pages = Math.ceil(batch.length / pageSize);
  const page = Math.min(batchPage, Math.max(0, pages - 1));
  const selection = batch.slice(page * pageSize, page * pageSize + pageSize);
  const plans = selection.map((item) => {
    // Keep the opening visual constant when testing different hooks.
    const sequence = style === "auto" ? motionPlan(item.visual) : [];
    if (sequence.length) sequence[0] = activeStyle;
    return timeline(
      mode === "hooks" ? { ...item, scenes: [], body: "", cta: "" } : item,
      activeStyle,
      0,
      pace,
      sequence,
    );
  });
  const batchDuration = plans.reduce((a, p) => a + p.duration, 0);
  const progress = useRef(0);
  useEffect(() => {
    document.fonts
      .load('700 110px "Barlow Condensed"')
      .catch(() => {})
      .finally(() => setFontReady(true));
    return () => {
      task.current?.abort();
      load.current++;
    };
  }, []);
  useEffect(() => {
    setFormat(videoType(!!audio));
  }, [audio]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  useEffect(() => {
    task.current?.abort();
    setPlaying(false);
    setAt(0);
    setResult(null);
    progress.current = 0;
  }, [plan, image]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d", { alpha: false });
    if (ctx) drawMotion(ctx, plan, at, image);
  }, [at, image, plan, fontReady]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const base = progress.current >= plan.duration ? 0 : progress.current;
    const voice = audio ? speak(audio) : null;
    if (voice) {
      voice.source.connect(voice.context.destination);
      void voice.context.resume();
      voice.source.start(0, base);
    }
    const start = performance.now();
    const advance = () => {
      const time = base + (voice ? voice.context.currentTime : (performance.now() - start) / 1000);
      progress.current = Math.min(time, plan.duration);
      setAt(progress.current);
      if (time < plan.duration) frame = requestAnimationFrame(advance);
      else setPlaying(false);
    };
    advance();
    return () => {
      cancelAnimationFrame(frame);
      if (voice) void voice.context.close();
    };
  }, [playing, plan, audio]);

  async function attach(file?: File, url?: string) {
    const id = ++load.current;
    setAudio(null);
    setLoading(!!(file || url));
    setError("");
    if (!file && !url) return;
    try {
      if (file && file.size > 25 * 1024 * 1024) throw new Error();
      const bytes = file
        ? await file.arrayBuffer()
        : await (async () => {
            const src = new URL(url!, location.href);
            if (src.origin !== location.origin) throw new Error();
            const res = await fetch(src);
            if (!res.ok) throw new Error();
            return res.arrayBuffer();
          })();
      const decoder = new OfflineAudioContext(1, 1, 44100);
      const data = await decoder.decodeAudioData(bytes);
      if (data.duration < 1 || data.duration > 120) throw new Error();
      if (id === load.current) setAudio(data);
    } catch {
      if (id === load.current)
        setError("No se pudo cargar la voz. Elige un audio válido de 1 a 120 segundos y hasta 25 MB.");
    } finally {
      if (id === load.current) setLoading(false);
    }
  }
  useEffect(() => {
    void attach(undefined, audioUrl);
  }, [code, audioUrl]);
  async function picture(file?: File) {
    setImage(null);
    setError("");
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError("Usa una imagen de hasta 15 MB.");
      return;
    }
    const src = URL.createObjectURL(file);
    setLoading(true);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 36e6) throw new Error();
      setImage(img);
    } catch {
      setError("Usa un archivo PNG, JPG o WebP de hasta 36 megapíxeles.");
    } finally {
      URL.revokeObjectURL(src);
      setLoading(false);
    }
  }
  async function save(kind: "cover" | "video" | "batch") {
    if (task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    setJob("Preparando…");
    setPlaying(false);
    setError("");
    setResult(null);
    try {
      const isBatch = kind === "batch";
      const mime = videoType(!isBatch && !!audio);
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const name = stem(code);
      let file: Blob, filename: string;
      if (kind === "cover") {
        file = await cover(plan, image);
        filename = name + "_portada.jpg";
      } else {
        if (!mime) throw new Error("Tu navegador no puede exportar vídeo. Prueba en Chrome de escritorio.");
        if (!isBatch) {
          file = await record(plan, image, audio, mime, ctrl.signal, (v) =>
            setJob("Generando vídeo · " + Math.round(v * 100) + " %"),
          );
          filename = name + "." + ext;
        } else {
          const JSZip = (await import("jszip")).default;
          const zip = new JSZip();
          for (let i = 0; i < plans.length; i++) {
            const item = plans[i],
              prefix = String(i + 1).padStart(2, "0") + "_" + stem(selection[i].code);
            const clip = await record(item, image, null, mime, ctrl.signal, (v) =>
              setJob("Vídeo " + (i + 1) + " de " + plans.length + " · " + Math.round(v * 100) + " %"),
            );
            zip.file(prefix + "." + ext, clip);
            zip.file(prefix + "_portada.jpg", await cover(item, image));
          }
          setJob("Preparando ZIP…");
          file = await zip.generateAsync({ type: "blob", compression: "STORE" });
          filename = name + (mode === "hooks" ? "_ganchos_" : "_lote_") + (page + 1) + ".zip";
        }
      }
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(file);
      setResult({ url, name: filename });
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
    } catch (e) {
      if (!ctrl.signal.aborted)
        setError(e instanceof Error ? e.message : "No se pudo exportar. Prueba en Chrome de escritorio.");
    } finally {
      task.current = null;
      setJob("");
    }
  }

  const ready = !!hook.trim() && fontReady && !job && !loading;
  return (
    <section className="rounded-2xl border border-white/10 bg-[#15171a] p-4 text-slate-100">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Vídeo sin grabarte</h3>
        <span className="text-xs text-slate-400">1080 × 1920 · {seconds(plan.duration)}</span>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="mx-auto w-full max-w-[218px]">
          <canvas
            aria-label="Vista previa del reel vertical"
            width="540"
            height="960"
            ref={canvas}
            className="block aspect-[9/16] w-full rounded-xl border border-white/10"
          />
          <div className="mt-2 flex items-center gap-2">
            <button type="button" className={button} disabled={!ready} onClick={() => setPlaying((v) => !v)}>
              {playing ? "Pausar" : at >= plan.duration ? "Repetir" : "Ver"}
            </button>
            <input
              type="range"
              min={0}
              max={plan.duration}
              step={0.01}
              value={at}
              disabled={!ready}
              aria-label="Posición en el vídeo"
              className="min-w-0 flex-1 accent-yellow-400"
              onChange={(e) => {
                setPlaying(false);
                progress.current = Number(e.target.value);
                setAt(progress.current);
              }}
            />
            <span className="text-xs tabular-nums text-slate-400">{seconds(at)}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 basis-[228px] space-y-3">
          <label className="block text-xs text-slate-300">
            Animación
            <select
              className={input + " mt-1"}
              value={style}
              onChange={(e) => setStyle(e.target.value as typeof style)}
              disabled={!!job || !!image}
            >
              <option value="auto">
                Automática · {directions.length ? "Plan por escenas" : styles[inferStyle(current)]}
              </option>
              {Object.entries(styles).map(([v, s]) => (
                <option key={v} value={v}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          {!image && style === "auto" && (
            <div className="space-y-1 text-xs leading-relaxed text-slate-400">
              {directions.length > 0 && (
                <p className="text-amber-300">Plan activo · {directions.map((s) => styles[s]).join(" → ")}</p>
              )}
              <p>
                En Guion, añade o edita una línea como «Plan: barra, texto, crono, pizarra» en el campo
                visual, empezando por el gancho.
              </p>
            </div>
          )}
          {!audio && (
            <label className="block text-xs text-slate-300">
              Ritmo
              <select
                className={input + " mt-1"}
                value={pace}
                onChange={(e) => setPace(Number(e.target.value))}
                disabled={!!job}
              >
                <option value=".8">Pausado</option>
                <option value="1">Normal</option>
                <option value="1.25">Ágil</option>
              </select>
            </label>
          )}
          <label className="block text-xs text-slate-300">
            Ilustración o logo propio
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={!!job || loading}
              className={fileInput + " mt-1"}
              onChange={(e) => {
                void picture(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {image && (
            <button
              type="button"
              disabled={!!job}
              onClick={() => setImage(null)}
              className="text-xs text-amber-300 underline"
            >
              Quitar imagen y recuperar animación
            </button>
          )}
          <label className="block text-xs text-slate-300">
            Locución opcional
            <input
              key={code}
              type="file"
              accept="audio/*"
              disabled={!!job || loading}
              className={fileInput + " mt-1"}
              onChange={(e) => {
                void attach(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {audio && (
            <button
              type="button"
              disabled={!!job}
              onClick={() => void attach()}
              className="text-xs text-amber-300 underline"
            >
              Quitar audio de {seconds(audio.duration)}
            </button>
          )}
          <p className="text-xs leading-relaxed text-slate-400">
            {audio ? "La duración se adapta al audio. Revisa el ajuste de cada frase. " : ""}Los archivos que
            elijas se procesan solo en este dispositivo.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!ready || !format}
              className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-semibold text-black disabled:opacity-40"
              onClick={() => void save("video")}
            >
              Descargar {format?.includes("mp4") ? "MP4" : format ? "WebM" : "vídeo"}
            </button>
            <button type="button" className={button} disabled={!ready} onClick={() => void save("cover")}>
              Portada JPG
            </button>
          </div>
          {format !== null && !format.includes("mp4") && (
            <p className="text-xs text-amber-200">
              {format
                ? "Este navegador genera WebM. Convierte a MP4 antes de publicar si tu editor lo necesita."
                : "Usa un navegador de escritorio compatible para descargar vídeo."}
            </p>
          )}
          {audio && format?.includes("mp4") && !format.includes("mp4a") && (
            <p className="text-xs text-amber-200">
              El navegador puede guardar la voz en Opus. Si Instagram rechaza el vídeo o no se oye, convierte
              el audio a AAC.
            </p>
          )}
        </div>
      </div>
      {batch.length > 1 && (
        <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-36 text-xs text-slate-300">
              Probar {batch.length} ganchos
              <select
                value={mode}
                className={input + " mt-1"}
                disabled={!!job}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="hooks">Solo aperturas</option>
                <option value="full">Vídeos completos</option>
              </select>
            </label>
            {pages > 1 && (
              <select
                aria-label="Grupo de vídeos"
                value={page}
                className={input + " !w-auto"}
                disabled={!!job}
                onChange={(e) => setBatchPage(Number(e.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i}>
                    {i * pageSize + 1}–{Math.min((i + 1) * pageSize, batch.length)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className={button}
              disabled={!ready || !format || batchDuration > 180}
              onClick={() => void save("batch")}
            >
              ZIP · {selection.length} vídeos y portadas
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            {batchDuration > 180
              ? "Este lote supera 3 minutos. Acorta los textos o exporta las aperturas."
              : "Todos los ganchos usan el mismo estilo inicial. Se exporta sin voz en unos " +
                Math.ceil(batchDuration) +
                " s. Mantén esta pestaña visible."}
          </p>
        </div>
      )}
      {!hook.trim() && <p className="mt-2 text-xs text-amber-200">Escribe el gancho para empezar.</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
      {job && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span role="status" className="text-xs text-amber-300">
            {job} · Mantén la pestaña abierta
          </span>
          <button type="button" className={button} onClick={() => task.current?.abort()}>
            Cancelar
          </button>
        </div>
      )}
      {result && (
        <a
          href={result.url}
          download={result.name}
          className="mt-3 block break-all text-xs text-amber-300 underline"
        >
          Volver a descargar {result.name}
        </a>
      )}
    </section>
  );
}
