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
  hint?: string;
};
export type Activity = {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  date: string;
  questions: Question[];
};
export const NO_CLASS_QUESTION = "De momento no tengo dudas";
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
        title: "Si pudieras recuperar un movimiento, ¿cuál elegirías?",
        hint: "Elige el que más echas de menos. Lo usaremos como ejemplo durante el reto.",
        type: "single",
        options: [
          "Snatch",
          "Dominadas",
          "Toes-to-bar",
          "Press",
          "Handstand push-ups",
          "Jerk",
          "Overhead squat",
          "Bar muscle-up",
          "Ring muscle-up",
          "Flexiones",
          "Burpees",
          "Otro",
        ],
        other: "Otro",
      },
      {
        id: "duration",
        title: "¿Cuánto tiempo llevas con molestias en el hombro?",
        type: "single",
        options: [
          "Menos de un mes",
          "De 1 a menos de 3 meses",
          "De 3 a menos de 6 meses",
          "De 6 a 12 meses",
          "Más de un año",
          "No lo tengo claro",
        ],
      },
      {
        id: "training",
        title: "Cuando ese movimiento sale en la pizarra, ¿qué sueles hacer?",
        hint: "Si depende del día, marca lo que haces más a menudo.",
        type: "single",
        options: [
          "Lo hago como siempre, aunque me moleste",
          "Bajo el peso",
          "Hago menos repeticiones",
          "Hago una versión más sencilla",
          "Lo cambio por otro ejercicio",
          "Ese día no voy al box",
          "He dejado de entrenar",
          "Otra cosa",
        ],
        other: "Otra cosa",
      },
      {
        id: "tried",
        title: "¿Qué has probado hasta ahora para recuperar el hombro?",
        type: "multi",
        options: [
          "Descanso",
          "Cambios en el entrenamiento",
          "Ejercicios de rehabilitación",
          "Movilidad o estiramientos",
          "Entrenamiento de fuerza progresivo",
          "Masaje",
          "Punción seca",
          "Electrólisis",
          "Infiltraciones",
          "Medicación",
          "Otros",
          "Todavía nada",
        ],
        exclusive: "Todavía nada",
        other: "Otros",
      },
      {
        id: "evolution",
        title: "¿Qué ha pasado con las molestias desde que empezaron?",
        type: "single",
        options: [
          "Voy mejorando",
          "Mejoro al descansar, pero vuelven al retomar el movimiento",
          "En el calentamiento voy bien, pero en el WOD me molesta",
          "Ahora solo me molesta al subir kilos o repeticiones",
          "Entreno bien, pero me molesta después o al día siguiente",
          "Apenas noto cambios",
          "Cada vez me limita más",
          "Va por épocas y no sé por qué",
          "Aún no he vuelto a probar el movimiento",
          "No sé cómo valorarlo",
        ],
      },
      {
        id: "obstacles",
        title: "¿Qué te está costando más para volver a hacerlo?",
        type: "multi",
        max: 3,
        options: [
          "Saber por dónde empezar",
          "Adaptar el WOD",
          "Elegir el peso y las repeticiones",
          "Decidir si seguir cuando me molesta",
          "Saber cuándo avanzar",
          "Volver a probarlo sin miedo",
          "Encajar la rehabilitación con los entrenos",
          "Mantener la constancia",
          "Encontrar a alguien que entienda cómo entreno",
          "Otro",
          "De momento lo tengo claro",
        ],
        exclusive: "De momento lo tengo claro",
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
      "Piensa en cómo te afecta el hombro dentro y fuera del box y en lo que echas de menos.",
    questions: [
      {
        id: "moments",
        title: "¿En qué momentos estás más pendiente del hombro?",
        type: "multi",
        options: [
          "Al mirar la pizarra",
          "Al decidir si me apunto a clase",
          "Durante el calentamiento",
          "Al aumentar el peso",
          "Cuando llevo varias rondas",
          "En un WOD por parejas",
          "Cuando me proponen una competi",
          "Al ver a mi grupo entrenar sin mí",
          "Después de entrenar o al día siguiente",
          "Fuera del box",
          "Otros",
          "Ya no estoy pendiente del hombro",
        ],
        exclusive: "Ya no estoy pendiente del hombro",
        other: "Otros",
      },
      {
        id: "miss",
        title: "¿Qué es lo que más te fastidia de esta situación?",
        type: "multi",
        hint: "Marca todas las opciones que encajen contigo.",
        options: [
          "Perderme movimientos que me gustan",
          "Tener que mirar qué toca antes de apuntarme",
          "Tener que dejarle parte del WOD a mi compañero",
          "Compararme con lo que hacía antes",
          "No saber cuánto durará",
          "Sentir que no avanzo",
          "Tener que adaptar el entreno casi a diario",
          "Haber dejado de ir al box",
          "Otra cosa",
          "No me supone un gran problema",
        ],
        other: "Otra cosa",
      },
      {
        id: "feeling",
        title: "¿Cómo te sientes en esos momentos?",
        type: "multi",
        hint: "Marca todas las opciones que encajen contigo.",
        options: [
          "Frustración",
          "Inseguridad",
          "Miedo a que vaya a más",
          "Impotencia",
          "Me agobia tener que decidir qué hacer",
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
        title: "Fuera del box, ¿en qué lo notas?",
        type: "multi",
        options: [
          "Al dormir o tumbarme de lado",
          "Al vestirme o asearme",
          "Al coger algo de un estante alto",
          "Al cargar la compra o coger a mis hijos en brazos",
          "En el trabajo",
          "Al practicar otro deporte",
          "En mi estado de ánimo",
          "Otra cosa",
          "No especialmente",
        ],
        other: "Otra cosa",
        exclusive: "No especialmente",
      },
      {
        id: "situation",
        title:
          "¿Cómo dirías que te sientes respecto a tu dolor, lesión o situación actual?",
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
      "Piensa en un entreno que te gustaría volver a hacer. En tres preguntas podrás marcar una opción y en dos te pediremos una frase.",
    questions: [
      {
        id: "setting",
        title: "¿Dónde te gustaría volver a hacer ese movimiento?",
        hint: "Piensa en el movimiento que quieres recuperar.",
        type: "single",
        options: [
          "En el calentamiento o la técnica",
          "En la parte de fuerza",
          "En un WOD individual",
          "En un WOD por parejas o en equipo",
          "En una clase completa, sin tener que cambiarlo",
          "Por mi cuenta en el open box",
          "En varios entrenos de la misma semana",
          "En una competi",
          "Otra situación",
        ],
        other: "Otra situación",
      },
      {
        id: "future",
        title: "¿Qué te gustaría poder hacer exactamente?",
        hint: "Por ejemplo, repartirnos las dominadas del sábado a medias.",
        type: "text",
      },
      {
        id: "meaning",
        title: "¿Por qué es importante para ti conseguirlo?",
        type: "single",
        options: [
          "Quiero volver a disfrutar entrenando",
          "Echo de menos entrenar con mi gente",
          "Quiero dejar de estar pendiente del hombro",
          "Quiero volver a confiar en mi cuerpo",
          "Quiero apuntarme a clase sin mirar antes el WOD",
          "Quiero recuperar los kilos o las repeticiones que hacía",
          "Quiero poder decir que sí a una competi con mis compañeros",
          "Me apetece volver a ponerme a prueba",
          "Otro motivo",
        ],
        other: "Otro motivo",
      },
      {
        id: "firstWin",
        title:
          "Antes de llegar a ese objetivo, ¿qué sería un primer avance para ti?",
        hint: "Por ejemplo, volver a colgarme de la barra con confianza.",
        type: "text",
      },
      {
        id: "classQuestion",
        title: "¿Qué duda te gustaría resolver en la clase del jueves?",
        hint: "Puedes marcar una pregunta o escribir la tuya.",
        type: "single",
        options: [
          "¿Por dónde empiezo si llevo tiempo sin hacerlo?",
          "¿Cómo adapto el WOD mientras tanto?",
          "¿Cuándo puedo subir el peso o hacer más repeticiones?",
          "¿Qué hago si vuelve a molestarme el hombro?",
          "¿Cómo paso de hacerlo en el calentamiento a meterlo en un WOD?",
          "¿Cómo sé si me he pasado si el dolor aparece al día siguiente?",
          "¿Cuántos días a la semana puedo practicarlo?",
          "¿Cómo vuelvo a probarlo si tengo miedo de recaer?",
          "Quiero escribir mi pregunta",
          NO_CLASS_QUESTION,
        ],
        other: "Quiero escribir mi pregunta",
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
    let value = answers[q.id];
    // Keep an earlier single choice when a saved Tuesday activity is reopened.
    if (
      q.type === "multi" &&
      (q.id === "miss" || q.id === "feeling") &&
      typeof value === "string" &&
      value
    ) {
      value = [value];
      answers[q.id] = value;
    }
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
        throw new Error("Escribe tu respuesta para continuar.");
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
  const other = ACTIVITIES.flatMap((a) => a.questions).find(
    (q) => q.id === key,
  )?.other;
  const display = (v: string) =>
    other && v === other ? String(answers[`${key}Other`] || v) : v;
  return Array.isArray(value)
    ? value.map(display).join(", ")
    : display(value || "");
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
