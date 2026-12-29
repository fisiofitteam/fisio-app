"use client";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Play } from "lucide-react";

export type AssessmentPlayback = { seek: (seconds: number) => void };
type Props = { src: string; label: string; className: string; playerRef?: Ref<AssessmentPlayback> };
type Phase = "idle" | "loading" | "ready" | "failed";

type Availability = "available" | "access" | "missing" | "changed" | "temporary";
const advice = {
  access: "Este vídeo no está disponible para tu sesión. Comprueba que has iniciado sesión con una cuenta que tiene acceso a la ficha.",
  missing: "Este vídeo ya no está disponible. Abre de nuevo la ficha para ver las entregas actuales.",
  changed: "El vídeo se ha sustituido desde que abriste esta página. Abre la versión actual en otra pestaña para conservar tus cambios aquí.",
  temporary: "No se ha podido conectar con el vídeo. Vuelve a intentarlo en unos segundos.",
};
function availability(r: Response): Availability {
  if (r.type === "opaqueredirect" || (r.status >= 300 && r.status < 400) || r.status === 401 || r.status === 403) return "access";
  if (r.status === 404 || r.status === 410) return "missing";
  if (r.status === 409) return "changed";
  return r.ok ? "available" : "temporary";
}

function failureReason(code?: number) {
  if (code === 2) return "Se ha interrumpido la carga del vídeo.";
  if (code === 3 || code === 4) return "Este navegador no ha podido reproducir el vídeo. Si el formato no es compatible, puedes abrir el original en tu dispositivo.";
  return "No se ha podido reproducir el vídeo.";
}

// A review can contain several closed batteries. No media URL is attached to a video
// element until that particular clip is played or a timestamp is explicitly requested.
export function AssessmentVideoPlayer(props: Props) {
  return <Clip key={props.src} {...props} />;
}
// Only the selected test may stream. Keep both members of a side-by-side
// baseline/retest comparison available until the reviewer switches tests.
const active = new Map<() => void, Element | null>();
const STALL_MS = 10000;

