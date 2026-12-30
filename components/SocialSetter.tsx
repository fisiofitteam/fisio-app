"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ExternalLink, History, RefreshCw, Sparkles } from "lucide-react";
import { niceDate } from "@/lib/trial-reels";
import { button, primary, type Network } from "./BufferEditor";

const labels = { tiktok: "TikTok", youtube: "YouTube" };
const phases = {
  sent: "Enviada",
  review: "Revisión personal",
  uncertain: "Comprobar envío",
  sending: "Enviando",
};
const kinds = {
  reto: "RECUPERA",
  interes: "Información",
  programa: "Programa",
  precio: "Precio",
  gracias: "Agradecimiento",
  manual: "Revisión del CEO",
};
type Account = {
  network: Network;
  name: string;
  connected: boolean;
  channel: string;
  enabled: boolean;
  revision: number;
  lastCheck: string | null;
  issue: string | null;
  since: string | null;
};
type Entry = {
  id: string;
  network: Network;
  phase: keyof typeof phases;
  kind: keyof typeof kinds;
  source: string | null;
  answer: string | null;
  link: string | null;
  createdAt: string;
};
type Snapshot = { accounts: Account[]; history: Entry[]; projectNumber: string | null };
type Props = {
  request: (body: unknown) => Promise<Snapshot>;
  tiktok?: ReactNode;
  youtube?: ReactNode;
  pending: boolean;
  openSettings: () => void;
};
const callbackMessages: Record<string, string> = {
  client: "Primero importa las credenciales del proyecto de YouTube.",
  ok: "YouTube se ha vinculado. Comprueba el estado del canal más abajo.",
  bound: "Cuenta de YouTube vinculada. Activa las respuestas en el control de YouTube.",
  denied: "Google no ha concedido el acceso. Vuelve a conectar YouTube y autoriza la gestión de comentarios.",
  state: "Ha caducado el intento de conexión. Vuelve a iniciarlo desde esta página.",
  wrong:
    "El canal de YouTube elegido no coincide con el de Buffer. Vuelve a conectar y elige el canal correcto.",
  disabled: "Activa YouTube Data API v3 en el proyecto de Google Cloud de FisioFit y vuelve a conectar.",
  token: "Google no ha confirmado el acceso continuado al canal. Vuelve a conectar YouTube.",
  unavailable: "No se ha podido comprobar el canal en Google. Actualiza el estado y vuelve a intentarlo.",
  missing: "Comprueba que has guardado el canal de YouTube en Buffer y vuelve a vincularlo.",
  scope:
    "Falta el permiso de gestión de comentarios. Conecta YouTube de nuevo y acepta ese permiso en Google.",
};
function safeLink(entry: Entry) {
  if (!entry.link) return null;
  try {
    const u = new URL(entry.link);
    const domain = entry.network === "youtube" ? "youtube.com" : "tiktok.com";
    if (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      (u.hostname === domain ||
        u.hostname.endsWith("." + domain) ||
        (entry.network === "youtube" && u.hostname === "youtu.be"))
    )
      return u.href;
  } catch {}
  return null;
}
function date(value: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? niceDate(value, true) : "Pendiente";
}
function Timeline({ rows }: { rows: Entry[] }) {
  const attention = rows.filter((e) => e.phase === "review" || e.phase === "uncertain");
  return (
    <details className="group rounded-xl border border-neutral-200 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 text-sm font-semibold">
        <History size={16} />
        Historial de respuestas
        <span className="text-xs font-normal text-neutral-500">
          {rows.length} {rows.length === 1 ? "registro" : "registros"}
        </span>
        {!!attention.length && (
          <span className="rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-950">
            {attention.length} para revisar
          </span>
        )}
        <ChevronDown size={16} className="ml-auto group-open:rotate-180" />
      </summary>
      {!rows.length ? (
        <p className="px-4 pb-4 text-sm text-neutral-600">
          Aquí verás las respuestas enviadas y los comentarios que requieren tu atención.
        </p>
      ) : (
        <ol className="max-h-96 divide-y overflow-y-auto border-t">
          {rows.map((entry) => {
            const link = safeLink(entry);
            return (
              <li key={entry.id} className="space-y-2 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <strong>{labels[entry.network]}</strong>
                  <span>{kinds[entry.kind] || "Comentario"}</span>
                  <span
                    className={
                      "rounded-md px-2 py-1 font-medium " +
                      (entry.phase === "sent"
                        ? "bg-emerald-50 text-emerald-900"
                        : entry.phase === "sending"
                          ? "bg-neutral-100"
                          : "bg-amber-100 text-amber-950")
                    }
                  >
                    {phases[entry.phase] || "Revisar"}
                  </span>
                  {entry.source && <span>{entry.source}</span>}
                  <time dateTime={entry.createdAt} className="text-neutral-500">
                    {date(entry.createdAt)}
                  </time>
                </div>
                {entry.phase === "review" ? (
                  <p>Abre el comentario y revísalo personalmente.</p>
                ) : (
                  entry.answer && <p className="break-words">{entry.answer}</p>
                )}
                {entry.phase === "uncertain" && (
                  <p className="text-amber-900">Comprueba si ya salió la respuesta antes de contestar.</p>
                )}
                {link && (
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline"
                  >
                    Ver en {labels[entry.network]} <ExternalLink size={13} />
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </details>
  );
}
export function SocialSetter({ request, tiktok, youtube, pending, openSettings }: Props) {
  const [state, setState] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState("");
  const [oauth, setOauth] = useState("");
  const serial = useRef(0);
  const changing = useRef(false);
  async function transact(body: Record<string, unknown> = { op: "setter" }) {
    if (changing.current) return;
    const seq = ++serial.current;
    changing.current = true;
    setBusy(true);
    setProblem("");
    try {
      const result = await request(body);
      if (seq !== serial.current) return;
      if (
        !Array.isArray(result?.accounts) ||
        !Array.isArray(result?.history) ||
        !["tiktok", "youtube"].every((network) =>
          result.accounts.some(
            (a) =>
              a.network === network &&
              typeof a.connected === "boolean" &&
              typeof a.enabled === "boolean" &&
              Number.isInteger(a.revision),
          ),
        )
      )
        throw Error("Falta información de los canales. Actualiza el estado.");
      setState(result);
      if (body.op !== "setter") setOauth("");
    } catch (e) {
      if (seq !== serial.current) return;
      setState(null);
      setProblem(e instanceof Error ? e.message : "No se ha podido comprobar el estado de las respuestas.");
    } finally {
      if (seq === serial.current) {
        changing.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("youtube");
    if (code && Object.prototype.hasOwnProperty.call(callbackMessages, code)) setOauth(code);
    void transact();
    return () => {
      serial.current++;
      changing.current = false;
    };
  }, []);
  async function importClient(file: File, account: Account) {
    if (busy || changing.current || pending || account.connected) return;
    try {
      if (file.size > 32768) throw Error();
      const { web } = JSON.parse(await file.text());
      if (!web?.client_id || !web.client_secret || !Array.isArray(web.redirect_uris)) throw Error();
      await transact({
        op: "youtubeClient",
        channel: account.channel,
        revision: account.revision,
        web: { client_id: web.client_id, client_secret: web.client_secret, redirect_uris: web.redirect_uris },
      });
    } catch {
      setProblem("Selecciona el archivo JSON del cliente web de YouTube que descargaste de Google Cloud.");
    }
  }
  function toggle(a: Account) {
    if (busy || changing.current || pending || (!a.enabled && !a.connected)) return;
    const network = labels[a.network],
      name = a.name || network;
    if (
      !a.enabled &&
      !window.confirm(
        "¿Autorizas a FisioFit a publicar respuestas públicas automáticas en tu nombre desde " +
          name +
          " en " +
          network +
          "?" +
          (a.network === "youtube" ? " Incluye Shorts y vídeos largos." : "") +
          "\n\nSolo se atenderán comentarios nuevos de primer nivel sobre RECUPERA, agradecimientos, información, programa y precios sin dar cifras. Los casos clínicos, críticas y dudas quedan para ti.\n\nPuedes pausar el envío cuando quieras.",
      )
    )
      return;
    void transact({
      op: "toggleSetter",
      network: a.network,
      channel: a.channel,
      enabled: !a.enabled,
      revision: a.revision,
    });
  }
  function disconnect(a: Account) {
    if (
      busy ||
      changing.current ||
      pending ||
      !window.confirm(
        "¿Desvincular el acceso directo a YouTube de " +
          a.name +
          "? Se revocará el permiso en Google y se borrará el historial de respuestas de YouTube de la app. Tus vídeos, respuestas publicadas y programación de Buffer seguirán igual.",
      )
    )
      return;
    void transact({ op: "disconnectYoutube", revision: a.revision });
  }
  const yt = state?.accounts.find((a) => a.network === "youtube");
  const manualYoutube = yt?.connected === false && youtube;
  return (
    <>
      <section
        aria-label="Respuestas automáticas con Claude"
        className="space-y-4 rounded-xl border border-neutral-200 bg-white p-4 text-sm"
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <span className="rounded-lg bg-neutral-950 p-2 text-amber-300">
              <Sparkles size={16} />
            </span>
            Respuestas automáticas con Claude
          </h3>
          <button type="button" className={button} disabled={busy || pending} onClick={() => void transact()}>
            <RefreshCw className={busy ? "animate-spin" : ""} size={15} />
            {busy ? "Comprobando…" : "Actualizar estado"}
          </button>
        </header>
        <p className="max-w-3xl leading-relaxed text-neutral-700">
          Solo se responden comentarios públicos nuevos de primer nivel sobre RECUPERA, agradecimientos,
          información, programa y precios, sin dar cifras. Las consultas clínicas, críticas y dudas pasan al
          CEO. Claude elige entre frases revisadas según el tipo de consulta, la red y si las inscripciones
          están abiertas. El texto y el autor del comentario se quedan fuera de Claude.
        </p>
        {oauth && (
          <p
            role="status"
            className={
              "rounded-lg p-3 " +
              (["ok", "bound"].includes(oauth)
                ? "bg-emerald-50 text-emerald-900"
                : "bg-amber-50 text-amber-950")
            }
          >
            {callbackMessages[oauth]}
          </p>
        )}
        {problem && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
            {problem} Actualiza el estado antes de continuar.
          </p>
        )}
        {pending && (
          <p className="text-xs text-amber-900">
            Guarda los destinos de Buffer antes de modificar las respuestas.
          </p>
        )}
        {state && (
          <div className="grid gap-3 lg:grid-cols-2">
            {state.accounts.map((a) => {
              const direct = a.network === "youtube",
                on = a.enabled && a.connected;
              const status = a.issue
                ? "Revisar"
                : !a.connected
                  ? "Sin vincular"
                  : on
                    ? "Activas"
                    : "Pausadas";
              return (
                <section
                  key={a.network}
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-neutral-200 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="break-words font-bold">
                      {labels[a.network]}{" "}
                      {a.name && <span className="font-normal text-neutral-600">· {a.name}</span>}
                    </h4>
                    <span
                      className={
                        "rounded-md px-2 py-1 text-xs font-medium " +
                        (a.issue
                          ? "bg-amber-100 text-amber-950"
                          : on
                            ? "bg-emerald-50 text-emerald-900"
                            : "bg-neutral-100 text-neutral-700")
                      }
                    >
                      {status}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-600">
                    {direct
                      ? "La conexión directa con YouTube cubre los vídeos largos y los Shorts, también cuando publicas desde el aviso móvil."
                      : "Buffer recoge los comentarios disponibles en tu cuenta de TikTok. Las respuestas se publican en el propio vídeo."}
                  </p>
                  {a.issue && <p className="break-words text-sm text-amber-900">{a.issue}</p>}
                  {(a.enabled || a.connected || a.lastCheck) && (
                    <p className="text-xs text-neutral-600">
                      Última revisión · {date(a.lastCheck)}
                      {on && a.since && (
                        <span className="mt-1 block">Activas desde el {date(a.since)} (Madrid)</span>
                      )}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    {(a.connected || a.enabled) && (
                      <button
                        type="button"
                        disabled={busy || pending}
                        className={a.enabled ? button : primary}
                        onClick={() => toggle(a)}
                      >
                        {a.enabled ? "Pausar" : "Activar"} en {labels[a.network]}
                      </button>
                    )}
                    {direct && (
                      <details className="basis-full text-xs text-neutral-600">
                        <summary className="cursor-pointer font-semibold">
                          Datos y permisos de YouTube
                        </summary>
                        <p className="mt-2 leading-relaxed">
                          Usamos las APIs de YouTube para comprobar tu canal, leer los comentarios y publicar
                          respuestas si las activas. Google incluye en el mismo permiso modificar o borrar
                          vídeos. FisioFit no realiza esas acciones. Para verificar el canal, comparamos su
                          identificador con el de Buffer. Guardamos el acceso cifrado y hasta 30 días de
                          historial con la respuesta, la categoría y el enlace público. Solo la dirección
                          puede consultarlo. Se aplican las{" "}
                          <a
                            className="underline"
                            href="https://www.youtube.com/t/terms"
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            condiciones de YouTube
                          </a>{" "}
                          y las políticas de privacidad de{" "}
                          <a
                            className="underline"
                            href="https://policies.google.com/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Google
                          </a>{" "}
                          y{" "}
                          <a
                            className="underline"
                            href="/privacidad/youtube/datos"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            FisioFit
                          </a>
                          . Puedes retirar el permiso aquí o en tu{" "}
                          <a
                            className="underline"
                            href="https://security.google.com/settings/security/permissions"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            cuenta de Google
                          </a>
                          . Si tienes dudas, escribe a fisiofitteam@fisiofitteam.com.
                        </p>
                      </details>
                    )}
                    {direct &&
                      state.projectNumber &&
                      (!a.connected || a.issue) &&
                      youtube &&
                      !pending &&
                      !busy && (
                        <a className={a.connected ? button : primary} href="/api/google/youtube">
                          {a.connected ? "Volver a conectar" : "Conectar YouTube"}
                        </a>
                      )}
                    {!a.connected && (!direct || !youtube) && (
                      <button type="button" className={button} onClick={openSettings}>
                        Configurar {labels[a.network]} en Buffer
                      </button>
                    )}
                    {direct && !a.connected && state.projectNumber && /^\d+$/.test(state.projectNumber) && (
                      <span className="text-xs text-neutral-500">
                        Proyecto de Google Cloud · {state.projectNumber}
                      </span>
                    )}
                    {direct && youtube && !a.connected && (
                      <details className="basis-full text-xs text-neutral-600" open={!state.projectNumber}>
                        <summary className="cursor-pointer font-semibold">
                          {state.projectNumber
                            ? "Cambiar proyecto de YouTube"
                            : "Configurar proyecto de YouTube"}
                        </summary>
                        <label className="mt-2 block space-y-2">
                          <span>
                            Importa el JSON del cliente web de Google Cloud dedicado a YouTube. Se guardará
                            cifrado. Dirección de retorno
                          </span>
                          <code className="block break-all">
                            https://app.fisiofitteam.com/api/google/callback
                          </code>
                          <input
                            aria-label="Credenciales del proyecto de YouTube"
                            className="block w-full max-w-full"
                            type="file"
                            accept=".json,application/json"
                            disabled={busy || pending}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) void importClient(file, a);
                            }}
                          />
                        </label>
                      </details>
                    )}
                    {direct && a.connected && (
                      <a
                        className={button}
                        href="https://studio.youtube.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        YouTube Studio <ExternalLink size={14} />
                      </a>
                    )}
                    {direct && a.connected && (
                      <button
                        type="button"
                        className="py-2 text-xs font-semibold text-neutral-600 underline disabled:opacity-50"
                        onClick={() => disconnect(a)}
                        disabled={busy || pending}
                      >
                        Desvincular YouTube
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </section>
      {state && <Timeline rows={state.history} />}
      {(tiktok || manualYoutube) && (
        <div className={"grid items-start gap-3 " + (tiktok && manualYoutube ? "lg:grid-cols-2" : "")}>
          {tiktok}
          {manualYoutube}
        </div>
      )}
    </>
  );
}
