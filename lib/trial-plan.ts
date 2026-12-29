import { movementFor } from "./trial-series";
import { seriesLessons } from "./trial-lessons";
import { trialComparisons } from "./trial-learning";
import { trialExamples } from "./trial-examples";
import type { TrialReference } from "./trial-references";
import { availableClip } from "./trial-media";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { blankTrial, defaultCTA, dueAt, trialFormats, type Trial, type Variant } from "./trial-reels";
import { trialInput } from "./trial-store";

const sources = ["animation", "clip", "avatar", "camera"] as const;
type Source = (typeof sources)[number];
type Format = Variant["format"];
type Args = {
  week: string;
  count: number;
  topics: string[];
  series?: boolean;
  history: Trial[];
  references?: TrialReference[];
  signals: Record<string, number>;
  useAI: boolean;
  mix: number[];
  minLeads: number;
};
type Item = { value: Variant; caption: string; reason: string; source: Source; score: number };
type Plan = { items: Item[]; summary: string; ideas: number; usedAI: boolean };
type Motif = "barra" | "pizarra" | "crono" | "texto";
// El interés comercial sirve para ordenar. El guion se centra en una sola
// creencia del atleta y en algo que pueda reconocer en su WOD.
const beliefs = {
  adaptar: "Una adaptación permite participar hoy. ¿Qué gesto queda pendiente?",
  reposo: "Distingue estar bien en reposo de volver al gesto que molestaba.",
  confianza: "Ponle nombre a una duda del box, sin atribuirla a un caso real.",
  progresar: "Muestra un paso intermedio entre dejar el movimiento y hacer el WOD entero.",
} as const;
type Card = {
  zone: string;
  objection: string;
  theme: string;
  aliases: string;
  belief: keyof typeof beliefs;
  familiar: string;
  goal: string;
  hooks: [string, string];
  scenes: [string, string, string];
  motif: Motif;
  // La primera prueba de esta pareja conserva las palabras elegidas por Ales.
  firstPair?: boolean;
};

