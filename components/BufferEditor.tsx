"use client";

import { useEffect, useRef, useState } from "react";
import { put } from "@vercel/blob/client";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Upload,
} from "lucide-react";
import { fromMadrid, niceDate } from "@/lib/trial-reels";

export const networks = ["tiktok", "youtube"] as const;
export type Network = (typeof networks)[number];
type Mode = "automatic" | "notification";
export type Connection = {
  expiresOn?: string;
  connected: boolean;
  channels: {
    id: string;
    name: string;
    service: Network;
    blocked: boolean;
    hasActiveMemberDevice?: boolean;
  }[];
  selected: Record<Network, string>;
  youtubeMode: Mode;
  revision: number;
};
type Draft = {
  network: Network;
  revision: number;
  at: string;
  text: string;
  title: string;
  promo: boolean;
  ai: boolean;
};
type Post = Draft & {
  phase: string;
  video: string;
  link: string | null;
  detail: string | null;
  mode: Mode;
  channelName: string;
  hasRemote: boolean;
};
export type Piece = {
  id: string;
  title: string;
  day: string;
  caption: string;
  hook: string;
  source: "A" | "single";
  video: string;
  preview: string;
  ai: boolean;
  time: string;
  warning: string;
  posts: Post[];
};

export const names = { tiktok: "TikTok", youtube: "YouTube Shorts" };
export const input =
  "block w-full min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal text-neutral-950 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 disabled:bg-neutral-50 disabled:text-neutral-600";
export const button =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50";
export const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50";
const phases: Record<string, string> = {
  draft: "Borrador",
  cancelled: "Cancelada",
  failed: "Error",
  scheduled: "Programada",
  submitting: "Programando",
  sending: "Enviando",
  notice: "Completar en el móvil",
  review: "Comprobar en Buffer",
  sent: "Publicada",
  cancelling: "Cancelando",
};
export function Status({ post }: { post: Post }) {
  const color =
    post.phase === "sent"
      ? "bg-emerald-100 text-emerald-900"
      : ["failed", "review"].includes(post.phase)
        ? "bg-red-100 text-red-900"
        : ["draft", "cancelled"].includes(post.phase)
          ? "bg-neutral-100 text-neutral-600"
          : "bg-amber-100 text-amber-950";
  return (
    <span className={"inline-flex rounded-md px-2 py-1 text-xs font-medium " + color}>
      {post.phase === "scheduled" && post.mode === "notification"
        ? "Aviso programado"
        : phases[post.phase] || "Revisar"}
    </span>
  );
}
const privateDelivery = (text: string) =>
  /(?:te (?:paso|envío|mando)|recibirás).{0,55}(?:privado|por dm|automátic)/i.test(text);
const editable = (p?: Post) => !p || ["draft", "cancelled", "failed"].includes(p.phase);
const modeLabel = (mode: Mode) => (mode === "notification" ? "Aviso en Buffer" : "Publicación automática");
const initial = (p: Piece, network: Network): Draft => {
  const post = p.posts.find((x) => x.network === network);
  return {
    network,
    revision: post?.revision ?? 0,
    at: post?.at ?? p.day + "T" + p.time,
    text: post?.text ?? p.caption ?? "",
    title:
      post?.title ??
      (network === "youtube" ? (p.hook || p.title).trim().replace(/[<>]/g, "").slice(0, 100) : ""),
    promo: post?.promo ?? false,
    ai: post?.ai ?? p.ai,
  };
};
const media = (file: string) => "/api/fisio/contenido/organic/media?file=" + encodeURIComponent(file);
async function upload(file: File) {
  if (!file.size || file.size > 150000000 || file.type !== "video/mp4")
    throw Error("Elige un MP4 de hasta 150 MB.");
  const { checkOrganicVideo } = await import("@/lib/organic-codec");
  await checkOrganicVideo(file);
  const res = await fetch("/api/fisio/contenido/organic", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op: "ticket", ext: "mp4" }),
  });
  const ticket = await res.json().catch(() => null);
  if (!res.ok || !ticket?.file || !ticket.token || ticket.path !== "organic-trials/" + ticket.file)
    throw Error("No hemos podido iniciar la subida. Comprueba tu sesión.");
  try {
    const result = await put(ticket.path, file, {
      token: ticket.token,
      access: "private",
      contentType: "video/mp4",
    });
    if (result.pathname !== ticket.path) throw Error();
    return ticket.file as string;
  } catch {
    throw Error("La subida no se ha completado. Vuelve a seleccionar el vídeo.");
  }
}
type Props = {
  piece: Piece;
  connection: Connection;
  pendingConnection?: boolean;
  request: (body: unknown) => Promise<any>;
  update: (p: Piece) => void;
  editing: (dirty: boolean, busy: boolean) => void;
  openSettings: () => void;
};
type Selection = Record<Network, boolean>;
function choices(p: Piece): Selection {
  const select = (n: Network) => {
    const post = p.posts.find((x) => x.network === n);
    return editable(post) && (!p.posts.length || !!post);
  };
  return { tiktok: select("tiktok"), youtube: select("youtube") };
}
const drafts = (p: Piece) => ({ tiktok: initial(p, "tiktok"), youtube: initial(p, "youtube") });
const dateLabel = (at: string) => (fromMadrid(at) ? niceDate(fromMadrid(at), true) : "Fecha sin definir");

