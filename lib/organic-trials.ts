import type { OrganicInsights } from "./organic-insights";
import { fromMadrid, localDay } from "./trial-reels";
export type Goal = "leads" | "follows" | "shares";
export type Cut = {
  name: string;
  video: string;
  /** Copia H.264 solo para el visor. Meta siempre lee video. */
  preview?: string;
  cover: string;
  style: string;
  due: string;
  phase: "queued" | "preparing" | "processing" | "sending" | "posted" | "stopped" | "uncertain";
  container?: string;
  gate?: string;
  media?: string;
  posted?: string;
  url?: string;
  error?: string;
  sample?: OrganicInsights;
  measured?: string;
};
export type Experiment = {
  keyword: string;
  caption: string;
  goal: Goal;
  ai: boolean;
  cuts: Cut[];
  shared?: string;
  sharedAt?: string;
  issue?: string;
};
export const hour = 3600000;
export const labels = {
  leads: "Personas que comentan la palabra",
  follows: "Seguidores",
  shares: "Compartidos",
};
export const versionNames = ["A", "B", "C", "D", "E"] as const;
export const styles = [
  "Historia de atleta",
  "Dolor concreto",
  "Frustración",
  "Demostración",
  "A cámara",
  "Humor",
  "Deseo",
  "Situación cotidiana",
  "Pregunta directa",
  "Otro",
];
export function timetable(day: string, time: string, count: number) {
  const stamp = Date.parse(fromMadrid(day + "T" + time));
  if (!Number.isFinite(stamp) || !Number.isInteger(count) || count < 2 || count > versionNames.length)
    return null;
  // Cada versión recibe su propia ventana, también al cambiar la hora de verano.
  return {
    shareAt: new Date(stamp),
    due: Array.from({ length: count }, (_, i) => new Date(stamp - (33 - i) * hour).toISOString()),
  };
}
export function calendarDate(piece: { week: { startDate: Date }; dayOfWeek: number }) {
  const day = new Date(piece.week.startDate);
  day.setUTCDate(day.getUTCDate() + piece.dayOfWeek - 1);
  return day.toISOString().slice(0, 10);
}
export function currentPiece(
  piece: {
    week: { startDate: Date };
    dayOfWeek: number;
    format: string;
    status: string;
    igMediaId: string | null;
    assignedCaseId: string | null;
    consentSigned: boolean;
  } | null,
  shareAt: Date,
) {
  return (
    !!piece &&
    ["reel", "value_reel"].includes(piece.format) &&
    !piece.igMediaId &&
    piece.status !== "published" &&
    (!piece.assignedCaseId || piece.consentSigned) &&
    calendarDate(piece) === localDay(shareAt)
  );
}
export function rate(c: Cut, g: Goal) {
  const m = c.sample;
  return m?.reach && m[g] != null ? (1000 * m[g]) / m.reach : null;
}
export function comparable(c: Cut) {
  if (!c.posted || !c.measured) return false;
  const age = Date.parse(c.measured) - Date.parse(c.posted);
  return age >= 24 * hour && age <= 24.5 * hour;
}
export function verdict(e: Experiment): { version: string | null; reason: string } {
  const none = (reason: string) => ({ version: null, reason });
  if (e.issue) return none(e.issue);
  if (e.cuts.length < 2 || e.cuts.some((c) => !c.media || !c.url || !comparable(c)))
    return none("Falta alguna versión con datos comparables a las 24 h.");
  if (e.cuts.some((c) => rate(c, e.goal) === null))
    return none("Instagram no ha devuelto el alcance o la métrica elegida para todas las versiones.");
  const sorted = [...e.cuts].sort((a, b) => rate(b, e.goal)! - rate(a, e.goal)!);
  const [first, second] = sorted;
  if (e.cuts.some((c) => c.sample!.reach! < 200) || first.sample![e.goal]! < 3)
    return none("Hay muy pocos datos para recomendar una versión.");
  const best = rate(first, e.goal)!,
    next = rate(second, e.goal)!;
  if (best <= next * 1.1) return none("Los resultados están demasiado cerca para dar una ganadora.");
  const action = e.goal === "leads" ? "personas que comentaron " + e.keyword : labels[e.goal].toLowerCase();
  return {
    version: first.name,
    reason:
      best.toLocaleString("es-ES", { maximumFractionDigits: 2 }) +
      " " +
      action +
      " por 1.000 cuentas alcanzadas.",
  };
}
// La copia de revisión queda vinculada al archivo original, incluso al cambiar
// el texto, la hora, el orden o la portada. El cliente no puede inyectar una copia.
export function retainPreviews(next: Experiment, previous: Experiment): Experiment {
  const copies = new Map(previous.cuts.map((c) => [c.video, c.preview]));
  return {
    ...next,
    cuts: next.cuts.map(({ preview, ...c }) => {
      const saved = copies.get(c.video);
      return saved ? { ...c, preview: saved } : c;
    }),
  };
}

export function cleanTrial(data: Experiment): Experiment {
  return { ...data, cuts: data.cuts.map(({ gate, container, ...c }) => c) };
}
export function organicReservations(data: Experiment) {
  return data.cuts
    .filter((c) => c.name !== data.shared && (c.media || c.phase === "sending" || c.phase === "uncertain"))
    .map((c) => ({
      mediaId: c.media || null,
      mediaKey: null,
      published: new Date(c.posted || c.due),
    }));
}
export const stageNames: Record<string, string> = {
  draft: "Borrador",
  active: "Programada",
  cancelled: "Cancelada",
  review: "Para compartir",
  shared: "Compartido",
};
export const phaseNames: Record<string, string> = {
  queued: "Pendiente",
  preparing: "Preparando",
  processing: "En proceso",
  sending: "Enviando",
  posted: "En prueba",
  stopped: "Detenida",
  uncertain: "Revisar en Instagram",
};