const cards: Card[] = [
  {
    zone: "hombro",
    objection: "miedo",
    theme: "Snatch · Recepción",
    aliases: "snatch|arrancada",
    belief: "confianza",
    familiar: "hacer un power snatch",
    goal: "recibir el snatch abajo",
    hooks: trialExamples[3].hooks,
    scenes: trialExamples[3].scenes,
    motif: "barra",
  },
  {
    zone: "lumbar",
    objection: "adaptar",
    theme: "Peso muerto · Segunda ronda",
    aliases: "peso muerto|deadlift",
    belief: "progresar",
    familiar: "hacer peso muerto en fuerza",
    goal: "repetir el peso muerto en cada ronda",
    hooks: [
      "¿Te molesta la lumbar en el peso muerto solo cuando toca WOD?",
      "La barra pesa menos en el WOD y la lumbar se queja más.",
    ],
    scenes: [
      "Cinco pesos muertos en fuerza.",
      "Cinco por ronda durante seis rondas.",
      "Ahí ya llevas treinta. También cuenta cuántas veces levantas la barra.",
    ],
    motif: "barra",
  },
  {
    zone: "hombro",
    objection: "adaptar",
    theme: "Dominadas · Enlace de kipping",
    aliases: "dominada|dominadas|kipping|pull up|pull ups",
    belief: "adaptar",
    familiar: "hacer una dominada suelta",
    goal: "enlazar dos dominadas",
    firstPair: true,
    hooks: trialExamples[0].hooks,
    scenes: trialExamples[0].scenes,
    motif: "texto",
  },
  {
    zone: "lumbar",
    objection: "tiempo",
    theme: "Remo · La vuelta del mango",
    aliases: "remo|rowing|ergometro|remar",
    belief: "progresar",
    familiar: "tirar del mango del remo",
    goal: "volver al inicio de la palada",
    hooks: trialExamples[4].hooks,
    scenes: trialExamples[4].scenes,
    motif: "crono",
  },
  {
    zone: "hombro",
    objection: "confianza",
    theme: "Handstand · La salida",
    aliases: "handstand|pino|hspu",
    belief: "confianza",
    familiar: "aguantar el pino en la pared",
    goal: "bajar del pino",
    hooks: [
      "¿Subes al pino pensando ya en cómo vas a bajar?",
      "Aguantas el pino. Lo que te da miedo es salir.",
    ],
    scenes: [
      "Puedes pasar medio minuto boca abajo.",
      "Y seguir sin fiarte del hombro al salir.",
      "Igual te importa más bajar tranquilo que aguantar otro minuto.",
    ],
    motif: "pizarra",
  },
  {
    zone: "lumbar",
    objection: "recaida",
    theme: "Kettlebell swing · La vuelta",
    aliases: "swing|kettlebell|pesa rusa",
    belief: "reposo",
    familiar: "levantar la kettlebell",
    goal: "encadenar swings",
    hooks: [
      "¿Vuelve a dolerte la lumbar en cuanto vuelven los swings?",
      "Quitas los swings y se calma la espalda. Vuelven a la pizarra y te preocupas.",
    ],
    scenes: [
      "Si llevas un mes sin tocar la kettlebell,",
      "sabes cómo estás sin hacer swings.",
      "Lo que falta por saber es cuántos toleras hoy.",
    ],
    motif: "crono",
  },
  {
    zone: "rodilla",
    objection: "miedo",
    theme: "Cajón · Subir y bajar",
    aliases: "cajon|box jump",
    belief: "confianza",
    familiar: "saltar al cajón",
    goal: "saltar desde el cajón al suelo",
    hooks: [
      "¿Saltas al cajón pensando en cómo vas a bajar?",
      "Subes al cajón de un salto. Para bajar, buscas un disco.",
    ],
    scenes: [
      "Imagina que subes al cajón más alto del box.",
      "Pero en cuanto toca bajar, dudas.",
      "Volver a fiarte de la rodilla al caer también cuenta.",
    ],
    motif: "texto",
  },
  {
    zone: "hombro",
    objection: "adaptar",
    theme: "Butterfly · El regreso",
    aliases: "butterfly|mariposa",
    belief: "adaptar",
    familiar: "hacer dominadas estrictas",
    goal: "enlazar varias butterfly",
    hooks: [
      "¿Haces dominadas estrictas porque las butterfly te molestan en el hombro?",
      "Cada vez haces más estrictas. Las butterfly siguen fuera del WOD.",
    ],
    scenes: [
      "En la estricta bajas y te quedas colgado.",
      "En la butterfly ya estás entrando en la siguiente.",
      "Ese cambio de dirección también forma parte de tu vuelta.",
    ],
    motif: "pizarra",
  },
  {
    zone: "hombro",
    objection: "adaptar",
    theme: "Toes to bar · Volver a la barra",
    aliases: "toes to bar|t2b|pies a barra",
    belief: "adaptar",
    familiar: "hacer sit-ups",
    goal: "volver a los toes to bar",
    hooks: trialExamples[1].hooks,
    scenes: trialExamples[1].scenes,
    motif: "texto",
  },
  {
    zone: "hombro",
    objection: "tiempo",
    theme: "Wall balls · La vuelta del balón",
    aliases: "wall ball|wallball|balon",
    belief: "progresar",
    familiar: "lanzar el balón a la diana",
    goal: "recoger el balón en los wall balls",
    hooks: [
      "¿Te duele el hombro al recoger el balón en los wall balls?",
      "Lanzar el balón va bien. El pinchazo llega cuando vuelve.",
    ],
    scenes: [
      "Imagina que dejas caer el balón al suelo en cada repetición.",
      "Puedes acertar en la diana diez veces",
      "sin haber practicado una sola recepción.",
    ],
    motif: "crono",
  },
  {
    zone: "lumbar",
    objection: "confianza",
    theme: "Clean · Suelo y hang",
    aliases: "clean|cargada",
    belief: "confianza",
    familiar: "hacer hang clean",
    goal: "hacer el clean desde el suelo",
    hooks: [
      "¿Te da más respeto el clean desde el suelo que desde el hang?",
      "En el hang clean te fías de la espalda. Desde el suelo dudas.",
    ],
    scenes: [
      "En el hang clean empiezas con la barra en las manos.",
      "Si el miedo aparece al despegarla del suelo,",
      "ahí tienes un objetivo muy concreto para recuperar confianza.",
    ],
    motif: "barra",
  },
  {
    zone: "rodilla",
    objection: "adaptar",
    theme: "Zancadas · El giro",
    aliases: "zancada|lunge",
    belief: "adaptar",
    familiar: "hacer zancadas en línea recta",
    goal: "girar entre zancadas",
    hooks: [
      "¿Te molesta la rodilla al girar entre zancadas?",
      "Las zancadas van bien hasta que llegas al cono.",
    ],
    scenes: [
      "En las zancadas en el sitio te ahorras el giro.",
      "Para cruzar el box de ida y vuelta",
      "también necesitas poder frenar y cambiar de dirección.",
    ],
    motif: "pizarra",
  },
  {
    zone: "hombro",
    objection: "precio",
    theme: "Push press · Volver a la barra",
    aliases: "push press|press|overhead",
    belief: "progresar",
    familiar: "hacer un push press",
    goal: "encadenar varios push press",
    hooks: [
      "¿Te duele el hombro al encadenar varios push press?",
      "El primer push press va bien. A mitad de serie te molesta el hombro.",
    ],
    scenes: [
      "Igual el primer día te basta con levantar la barra.",
      "En un WOD también vas a bajarla y volver a empujar.",
      "¿Cuántas seguidas toleras hoy?",
    ],
    motif: "barra",
  },
  {
    zone: "lumbar",
    objection: "tiempo",
    theme: "Burpees · La transición",
    aliases: "burpee|burpees",
    belief: "progresar",
    familiar: "hacer burpees paso a paso",
    goal: "levantarte de un salto en los burpees",
    hooks: [
      "¿Te molesta la espalda al levantarte del burpee de un salto?",
      "Burpees paso a paso, bien. Juntas los pies de un salto y aparece el pinchazo.",
    ],
    scenes: [
      "Puedes acabar la ronda entrando con un pie y luego el otro.",
      "Si quieres levantarte de un salto,",
      "ese es el gesto que queda pendiente.",
    ],
    motif: "crono",
  },
  {
    zone: "hombro",
    objection: "recaida",
    theme: "Fondos · Volver a las anillas",
    aliases: "fondos|anillas|ring dip",
    belief: "reposo",
    familiar: "hacer flexiones",
    goal: "hacer fondos en anillas",
    hooks: trialExamples[2].hooks,
    scenes: trialExamples[2].scenes,
    motif: "texto",
  },
  {
    zone: "lumbar",
    objection: "precio",
    theme: "Sentadilla · El inicio de la serie",
    aliases: "sentadilla|squat",
    belief: "progresar",
    familiar: "hacer una sentadilla pesada",
    goal: "encadenar sentadillas",
    hooks: [
      "¿Te molesta la lumbar en las sentadillas del WOD, pero en fuerza vas bien?",
      "Tu sentadilla más pesada va bien. Las de la última ronda te cuestan.",
    ],
    scenes: [
      "Una sentadilla pesada te dice cuánto puedes levantar una vez.",
      "Si tu objetivo son cinco rondas de diez,",
      "también te interesa cuántas puedes repetir.",
    ],
    motif: "barra",
  },
  {
    zone: "tobillo",
    objection: "confianza",
    theme: "Comba · Volver a empezar",
    aliases: "comba|dobles|double under",
    belief: "confianza",
    familiar: "hacer saltos simples",
    goal: "enlazar dobles de comba",
    hooks: [
      "¿Te da miedo volver a los dobles por el tobillo?",
      "Ya saltas a la comba. En cuanto tocan dobles, dudas.",
    ],
    scenes: [
      "Puede que ya confíes en el tobillo para caminar.",
      "Pero en el box quieres saltar, caer y volver a saltar.",
      "Esa es la confianza que buscas.",
    ],
    motif: "crono",
  },
  {
    zone: "lumbar",
    objection: "miedo",
    theme: "Fran · Transición al thruster",
    aliases: "fran|thruster|thrusters",
    belief: "progresar",
    familiar: "hacer thrusters en el calentamiento",
    goal: "enlazar los thrusters de Fran",
    hooks: [
      "¿La lumbar te da guerra en los thrusters de Fran?",
      "En el calentamiento, ni una molestia. En la ronda de quince ya piensas en la espalda.",
    ],
    scenes: [
      "Cuando empiezas la ronda de quince,",
      "ya llevas veintiún thrusters y veintiuna dominadas.",
      "Ese primer thruster es el número veintidós.",
    ],
    motif: "pizarra",
  },
];