export function BufferEditor({
  piece,
  connection,
  request,
  update,
  editing,
  openSettings,
  pendingConnection,
}: Props) {
  const [items, setItems] = useState(() => drafts(piece));
  const [selected, setSelected] = useState(() => choices(piece));
  const [video, setVideo] = useState(piece.video);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [review, setReview] = useState(false);
  const [checked, setChecked] = useState(false);
  const [duration, setDuration] = useState(0);
  const [mediaIssue, setMediaIssue] = useState("");
  const [outcomes, setOutcomes] = useState<{ network: Network; message: string }[]>([]);
  const active = useRef(false);
  const summary = useRef<HTMLDivElement>(null);
  const byNetwork = (n: Network) => piece.posts.find((p) => p.network === n);
  const channel = (n: Network) =>
    connection.channels.find((c) => c.id === connection.selected[n] && c.service === n);
  const mode = (n: Network): Mode => (n === "youtube" ? connection.youtubeMode : "automatic");
  const chosen = networks.filter((n) => selected[n] && editable(byNetwork(n)));
  const hasEditor = networks.some((n) => editable(byNetwork(n)));
  const versionA = piece.source === "A";
  const preview = video === piece.video ? piece.preview || video : video;
  const changed = (n: Network) => JSON.stringify(items[n]) !== JSON.stringify(initial(piece, n));
  const dirty = video !== piece.video || networks.some(changed);
  const ready =
    chosen.length > 0 &&
    chosen.every((n) => byNetwork(n)?.phase === "draft" && byNetwork(n)?.video === video && !changed(n));
  const disconnected = chosen.filter((n) => !connection.connected || !channel(n) || channel(n)?.blocked);
  const noDevice =
    chosen.includes("youtube") &&
    mode("youtube") === "notification" &&
    !channel("youtube")?.hasActiveMemberDevice;
  useEffect(() => {
    editing(dirty, !!busy);
  }, [editing, dirty, busy]);
  useEffect(() => {
    setReview(false);
    setChecked(false);
  }, [connection.revision, pendingConnection]);
  useEffect(() => {
    if (review) summary.current?.scrollIntoView({ block: "nearest" });
  }, [review]);
  function clear() {
    setReview(false);
    setChecked(false);
    setError("");
    setNote("");
    setOutcomes([]);
  }
  function patch(n: Network, data: Partial<Draft>) {
    clear();
    setItems((prev) => ({ ...prev, [n]: { ...prev[n], ...data } }));
  }
  function toggle(n: Network) {
    if (selected[n] && changed(n)) {
      if (!confirm("¿Descartar los cambios sin guardar de " + names[n] + "?")) return;
      patch(n, initial(piece, n));
    }
    clear();
    setSelected((prev) => ({ ...prev, [n]: !prev[n] }));
  }
  function accept(p: Piece, keepSelection = false) {
    update(p);
    if (preview !== (p.preview || p.video)) {
      setDuration(0);
      setMediaIssue("");
    }
    setVideo(p.video);
    setItems(drafts(p));
    setSelected(
      keepSelection
        ? {
            tiktok: selected.tiktok && editable(p.posts.find((x) => x.network === "tiktok")),
            youtube: selected.youtube && editable(p.posts.find((x) => x.network === "youtube")),
          }
        : choices(p),
    );
  }
  async function work(label: string, fn: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    clear();
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido completar la acción.");
    } finally {
      active.current = false;
      setBusy("");
    }
  }
  function problem(scheduling = false) {
    if (!chosen.length) return "Selecciona un destino.";
    if (!video)
      return versionA ? "Falta el vídeo de la versión A en el calendario." : "Sube el MP4 del reel.";
    if (mediaIssue) return mediaIssue;
    if (scheduling && chosen.some((n) => privateDelivery(items[n].text)))
      return "Adapta el texto antes de programar. Los comentarios no generan mensajes privados automáticos.";
    if (scheduling && !duration) return "Espera a que se cargue la vista previa y revisa el vídeo.";
    for (const n of chosen) {
      const d = items[n],
        limit = n === "tiktok" ? 2200 : 5000;
      if (!d.text.trim() || d.text.length > limit) return "Revisa el texto de " + names[n] + ".";
      if (n === "youtube" && /[<>]/.test(d.text))
        return "Evita los signos < y > en la descripción de Shorts.";
      if (n === "youtube" && (!d.title.trim() || d.title.length > 100 || /[<>]/.test(d.title)))
        return "Añade un título de hasta 100 caracteres sin signos < o >.";
      const when = fromMadrid(d.at);
      if (!when) return "Elige una fecha válida de Madrid para " + names[n] + ".";
      if (scheduling && Date.parse(when) < Date.now() + 600000)
        return "Elige una fecha con al menos 10 minutos de margen para " + names[n] + ".";
      if (duration > 0 && (duration < 3 || duration > (n === "youtube" ? 180 : 600) + 0.01))
        return (
          "Revisa la duración para " +
          names[n] +
          ". Debe ser de 3 a " +
          (n === "youtube" ? 180 : 600) +
          " segundos."
        );
    }
    return "";
  }
  function save() {
    const why = problem();
    if (why) {
      setError(why);
      return;
    }
    void work("Guardando borradores…", async () => {
      const saved = await request({
        op: "save",
        pieceId: piece.id,
        video,
        items: chosen.map((n) => items[n]),
      });
      accept(saved.piece, true);
      setNote("Borrador guardado en FisioFit. Pendiente de aprobación.");
    });
  }
  function approve() {
    const why = problem(true);
    if (why) {
      setError(why);
      return;
    }
    if (!ready || disconnected.length || noDevice || pendingConnection) return;
    if (!review) {
      setReview(true);
      setChecked(false);
      return;
    }
    if (!checked) return;
    void work("Enviando a Buffer…", async () => {
      const result = await request({
        op: "schedule",
        pieceId: piece.id,
        revision: connection.revision,
        reviewed: true,
        items: chosen.map((n) => ({ network: n, revision: items[n].revision })),
      });
      accept(result.piece);
      setOutcomes(result.results || []);
    });
  }
  function remote(op: "cancel" | "sync" | "reset", p: Post) {
    if (dirty && !confirm("Se descartarán los cambios sin guardar de esta ficha. ¿Continuar?")) return;
    if (
      op === "cancel" &&
      !confirm("¿Cancelar la programación de " + names[p.network] + " del " + dateLabel(p.at) + " en Buffer?")
    )
      return;
    if (
      op === "reset" &&
      !confirm(
        "Hazlo solo si has revisado la cola y el historial de Buffer. Si la publicación existe, podrías duplicarla. ¿Desbloquear el borrador?",
      )
    )
      return;
    void work(
      op === "sync" ? "Consultando Buffer…" : op === "cancel" ? "Cancelando…" : "Desbloqueando…",
      async () => {
        const result = await request({ op, pieceId: piece.id, network: p.network, revision: p.revision });
        accept(result.piece);
      },
    );
  }
  function adapt() {
    if (!chosen.length) return;
    if (
      chosen.some((n) => changed(n) || !!byNetwork(n)) &&
      !confirm("¿Reemplazar los textos de los destinos seleccionados con una nueva propuesta?")
    )
      return;
    void work("Preparando textos…", async () => {
      const result = await request({ op: "adapt", pieceId: piece.id });
      setItems((prev) => {
        const next = { ...prev };
        for (const n of chosen)
          next[n] = { ...next[n], text: result[n], ...(n === "youtube" ? { title: result.title } : {}) };
        return next;
      });
      setNote("Textos preparados. Revisa el cierre y el título antes de guardar.");
    });
  }
  return (
    <fieldset
      disabled={!!busy}
      className="min-w-0 w-full space-y-4 rounded-2xl border border-neutral-200 bg-white p-3 text-neutral-950 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-600">
            <span className="rounded bg-amber-100 px-2 py-1 font-semibold text-amber-950">
              {versionA ? "Versión A" : "Vídeo único"}
            </span>
            {niceDate(piece.day + "T12:00:00Z")} · Madrid
          </div>
          <h2 className="break-words text-lg font-bold leading-snug">{piece.title}</h2>
        </div>
        {hasEditor && (
          <button type="button" className={button} disabled={!chosen.length} onClick={adapt}>
            <Sparkles size={16} />
            Adaptar textos con IA
          </button>
        )}
      </div>
      {piece.warning && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <p>{piece.warning}</p>
        </div>
      )}
      {hasEditor &&
        !piece.warning &&
        (/comenta\s+recupera/i.test(piece.caption) || privateDelivery(piece.caption)) && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            Revisa el cierre del vídeo y del texto. Comentar RECUPERA aquí no genera un mensaje privado
            automático.
          </p>
        )}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          {preview ? (
            <video
              key={preview}
              controls
              playsInline
              preload="metadata"
              aria-label={versionA ? "Vista previa de la versión A" : "Vista previa del reel"}
              className="mx-auto aspect-[9/16] w-full max-w-[190px] rounded-xl bg-neutral-950"
              src={media(preview)}
              onError={() => setMediaIssue("No se pudo abrir el vídeo. Recarga la ficha para comprobarlo.")}
              onLoadedMetadata={({ currentTarget: v }) => {
                setDuration(v.duration);
                setMediaIssue(
                  !v.videoWidth || !v.videoHeight
                    ? "No se ve la imagen. Revisa la exportación H.264."
                    : v.videoWidth >= v.videoHeight
                      ? "Utiliza un vídeo vertical."
                      : "",
                );
              }}
            />
          ) : (
            <div className="mx-auto flex min-h-32 max-w-[260px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-4 text-center text-sm text-neutral-600 lg:aspect-[9/16]">
              <Upload size={23} />
              {versionA ? "Falta la versión A en el calendario" : "Añade el vídeo vertical del reel"}
            </div>
          )}
          {versionA ? (
            <p className="text-xs leading-relaxed text-neutral-600">
              TikTok y Shorts usan siempre la versión A, aunque gane otra en Instagram.
            </p>
          ) : (
            hasEditor && (
              <>
                <label
                  className={
                    button + " w-full cursor-pointer focus-within:ring-2 focus-within:ring-amber-400"
                  }
                >
                  <Upload size={16} />
                  {video ? "Cambiar vídeo" : "Subir vídeo"}
                  <input
                    type="file"
                    className="sr-only"
                    accept="video/mp4,.mp4"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (file)
                        void work("Comprobando y subiendo vídeo…", async () => {
                          const key = await upload(file);
                          setMediaIssue("");
                          setDuration(0);
                          setVideo(key);
                        });
                    }}
                  />
                </label>
                <p className="text-xs leading-relaxed text-neutral-500">
                  MP4 vertical H.264 SDR · hasta 150 MB
                </p>
              </>
            )
          )}
          {mediaIssue && (
            <p role="alert" className="text-xs text-red-800">
              {mediaIssue}
            </p>
          )}
        </div>
        <div className="grid min-w-0 items-start gap-3 grid-cols-[repeat(auto-fit,minmax(min(245px,100%),1fr))]">
          {networks.map((n) => {
            const d = items[n],
              post = byNetwork(n),
              locked = !editable(post),
              on = selected[n] && !locked;
            const label = names[n],
              limit = n === "tiktok" ? 2200 : 5000;
            const account = channel(n);
            return (
              <article
                key={n}
                className={
                  "min-w-0 space-y-3 rounded-xl border p-3 " +
                  (on ? "border-amber-400 bg-amber-50/20" : "border-neutral-200 bg-neutral-50/60")
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2 text-sm font-bold">
                    {!locked && (
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-neutral-950"
                        checked={on}
                        onChange={() => toggle(n)}
                      />
                    )}
                    {label}
                  </label>
                  {post && <Status post={post} />}
                </div>
                {locked && post ? (
                  <div className="space-y-2 text-sm">
                    <p className="break-words text-xs text-neutral-600">
                      {post.channelName} · {modeLabel(post.mode)}
                    </p>
                    <p className="font-semibold">{dateLabel(post.at)}</p>
                    {post.mode === "notification" &&
                      ["notice", "scheduled", "sending"].includes(post.phase) && (
                        <p className="text-xs text-amber-950">
                          Abre el aviso de Buffer en el móvil para terminar de publicar en YouTube.
                        </p>
                      )}
                    <details>
                      <summary className="cursor-pointer text-xs font-semibold underline">
                        Ver texto guardado
                      </summary>
                      {post.title && <p className="mt-2 break-words font-bold">{post.title}</p>}
                      <p className="mt-1 whitespace-pre-line break-words">{post.text}</p>
                      {post.video !== video && (
                        <a
                          href={media(post.video)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs underline"
                        >
                          Ver vídeo original <ExternalLink size={13} />
                        </a>
                      )}
                    </details>
                    {post.link && /^https:\/\//.test(post.link) && (
                      <a
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium underline"
                        href={post.link}
                      >
                        Ver publicación <ExternalLink size={14} />
                      </a>
                    )}
                    {post.phase === "review" && (
                      <p className="text-xs leading-relaxed text-amber-900">
                        Comprueba la cola y el historial de{" "}
                        <a
                          href="https://publish.buffer.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          Buffer
                        </a>{" "}
                        antes de volver a programar.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {["scheduled", "sending", "notice", "review"].includes(post.phase) &&
                        post.hasRemote && (
                          <button type="button" className={button} onClick={() => remote("sync", post)}>
                            <RefreshCw size={14} />
                            Actualizar
                          </button>
                        )}
                      {post.phase === "scheduled" && (
                        <button
                          type="button"
                          className={button + " text-red-800"}
                          onClick={() => remote("cancel", post)}
                        >
                          Cancelar
                        </button>
                      )}
                      {post.phase === "review" && !post.hasRemote && (
                        <button type="button" className={button} onClick={() => remote("reset", post)}>
                          Ya comprobé que no está en Buffer
                        </button>
                      )}
                    </div>
                  </div>
                ) : on ? (
                  <div className="space-y-3 text-xs">
                    <p className="break-words text-neutral-600">
                      {account?.name || "Canal sin vincular"} · {modeLabel(mode(n))}
                    </p>
                    {n === "youtube" && (
                      <label className="block font-medium">
                        Título del Short
                        <input
                          className={input + " mt-1"}
                          maxLength={100}
                          value={d.title}
                          onChange={(e) => patch(n, { title: e.currentTarget.value })}
                        />
                      </label>
                    )}
                    <label className="block font-medium">
                      <span className="flex flex-wrap justify-between gap-1">
                        <span>{n === "tiktok" ? "Texto de TikTok" : "Descripción"}</span>
                        <span
                          className={d.text.length > limit ? "text-red-700" : "font-normal text-neutral-500"}
                        >
                          {d.text.length} / {limit}
                        </span>
                      </span>
                      <textarea
                        className={input + " mt-1 resize-y leading-relaxed"}
                        rows={n === "tiktok" ? 7 : 5}
                        maxLength={limit}
                        value={d.text}
                        onChange={(e) => patch(n, { text: e.currentTarget.value })}
                      />
                    </label>
                    <label className="block min-w-0 font-medium">
                      Fecha y hora en Madrid
                      <input
                        className={input + " mt-1 min-h-10 appearance-none"}
                        type="datetime-local"
                        value={d.at}
                        onChange={(e) => patch(n, { at: e.currentTarget.value })}
                      />
                    </label>
                    <div className="space-y-2">
                      {n === "tiktok" && (
                        <label className="flex items-start gap-2">
                          <input
                            className="mt-0.5 accent-neutral-950"
                            type="checkbox"
                            checked={d.promo}
                            onChange={(e) => patch(n, { promo: e.currentTarget.checked })}
                          />
                          Promociona mi negocio
                        </label>
                      )}
                      <label className="flex items-start gap-2">
                        <input
                          className="mt-0.5 accent-neutral-950"
                          type="checkbox"
                          checked={d.ai}
                          onChange={(e) => patch(n, { ai: e.currentTarget.checked })}
                        />
                        Contenido generado con IA
                      </label>
                    </div>
                    {post && post.video !== video && (
                      <p className="text-amber-900">
                        El vídeo ha cambiado. Guarda el borrador para actualizarlo.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">Marca este destino para editarlo.</p>
                )}
                {post?.detail && (
                  <p className="break-words rounded-lg bg-amber-50 p-2 text-xs leading-relaxed text-amber-950">
                    {post.detail}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </div>
      {hasEditor && (
        <>
          {pendingConnection ? (
            <p className="text-sm text-amber-900">
              Antes de programar,{" "}
              <button type="button" className="font-semibold underline" onClick={openSettings}>
                termina de configurar Buffer
              </button>
              .
            </p>
          ) : !!disconnected.length ? (
            <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
              Puedes guardar el borrador. Para programarlo,{" "}
              <button type="button" className="font-semibold underline" onClick={openSettings}>
                conecta {disconnected.map((n) => names[n]).join(" y ")}
              </button>
              .
            </p>
          ) : noDevice ? (
            <p className="text-sm text-amber-900">
              Activa los avisos en{" "}
              <a
                className="font-semibold underline"
                href="https://apps.apple.com/es/app/buffer-plan-schedule-posts/id490474324"
                target="_blank"
                rel="noopener noreferrer"
              >
                Buffer para iPhone
              </a>{" "}
              y{" "}
              <button type="button" className="font-semibold underline" onClick={openSettings}>
                actualiza los canales
              </button>{" "}
              para programar Shorts.{" "}
              {chosen.includes("tiktok") && (
                <button type="button" className="font-semibold underline" onClick={() => toggle("youtube")}>
                  Preparar solo TikTok
                </button>
              )}
            </p>
          ) : (
            chosen.includes("youtube") &&
            mode("youtube") === "notification" && (
              <p className="text-xs text-neutral-600">
                Para Shorts recibirás un aviso de Buffer en el móvil. Tendrás que completar la publicación en
                YouTube.
              </p>
            )
          )}
          {review && (
            <div
              ref={summary}
              className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"
            >
              <h3 className="font-bold">Revisa la programación antes de enviarla</h3>
              {chosen.map((n) => (
                <div key={n} className="break-words border-t border-amber-200 pt-2">
                  <b>
                    {names[n]} · {channel(n)?.name}
                  </b>
                  <p>
                    {dateLabel(items[n].at)} (Madrid) · {modeLabel(mode(n))}
                  </p>
                  <p className="mt-1 text-xs">
                    {n === "tiktok"
                      ? items[n].promo
                        ? "Promoción propia · "
                        : "Sin promoción propia · "
                      : "Short público · Deportes · Para público general · "}
                    {items[n].ai ? "Con etiqueta de IA" : "Sin etiqueta de IA"}
                  </p>
                </div>
              ))}
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5 shrink-0 accent-black"
                  checked={checked}
                  onChange={(e) => setChecked(e.currentTarget.checked)}
                />
                <span>
                  Tengo los derechos del vídeo y del audio. He revisado las etiquetas y el cierre. La llamada
                  a la acción funciona en los destinos elegidos y no promete un privado automático.
                  {chosen.includes("youtube") &&
                    " El Short es de entrenamiento para adultos y no está dirigido a niños."}
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primary}
                  onClick={approve}
                  disabled={!checked || !ready || !!disconnected.length || noDevice || pendingConnection}
                >
                  <CheckCircle2 size={16} />
                  Confirmar y programar
                </button>
                <button type="button" className={button} onClick={() => setReview(false)}>
                  Volver a editar
                </button>
              </div>
            </div>
          )}
          {!review && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={button}
                onClick={save}
                disabled={!chosen.length || !video || ready}
              >
                Guardar borrador
              </button>
              <button
                type="button"
                className={primary}
                onClick={approve}
                disabled={!ready || !!disconnected.length || noDevice || pendingConnection}
              >
                <CalendarClock size={16} />
                Revisar y programar
              </button>
              {dirty && <span className="text-xs text-neutral-600">Cambios sin guardar</span>}
            </div>
          )}
        </>
      )}
      <div aria-live="polite" className="space-y-2 text-sm">
        {(busy || note) && <p className="text-neutral-700">{busy || note}</p>}
        {outcomes.map((r) => (
          <p key={r.network} className="rounded-lg bg-neutral-100 p-3">
            <strong>{names[r.network]}</strong> · {r.message}
          </p>
        ))}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
            {error}
          </p>
        )}
      </div>
    </fieldset>
  );
}
