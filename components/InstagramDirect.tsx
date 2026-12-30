"use client";
import { ZappCtaHint } from "./ZappCtaHint";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { put } from "@vercel/blob/client";
import { ArrowLeft, ArrowRight, CalendarClock, ExternalLink, Instagram, RefreshCw, Upload, X } from "lucide-react";
import { button, input, primary } from "./BufferEditor";
import { fromMadrid, niceDate } from "@/lib/trial-reels";
import type { InstagramKind } from "@/lib/instagram-format";

type Props = { pieceId: string; onClose: () => void; onChange: () => void };
type Operation = "save" | "schedule" | "cancel" | "delete";
type Fields = { files: string[]; cover: string; caption: string; ai: boolean; time: string };
type Publication = Fields & {
  piece: { id: string; title: string; format: string; status: string };
  kind: InstagramKind;
  date: string;
  revision: number;
  phase: keyof typeof phases;
  blocked: string;
  issue: string;
  account: string;
  ready: boolean;
  link: string;
};
const api = "/api/fisio/contenido/instagram-direct";
const organic = "/api/fisio/contenido/organic";
const media = (file: string) => organic + "/media?file=" + encodeURIComponent(file);
const phases = {
  draft: "Borrador", queued: "Programada", preparing: "Preparando", processing: "Procesando en Instagram",
  sending: "Enviando", posted: "Publicada", stopped: "Detenida", uncertain: "Envío sin confirmar",
};
const names = { reel: "Reel", image: "Imagen", carousel: "Carrusel", story: "Historia" };
const hints = {
  reel: "MP4 vertical H.264, de 3 s a 15 min y hasta 150 MB.",
  image: "Una foto entre 4:5 y 1,91:1.",
  carousel: "De 2 a 10 fotos entre 4:5 y 1,91:1. Usa la misma proporción para evitar recortes.",
  story: "Una foto vertical o un MP4 vertical H.264 de 3 a 60 s, hasta 150 MB. Requiere una cuenta Business. La historia se publica tal cual, sin añadir texto ni stickers.",
};
const progress = {
  save: "Guardando borrador…", schedule: "Programando…", cancel: "Cancelando…", delete: "Eliminando borrador…",
};
const warning = "rounded-lg bg-amber-50 p-3 text-sm text-amber-950";
const photoTypes = "image/jpeg,image/png";

async function request<T>(url: string, signal: AbortSignal, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    signal, cache: "no-store",
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  }).catch(() => { throw Error("No hemos recibido respuesta. Actualiza el estado antes de repetir la acción."); });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result) throw Error(result?.error || "No se pudo completar la petición. Revisa tu sesión.");
  return result;
}

function photoProblem(kind: InstagramKind | "cover", w: number, h: number) {
  if (!w || !h) return "La imagen está vacía.";
  if ((kind === "image" || kind === "carousel") && (w/h < 0.8 || w/h > 1.91))
    return "Ajusta la foto del feed a una proporción entre 4:5 y 1,91:1.";
  if (kind === "story" && w >= h) return "Elige una foto vertical para la historia.";
  return "";
}

function videoProblem(story: boolean, w: number, h: number, seconds: number) {
  if (!w || w >= h) return "Elige un vídeo vertical, preferiblemente 9:16.";
  if (!Number.isFinite(seconds) || seconds < 3 || seconds > (story ? 60 : 900))
    return story ? "La historia debe durar entre 3 y 60 segundos." : "El reel debe durar entre 3 segundos y 15 minutos.";
  return "";
}