const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const mentions = (s: string, key: string) => (" " + s + " ").includes(" " + key);
const keywords = (c: Card) => c.aliases.split("|");
const related = (c: Card, text: string) => keywords(c).some((word) => mentions(text, word));
const objections: Record<string, string[]> = {
  miedo: ["temor", "respeto", "inseguridad"],
  tiempo: ["horario", "agenda"],
  precio: ["coste", "dinero", "presupuesto"],
  online: ["distancia", "presencial"],
  confianza: ["dudas"],
  recaida: ["volver", "recaer"],
  adaptar: ["adaptacion", "escalar"],
};
function match(c: Card, s: string) {
  if (related(c, s)) return { weight: 3, label: c.theme.split(" · ")[0] };
  if ([c.objection, ...(objections[c.objection] ?? [])].some((w) => mentions(s, w)))
    return { weight: 2, label: c.objection };
  return mentions(s, c.zone) ? { weight: 1, label: c.zone } : { weight: 0, label: "" };
}
const fromFormat = (f: Format): Source =>
  f === "A cámara"
    ? "camera"
    : f === "Ilustración o avatar"
      ? "avatar"
      : f === "Planos de apoyo" || f === "Doble plano"
        ? "clip"
        : "animation";

function allocation(count: number, mix: number[]) {
  const weights =
    mix.length === 4 && mix.every((n) => Number.isFinite(n) && n >= 0) && mix.some(Boolean)
      ? mix
      : [4, 3, 2, 1];
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (count * w) / sum);
  const quota = exact.map(Math.floor);
  const order = sources.map((_, i) => i).sort((a, b) => exact[b] - quota[b] - (exact[a] - quota[a]));
  for (let i = 0, left = count - quota.reduce((a, b) => a + b, 0); i < left; i++) quota[order[i]]++;
  return quota;
}

const safe = (s: string) =>
  !/\b(kg|kilos?|diagnostic\w*|cura\w*|garant\w*|lesion\w*|herni\w*|tendin\w*|tratami\w*|pacient\w*|dolor cero|sin dolor|debes|cargas?|receta\w*|prescri\w*|recomiendo|aumenta|reduce|en una semana|haz|entrena con|prueba con|necesitas hacer|tienes que hacer|repite este ejercicio)\b/i.test(
    normal(s),
  ) && !/(https?:|@|www\.|\+\d|(?:\d[\s.-]?){7})/i.test(s);

// La revisión humana sigue siendo el último filtro. Evitamos también rescatar
// una conversación ficticia o un encargo de filmación de un guion anterior.
const editorial = (s: string) =>
  !/\b(?:videos?|grab\w*|film\w*|camara|mandame|pasame|enviame|cuentame|dime|ensen[a-z]*me|dejame ver|me (?:pasas|mandas|envias|cuentas|dices|ensenas)|nos (?:pasas|mandas|envias|cuentas|dices|ensenas)|sigueme|comenta|escribeme|privado|descansos?|descansar|descansas|en consulta|clientes?|testimonios?)\b/.test(
    normal(s),
  );
const brief = (text: string, limit: number) =>
  text.trim().split(/\s+/).length <= limit && (text.match(/\?/g)?.length ?? 0) <= 1 && editorial(text);

function controls(history: Trial[], proven: Trial[]) {
  const repeated = new Set(
    history.filter((t) => t.repeat && t.status !== "Archivado").map((t) => t.originalId),
  );
  const result = new Map<Card, Trial>();
  for (const t of proven.sort(
    (a, b) => (b.m.qualified ?? 0) - (a.m.qualified ?? 0) || (b.m.visits ?? 0) - (a.m.visits ?? 0),
  )) {
    if (
      repeated.has(t.id) ||
      !t.body.trim() ||
      !t.hook.trim() ||
      t.body.length > 1400 ||
      !brief(t.body, 40) ||
      !brief(t.scenes.join(" "), 40) ||
      !editorial(t.theme) ||
      // Solo reutilizamos el desarrollo. Los dos ganchos llevan el cierre fijo del piloto.
      !safe([t.theme, t.body, ...t.scenes].join(" "))
    )
      continue;
    const topic = normal(t.theme);
    // Una pieza previa puede referirse a dos ejercicios. Solo origina un par.
    const card = cards.find((c) => normal(c.theme) === topic) ?? cards.find((c) => related(c, topic));
    if (card) {
      if (!result.has(card)) result.set(card, t);
    } else {
      // Para temas propios no atribuir un movimiento o una objeción al atleta.
      if ([...result.values()].some((r) => normal(r.theme) === topic)) continue;
      result.set(
        {
          theme: t.theme,
          zone: ["hombro", "lumbar", "rodilla", "tobillo"].find((z) => mentions(topic, z)) ?? "otros",
          objection: "historial",
          aliases: topic,
          belief: "progresar",
          familiar: "volver al box",
          goal: "volver a tu ritmo en el WOD",
          motif: "texto",
          scenes: ["", "", ""],
          hooks: ["¿Qué te falta para volver a tu ritmo?", "Volver al box es el primer paso."],
        },
        t,
      );
    }
    if (result.size === 7) break;
  }
  return result;
}

// Del histórico solo salen patrones cerrados. No se envían a la IA textos
// originales, métricas individuales, nombres ni identificadores.
const patterns = {
  visual: "Señala un contraste que se vea en el gesto desde el primer segundo.",
  contrast: "Contrasta en segunda persona lo que sale bien con lo que molesta, sin diálogo.",
  specific: "Sitúa al atleta en una fase exacta del gesto y nombra la sensación que reconoce.",
  question: "Pregunta por una situación concreta que ocurra durante la serie.",
} as const;
const styleNames = {
  visual: "una demostración",
  contrast: "un contraste",
  specific: "una situación concreta",
  question: "una pregunta directa",
};
type Pattern = keyof typeof patterns;
function patternOf(hook: string): Pattern {
  const clean = normal(hook);
  if (/^(asi|mira|fijate|te enseno|te muestro)\b/.test(clean)) return "visual";
  if (hook.startsWith("¿")) return "question";
  if (/\b(pero|en cambio|mientras|sin embargo)\b/.test(clean) || /[.!]\s+/.test(hook)) return "contrast";
  if (hook.includes("?")) return "question";
  return "specific";
}
function inspiration(card: Card, refs: TrialReference[]) {
  // Primero un movimiento afín, luego la misma zona, por último un patrón general.
  const relevant = refs.filter((r) => related(card, normal(r.hook)));
  const zone = refs.filter((r) => mentions(normal(r.hook), card.zone));
  return [...new Set([...relevant, ...zone, ...refs].map((r) => patternOf(r.hook)))].slice(0, 2);
}
// Recupera el estilo, nunca el texto publicado. Una observación solo da pie
// a un nuevo par. Máximo dos de los cinco huecos para dejar sitio a ideas nuevas.
function seriesEvidence(args: Args, now: number) {
  const consumed = new Set(args.history.filter((t) => t.status !== "Archivado").map((t) => t.originalId));
  const candidates = trialComparisons(args.history, now);
  const selected: typeof candidates = [];
  for (const comparison of candidates) {
    if (selected.length >= Math.min(2, Math.floor(args.count / 2))) break;
    const t = comparison.winner;
    const movement = movementFor(t.theme);
    if (!movement || t.format !== "Animación IA" || t.cta !== defaultCTA || consumed.has(t.id)) continue;
    const lesson = seriesLessons[movement];
    if (
      !cards.some((c) => c.theme === t.theme) ||
      t.body !== lesson.scenes.join(" ") ||
      JSON.stringify(t.scenes) !== JSON.stringify(lesson.scenes) ||
      selected.some(({ winner }) => winner.theme === t.theme)
    )
      continue;
    selected.push(comparison);
  }
  return selected;
}

