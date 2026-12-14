import { z } from "zod";

export const CAMPAIGN = "recupera-enero-2027";
export const CONSENT_VERSION = "recupera-2027-v1";
export const SEEN_COOKIE = "ff-recupera-2027-seen";
export const AUDIENCE_END = "2027-02-01T00:00:00+01:00";
export const TIMEZONE = "Europe/Madrid";
export type Question = {
  id: string;
  title: string;
  type: "single" | "multi" | "text";
  options?: string[];
  exclusive?: string;
  max?: number;
  other?: string;
};
export type Activity = {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  date: string;
  questions: Question[];
};
export const ACTIVITIES: Activity[] = [
  {
    id: "punto-partida",
    title: "Tu punto de partida",
    eyebrow: "Actividad 01",
    date: "2027-01-11T00:00:00+01:00",
    description:
      "Vamos a ponerle nombre a lo que quieres recuperar y a lo que hoy te lo pone difícil.",
    questions: [
      {
        id: "movement",
        title: "¿Qué movimiento te gustaría recuperar durante este proceso?",
        type: "single",
        options: [
          "Snatch",
          "Dominadas",
          "Toes-to-bar",
          "Press",
          "Handstand push-ups",
          "Otro",
        ],
        other: "Otro",
      },
      {
        id: "duration",
        title: "¿Cuánto tiempo llevas con molestias en el hombro?",
        type: "single",
        options: [
          "Menos de 3 meses",
          "De 3 a 6 meses",
          "De 6 a 12 meses",
          "Más de un año",
          "No lo tengo claro",
        ],
      },
      {
        id: "training",
        title: "¿Cómo estás entrenando ahora?",
        type: "single",
        options: [
          "Entreno con molestias",
          "Adapto algunos ejercicios",
          "Evito varios movimientos",
          "He dejado de entrenar",
        ],
      },
      {
        id: "tried",
        title: "¿Qué has probado hasta ahora?",
        type: "multi",
        options: [
          "Masaje",
          "Punción seca",
          "Electrólisis",
          "Infiltraciones",
          "Descanso",
          "Ejercicios de rehabilitación",
          "Cambios en el entrenamiento",
          "Otros",
          "Todavía nada",
        ],
        exclusive: "Todavía nada",
        other: "Otros",
      },
      {
        id: "evolution",
        title: "¿Cómo describirías tu evolución hasta hoy?",
        type: "single",
        options: [
          "Voy mejorando",
          "Mejoro, pero vuelvo a encontrar dificultades",
          "Apenas noto cambios",
          "Va por épocas",
          "No sé cómo valorarlo",
        ],
      },
      {
        id: "obstacles",
        title: "¿Qué te está costando más ahora mismo?",
        type: "multi",
        max: 3,
        options: [
          "Saber qué hacer",
          "Organizarme",
          "Mantener la constancia",
          "Volver a probar",
          "Saber cuándo avanzar",
          "Encontrar ayuda",
          "Otro",
        ],
        other: "Otro",
      },
    ],
  },
  {
    id: "echas-menos",
    title: "Lo que estás echando de menos",
    eyebrow: "Actividad 02",
    date: "2027-01-12T00:00:00+01:00",
    description:
      "Más allá del ejercicio que adaptas: cómo lo estás viviendo y qué te gustaría volver a disfrutar.",
    questions: [
      {
        id: "moments",
        title: "¿En qué momentos notas más esta limitación?",
        type: "multi",
        options: [
          "Al mirar la pizarra",
          "Durante el calentamiento",
          "Al aumentar el peso",
          "Entrenando con compañeros",
          "Después de entrenar",
          "Fuera del box",
          "Otros",
        ],
        other: "Otros",
      },
      {
        id: "miss",
        title: "¿Qué es lo que más te fastidia de tener que adaptar?",
        type: "single",
        options: [
          "Perderme movimientos que me gustan",
          "No entrenar como quiero",
          "No saber cuánto durará",
          "Sentir que no avanzo",
          "Tener que decidir cambios constantemente",
          "Otra cosa",
          "No me supone un gran problema",
        ],
        other: "Otra cosa",
      },
      {
        id: "feeling",
        title: "¿Cómo te sientes cuando aparece esa situación?",
        type: "single",
        options: [
          "Frustración",
          "Inseguridad",
          "Rabia",
          "Desmotivación",
          "Tranquilidad porque sé cómo gestionarla",
          "Depende del día",
          "Otra respuesta",
        ],
        other: "Otra respuesta",
      },
      {
        id: "outside",
        title: "¿También te está afectando fuera del entrenamiento?",
        type: "multi",
        options: [
          "Descanso",
          "Trabajo",
          "Actividades cotidianas",
          "Ocio",
          "Estado de ánimo",
          "No especialmente",
        ],
        exclusive: "No especialmente",
      },
      {
        id: "situation",
        title:
          "Piensa en una situación reciente: ¿qué te habría gustado poder hacer?",
        type: "text",
      },
    ],
  },
  {
    id: "vuelta-box",
    title: "Tu vuelta al box",
    eyebrow: "Actividad 03",
    date: "2027-01-13T00:00:00+01:00",
    description:
      "Escribe cómo te gustaría volver a entrenar. Una o dos frases por respuesta; esto es para ti.",
    questions: [
      {
        id: "future",
        title: "Dentro de unos meses, me gustaría poder…",
        type: "text",
      },
      {
        id: "meaning",
        title: "Eso sería importante para mí porque…",
        type: "text",
      },
      {
        id: "firstWin",
        title: "Una primera mejora que me haría ilusión sería…",
        type: "text",
      },
      {
        id: "classQuestion",
        title: "¿Qué pregunta quieres llevarte a la clase del jueves?",
        type: "text",
      },
    ],
  },
];

