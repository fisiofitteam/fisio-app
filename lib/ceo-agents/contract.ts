import { contradictoryCommercialComparisons, type CommercialInsights } from "./commercial-insights";
import { z } from "zod";
import type { ReviewPeriod } from "@/lib/ceo-review-periods";
export const AGENT_IDS = ["cfo", "cmo", "cso", "coo", "cxo", "cto", "ceo"] as const;
export type AgentId = typeof AGENT_IDS[number];
export const TOOL_IDS = ["finance", "banking", "commercial", "marketing", "operations", "retention", "technology", "objectives"] as const;
export type ToolId = typeof TOOL_IDS[number];
export const registry: Record<AgentId, { name: string; mission: string; tools: readonly ToolId[]; kpis: string[]; cadence: number }> = {
  cfo: { name: "CFO · Finanzas", mission: "Analiza cobros, gastos validados, caja, conciliación, costes y desviaciones. Distingue caja, contratado y beneficio. Evalúa viabilidad y eleva riesgos al CEO.", tools: ["finance", "banking", "retention", "objectives"], kpis: ["Cobrado", "Gasto registrado", "Caja", "Conciliación", "Costes de equipo"], cadence: 24 },
  cmo: { name: "CMO · Marketing", mission: "Detecta oportunidades de captación y contenido. Contrasta registros CRM y resultados comerciales. No atribuyas causalidad ni ROAS sin inversión y atribución verificadas.", tools: ["marketing", "commercial", "objectives"], kpis: ["Registros CRM", "Origen de citas", "Conversión"], cadence: 72 },
  cso: { name: "CSO · Ventas", mission: "Analiza embudo y conversión por cohortes comparables; distingue fecha de cita de decisión. Utiliza los temas comerciales de los análisis de llamadas existentes: objeciones, motivaciones, fortalezas y mejoras. Contrasta ganadas y perdidas, identifica lo desconocido y propone mejoras verificables; una objeción no demuestra causalidad.", tools: ["commercial", "marketing", "objectives"], kpis: ["Ganadas", "Perdidas", "Cierre", "No asistencia"], cadence: 24 },
  coo: { name: "COO · Operaciones", mission: "Evalúa capacidad agregada y cuellos de botella. Plazas teóricas no prueban capacidad asistencial efectiva. No reasignes pacientes ni tomes decisiones de personal.", tools: ["operations", "objectives"], kpis: ["Capacidad", "Plazas libres", "Renovaciones próximas"], cadence: 72 },
  cxo: { name: "CXO · Experiencia", mission: "Analiza renovaciones y los temas comerciales de sus llamadas, sin nombres ni datos clínicos. Distingue vencimientos sin renovación de rechazos expresados. Una asociación temporal o una objeción no demuestra el motivo de la baja. No infieras satisfacción ni adherencia desde ventas.", tools: ["retention", "objectives"], kpis: ["Renovación", "Vencimientos próximos", "Retención"], cadence: 72 },
  cto: { name: "CTO · Tecnología", mission: "Analiza incidencias y automatizaciones agregadas, disponibilidad de fuentes y mejoras. Propón trabajo técnico sin ejecutar despliegues, cambiar permisos ni acceder a secretos.", tools: ["technology", "objectives"], kpis: ["Incidencias abiertas", "Ejecuciones fallidas", "Fuentes disponibles"], cadence: 168 },
  ceo: { name: "CEO · Grok", mission: "Dirige FisioFitCross. Contrasta departamentos, consulta memoria y objetivos, revisa resultados anteriores y prioriza alternativas. Solicita encargos internos de análisis cuando falte evidencia. Decisiones sensibles reservadas al fundador.", tools: TOOL_IDS, kpis: ["Objetivos", "Decisiones", "Resultados", "Desviaciones"], cadence: 24 },
};
export const agentId = z.enum(AGENT_IDS);
export const quality = z.enum(["confirmed", "estimated", "pending", "stale", "unavailable"]);
export const factSchema = z.object({ key: z.string(), label: z.string(), value: z.number().finite().nullable(), unit: z.enum(["EUR_cents", "count", "percent"]), quality, period: z.string(), asOf: z.string().nullable(), definition: z.string() }).strict();
export type Fact = z.infer<typeof factSchema>;
export type Evidence = { version: 1; review?: ReviewPeriod; tools: Partial<Record<ToolId, { facts: Fact[]; limitations: string[]; qualitative?: CommercialInsights }>> };
const bounded = (max: number) => z.string().trim().min(1).max(max);
const proposalSchema = z.object({ title: bounded(180), rationale: bounded(900), evidenceKeys: z.array(z.string().max(80)).max(12), reviewDays: z.number().int().min(1).max(90),
  nextStep: bounded(400).optional(), ownerRole: z.enum([...AGENT_IDS, "founder"]).optional(), successCheck: bounded(350).optional(),
}).strict();
export const reportSchema = z.object({
  summary: bounded(2400), findings: z.array(bounded(700)).max(8), limitations: z.array(bounded(400)).max(8),
  recommendations: z.array(proposalSchema).max(3),
  learning: bounded(1000),
  assignments: z.array(z.object({ agentId: z.enum(["cfo", "cmo", "cso", "coo", "cxo", "cto"]), question: bounded(600) }).strict()).max(3),
}).strict();
// New output is actionable; archived reports remain valid without these added fields.
export const generatedReportSchema = reportSchema.extend({ summary: bounded(900), findings: z.array(bounded(500)).max(3), recommendations: z.array(proposalSchema.required()).max(3) });
export type AgentReport = z.infer<typeof reportSchema>;
export function businessCopy(text: string, facts: readonly Pick<Fact, "key" | "label">[] = []) {
  let copy = text.replace(/\b(?:Citar\s+)?evidenceKeys\s*:\s*[A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*\.?/gi, "");
  const labels = new Map([["teamMonthEstimate", "coste mensual estimado del equipo"], ["forecast30", "previsión de caja a 30 días"], ...facts.map(f => [f.key, f.label] as [string, string])]);
  for (const [key, label] of labels) if (key !== label) copy = copy.replace(new RegExp("\\b" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), () => label);
  return copy.trim();
}
export const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("review_commercial"), kind: z.enum(["weekly", "monthly", "quarterly"]), startDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
  z.object({ action: z.literal("review_period"), kind: z.enum(["weekly", "monthly", "quarterly"]), startDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
  z.object({ action: z.literal("run"), requestId: z.uuid(), agentId, question: bounded(1800), priority: z.number().int().min(0).max(2), dependencies: z.array(z.uuid()).max(6) }).strict(),
  z.object({ action: z.literal("council"), requestId: z.uuid(), question: bounded(1800), agents: z.array(agentId.exclude(["ceo"])).min(2).max(6).refine(a => new Set(a).size === a.length) }).strict(),
  z.object({ action: z.literal("chat"), requestId: z.uuid(), text: bounded(3000) }).strict(),
  z.object({ action: z.literal("process") }).strict(),
  z.object({ action: z.literal("retry"), id: z.uuid() }).strict(),
  z.object({ action: z.literal("recover_review"), id: z.uuid() }).strict(),
  z.object({ action: z.literal("configure"), agentId, version: z.number().int().min(0), enabled: z.boolean(), cadenceHours: z.number().int().min(12).max(720), instructions: z.string().max(1800) }).strict(),
  z.object({ action: z.literal("memory"), requestId: z.uuid(), scope: z.union([agentId, z.literal("shared")]), kind: z.enum(["decision", "hypothesis", "experiment", "learning", "preference"]), title: bounded(180), detail: bounded(2400), metricKey: z.string().max(80).nullable(), targetValue: z.number().finite().nullable(), reviewAt: z.iso.datetime().nullable() }).strict(),
  z.object({ action: z.literal("review"), id: z.uuid(), version: z.number().int().min(0), status: z.enum(["approved", "rejected", "running", "evaluated"]), note: bounded(1800) }).strict(),
]);
export type Command = z.infer<typeof commandSchema>;
export class AgentError extends Error { constructor(message: string, public status = 409) { super(message); } }
export function scopeEvidence(evidence: Evidence, id: AgentId): Evidence {
  const tools = Object.fromEntries(registry[id].tools.filter(k => evidence.tools[k]).map(k => [k, evidence.tools[k]]));
  // Qualitative call evidence is restricted further than numeric department metrics.
  for (const key of ["commercial", "retention"] as const) if (tools[key] && id !== "ceo" && id !== (key === "commercial" ? "cso" : "cxo")) {
    const { qualitative: _private, ...numeric } = tools[key]!;
    tools[key] = { ...numeric, facts: numeric.facts.filter(f => !/^(salesCalls|renewalCalls)/.test(f.key)) };
  }
  if (id !== "ceo" && tools.objectives) {
    const ownKeys = new Set(Object.entries(tools).filter(([key]) => key !== "objectives").flatMap(([, tool]) => tool?.facts.map(f => f.key) || []));
    tools.objectives = { ...tools.objectives, facts: tools.objectives.facts.filter(f => ownKeys.has(f.key.replace(/^(?:target_|deviation_)/, ""))) };
  }
  return { version: 1, ...(evidence.review ? { review: evidence.review } : {}), tools };
}
/** A commercial addendum is intentionally narrower than a full CEO business review. */
export function commercialReviewEvidence(e: Evidence): Evidence {
  const tools: Evidence["tools"] = {};
  for (const id of ["commercial", "retention"] as const) if (e.tools[id]) tools[id] = e.tools[id];
  if (e.tools.objectives) {
    const keys = new Set(Object.values(tools).flatMap(t => t?.facts.map(f => f.key) || []));
    tools.objectives = { ...e.tools.objectives, facts: e.tools.objectives.facts.filter(f => keys.has(f.key.replace(/^(?:target_|deviation_)/, ""))) };
  }
  return { ...e, tools };
}
export function allFacts(e: Evidence) { return Object.values(e.tools).flatMap(t => t?.facts || []); }
export function allEvidenceKeys(e: Evidence): string[] { return [...allFacts(e).map(f => f.key), ...Object.values(e.tools).flatMap(t => t?.qualitative?.patterns.map(p => p.key) || [])]; }
export function safeBusinessText(text: string) {
  // Prevent common accidental credential/contact disclosures. Source adapters never supply free clinical text.
  return text.replace(/\b(?:sk-|xai-)[A-Za-z0-9_-]{16,}\b/g, "[credencial omitida]")
    .replace(/Bearer\s+\S+/gi, "[credencial omitida]").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[correo omitido]")
    .replace(/\b[A-Z]{2}\d{2}(?:[ ]?\d){16,30}\b/gi, "[cuenta omitida]")
    .replace(/https?:\/\/\S+/gi, "[enlace omitido]");
}
export function canTransition(from: string, to: string) {
  return ({ proposed: ["approved", "rejected"], approved: ["running", "evaluated", "rejected"], running: ["evaluated", "rejected"], evaluated: [], rejected: [] } as Record<string, string[]>)[from]?.includes(to) || false;
}
export const MONTHLY_BUDGET_MICROS = 10_000_000;
export const REQUEST_RESERVE_MICROS = 100_000;
export function budgetAllows(spent: number, reserved: number, halted: boolean) {
  return !halted && spent >= 0 && reserved >= 0 && spent + reserved + REQUEST_RESERVE_MICROS <= MONTHLY_BUDGET_MICROS;
}
export function deterministicReport(e: Evidence, id: AgentId): AgentReport {
  const facts = allFacts(e), missing = facts.filter(f => f.value === null || f.quality !== "confirmed");
  return { summary: `${registry[id].name}: evidencia recopilada. El análisis de Grok está pendiente de activación o presupuesto.`,
    findings: facts.filter(f => f.value !== null).slice(0, 8).map(f => `${f.label}: ${f.unit === "EUR_cents" ? (f.value! / 100).toFixed(2) + " EUR" : f.value + (f.unit === "percent" ? (f.key.startsWith("deviation_") ? " pp" : "%") : "")}. ${f.quality}. ${f.period}.`),
    limitations: [...new Set(Object.values(e.tools).flatMap(t => t?.limitations || []))].slice(0, 6).concat(missing.length ? [`${missing.length} indicadores estimados, pendientes, antiguos o no disponibles.`] : []).slice(0, 8),
    recommendations: [], assignments: [], learning: "Sin evaluación generativa. Esta ejecución no aprueba ni ejecuta actuaciones empresariales." };
}

/** Fail closed on invented financial arithmetic. All calculations belong in evidence adapters. */
export function reportEvidenceViolations(report: AgentReport, evidence: Evidence): string[] {
  const text = [report.summary, ...report.findings, ...report.limitations, ...report.assignments.map(a => a.question), ...report.recommendations.flatMap(r => [r.title, r.rationale, r.nextStep || "", r.successCheck || ""]), report.learning].join("\n");
  const facts = allFacts(evidence), failures: string[] = [];
  if (contradictoryCommercialComparisons(text, { commercial: evidence.tools.commercial?.qualitative, retention: evidence.tools.retention?.qualitative })) failures.push("contradictory_commercial_comparison");
  // Commercial-only CEO addenda cannot reuse cash conclusions from older general reviews.
  if (evidence.tools.commercial?.qualitative && evidence.tools.retention?.qualitative && !evidence.tools.finance && !evidence.tools.banking) {
    for (const statement of text.split(/[\n.!?]+/)) {
      if (/\b(cobros?|gastos?|saldo|caja|tesorer[ií]a|beneficio|rentabilidad)\b/i.test(statement) && /negativ|positiv|sube|baja|cay[oó]|creci|por debajo|supera|aument|disminu|mejor|empeor|estable/i.test(statement) && !/no (?:se puede|podemos|consta|sabemos)|sin evidencia|consultar|solicitar|hip[oó]tesis/i.test(statement)) failures.push("financial_conclusion_outside_commercial_scope");
    }
  }
  const caseRefs = new Set(Object.values(evidence.tools).flatMap(t => t?.qualitative ? [...t.qualitative.cases.map(c => c.ref), ...t.qualitative.patterns.flatMap(p => p.cases)] : []));
  for (const m of text.matchAll(/\b[VR]-[a-f0-9]{10}\b/gi)) if (!caseRefs.has(m[0])) failures.push("unknown_commercial_case");
  if (!facts.some(f => f.key === "previous_capacity" && f.value !== null)) {
    for (const statement of text.split(/[\n.!?]+/)) {
      const capacityTrend = /capacidad\s+(?:(?:actual|asistencial|operativa|te[oó]rica)\s+)?(?:(?:se\s+)?(?:mantiene|mantiene\s+en|mantiene\s+igual|mantiene\s+estable|mantiene\s+sin cambios)|(?:(?:permanece|sigue|es|est[aá])\s+)?(?:sin cambios|estable|constante|igual)|(?:ha\s+)?(?:subido|bajado|aumentado|disminuido)|(?:sube|baja|aumenta|disminuye))/i;
      if (capacityTrend.test(statement) && !/no (?:se puede|podemos|consta|sabemos)|sin comparaci[oó]n/i.test(statement)) failures.push("capacity_change_without_comparison");
    }
  }
  const number = (raw: string) => { let s = raw.replace(/\s/g, ""); if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, ""); else if (s.includes(",")) s = /,\d{3}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", "."); else if (/\.\d{3}$/.test(s)) s = s.replace(/\./g, ""); return Number(s); };
  for (const m of text.matchAll(/([-+]?\d[\d.,]*(?:\s\d{3})*)\s*(EUR\b|euros?\b|€|%|\bpp\b|puntos? porcentuales?\b)/gi)) {
    const v = number(m[1]), monetary = /EUR|€/i.test(m[2]);
    const isPoints = /pp|puntos?/i.test(m[2]);
    const values = facts.filter(f => f.unit === (monetary ? "EUR_cents" : "percent") && f.value !== null && (monetary || f.key.startsWith("deviation_") === isPoints)).map(f => monetary ? f.value! / 100 : f.value!);
    const deviationMagnitude = monetary && facts.some(f => f.unit === "EUR_cents" && f.key.startsWith("deviation_") && f.value !== null && Math.abs(Math.abs(f.value / 100) - Math.abs(v)) <= 1);
    if (!deviationMagnitude && !values.some(n => Math.abs((isPoints ? Math.abs(n) : n) - (isPoints ? Math.abs(v) : v)) <= (monetary ? 1 : 0.51))) failures.push("unsupported_numeric_claim: " + m[0]);
  }
  const forecast = facts.find(f => f.key === "forecast30")?.value;
  if (forecast != null && forecast >= 0 && /(?:la )?previsi[oó]n de caja negativa/i.test(text)) failures.push("positive_forecast_described_as_negative");
  const hasReceivables = facts.some(f => f.key === "receivablesOutstanding" && f.value !== null && f.quality === "confirmed");
  if (!hasReceivables) {
    // Reject positive claims about outstanding debt from period billing vs cash, including claims without a currency suffix.
    const paragraphs = text.split(/[\n.!?]+/);
    for (const p of paragraphs) {
      if (/\b(?:gap|brecha|diferencia|pendiente[s]? de cobro|contractual pendiente)\b/i.test(p) && /\b(?:billed|contratad|factur|cobro|cobrad|income)/i.test(p)
        && !/\b(?:no disponible|no consta|no valid|no acredit|no hay|sin datos|no se obtiene|no calcul|no permite|no demuestra|no equivale|no mide|no se puede|no debe|no implica|no representa|no deducir|no inferir|desconocid|sin acreditar|sin poder|no cuantific)/i.test(p)) failures.push("unverified_receivables_claim: " + p.trim().slice(0, 180));
    }
  }
  return [...new Set(failures)];
}

/** Keep only complete sections that pass the same evidence checks. Never correct an invented number. */
export function verifiedReviewExcerpt(original: AgentReport, evidence: Evidence, id: AgentId = "ceo") {
  const empty: AgentReport = { summary: "Datos del periodo disponibles.", findings: [], limitations: [], recommendations: [], assignments: [], learning: "No hay una evaluación verificable de resultados anteriores." };
  const keys = new Set(allEvidenceKeys(evidence));
  const valid = (part: Partial<AgentReport>) => !reportEvidenceViolations({ ...empty, ...part }, evidence).length;
  const omitted: string[] = [];
  const report = structuredClone(original);
  if (!valid({ summary: report.summary })) { report.summary = `Los indicadores del periodo están disponibles. Parte del análisis de ${registry[id].name} no ha superado la comprobación de evidencia; se muestran únicamente las conclusiones conservadas.`; omitted.push("summary"); }
  report.findings = report.findings.filter((s, i) => valid({ findings: [s] }) || (omitted.push("finding:" + i), false));
  report.limitations = report.limitations.filter((s, i) => valid({ limitations: [s] }) || (omitted.push("limitation:" + i), false));
  report.recommendations = report.recommendations.filter((r, i) => (valid({ recommendations: [r] }) && r.evidenceKeys.every(k => keys.has(k))) || (omitted.push("recommendation:" + i), false));
  if (!valid({ learning: report.learning })) { report.learning = empty.learning; omitted.push("learning"); }
  report.assignments = [];
  if (!omitted.length) return null;
  report.limitations = ["Síntesis parcial: se han omitido apartados que no superaron la comprobación de evidencia. El original y el motivo se conservan en auditoría. No se han recalculado ni sustituido sus cifras.", ...report.limitations].slice(0, 8);
  const checked = reportSchema.safeParse(report);
  return checked.success && !reportEvidenceViolations(checked.data, evidence).length ? { report: checked.data, omitted } : null;
}