function rank(args: Args, weekIndex: number) {
  const now = Date.now();
  const minimum = Number.isFinite(args.minLeads) ? Math.max(1, Math.ceil(args.minLeads)) : 2;
  const mature = args.series
    ? []
    : args.history.filter(
        (t) =>
          t.status === "Publicado" &&
          !t.repeat &&
          dueAt(t.published, 168) <= now &&
          t.m.qualified != null &&
          t.m.visits != null,
      );
  const proven = mature.filter(
    (t) => (t.m.qualified ?? 0) >= minimum && (t.m.visits ?? 0) > 0 && t.decision !== "Descartar",
  );
  // Evitar que una sola pieza con muy poco alcance domine la comparación de formatos.
  const formats = trialFormats
    .map((format) => {
      const sample = mature.filter((t) => t.format === format && (t.m.reach ?? 0) > 0);
      const total = (key: "qualified" | "reach" | "visits") =>
        sample.reduce((s, t) => s + (t.m[key] ?? 0), 0);
      return {
        format,
        rate: (1000 * total("qualified")) / (total("reach") + 500),
        visits: total("visits"),
        leads: total("qualified"),
      };
    })
    .filter((f) => f.leads >= minimum && f.visits > 0)
    .sort((a, b) => b.rate - a.rate || b.leads - a.leads);
  const topics = args.topics.map(normal);
  const signals = Object.entries(args.signals)
    .filter(([, n]) => Number.isFinite(n) && n > 0)
    .map(([k, n]) => ({ key: normal(k), n }));
  const past = args.history.map((t) => ({ t, theme: normal(t.theme) }));
  const winners = controls(args.history, proven);
  const evidence = args.series ? seriesEvidence(args, now) : [];
  // En la serie animada, solo seleccionar guiones que coincidan con el dibujo.
  // Los resultados y las referencias ordenan las pruebas y proponen ganchos.
  const deck = args.series
    ? cards.filter((c) => movementFor(c.theme))
    : [...new Set([...cards, ...winners.keys()])];
  const options = deck
    .map((card, index) => {
      const seen = past.filter(({ theme }) => related(card, theme));
      const winner = winners.get(card);
      const lesson = args.series ? seriesLessons[movementFor(card.theme)!] : undefined;
      const learned = evidence.find((c) => c.winner.theme === card.theme);
      const style = learned && patternOf(learned.winner.hook);
      const interest = Math.max(0, ...topics.map((s) => match(card, s).weight));
      const inputs = signals
        .map(({ key, n }) => ({ n, tag: match(card, key) }))
        .filter((s) => s.tag.weight > 0)
        .sort((a, b) => b.n - a.n);
      // Cada categoría suma con rendimientos decrecientes. Una objeción o gesto
      // concreto pesa más que una mención genérica de la zona.
      const demand = inputs.reduce((sum, { n, tag }) => sum + (1 + 0.4 * tag.weight) * Math.log2(1 + n), 0);
      const focus = inputs[0]?.tag.label;
      const recent = seen.some(({ t }) => {
        const at = Date.parse(t.published || t.planned);
        return at >= Date.parse(args.week) - 14 * 86400000 && at < Date.parse(args.week) + 7 * 86400000;
      });
      const rotation = (index + weekIndex * 5) % cards.length;
      const history = winner ? 40 + Math.min(8, winner.m.qualified ?? 0) : 0;
      const refs = args.references ?? [];
      const matchIndex = refs.findIndex((r) => related(card, normal(r.hook)));
      const styles = inspiration(card, refs);
      if (style) styles.unshift(style);
      const score =
        36 +
        (learned ? (learned.metric === "follows" ? 40 : 20) : 0) +
        (matchIndex < 0 ? 0 : Math.max(1, 8 - matchIndex)) +
        history +
        interest * 7 +
        Math.min(18, Math.round(demand)) +
        Math.round((10 * rotation) / cards.length) -
        Math.min(14, seen.length * 2) -
        (recent && !winner ? 12 : 0);
      return {
        card,
        index,
        winner,
        interest,
        focus,
        score,
        rotation,
        styles,
        lesson,
        learned,
        style,
        priority: learned ? evidence.indexOf(learned) : -1,
      };
    })
    .sort((a, b) => b.score - a.score || b.rotation - a.rotation);
  // Asegurar las dos zonas prioritarias en la preselección aunque haya mucho
  // historial en una de ellas. El resto se ordena por señales y variedad.
  const chosen: typeof options = [];
  const add = (option: (typeof options)[number]) => {
    if (!chosen.includes(option)) chosen.push(option);
  };
  add(options[0]);
  for (const zone of ["hombro", "lumbar"]) add(options.find((o) => o.card.zone === zone)!);
  options.forEach(add);
  const pool = chosen.slice(0, 15);
  return { pool, formats, minimum };
}
type Picked = ReturnType<typeof rank>["pool"][number];
// Cuando se agotan las frases de autor, cambiar la pregunta o el contraste
// sobre el gesto de la propia ficha. Cada entrada funciona por sí sola.
function localOpeners({ familiar, goal, zone }: Card) {
  const part =
    zone === "lumbar"
      ? "la espalda"
      : zone === "rodilla"
        ? "la rodilla"
        : zone === "otros"
          ? "el dolor"
          : "el " + zone;
  const start = (s: string) => s[0].toUpperCase() + s.slice(1);
  return [
    `¿Qué te frena a la hora de ${goal}?`,
    `Ya puedes ${familiar}. Ahora quieres ${goal}.`,
    `¿Te molesta ${part} al ${goal}?`,
    `Una cosa es ${familiar}. Otra es ${goal}.`,
    `¿Te fías ${part.startsWith("el ") ? "del " + part.slice(3) : "de " + part} para ${goal}?`,
    `A ti lo que te importa es ${goal}.`,
    `¿Te lo piensas dos veces antes de ${goal}?`,
    `${start(familiar)} te sale. Lo que te cuesta es ${goal}.`,
    `¿Te sigue dando respeto ${goal}?`,
    `Hay un paso entre ${familiar} y ${goal}.`,
    `¿Te ves capaz de ${goal} en la última ronda?`,
    `Hoy puedes ${familiar}. Tu objetivo es ${goal}.`,
    `¿Vas pendiente ${part.startsWith("el ") ? "del " + part.slice(3) : "de " + part} cada vez que intentas ${goal}?`,
    `Ya has vuelto al box y sigues sin atreverte a ${goal}.`,
    `¿Te resulta más fácil ${familiar} que ${goal}?`,
    `${start(goal)} es lo que más echas de menos del box.`,
    `¿Te preocupa que vuelva el dolor al ${goal}?`,
    `En el box sigues entrenando. Te queda ${goal}.`,
    `¿Puedes ${familiar} pero te cuesta ${goal}?`,
    `Te toca ${goal} y ya estás pensando en ${part}.`,
    `¿Qué te cuesta más, ${familiar} o ${goal}?`,
    `En el calentamiento ya estás pensando en ${goal}.`,
    `¿Sigues evitando ${goal} por miedo a que te duela?`,
    `${start(familiar)} ya te sale. ¿Y ${goal}?`,
    `¿Hace cuánto que no te atreves a ${goal}?`,
    `Empieza el WOD y lo único que te preocupa es ${goal}.`,
    `¿Te cuesta ${goal} cuando ya estás cansado?`,
    `De ${familiar} a ${goal} hay diferencia.`,
    `¿Sigues pensando en ${part} antes de ${goal}?`,
    `Tú quieres ${goal} con la misma confianza de antes.`,
    `¿Cómo sabes si ya puedes ${goal}?`,
    `Te sale ${familiar}, pero dudas al ${goal}.`,
    `¿Puedes ${goal} sin pensar todo el rato en ${part}?`,
    `Hay días en los que hasta pensar en ${goal} te da respeto.`,
    `¿Lo que te frena en el WOD es ${goal}?`,
    `Poder ${familiar} es un avance. Aún quieres ${goal}.`,
    `¿Ya puedes ${familiar} y te falta ${goal}?`,
    `En cuanto toca ${goal}, vuelves a dudar.`,
    `¿Te da más miedo ${goal} que ${familiar}?`,
    `Lo que te impone del WOD es ${goal}.`,
    `¿Te frena el dolor al ${goal}?`,
    `Vas bien hasta que toca ${goal}.`,
    `¿Evitas ${goal} incluso los días que vas bien?`,
    `El WOD cambia para ti en cuanto toca ${goal}.`,
  ];
}