async function preparePhoto(file: File, kind: InstagramKind | "cover") {
  if (!file.size || !["image/jpeg","image/png"].includes(file.type)) throw Error("Elige una imagen JPG o PNG.");
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode().catch(() => { throw Error("No se pudo leer la imagen."); });
    const w = img.naturalWidth, h = img.naturalHeight;
    const problem = photoProblem(kind, w, h);
    if (problem) throw Error(problem);
    if (file.type === "image/png") {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1920 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("No se pudo convertir el PNG. Sube un JPG.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
      if (!blob || blob.type !== "image/jpeg") throw Error("No se pudo convertir el PNG. Sube un JPG.");
      file = new File([blob], "imagen.jpg", { type: blob.type });
    }
    if (!file.size || file.size > 6_000_000) throw Error("Cada JPG debe pesar hasta 6 MB.");
    return file;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

async function prepareVideo(file: File, story: boolean) {
  if (!file.size || file.type !== "video/mp4" || file.size > 150_000_000)
    throw Error("Elige un vídeo MP4 de hasta 150 MB.");
  const { checkOrganicVideo } = await import("@/lib/organic-codec");
  await checkOrganicVideo(file);
  const { Input, MP4, BlobSource } = await import("mediabunny");
  const source = new Input({ formats: [MP4], source: new BlobSource(file) });
  try {
    const track = await source.getPrimaryVideoTrack();
    if (!track) throw Error("Falta la pista de vídeo.");
    const seconds = (await track.computeDuration()) - (await track.getFirstTimestamp());
    const problem = videoProblem(story, await track.getDisplayWidth(), await track.getDisplayHeight(), seconds);
    if (problem) throw Error(problem);
    return file;
  } finally {
    source.dispose();
  }
}

async function upload(file: File, signal: AbortSignal, report: (n: number) => void) {
  const ext = file.type === "video/mp4" ? "mp4" : "jpg";
  const ticket = await request<{ file: string; token: string; path: string }>(organic, signal, { op: "ticket", ext });
  if (!ticket.token || !ticket.file?.endsWith("." + ext) || ticket.path !== "organic-trials/" + ticket.file)
    throw Error("No se pudo iniciar la carga privada.");
  try {
    const result = await put(ticket.path, file, {
      access: "private", token: ticket.token, contentType: file.type, abortSignal: signal,
      onUploadProgress: e => report(Math.round(e.percentage)),
    });
    if (result.pathname !== ticket.path) throw Error();
    return ticket.file;
  } catch {
    throw Error("La subida no se ha completado. Vuelve a seleccionar el archivo.");
  }
}

function FilePicker({ label, accept, multiple, choose }: {
  label: string; accept: string; multiple?: boolean; choose: (files: File[]) => void;
}) {
  return (
    <label className={button + " cursor-pointer focus-within:ring-2 focus-within:ring-amber-400"}>
      <Upload size={15} />{label}
      <input type="file" className="sr-only" multiple={multiple} accept={accept}
        onChange={event => {
          const files = Array.from(event.currentTarget.files || []);
          event.currentTarget.value = "";
          if (files.length) choose(files);
        }}
      />
    </label>
  );
}

function Preview({ file, cover, index, kind, report }: {
  file: string; cover: string; index: number; kind: InstagramKind; report: (issue: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  function unavailable() {
    setFailed(true);
    report("Comprueba el archivo o vuelve a subirlo antes de programar.");
  }
  const frame = "mx-auto max-h-[35dvh] w-full rounded-xl bg-neutral-100 object-contain";
  return (
    <>
      {file.endsWith(".mp4") ? (
        <video aria-label="Vista previa del vídeo" className={frame + " aspect-[9/16]"}
          controls playsInline preload="metadata" src={media(file)} poster={cover ? media(cover) : undefined}
          onLoadedMetadata={({ currentTarget: v }) => report(videoProblem(kind === "story", v.videoWidth, v.videoHeight, v.duration))}
          onError={unavailable} />
      ) : (
        <img alt={"Vista previa de la foto " + (index + 1)} src={media(file)} className={frame} onLoad={({ currentTarget: img }) => report(photoProblem(kind, img.naturalWidth, img.naturalHeight))}
          onError={unavailable} />
      )}
      {failed && <p role="alert" className="text-sm text-red-800">No se pudo mostrar la vista previa. <a className="underline" href={media(file)} download>Descargar archivo</a></p>}
    </>
  );
}

export default function InstagramDirect(props: Props) {
  return typeof document === "undefined" ? null : createPortal(<Editor key={props.pieceId} {...props} />, document.body);
}

function Editor({ pieceId, onClose, onChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [post, setPost] = useState<Publication | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [rights, setRights] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [suggested, setSuggested] = useState("");
  const [checks, setChecks] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const editing = post?.phase === "draft";
  const carousel = post?.kind === "carousel", story = post?.kind === "story", reel = post?.kind === "reel";
  const file = post?.files[index];
  const account = "@" + (post?.account || "fisiofitcross").replace(/^@/, "");
  const date = post?.date && Number.isFinite(Date.parse(post.date)) ? niceDate(post.date) : "Sin fecha";
  const time = post?.time && post.date ? fromMadrid(post.date + "T" + post.time) : "";
  const cancellable = post && ["queued", "preparing", "processing", "stopped"].includes(post.phase);

  const apply = useCallback((next: Publication) => {
    if (next.piece?.id !== pieceId) throw Error("La pieza ha cambiado. Vuelve a abrirla desde el calendario.");
    setPost(next);
    setSuggested(!next.revision && next.kind === "reel" ? next.files[0] || "" : "");
    setRights(false);
    setDirty(false);
    setIndex(0);
  }, [pieceId]);

  useEffect(() => {
    const el = dialog.current!;
    const previous = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => { el.close(); document.body.style.overflow = previous; };
  }, []);

  useEffect(() => {
    const current = new AbortController();
    controller.current = current;
    setBusy("Cargando publicación…");
    setNote("");
    setError("");
    request<Publication>(api + "?pieceId=" + encodeURIComponent(pieceId), current.signal)
      .then(data => { if (!current.signal.aborted) apply(data); })
      .catch(e => { if (!current.signal.aborted) setError(e.message); })
      .finally(() => { if (!current.signal.aborted) setBusy(""); });
    return () => current.abort();
  }, [pieceId, attempt, apply]);

  function close() {
    if (busy && Object.values(progress).includes(busy)) return;
    if ((dirty || busy.startsWith("Subiendo")) && !window.confirm("¿Cerrar y descartar los cambios sin guardar?")) return;
    onClose();
  }

  function edit(changes: Partial<Fields>) {
    setPost(old => old && ({ ...old, ...changes }));
    setDirty(true);
    setRights(false);
    setError("");
    setNote("");
  }

  function move(delta: number) {
    if (!post) return;
    const files = [...post.files];
    const target = index + delta;
    [files[index],files[target]] = [files[target],files[index]];
    edit({ files });
    setIndex(target);
  }

  async function add(files: File[], cover = false) {
    if (!post || busy || !editing) return;
    const added = carousel ? [...post.files] : [];
    if (carousel && added.length + files.length > 10) return setError("El carrusel admite hasta 10 fotos.");
    setError("");
    setNote("");
    try {
      for (const [i, raw] of files.entries()) {
        const step = "Subiendo " + (i + 1) + " de " + files.length;
        setBusy(step + "…");
        const video = !cover && (reel || (story && raw.type === "video/mp4"));
        const prepared = video ? await prepareVideo(raw, story) : await preparePhoto(raw, cover ? "cover" : post.kind);
        const key = await upload(prepared, controller.current!.signal, n => setBusy(step + " · " + n + " %"));
        if (cover) edit({ cover: key });
        else {
          setChecks(old => ({ ...old, [key]: "" }));
          added.push(key);
          edit({ files: [...added] });
          setIndex(added.length - 1);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir el archivo.");
    } finally { setBusy(""); }
  }

  // Al cambiar de formato pueden quedar archivos del borrador anterior.
  const incompatible = post && ((!carousel && post.files.length > 1) ||
    (!story && post.files.some(key => !key.endsWith(reel ? ".mp4" : ".jpg"))) ||
    (!reel && post.cover));
  const mediaProblem = incompatible ? "Quita los archivos o la portada que no correspondan al nuevo formato."
    : post?.files.map(key => checks[key]).find(Boolean) ||
      (file?.endsWith(".mp4") && checks[file] === undefined ? "Reproduce el vídeo para comprobar su formato." : "");

  async function send(op: Operation) {
    if (!post || busy) return;
    if (op === "schedule") {
      if (!editing || !rights || mediaProblem || post.blocked || !post.ready || account !== "@fisiofitcross") return;
      if (!time || Date.parse(time) < Date.now() + 600_000) return setError("Elige una hora de Madrid al menos 10 minutos en el futuro.");
      const text = !story && !post.caption.trim() ? " Se publicará sin texto." : "";
      if (!window.confirm("¿Programar en " + account + " para el " + date + " a las " + post.time + " (Madrid)?" + text)) return;
    }
    if (op === "cancel" && !window.confirm("¿Cancelar el envío y volver a borrador? Podrás cambiar la hora y programar de nuevo.")) return;
    if (op === "delete" && !window.confirm("¿Eliminar el borrador de Instagram? La pieza seguirá en el calendario.")) return;
    setBusy(progress[op]);
    setError("");
    setNote("");
    try {
      const { revision, date, time, files, cover, caption, ai } = post;
      const payload = op === "cancel" || op === "delete" ? { op, pieceId, revision } : {
        op, pieceId, revision, date, time, files, cover, caption: story ? "" : caption, ai, rights: op === "schedule" && rights,
      };
      const next = await request<Publication>(api, controller.current!.signal, payload);
      if (op === "delete") { onChange(); onClose(); return; }
      apply(next);
      setNote(op === "save" ? "Borrador guardado. No se enviará hasta que lo programes." :
        op === "cancel" ? "Envío cancelado. Ya puedes editar el borrador." : "Programación guardada.");
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally { setBusy(""); }
  }

  const tooLong = !story && (post?.caption.length || 0) > 2200;
  const missing = !post?.files.length || (carousel && post.files.length < 2);
  const mismatch = account !== "@fisiofitcross";
  const waiting = post && ["preparing","processing","sending"].includes(post.phase);
  const mutating = Object.values(progress).includes(busy);
  const badge = post?.phase === "posted" ? "bg-emerald-100 text-emerald-900"
    : post && ["uncertain","stopped"].includes(post.phase) ? "bg-red-100 text-red-900"
    : editing ? "bg-neutral-100 text-neutral-700" : "bg-amber-100 text-amber-950";

  return (
    <dialog ref={dialog} aria-label="Publicación directa en Instagram"
      className="m-auto max-h-none max-w-none rounded-2xl bg-white p-0 text-left text-sm text-neutral-950 shadow-2xl backdrop:bg-black/40"
      style={{ width: "min(760px, calc(100vw - 24px))", overflowWrap: "anywhere" }}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}>
      <div className="flex max-h-[calc(100dvh-24px)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 font-semibold"><Instagram size={18} /> Instagram · {account}</h2>
            {post && <span className={"rounded-md px-2 py-1 text-xs font-medium " + badge}>{phases[post.phase]}</span>}
          </div>
          <button type="button" className="rounded-full bg-neutral-100 p-2 hover:bg-neutral-200" aria-label="Cerrar"
            disabled={mutating} onClick={close}><X size={18} /></button>
        </header>
        {post && (
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <div>
              <p className="text-xs font-semibold text-neutral-600">{names[post.kind]} · {date} · {post.time} (Madrid)</p>
              <h3 className="mt-1 text-lg font-bold leading-tight">{post.piece.title || names[post.kind]}</h3>
            </div>
            {post.blocked && <p className={warning}>{post.blocked}</p>}
            {post.issue && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{post.issue}</p>}
            {editing && !post.blocked && (!post.ready || mismatch) && (
              <p className={warning}>Comprueba la conexión de @fisiofitcross con Meta para programar. Puedes guardar el borrador.</p>
            )}
            {editing && post.piece.status === "scheduled" && (
              <p className={warning}>Esta pieza ya figura como programada. Comprueba que no esté programada fuera de FisioFit para evitar duplicados.</p>
            )}
            {post.phase === "uncertain" && (
              <p className={warning}>Revisa {account} antes de volver a publicar. Instagram todavía no ha confirmado el envío.</p>
            )}
            {waiting && <p className={warning}>En curso. Actualiza el estado para comprobar el resultado.</p>}
            {post.phase === "queued" && <p className={warning}>Para cambiar la hora o el contenido, cancela la programación y vuelve a borrador.</p>}
            {post.phase === "stopped" && <p className={warning}>Vuelve a borrador para revisar la pieza y programarla de nuevo.</p>}
            <fieldset disabled={!!busy} className="grid min-w-0 items-start gap-5 sm:grid-cols-[244px_minmax(0,1fr)]">
              <div className="min-w-0 space-y-2.5">
                {file && <Preview key={post.kind + file} file={file} cover={post.cover} index={index} kind={post.kind}
                  report={issue => setChecks(old => ({ ...old, [file]: issue }))} />}
                {file && file === suggested && <p className="text-xs text-neutral-600">Vídeo de esta pieza reutilizado de Buffer. Revísalo antes de programar.</p>}
                {editing && mediaProblem && <p className={warning}>{mediaProblem}</p>}
                {carousel && file && (
                  <>
                    <div className="flex flex-wrap justify-center gap-1">
                      {post.files.map((key,i) => (
                        <button key={key} type="button" aria-label={"Ver foto " + (i+1)} aria-pressed={i===index}
                          onClick={() => setIndex(i)}
                          className={"h-9 w-9 rounded-lg border font-semibold " + (index === i ? "bg-neutral-900 text-white" : "hover:bg-neutral-100")}>
                          {i+1}
                        </button>
                      ))}
                    </div>
                    {editing && (
                      <div className="flex items-center justify-center gap-2">
                        <button type="button" className={button} aria-label="Mover foto a la izquierda" disabled={!index} onClick={() => move(-1)}><ArrowLeft size={16} /></button>
                        <span className="text-xs font-semibold">Foto {index+1} de {post.files.length}</span>
                        <button type="button" className={button} aria-label="Mover foto a la derecha" disabled={index === post.files.length-1} onClick={() => move(1)}><ArrowRight size={16}/></button>
                      </div>
                    )}
                  </>
                )}
                {editing && (
                  <div className={"flex flex-wrap justify-center gap-1.5 " + (!file ? "rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-3 py-8" : "")}>
                    {(!carousel || post.files.length < 10) && (
                      <FilePicker label={carousel ? "Añadir fotos" : file ? "Cambiar" : reel ? "Subir vídeo" : story ? "Subir historia" : "Subir foto"}
                        accept={reel ? "video/mp4" : story ? photoTypes + ",video/mp4" : photoTypes}
                        multiple={carousel} choose={files => add(files)} />
                    )}
                    {file && <button className={button} type="button" onClick={() => {
                      edit({ files: post.files.filter((_,i) => i !== index) });
                      setIndex(Math.max(0, index - 1));
                    }}>Quitar</button>}
                  </div>
                )}
                {editing && <p className="text-xs leading-relaxed text-neutral-600">{hints[post.kind]}</p>}
                {((reel && editing) || post.cover) && (
                  <div className="space-y-2 border-t pt-2">
                    <p className="text-xs font-semibold">Portada {editing && (reel ? "(opcional)" : "del formato anterior")}</p>
                    {post.cover && <img className="mx-auto max-h-32 rounded-lg" src={media(post.cover)} alt="Portada del reel" />}
                    {editing && <div className="flex flex-wrap gap-1.5">
                      {reel && <FilePicker label={post.cover ? "Cambiar" : "Subir portada"} accept={photoTypes} choose={files => add(files, true)} />}
                      {post.cover && <button className={button} type="button" onClick={() => edit({ cover: "" })}>Quitar</button>}
                    </div>}
                  </div>
                )}
                {editing && <p className="text-xs text-neutral-500">JPG de hasta 6 MB. Los PNG se convierten a JPG con fondo blanco.</p>}
              </div>

              <div className="min-w-0 space-y-4">
                {editing && (
                  <label className="block font-semibold">
                    Hora de Madrid · {date}
                    <input type="time" step={60} className={input + " mt-1 min-h-10 appearance-none"} value={post.time}
                      onChange={event => edit({ time: event.target.value })} />
                    <span className="mt-1 block text-xs font-normal text-neutral-600">Programa con al menos 10 minutos de antelación. El día se cambia en el calendario.</span>
                  </label>
                )}
                {!story && (editing ? (
                  <label className="block font-semibold">
                    <span className="flex justify-between gap-1">Texto de la publicación
                      <span className={"text-xs font-normal " + (tooLong ? "text-red-700" : "text-neutral-500")}>{post.caption.length}/2200</span>
                    </span>
                    <textarea className={input + " mt-1 resize-y leading-relaxed"} rows={7} maxLength={2200}
                      value={post.caption} onChange={event => edit({ caption: event.target.value })} />
                  </label>
                ) : <p className="whitespace-pre-wrap">{post.caption || "Sin texto"}</p>)}
                {!story && <ZappCtaHint caption={post.caption} date={post.date} draft={editing} />}
                {editing ? (
                  <>
                    <label className="flex items-start gap-2">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-black" checked={post.ai}
                        onChange={event => edit({ ai: event.target.checked })} />
                      Marcar como generado con IA en Instagram
                    </label>
                    <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-black" checked={rights}
                        onChange={event => setRights(event.target.checked)} />
                      Tengo los derechos y permisos necesarios, incluida la música, y he comprobado que esta pieza no está programada por otra vía.
                    </label>
                  </>
                ) : post.ai && <p className="text-xs text-neutral-600">Contenido marcado como generado con IA</p>}
                {post.phase === "posted" && post.link && /^https:\/\/(?:www\.)?instagram\.com\//i.test(post.link) &&
                  <a className={button} href={post.link} target="_blank" rel="noopener noreferrer">Ver en Instagram <ExternalLink size={15} /></a>}
              </div>
            </fieldset>
          </div>
        )}
        <footer className="max-h-[36dvh] space-y-2 overflow-y-auto border-t px-4 py-3 sm:px-5">
          <div aria-live="polite">
            {error ? <p role="alert" className="rounded-lg bg-red-50 p-2 text-red-900">{error}</p>
              : (busy || note || dirty) && <p className="text-xs text-neutral-600">{busy || note || "Cambios sin guardar"}</p>}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {(!editing || error || post?.blocked || !post?.ready) && (
              <button type="button" className={button + " mr-auto"} disabled={!!busy} onClick={() => {
                if (!dirty || window.confirm("¿Actualizar y descartar los cambios sin guardar?")) setAttempt(n => n+1);
              }}><RefreshCw size={14} />Actualizar</button>
            )}
            {editing && post && (
              <>
                {post.revision > 0 && <button type="button" className="mr-auto px-1 py-2 text-xs font-medium text-red-800 underline" disabled={!!busy}
                  onClick={() => send("delete")}>Eliminar borrador{reel ? " para pasar a A/B" : ""}</button>}
                <button type="button" className={button} disabled={!!busy || !post.time || tooLong || !!post.blocked || !!incompatible} onClick={() => send("save")}>Guardar borrador</button>
                <button type="button" className={primary}
                  disabled={!!busy || !rights || !!post.blocked || !post.ready || mismatch || missing || !!mediaProblem || tooLong || !post.time}
                  onClick={() => send("schedule")}><CalendarClock size={16} />Programar en Instagram</button>
              </>
            )}
            {cancellable && <button type="button" className={button + " text-red-800"} disabled={!!busy} onClick={() => send("cancel")}>
              {post.phase === "stopped" ? "Volver a borrador" : "Cancelar y volver a borrador"}
            </button>}
          </div>
        </footer>
      </div>
    </dialog>
  );
}
