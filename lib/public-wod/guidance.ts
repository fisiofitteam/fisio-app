import { z } from "zod";
import type { Feedback } from "./contracts";

export const REVIEW_WORKOUTS = 6;
export const REVIEW_PROMPT_ID = "review-question";
export const GUIDANCE_TRIGGERS = {
  welcome: "Primera entrada",
  adaptation: "Primera adaptación",
  feedback: "Primer registro posterior",
  review: "Revisión de 6 entrenamientos: igual o peor",
} as const;
export const GUIDANCE_ACTIONS = {
  none: "Sin botón adicional", adapt: "Abrir el adaptador", feedback: "Abrir mis sensaciones", case: "Hablar sobre mi caso por WhatsApp",
} as const;

// Only known video providers can become iframes. Direct files use the native player.
export function guidanceVideo(input: string): { kind: "embed" | "file"; src: string } | null {
  if (!input) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(host)) {
      const id = host === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})\/?$/)?.[1];
      if (id && /^[\w-]{11}$/.test(id)) return { kind: "embed", src: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(host)) {
      const match = url.pathname.match(/^\/(?:video\/)?(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/);
      const hash = url.searchParams.get("h") || match?.[2];
      if (match && (!hash || /^[a-zA-Z0-9]+$/.test(hash))) return { kind: "embed", src: `https://player.vimeo.com/video/${match[1]}${hash ? `?h=${hash}` : ""}` };
    }
    if (["loom.com", "www.loom.com"].includes(host)) {
      const id = url.pathname.match(/^\/(?:share|embed)\/([a-f0-9]{32})\/?$/)?.[1];
      if (id) return { kind: "embed", src: `https://www.loom.com/embed/${id}` };
    }
    if (/\.(mp4|webm)$/i.test(url.pathname) && host.includes(".") && !/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) && !host.endsWith(".local")) return { kind: "file", src: url.href };
  } catch { /* Invalid links cannot be embedded. */ }
  return null;
}

const cardIds = ["welcome", "adaptation", "feedback", "review"] as const;
export const guidanceCardSchema = z.object({
  id: z.enum(cardIds), enabled: z.boolean(), trigger: z.enum(["welcome", "adaptation", "feedback", "review"]),
  title: z.string().trim().min(3).max(120), text: z.string().trim().min(3).max(1200),
  videoUrl: z.string().trim().max(1200).refine(value => !value || !!guidanceVideo(value), "Usa un enlace HTTPS de YouTube, Vimeo, Loom o un archivo MP4/WebM."),
  action: z.enum(["none", "adapt", "feedback", "case"]), buttonLabel: z.string().trim().max(80),
}).strict().refine(card => card.action === "none" || card.buttonLabel.length > 0, "Escribe el texto del botón.");
export const guidanceConfigSchema = z.object({ cards: z.array(guidanceCardSchema).length(4).refine(cards => new Set(cards.map(card => card.id)).size === 4, "Cada tarjeta debe aparecer una sola vez.") }).strict();
export type GuidanceCard = z.infer<typeof guidanceCardSchema>;
export type GuidanceConfig = z.infer<typeof guidanceConfigSchema>;
export const DEFAULT_GUIDANCE: GuidanceConfig = { cards: [
  { id: "welcome", enabled: true, trigger: "welcome", title: "Empieza por aquí", text: "Sube una foto o pega el WOD de tu box, indica cómo está hoy tu hombro y revisa la propuesta. Después de entrenar, guarda tus sensaciones para orientar los siguientes ajustes.", videoUrl: "", action: "adapt", buttonLabel: "Adaptar un WOD" },
  { id: "adaptation", enabled: true, trigger: "adaptation", title: "Cómo leer tu adaptación", text: "Revisa la variante propuesta, la carga o el volumen y las observaciones de cada ejercicio antes de empezar. Si has hecho otra variante o dosis, indícalo al registrar tus sensaciones.", videoUrl: "", action: "none", buttonLabel: "" },
  { id: "feedback", enabled: true, trigger: "feedback", title: "Completa cómo responde tu hombro", text: "Después de entrenar, guarda el dolor y marca qué ejercicios has hecho y cuáles han molestado. Vuelve al día siguiente para completar cómo está el hombro. Esa parte se habilita 18 horas después de guardar que has terminado el WOD.", videoUrl: "", action: "feedback", buttonLabel: "Ver mis sensaciones" },
  { id: "review", enabled: true, trigger: "review", title: "Revisemos cómo te está yendo", text: "Has indicado que te notas igual o peor tras estos entrenamientos. Si sigues encontrando las mismas limitaciones o tienes dudas sobre los ajustes, podemos hablar contigo sobre tu caso y lo que necesitas.", videoUrl: "", action: "case", buttonLabel: "Hablar sobre mi caso" },
] };

export const guidanceStateSchema = z.object({
  seen: z.array(z.enum([...cardIds, REVIEW_PROMPT_ID])).max(5).default([]),
  review: z.object({ answer: z.enum(["better", "same", "worse"]), answeredAt: z.string().datetime() }).nullable().default(null),
});
export type GuidanceState = z.infer<typeof guidanceStateSchema>;
export type ReviewAnswer = NonNullable<GuidanceState["review"]>["answer"];
export function parseGuidanceState(value?: string | null): GuidanceState {
  try { const result = guidanceStateSchema.safeParse(JSON.parse(value || "{}")); if (result.success) return result.data; } catch { /* Old profiles start without seen cards. */ }
  return { seen: [], review: null };
}

export type GuidanceProgress = { hasAdaptation: boolean; hasFeedback: boolean; completeWorkouts: number };
export type GuidanceData = { cards: GuidanceCard[]; state: GuidanceState; progress: GuidanceProgress; reviewEnabled: boolean };
export function completedFeedback(value: string | null, completedAt: Date | null, now = new Date()): { hasFeedback: boolean; complete: boolean } {
  try {
    const feedback: Feedback | null = value ? JSON.parse(value) : null;
    const hasFeedback = !!(completedAt && feedback && ["better", "same", "worse"].includes(feedback.response) && Number.isInteger(feedback.painAfter) && feedback.painAfter !== null && feedback.painAfter >= 0 && feedback.painAfter <= 10 && feedback.exercises?.some(e => e.performed === "as-proposed" || e.performed === "changed"));
    return { hasFeedback, complete: hasFeedback && now.getTime() - completedAt!.getTime() >= 18 * 3600000 && ["better", "same", "worse"].includes(feedback!.nextDay) && feedback!.painNextDay !== null && Number.isInteger(feedback!.painNextDay) && feedback!.painNextDay! >= 0 && feedback!.painNextDay! <= 10 };
  } catch { return { hasFeedback: false, complete: false }; }
}
export function cardEligible(card: GuidanceCard, progress: GuidanceProgress, state: GuidanceState) {
  if (!card.enabled) return false;
  if (card.trigger === "welcome") return true;
  if (card.trigger === "adaptation") return progress.hasAdaptation;
  if (card.trigger === "feedback") return progress.hasFeedback;
  return progress.completeWorkouts >= REVIEW_WORKOUTS && (state.review?.answer === "same" || state.review?.answer === "worse");
}