// Abrir por el detalle que la animación puede enseñar. Los textos de reserva
// también varían si la generación externa está desactivada o no responde.
const lessonHooks: Record<keyof typeof seriesLessons, string[]> = {
  kip: [
    "¿Te molesta el hombro al bajar de la primera dominada para enlazar la segunda?",
    "Diez dominadas, pero ni un solo enlace. Mira cómo las estás haciendo.",
    "Fíjate en lo que hace tu hombro entre dos dominadas con kipping.",
    "El primer enlace de dominadas te sale bien y al quinto te molesta el hombro.",
    "¿Cuántas veces enlazas de verdad en una serie de diez dominadas?",
    "La dominada suelta te sale. El problema viene al buscar la segunda.",
  ],
  toes: [
    "¿Te duele el hombro en los toes to bar incluso subiendo solo las rodillas?",
    "Has cambiado los toes to bar por rodillas al pecho. Sigues colgado de la barra.",
    "Mira qué parte del toes to bar te saltas al hacer sit-ups.",
    "Tu hombro ya te molesta antes de despegar los pies en el primer toes to bar.",
    "¿Te molesta colgarte de la barra o subir los pies en los toes to bar?",
    "Te cuelgas sin problema. Empiezas a balancearte y te molesta el hombro.",
  ],
  fondos: [
    "¿Te molesta el hombro al bajar en los fondos o al sostenerte en las anillas?",
    "Puedes aguantar arriba en las anillas. El problema aparece al bajar.",
    "Mira cómo puedes usar los pies para volver a hacer fondos en anillas.",
    "En los fondos puedes cambiar cuánto bajas y cuánto te ayudas con los pies.",
    "¿Cómo pruebas los fondos en anillas sin cargar todo tu peso de golpe?",
    "Bajas más en los fondos, pero también te ayudas más con los pies.",
  ],
  snatch: [
    "¿En el snatch te da miedo estar abajo o meterte debajo de la barra?",
    "Dos snatches que acaban igual. Fíjate en cuándo bloqueas los codos.",
    "Mira la diferencia entre recibir el snatch abajo y bajar después.",
    "En el snatch hay una pista justo cuando estiras los codos.",
    "¿Puedes bajar con la barra arriba y te cuesta recibir el snatch abajo?",
    "Haces un power snatch y bajas sin problema. Recibir abajo ya es otra historia.",
  ],
  remo: [
    "¿Te rozan las rodillas con el mango del remo al volver?",
    "Tiras bien del remo, pero al volver las rodillas se te ponen en medio.",
    "Fíjate en la curva que hace el mango del remo al volver.",
    "La clave de esta palada está en cuándo vuelves a doblar las rodillas.",
    "¿Qué mueves primero al volver en el remo, las manos o las rodillas?",
    "Al remar te fijas en el tirón. Hoy mira qué pasa justo después.",
  ],
  muerto: [
    "¿Cuánto peso muerto llevas ya cuando empieza a molestarte la lumbar?",
    "En fuerza tiras pesado sin problema. En el WOD te molesta con la mitad.",
    "Mira cuántos pesos muertos llevas cuando llegas a la sexta ronda.",
    "El ejercicio anterior al peso muerto también merece un hueco en tu pizarra.",
    "¿Te molesta en el primer peso muerto o después de pasar por el remo?",
    "En la pizarra pone cinco pesos muertos. Al terminar el WOD llevas treinta.",
  ],
  wall: [
    "¿Te molesta lanzar el wall ball o recogerlo cuando vuelve?",
    "Diez aciertos en la diana. Ni una sola recepción del balón.",
    "Mira qué parte del wall ball pierdes al soltar el balón.",
    "En el wall ball tu hombro también trabaja cuando el balón baja.",
    "¿Dejas caer el balón en los wall balls porque recogerlo te molesta?",
    "Mandas el balón a la diana sin problema. Te molesta justo cuando vuelve.",
  ],
  press: [
    "¿Te molesta el hombro cuando la barra vuelve a caer en el push press?",
    "El primer push press sale fácil. Para el segundo ya te molesta el hombro.",
    "Fíjate en lo que ocurre entre dos repes de push press.",
    "En el push press hay un momento clave justo antes del segundo impulso.",
    "¿Te duele al empujar la barra o al recibirla en los hombros?",
    "Subes la barra sin molestias, pero en la bajada del push press cambia la cosa.",
  ],
  clean: [
    "¿En qué momento del clean te da miedo tirar del suelo?",
    "Desde el hang vas tranquilo. Desde el suelo te lo piensas dos veces.",
    "Mira el trozo del clean que te saltas al salir desde el hang.",
    "En el clean puedes cambiar la altura de salida sin cambiar los kilos.",
    "¿Has probado a empezar el clean justo por debajo de las rodillas?",
    "Tirar desde arriba te va bien. El primer tirón del clean aún te impone.",
  ],
  squat: [
    "¿A qué altura bajas en las sentadillas del WOD y en las de fuerza?",
    "Una sentadilla pesada te sale bien. En la cuarta ronda te molesta la lumbar.",
    "Mira hasta dónde bajas cuando haces sentadillas con menos peso.",
    "En la cuarta ronda del WOD ya llevas treinta sentadillas.",
    "¿Te molesta la lumbar al bajar más o al acumular sentadillas?",
    "Hoy llevas menos kilos en la sentadilla, pero bajas bastante más.",
  ],
};

