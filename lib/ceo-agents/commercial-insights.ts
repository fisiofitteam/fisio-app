/** Pure, deterministic projection of existing commercial analyses.
 * No source text, names, clinical fields or instructions may leave this boundary. */
export const insightLabels = {
  price: "Precio / presupuesto", payment: "Forma de pago", timing: "Momento de compra / disponibilidad",
  decision: "Necesita pensarlo / consultar", trust: "Confianza en la propuesta", fit: "Encaje del servicio",
  alternative: "Otras alternativas", value: "Valor y beneficios de la propuesta", support: "Acompañamiento y personalización",
  listening: "Escucha y preguntas comerciales", objections: "Gestión de objeciones", closing: "Petición de decisión",
  followup: "Seguimiento y siguiente paso", clarity: "Claridad de la oferta",
} as const;
export type InsightCode = keyof typeof insightLabels;
export type InsightGroup = "objections" | "motivations" | "strengths" | "weaknesses" | "improvements" | "nextSteps";
export const groupLabels: Record<InsightGroup, string> = { objections: "Objeciones detectadas", motivations: "Motivaciones comerciales", strengths: "Fortalezas de la llamada", weaknesses: "Oportunidades de mejora", improvements: "Mejoras sugeridas", nextSteps: "Próximos pasos recogidos" };
const rules: [InsightCode, RegExp][] = [
  ["price", /\b(precio|presupuesto|caro|cara|coste|costo|economico|economica|dinero|asequible|inversion)\b/],
  ["payment", /\b(pago|pagos|cuotas?|financiacion|financiar|fraccionar)\b/],
  ["timing", /\b(tiempo|horarios?|disponibilidad|ahora|posponer|aplazar|momento)\b/],
  ["decision", /\b(pensar|pensarlo|consultar|pareja|decision|decidir|indecision|dudas)\b/],
  ["trust", /\b(confianza|credibilidad|testimonios?|garantias?|desconfianza)\b/],
  ["fit", /\b(encaje|encaja|online|presencial|modalidad)\b/],
  ["alternative", /\b(alternativas?|competencia|comparar|comparacion)\b/],
  ["value", /\b(valor|beneficios?|propuesta|diferenciacion)\b/],
  ["support", /\b(acompanamiento|personalizacion|personalizado|personalizada|soporte)\b/],
  ["listening", /\b(escucha|empatia|preguntas?|rapport|interrumpir|interrumpe)\b/],
  ["objections", /\b(objeciones?|rebatir)\b/],
  ["closing", /\b(cierre|cerrar|compromiso|decision)\b/],
  ["followup", /\b(seguimiento|follow.?up|proximo paso|siguiente paso|recordatorio|contactar)\b/],
  ["clarity", /\b(claridad|explicar|explicacion|oferta|condiciones|duracion|programa)\b/],
];
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const object = (s: string | null) => { try { const o = JSON.parse(s || "null"); return o && typeof o === "object" && !Array.isArray(o) ? o as Record<string, unknown> : {}; } catch { return {}; } };
export type CommercialSummary = { salesKeyPoints: string | null; coachingKeyPoints: string | null; outcome: string | null; noTranscript: boolean; generatedAt: Date; updatedAt: Date };
export type CommercialCase = {
  ref: string; kind: "sale" | "renewal"; outcome: "won" | "lost"; when: string;
  basis: "crm_decision" | "renewal_record" | "expired_without_renewal";
  reason: "price" | "fit" | "ghosting" | "other" | null;
  analysis: "available" | "unavailable"; analyzedAt: string | null; callAt: string | null;
  association: "direct" | "temporal" | "none"; outcomeMismatch: boolean;
  topics: Partial<Record<InsightGroup, InsightCode[]>>; unclassified: number;
};
export const reasonLabels = { price: "Precio", fit: "No encaja", ghosting: "Sin respuesta", other: "Otro motivo registrado, sin detalle categorizado" };
export function recordedReason(raw: string | null): CommercialCase["reason"] {
  return ({ precio: "price", no_encaja: "fit", ghosting: "ghosting", otro: "other" } as const)[raw as "precio"] || null;
}
export function commercialProjection(summary: CommercialSummary | null, kind: CommercialCase["kind"], outcome: CommercialCase["outcome"]) {
  const sales = object(summary?.salesKeyPoints || null), coaching = object(summary?.coachingKeyPoints || null);
  const topics: CommercialCase["topics"] = {}; let unclassified = 0, items = 0;
  if (summary && !summary.noTranscript) for (const group of Object.keys(groupLabels) as InsightGroup[]) {
    // Renewal coaching mixes clinical and commercial observations. Only vocabulary from this allowlist survives.
    const raw = ["strengths", "weaknesses", "improvements"].includes(group) ? coaching[group] : sales[group];
    if (!Array.isArray(raw)) continue;
    const codes = new Set<InsightCode>();
    for (const item of raw.slice(0, 30)) {
      if (typeof item !== "string" || !item.trim()) continue;
      const text = normalize(item.slice(0, 3000));
      if (/^(ningun[ao]?s?\b|no (?:hay|se (?:detectan|identifican|mencionan))\b|sin (?:objeciones|debilidades|mejoras)\b)/.test(text)) continue;
      items++;
      const matches = rules.filter(([, pattern]) => pattern.test(text));
      if (!matches.length) unclassified++;
      matches.forEach(([code]) => codes.add(code));
    }
    if (codes.size) topics[group] = [...codes];
  }
  const decision = kind === "renewal" ? sales.decision : summary?.outcome;
  const inferred = ["won", "renewed", "cerrado"].includes(String(decision)) ? "won" : ["lost", "renewal_lost", "rechazado"].includes(String(decision)) ? "lost" : null;
  const hasStructuredAnalysis = ["objections", "motivations", "nextSteps"].some(k => Array.isArray(sales[k])) || ["strengths", "weaknesses", "improvements"].some(k => Array.isArray(coaching[k]));
  const available = !!summary && !summary.noTranscript && (items > 0 || hasStructuredAnalysis);
  return { topics, unclassified, analysis: available ? "available" as const : "unavailable" as const,
    analyzedAt: available ? summary!.updatedAt.toISOString() : null, outcomeMismatch: !!inferred && inferred !== outcome };
}
export type CommercialPattern = { key: string; group: InsightGroup | "recordedReason"; label: string; won: number; lost: number; cases: string[] };
export type CommercialInsights = {
  version: 1; total: number; analyzed: number; withoutAnalysis: number; unknownLossReason: number; unclassifiedCases: number;
  patterns: CommercialPattern[]; cases: CommercialCase[]; omittedCases: number; omittedPatterns: number;
};
/** Guard explicit directional claims; this is not a general semantic/causal verifier. */
export function contradictoryCommercialComparisons(text: string, sources: { commercial?: CommercialInsights; retention?: CommercialInsights }): boolean {
  const topicNames: Partial<Record<InsightCode, RegExp>> = {
    price: /\b(precio|presupuesto)\b/, payment: /\b(pagos?|cuotas?)\b/,
    timing: /\b(timing|disponibilidad|momento de compra)\b/, decision: /\b(pensarlo|consultarlo)\b/,
    trust: /\b(confianza|credibilidad)\b/, fit: /\bencaje\b/, alternative: /\balternativas?\b/,
    listening: /\bescucha\b/, followup: /\b(seguimiento|follow.?up|siguiente paso)\b/, clarity: /\bclaridad\b/,
  };
  for (const raw of text.split(/[\n.!?;]+/)) {
    const statement = normalize(raw);
    const claim = /(?:aparec\w*|mencion\w*|observ\w*|detect\w*|presen\w*|concentr\w*|frecuen\w*)[^.;\n]{0,50}\bmas\b[^.;\n]{0,40}\b(?:en|entre)\s+(?:las?\s+)?(ganad[ao]s|perdid[ao]s)/.exec(statement);
    if (!claim || /\b(no consta|no sabemos|no se puede|no demuestra|comprobar si|investigar si|hipotesis)\b/.test(statement)) continue;
    const relevant = /renovacion/.test(statement) ? [sources.retention] : /\bventas?\b/.test(statement) ? [sources.commercial] : Object.values(sources);
    const patterns = relevant.flatMap(s => s?.patterns || []);
    const group = /\bobjeciones?\b/.test(statement) ? "objections" : /\bfortalezas?\b/.test(statement) ? "strengths" : /\bmejoras?\b/.test(statement) ? "improvements" : /\bdebilidades?\b/.test(statement) ? "weaknesses" : null;
    for (const [code, names] of Object.entries(topicNames)) {
      if (!names.test(statement)) continue;
      const candidates = patterns.filter(p => p.key.endsWith("_" + code) && (!group || p.group === group));
      // Do not infer the contents of omitted patterns. Reject only a known contradiction.
      if (candidates.length && candidates.every(p => claim[1].startsWith("ganad") ? p.won <= p.lost : p.lost <= p.won)) return true;
    }
  }
  return false;
}
/** Counts cover the full cohort. Examples are bounded, failures first; never infer why from an objection alone. */
export function aggregateCommercial(cases: CommercialCase[], prefix: string): CommercialInsights {
  const patterns = new Map<string, CommercialPattern>();
  for (const c of cases) {
    const add = (group: CommercialPattern["group"], code: string, label: string) => {
      const key = `${prefix}_${group}_${code}`;
      const p = patterns.get(key) || { key, group, label, won: 0, lost: 0, cases: [] };
      p[c.outcome]++; if (p.cases.length < 3) p.cases.push(c.ref); patterns.set(key, p);
    };
    if (c.reason && c.outcome === "lost") add("recordedReason", c.reason, reasonLabels[c.reason]);
    for (const [group, codes] of Object.entries(c.topics)) for (const code of codes) add(group as InsightGroup, code, insightLabels[code]);
  }
  const examples = [...cases].sort((a, b) => (a.outcome === "lost" ? 0 : 1) - (b.outcome === "lost" ? 0 : 1) || a.ref.localeCompare(b.ref)).slice(0, 4);
  return { version: 1, total: cases.length, analyzed: cases.filter(c => c.analysis === "available").length,
    withoutAnalysis: cases.filter(c => c.analysis !== "available").length,
    unknownLossReason: cases.filter(c => c.outcome === "lost" && !c.reason).length,
    unclassifiedCases: cases.filter(c => c.unclassified > 0).length,
    patterns: [...patterns.values()].sort((a, b) => Number(b.group === "recordedReason") - Number(a.group === "recordedReason") || b.lost + b.won - a.lost - a.won || a.key.localeCompare(b.key)).slice(0, 12),
    cases: examples, omittedCases: Math.max(0, cases.length - examples.length), omittedPatterns: Math.max(0, patterns.size - 12) };
}
