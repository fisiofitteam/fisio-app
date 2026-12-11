"use client";
import { CeoCommercialReview } from "./CeoCommercialReview";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, RefreshCw } from "lucide-react";
import { allFacts, registry, businessCopy, type AgentId, type Fact } from "@/lib/ceo-agents/contract";
import { periodFromStart, reviewKey, reviewNames, REVIEW_KINDS, type ReviewKind, type ReviewPeriod } from "@/lib/ceo-review-periods";
import type { agentEngine } from "@/lib/ceo-agents/engine";
type Data = Awaited<ReturnType<typeof agentEngine.reviews>>;
const card = "rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6";
const action = "inline-flex items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50";
const outline = "inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50";
const date = (s: string) => new Date(s).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "medium", timeStyle: "short" });
const value = (f?: Fact) => f?.value == null ? "—" : f.unit === "EUR_cents" ? (f.value / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" }) : f.value.toLocaleString("es-ES") + (f.unit === "percent" ? "%" : "");
const state: Record<string, string> = { done: "Listo", queued: "Pendiente", running: "Analizando", blocked: "Espera al equipo", failed: "Necesita reintento", cancelled: "Sustituido", proposed: "Pendiente de tu decisión", approved: "Aprobada por ti", running_decision: "Inicio registrado", evaluated: "Resultado evaluado", rejected: "Rechazada" };
function choices(latest: ReviewPeriod) {
  const out = [latest];
  for (let i = 1; i < 8; i++) out.push(periodFromStart(latest.kind, out[i - 1].previousStartDay));
  return out;
}
export function CeoReviewHome() {
  const params = useSearchParams();
  const requestedKind = params.get("period");
  const [kind, setKind] = useState<ReviewKind>(REVIEW_KINDS.includes(requestedKind as ReviewKind) ? requestedKind as ReviewKind : "weekly");
  const [start, setStart] = useState(params.get("start") || "");
  useEffect(() => { setKind(REVIEW_KINDS.includes(params.get("period") as ReviewKind) ? params.get("period") as ReviewKind : "weekly"); setStart(params.get("start") || ""); }, [params]);
  const [data, setData] = useState<Data | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    const r = await fetch("/api/ceo/reviews", { cache: "no-store" }); const json = await r.json();
    if (!r.ok) throw new Error(json.error || "No se han podido cargar las revisiones.");
    setData(json);
  }, []);
  useEffect(() => { refresh().catch(e => setError(e.message)); }, [refresh]);
  const pending = data?.reviews.some(r => ["queued", "blocked", "running"].includes(r.status));
  useEffect(() => { if (!pending || busy) return; const timer = setInterval(() => refresh().catch(() => {}), 15000); return () => clearInterval(timer); }, [pending, busy, refresh]);
  async function send(body: unknown) {
    const r = await fetch("/api/ceo/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await r.json(); if (!r.ok) throw new Error(json.error || "No se pudo completar el análisis."); return json;
  }
  async function prepare(period: ReviewPeriod, retryId?: string, continueOnly = false, commercial = false) {
    setBusy(true); setError(""); setNotice("El equipo está preparando la revisión. El encargo queda guardado aunque salgas de esta página.");
    try {
      if (retryId) await send({ action: "retry", id: retryId });
      else if (!continueOnly) await send({ action: commercial ? "review_commercial" : "review_period", kind: period.kind, startDay: period.startDay });
      await refresh();
      for (let i = 0; i < 8; i++) { const r = await send({ action: "process" }); await refresh(); if (r.status === "idle") break; }
      setNotice("Revisión actualizada. Si queda trabajo pendiente, continuará en las siguientes ejecuciones programadas; los fallos requieren un reintento explícito.");
    } catch (e) { setError(e instanceof Error ? e.message : "No disponible"); } finally { setBusy(false); }
  }
  async function recover(id: string) {
    setBusy(true); setError("");
    try { await send({ action: "recover_review", id }); await refresh(); setNotice("Informe parcial disponible, sin nueva llamada para recuperarlo. Se conservan el original y los motivos en auditoría. Si el CEO estaba esperando, pulsa Continuar preparación para completar el cierre."); }
    catch (e) { setError(e instanceof Error ? e.message : "No disponible"); } finally { setBusy(false); }
  }
  if (!data) return <div className={card}><h2 className="text-lg font-semibold">Revisión de dirección</h2><p className="text-sm mt-3" role="status">{error || "Cargando las revisiones…"}</p>{error && <button className={outline + " mt-3"} onClick={() => refresh().catch(e => setError(e.message))}>Reintentar</button>}</div>;
  const latest = data.latest.find(p => p.kind === kind)!;
  const options = [...new Map([...choices(latest), ...data.reviews.filter(r => r.period.kind === kind).map(r => r.period)].map(p => [p.startDay, p])).values()].sort((a, b) => b.startDay.localeCompare(a.startDay));
  const period = options.find(p => p.startDay === start) || latest;
  const review = data.reviews.find(r => r.origin !== "commercial_review" && reviewKey(r.period) === reviewKey(period));
  const commercialReview = data.reviews.find(r => r.origin === "commercial_review" && reviewKey(r.period) === reviewKey(period));
  const report = review?.report, facts = review?.evidence ? allFacts(review.evidence) : [];
  const next = periodFromStart(kind, latest.endExclusiveDay);
  const disabledDepartments = ["cfo", "cmo", "cso", "coo", "cxo", "cto"].filter(id => !data.activeAgents.includes(id));
  const statusRows = review ? [...review.departments, { id: review.taskId, agentId: "ceo", status: review.status, attempts: review.attempts, errorCode: review.errorCode, partial: review.model === "verified_excerpt" }] : [];
  const failed = statusRows.some(t => t.status === "failed");
  const partialDepartments = review?.departments.filter(t => t.partial) || [];
  const partial = review?.model === "verified_excerpt";
  const aiReady = review?.model?.startsWith("grok-") || review?.model === "cached" || partial;
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex rounded-xl bg-neutral-100 p-1" role="group" aria-label="Tipo de revisión">
        {REVIEW_KINDS.map(id => <button key={id} aria-pressed={kind === id} className={"rounded-lg px-4 py-2 text-sm font-medium " + (kind === id ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-900")} onClick={() => { setKind(id); setStart(""); setNotice(""); }}>{id === "weekly" ? "Semana" : id === "monthly" ? "Mes" : "Trimestre"}</button>)}
      </div>
      <button className="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900" disabled={busy} onClick={() => refresh().catch(e => setError(e.message))}><RefreshCw size={15} />Actualizar</button>
    </div>
    <div className="flex flex-wrap justify-between items-start gap-4">
      <div><p className="text-xs font-medium uppercase tracking-wider text-amber-700">Perspectiva de negocio</p><h2 className="text-2xl font-semibold mt-1">{reviewNames[kind]}</h2><p className="mt-1 text-sm text-neutral-500">{kind === "weekly" ? "Qué ha cambiado y dónde poner el foco esta semana." : kind === "monthly" ? "Resultados del mes y ajustes para el siguiente." : "Aprendizajes y prioridades para el siguiente trimestre."}</p></div>
      <label className="text-xs text-neutral-500">Periodo cerrado<select aria-label="Periodo cerrado" value={period.startDay} onChange={e => { setStart(e.target.value); setNotice(""); }} className="block mt-1 w-full max-w-sm rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900">{options.map(p => <option value={p.startDay} key={p.startDay}>{p.label}</option>)}</select></label>
    </div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{notice}</p>}
    {!report ? <div className={card + " border-dashed"}>
      <CalendarDays className="text-amber-600" size={25} /><h3 className="font-semibold mt-3">{failed ? "Un informe necesita revisión antes de continuar" : review ? "El equipo está preparando este cierre" : "Este periodo todavía no tiene revisión"}</h3>
      <p className="text-sm text-neutral-500 mt-2">{period.label}. El CEO reunirá las conclusiones de los departamentos antes de presentarte las prioridades.</p>
      <div className="flex flex-wrap gap-3 mt-4"><button className={action} disabled={busy || !data.activeAgents.includes("ceo") || failed} onClick={() => prepare(period, undefined, !!review)}>{busy ? "Preparando…" : review ? "Continuar preparación" : "Preparar revisión"}</button><Link className={outline} href="/fisio/ceo-ia/comunicaciones">Hablar con el CEO <ArrowRight size={15} /></Link></div>
      {!data.activeAgents.includes("ceo") && <p className="text-sm mt-3">El CEO está pausado. Puedes activarlo desde Equipo IA.</p>}
    </div> : <>
      <article className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 sm:p-7 text-white">
        <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300"><CheckCircle2 size={16} />{partial ? "Lectura parcial del CEO · apartados sin respaldo retirados" : aiReady ? "Lectura del CEO · recomendación" : "Datos recopilados · análisis de IA pendiente"}</div>
        <h3 className="text-xl font-semibold mt-3">Lo que importa en este cierre</h3><p className="mt-3 text-sm sm:text-base leading-relaxed text-neutral-200 whitespace-pre-wrap">{businessCopy(report.summary, facts)}</p>
        {partialDepartments.length > 0 && <p className="mt-3 text-xs text-amber-300">Este cierre utiliza informes parciales de {partialDepartments.map(t => registry[t.agentId as AgentId].name).join(", ")}. Se han omitido apartados sin respaldo; sus límites se mantienen en el análisis.</p>}
        {review?.generatedAt && <p className="mt-4 text-xs text-neutral-400">{period.label} · Preparado el {date(review.generatedAt)}</p>}
      </article>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[["periodIncome", "Cobrado"], ["periodScheduled", "Citas agendadas"], ["periodCloseRate", "Cierre comercial"], ["periodRenewalRate", "Renovación"]].map(([key, title]) => {
        const current = facts.find(f => f.key === key), before = facts.find(f => f.key === "previous_" + key);
        return <div className="rounded-xl border border-neutral-200 bg-white p-4" key={key}><p className="text-xs text-neutral-500">{title}</p><p className="text-xl sm:text-2xl font-semibold mt-2">{value(current)}</p><p className="text-xs text-neutral-500 mt-2">Anterior: {value(before)}</p>{current?.quality !== "confirmed" && <p className="text-xs text-amber-700 mt-1">{current?.value == null ? "Sin dato disponible" : "Dato estimado / por revisar"}</p>}</div>;
      })}</div>
      <p className="text-xs text-neutral-500">Comparación con el periodo natural anterior. Cobrado no equivale a beneficio. Citas por fecha agendada y cierre por fecha de decisión: no son una misma cohorte.</p>
      <div className={card}><h3 className="font-semibold">Qué ha cambiado</h3>{report.findings.length ? <ul className="mt-3 space-y-3 text-sm leading-relaxed">{report.findings.slice(0, 3).map((s, i) => <li key={i} className="border-l-2 border-amber-300 pl-3">{s}</li>)}</ul> : <p className="text-sm text-neutral-500 mt-2">No se han identificado cambios destacables con la evidencia disponible.</p>}</div>
      <div><div className="flex justify-between gap-3 items-center mb-3"><h3 className="font-semibold">Qué hacer con esta información</h3><span className="text-xs text-neutral-500">Tú decides</span></div>
        <div className="grid gap-3 md:grid-cols-3">{report.recommendations.slice(0, 3).map((r, i) => { const decision = review?.decisions.find(d => d.title === r.title); return <article className={card + " flex flex-col"} key={i}><span className="text-xs font-medium text-amber-700">PROPUESTA {i + 1} · {state[decision?.status === "running" ? "running_decision" : decision?.status || "proposed"] || "Pendiente"}</span><h4 className="font-semibold mt-3">{r.title}</h4><p className="text-sm text-neutral-600 leading-relaxed mt-2 flex-1">{businessCopy(r.rationale, facts)}</p><div className="mt-4 space-y-3 text-sm">{r.nextStep && <p><strong className="font-medium">Siguiente paso</strong><span className="block mt-1 text-neutral-600">{businessCopy(r.nextStep, facts)}</span></p>}{r.ownerRole && <p className="text-xs text-neutral-500">Responsable propuesto: {r.ownerRole === "founder" ? "Fundador" : registry[r.ownerRole].name}</p>}{r.successCheck && <p><strong className="font-medium">Cómo comprobarlo</strong><span className="block mt-1 text-neutral-600">{businessCopy(r.successCheck, facts)}</span></p>}<p className="text-xs text-neutral-500">Revisar resultado en {r.reviewDays} días.</p></div><Link className={outline + " mt-4 justify-center"} href={`/fisio/ceo-ia/decisiones?source=${review?.runId}${decision ? "#" + decision.id : ""}`}>Revisar propuesta <ArrowRight size={14} /></Link></article>; })}</div>
        {!report.recommendations.length && <p className={card + " text-sm text-neutral-500"}>{partial ? "No se han conservado propuestas tras la comprobación de evidencia. Puedes consultar al CEO sobre los datos disponibles." : aiReady ? "El CEO no propone nuevas decisiones para este periodo." : "Hay datos recopilados, pero falta el análisis del CEO. Consulta Actividad y costes para ver el estado de la API o del presupuesto."}</p>}
        <p className="text-xs text-neutral-500 mt-3">Recomendación, aprobación e inicio de una acción son estados distintos. Este cierre no ejecuta operaciones ni contabiliza gastos.</p>
      </div>
      <details className={card}><summary className="cursor-pointer font-medium text-sm">Aprendizajes, límites y datos de apoyo</summary><h4 className="font-medium text-sm mt-4">Resultado de decisiones anteriores</h4><p className="text-sm text-neutral-600 mt-2">{businessCopy(report.learning, facts)}</p><ul className="text-sm text-amber-800 mt-4 space-y-2">{report.limitations.map((s, i) => <li key={i}>{businessCopy(s, facts)}</li>)}</ul><div className="overflow-x-auto mt-5"><table className="w-full text-left text-sm"><caption className="text-left text-xs text-neutral-500 mb-3">Fotografía guardada al preparar el cierre. Los saldos, la capacidad y las previsiones indicados como actuales corresponden a ese momento, no al final histórico del periodo.</caption><thead><tr className="border-b"><th className="py-2">Indicador</th><th>Valor</th><th>Referencia</th></tr></thead><tbody>{facts.filter(f => !f.key.startsWith("deviation_")).map(f => <tr key={f.key} className="border-b"><td className="py-3 pr-3">{f.label}<p className="text-xs text-neutral-500 mt-1 max-w-md">{f.definition}</p></td><td className="pr-4 whitespace-nowrap">{value(f)}</td><td className="text-xs text-neutral-500">{f.period}<p>{f.quality === "confirmed" ? "Registrado" : f.quality === "estimated" ? "Estimado" : f.quality === "pending" ? "Pendiente de validar" : f.quality === "stale" ? "Dato antiguo" : "No disponible"}</p></td></tr>)}</tbody></table></div></details>
    </>}
    <CeoCommercialReview period={period} review={commercialReview} busy={busy} onPrepare={() => prepare(period, undefined, !!commercialReview, true)} onRetry={id => prepare(period, id, true, true)} onRecover={recover} />
    {!!statusRows.length && <details className={card} open={failed}><summary className="cursor-pointer text-sm font-medium">Preparación del equipo · {statusRows.filter(t => t.status === "done").length}/{statusRows.length} análisis listos</summary><ul className="mt-3 space-y-3 text-sm">{statusRows.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2"><span>{registry[t.agentId as AgentId].name} · {t.partial ? "Listo · informe parcial" : state[t.status] || t.status}{t.status === "failed" && t.errorCode === "financial_evidence_validation" && <span className="block text-xs text-amber-800 mt-1">Hay cifras sin respaldo en los datos permitidos del periodo.</span>}</span><div className="flex flex-wrap gap-2">{t.status === "failed" && t.errorCode === "financial_evidence_validation" && <button className={outline} disabled={busy} onClick={() => recover(t.id)}>Recuperar parte válida de {t.agentId.toUpperCase()}</button>}{t.status === "failed" && t.attempts < 3 && <button className={outline} disabled={busy} onClick={() => prepare(period, t.id)}>Reintentar {t.agentId.toUpperCase()}</button>}{t.status === "failed" && t.attempts >= 3 && <Link className="underline" href="/fisio/ceo-ia/actividad">Ver diagnóstico</Link>}</div></li>)}</ul>{disabledDepartments.length > 0 && <p className="text-xs mt-3 text-neutral-500">Actualmente pausados: {disabledDepartments.join(", ").toUpperCase()}. No se activan automáticamente.</p>}</details>}
    <div className="rounded-xl bg-neutral-100 p-4 flex flex-wrap items-start gap-3"><Clock3 size={18} className="mt-0.5 text-neutral-500" /><div className="flex-1 min-w-0"><p className="text-sm font-medium">Próxima {kind === "weekly" ? "revisión" : "preparación"}: {date(next.availableAt)}</p><p className="text-xs text-neutral-500 mt-1">Semana: lunes. Mes: día 1. Trimestre: 1 ene/abr/jul/oct. Preparación desde las 08:00 (Madrid); se publica al terminar el equipo. Puedes consultar al CEO entre revisiones.</p></div><Link className="text-sm underline" href="/fisio/ceo-ia/comunicaciones">Hablar con el CEO</Link></div>
  </section>;
}