function seriesOpeners(card: Card) {
  const { goal, familiar } = card;
  const initial = lessonHooks[movementFor(card.theme)!];
  return [
    ...initial,
    `Mira qué cambia al ${goal}.`,
    `¿En qué momento te molesta al ${goal}?`,
    `Fíjate en este detalle al ${goal}.`,
    `¿Qué miras primero cuando te cuesta ${goal}?`,
    `Mira la diferencia entre ${familiar} y ${goal}.`,
    `Te enseño en qué fijarte al ${goal}.`,
    `¿Qué diferencia hay entre ${familiar} y ${goal}?`,
    `Así puedes ver qué pasa al ${goal}.`,
    `El detalle que cambia al ${goal} está aquí.`,
    `Mira estas dos maneras de ${goal}.`,
    `¿Cuándo fue la última vez que pudiste ${goal} sin molestias?`,
    `Te enseño qué cambia entre ${familiar} y ${goal}.`,
    `Al ${goal}, ¿te molesta desde el principio?`,
    `Mira dónde empieza la diferencia al ${goal}.`,
    `¿Te pasa esto cuando intentas ${goal}?`,
    `Fíjate en este momento si te cuesta ${goal}.`,
    `¿Vuelves a notar molestias en cuanto intentas ${goal}?`,
    `Vas a ${goal}. Mira qué pasa aquí.`,
    `¿Qué parte te cuesta más al ${goal}?`,
    `Mira esta comparación antes de ${goal}.`,
  ];
}

function localPair(o: Picked, weekIndex: number, used: Set<string>) {
  const pair: string[] = [];
  const offer = (text: string) => {
    const key = normal(text);
    if (pair.length < 2 && !used.has(key) && brief(text, 16) && (!o.lesson || text.length <= 90)) {
      used.add(key);
      pair.push(text);
    }
  };
  const openers = localOpeners(o.card);
  const offset = ((weekIndex + o.index) * 2) % openers.length;
  if (o.lesson) {
    // Probar una apertura inédita del mismo tipo y otra de un tipo distinto.
    // Si se agotó ese patrón, aún se puede explorar el tema sin atribuirle el estilo.
    const choices = [
      ...o.card.hooks,
      ...seriesOpeners(o.card),
      ...openers.slice(offset),
      ...openers.slice(0, offset),
    ];
    const preferred = o.style ?? (!o.card.firstPair && o.styles[0]);
    if (preferred) {
      for (const phrase of choices) {
        if (patternOf(phrase) === preferred) offer(phrase);
        if (pair.length) break;
      }
    }
    if (!pair.length) {
      for (const phrase of choices) {
        offer(phrase);
        if (pair.length) break;
      }
    }
    if (pair.length) {
      for (const phrase of choices) {
        if (patternOf(phrase) !== patternOf(pair[0])) offer(phrase);
        if (pair.length === 2) break;
      }
    }
    if (pair.length < 2) choices.forEach(offer);
    return pair;
  } else if (!o.winner) {
    if (!o.card.firstPair) {
      for (const style of o.styles) {
        const own = o.card.hooks.find((h) => patternOf(h) === style);
        if (own) offer(own);
      }
    }
    o.card.hooks.forEach(offer);
  } else if (o.card.objection === "historial") {
    o.card.hooks.forEach((h) => offer(o.card.theme + " · " + h));
  }
  // Procurar un contraste entre A y B aunque una apertura ya esté publicada.
  for (const alternate of [true, false]) {
    for (let i = 0; pair.length < 2 && i < openers.length; i++) {
      const phrase = openers[(offset + i) % openers.length];
      if (alternate && pair.length && pair[0].includes("?") === phrase.includes("?")) continue;
      offer(phrase);
    }
  }
  return pair;
}

// Reserva previa a cargo del llamador. Solo fichas editoriales, sin historial,
// mensajes, temas libres, nombres, enlaces, señales sin procesar ni datos clínicos.
// Haiku 5.5, tarifa estándar de Claude API. Hasta 10k de entrada y 6k
// de salida equivalen a 0,004 USD. Si cambia el modelo, revisar la reserva.
// https://platform.claude.com/docs/en/models/haiku-5-5/overview
const model = "claude-haiku-5-5";
const aiSchema = z.object({
  pairs: z
    .array(
      z.object({
        index: z.number().int(),
        hooks: z.array(z.string().trim().min(12).max(145)).length(2),
        scenes: z.array(z.string().trim().min(1).max(110)).length(3).default([]),
      }),
    )
    .max(15),
});
const system = `Escribe Trial Reels para Ales de FisioFitCross. Habla de tú, en español de España, como en el box. Quien lo ve entrena crosstraining y aún no conoce a Ales.
Una sola idea por ficha. Usa la creencia y el ejemplo. Abre con el movimiento y una situación concreta. Dos ganchos distintos de hasta 16 palabras. Uno pregunta por lo que duele o da miedo y otro muestra un contraste. Aprovecha las pautas de apertura si las hay.
El desarrollo común cabe en 3 rótulos, hasta 28 palabras entre los tres. Un ejemplo que se entienda a la primera y una conclusión útil. Evita repetir el gancho, narrar el movimiento paso a paso o encadenar preguntas. Máximo una pregunta en el desarrollo. Puedes resolverlo en menos palabras.
El atleta no te ha contado nada. No inventes conversaciones, testimonios, clientes, descansos ni horarios. Sin vídeos, grabaciones ni instrucciones para grabarse. Evita dar consejos clínicos, causas únicas del dolor, plazos, cargas, pautas de entrenamiento, diagnósticos y promesas. Sin nombres, enlaces, cifras, hashtags ni CTA.
Devuelve solo JSON {"pairs":[{"index":0,"hooks":["...","..."],"scenes":["...","...","..."]}]} con los índices recibidos.`;