function Clip({ src, label, className, playerRef }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const position = useRef(0);
  const pendingSeek = useRef<number | null>(null);
  const pauseAfterSeek = useRef(false);
  const attempt = useRef(0);
  const recovered = useRef(false);
  const lastProgress = useRef(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const [diagnosis, setDiagnosis] = useState<Availability | null>(null);
  const [requestId, setRequestId] = useState(0);
  const downloadUrl = src + (src.includes("?") ? "&" : "?") + "download=1";

  const release = useCallback(() => {
    active.delete(release);
    const el = video.current;
    if (!el?.hasAttribute("src")) return;
    attempt.current++;
    position.current = el.ended ? 0 : (pendingSeek.current ?? el.currentTime);
    pendingSeek.current = null;
    el.pause();
    el.removeAttribute("src");
    el.load();
    setPhase("idle");
  }, []);

  useEffect(() => {
    const el = video.current;
    const details = el?.closest("details");
    const onToggle = () => {
      if (details && !details.open && active.has(release)) release();
    };
    details?.addEventListener("toggle", onToggle);
    return () => {
      details?.removeEventListener("toggle", onToggle);
      active.delete(release);
      attempt.current++;
      if (el?.hasAttribute("src")) {
        el.removeAttribute("src");
        el.load();
      }
    };
  }, [release]);

  const claim = useCallback(() => {
    const pair = video.current?.closest("[data-assessment-comparison]") ?? null;
    for (const [stop, group] of active) {
      if (stop !== release && (!pair || pair !== group)) stop();
    }
    active.set(release, pair);
  }, [release]);

  const start = useCallback((seconds: number, paused: boolean, retry = false) => {
    const el = video.current;
    if (!el) return;
    claim();
    const token = ++attempt.current;
    recovered.current = retry;
    lastProgress.current = Date.now();
    pauseAfterSeek.current = paused;
    pendingSeek.current = seconds > 0 || paused ? seconds : null;
    setRequestId(token); setPhase("loading");
    setDiagnosis(null); setError(""); setSlow(false);
    el.preload = "auto";
    if (!el.hasAttribute("src")) el.src = src;
    else el.load();
    if (paused) return;
    // Keep the first play() in the user gesture on iOS.
    el.play().catch((reason: unknown) => {
      if (attempt.current !== token || (reason instanceof DOMException && reason.name === "AbortError")) return;
      if (reason instanceof DOMException && reason.name === "NotAllowedError") {
        setPhase("ready"); setSlow(false);
        return;
      }
      setError(failureReason(el.error?.code)); setPhase("failed");
    });
  }, [claim, src]);

  const restart = useCallback((automatic: boolean) => {
    const el = video.current;
    if (el?.hasAttribute("src") && active.has(release)) {
      start(pendingSeek.current ?? el.currentTime, pauseAfterSeek.current, automatic);
    }
  }, [release, start]);

  // A slow connection that is still receiving video should not be restarted.
  // Limit recovery to one retry, and never retry an intentional pause or switch.
  useEffect(() => {
    setSlow(false);
    if (phase !== "loading") return;
    const began = Date.now();
    const timer = window.setInterval(() => {
      const el = video.current;
      if (!el || !el.hasAttribute("src") || !active.has(release)) return;
      if (Date.now() - began >= 7000) setSlow(true);
      if (Date.now() - lastProgress.current < STALL_MS || el.readyState >= 3 && !el.seeking) return;
      if (!recovered.current) restart(true);
      else {
        window.clearInterval(timer);
        setError("Se ha interrumpido la carga del vídeo."); setPhase("failed");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, requestId, restart, release]);

  useEffect(() => {
    if (phase !== "failed") return;
    const ctrl = new AbortController();
    let live = true;
    const timer = window.setTimeout(() => ctrl.abort(), 5000);
    fetch(src, { method: "HEAD", credentials: "same-origin", redirect: "manual", cache: "no-store", signal: ctrl.signal })
      .then(r => {
        if (!live) return;
        const result = availability(r);
        if (!recovered.current && video.current?.error?.code === 2 && result === "available") restart(true);
        else setDiagnosis(result);
      })
      .catch(() => { if (live) setDiagnosis("temporary"); })
      .finally(() => window.clearTimeout(timer));
    return () => { live = false; ctrl.abort(); window.clearTimeout(timer); };
  }, [phase, src, requestId, restart]);

  function moveTo(el: HTMLVideoElement, seconds: number) {
    el.currentTime = Math.min(Math.max(0, seconds), Number.isFinite(el.duration) ? el.duration : seconds);
  }
  useImperativeHandle(playerRef, () => ({
    seek(seconds) {
      if (!Number.isFinite(seconds)) return;
      const el = video.current;
      if (!el) return;
      if (el.readyState < 1 || el.error) return start(seconds, true);
      claim();
      setRequestId(++attempt.current);
      el.pause(); setError(""); setDiagnosis(null);
      recovered.current = false; pauseAfterSeek.current = true;
      pendingSeek.current = null; lastProgress.current = Date.now();
      moveTo(el, seconds);
      setPhase(el.seeking || el.readyState < 2 ? "loading" : "ready");
    },
  }), [claim, start]);
  const reopen = diagnosis === "missing" || diagnosis === "changed" || diagnosis === "access";
  const showFallback = (phase === "failed" && !!diagnosis) || (phase === "loading" && slow);
  return <div data-assessment-player className="space-y-1">
    <div className="relative">
      <video ref={video} controls={phase !== "idle"} playsInline preload="none" aria-label={label} className={"block " + className}
        onPlay={e => {
          if (!e.currentTarget.hasAttribute("src")) return;
          claim(); pauseAfterSeek.current = false;
          lastProgress.current = Date.now(); setPhase("loading");
        }}
        onProgress={() => { lastProgress.current = Date.now(); }}
        onWaiting={e => {
          if (e.currentTarget.hasAttribute("src")) setPhase(p => p === "idle" || p === "failed" ? p : "loading");
        }}
        onSeeking={e => {
          lastProgress.current = Date.now();
          if (e.currentTarget.paused) pauseAfterSeek.current = true;
          if (e.currentTarget.hasAttribute("src")) setPhase("loading");
        }}
        onPlaying={() => { setError(""); setPhase("ready"); }}
        onPause={e => {
          const el = e.currentTarget;
          if (el.hasAttribute("src") && el.paused && !el.error && pendingSeek.current === null && !el.seeking) {
            pauseAfterSeek.current = true; setPhase("ready");
          }
        }}
        onLoadedMetadata={e => {
          lastProgress.current = Date.now();
          const t = pendingSeek.current;
          if (t !== null) { pendingSeek.current = null; moveTo(e.currentTarget, t); }
        }}
        onLoadedData={e => { if (e.currentTarget.paused && !e.currentTarget.seeking && !e.currentTarget.error) setPhase("ready"); }}
        onSeeked={e => { if (!e.currentTarget.error && e.currentTarget.readyState >= 2) setPhase("ready"); }}
        onError={e => { if (!e.currentTarget.hasAttribute("src") || !e.currentTarget.error) return; setError(failureReason(e.currentTarget.error.code)); setPhase("failed"); }} />
      {phase === "idle" && <button type="button" aria-label={"Reproducir vídeo: " + label} onClick={() => start(position.current, false)}
        className="absolute inset-0 flex w-full items-center justify-center rounded-lg text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500">
        <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-neutral-900 shadow"><Play aria-hidden="true" size={16} fill="currentColor" />{position.current > 0 ? "Continuar vídeo" : "Reproducir vídeo"}</span>
      </button>}
    </div>
    {phase === "loading" && <p role="status" className="text-xs">{slow ? "El vídeo está tardando en cargar." : recovered.current ? "Reconectando el vídeo…" : "Cargando vídeo…"}</p>}
    {phase === "failed" && <p role="alert" className="text-sm">{diagnosis === "available" ? error : diagnosis ? advice[diagnosis] : "No se ha podido reproducir el vídeo."}</p>}
    {showFallback && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {phase === "failed" && reopen
        ? <a href={window.location.href} target="_blank" rel="noopener noreferrer" className="underline">Abrir esta página en otra pestaña</a>
        : <><button type="button" className="underline" onClick={() => restart(false)}>Reintentar</button>
          <a href={src} target="_blank" rel="noopener noreferrer" className="underline">Abrir en otra pestaña</a>
          <a href={downloadUrl} download className="underline">Descargar original</a></>}
    </div>}
  </div>;
}
