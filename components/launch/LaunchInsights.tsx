"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  LockKeyhole,
  RefreshCw,
  Search,
} from "lucide-react";
import { formatDate } from "@/lib/launch/contracts";
import {
  defaultReading,
  fields,
  movements,
  PAGE_SIZE,
  type ReadingFilter,
  type LaunchMetrics,
} from "@/lib/launch/metrics";
import { launchRequest } from "./request";

const primary = "btn btn-accent dark:!text-neutral-950";
const secondary = "btn btn-ghost disabled:opacity-50";
const note = "text-sm text-neutral-600";
const percent = (n: number, d: number) =>
  d
    ? ((100 * n) / d).toLocaleString("es-ES", { maximumFractionDigits: 1 }) +
      " %"
    : "—";

function KPI({
  title,
  value,
  detail,
}: {
  title: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="card flex min-w-0 flex-col justify-between gap-2">
      <dt className={note}>{title}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">
        {value}
        <span className="mt-1 block text-xs font-normal tracking-normal text-neutral-600">
          {detail}
        </span>
      </dd>
    </div>
  );
}
function Bar({ n, d }: { n: number; d: number }) {
  return (
    <div
      aria-hidden
      className="h-1.5 overflow-hidden rounded-full bg-neutral-100"
    >
      <div
        className="h-full rounded-full bg-amber-400"
        style={{ width: (d ? (100 * n) / d : 0) + "%" }}
      />
    </div>
  );
}