const seriesSystem = `Escribe dos ganchos inéditos para cada animación de FisioFitCross. Español de España, de tú, como en el box. Nombra el movimiento y un momento concreto de la escena. El vídeo ya está montado. No añadas instrucciones, diagnósticos, promesas, testimonios, CTA ni cifras. Máximo 16 palabras y 90 caracteres por gancho. Si hay una pauta de apertura, úsala en el primer gancho. El segundo debe tener otra estructura. Si no hay pauta, contrapón una pregunta directa y un contraste. Evita rodeos y frases genéricas.
Devuelve solo JSON {"pairs":[{"index":0,"hooks":["...","..."]}]} con los índices recibidos.`;

function canRewrite(o: Picked, used: Set<string>) {
  return !o.winner && (!o.card.firstPair || o.card.hooks.every((h) => used.has(normal(h))));
}

async function compose(pool: Picked[], used: Set<string>) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const briefs = pool
    .filter((p) => canRewrite(p, used))
    .map(({ index, card, styles, lesson }) => ({
      index,
      tema: card.theme,
      ejemplo: lesson ? [lesson.visual] : card.scenes,
      creencia: beliefs[card.belief],
      aperturas: [...new Set(styles)].map((s) => patterns[s]),
    }));
  if (!apiKey || !briefs.length) return [];
  try {
    const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 35000 });
    const input = {
      model,
      system: pool[0].lesson ? seriesSystem : system,
      messages: [{ role: "user" as const, content: JSON.stringify(briefs) }],
    };
    const counted = await client.messages.countTokens(input, { timeout: 5000 });
    if (
      !Number.isSafeInteger(counted.input_tokens) ||
      counted.input_tokens < 1 ||
      counted.input_tokens > 10000
    )
      return [];
    const result = await client.messages.create({
      ...input,
      max_tokens: 6000,
      service_tier: "standard_only",
      output_config: { effort: "low" },
    });
    if (result.stop_reason !== "end_turn") return [];
    const text = result.content
      .map((p) => (p.type === "text" ? p.text : ""))
      .join("")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    return aiSchema.parse(JSON.parse(text)).pairs;
  } catch {
    return [];
  }
}

const defaultFormat: Record<Source, Format> = {
  animation: "Animación IA",
  clip: "Planos de apoyo",
  avatar: "Ilustración o avatar",
  camera: "A cámara",
};
const direction: Record<Source, string> = {
  animation: "Enseña el gesto al abrir. Ilustra el ejemplo del guion y termina invitando a seguir la cuenta.",
  clip: "Usa un plano propio del gesto y congela la imagen al cambiar de escena.",
  avatar: "Presenta el guion con el avatar autorizado. Deja libres los rótulos.",
  camera: "Cuenta la idea a cámara. Mantén el mismo encuadre y deja una pausa tras el gancho.",
};

