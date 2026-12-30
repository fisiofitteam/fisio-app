"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldCheck,
  CalendarDays,
  Search,
  MessageCircle,
  Settings2,
} from "lucide-react";
import { localDay, niceDate } from "@/lib/trial-reels";
import {
  BufferEditor,
  Status,
  button,
  primary,
  input,
  networks,
  names,
  type Connection,
  type Piece,
  type Network,
} from "./BufferEditor";
import { BufferComments, ReplyHelper } from "./BufferComments";

async function request(body: unknown) {
  const res = await fetch("/api/fisio/contenido/buffer", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw Error("Fallo de conexión. Actualiza la ficha y comprueba el estado antes de repetir la acción.");
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result || result.error)
    throw Error(
      typeof result?.error === "string" ? result.error : "Comprueba tu sesión y vuelve a cargar la página.",
    );
  return result;
}
const linked = (c: Connection, n: Network) =>
  c.channels.find((ch) => c.connected && ch.id === c.selected[n] && ch.service === n && !ch.blocked);
const settings = "https://publish.buffer.com/settings/";
const settingsLink =
  "inline-flex items-center gap-1 font-semibold text-neutral-950 underline decoration-amber-400 decoration-2 underline-offset-2";
function Accounts({
  connection: c,
  update,
  disabled,
  pending,
}: {
  pending: (pending: boolean) => void;
  connection: Connection;
  update: (connection: Connection) => void;
  disabled: boolean;
}) {
  const [chosen, setChosen] = useState(c.selected);
  const [mode, setMode] = useState(c.youtubeMode);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [rekey, setRekey] = useState(false);
  const key = useRef<HTMLInputElement>(null);
  const expiry = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const changed = networks.some((n) => chosen[n] !== c.selected[n]) || mode !== c.youtubeMode;
  useEffect(() => {
    pending(changed || !!busy || rekey);
  }, [pending, changed, busy, rekey]);
  async function apply(op: "connect" | "disconnect" | "refresh" | "select") {
    if (active.current || disabled) return;
    if (
      op === "disconnect" &&
      !confirm(
        "¿Desconectar Buffer y borrar la clave guardada? Las publicaciones que ya enviaste a Buffer seguirán allí.",
      )
    )
      return;
    if (
      op === "connect" &&
      c.connected &&
      !confirm("¿Sustituir la clave guardada? Comprueba que pertenece a la misma cuenta de Buffer.")
    )
      return;
    if (
      changed &&
      op === "refresh" &&
      !confirm("Al actualizar se descartará la selección de canales sin guardar. ¿Continuar?")
    )
      return;
    active.current = true;
    setBusy(
      op === "connect" ? "Verificando la clave…" : op === "refresh" ? "Actualizando canales…" : "Guardando…",
    );
    setError("");
    setNote("");
    try {
      const result = await request(
        op === "refresh"
          ? { op }
          : op === "connect"
            ? {
                op,
                key: key.current?.value.trim() || "",
                expiresOn: expiry.current?.value || undefined,
                revision: c.revision,
              }
            : op === "disconnect"
              ? { op, revision: c.revision }
              : { op, ...chosen, youtubeMode: mode, revision: c.revision },
      );
      const next: Connection =
        op === "disconnect"
          ? {
              connected: false,
              channels: [],
              selected: { tiktok: "", youtube: "" },
              revision: result.connection?.revision ?? 0,
              youtubeMode: "notification",
            }
          : result.connection;
      update(next);
      setChosen(next.selected);
      setMode(next.youtubeMode);
      setRekey(false);
      setNote(
        op === "disconnect"
          ? "Clave eliminada de FisioFit."
          : op === "connect"
            ? "Clave verificada. Confirma los canales que quieres utilizar."
            : op === "refresh"
              ? "Canales actualizados."
              : "Destinos guardados.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Revisa los datos de Buffer.");
    } finally {
      if (op === "connect" && key.current) key.current.value = "";
      setBusy("");
      active.current = false;
    }
  }
  return (
    <fieldset
      disabled={disabled || !!busy}
      className="min-w-0 space-y-4 border-t border-neutral-200 p-4 text-sm"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2.5">
          <h3 className="font-semibold">Cuentas de FisioFitCross</h3>
          <p className="text-sm leading-relaxed text-neutral-600">
            En{" "}
            <a
              href={settings + "channels"}
              target="_blank"
              rel="noopener noreferrer"
              className={settingsLink}
            >
              Canales de Buffer <ExternalLink size={13} />
            </a>{" "}
            conecta TikTok y YouTube. Al autorizar YouTube, elige el canal donde quieres publicar los Shorts.
          </p>
          {!c.connected || rekey ? (
            <form
              autoComplete="off"
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void apply("connect");
              }}
            >
              <p className="leading-relaxed text-neutral-600">
                Crea una{" "}
                <a href={settings + "api"} target="_blank" rel="noopener noreferrer" className={settingsLink}>
                  clave personal de Buffer <ExternalLink size={13} />
                </a>{" "}
                y usa el botón de copia de Buffer para pegarla aquí.
              </p>
              <p className="text-xs leading-relaxed text-neutral-600">
                Activa la lectura de la cuenta y la lectura y escritura de publicaciones y archivos. Para
                responder comentarios, activa también los permisos de interacción.
              </p>
              <details className="rounded-lg bg-neutral-50 px-3 py-2 text-xs">
                <summary className="cursor-pointer font-semibold">Ver nombres de los permisos</summary>
                <p className="mt-1 break-words font-mono leading-relaxed">
                  account:read · posts:read · posts:write · assets:read · assets:write
                </p>
                <p className="mt-2">Comentarios de TikTok y YouTube (opcional)</p>
                <p className="break-words font-mono leading-relaxed">engagements:read · engagements:write</p>
              </details>
              <label className="block text-xs font-medium">
                Clave personal
                <input
                  ref={key}
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                  required
                  placeholder="Pega la clave aquí"
                  className={input + " mt-1"}
                />
              </label>
              <label className="block text-xs font-medium">
                Caducidad que indica Buffer (opcional)
                <input type="date" ref={expiry} min={localDay()} className={input + " mt-1"} />
                <span className="block mt-1 font-normal text-neutral-600">
                  Te avisamos en FisioFit tres días antes.
                </span>
              </label>
              <p className="flex items-start gap-1.5 text-xs text-neutral-600">
                <ShieldCheck size={15} className="shrink-0" />
                La clave se guarda cifrada. No la envíes por chat.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary}>
                  Verificar y conectar
                </button>
                {rekey && (
                  <button type="button" className={button} onClick={() => setRekey(false)}>
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={button} onClick={() => void apply("refresh")}>
                <RefreshCw size={14} />
                Actualizar canales
              </button>
              <button type="button" className={button} onClick={() => setRekey(true)}>
                Cambiar clave
              </button>
              <button
                type="button"
                className="px-1 py-2 text-xs font-semibold text-red-800 underline"
                onClick={() => void apply("disconnect")}
              >
                Desconectar
              </button>
            </div>
          )}
        </div>
        {c.connected ? (
          <div className="min-w-0 space-y-3">
            <h3 className="font-semibold">Destinos de publicación</h3>
            {networks.map((n) => {
              const options = c.channels.filter((ch) => ch.service === n);
              return (
                <label key={n} className="block text-xs font-medium">
                  {names[n]}
                  <select
                    className={input + " mt-1"}
                    value={chosen[n]}
                    onChange={(e) => setChosen({ ...chosen, [n]: e.currentTarget.value })}
                  >
                    <option value="">
                      {options.length ? "Sin seleccionar" : "No hay canales vinculados"}
                    </option>
                    {options.map((ch) => (
                      <option key={ch.id} value={ch.id} disabled={ch.blocked}>
                        {ch.name}
                        {ch.blocked ? " · Revisa el canal en Buffer" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
            {!!chosen.youtube && (
              <>
                <label className="block text-xs font-medium">
                  Cómo publicar Shorts
                  <select
                    className={input + " mt-1"}
                    value={mode}
                    onChange={(e) =>
                      setMode(e.currentTarget.value === "automatic" ? "automatic" : "notification")
                    }
                  >
                    <option value="notification">Aviso en la app de Buffer</option>
                    <option value="automatic">Automática si el plan lo permite</option>
                  </select>
                </label>
                <p className="text-xs leading-relaxed text-neutral-600">
                  {mode === "notification"
                    ? "Activa las notificaciones de Buffer en el móvil para completar la publicación en YouTube."
                    : "Comprueba que tu plan admite publicar Shorts automáticamente. El plan gratuito requiere un aviso en el móvil."}
                </p>
              </>
            )}
            <button
              type="button"
              disabled={!chosen.tiktok && !chosen.youtube}
              className={primary}
              onClick={() => void apply("select")}
            >
              Guardar destinos
            </button>
            {changed && <p className="text-xs text-amber-900">Tienes cambios de conexión sin guardar.</p>}
          </div>
        ) : (
          <div className="self-start space-y-3 rounded-xl bg-neutral-50 p-4 text-neutral-700">
            <h3 className="font-semibold text-neutral-950">Cómo se publicará cada reel</h3>
            <p>
              <b>TikTok</b> se publica automáticamente a la hora que elijas.
            </p>
            <p>
              <b>YouTube Shorts</b> requiere completar la publicación desde el aviso de Buffer en el móvil con
              el plan gratuito. Puedes elegir envío automático si tu plan lo admite.
            </p>
            <p className="text-xs leading-relaxed">
              Puedes preparar los borradores ahora y vincular las cuentas más adelante. Cada envío necesita tu
              aprobación.
            </p>
          </div>
        )}
      </div>
      {(busy || note) && (
        <p role="status" className="rounded-lg bg-neutral-50 p-2 text-sm">
          {busy || note}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
    </fieldset>
  );
}
type Data = { pieces: Piece[]; connection: Connection };
export function BufferStudio({ pieceId }: { pieceId?: string }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState("");
  const [selected, setSelected] = useState(pieceId || "");
  const [showSettings, setShowSettings] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pendingConnection, setPendingConnection] = useState(false);
  const [busy, setBusy] = useState(false);
  const settingsPanel = useRef<HTMLElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const latest = useRef(0);
  const editing = useCallback((edited: boolean, active: boolean) => {
    setDirty(edited);
    setBusy(active);
  }, []);
  const load = useCallback(async (id?: string) => {
    const seq = ++latest.current;
    setFailed("");
    setLoading(true);
    try {
      const result: Data = await request({ op: "list" });
      if (seq !== latest.current) return;
      const c = result.connection,
        today = localDay();
      const upcoming = result.pieces.filter((p) => p.day >= today).sort((a, b) => a.day.localeCompare(b.day));
      const past = result.pieces.filter((p) => p.day < today).sort((a, b) => b.day.localeCompare(a.day));
      setData({ ...result, pieces: [...upcoming, ...past] });
      setSelected(id || upcoming[0]?.id || past[0]?.id || "");
      setShowSettings(!id && networks.some((n) => !linked(c, n)));
      if (window.location.hash === "#comentarios")
        requestAnimationFrame(() =>
          document.getElementById("comentarios")?.scrollIntoView({ block: "start" }),
        );
    } catch (e) {
      if (seq === latest.current)
        setFailed(e instanceof Error ? e.message : "No se ha podido abrir el calendario.");
    } finally {
      if (seq === latest.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load(pieceId);
    return () => {
      latest.current++;
    };
  }, []);
  useEffect(() => {
    if (pieceId) setSelected(pieceId);
  }, [pieceId]);
  useEffect(() => {
    if (!dirty && !busy && !pendingConnection) return;
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const navigate = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button !== 0 ||
        !(e.target instanceof Element)
      )
        return;
      const a = e.target.closest("a");
      if (
        !a ||
        a.target === "_blank" ||
        a.hasAttribute("download") ||
        a.getAttribute("href")?.startsWith("#")
      )
        return;
      if (!confirm("Hay cambios pendientes o una operación en curso. ¿Salir de esta página?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty, busy, pendingConnection]);
  function select(id: string) {
    if (busy) return;
    if (id !== selected) {
      if (dirty && !confirm("Hay cambios sin guardar. ¿Descartarlos y abrir el otro reel?")) return;
      setDirty(false);
      setSelected(id);
      router.replace("/fisio/contenido/buffer?piece=" + encodeURIComponent(id), { scroll: false });
    }
    editor.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function openSettings() {
    setShowSettings(true);
    settingsPanel.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function resolve(c: Connection) {
    setData((prev) => (prev ? { ...prev, connection: c } : prev));
  }
  function replace(p: Piece) {
    setData((prev) => (prev ? { ...prev, pieces: prev.pieces.map((x) => (x.id === p.id ? p : x)) } : prev));
  }
  if (!data)
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm" role="status">
        {failed ? (
          <>
            <p className="mb-3 text-red-800">{failed}</p>
            <button type="button" className={button} onClick={() => void load(pieceId)}>
              Reintentar
            </button>
          </>
        ) : (
          "Cargando reels del calendario…"
        )}
      </div>
    );
  const c = data.connection,
    current = data.pieces.find((p) => p.id === selected);
  const q = search.trim().toLocaleLowerCase("es");
  const filtered = data.pieces.filter((p) =>
    [p.title, p.day, niceDate(p.day + "T12:00:00Z"), p.hook].join(" ").toLocaleLowerCase("es").includes(q),
  );
  const tiktok = linked(c, "tiktok"),
    youtube = linked(c, "youtube");
  return (
    <div className="min-w-0 space-y-4 pb-8 text-neutral-950">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">TikTok y YouTube Shorts</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Reels orgánicos del calendario. Los Trial Reels se quedan en Instagram.
          </p>
        </div>
        {(tiktok || youtube) && (
          <a
            href="#comentarios"
            className={button}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById("comentarios")?.scrollIntoView({ block: "start", behavior: "smooth" });
            }}
          >
            <MessageCircle size={16} />
            Responder comentarios
          </a>
        )}
      </header>
      <section
        ref={settingsPanel}
        className="scroll-mt-24 overflow-hidden rounded-xl border border-neutral-200 bg-white"
      >
        <button
          type="button"
          className="flex w-full items-center gap-3 p-3 text-left hover:bg-neutral-50 sm:p-4"
          aria-expanded={showSettings}
          aria-controls="buffer-settings"
          onClick={() => setShowSettings((v) => !v)}
        >
          <span className="rounded-lg bg-neutral-950 p-2 text-amber-300">
            <Link2 size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
            <b>{c.connected ? "Buffer" : "Conectar Buffer"}</b>
            {networks.map((n) => {
              const account = linked(c, n);
              const needsPhone =
                account &&
                n === "youtube" &&
                c.youtubeMode === "notification" &&
                !account.hasActiveMemberDevice;
              return (
                <span
                  key={n}
                  className={
                    "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs " +
                    (account && !needsPhone ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950")
                  }
                >
                  <span
                    className={
                      "h-1.5 w-1.5 shrink-0 rounded-full " +
                      (account && !needsPhone ? "bg-emerald-600" : "bg-amber-500")
                    }
                  />
                  <span className="truncate">
                    {names[n]} · {account?.name || (c.selected[n] ? "Revisar conexión" : "Sin vincular")}
                    {needsPhone ? " · Falta activar avisos" : ""}
                  </span>
                </span>
              );
            })}
          </span>
          {c.connected && c.expiresOn && (
            <span className="text-xs text-neutral-600">
              Clave hasta el {c.expiresOn.split("-").reverse().join("/")}
            </span>
          )}
          <Settings2 className="hidden text-neutral-500 sm:block" size={17} />
          <ChevronDown size={16} className={showSettings ? "rotate-180" : ""} />
        </button>
        <div id="buffer-settings" hidden={!showSettings}>
          <Accounts connection={c} update={resolve} disabled={busy} pending={setPendingConnection} />
        </div>
      </section>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[244px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-3 rounded-xl border border-neutral-200 bg-white p-3">
          <div className="flex items-center justify-between gap-1 text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={16} />
              Reels del calendario
            </span>
            <span className="text-xs font-medium text-neutral-500">{filtered.length}</span>
          </div>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 text-neutral-500" size={16} />
            <input
              aria-label="Buscar reel por título o fecha"
              className={input + " pl-8"}
              value={search}
              type="search"
              placeholder="Por título o fecha"
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
          </label>
          <div className="grid max-h-44 min-w-0 gap-2 overflow-auto sm:grid-cols-2 md:grid-cols-3 xl:max-h-[65vh] xl:grid-cols-1">
            {filtered.map((p) => (
              <button
                type="button"
                key={p.id}
                disabled={busy || loading}
                aria-current={p.id === selected ? "true" : undefined}
                className={
                  "min-w-0 space-y-1.5 rounded-lg border p-2.5 text-left text-sm hover:border-amber-400 disabled:opacity-70 " +
                  (p.id === selected ? "border-amber-400 bg-amber-50" : "border-neutral-200 bg-white")
                }
                onClick={() => select(p.id)}
              >
                <span className="flex flex-wrap justify-between gap-1 text-xs text-neutral-600">
                  <span>{niceDate(p.day + "T12:00:00Z")}</span>
                  {p.source === "A" && <b className="text-amber-900">Versión A</b>}
                </span>
                <span className="line-clamp-2 break-words font-semibold leading-snug">{p.title}</span>
                {p.posts.length > 0 ? (
                  <span className="grid gap-1">
                    {p.posts.map((post) => (
                      <span
                        key={post.network}
                        className="flex flex-wrap items-center gap-1 text-xs text-neutral-600"
                      >
                        {post.network === "youtube" ? "Shorts" : "TikTok"} <Status post={post} />
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="block text-xs text-neutral-500">
                    {p.video ? "Vídeo disponible" : "Pendiente de vídeo"}
                  </span>
                )}
              </button>
            ))}
            {!filtered.length && (
              <p className="p-2 text-sm text-neutral-600">
                {search ? "Prueba con otro título o fecha." : "Todavía no hay reels."}
              </p>
            )}
          </div>
        </aside>
        <div ref={editor} className="min-w-0 scroll-mt-24">
          {current ? (
            <BufferEditor
              key={current.id}
              piece={current}
              connection={c}
              pendingConnection={pendingConnection}
              request={request}
              update={replace}
              editing={editing}
              openSettings={openSettings}
            />
          ) : (
            <p className="rounded-xl border bg-white p-5 text-sm">
              {data.pieces.length
                ? "Elige un reel de la lista para editarlo."
                : "Crea un reel en el calendario para preparar sus publicaciones."}
            </p>
          )}
        </div>
      </div>
      {(tiktok || youtube) && (
        <div id="comentarios" className="scroll-mt-24 space-y-3">
          <h2 className="text-lg font-bold">Comentarios y solicitudes de información</h2>
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {networks.map((network) => {
              const dest = linked(c, network);
              return dest ? (
                <div className="min-w-0" key={dest.id} id={"comentarios-" + network}>
                  <BufferComments
                    account={dest.name}
                    channel={network === "youtube" ? "YouTube" : "TikTok"}
                    request={(body) =>
                      request({ ...(body as Record<string, unknown>), network, channelId: dest.id })
                    }
                  />
                </div>
              ) : null;
            })}
          </div>
          <ReplyHelper request={request} />
        </div>
      )}
    </div>
  );
}
