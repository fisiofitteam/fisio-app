import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getRenewalActivityInPeriod } from "@/lib/renewals";
import { aggregateCommercial, commercialProjection, recordedReason, type CommercialCase, type CommercialSummary } from "./commercial-insights";
import type { Fact } from "./contract";

// Select-only boundary: never fetch transcripts, clinical summaries, mixed legacy summaries, forms or notes.
export const commercialSummarySelect = { salesKeyPoints: true, coachingKeyPoints: true, outcome: true, noTranscript: true, generatedAt: true, updatedAt: true } as const;
const ref = (kind: string, id: string) => kind + "-" + createHash("sha256").update("ceo-commercial-v1:" + id).digest("hex").slice(0, 10);
export type InternalCase = { case: CommercialCase; entityId: string };
export const commercialLimits = [
  "Temas extraídos de los análisis comerciales ya existentes, mediante categorías limitadas. Son interpretaciones de IA; una objeción no acredita por sí sola el motivo del resultado. Los temas pueden coexistir y no deben sumarse como personas únicas.",
  "Motivo registrado solo cuando el equipo lo categorizó en CRM. Vencimiento sin renovación registrada no prueba rechazo, insatisfacción ni causa de baja. Los motivos no registrados siguen siendo desconocidos.",
  "Llamada de renovación asociada por proximidad: última llamada anterior, hasta 45 días. Asociación temporal, no vínculo contractual confirmado. No incluye llamadas clínicas de optimización. Casos actuales del periodo; pueden cambiar con registros tardíos.",
];
export function matchRenewalCalls(events: { patientId: string; when: Date }[], calls: { id: string; patientId: string; scheduledAt: Date | null; callSummary: CommercialSummary | null }[]) {
  const used = new Set<string>(), result = new Map<number, typeof calls[number]>();
  for (const { event, index } of events.map((event, index) => ({ event, index })).sort((a, b) => a.event.when.getTime() - b.event.when.getTime())) {
    const candidates = calls.filter(c => !used.has(c.id) && c.patientId === event.patientId && c.scheduledAt && c.scheduledAt <= event.when && event.when.getTime() - c.scheduledAt.getTime() <= 45 * 86400000).sort((a, b) => b.scheduledAt!.getTime() - a.scheduledAt!.getTime() || a.id.localeCompare(b.id));
    if (candidates[0]) { result.set(index, candidates[0]); used.add(candidates[0].id); }
  }
  return result;
}
export async function collectCommercialCases(kind: "sale" | "renewal", start: Date, end: Date): Promise<InternalCase[]> {
  if (kind === "sale") {
    const rows = await prisma.lead.findMany({ where: { status: { in: ["won", "lost"] }, decidedAt: { gte: start, lte: end } },
      select: { id: true, status: true, decidedAt: true, callScheduledAt: true, lostReason: true, callSummary: { select: commercialSummarySelect } }, orderBy: [{ decidedAt: "desc" }, { id: "asc" }] });
    return rows.map(r => { const outcome = r.status as "won" | "lost"; return { entityId: r.id, case: {
      ref: ref("V", r.id), kind, outcome, when: r.decidedAt!.toISOString(), basis: "crm_decision",
      reason: outcome === "lost" ? recordedReason(r.lostReason) : null, callAt: r.callScheduledAt.toISOString(), association: "direct",
      ...commercialProjection(r.callSummary, kind, outcome),
    } }; });
  }
  const events = await getRenewalActivityInPeriod(start, end);
  const ids = [...new Set(events.map(e => e.patientId))];
  if (!ids.length) return [];
  const calls = await prisma.patientCall.findMany({ where: { type: "renewal", status: { in: ["scheduled", "completed"] }, patientId: { in: ids }, scheduledAt: { gte: new Date(start.getTime() - 45 * 86400000), lte: end } },
    select: { id: true, patientId: true, scheduledAt: true, callSummary: { select: commercialSummarySelect } } });
  const matches = matchRenewalCalls(events, calls);
  return events.map<InternalCase>((e, i) => { const call = matches.get(i), outcome = e.outcome === "renewed" ? "won" : "lost"; return { entityId: e.patientId, case: {
    ref: ref("R", `${e.sourceId}:${e.outcome}`), kind, outcome, when: e.when.toISOString(),
    basis: outcome === "won" ? "renewal_record" : "expired_without_renewal", reason: null,
    callAt: call?.scheduledAt?.toISOString() || null, association: call ? "temporal" : "none",
    ...commercialProjection(call?.callSummary || null, kind, outcome),
  } }; }).sort((a, b) => b.case.when.localeCompare(a.case.when) || a.case.ref.localeCompare(b.case.ref));
}
export function commercialTool(rows: InternalCase[], kind: "sale" | "renewal", start: Date, end: Date, now: Date) {
  const prefix = kind === "sale" ? "salesCalls" : "renewalCalls";
  const qualitative = aggregateCommercial(rows.map(r => r.case), prefix);
  const f = (key: string, label: string, value: number, estimated = false): Fact => ({ key, label, value, unit: "count", quality: estimated ? "estimated" : "confirmed", period: `${start.toISOString()} / ${end.toISOString()}`, asOf: now.toISOString(), definition: "Casos del periodo de decisión/vencimiento. Temas IA no prueban causalidad; ver cobertura y límites." });
  return { qualitative, facts: [f(prefix + "Total", "Casos en el análisis comercial", qualitative.total), f(prefix + "Analyzed", "Casos con análisis de llamada", qualitative.analyzed), f(prefix + "Missing", "Casos sin análisis de llamada disponible", qualitative.withoutAnalysis), f(prefix + "UnknownReason", "Pérdidas sin motivo registrado por el equipo", qualitative.unknownLossReason),
    { ...f(prefix + "Coverage", "Cobertura del análisis de llamadas", 0), value: qualitative.total ? Math.round(100 * qualitative.analyzed / qualitative.total) : null, unit: "percent" as const, quality: qualitative.total ? "confirmed" as const : "unavailable" as const, definition: "Casos con análisis / casos de la cohorte, redondeado. Cobertura de información, no tasa de cierre ni causalidad." }], limitations: commercialLimits };
}
/** Names are loaded ONLY by the exact-founder API, after the provider-safe projection. */
export async function founderCommercialCases(start: Date, end: Date) {
  const [sales, renewals] = await Promise.all([collectCommercialCases("sale", start, end), collectCommercialCases("renewal", start, end)]);
  const [leads, patients] = await Promise.all([
    prisma.lead.findMany({ where: { id: { in: sales.map(r => r.entityId) } }, select: { id: true, fullName: true } }),
    prisma.patient.findMany({ where: { id: { in: renewals.map(r => r.entityId) } }, select: { id: true, fullName: true } }),
  ]);
  const names = new Map([...leads, ...patients].map(r => [r.id, r.fullName]));
  return { asOf: new Date().toISOString(), limitations: commercialLimits,
    sales: aggregateCommercial(sales.map(r => r.case), "salesCalls"), renewals: aggregateCommercial(renewals.map(r => r.case), "renewalCalls"),
    cases: [...sales, ...renewals].map(r => ({ ...r.case, name: names.get(r.entityId) || "Registro no disponible" })) };
}
