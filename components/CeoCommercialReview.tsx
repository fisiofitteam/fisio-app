"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { groupLabels, insightLabels, reasonLabels, type CommercialCase, type CommercialInsights, type InsightGroup } from "@/lib/ceo-agents/commercial-insights";
import { registry, type AgentId } from "@/lib/ceo-agents/contract";
import type { ReviewPeriod } from "@/lib/ceo-review-periods";
import type { agentEngine } from "@/lib/ceo-agents/engine";
type Review = Awaited<ReturnType<typeof agentEngine.reviews>>["reviews"][number];
type Data = { asOf: string; sales: CommercialInsights; renewals: CommercialInsights; cases: (CommercialCase & { name: string })[]; limitations: string[] };
const button = "rounded-lg border border-neutral-300 px-3 py-2 text-sm disabled:opacity-50 hover:bg-neutral-50";
const date = (s: string) => new Date(s).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" });
export function CeoCommercialReview({ period, review, busy, onPrepare, onRetry, onRecover }: { period: ReviewPeriod; review?: Review; busy: boolean; onPrepare: () => void; onRetry: (id: string) => void; onRecover: (id: string) => void }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<"sale" | "renewal">("sale"), [outcome, setOutcome] = useState("all"), [search, setSearch] = useState(""), [limit, setLimit] = useState(12);
  useEffect(() => {
    const abort = new AbortController(); setData(null); setError(""); setLimit(12);
    fetch(`/api/ceo/commercial?kind=${period.kind}&start=${period.startDay}`, { cache: "no-store", signal: abort.signal }).then(async r => { const body = await r.json(); if (!r.ok) throw new Error(body.error); setData(body); }).catch(e => { if (!abort.signal.aborted) setError(e.message || "No disponible"); });
    return () => abort.abort();
  }, [period.kind, period.startDay, attempt]);
  const rows = data?.cases.filter(c => c.kind === kind && (outcome === "all" || c.outcome === outcome) && `${c.name} ${c.ref}`.toLocaleLowerCase("es").includes(search.toLocaleLowerCase("es"))) || [];
  const stats = kind === "sale" ? data?.sales : data?.renewals;
  const tasks = review ? [...review.departments, { id: review.taskId, agentId: "ceo", status: review.status, attempts: review.attempts, errorCode: review.errorCode, partial: review.model === "verified_excerpt" }] : [];
  const failed = tasks.some(t => t.status === "failed");
  return <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4" aria-label="Análisis comercial de llamadas">
    <div><h3 className="font-semibold text-lg">Por qué se gana o se pierde</h3><p className="text-sm text-neutral-500 mt-1">Ventas y renovaciones con los análisis comerciales que ya guarda la app. Los nombres se muestran solo en tu panel; los agentes reciben categorías y referencias sin nombres.</p></div>
    {!data && <p role={error ? "alert" : "status"} className="text-sm">{error || "Conectando resultados y análisis de llamadas…"}</p>}
    {error && <button className={button} onClick={() => setAttempt(n => n + 1)}>Reintentar datos comerciales</button>}
    {data && <>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-xs text-neutral-600">Casos<select className="block border rounded-lg p-2 mt-1 text-sm" value={kind} onChange={e => { setKind(e.target.value as typeof kind); setLimit(12); }}><option value="sale">Ventas</option><option value="renewal">Renovaciones</option></select></label>
        <label className="text-xs text-neutral-600">Resultado<select className="block border rounded-lg p-2 mt-1 text-sm" value={outcome} onChange={e => { setOutcome(e.target.value); setLimit(12); }}><option value="all">Todos</option><option value="won">{kind === "sale" ? "Ganadas" : "Renovadas"}</option><option value="lost">{kind === "sale" ? "Perdidas" : "Sin renovación registrada"}</option></select></label>
        <label className="text-xs text-neutral-600 flex-1">Buscar caso<input className="block border rounded-lg p-2 mt-1 text-sm w-full" value={search} onChange={e => { setSearch(e.target.value); setLimit(12); }} placeholder="Nombre o referencia del informe" /></label>
      </div>
      <p className="text-sm"><strong>{stats?.total} casos</strong> · {stats?.analyzed} con análisis · {stats?.withoutAnalysis} sin análisis disponible. {stats?.unknownLossReason} pérdidas sin motivo registrado por el equipo.</p>
      {kind === "renewal" && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Sin renovación registrada significa que venció un periodo sin continuación registrada. No demuestra rechazo ni insatisfacción. La llamada se vincula por proximidad temporal, hasta 45 días antes.</p>}
      {!!stats?.patterns.length && <details><summary className="cursor-pointer text-sm font-medium">Patrones y contraste entre resultados</summary><div className="overflow-x-auto mt-3"><table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="py-2">Tema comercial</th><th>Ganadas</th><th>Perdidas</th></tr></thead><tbody>{stats.patterns.map(p => <tr key={p.key} className="border-b"><td className="py-2 pr-3">{p.label}<p className="text-xs text-neutral-500">{p.group === "recordedReason" ? "Motivo registrado por el equipo" : groupLabels[p.group] + " · interpretación IA"}</p></td><td>{p.won}</td><td>{p.lost}</td></tr>)}</tbody></table></div><p className="text-xs text-neutral-500 mt-2">Un mismo caso puede tener varios temas. Que un tema aparezca en una pérdida no demuestra que la causara. {stats.omittedPatterns > 0 && `${stats.omittedPatterns} temas adicionales no aparecen en este resumen.`}</p></details>}
      <div className="space-y-2">{rows.slice(0, limit).map(c => <details className="rounded-xl border border-neutral-200 p-3" key={c.ref}>
        <summary className="cursor-pointer text-sm"><span className="font-medium">{c.name}</span><span className={"ml-2 text-xs " + (c.outcome === "won" ? "text-emerald-700" : "text-amber-800")}>{c.outcome === "won" ? kind === "sale" ? "Venta ganada" : "Renovó" : kind === "sale" ? "Venta perdida" : "Sin renovación registrada"}</span><span className="block text-xs text-neutral-500 mt-1">{date(c.when)} · {c.ref} · {c.analysis === "available" ? "Con análisis comercial" : "Sin análisis comercial disponible"}</span></summary>
        <div className="mt-3 text-sm space-y-3">
          {c.outcome === "lost" && <p><strong>Motivo registrado: </strong>{c.reason ? reasonLabels[c.reason] : "No consta. No se deduce automáticamente de una objeción."}</p>}
          {c.outcomeMismatch && <p className="text-amber-800">La interpretación de la llamada no coincide con el resultado registrado. Prevalece el registro; revisar antes de sacar conclusiones.</p>}
          {Object.entries(c.topics).map(([group, codes]) => <div key={group}><p className="font-medium">{groupLabels[group as InsightGroup]} <span className="font-normal text-xs text-neutral-500">· temas del análisis IA</span></p><p className="text-neutral-600 mt-1">{codes.map(code => insightLabels[code]).join(" · ")}</p></div>)}
          {!Object.keys(c.topics).length && <p className="text-neutral-500">No hay temas comerciales clasificables disponibles. Esto no significa que la llamada no tuviera objeciones.</p>}
          {c.unclassified > 0 && <p className="text-xs text-neutral-500">Hay puntos del análisis que no encajan en las categorías comerciales seguras; no se han convertido en conclusiones.</p>}
          {c.callAt && <p className="text-xs text-neutral-500">Llamada: {date(c.callAt)}. {c.association === "temporal" ? "Asociación temporal, no vínculo contractual confirmado." : "Vinculada al registro de venta."} {c.analyzedAt && `Análisis actualizado: ${date(c.analyzedAt)}.`}</p>}
        </div>
      </details>)}</div>
      {!rows.length && <p className="text-sm text-neutral-500">No hay casos con estos filtros.</p>}
      {rows.length > limit && <button className={button} onClick={() => setLimit(n => n + 20)}>Ver más casos ({rows.length - limit})</button>}
      <button className={button} onClick={() => setAttempt(n => n + 1)}>Actualizar datos de llamadas</button>
      <p className="text-xs text-neutral-500">Datos del periodo consultados el {date(data.asOf)}. La lista se actualiza con los registros posteriores; los informes conservan la evidencia de su generación.</p>
    </>}
    <div className="border-t pt-4 space-y-3">
      <h4 className="font-medium">Conclusiones para el CEO</h4>
      {review?.report ? <>
        <p className="text-xs text-amber-800">Ampliación del cierre · recomendación IA{review.model === "verified_excerpt" || review.departments.some(d => d.partial) ? " · incluye apartados parciales" : ""}</p>
        <p className="text-sm leading-relaxed">{review.report.summary}</p>
        <ul className="text-sm space-y-2">{review.report.findings.map((s, i) => <li key={i}>{s}</li>)}</ul>
        {review.report.recommendations.map((r, i) => <article className="rounded-lg bg-neutral-50 p-3 text-sm" key={i}><p className="font-medium">{r.title}</p><p className="mt-1">{r.rationale}</p>{r.nextStep && <p className="mt-2"><strong>Siguiente paso:</strong> {r.nextStep}</p>}{r.ownerRole && <p className="text-xs text-neutral-500 mt-2">Responsable propuesto: {r.ownerRole === "founder" ? "Fundador" : registry[r.ownerRole].name} · Revisar en {r.reviewDays} días</p>}{r.successCheck && <p className="text-xs mt-1">Comprobar: {r.successCheck}</p>}<Link className="underline inline-block mt-2" href={`/fisio/ceo-ia/decisiones?source=${review.runId}`}>Revisar propuesta</Link></article>)}
        <details className="text-xs text-neutral-500"><summary className="cursor-pointer">Límites de esta ampliación</summary><ul className="space-y-2 mt-2">{review.report.limitations.map((s, i) => <li key={i}>{s}</li>)}</ul></details>
      </> : <><p className="text-sm text-neutral-500">Los nuevos cierres incorporan este análisis. Para ampliar uno ya publicado, Ventas y Experiencia revisan las llamadas y el CEO reúne sus conclusiones, conservando el informe original.</p><button className={button} disabled={busy || failed || !data} onClick={onPrepare}>{busy ? "Preparando…" : review ? "Continuar análisis comercial" : "Analizar llamadas con el equipo"}</button><p className="text-xs text-neutral-500">Hasta tres llamadas al modelo, dentro del límite compartido de 10 USD al mes. Consultar los casos no genera llamadas a la API de IA.</p></>}
      {tasks.some(t => t.status !== "done") && <ul className="text-xs space-y-2">{tasks.map(t => <li key={t.id} className="flex flex-wrap items-center gap-2">{registry[t.agentId as AgentId].name}: {t.status === "done" ? "Listo" : t.status === "failed" ? "Necesita revisión" : "Pendiente / en preparación"}{t.status === "failed" && t.errorCode === "financial_evidence_validation" && <button className={button} disabled={busy} onClick={() => onRecover(t.id)}>Recuperar parte válida</button>}{t.status === "failed" && t.attempts < 3 && <button className={button} disabled={busy} onClick={() => onRetry(t.id)}>Reintentar {t.agentId.toUpperCase()}</button>}{t.status === "failed" && <Link className="underline" href="/fisio/ceo-ia/actividad">Ver diagnóstico</Link>}</li>)}</ul>}
    </div>
  </section>;
}
