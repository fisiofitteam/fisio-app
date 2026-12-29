"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Pause, Play, Settings2, RefreshCw, Clapperboard } from "lucide-react";
import type { Dashboard } from "@/lib/trial-pilot";
import { voiceDraft, sources, sourceLabels, shift } from "@/lib/trial-schedule";
import { defaultCTA, followsPerThousand, niceDate, madridMinute } from "@/lib/trial-reels";
import { followCaption } from "@/lib/trial-cta";
import { sealAvatarKey } from "@/lib/trial-key";
type Item = Dashboard["jobs"][number];
const api = "/api/fisio/contenido/trial-reels/pilot";
const soft =
  "inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-40";
const main =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#ffdb37] text-[#191918] px-4 py-2.5 text-sm font-semibold hover:bg-[#ffe576] disabled:opacity-50";
const hint = "text-xs leading-relaxed text-neutral-500";
const input = "input mt-1 min-w-0 w-full text-sm";
const label = "block text-xs font-medium text-neutral-600";
const names: Record<string, string> = {
  queued: "En cola",
  rendering: "En montaje",
  ready: "Por revisar",
  approved: "Programado",
  creating: "Preparando envío",
  processing: "Procesando en Instagram",
  blocked: "Revisar conexión",
  sending: "Enviando",
  posted: "Publicado",
  linking: "Vinculando",
  expired: "Horario vencido",
  failed: "Error de montaje",
  uncertain: "Comprobar en Instagram",
  cancelled: "Descartado",
};
const ref = (item: Item) => ({ id: item.trialId, revision: item.revision });
const span = (d: string) => niceDate(d) + " – " + niceDate(shift(d, 6));
const canPick = (j: Item) =>
  j.phase === "ready" && j.error !== voiceDraft && !!j.video && Date.parse(j.due) > Date.now() + 300000;