const videoUrl = z
  .string()
  .max(2000)
  .refine(
    (v) => !v || !!videoSource(v),
    "Usa un enlace de YouTube, Vimeo, Loom, Google Drive o un vídeo MP4/WebM HTTPS.",
  );
const httpsUrl = z
  .string()
  .max(2000)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  });
// Only direct group invitations can be used as the post-registration destination.
export const whatsAppInvite = z
  .string()
  .trim()
  .max(512)
  .refine(
    (value) =>
      !value ||
      /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,64}\/?(?:\?[A-Za-z0-9_.=&%-]+)?$/.test(
        value,
      ),
    "Pega el enlace de invitación del grupo de WhatsApp del reto.",
  );
export const configSchema = z
  .object({
    registrationOpen: z.boolean(),
    whatsappUrl: whatsAppInvite.default(""),
    welcomeVideo: videoUrl,
    activityVideos: z
      .object({
        "punto-partida": videoUrl,
        "echas-menos": videoUrl,
        "vuelta-box": videoUrl,
      })
      .strict(),
    liveUrl: httpsUrl,
  })
  .strict();
export type LaunchConfig = z.infer<typeof configSchema>;
export const DEFAULT_CONFIG: LaunchConfig = {
  registrationOpen: false,
  whatsappUrl: "",
  welcomeVideo: "",
  activityVideos: { "punto-partida": "", "echas-menos": "", "vuelta-box": "" },
  liveUrl: "",
};
export const CLASS_DATE = "2027-01-14T19:30:00+01:00";
export const isOpen = (date: string, now: Date) =>
  now.getTime() >= Date.parse(date);
export function formatDate(date: string, time = false) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: TIMEZONE,
    day: "numeric",
    month: "long",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(date));
}
export type Answers = Record<string, string | string[]>;
export type SavedResponse = {
  answers: Answers;
  step: number;
  revision: number;
  completedAt: string | null;
};
export type ActivityDTO = Omit<Activity, "questions"> & {
  questions: Question[];
  locked: boolean;
  video: string;
  response: SavedResponse | null;
};
export type LaunchState = {
  now: string;
  registrationOpen: boolean;
  whatsappUrl: string;
  identity: { name: string } | null;
  enrolled: boolean;
  welcomeCompleted: boolean;
  welcomeVideo: string;
  activities: ActivityDTO[];
  liveUrl: string;
  classOpen: boolean;
};

