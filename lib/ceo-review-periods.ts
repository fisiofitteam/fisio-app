/** Calendar periods, shared by the scheduler and UI. All boundaries are Europe/Madrid. */
export const REVIEW_KINDS = ["weekly", "monthly", "quarterly"] as const;
export type ReviewKind = typeof REVIEW_KINDS[number];
export type ReviewPeriod = { kind: ReviewKind; startDay: string; endDay: string; endExclusiveDay: string; previousStartDay: string; previousEndExclusiveDay: string; label: string; availableAt: string };
export const reviewNames: Record<ReviewKind, string> = { weekly: "Revisión semanal", monthly: "Cierre mensual", quarterly: "Cierre trimestral" };
export const REVIEW_ROLLOUT_DAY = "2026-11-30";
const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const shiftDay = (date: string, n: number) => new Date(Date.parse(date + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const shiftMonth = (date: string, n: number) => { const d = new Date(date + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
export function madridMidnight(date: string) {
  const utc = Date.parse(date + "T00:00:00Z"); let t = utc;
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
    t += utc - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  }
  return new Date(t);
}
export function periodFromStart(kind: ReviewKind, startDay: string): ReviewPeriod {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !Number.isFinite(Date.parse(startDay + "T12:00:00Z")) || new Date(startDay + "T12:00:00Z").toISOString().slice(0, 10) !== startDay) throw new Error("Fecha inválida");
  const d = new Date(startDay + "T12:00:00Z"), m = d.getUTCMonth();
  if (kind === "weekly" ? d.getUTCDay() !== 1 : d.getUTCDate() !== 1 || (kind === "quarterly" && m % 3 !== 0)) throw new Error("El periodo debe comenzar en su límite natural");
  const months = kind === "quarterly" ? 3 : 1;
  const endExclusiveDay = kind === "weekly" ? shiftDay(startDay, 7) : shiftMonth(startDay, months);
  const endDay = shiftDay(endExclusiveDay, -1);
  const fmt = (s: string) => new Date(s + "T12:00:00Z").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return { kind, startDay, endDay, endExclusiveDay, previousStartDay: kind === "weekly" ? shiftDay(startDay, -7) : shiftMonth(startDay, -months), previousEndExclusiveDay: startDay,
    label: kind === "weekly" ? `${fmt(startDay)} – ${fmt(endDay)}` : kind === "monthly" ? d.toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }) : `T${Math.floor(m / 3) + 1} · ${d.getUTCFullYear()}`,
    availableAt: new Date(madridMidnight(endExclusiveDay).getTime() + 8 * 3600000).toISOString() };
}
export function latestClosedPeriod(kind: ReviewKind, now = new Date()) {
  const today = day(now), d = new Date(today + "T12:00:00Z");
  const boundary = kind === "weekly" ? shiftDay(today, -((d.getUTCDay() + 6) % 7)) : `${today.slice(0, 4)}-${String(kind === "quarterly" ? Math.floor(d.getUTCMonth() / 3) * 3 + 1 : d.getUTCMonth() + 1).padStart(2, "0")}-01`;
  return periodFromStart(kind, kind === "weekly" ? shiftDay(boundary, -7) : shiftMonth(boundary, kind === "quarterly" ? -3 : -1));
}
export function reviewWindow(p: ReviewPeriod, previous = false) {
  return { start: madridMidnight(previous ? p.previousStartDay : p.startDay), end: new Date(madridMidnight(previous ? p.previousEndExclusiveDay : p.endExclusiveDay).getTime() - 1) };
}
export function reviewKey(p: ReviewPeriod) { return `review:${p.kind}:${p.startDay}`; }
export function periodFromKey(key: string): ReviewPeriod | null {
  const m = /^review:(weekly|monthly|quarterly):(\d{4}-\d{2}-\d{2})(?::commercial-v1)?(?::(?:ceo|cfo|cmo|cso|coo|cxo|cto))?$/.exec(key);
  try { return m ? periodFromStart(m[1] as ReviewKind, m[2]) : null; } catch { return null; }
}
export function automaticReviewsDue(now = new Date()) {
  return REVIEW_KINDS.map(kind => latestClosedPeriod(kind, now)).filter(p => p.endExclusiveDay >= REVIEW_ROLLOUT_DAY && Date.parse(p.availableAt) <= now.getTime());
}
export function reviewInstruction(p: ReviewPeriod) {
  const focus = p.kind === "weekly" ? "Qué cambió, qué merece atención y qué tres prioridades conviene revisar esta semana." : p.kind === "monthly" ? "Balance del mes: cobros, gasto validado, ventas, renovaciones y resultado de decisiones anteriores. Propón los ajustes del próximo mes." : "Balance estratégico del trimestre: evolución frente al anterior, hipótesis y experimentos, aprendizajes y prioridades para el siguiente trimestre.";
  return `${reviewNames[p.kind]} · ${p.label}. Periodo cerrado ${p.startDay} a ${p.endDay}, comparado con el periodo natural anterior. ${focus} Distingue el resultado del periodo de saldos, previsiones y capacidad actuales. No uses objetivos de 30 días para semanas, meses o trimestres. Máximo tres recomendaciones: motivo, siguiente paso verificable, responsable por rol y cuándo revisar el resultado; no inventes metas numéricas. Si no hay cambios relevantes, dilo y evita tareas de relleno. El CEO sintetiza los departamentos; no repitas cada informe. Ninguna propuesta autoriza ni ejecuta acciones.`;
}