type Run = (body: Record<string, unknown>) => Promise<boolean>;
function Setup({ data, run }: { data: Dashboard; run: Run }) {
  const [p, set] = useState(data.settings);
  const [topics, write] = useState(p.topics.join(", "));
  const [budget, cost] = useState((p.budget / 100).toFixed(2));
  return (
    <section className="card space-y-4 p-4">
      <h2 className="font-semibold">Producción semanal</h2>
      <p className={hint}>
        El viernes a partir de las 18 h se prepara el lote siguiente. El lunes a las 8 h encontrarás el aviso
        en la app. Hora de Madrid. La aprobación es siempre manual.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={label}>
          Vídeos por semana
          <input
            type="number"
            className={input}
            min="1"
            max="14"
            value={p.count}
            onChange={(e) => set({ ...p, count: +e.target.value })}
          />
        </label>
        <label className={label}>
          Temas prioritarios
          <input className={input} value={topics} onChange={(e) => write(e.target.value)} />
        </label>
        {p.times.map((t, i) => (
          <label className={label} key={i}>
            {i ? "Hora habitual" : "Hora extra en días con dos vídeos"}
            <input
              type="time"
              className={input}
              value={t}
              onChange={(e) => set({ ...p, times: p.times.map((x, k) => (k === i ? e.target.value : x)) })}
            />
          </label>
        ))}
        <label className="col-span-full flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!p.series}
            onChange={(e) =>
              set({ ...p, series: e.target.checked, mix: e.target.checked ? [100, 0, 0, 0] : p.mix })
            }
          />
          Serie animada de FisioFitCross · 35–50 s con una explicación práctica y dos ganchos por pareja
        </label>
        {sources.map((s, i) => (
          <label key={s} className={label}>
            {sourceLabels[s]} (%)
            <input
              className={input}
              type="number"
              min="0"
              max="100"
              disabled={p.series}
              value={p.mix[i]}
              onChange={(e) => set({ ...p, mix: p.mix.map((x, n) => (i === n ? +e.target.value : x)) })}
            />
          </label>
        ))}
        {p.series ? (
          <div className={label}>
            <p className="font-semibold">Objetivo de la serie</p>
            <p>Seguidores por cada 1.000 cuentas alcanzadas a las 72 h.</p>
          </div>
        ) : (
          <label className={label}>
            Consultas para repetir un guion
            <input
              type="number"
              min="1"
              className={input}
              value={p.minLeads}
              onChange={(e) => set({ ...p, minLeads: +e.target.value })}
            />
          </label>
        )}
        <label className={label}>
          Tope mensual de guiones IA (USD)
          <input
            className={input}
            type="number"
            value={budget}
            min="0"
            max="1"
            step="0.01"
            onChange={(e) => cost(e.target.value)}
          />
        </label>
      </div>
      <p className={hint}>
        La mezcla debe sumar 100 %. Si falta una toma, se prepara una animación. Reservamos 0,01 USD por
        encargo de texto, incluso si se usa el banco editorial por un error. Este mes se han reservado{" "}
        {(data.used / 100).toFixed(2)} USD. Con cero se utiliza el banco sin llamar a la IA. HeyGen va aparte.
      </p>
      <button
        className={main}
        disabled={p.mix.reduce((a, b) => a + b, 0) !== 100}
        onClick={() =>
          run({
            op: "settings",
            version: data.version,
            value: {
              ...p,
              topics: topics
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
              budget: Math.round(Number(budget) * 100),
            },
          })
        }
      >
        Guardar para próximos lotes
      </button>
    </section>
  );
}
function Voice({ data, run }: { data: Dashboard; run: Run }) {
  const field = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [accept, confirm] = useState(false);
  const [pending, setPending] = useState(false);
  const connect = async () => {
    const input = field.current;
    if (!input || input.value.trim().length < 12) return setNotice("Introduce una clave de HeyGen válida.");
    setPending(true);
    try {
      const key = await sealAvatarKey(input.value);
      input.value = "";
      await run({ op: "voice", version: data.version, key });
    } catch {
      setNotice("No se pudo cifrar la clave en este navegador.");
    } finally {
      setPending(false);
    }
  };
  return (
    <section id="voz" className="card space-y-3 p-4 text-sm">
      <h2 className="font-semibold">Voz de Ales · Serie animada</h2>
      <p>
        El Mac genera solo la voz. Reutiliza el desarrollo en cada pareja y conserva el cierre. Los borradores
        sin locución se completan al conectar la clave. Solo se programan los vídeos que apruebes.
      </p>
      <p>
        En{" "}
        <a
          className="underline"
          target="_blank"
          rel="noopener noreferrer"
          href="https://platform.heygen.com/api-keys"
        >
          HeyGen API
        </a>{" "}
        crea una clave con <code>account:read</code>, <code>voices:read</code> y <code>voices:write</code>.
        Comprueba el{" "}
        <a
          className="underline"
          target="_blank"
          rel="noopener noreferrer"
          href="https://platform.heygen.com/billing"
        >
          saldo de API
        </a>{" "}
        y desactiva la recarga automática. Tu navegador cifra la clave para el Mac.
      </p>
      {data.voiceConnected && (
        <div className="flex flex-wrap gap-3 items-center">
          <span>Clave cifrada guardada</span>
          <button
            type="button"
            className={soft}
            onClick={() => run({ op: "voice", version: data.version, key: null })}
          >
            Desconectar voz
          </button>
        </div>
      )}
      <input
        type="password"
        ref={field}
        autoComplete="new-password"
        maxLength={300}
        aria-label="Clave de voz de HeyGen"
        placeholder="Clave de voz de HeyGen"
        className={input}
      />
      <label className="flex gap-2">
        <input type="checkbox" checked={accept} onChange={(e) => confirm(e.target.checked)} />
        Autorizo la locución de los lotes con saldo disponible, hasta 5.000 caracteres por semana. Sin
        recargas automáticas.
      </label>
      <button className={main} disabled={!accept || pending} type="button" onClick={connect}>
        {data.voiceConnected ? "Actualizar clave y completar voces" : "Conectar voz y completar vídeos"}
      </button>
      {notice && <p role="alert">{notice}</p>}
    </section>
  );
}
function Avatar({ data, run }: { data: Dashboard; run: Run }) {
  const secret = useRef<HTMLInputElement>(null);
  const pick = data.jobs.filter(
    (j) =>
      j.source === "avatar" &&
      j.phase === "ready" &&
      j.produced !== "avatar" &&
      (!data.avatarTrial || data.avatarTrial === j.trialId),
  );
  const [code, choose] = useState("");
  const [authorization, authorize] = useState("");
  const [error, setError] = useState("");
  const job = pick.find((j) => j.trial.code === code) ?? pick[0];
  const identity = job ? job.trialId + "#" + job.revision : "";
  const confirmed = !!identity && authorization === identity;
  useEffect(() => {
    authorize("");
  }, [identity]);
  async function start() {
    if (!job || !secret.current || !secret.current.value.trim())
      return setError("Introduce la clave de la plataforma de HeyGen.");
    setError("");
    try {
      const key = await sealAvatarKey(secret.current.value);
      secret.current.value = "";
      await run({ op: "avatar", ...ref(job), key, oneVideo: confirmed });
    } catch {
      setError("No se pudo cifrar la clave en este dispositivo.");
    }
  }
  return (
    <div id="avatar" className="card space-y-3 p-4 text-sm">
      <h2 className="font-semibold">Prueba privada de HeyGen · Un único vídeo</h2>
      <p>
        Tu plano gris 03 y tu voz, con Avatar 6 Turbo a 1080p. Solo se utilizará el servicio de pago sin marca
        visible. El resto de propuestas de avatar se montan como animaciones hasta que revises el resultado.
      </p>
      {data.avatarConnected ? (
        <>
          <p>Clave cifrada para el Mac. La prueba está en cola o en proceso.</p>
          <button className={soft} onClick={() => run({ op: "disconnect" })}>
            Retirar clave
          </button>
        </>
      ) : job ? (
        <div className="space-y-3">
          <label className={label}>
            Elegir guion
            <select className={input} value={job.trial.code} onChange={(e) => choose(e.target.value)}>
              {pick.map((j) => (
                <option key={j.trialId} value={j.trial.code}>
                  {j.trial.code} · {j.trial.theme}
                </option>
              ))}
            </select>
          </label>
          <p className="rounded-lg bg-neutral-50 p-3">
            {job.trial.hook} {job.trial.body} {job.trial.cta}
          </p>
          <p>
            En{" "}
            <a
              className="underline"
              target="_blank"
              rel="noopener noreferrer"
              href="https://platform.heygen.com/api-keys"
            >
              HeyGen API
            </a>{" "}
            crea una clave limitada a <code>account:read</code>, <code>avatars:read</code>,{" "}
            <code>videos:read</code> y <code>videos:write</code>. Se cifra en este navegador para el Mac y se
            retira de la app al recibir el resultado. No la envíes por chat.
          </p>
          <input
            type="password"
            ref={secret}
            autoComplete="new-password"
            aria-label="Clave de API de HeyGen"
            placeholder="Clave de API de HeyGen"
            className={input}
            maxLength={300}
          />
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(e) => authorize(e.target.checked ? identity : "")}
            />
            Confirmo un saldo de hasta 5 USD sin recarga automática y autorizo un solo vídeo de pago. La
            prueba sustituirá el montaje animado de esta ficha y quedará pendiente de aprobación.
          </label>
          <button className={main} disabled={!confirmed || !data.enabled} onClick={start}>
            Generar una prueba sin publicar
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      ) : (
        <p className={hint}>
          {data.avatarTrial
            ? "Ya se ha reservado la prueba única. Revisa la ficha de esa semana."
            : "Cuando esté lista una propuesta de avatar sin aprobar podrás elegirla aquí."}
        </p>
      )}
    </div>
  );
}
function Edit({ job, run, close }: { job: Item; run: Run; close: () => void }) {
  const [hook, setHook] = useState(job.trial.hook);
  const [due, time] = useState(madridMinute(job.due));
  const [source, select] = useState(job.source);
  const [body, scenes] = useState(job.trial.scenes.join("\n"));
  const [cta, end] = useState(job.trial.cta);
  const [caption, copy] = useState(job.caption);
  const locked = job.produced === "avatar";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <label className={label}>
          Hora de Madrid
          <input type="datetime-local" value={due} onChange={(e) => time(e.target.value)} className={input} />
        </label>
        <label className={label}>
          Montaje
          <select disabled={locked} className={input} value={source} onChange={(e) => select(e.target.value)}>
            {sources.map((s) => (
              <option key={s} value={s}>
                {sourceLabels[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={label}>
        Gancho
        <textarea
          value={hook}
          disabled={locked}
          rows={2}
          maxLength={220}
          onChange={(e) => setHook(e.target.value)}
          className={input}
        />
      </label>
      <label className={label}>
        {job.trial.scenes.length === 5 && source === "animation"
          ? "Cinco escenas · Una por línea, hasta 180 caracteres cada una"
          : "Una escena por línea · Hasta seis"}
        <textarea
          className={input}
          rows={job.trial.scenes.length === 5 ? 10 : 4}
          value={body}
          disabled={locked}
          onChange={(e) => scenes(e.target.value)}
        />
      </label>
      <label className={label}>
        Cierre
        <textarea
          className={input}
          rows={2}
          maxLength={300}
          value={cta}
          disabled={locked}
          onChange={(e) => end(e.target.value)}
        />
      </label>
      <label className={label}>
        Texto de Instagram
        <textarea
          className={input}
          rows={5}
          value={caption}
          maxLength={2200}
          onChange={(e) => copy(e.target.value)}
        />
      </label>
      <button
        className={soft}
        onClick={() => copy([hook, body.split("\n").join(" "), cta].filter(Boolean).join("\n\n"))}
      >
        Usar el guion como texto
      </button>
      <p className={hint}>
        {locked
          ? "Para conservar el avatar de pago solo puedes editar el horario y el texto de Instagram."
          : "Si cambias el gancho, las escenas, el cierre o el montaje, se generará una versión nueva."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className={main}
          onClick={async () => {
            if (
              await run({
                op: "edit",
                ...ref(job),
                hook,
                due,
                source,
                cta,
                scenes: body
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
                caption,
              })
            )
              close();
          }}
        >
          Guardar cambios
        </button>
        <button className={soft} onClick={close}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
function Card({
  job,
  run,
  toggle,
  checked,
  editing,
  enabled,
  edit,
}: {
  job: Item;
  run: Run;
  toggle: () => void;
  checked: boolean;
  editing: boolean;
  enabled: boolean;
  edit: (open: boolean) => void;
}) {
  const [media, setMedia] = useState("");
  const p = job.phase;
  const rate = followsPerThousand(job.trial);
  const approved = ["approved", "creating", "processing"].includes(p);
  const editable = ["queued", "ready", "expired", "blocked", "failed"].includes(p);
  const badge =
    approved || p === "posted"
      ? "text-emerald-700 bg-emerald-50"
      : p === "ready"
        ? "bg-amber-100 text-amber-900"
        : "bg-neutral-100 text-neutral-600";
  return (
    <article className="card min-w-0 space-y-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input
            aria-label={"Seleccionar " + job.trial.code}
            type="checkbox"
            className="h-4 w-4 accent-amber-500"
            disabled={!enabled || !canPick(job) || editing}
            checked={checked}
            onChange={toggle}
          />
          {niceDate(job.due, true)}
        </label>
        <span className={"rounded-md px-2 py-1 font-semibold " + badge}>{names[p] ?? p}</span>
      </div>
      <div className="flex items-start gap-3">
        <div className="w-[36%] max-w-[190px] shrink-0">
          {job.video ? (
            <video
              aria-label={"Vídeo " + job.trial.code}
              className="aspect-[9/16] w-full rounded-lg bg-black"
              controls
              playsInline
              preload="metadata"
              poster={job.cover ?? undefined}
              src={job.video}
            />
          ) : (
            <div className="flex aspect-[9/16] items-center justify-center rounded-lg bg-[#14171d] text-yellow-300">
              <Clapperboard size={28} />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2 break-words">
          <p className={hint}>
            {job.trial.code} · {job.trial.angle.slice(0, 1)}
          </p>
          <h3 className="text-sm font-bold">{job.trial.theme}</h3>
          <p className="text-sm">{job.trial.hook}</p>
          <p className={hint}>
            {sourceLabels[job.produced || job.source]}
            {job.seconds ? " · " + Math.round(job.seconds) + " s" : ""}
          </p>
          {job.produced && job.source !== job.produced && (
            <p className="text-xs text-amber-700">
              {job.source === "avatar"
                ? "Avatar pendiente de prueba"
                : job.source === "camera"
                  ? "Sin toma de cámara"
                  : "Sin plano compatible"}{" "}
              · Versión animada
            </p>
          )}
          {job.video && (
            <a href={job.video} target="_blank" rel="noreferrer" className="inline-block text-xs underline">
              Ver a tamaño completo
            </a>
          )}
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-xs font-semibold">
          Texto de publicación y motivo de selección
        </summary>
        <p className="my-2 whitespace-pre-wrap break-words text-sm">{job.caption}</p>
        <p className={hint}>{job.reason}</p>
      </details>
      {job.error && <p className="text-sm text-amber-700">{job.error}</p>}
      {p === "ready" && !canPick(job) && (
        <p className={hint}>Elige una hora futura para aprobar esta pieza.</p>
      )}
      {editing ? (
        <Edit job={job} run={run} close={() => edit(false)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {editable && (
            <button
              className={soft}
              onClick={() => {
                if (checked) toggle();
                edit(true);
              }}
            >
              Editar
            </button>
          )}
          {(editable || approved) && (
            <button className={soft} onClick={() => run({ op: "cancel", ...ref(job) })}>
              {approved ? "Retirar aprobación" : "Descartar"}
            </button>
          )}
          {p === "cancelled" && (
            <button className={soft} onClick={() => run({ op: "restore", ...ref(job) })}>
              Recuperar
            </button>
          )}
          {job.produced !== "avatar" && ["failed", "ready"].includes(p) && (
            <button
              className={soft}
              onClick={() => {
                if (confirm("¿Volver a montar el vídeo? Quedará pendiente de revisión."))
                  run({ op: "render", ...ref(job) });
              }}
            >
              Volver a montar
            </button>
          )}
          {p === "blocked" && (
            <button className={soft} onClick={() => run({ op: "restore", ...ref(job) })}>
              Volver a revisión
            </button>
          )}
          {p === "uncertain" && (
            <>
              <input
                aria-label="ID del reel ya publicado"
                placeholder="ID del reel publicado"
                className={input}
                value={media}
                onChange={(e) => setMedia(e.target.value)}
              />
              <button className={soft} onClick={() => run({ op: "resolve", media, ...ref(job) })}>
                Vincular sin volver a publicar
              </button>
            </>
          )}
          {p === "posted" && (
            <a
              className={soft}
              href={"/fisio/contenido/trial-reels#resultado-" + encodeURIComponent(job.trial.code)}
            >
              {rate == null
                ? "Revisar resultados"
                : rate.toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " seguidores / 1.000 · 72 h"}
            </a>
          )}
        </div>
      )}
    </article>
  );
}
export function TrialPilotPanel({ initial }: { initial: Dashboard }) {
  const [data, setData] = useState(initial);
  const [panel, setPanel] = useState<"settings" | "voice" | "avatar" | null>(null);
  useEffect(() => {
    if (window.location.hash === "#voz") setPanel("voice");
    if (window.location.hash === "#avatar") setPanel("avatar");
  }, []);
  useEffect(() => {
    if (panel === "voice") document.getElementById("voz")?.scrollIntoView({ block: "start" });
    if (panel === "avatar") document.getElementById("avatar")?.scrollIntoView({ block: "start" });
  }, [panel]);
  const [busy, working] = useState(false);
  const [message, tell] = useState("");
  const [warning, warn] = useState("");
  const [meta, check] = useState<{ ok: boolean; message: string } | null>(null);
  const [pairs, groupPairs] = useState(true);
  const [selection, choose] = useState<string[]>([]);
  const [review, showReview] = useState(false);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) reviewTitle.current?.focus({ preventScroll: true });
  }, [review]);
  const serial = useRef(0);
  const week = data.active?.monday;
  const [forms, setForms] = useState<string[]>([]);
  const editing = (j: Item) => forms.includes(j.trialId + "#" + j.revision);
  const active = data.jobs.filter((j) => canPick(j) && !editing(j));
  const drafts =
    data.enabled || data.active?.state !== "ready"
      ? []
      : data.jobs.filter((j) => !editing(j) && followCaption(j, j.trial, data.avatarTrial, Date.now()));
  const selected = active.filter((j) => selection.includes(j.trialId + "#" + j.revision));
  const displayJobs = pairs
    ? [...data.jobs].sort(
        (a, b) =>
          (a.trial.batch || a.trialId).localeCompare(b.trial.batch || b.trialId, "es", { numeric: true }) ||
          a.trial.angle.localeCompare(b.trial.angle, "es"),
      )
    : data.jobs;
  const queued = data.jobs.filter((j) => ["queued", "rendering"].includes(j.phase)).length;
  const scheduled = data.jobs.filter((j) =>
    ["approved", "processing", "creating", "sending"].includes(j.phase),
  ).length;
  const delivered = data.jobs.filter((j) => j.phase === "posted").length;
  const id = (j: Item) => j.trialId + "#" + j.revision;
  async function refresh(monday = week) {
    const n = ++serial.current;
    const r = await fetch(api + "?week=" + (monday || ""), { cache: "no-store" });
    if (!r.ok || r.redirected) throw new Error("No hemos podido actualizar el lote. Comprueba tu sesión.");
    const d: Dashboard = await r.json();
    if (serial.current === n) setData(d);
  }
  useEffect(() => {
    if (busy || review) return;
    const handle = setInterval(
      () => {
        if (!document.hidden)
          refresh(week).catch(() => warn("Sin conexión. Actualiza la semana antes de aprobar."));
      },
      queued || data.active?.state === "planning" ? 14000 : 60000,
    );
    return () => clearInterval(handle);
  }, [week, queued, review, busy, data.active?.state]);
  async function run(body: Record<string, unknown>) {
    if (busy) return false;
    serial.current++;
    working(true);
    tell("");
    warn("");
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json().catch(() => null);
      if (!r.ok || !result)
        throw new Error(result?.error || "La sesión ha caducado o se interrumpió la conexión.");
      if (body.op === "meta") {
        check(result);
        return true;
      }
      if (body.op === "settings") setPanel(null);
      choose([]);
      showReview(false);
      tell(result.message);
      await refresh(result.monday || week);
      return true;
    } catch (e) {
      warn(e instanceof Error ? e.message : "Revisa la conexión.");
      return false;
    } finally {
      working(false);
    }
  }
  const last = data.beat ? niceDate(data.beat, true) : "Pendiente de conexión";
  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <a
            className="mb-1 inline-flex items-center gap-1 text-xs text-neutral-500"
            href="/fisio/contenido/trial-reels"
          >
            <ArrowLeft size={13} />
            Trial Reels
          </a>
          <h1 className="text-2xl font-bold tracking-tight">Piloto automático</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.settings.series && (
            <button
              className={data.voiceConnected ? soft : main}
              disabled={busy}
              onClick={() => setPanel(panel === "voice" ? null : "voice")}
            >
              Voz de Ales · {data.voiceConnected ? "Ajustes" : "Conectar"}
            </button>
          )}
          <button
            className={soft}
            disabled={busy}
            onClick={() => setPanel(panel === "avatar" ? null : "avatar")}
          >
            HeyGen · {data.avatarConnected ? "En proceso" : "Prueba"}
          </button>
          <button
            className={soft}
            disabled={busy}
            onClick={() => setPanel(panel === "settings" ? null : "settings")}
          >
            <Settings2 size={15} />
            Ajustes
          </button>
          <button
            className={soft}
            disabled={busy}
            onClick={() => {
              if (
                !data.enabled ||
                confirm(
                  "¿Pausar el piloto y retirar todas las programaciones pendientes? Un envío ya iniciado puede terminar.",
                )
              )
                run({
                  op: "settings",
                  version: data.version,
                  value: { ...data.settings, enabled: !data.enabled },
                });
            }}
          >
            {data.enabled ? <Pause size={15} /> : <Play size={15} />}
            {data.enabled ? "Pausar" : "Reanudar"}
          </button>
        </div>
      </div>
      <section className="rounded-2xl bg-[#14171d] p-5 text-slate-100">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#ffdb37]">
              {data.enabled ? "Producción activa · Aprobación manual" : "En pausa"} · @fisiofitcross
            </p>
            <h2 className="text-lg font-semibold">
              {data.active ? span(data.active.monday) : "Tu primera semana"}
            </h2>
            <p className="text-sm text-slate-300">
              {data.active?.summary ||
                "El Mac prepara los vídeos de la semana. La app solo publica los que apruebas."}
            </p>
          </div>
          <div className="grid grid-cols-4 gap-3 sm:gap-6">
            {[
              [queued, "En cola"],
              [data.jobs.filter((j) => j.phase === "ready").length, "Revisar"],
              [scheduled, "En agenda"],
              [delivered, "Publicados"],
            ].map(([n, k]) => (
              <div key={k}>
                <p className="text-2xl font-semibold">{n}</p>
                <p className="text-xs text-slate-300">{k}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-300">
          Mac · {last}　 Próximos lotes · {data.settings.count} por semana　 Solo modo Prueba · Sin promoción
          al feed ni gasto en anuncios
        </p>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        {data.weeks.length > 0 && (
          <select
            aria-label="Semana"
            value={week}
            className="input max-w-full text-sm"
            disabled={busy}
            onChange={(e) => {
              choose([]);
              setPanel(null);
              setForms([]);
              refresh(e.target.value).catch(() => warn("No se pudo cargar la semana."));
            }}
          >
            {data.weeks.map((w) => (
              <option key={w.monday} value={w.monday}>
                {span(w.monday)}
              </option>
            ))}
          </select>
        )}
        <button
          className={soft}
          disabled={busy}
          onClick={() => {
            warn("");
            refresh().catch(() => warn("No se pudo cargar la semana."));
          }}
        >
          <RefreshCw size={14} />
          Actualizar
        </button>
        {!data.weeks.some((w) => w.monday === data.next && w.state !== "failed") && (
          <button className={main} disabled={!data.enabled || busy} onClick={() => run({ op: "prepare" })}>
            Preparar próxima semana
          </button>
        )}
        <button className={soft} disabled={busy} onClick={() => run({ op: "meta" })}>
          Verificar Instagram
        </button>
      </div>
      {meta && (
        <p
          role="status"
          className={
            "rounded-xl p-3 text-sm " +
            (meta.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")
          }
        >
          {meta.message}
        </p>
      )}
      {data.workerError && <p className="text-sm text-amber-700">{data.workerError}</p>}
      {(busy || warning || message) && (
        <p
          role={warning ? "alert" : "status"}
          className={
            "rounded-lg p-3 text-sm shadow " +
            (warning ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700")
          }
        >
          {busy ? "Comprobando…" : warning || message}
        </p>
      )}
      <fieldset className="min-w-0 space-y-4" disabled={busy || review}>
        {panel === "voice" && data.settings.series && <Voice key={data.version} data={data} run={run} />}
        {data.jobs.some((j) => j.error === voiceDraft) && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Los borradores visuales se pueden ver ahora y quedan fuera de la programación hasta tener la
            locución.{" "}
            <button className="font-semibold underline" onClick={() => setPanel("voice")}>
              Revisar voz
            </button>
          </p>
        )}
        {panel === "settings" && <Setup data={data} key={data.version} run={run} />}
        {panel === "avatar" && (
          <Avatar data={{ ...data, jobs: data.jobs.filter((j) => !editing(j)) }} run={run} />
        )}
        {data.active?.state === "planning" && (
          <p className="card p-5">Preparando los guiones. El lote se actualizará solo.</p>
        )}
        {drafts.length > 0 && (
          <section className="card space-y-2 p-4 text-sm">
            <p className="font-semibold">Nuevo cierre para el vídeo y el texto de Instagram</p>
            <p>“{defaultCTA}”</p>
            <p className={hint}>
              Se retirarán los montajes de estas fichas sin borrar los archivos. Los borradores quedarán en
              cola para volver a montarlos y revisarlos. El piloto seguirá en pausa.
            </p>
            <button
              className={soft}
              onClick={() =>
                run({
                  op: "follow",
                  monday: week,
                  items: drafts.map((j) => ({ ...ref(j), trialVersion: j.trialVersion })),
                })
              }
            >
              Aplicar «Sígueme» a {drafts.length} {drafts.length === 1 ? "borrador" : "borradores"}
            </button>
          </section>
        )}
        {data.jobs.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-amber-500"
                  disabled={!active.length || !data.enabled}
                  checked={active.length > 0 && selected.length === active.length}
                  onChange={(e) => choose(e.target.checked ? active.map(id) : [])}
                />
                Seleccionar disponibles ({active.length})
              </label>
              <span className={hint}>Hora de Madrid · Revisa imagen, texto y audio antes de programar</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-sm" id="lote">
              <h2 className="font-semibold">{pairs ? "Comparar ganchos A y B" : "Orden de publicación"}</h2>
              <button type="button" className={soft} onClick={() => groupPairs(!pairs)}>
                {pairs ? "Ordenar por fecha" : "Agrupar por guion"}
              </button>
            </div>
            <div
              className="grid min-w-0 grid-cols-1 items-start gap-3 lg:grid-cols-2"
              onPlayCapture={(event) => {
                for (const media of event.currentTarget.querySelectorAll("video")) {
                  if (media !== event.target && !media.paused) media.pause();
                }
              }}
            >
              {displayJobs.map((j) => (
                <Card
                  key={id(j)}
                  job={j}
                  enabled={data.enabled}
                  editing={editing(j)}
                  edit={(open) =>
                    setForms((old) => (open ? [...old, id(j)] : old.filter((x) => x !== id(j))))
                  }
                  run={run}
                  checked={selected.includes(j)}
                  toggle={() =>
                    choose((old) => (old.includes(id(j)) ? old.filter((i) => i !== id(j)) : [...old, id(j)]))
                  }
                />
              ))}
            </div>
            <details className="card p-4 text-sm">
              <summary className="cursor-pointer font-semibold">
                Cómo se comparan los ganchos y se miden las consultas
              </summary>
              {data.settings.series && (
                <p className="mt-3">
                  La serie compara seguidores por cada 1.000 cuentas alcanzadas cuando ambas versiones cumplen
                  72 h. Si Instagram omite los seguidores, puedes anotarlos en «Revisar resultados». Mientras
                  falten, los guardados y compartidos por mil sirven de orientación.{" "}
                  <a className="font-semibold underline" href="/fisio/contenido/trial-reels#comparar">
                    Comparar resultados
                  </a>
                </p>
              )}
              <p className="mt-3 font-medium">
                Zapp ·{" "}
                {data.zappAt
                  ? "Última actualización " + niceDate(data.zappAt, true)
                  : "Pendiente de sincronización"}
                {data.zappWarning ? " · Revisa la conexión" : ""}
              </p>
              <p className="mt-3">
                Cuando alguien te envíe el reel por privado, usa en Zapp su etiqueta de origen, por ejemplo{" "}
                <b>TRIAL:{data.jobs[0].trial.code}</b>. El piloto cruza la conversación de Instagram con su
                interés y su ficha de ventas. Si hay varias fuentes posibles o falta el vínculo, deja el dato
                pendiente.
              </p>
              <p className="mt-2">
                Instagram se revisa a las 24 horas, 72 horas y 7 días. Las consultas y llamadas se comprueban
                a los 7 y 21 días, respectivamente. Los campos que rellenes a mano se mantienen. Puedes verlos
                en Trial Reels → Resultados.
              </p>
            </details>
          </>
        )}
      </fieldset>
      {data.jobs.length > 0 && (
        <div className="card sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 p-3 shadow-lg">
          <p className="text-sm">
            {selected.length} de {data.jobs.length} seleccionados
          </p>
          <button
            className={main}
            disabled={!selected.length || busy || !data.enabled}
            onClick={() => {
              warn("");
              showReview(true);
            }}
          >
            Revisar y aprobar ({selected.length})
          </button>
        </div>
      )}
      {review && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar programación"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) showReview(false);
            if (e.key === "Tab") {
              const nodes = e.currentTarget.querySelectorAll("button");
              const first = nodes[0],
                last = nodes[nodes.length - 1];
              if (e.shiftKey && (e.target === first || e.target === reviewTitle.current)) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && e.target === last) {
                e.preventDefault();
                first.focus();
              }
            }
          }}
        >
          <div className="card max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto p-5">
            <h2 ref={reviewTitle} tabIndex={-1} className="text-lg font-bold">
              Programar {selected.length} Trial Reel{selected.length === 1 ? "" : "s"}
            </h2>
            <p className="text-sm">
              Se enviarán automáticamente a <b>@fisiofitcross</b> en estos horarios de Madrid. Se publicarán
              como prueba para no seguidores. Compartir con todos queda en tus manos.
            </p>
            <div className="divide-y divide-neutral-200">
              {selected.map((j) => (
                <div key={j.trialId} className="py-2 text-sm">
                  <b>
                    {niceDate(j.due, true)} · {j.trial.code}
                  </b>
                  <p>{j.trial.hook}</p>
                </div>
              ))}
            </div>
            {warning && (
              <p role="alert" className="text-sm text-red-600">
                {warning}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button className={soft} disabled={busy} onClick={() => showReview(false)}>
                Volver
              </button>
              <button
                className={main}
                disabled={busy || !selected.length}
                onClick={() =>
                  run({ op: "approve", confirm: "fisiofitcross", monday: week, items: selected.map(ref) })
                }
              >
                <Check size={16} />
                {busy ? "Comprobando…" : "Aprobar y programar " + selected.length}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