export function validateAnswers(
  activity: Activity,
  input: unknown,
  complete: boolean,
): Answers {
  const answers = z
    .record(
      z.string(),
      z.union([z.string().max(1200), z.array(z.string().max(200)).max(12)]),
    )
    .parse(input);
  const keys = new Set(
    activity.questions.flatMap((q) => [
      q.id,
      ...(q.other ? [`${q.id}Other`] : []),
    ]),
  );
  if (Object.keys(answers).some((k) => !keys.has(k)))
    throw new Error("Hay una respuesta no válida.");
  for (const q of activity.questions) {
    const value = answers[q.id];
    if (
      value === undefined ||
      value === "" ||
      (Array.isArray(value) && !value.length)
    ) {
      if (complete)
        throw new Error(
          "Responde todas las preguntas antes de completar la actividad.",
        );
      continue;
    }
    if (q.type === "text") {
      if (typeof value !== "string" || !value.trim())
        throw new Error("Escribe una respuesta breve.");
    } else {
      const selected = Array.isArray(value) ? value : [value];
      if (
        (q.type === "single" && typeof value !== "string") ||
        (q.type === "multi" && !Array.isArray(value)) ||
        selected.some((v) => !q.options?.includes(v)) ||
        new Set(selected).size !== selected.length ||
        selected.length > (q.max || 12) ||
        (q.exclusive && selected.includes(q.exclusive) && selected.length > 1)
      )
        throw new Error("Revisa las opciones seleccionadas.");
      if (
        complete &&
        q.other &&
        selected.includes(q.other) &&
        !(
          typeof answers[`${q.id}Other`] === "string" &&
          String(answers[`${q.id}Other`]).trim()
        )
      )
        throw new Error("Completa la opción «Otro».");
    }
    if (
      q.other &&
      answers[`${q.id}Other`] !== undefined &&
      typeof answers[`${q.id}Other`] !== "string"
    )
      throw new Error("Escribe una respuesta breve.");
  }
  return answers;
}
export function answerText(answers: Answers, key: string) {
  const value = answers[key];
  return Array.isArray(value)
    ? value
        .map((v) =>
          /^(Otro|Otros|Otra cosa|Otra respuesta)$/.test(v)
            ? String(answers[`${key}Other`] || v)
            : v,
        )
        .join(", ")
    : /^(Otro|Otros|Otra cosa|Otra respuesta)$/.test(String(value))
      ? String(answers[`${key}Other`] || value)
      : String(value || "");
}
export function videoSource(
  value: string,
): { kind: "iframe" | "video"; url: string } | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const host = u.hostname.replace(/^www\./, "");
    let id = "";
    if (host === "drive.google.com") {
      id = u.pathname.match(/^\/file\/d\/([\w-]{15,})(?:\/|$)/)?.[1] || "";
      return id
        ? {
            kind: "iframe",
            url: `https://drive.google.com/file/d/${id}/preview`,
          }
        : null;
    }
    if (["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) {
      id =
        host === "youtu.be"
          ? u.pathname.slice(1)
          : u.searchParams.get("v") || u.pathname.split("/").pop() || "";
      return /^[\w-]{11}$/.test(id)
        ? {
            kind: "iframe",
            url: `https://www.youtube-nocookie.com/embed/${id}`,
          }
        : null;
    }
    if (["vimeo.com", "player.vimeo.com"].includes(host)) {
      id = u.pathname.split("/").pop() || "";
      return /^\d+$/.test(id)
        ? { kind: "iframe", url: `https://player.vimeo.com/video/${id}` }
        : null;
    }
    if (host === "loom.com") {
      id = u.pathname.split("/").pop() || "";
      return /^[a-f0-9]{32}$/.test(id)
        ? { kind: "iframe", url: `https://www.loom.com/embed/${id}` }
        : null;
    }
    return /\.(mp4|webm)$/i.test(u.pathname)
      ? { kind: "video", url: u.toString() }
      : null;
  } catch {
    return null;
  }
}