function Summary({
  data: m,
  onClass,
}: {
  data: LaunchMetrics;
  onClass: () => void;
}) {
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KPI
          title="Visitas a la landing"
          value={m.views}
          detail="Incluye las visitas repetidas"
        />
        <KPI
          title="Visitantes estimados"
          value={m.visitors}
          detail="Primera visita por navegador"
        />
        <KPI
          title="Inscritos desde la landing"
          value={m.landing}
          detail={m.total + " inscritos en total en el reto"}
        />
        <KPI
          title="Opt-in de la landing"
          value={
            m.visitors && m.landing <= m.visitors
              ? percent(m.landing, m.visitors)
              : "—"
          }
          detail={
            !m.visitors
              ? "Aún sin visitantes registrados"
              : m.landing > m.visitors
                ? "Hay más altas que visitantes estimados"
                : m.landing +
                  " altas de " +
                  m.visitors +
                  " visitantes estimados"
          }
        />
      </dl>
      <details className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <summary className="cursor-pointer font-medium">
          ¿Cómo se calcula el opt-in?
        </summary>
        <p className="mt-2">
          Dividimos las inscripciones realizadas desde la landing entre sus
          visitantes estimados. Solo contamos las visitas con el registro
          abierto. Excluimos las vistas previas, al equipo con sesión y a
          quienes ya han entrado con su inscripción.
        </p>
        <p className="mt-2">
          Si alguien entra tres veces desde el mismo navegador, suma tres
          visitas y un visitante. Cambiar de navegador, bloquear o borrar las
          cookies puede hacer que cuente más de una vez. Varias personas que
          compartan navegador pueden contar como una.
        </p>
      </details>
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">
            Después del registro · {m.total}{" "}
            {m.total === 1 ? "inscrito" : "inscritos"}
          </h3>
          <button
            className={secondary + " inline-flex items-center gap-2"}
            onClick={onClass}
          >
            Ver respuestas <ArrowRight size={15} />
          </button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["Clics únicos en WhatsApp", m.whatsapp],
              ["Bienvenida completada", m.welcome],
              ["Alguna actividad iniciada", m.started],
              ["Las tres completadas", m.allDone],
            ] as const
          ).map(([label, n]) => (
            <div className="space-y-2" key={label}>
              <p className={note}>{label}</p>
              <div className="flex items-baseline justify-between gap-3 tabular-nums">
                <span className="text-xl font-semibold">{n}</span>
                <span className="text-sm">{percent(n, m.total)}</span>
              </div>
              <Bar n={n} d={m.total} />
            </div>
          ))}
        </div>
        <p className="text-xs text-neutral-600">
          Porcentajes sobre todos los inscritos. Cada persona cuenta una vez por
          acción. WhatsApp no confirma si se unió al grupo.
        </p>
      </section>
      <section className="card space-y-4">
        <h3 className="text-lg font-semibold">Participación por actividad</h3>
        <div className="divide-y divide-neutral-200">
          {m.activities.map((a, i) => (
            <div
              key={a.id}
              className="grid items-center gap-3 py-4 xl:grid-cols-[1.4fr_2fr]"
            >
              <div>
                <p className="text-xs text-neutral-600">
                  {formatDate(a.date)} · Actividad {i + 1}
                </p>
                <h4 className="mt-1 font-semibold">{a.title}</h4>
              </div>
              {a.locked ? (
                <p className="flex items-center gap-2 text-sm text-neutral-600">
                  <LockKeyhole size={15} />
                  Pendiente de apertura
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(
                      [
                        ["Sin empezar", m.total - a.started],
                        ["Iniciaron", a.started],
                        ["En curso", a.started - a.completed],
                        ["Terminaron", a.completed],
                      ] as const
                    ).map(([label, n]) => (
                      <div key={label} className="text-sm tabular-nums">
                        <p className="text-xs text-neutral-600">{label}</p>
                        <b className="mr-1">{n}</b>
                        <span className="text-xs text-neutral-600">
                          {percent(n, m.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <Bar n={a.completed} d={m.total} />
                  {!!a.started && (
                    <p className="text-xs text-neutral-600">
                      El {percent(a.completed, a.started)} de quienes empezaron
                      terminó la actividad.
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-neutral-600">
          Una actividad se inicia al guardar la primera respuesta. «Iniciaron»
          incluye a quienes siguen en curso y a quienes terminaron. La barra
          indica el porcentaje de inscritos que terminó.
        </p>
      </section>
    </div>
  );
}
type Stats = LaunchMetrics["activities"][number]["questions"][number];
function Ranking({ q, limit }: { q: Stats; limit?: number }) {
  if (!q.answered) return <p className={note}>Aún sin respuestas completas.</p>;
  return (
    <ul className="space-y-3">
      {q.options
        .filter((o) => !limit || o.count > 0)
        .slice(0, limit)
        .map((o) => (
          <li key={o.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{o.label}</span>
              <span className="whitespace-nowrap tabular-nums">
                <b>{o.count}</b> · {percent(o.count, q.answered)}
              </span>
            </div>
            <Bar n={o.count} d={q.answered} />
          </li>
        ))}
    </ul>
  );
}
function Classroom({
  data: m,
  filter: f,
  update,
  busy,
}: {
  data: LaunchMetrics;
  filter: ReadingFilter;
  update: (p: Partial<ReadingFilter>) => void;
  busy: boolean;
}) {
  const [query, setQuery] = useState(f.search);
  const reading = useRef<HTMLElement>(null);
  const r = m.reading!;
  const questions = m.activities.flatMap((a) => a.questions);
  const jump = (field: string) => {
    update({ field, topic: "", search: "" });
    setQuery("");
    reading.current?.scrollIntoView({ block: "start" });
  };
  return (
    <div className="space-y-5">
      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="font-semibold">
            {f.movement ? f.movement : "Todos los movimientos"} · {m.group}{" "}
            {m.group === 1 ? "persona" : "personas"}
          </h3>
          <p className={note + " mt-1"}>
            Se incluyen personas con al menos una actividad completada. Cada
            pregunta usa su propia base de respuestas. En las de selección
            múltiple los porcentajes pueden sumar más del 100 %.
          </p>
          {f.movement && (
            <p className="mt-1 text-xs text-neutral-600">
              Solo se incluye a quienes eligieron este movimiento y completaron
              la primera actividad.
            </p>
          )}
        </div>
        <label className="w-full text-sm sm:w-56">
          Filtrar por movimiento
          <span className="relative mt-1 block">
            <select
              className="input block appearance-none bg-white pr-9"
              value={f.movement}
              onChange={(e) => {
                update({ movement: e.target.value, topic: "", search: "" });
                setQuery("");
              }}
            >
              <option value="">Todos los movimientos</option>
              {movements.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              size={16}
            />
          </span>
        </label>
      </section>
      <div className="grid gap-3 xl:grid-cols-3">
        {[
          [
            f.movement ? "training" : "movement",
            f.movement ? "Cómo entrenan" : "Qué quieren recuperar",
          ],
          ["obstacles", "Qué les frena"],
          ["miss", "Qué les fastidia al adaptar"],
        ].map(([key, title]) => {
          const q = questions.find((q) => q.id === key)!;
          return (
            <section className="card space-y-3" key={key}>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <span className="text-xs text-neutral-600">
                  {q.answered} respuestas{q.multi ? " · Opción múltiple" : ""}
                </span>
              </div>
              <Ranking q={q} limit={3} />
            </section>
          );
        })}
      </div>
      <section className="card scroll-mt-4 space-y-4" ref={reading}>
        <div>
          <h3 className="text-lg font-semibold">
            Preguntas y respuestas abiertas
          </h3>
          <p className={note}>
            Solo para el equipo autorizado. Evita proyectar los textos en
            directo porque pueden incluir información personal.
          </p>
        </div>
        <div className="grid items-end gap-3 md:grid-cols-2">
          <label className="min-w-0 text-sm">
            Qué quieres leer
            <span className="relative mt-1 block">
              <select
                className="input block appearance-none bg-white pr-9"
                value={f.field}
                onChange={(e) => jump(e.target.value)}
              >
                <option value="classQuestion">Preguntas para el jueves</option>
                {fields
                  .filter((field) => field.id !== "classQuestion")
                  .map((field) => (
                    <option value={field.id} key={field.id}>
                      {field.label}
                    </option>
                  ))}
              </select>
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                size={16}
              />
            </span>
          </label>
          <form
            className="flex min-w-0 items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              update({ search: query.trim() });
            }}
          >
            <label className="min-w-0 flex-1 text-sm">
              Buscar en las respuestas
              <input
                type="search"
                maxLength={100}
                className="input mt-1"
                placeholder="Ej. kipping"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              className={secondary + " inline-flex items-center gap-1"}
              disabled={busy}
            >
              <Search size={16} /> Buscar
            </button>
          </form>
        </div>
        {f.field === "classQuestion" && (r.topics.length > 0 || f.topic) && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Temas que se repiten</h4>
            <div className="flex flex-wrap gap-2">
              {[{ label: "", count: r.total }, ...r.topics].map((t) => (
                <button
                  key={t.label}
                  aria-pressed={f.topic === t.label}
                  className={f.topic === t.label ? primary : secondary}
                  onClick={() => update({ topic: t.label })}
                >
                  {t.label || "Todos"} · {t.count}
                </button>
              ))}
            </div>
            <p className="text-xs text-neutral-600">
              Temas orientativos por palabras clave antes de la búsqueda. Una
              pregunta puede aparecer en varios temas.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={note} aria-live="polite">
            {r.matched} de {r.total} respuestas
            {f.search ? " para «" + f.search + "»" : ""}
          </p>
          {(f.search || f.topic) && (
            <button
              className="text-sm underline"
              onClick={() => {
                setQuery("");
                update({ search: "", topic: "" });
              }}
            >
              Limpiar búsqueda y tema
            </button>
          )}
        </div>
        {r.items.length ? (
          <ol className="divide-y divide-neutral-200">
            {r.items.map((text, i) => (
              <li className="flex gap-3 py-3 text-sm leading-6" key={i}>
                <span className="tabular-nums text-neutral-500">
                  {r.page * PAGE_SIZE + i + 1}.
                </span>
                <p className="min-w-0 whitespace-pre-wrap break-words">
                  {text}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-600">
            {r.total
              ? "Prueba con otro tema o cambia la búsqueda."
              : f.field === "classQuestion" && m.activities[2].locked
                ? "Las preguntas aparecerán al completar la tercera actividad, a partir del 13 de enero."
                : "Aún no hay respuestas completas para esta selección."}
          </p>
        )}
        {r.matched > PAGE_SIZE && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              className={secondary}
              disabled={busy || !r.page}
              onClick={() => update({ page: r.page - 1 })}
            >
              Anterior
            </button>
            <span className="text-sm">
              {r.page + 1} / {Math.ceil(r.matched / PAGE_SIZE)}
            </span>
            <button
              className={secondary}
              disabled={busy || (r.page + 1) * PAGE_SIZE >= r.matched}
              onClick={() => update({ page: r.page + 1 })}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          Todas las respuestas por actividad
        </h3>
        {m.activities.map((a) => (
          <details key={a.id} className="card">
            <summary className="cursor-pointer font-semibold">
              {a.title}{" "}
              <span className="ml-1 text-sm font-normal text-neutral-600">
                · {a.submissions} completadas
              </span>
            </summary>
            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              {a.questions.map((q) => (
                <section
                  key={q.id}
                  className="space-y-3 border-t border-neutral-200 pt-4"
                >
                  <h4 className="font-medium">{q.title}</h4>
                  <p className={note}>
                    {q.answered} respuestas{q.multi ? " · Opción múltiple" : ""}
                  </p>
                  {!!q.options.length && <Ranking q={q} />}
                  {fields.some(
                    (field) => field.id === q.id || field.id === q.id + "Other",
                  ) && (
                    <button
                      className={secondary}
                      onClick={() =>
                        jump(q.options.length ? q.id + "Other" : q.id)
                      }
                    >
                      {q.options.length
                        ? "Leer otras respuestas"
                        : "Leer respuestas"}
                    </button>
                  )}
                </section>
              ))}
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}

export function LaunchInsights({
  classroom,
  onClass,
}: {
  classroom: boolean;
  onClass: () => void;
}) {
  const [filter, setFilter] = useState(defaultReading);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<LaunchMetrics | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let current = true;
    setBusy(true);
    setError("");
    launchRequest(
      "/api/launch-admin/metrics",
      classroom ? { reading: filter } : {},
    )
      .then((m) => {
        if (current) setData(m);
      })
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [filter, revision, classroom]);
  return (
    <div className="space-y-4" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {classroom
            ? "Preparar la clase del jueves"
            : "Captación y participación"}
        </h2>
        <div className="flex items-center gap-3">
          {data && !error && (
            <span className="text-xs text-neutral-600">
              Actualizado a las{" "}
              {new Date(data.updatedAt).toLocaleTimeString("es-ES", {
                timeZone: "Europe/Madrid",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
          <button
            className={secondary + " inline-flex items-center gap-1.5"}
            disabled={busy}
            onClick={() => setRevision((r) => r + 1)}
          >
            <RefreshCw size={14} />
            {busy ? "Cargando…" : "Actualizar"}
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="card text-sm text-red-700">
          {error}
        </p>
      ) : (
        data && (
          <div className={busy ? "opacity-50" : ""}>
            {classroom ? (
              <Classroom
                data={data}
                busy={busy}
                filter={filter}
                update={(patch) =>
                  setFilter((old) => ({ ...old, page: 0, ...patch }))
                }
              />
            ) : (
              <Summary data={data} onClass={onClass} />
            )}
          </div>
        )
      )}
    </div>
  );
}
