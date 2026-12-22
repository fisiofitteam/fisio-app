import {
  ACTIVITIES,
  NO_CLASS_QUESTION,
  answerText,
  isOpen,
  type Answers,
  type Question,
} from "./contracts";

// A person can ask about several things in the same question. Match literal
// vocabulary locally, without sending health information to another service.
const topics: [string, RegExp][] = [
  [
    "Peso y carga",
    /\b(pesos?|cargas?|kilos?|kgs?|intensidad|porcentaje|cargar|pesad[oa]s?)\b/,
  ],
  [
    "Volumen y frecuencia",
    /\b(series?|reps?|repeticiones|repeticion|rondas?|volumen|veces|frecuencia|semanal|dias|descans\w*|fatiga)\b/,
  ],
  [
    "Dolor y molestias",
    /\b(dolor\w*|duele\w*|duela\w*|molesti\w*|molesta\w*|pinchaz\w*|sintomas?)\b/,
  ],
  [
    "Progresión y plazos",
    /\b(progres\w*|avanz\w*|cuando|plazos?|tiempo|empezar|retomar|volver|subir|aumentar|paso\w*)\b/,
  ],
  [
    "Técnica y adaptaciones",
    /\b(tecnic\w*|adapt\w*|variant\w*|alternativ\w*|escalar|sustitu\w*|ejercici\w*|modific\w*)\b/,
  ],
  [
    "Movilidad y recorrido",
    /\b(movilidad|rango\w*|recorrido|profundidad|flexibilidad|estira\w*)\b/,
  ],
  [
    "Miedo y confianza",
    /\b(miedo\w*|confianza|insegur\w*|recaid\w*|recaer|recaig\w*|temor|atrev\w*)\b/,
  ],
];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
function tagsFor(text: string) {
  const clean = normalize(text);
  const hits = topics
    .filter(([, exp]) => exp.test(clean))
    .map(([title]) => title);
  return hits.length ? hits : ["Otros temas"];
}
function hideContacts(text: string) {
  return text.replace(
    /https?:\/\/\S+|www\.\S+|\S*@\S+|\+?\d(?:[ ().-]*\d){8,}/gi,
    "[contacto]",
  );
}
type Row = {
  fromLanding: boolean;
  whatsappClicked: boolean;
  welcomeCompletedAt: Date | null;
  responses: {
    activityId: string;
    answersJson?: string;
    completedAt: Date | null;
  }[];
};
export type ReadingFilter = {
  movement: string;
  field: string;
  topic: string;
  search: string;
  page: number;
};
export const defaultReading: ReadingFilter = {
  movement: "",
  field: "classQuestion",
  topic: "",
  search: "",
  page: 0,
};
export const PAGE_SIZE = 8;
const all = ACTIVITIES.flatMap((a) => a.questions);
export const movements = all.find((q) => q.id === "movement")!.options!;
export const fields = [
  ...all
    .filter((q) => q.type === "text" || q.id === "classQuestion")
    .map((q) => ({ id: q.id, label: q.title })),
  ...all
    .filter((q) => q.other && q.id !== "classQuestion")
    .map((q) => ({
      id: q.id + "Other",
      label: "Otras respuestas · " + q.title,
    })),
];
function parseAnswers(rec: Row["responses"][number]): Answers {
  if (!rec.answersJson) return {};
  try {
    const raw = JSON.parse(rec.answersJson);
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}
function selection(q: Question, a: Answers) {
  const val = a[q.id];
  // A field may have been single-choice in an earlier questionnaire.
  const choices =
    typeof val === "string"
      ? [val]
      : q.type === "multi" && Array.isArray(val)
        ? val
        : [];
  return (q.options || []).filter((opt) => choices.includes(opt));
}
function questionStats(q: Question, submissions: Answers[]) {
  const choices = submissions.map((a) => selection(q, a));
  const options = (q.options || [])
    .map((label) => ({
      label,
      count: choices.filter((list) => list.includes(label)).length,
    }))
    .sort((a, b) => b.count - a.count);
  const answered =
    q.type === "text"
      ? submissions.filter(
          (a) => typeof a[q.id] === "string" && String(a[q.id]).trim(),
        ).length
      : choices.filter((list) => list.length > 0).length;
  return {
    id: q.id,
    title: q.title,
    multi: q.type === "multi",
    answered,
    options,
  };
}

export function buildMetrics(
  rows: Row[],
  visitors: number,
  views: number,
  now: Date,
  filter?: ReadingFilter,
) {
  const people = rows.map((row) => {
    const finished = new Map<string, Answers>();
    const started = new Set<string>();
    for (const rec of row.responses) {
      if (!ACTIVITIES.some((a) => a.id === rec.activityId)) continue;
      // A saved draft counts as participation but its content is never reported.
      started.add(rec.activityId);
      if (rec.completedAt) finished.set(rec.activityId, parseAnswers(rec));
    }
    return {
      started,
      finished,
      movement: finished.get(ACTIVITIES[0].id)?.movement,
    };
  });
  const group = filter?.movement
    ? people.filter((p) => p.movement === filter.movement)
    : people.filter((p) => p.finished.size > 0);
  const texts: string[] = [];
  const activities = ACTIVITIES.map((activity) => {
    const submitted = group
      .map((person) => person.finished.get(activity.id))
      .filter((a): a is Answers => a !== undefined);
    const questions = !filter
      ? []
      : activity.questions.map((q) => {
          if (
            filter &&
            (q.type === "text" || q.id === "classQuestion"
              ? q.id === filter.field
              : q.other && q.id + "Other" === filter.field)
          ) {
            for (const a of submitted) {
              // Keep presets and athlete-written questions together in the class inbox.
              if (
                q.id !== "classQuestion" &&
                q.other &&
                !selection(q, a).includes(q.other)
              )
                continue;
              if (q.id === "classQuestion" && a[q.id] === NO_CLASS_QUESTION)
                continue;
              const val =
                q.id === "classQuestion"
                  ? answerText(a, q.id)
                  : a[filter.field];
              if (typeof val === "string" && val.trim())
                texts.push(hideContacts(val.trim()));
            }
          }
          return questionStats(q, submitted);
        });
    return {
      id: activity.id,
      title: activity.title,
      date: activity.date,
      locked: !isOpen(activity.date, now),
      started: people.filter((p) => p.started.has(activity.id)).length,
      completed: people.filter((p) => p.finished.has(activity.id)).length,
      submissions: submitted.length,
      questions,
    };
  });

  // Preserve the full campaign as the denominator of participation. Only the
  // classroom breakdown and reading list respond to the movement selector.
  return {
    updatedAt: now.toISOString(),
    visitors,
    views,
    total: rows.length,
    landing: rows.filter((r) => r.fromLanding).length,
    whatsapp: rows.filter((r) => r.whatsappClicked).length,
    welcome: rows.filter((r) => r.welcomeCompletedAt).length,
    started: people.filter((p) => p.started.size > 0).length,
    allDone: people.filter((p) => p.finished.size === ACTIVITIES.length).length,
    group: group.length,
    activities,
    reading: filter ? readingList(texts, filter) : null,
  };
}
function readingList(texts: string[], filter: ReadingFilter) {
  const byTopic = filter.field === "classQuestion";
  const tagged = texts.map((text) => ({
    text,
    tags: byTopic ? tagsFor(text) : [],
  }));
  const labels = byTopic
    ? [...topics.map(([title]) => title), "Otros temas"]
    : [];
  const counts = labels
    .map((label) => ({
      label,
      count: tagged.filter((t) => t.tags.includes(label)).length,
    }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count);
  const search = normalize(filter.search);
  const filtered = tagged.filter(
    (t) =>
      (!byTopic || !filter.topic || t.tags.includes(filter.topic)) &&
      (!search || normalize(t.text).includes(search)),
  );
  const page = Math.min(
    filter.page,
    Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1),
  );
  return {
    total: texts.length,
    matched: filtered.length,
    topics: counts,
    page,
    items: filtered
      .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
      .map((t) => t.text),
  };
}
export type LaunchMetrics = ReturnType<typeof buildMetrics>;