export async function planWeek(args: Args): Promise<Plan> {
  const date = z.iso.date().parse(args.week);
  const start = Date.parse(date);
  if (new Date(start).getUTCDay() !== 1) throw new Error("La semana debe empezar en lunes.");
  const count = z.number().int().min(1).max(14).parse(args.count);
  const weekIndex = Math.abs(Math.floor(start / 604800000));
  const { pool, formats, minimum } = rank(args, weekIndex);
  const used = new Set([...args.history, ...(args.references ?? [])].map((t) => normal(t.hook)));
  const scripts = new Set<string>();
  const generated = args.useAI ? await compose(pool, used) : [];
  const proposals = pool
    .map((o) => {
      const ai = generated.find((p) => p.index === o.index);
      if (ai && o.style && patternOf(ai.hooks[1]) === o.style) ai.hooks.reverse();
      const fresh =
        !!ai &&
        canRewrite(o, used) &&
        ai.hooks.every((s) => brief(s, 16) && !used.has(normal(s)) && related(o.card, normal(s))) &&
        new Set(ai.hooks.map(normal)).size === 2 &&
        !ai.hooks.some((h) => normal((o.lesson?.scenes ?? ai.scenes).join(" ")).includes(normal(h))) &&
        [...ai.hooks, ...ai.scenes].every((s) => safe(s) && !/[#\d\r\n]/.test(s)) &&
        (o.lesson
          ? ai.hooks.every((h) => h.length <= 90) &&
            (!o.style || patternOf(ai.hooks[0]) === o.style) &&
            patternOf(ai.hooks[0]) !== patternOf(ai.hooks[1])
          : brief(ai.scenes.join(" "), 28) &&
            new Set(ai.scenes.map(normal)).size === 3 &&
            !scripts.has(normal(ai.scenes.join(" "))));
      const hooks = fresh ? ai.hooks : localPair(o, weekIndex, used);
      hooks.forEach((h) => used.add(normal(h)));
      const scenes =
        o.lesson?.scenes ?? (o.winner ? [...o.winner.scenes] : fresh ? ai.scenes : o.card.scenes);
      scripts.add(normal(o.winner?.body ?? scenes.join(" ")));
      return { ...o, hooks, scenes, fresh };
    })
    .filter((p) => p.hooks.length === 2);
  if (proposals.length * 2 < count)
    throw new Error("No quedan suficientes aperturas inéditas en el banco editorial.");

  const quota = allocation(count, args.series ? [100, 0, 0, 0] : args.mix);
  const items: Item[] = [];
  const selected: typeof proposals = [];
  const scriptCount = Math.ceil(count / 2);
  // El mejor control tiene prioridad. Reservar hueco para hombro y lumbar
  // y evitar saturar el resto de la semana con una sola categoría.
  const hasClip = (p: (typeof proposals)[number]) => !!availableClip(p.winner?.theme ?? p.card.theme);
  while (selected.length < scriptCount) {
    const needClips = Math.ceil(quota[1] / 2) - selected.filter(hasClip).length;
    const missing = ["hombro", "lumbar"].filter((z) => !selected.some((p) => p.card.zone === z));
    const prioritize =
      scriptCount >= 2 &&
      scriptCount - selected.length <= missing.length &&
      !(selected.length === 0 && proposals.some((p) => p.winner));
    const value = (p: (typeof proposals)[number]) =>
      p.score +
      (needClips > 0 && hasClip(p) && scriptCount - selected.length <= needClips ? 40 : 0) +
      (!selected.length && p.winner ? 100 : 0) +
      (prioritize && missing.includes(p.card.zone) ? 100 : 0) -
      selected.filter((s) => s.card.zone === p.card.zone).length * 4 -
      selected.filter((s) => s.card.objection === p.card.objection).length * 6;
    const remaining = proposals.filter((p) => !selected.includes(p));
    const next = remaining.filter((p) => p.learned).sort((a, b) => a.priority - b.priority)[0];
    selected.push(next ?? remaining.sort((a, b) => value(b) - value(a))[0]);
  }
  for (const p of selected) {
    const { winner, card } = p;
    const preferred = [
      ...(winner ? [fromFormat(winner.format)] : []),
      ...(hasClip(p) ? ["clip" as const] : []),
      ...formats.map((f) => fromFormat(f.format)).filter((s) => s !== "clip" || hasClip(p)),
      ...sources.filter((s) => s !== "clip"),
      "clip" as const,
    ];
    const take = (pair: boolean) => {
      const source = preferred.find((s) => quota[sources.indexOf(s)] >= (pair ? 2 : 1));
      if (source) quota[sources.indexOf(source)]--;
      return source;
    };
    const size = Math.min(2, count - items.length);
    // Reserva el tercer plano propio para otro ejercicio con toma local.
    const splitClip =
      size === 2 && !winner && hasClip(p) && quota[1] === 1 && quota.some((n, i) => i !== 1 && n % 2 === 1);
    if (splitClip) {
      const mate = quota.findIndex((n, i) => i !== 1 && n % 2 === 1);
      preferred.splice(1, 0, sources[mate]);
    }
    const first = size === 2 && !splitClip ? (take(true) ?? take(false)!) : take(false)!;
    const second = size === 1 ? undefined : quota[sources.indexOf(first)] > 0 ? first : take(false)!;
    if (second === first) quota[sources.indexOf(first)]--;
    const mixed = second && second !== first;
    const body = winner?.body ?? p.scenes.join(" ");
    const cta = defaultCTA;
    for (let i = 0; i < size; i++) {
      const source = i === 0 ? first : second!;
      const best = formats.find((f) =>
        winner && fromFormat(winner.format) === source
          ? f.format === winner.format
          : fromFormat(f.format) === source,
      );
      const format = args.series
        ? "Animación IA"
        : winner && fromFormat(winner.format) === source
          ? winner.format
          : (best?.format ?? defaultFormat[source]);
      const motif = format === "Cronómetro" ? "crono" : format === "Pizarra animada" ? "pizarra" : card.motif;
      const plan = [motif, ...p.scenes.map((_, j) => (j === 0 ? card.motif : j === 1 ? "pizarra" : "texto"))];
      const value = trialInput.parse({
        ...blankTrial(),
        theme: winner?.theme ?? card.theme,
        format,
        kind: winner?.kind ?? (card.motif === "texto" ? "Demostración" : "Comparativa"),
        problem: winner?.problem || card.hooks[0],
        hook: p.hooks[i],
        body,
        cta,
        scenes: p.scenes,
        visual:
          p.lesson?.visual ??
          ((source === "animation" &&
            !winner &&
            !p.fresh &&
            trialExamples.find((e) => e.scenes === card.scenes)?.visual) ||
            direction[source]) +
            "\nPlan: " +
            plan.join(", "),
        angle:
          (i === 0 ? "A" : "B") +
          " · " +
          (winner
            ? "Nuevo gancho sobre un guion probado"
            : (card.objection === "recaida" ? "recaída" : card.objection) + " · " + card.zone),
        originalId: p.learned?.winner.id ?? winner?.id ?? "",
        repeat: !!winner,
      });
      const reason = [
        p.learned
          ? p.learned.reason +
            (p.style && p.style === patternOf(p.hooks[0])
              ? ` A vuelve a probar ${styleNames[p.style]} y B ensaya otra apertura.`
              : "Se vuelve a probar el tema con dos aperturas nuevas.")
          : winner
            ? `Repite el guion de ${winner.code} por sus ${winner.m.qualified} consultas y ${winner.m.visits} visitas a 7 días.`
            : p.interest
              ? "Coincide con un tema prioritario."
              : "Rotación de " + card.zone + ".",
        p.focus ? `Señal del equipo · ${p.focus}.` : "",
        best ? `${best.format} acumuló ${best.leads} consultas.` : "",
        mixed
          ? "Cambia también el formato. Compara el conjunto."
          : size === 2
            ? "Mismo guion, cierre y formato."
            : "Prueba individual.",
      ]
        .filter(Boolean)
        .join(" ");
      items.push({
        value,
        reason,
        source,
        score: Math.max(1, Math.min(100, p.score + (best ? 3 : 0))),
        caption: [value.hook, body, cta].filter(Boolean).join("\n\n"),
      });
    }
  }
  const recovered = selected.filter((p) => p.winner).length;
  const byFollows = selected.filter((p) => p.learned?.metric === "follows").length;
  const byInteractions = selected.filter((p) => p.learned?.metric === "interactions").length;
  const usedAI = selected.some((p) => p.fresh);
  const ideas = proposals.length * 2;
  const summary = [
    `Selección de ${items.length} entre ${ideas} ganchos. Guiones distintos · ${selected.length}.`,
    args.series ? "Serie animada · Dos ganchos por movimiento." : "",
    byFollows
      ? `Parejas elegidas por seguidores por cada 1.000 cuentas alcanzadas a las 72 h · ${byFollows}.`
      : "",
    byInteractions
      ? `Parejas elegidas por guardados y compartidos a las 72 h al faltar datos de seguidores · ${byInteractions}.`
      : "",
    recovered
      ? `Guiones recuperados · ${recovered}, con visitas y al menos ${minimum} consultas a 7 días.`
      : "",
    formats[0] ? `Formato destacado por consultas según alcance: ${formats[0].format}.` : "",
    args.references?.length
      ? "Referencias de Instagram · " +
        args.references.length +
        " reels de los últimos seis meses por alcance, guardados y compartidos."
      : "",
    usedAI ? "Incluye propuestas de IA." : "Selección del banco editorial.",
  ]
    .filter(Boolean)
    .join(" ");
  return { items, ideas, usedAI, summary };
}
