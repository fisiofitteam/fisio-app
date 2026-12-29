"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BarChart3, Clapperboard, Copy, Plus, Save, Sparkles, Video, ArrowLeft } from "lucide-react";
import {
  trialFormats,
  trialKinds,
  trialSteps,
  trialDecisions,
  blankTrial,
  aggregate,
  alternative,
  asVariant,
  dueAt,
  followsPerThousand,
  fromMadrid,
  localDay,
  madridMinute,
  metrics,
  nextCut,
  niceDate,
  rates,
  ratio,
  suggestion,
  windows,
  type Trial,
  type Variant,
  type Idea,
  type Measure,
} from "@/lib/trial-reels";
import { trialComparisons } from "@/lib/trial-learning";
const Motion = dynamic(() => import("./TrialMotion"), {
  ssr: false,
  loading: () => <p className="p-6">Preparando el vídeo…</p>,
});
const api = "/api/fisio/contenido/trial-reels";
const input = "input w-full min-w-0 text-sm";
const soft =
  "inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#ffdb37] text-[#191918] px-4 py-2 text-sm font-semibold hover:bg-[#ffe576] disabled:opacity-50";
const muted = "text-xs leading-relaxed text-neutral-500";
const label = "block min-w-0 space-y-1 text-xs font-medium text-neutral-600";
const nf = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const fmt = (n: number | null | undefined) => (n == null ? "—" : nf.format(n));
const dayOf = (t: Variant) => (t.published ? localDay(new Date(t.published)) : t.planned);
const tabs = ["Guion", "Ganchos", "Vídeo", "Resultados"] as const;
type Tab = (typeof tabs)[number];
function PickOne<T extends string>({
  name,
  options,
  value,
  change,
}: {
  name: string;
  options: readonly T[];
  value: T;
  change: (v: T) => void;
}) {
  return (
    <label className={label}>
      <span>{name}</span>
      <select className={input} value={value} onChange={(e) => change(e.target.value as T)}>
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
}
async function send(payload: unknown, url = api) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (r.redirected)
    throw new Error("La sesión ha caducado. Abre otra pestaña para iniciar sesión antes de guardar.");
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error || "No se pudo completar la operación. Revisa la conexión.");
  return j;
}
function Comparison({ rows, open }: { rows: Trial[]; open: (r: Trial) => void }) {
  const [metric, sort] = useState<"followRate" | "leads" | "hourly" | "visits" | Measure>("followRate");
  const [batch, setBatch] = useState("");
  const [period, periodSet] = useState("all");
  const batches = new Map<string, string>();
  const shared = new Set<string>();
  for (const r of rows) {
    if (batches.has(r.batch)) shared.add(r.batch);
    batches.set(r.batch, r.theme);
  }
  const choices = Array.from(batches.entries()).filter(([k]) => shared.has(k));
  const first = period === "all" ? "" : localDay(new Date(Date.now() - (Number(period) - 1) * 86400000));
  const score = (r: Trial) =>
    (metric === "followRate"
      ? followsPerThousand(r)
      : metric === "leads" || metric === "hourly" || metric === "visits"
        ? rates(r)[metric]
        : r.m[metric]) ?? -1;
  const early = !["leads", "hourly", "visits"].includes(metric);
  const list = rows
    .filter(
      (r) =>
        r.status !== "Archivado" &&
        (!first || (r.published && dayOf(r) >= first)) &&
        (!batch || r.batch === batch),
    )
    .sort((a, b) => score(b) - score(a));
  const published = list.filter((r) => r.status === "Publicado");
  const now = Date.now();
  const measured = published.filter((r) => dueAt(r.published, 72) <= now && followsPerThousand(r) != null);
  const followers = measured.reduce((n, r) => n + (r.m.follows ?? 0), 0);
  const reach72 = measured.reduce((n, r) => n + (r.m.reach72 ?? 0), 0);
  const comparisons = new Map(trialComparisons(rows, now).map((c) => [c.winner.id, c]));
  const groups = [
    ...trialKinds.map((k) => ({ name: k, items: published.filter((r) => r.kind === k) })),
    { name: "Total", items: published },
  ].filter((g) => g.items.some((t) => !t.repeat));
  const total = aggregate(published);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Qué merece otra prueba</h2>
          <p className={muted}>
            {early
              ? "A las 72 h comparamos cuántos seguidores consigue cada reel por cada 1.000 cuentas alcanzadas. Si falta la cifra de seguidores, los guardados y compartidos por mil sirven de orientación."
              : "Compara las mismas ventanas desde la publicación de cada reel."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={label}>
            Grupo
            <select
              className={input + " max-w-[215px]"}
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
            >
              <option value="">Todas las pruebas</option>
              {choices.map(([id, text]) => (
                <option key={id} value={id}>
                  {text} · {id.slice(-5)}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Publicación
            <select className={input} value={period} onChange={(e) => periodSet(e.target.value)}>
              <option value="all">Todo el histórico</option>
              <option value="1">Hoy</option>
              <option value="10">Últimos 10 días</option>
              <option value="30">Últimos 30 días</option>
            </select>
          </label>
          <label className={label}>
            Ordenar por
            <select className={input} value={metric} onChange={(e) => sort(e.target.value as typeof metric)}>
              <option value="followRate">Seguidores / 1.000 · 72 h</option>
              <option value="follows">Nuevos seguidores · 72 h</option>
              <option value="reach72">Alcance · 72 h</option>
              <option value="leads">Consultas / 1.000</option>
              <option value="visits">Visitas / 1.000</option>
              <option value="hourly">Consultas / hora</option>
              <option value="views">Visualizaciones · 24 h</option>
              <option value="retention">Retención · 24 h</option>
              <option value="seconds">Tiempo medio · 72 h</option>
              <option value="shares">Compartidos · 72 h</option>
              <option value="saves">Guardados · 72 h</option>
              <option value="reach">Alcance · 7 días</option>
              <option value="cold">No seguidores · 7 días</option>
            </select>
          </label>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(early
          ? [
              ["Seguidores / 1.000 · 72 h", ratio(followers, reach72)],
              ["Nuevos seguidores · 72 h", measured.length ? followers : null],
              ["Alcance acumulado · 72 h", measured.length ? reach72 : null],
              ["Reels con tasa calculada", measured.length],
            ]
          : [
              ["Consultas a 7 días", total.n],
              ["Consultas por hora", total.hourly],
              ["Llamadas realizadas", total.calls],
              ["Altas a 21 días", total.sales],
            ]
        ).map(([k, n]) => (
          <div key={k} className="card p-4">
            <span className={muted}>{k}</span>
            <p className="text-2xl font-semibold">{fmt(n as number | null)}</p>
          </div>
        ))}
      </div>
      {early && (
        <p className={muted}>
          Los totales solo incluyen reels con ambas cifras a las 72 h. Si falta alguna, abre la prueba y
          completa el apartado de 72 h con los datos de ese momento. Un guion indica que falta una cifra o que
          el alcance es cero. El piloto espera a que cada versión alcance al menos 500 cuentas. Destaca el
          gancho que supere al otro en un 20 % o más y consiga como mínimo 3 seguidores o, si falta ese dato,
          5 guardados y compartidos en total.
        </p>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
          <thead className="bg-neutral-50 text-neutral-600">
            <tr>
              {(early
                ? [
                    "Prueba",
                    "Seguidores / 1.000 · 72 h",
                    "Nuevos seguidores · 72 h",
                    "Alcance · 72 h",
                    "Compartidos · 72 h",
                    "Guardados · 72 h",
                    "Vistas · 24 h",
                    "Retención %",
                    "Segundos",
                    "Alcance · 7 días",
                    "No seguidores · 7 días",
                    "Decisión del equipo",
                  ]
                : [
                    "Prueba",
                    "Visitas / mil",
                    "Consultas / mil",
                    "Por hora",
                    "Llamadas",
                    "Altas",
                    "Lectura a 7 días",
                  ]
              ).map((n, i) => (
                <th className={"p-3 " + (!i ? "text-left" : "")} key={n}>
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const a = rates(r);
              const signal = comparisons.get(r.id);
              const original = rows.find((p) => p.id === r.originalId);
              return (
                <tr key={r.id} className="border-t border-neutral-200">
                  <td className="p-3 text-left">
                    <button
                      className="block max-w-[280px] truncate text-left font-semibold hover:underline"
                      onClick={() => open(r)}
                    >
                      {r.code} · {r.theme}
                    </button>
                    <div className="max-w-[280px] truncate text-neutral-500" title={r.hook}>
                      {r.hook || "Por elegir"}
                    </div>
                    {early && r.status === "Publicado" && followsPerThousand(r) != null && (
                      <p className="mt-1 font-semibold sm:hidden">
                        {fmt(followsPerThousand(r))} seguidores / 1.000 · 72 h
                      </p>
                    )}
                    {early && signal && (
                      <p className="mt-1 max-w-[280px] whitespace-normal text-emerald-800">
                        <b>{signal.metric === "follows" ? "Mejor tasa de la pareja" : "Señal secundaria"}</b>
                        {" · "}
                        {signal.reason}
                      </p>
                    )}
                    {early &&
                      r.status === "Publicado" &&
                      dueAt(r.published, 72) <= now &&
                      (r.m.follows === undefined || r.m.reach72 === undefined) && (
                        <button className="mt-1 text-amber-800 underline" onClick={() => open(r)}>
                          Completar datos de 72 h
                        </button>
                      )}
                    {original && (
                      <span className="text-amber-700">
                        {r.repeat ? "Repite" : "Versión de"} {original.code}
                      </span>
                    )}
                  </td>
                  {(early
                    ? [
                        followsPerThousand(r),
                        r.m.follows,
                        r.m.reach72,
                        r.m.shares,
                        r.m.saves,
                        r.m.views,
                        r.m.retention,
                        r.m.seconds,
                        r.m.reach,
                        r.m.cold,
                      ]
                    : [a.visits, a.leads, a.hourly, r.m.calls, r.m.sales]
                  ).map((n, i) => (
                    <td key={i} className="p-3">
                      {fmt(n)}
                    </td>
                  ))}
                  <td className="p-3">
                    {!early && suggestion(r)}
                    {(early || r.decision !== "Sin decidir") && (
                      <p className="text-amber-700">{r.decision}</p>
                    )}
                  </td>
                </tr>
              );
            })}
            {!early &&
              groups.map((g) => {
                const a = aggregate(g.items);
                return (
                  <tr className="border-t border-neutral-300 bg-neutral-50 font-semibold" key={g.name}>
                    <td className="p-3 text-left">
                      {g.name} · {a.count}
                    </td>
                    {[a.visits, a.leads, a.hourly, a.calls, a.sales].map((n, i) => (
                      <td key={i} className="p-3">
                        {fmt(n)}
                      </td>
                    ))}
                    <td />
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!list.length && <p className={muted}>No hay pruebas para esta selección.</p>}
      {!early && (
        <p className={muted}>
          Los totales incluyen {total.count} originales con al menos 7 días para consultas y {total.closed}{" "}
          con al menos 21 días para llamadas y altas. Se excluyen repeticiones y archivados. Cada tasa se
          obtiene sumando las consultas o visitas y dividiéndolas por el alcance acumulado de las piezas o las
          horas invertidas. Una persona puede ver varios reels. El guion indica que faltan datos o un divisor
          válido. Cambiar tema, formato y cierre a la vez impide aislar el efecto del gancho.
        </p>
      )}
    </section>
  );
}
type Props = { initial: Trial[]; day: string; ceo: boolean; meta: boolean; ai: boolean };
export function TrialStudio({ initial, day, ceo, meta, ai }: Props) {
  const [rows, setRows] = useState(initial);
  const [view, setView] = useState<"list" | "compare" | "edit">("list");
  const [query, search] = useState("");
  const [filter, setFilter] = useState("Activos");
  const [date, setDate] = useState(day);
  const [tab, setTab] = useState<Tab>("Guion");
  const [selected, select] = useState<Trial | null>(null);
  const [base, setBase] = useState<Variant>(() => blankTrial());
  const [v, setV] = useState<Variant>(base);
  const [parent, setParent] = useState<string>();
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [keep, setKeep] = useState<number[]>([]);
  const [many, setMany] = useState("");
  const [count, setCount] = useState(5);
  const [busy, work] = useState("");
  const [message, setMessage] = useState("");
  const [warning, warn] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [renderId, setRenderId] = useState("");
  const dirty = JSON.stringify(v) !== JSON.stringify(base);
  const unsaved = view === "edit" && (dirty || ideas.length > 0 || !!many);
  useEffect(() => {
    if (window.location.hash === "#comparar") setView("compare");
    const result = initial.find((r) => window.location.hash === "#resultado-" + encodeURIComponent(r.code));
    if (result) open(result, "Resultados");
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!unsaved) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [unsaved]);
  function change(part: Partial<Variant>) {
    setV((old) => ({ ...old, ...part }));
    setMessage("");
    warn("");
  }
  const allow = () =>
    !busy && (!unsaved || confirm("Hay cambios o propuestas sin guardar. ¿Salir y descartarlos?"));
  function open(row?: Trial, section: Tab = "Guion", seed?: Variant, from?: string) {
    const data = seed ?? (row ? asVariant(row) : blankTrial(date));
    setV(data);
    setBase(data);
    select(row ?? null);
    setParent(from);
    setTab(section);
    setView("edit");
    setIdeas([]);
    setKeep([]);
    setMany("");
    setMessage("");
    warn("");
    setRenderId("");
  }
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    work(label);
    setMessage("");
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "No se pudo completar.");
    } finally {
      work("");
    }
  }
  function update(saved: Trial[]) {
    setRows((old) => [...saved, ...old.filter((r) => !saved.some((t) => t.id === r.id))]);
  }
  const batch = selected?.batch ?? rows.find((r) => r.id === parent)?.batch;
  const siblings = rows.filter(
    (r) => r.batch === batch && r.id !== selected?.id && r.status !== "Archivado" && r.hook,
  );
  const heard = (t: Trial) => {
    if (
      t.status === "Publicado" &&
      dueAt(t.published, 72) <= now &&
      (t.m.follows === undefined || t.m.reach72 === undefined)
    )
      return "72 h";
    const w = nextCut(t);
    return w && dueAt(t.published, w.h) <= now ? w.label : "";
  };
  const pending = rows.filter(heard);
  const filtered = rows
    .filter(
      (t) =>
        (!date || dayOf(t) === date) &&
        (filter === "Activos"
          ? t.status !== "Archivado"
          : filter === "Revisar"
            ? !!heard(t)
            : filter === "Anuncios"
              ? t.decision === "Candidato a anuncio"
              : t.status === filter) &&
        [t.theme, t.hook, t.problem, t.code].join(" ").toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => (dayOf(a) || "9999").localeCompare(dayOf(b) || "9999") || a.code.localeCompare(b.code));
  function leave(where: "list" | "compare") {
    if (!allow()) return;
    setView(where);
    warn("");
    setMessage("");
  }
  async function save() {
    await run("Guardando", async () => {
      const result = await send(
        selected
          ? { op: "save", value: v, id: selected.id, version: selected.version }
          : { op: "add", parent: v.originalId || parent, values: [v] },
      );
      const row: Trial = result.rows[0];
      update([row]);
      select(row);
      const data = asVariant(row);
      setV(data);
      setBase(data);
      setMessage("Guardado en FisioFit App.");
      setDate("");
      setFilter(row.status === "Archivado" ? "Archivado" : "Activos");
      search("");
    });
  }
  function showIdeas(items: Idea[]) {
    setIdeas(items);
    setKeep(items.map((_, i) => i));
    setRenderId("");
  }
  async function generate(mode: "hooks" | "angles") {
    await run("Preparando propuestas", async () => {
      const { theme, problem, hook, body, cta, visual, format, scenes } = v;
      const result = await send(
        {
          mode,
          theme,
          problem,
          hook,
          body,
          cta,
          visual,
          format,
          count,
          scenes,
          excludeHooks: siblings.slice(0, 30).map((s) => s.hook),
        },
        api + "/generate",
      );
      showIdeas(result.ideas);
    });
  }
  function paste() {
    const texts = Array.from(
      new Set(
        many
          .split("\n")
          .map((x) => x.trim())
          .filter((x) => x && x !== v.hook),
      ),
    );
    if (!texts.length || texts.length > 10 || texts.some((x) => x.length > 220))
      return warn("Escribe entre 1 y 10 ganchos diferentes, de hasta 220 caracteres cada uno.");
    warn("");
    showIdeas(
      texts.map((hook) => ({
        hook,
        visual: v.visual,
        angle: v.angle,
        scenes: v.scenes,
        cta: v.cta,
        body: v.body,
      })),
    );
    setMany("");
  }
  async function addBatch() {
    await run("Guardando versiones", async () => {
      if (!v.theme.trim()) throw new Error("Ponle un título al grupo en Guion.");
      if (
        selected &&
        dirty &&
        !confirm(
          "El original tiene cambios sin guardar. ¿Crear las variantes y mantener esos cambios pendientes en el original?",
        )
      )
        return;
      const values = ideas
        .filter((_, i) => keep.includes(i))
        .map((idea) => ({ ...alternative(v, idea), originalId: selected?.id || parent || "" }));
      const result = await send({ op: "add", parent: selected?.id ?? parent, values });
      update(result.rows);
      showIdeas([]);
      setDate("");
      setFilter("Activos");
      search("");
      if (!selected) {
        open(result.rows[0], "Vídeo");
      } else {
        setTab("Vídeo");
        setRenderId(result.rows[0].code);
      }
      setMessage(
        "Se han guardado " +
          values.length +
          " versiones sin fecha. Puedes exportarlas juntas o asignar una fecha a cada una.",
      );
    });
  }
  function phase(next: Tab) {
    setRenderId("");
    setTab(next);
    warn("");
    setMessage("");
  }
  const choices = [
    ...ideas.flatMap((idea, i) =>
      keep.includes(i) ? [{ ...idea, code: "IDEA-" + (i + 1), theme: v.theme }] : [],
    ),
    ...siblings,
  ];
  const active = choices.find((r) => r.code === renderId) ??
    (!v.hook ? choices[0] : undefined) ?? { ...v, code: selected?.code ?? "NUEVO" };
  const available = [{ ...v, code: selected?.code ?? "NUEVO" }, ...choices].filter((r) => !!r.hook);
  const previewBatch = tab === "Vídeo" && ideas.length > 0;
  const canKeep = keep.length > 0 && !ideas.some((idea, i) => keep.includes(i) && !idea.hook.trim());
  const saveAction = (bottom: boolean) => {
    if (previewBatch)
      return (
        <button className={primary} disabled={!!busy || !canKeep} onClick={addBatch}>
          <Save size={15} />
          {bottom ? "Guardar lote" : "Guardar " + keep.length + " como borradores"}
        </button>
      );
    if (tab === "Vídeo" && active.code !== (selected?.code ?? "NUEVO")) {
      const target = siblings.find((row) => row.code === active.code);
      if (target)
        return (
          <button className={soft} disabled={!!busy} onClick={() => allow() && open(target, "Guion")}>
            Editar {target.code}
          </button>
        );
    }
    return (
      <button className={primary} disabled={!!busy} onClick={save}>
        <Save size={15} />
        {tab === "Ganchos" && ideas.length ? "Guardar solo la ficha base" : "Guardar"}
      </button>
    );
  };
  function field(
    key: "theme" | "problem" | "angle" | "hook" | "body" | "cta" | "visual" | "notes" | "asset" | "instagram",
    name: string,
    max: number,
    lines = 1,
    hint = "",
  ) {
    const attrs = {
      value: v[key],
      className: input,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        change({ [key]: e.target.value }),
      placeholder: hint,
      maxLength: max,
    };
    return (
      <label className={label}>
        <span>{name}</span>
        {lines === 1 ? <input {...attrs} /> : <textarea rows={lines} {...attrs} />}
      </label>
    );
  }
  const source = rows.find((r) => r.id === v.originalId);
  async function act(op: "sync" | "adHook") {
    if (!selected || dirty) return;
    await run(op === "sync" ? "Consultando Instagram" : "Guardando el gancho", async () => {
      const result = await send({ op, id: selected.id, version: selected.version });
      const row: Trial = result.rows[0];
      update([row]);
      select(row);
      const data = asVariant(row);
      setV(data);
      setBase(data);
      setMessage(result.message);
    });
  }
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Clapperboard size={23} />
            Trial Reels
          </h1>
          <p className={muted}>Contenido de prueba para no seguidores · Separado de las métricas del feed</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ceo && (
            <a href="/fisio/contenido/trial-reels/piloto" className={primary}>
              <Sparkles size={16} />
              Piloto automático
            </a>
          )}
          {view !== "list" && (
            <button className={soft} onClick={() => leave("list")}>
              <ArrowLeft size={15} />
              Pruebas
            </button>
          )}
          {view !== "compare" && (
            <button className={soft} onClick={() => leave("compare")}>
              <BarChart3 size={15} />
              Comparar
            </button>
          )}
          <button className={primary} onClick={() => allow() && open()}>
            <Plus size={16} />
            Nueva prueba
          </button>
        </div>
      </div>
      {view === "compare" && <Comparison rows={rows} open={(r) => open(r, "Resultados")} />}
      {view === "list" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#14171d] p-5 text-white">
            <div className="max-w-xl">
              <h2 className="text-lg font-semibold text-[#ffdf4f]">Una idea, varios ganchos</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">
                Prueba hasta diez aperturas con el mismo guion. Genera vídeos verticales con texto, barra,
                pizarra o cronómetro sin tener que grabarte.
              </p>
            </div>
            <button className={primary} onClick={() => open(undefined, "Ganchos")}>
              <Sparkles size={16} />
              Crear un lote
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className={label + " flex-1 basis-44"}>
              Buscar
              <input
                className={input}
                placeholder="Tema, gancho o código"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <PickOne
              name="Estado"
              options={["Activos", "Revisar", ...trialSteps, "Anuncios"]}
              value={filter}
              change={setFilter}
            />
            <label className={label}>
              Día
              <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {(date || query || filter !== "Activos") && (
              <button
                className={soft}
                onClick={() => {
                  search("");
                  setFilter("Activos");
                  setDate("");
                }}
              >
                Limpiar
              </button>
            )}
            <button
              className={soft}
              onClick={() => {
                search("");
                setDate("");
                setFilter("Revisar");
              }}
            >
              Revisar · {pending.length}
            </button>
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-neutral-500">
            <span>
              {filtered.length} pruebas · {rows.filter((r) => r.status === "Publicado").length} publicadas en
              total
            </span>
            <Link className="underline" href="/fisio/contenido/calendario">
              Ver calendario
            </Link>
          </div>
          {!filtered.length && (
            <div className="card p-8 text-center text-sm">No hay pruebas para esta selección.</div>
          )}
          <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {filtered.map((r) => (
              <article key={r.id} className="card flex min-w-0 flex-col gap-3 p-4">
                <button className="flex-1 space-y-2 text-left" onClick={() => open(r)}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <b className="rounded bg-neutral-100 px-2 py-1">{r.code}</b>
                    <span>{dayOf(r) ? niceDate(dayOf(r)) : "Sin fecha"}</span>
                    <span className="ml-auto text-neutral-500">{r.status}</span>
                  </div>
                  <div className="break-words text-sm font-semibold">{r.theme}</div>
                  <div className="line-clamp-3 break-words text-sm text-neutral-600">
                    {r.hook || "Elige una pieza anterior y cambia su apertura."}
                  </div>
                  <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-neutral-500">
                    <span>{r.format}</span>·<span>{r.kind}</span>
                    {r.repeat && <span>· Repetición</span>}
                    {r.decision !== "Sin decidir" && <strong className="text-amber-700">{r.decision}</strong>}
                  </div>
                </button>
                <div className="flex flex-wrap gap-1.5 border-t border-neutral-200 pt-3">
                  <button
                    className={soft}
                    onClick={() => open(r, r.repeat && !r.originalId ? "Guion" : "Ganchos")}
                  >
                    <Sparkles size={14} />
                    {r.repeat && !r.originalId ? "Elegir original" : "Ganchos"}
                  </button>
                  <button className={soft} onClick={() => open(r, "Vídeo")}>
                    <Video size={14} />
                    Vídeo
                  </button>
                  <button
                    className={soft + (heard(r) ? " text-amber-700" : "")}
                    onClick={() => open(r, "Resultados")}
                  >
                    {heard(r) ? "Revisar " + heard(r) : "Resultados"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {view === "edit" && (
        <>
          <div className="card space-y-3 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto min-w-0 break-words text-lg font-semibold">
                {selected?.code ?? "Nueva"} · {v.theme || "Sin título"}
              </h2>
              {dirty && <span className="text-xs text-amber-700">Sin guardar</span>}
              {selected && (
                <button
                  className={soft}
                  disabled={!!busy}
                  onClick={() => {
                    if (allow())
                      open(
                        undefined,
                        "Guion",
                        { ...alternative(v, {}, true), originalId: selected.id },
                        selected.id,
                      );
                  }}
                >
                  <Copy size={14} />
                  Repetir
                </button>
              )}
              {saveAction(false)}
            </div>
            <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200">
              {tabs.map((name) => (
                <button
                  key={name}
                  onClick={() => phase(name)}
                  aria-current={tab === name ? "page" : undefined}
                  className={
                    "border-b-2 px-2 py-2 text-sm sm:px-4 " +
                    (tab === name ? "border-amber-400 font-semibold" : "border-transparent text-neutral-500")
                  }
                >
                  {name}
                </button>
              ))}
            </nav>
            {(warning || message || busy) && (
              <p
                role={warning ? "alert" : "status"}
                className={
                  "rounded-lg p-2 text-sm " +
                  (warning ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700")
                }
              >
                {warning || busy || message}
              </p>
            )}
            <fieldset className="min-w-0 space-y-4" disabled={!!busy}>
              {tab === "Guion" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {field("theme", "Título de la prueba", 140, 1, "Ej. Peso muerto en el WOD")}
                    <PickOne
                      name="Tipo de prueba"
                      options={trialKinds}
                      value={v.kind}
                      change={(kind) => change({ kind })}
                    />
                    <PickOne
                      name="Producción"
                      options={trialFormats}
                      value={v.format}
                      change={(format) => change({ format })}
                    />
                    <label className={label}>
                      Fecha prevista
                      <input
                        type="date"
                        className={input}
                        disabled={!!v.published}
                        value={v.planned}
                        onChange={(e) => change({ planned: e.target.value })}
                      />
                    </label>
                  </div>
                  {v.repeat && (
                    <label className={label}>
                      Original que quieres repetir
                      <select
                        className={input}
                        value={v.originalId}
                        onChange={(e) => {
                          const src = rows.find((r) => r.id === e.target.value);
                          if (
                            src &&
                            (!v.hook ||
                              confirm("¿Cargar el guion de la original y reemplazar este borrador?"))
                          )
                            change({
                              ...alternative(src, {}, true),
                              originalId: src.id,
                              planned: v.planned,
                              theme: ("Repetición · " + src.theme).slice(0, 140),
                            });
                        }}
                        disabled={!!v.published}
                      >
                        <option value="">Elige una prueba con resultados</option>
                        {rows
                          .filter((r) => r.id !== selected?.id && r.hook && !r.repeat)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.code} · {r.theme} · {fmt(r.m.qualified)} consultas
                            </option>
                          ))}
                      </select>
                      <span className={muted}>
                        Se copia el guion sin arrastrar enlace ni resultados. Cambia la apertura y mantén el
                        resto.
                      </span>
                    </label>
                  )}
                  {field("problem", "Problema en palabras del atleta", 500, 2)}
                  {field("angle", "Enfoque", 220)}
                  {field("hook", "Gancho inicial", 220, 2)}
                  {field("body", "Desarrollo y locución", 3000, 4)}
                  {field("cta", "Cierre y llamada a la acción", 300, 2)}
                  {field("visual", "Indicaciones visuales o de montaje", 1200, 3)}
                  {field("asset", "Enlace a brutos o vídeo final", 800, 1, "https://…")}
                  <div className="flex flex-wrap gap-2">
                    <button className={soft} onClick={() => phase("Ganchos")}>
                      Probar más ganchos
                    </button>
                    <button className={soft} onClick={() => phase("Vídeo")}>
                      Montar vídeo
                    </button>
                  </div>
                </>
              )}
              {tab === "Ganchos" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {field("theme", "Título del grupo", 140, 1, "Ej. Volver a las dominadas")}
                    <PickOne
                      name="Producción"
                      options={trialFormats}
                      value={v.format}
                      change={(format) => change({ format })}
                    />
                  </div>
                  {field(
                    "problem",
                    "Qué le pasa al atleta",
                    500,
                    2,
                    "Ej. Llevo tres meses cambiando las dominadas por ring rows",
                  )}
                  {field("hook", "Gancho de referencia (opcional)", 220, 2)}
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">
                      Desarrollo, estilo y cierre que se mantienen
                    </summary>
                    <div className="mt-2 space-y-2">
                      {field("body", "Desarrollo", 3000, 3)}
                      {field("visual", "Estilo visual", 1200, 2)}
                      {field("cta", "Cierre", 300, 2)}
                    </div>
                  </details>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className={label}>
                      Cantidad
                      <select className={input} value={count} onChange={(e) => setCount(+e.target.value)}>
                        {Array.from({ length: 10 }, (_, i) => (
                          <option key={i}>{i + 1}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      className={primary}
                      disabled={!ai || !v.theme.trim()}
                      onClick={() => generate("hooks")}
                    >
                      <Sparkles size={15} />
                      Generar {count} {count === 1 ? "gancho" : "ganchos"}
                    </button>
                    <button
                      className={soft}
                      disabled={!ai || !v.theme.trim()}
                      onClick={() => generate("angles")}
                    >
                      Explorar 3 enfoques
                    </button>
                  </div>
                  <p className={muted}>
                    {ai
                      ? "La IA usa el tono de la marca y consume la cuota configurada. Al probar ganchos mantiene el cuerpo y el cierre. Los tres enfoques también cambian el guion."
                      : "No hay clave de IA configurada. Puedes introducir los ganchos manualmente."}{" "}
                    Usa ejemplos anónimos.
                  </p>
                  <details open={!ai}>
                    <summary className="cursor-pointer text-sm">Pegar mis propios ganchos</summary>
                    <textarea
                      value={many}
                      className={input + " my-2"}
                      rows={4}
                      placeholder="Un gancho por línea, hasta diez"
                      onChange={(e) => setMany(e.target.value)}
                    />
                    <button className={soft} onClick={paste}>
                      Preparar versiones
                    </button>
                  </details>
                  {ideas.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="font-semibold">Elige las versiones</h3>
                      {ideas.map((idea, i) => (
                        <div key={i} className="space-y-2 rounded-xl border border-neutral-200 p-3">
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={keep.includes(i)}
                              onChange={(e) =>
                                setKeep(e.target.checked ? [...keep, i] : keep.filter((x) => x !== i))
                              }
                            />
                            {i + 1} · {idea.angle || "Apertura"}
                          </label>
                          <textarea
                            className={input}
                            rows={2}
                            maxLength={220}
                            value={idea.hook}
                            onChange={(e) =>
                              setIdeas(
                                ideas.map((item, k) => (k === i ? { ...item, hook: e.target.value } : item)),
                              )
                            }
                          />
                          <details className="text-sm">
                            <summary className="cursor-pointer">Ver guion y escenas</summary>
                            <p className="py-2">{idea.body}</p>
                            <p>{idea.cta}</p>
                            <p className={muted}>{idea.scenes.join(" · ")}</p>
                          </details>
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2">
                        <button className={primary} disabled={!canKeep} onClick={addBatch}>
                          Guardar {keep.length} como borradores
                        </button>
                        <button
                          className={soft}
                          disabled={!keep.length}
                          onClick={() => {
                            phase("Vídeo");
                            setRenderId("IDEA-" + (keep[0] + 1));
                          }}
                        >
                          Previsualizar
                        </button>
                        <button
                          className={soft}
                          onClick={() => {
                            if (confirm("¿Descartar las propuestas sin guardar?")) showIdeas([]);
                          }}
                        >
                          Descartar propuestas
                        </button>
                      </div>
                    </div>
                  )}
                  {siblings.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm font-semibold">Otras versiones guardadas</p>
                      {siblings.map((s) => (
                        <button
                          key={s.id}
                          className="block py-1 text-left text-sm hover:underline"
                          onClick={() => allow() && open(s)}
                        >
                          {s.code} · {s.hook}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </fieldset>
            {tab === "Vídeo" && (
              <div className="space-y-3">
                <p className={muted}>
                  La IA propone el guion en Ganchos. El editor anima el texto en tu navegador. Usa una imagen
                  propia o generada si quieres ilustrarlo. Las imágenes y la voz se quedan en este
                  dispositivo.
                </p>
                {available.length > 0 && (
                  <label className={label}>
                    Apertura que estás viendo
                    <select
                      className={input}
                      value={active.code}
                      onChange={(e) => setRenderId(e.target.value)}
                    >
                      {available.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.code} · {r.hook}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {active.code === (selected?.code ?? "NUEVO") ? (
                  <details open={!active.hook}>
                    <summary className="cursor-pointer text-sm font-medium">
                      Editar textos en pantalla
                    </summary>
                    <div className="mt-2 space-y-3">
                      {field("hook", "Gancho", 220, 2)}
                      <label className={label}>
                        Escenas intermedias · Una por línea, hasta seis
                        <textarea
                          className={input}
                          rows={4}
                          value={v.scenes.join("\n")}
                          placeholder="Si lo dejas vacío se utiliza el desarrollo del guion"
                          onChange={(e) => change({ scenes: e.target.value.split("\n") })}
                        />
                        <span className={muted}>
                          Hasta 180 caracteres por escena. Estos rótulos sustituyen al desarrollo en pantalla.
                        </span>
                      </label>
                      {field("cta", "Cierre", 300, 2)}
                    </div>
                  </details>
                ) : (
                  <button className={soft} onClick={() => phase("Ganchos")}>
                    Ver propuestas y versiones
                  </button>
                )}
                {active.hook.trim() ? (
                  <Motion
                    key={active.code}
                    code={active.code}
                    theme={active.theme}
                    hook={active.hook}
                    cta={active.cta}
                    visual={active.visual}
                    body={active.body}
                    scenes={active.scenes}
                    variants={available.filter((r) => r.code !== active.code)}
                  />
                ) : (
                  <p className="py-2 text-sm">Escribe una apertura o elige una prueba original en Guion.</p>
                )}
                <p className={muted}>
                  Descarga el archivo, publícalo en Instagram activando “Prueba” y guarda el enlace y la hora
                  en Resultados. Aquí no se publica automáticamente.
                </p>
              </div>
            )}
            {tab === "Resultados" && (
              <fieldset className="min-w-0 space-y-4" disabled={!!busy}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <PickOne
                    name="Estado"
                    options={trialSteps}
                    value={v.status}
                    change={(status) => {
                      if (v.published && !["Publicado", "Archivado"].includes(status)) {
                        if (Object.keys(v.m).length)
                          return warn(
                            "Antes de quitar la fecha, borra las lecturas o archiva la prueba para conservarlas.",
                          );
                        if (!confirm("¿Quitar la fecha de publicación?")) return;
                      }
                      change({
                        status,
                        published:
                          status === "Publicado"
                            ? v.published || new Date().toISOString()
                            : status === "Archivado"
                              ? v.published
                              : "",
                      });
                    }}
                  />
                  <label className={label}>
                    Publicado en Madrid
                    <input
                      className={input}
                      type="datetime-local"
                      value={v.published ? madridMinute(v.published) : ""}
                      onChange={(e) => {
                        const published = fromMadrid(e.target.value);
                        if (!published && e.target.value) return warn("Esa hora no existe en Madrid.");
                        change({ published, status: published ? "Publicado" : "Borrador" });
                      }}
                    />
                  </label>
                  <label className={label}>
                    Minutos de trabajo
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      className={input}
                      value={v.minutes ?? ""}
                      onChange={(e) => change({ minutes: e.target.value === "" ? null : +e.target.value })}
                    />
                  </label>
                </div>
                {field(
                  "instagram",
                  "Enlace del reel en Instagram o ID de Meta",
                  500,
                  1,
                  "https://www.instagram.com/reel/…",
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className={soft}
                    disabled={!meta || dirty || !selected || v.status !== "Publicado" || !v.instagram}
                    onClick={() => act("sync")}
                  >
                    Comprobar en Instagram
                  </button>
                  <span className={muted}>
                    {meta
                      ? "Guarda el enlace y la hora exacta. Cada hora se comprueban las lecturas pendientes en las tres horas siguientes a cada corte."
                      : "Falta conectar Instagram. Puedes completar la ficha a mano."}
                  </span>
                </div>
                <p className={muted}>
                  La app consulta visualizaciones, compartidos, guardados, alcance y, si Instagram los
                  facilita, seguidores del reel. Deja en blanco lo pendiente, usa N/D si no tienes el dato y
                  escribe 0 solo si lo has comprobado. Para un corte pasado usa datos de esa fecha.
                </p>
                {windows.map((w) => {
                  const at = v.published ? dueAt(v.published, w.h) : 0;
                  const ready = !!at && at <= now;
                  return (
                    <section key={w.h} className="space-y-3 rounded-xl border border-neutral-200 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{w.label}</h3>
                        <span className={muted}>
                          {!at
                            ? "Pendiente de publicar"
                            : niceDate(at, true) +
                              " · " +
                              (!ready
                                ? "Aún no disponible"
                                : w.fields.every((k) => v.m[k] !== undefined)
                                  ? "Revisado"
                                  : "Por completar")}
                        </span>
                      </div>
                      {w.h === 72 && (
                        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                          <strong>
                            Seguidores por cada 1.000 cuentas alcanzadas · {fmt(followsPerThousand(v))}
                          </strong>
                          <p className="mt-1 text-xs leading-relaxed">
                            Si falta la cifra, abre las estadísticas de este reel en Instagram y anota los
                            nuevos seguidores y las cuentas alcanzadas a las 72 h. Usa solo seguidores
                            atribuidos a este reel. La app conserva los valores que guardes a mano.
                          </p>
                          {v.m.follows != null && v.m.reach72 != null && v.m.follows > v.m.reach72 && (
                            <p role="alert" className="mt-1 font-semibold">
                              Revisa las cifras. Hay más nuevos seguidores que cuentas alcanzadas.
                            </p>
                          )}
                        </div>
                      )}
                      {w.h === 168 && (
                        <p className={muted}>
                          Cuenta a cada persona una vez. Una consulta cualificada nace por iniciativa propia,
                          concreta el movimiento y muestra interés en el servicio. Atribúyela al reel que te
                          haya enviado.
                        </p>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {w.fields.map((k: Measure) => {
                          const val = v.m[k];
                          const stamp = selected?.captures[k];
                          function put(n: number | null | undefined) {
                            const m = { ...v.m };
                            if (n === undefined) delete m[k];
                            else m[k] = n;
                            change({ m });
                          }
                          return (
                            <div key={k} className="min-w-0">
                              <label className={label} htmlFor={"measure-" + k}>
                                {metrics[k]}
                              </label>
                              <div className="mt-1 flex items-center gap-1">
                                <input
                                  className={input}
                                  type="number"
                                  min={0}
                                  step={k === "retention" || k === "seconds" ? "any" : 1}
                                  max={k === "retention" ? 100 : 1e10}
                                  id={"measure-" + k}
                                  placeholder={val === null ? "N/D" : "—"}
                                  disabled={!ready || val === null}
                                  value={val ?? ""}
                                  onChange={(e) => put(e.target.value === "" ? undefined : +e.target.value)}
                                />
                                <button
                                  className={soft}
                                  aria-label={"Dato no disponible · " + metrics[k]}
                                  aria-pressed={val === null}
                                  disabled={!ready}
                                  onClick={() => put(val === null ? undefined : null)}
                                >
                                  {val === null ? "Editar" : "N/D"}
                                </button>
                              </div>
                              {stamp && base.m[k] === val && (
                                <span className={muted}>
                                  {["dms", "qualified"].includes(k)
                                    ? "Zapp"
                                    : ["calls", "sales", "booked"].includes(k)
                                      ? "CRM"
                                      : "Instagram"}{" "}
                                  · {niceDate(stamp, true)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
                <div className="rounded-xl bg-neutral-50 p-4 text-sm">
                  <strong>Consultas a 7 días · {suggestion(v, now)}</strong>
                  <p className="mt-1">
                    Visitas por mil · {fmt(rates(v).visits)}
                    {"　"}Consultas por mil · {fmt(rates(v).leads)}
                    {"　"}
                    Consultas por hora · {fmt(rates(v).hourly)}
                  </p>
                  {source && (
                    <p className={muted}>
                      Original {source.code} · {fmt(rates(source).leads)} consultas por mil ·{" "}
                      {fmt(rates(source).hourly)} por hora
                    </p>
                  )}
                </div>
                <PickOne
                  name="Decisión del equipo"
                  options={trialDecisions}
                  value={v.decision}
                  change={(decision) => change({ decision })}
                />
                {v.decision === "Candidato a anuncio" && ceo && (
                  <div className="space-y-1">
                    <button
                      className={soft}
                      disabled={!selected || dirty || v.status !== "Publicado"}
                      onClick={() => act("adHook")}
                    >
                      Añadir gancho al banco de anuncios
                    </button>
                    <p className={muted}>Guarda la decisión antes de añadirlo. No activa campañas.</p>
                  </div>
                )}
                {field("notes", "Conclusión y siguiente prueba · Sin datos personales", 3000, 3)}
              </fieldset>
            )}
            {tab !== "Ganchos" && (
              <div className="flex items-center justify-end gap-3">
                <span className={muted}>{warning || busy || message}</span>
                {saveAction(true)}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
