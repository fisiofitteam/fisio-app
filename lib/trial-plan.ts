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
type Card = {
  zone: string;
  objection: string;
  theme: string;
  aliases: string;
  moment: string;
  hooks: [string, string];
  scenes: [string, string, string];
  motif: Motif;
};

// Fichas propias. Cada escena se puede leer por separado con el sonido desactivado.
const cards: Card[] = [
  {
    zone: "hombro",
    objection: "miedo",
    theme: "Snatch · Recepción",
    aliases: "snatch|arrancada",
    moment: "al recibir el snatch",
    hooks: [
      "La barra sube. ¿Te cuesta meterte debajo en el snatch?",
      "¿Dónde aparece la duda del snatch, arriba o al recibir?",
    ],
    scenes: [
      "Para el vídeo donde la barra deja de subir.",
      "Avanza hasta que la recibes y fíjate en la pausa.",
      "¿Ya dudabas al tirar o justo al entrar debajo?",
    ],
    motif: "barra",
  },
  {
    zone: "lumbar",
    objection: "adaptar",
    theme: "Peso muerto · Segunda ronda",
    aliases: "peso muerto|deadlift",
    moment: "al volver al peso muerto",
    hooks: [
      "¿El peso muerto cambia al bajarte del remo?",
      "Misma barra. ¿Por qué la segunda ronda se te hace tan distinta?",
    ],
    scenes: [
      "En fuerza, entre dos series de peso muerto, descansas.",
      "En el WOD, igual acabas de dejar el remo.",
      "Cuando compares las dos series, incluye esos segundos de antes.",
    ],
    motif: "barra",
  },
  {
    zone: "hombro",
    objection: "online",
    theme: "Dominadas · Enlace de kipping",
    aliases: "dominada|dominadas|kipping|pull up|pull ups",
    moment: "al enlazar dominadas",
    hooks: [
      "Una dominada, de lujo. Enlazo dos y me pega un pinchazo en el hombro.",
      "Así se ve el momento que te pierdes si solo grabas una dominada con kipping.",
    ],
    scenes: [
      "En una dominada suelta pasas la barbilla y sueltas la barra.",
      "Al enlazar dos te separas, bajas, pasas por debajo y vuelves a tirar.",
      "Si tienes una serie grabada de perfil, ¿en qué momento notas el pinchazo?",
    ],
    motif: "texto",
  },
  {
    zone: "lumbar",
    objection: "tiempo",
    theme: "Remo · El último minuto",
    aliases: "remo|rowing|ergometro",
    moment: "al terminar el remo",
    hooks: [
      "¿Tu lumbar se hace notar al final del remo?",
      "¿Qué falta en un vídeo de tus primeras cinco paladas?",
    ],
    scenes: [
      "Busca dos trozos cortos del mismo bloque de remo.",
      "Uno cuando arrancas y otro del último minuto.",
      "¿En cuál empiezas a pensar más en la espalda que en el ritmo?",
    ],
    motif: "crono",
  },
  {
    zone: "hombro",
    objection: "confianza",
    theme: "Handstand · La salida",
    aliases: "handstand|pino|hspu",
    moment: "al salir del pino",
    hooks: [
      "¿Subes al pino pensando ya en cómo vas a bajar?",
      "Aguantas en la pared. ¿Y cuando toca salir del pino?",
    ],
    scenes: [
      "En la pizarra solo pone aguantar el pino.",
      "En el vídeo hay tres momentos. Entrada, apoyo y salida.",
      "¿Cuál te quita las ganas de ponerte boca abajo?",
    ],
    motif: "pizarra",
  },
  {
    zone: "lumbar",
    objection: "recaida",
    theme: "Kettlebell swing · El reinicio",
    aliases: "swing|kettlebell|pesa rusa",
    moment: "al retomar el swing",
    hooks: [
      "¿Te lo piensas antes de volver a coger la kettlebell?",
      "El swing que te preocupa, ¿es el primero después de parar?",
    ],
    scenes: [
      "Separa el último swing de la serie y el primero tras descansar.",
      "Entre los dos también dejas la pesa y la recoges.",
      "¿En qué parte de esa secuencia te acuerdas de la lumbar?",
    ],
    motif: "crono",
  },
  {
    zone: "rodilla",
    objection: "miedo",
    theme: "Cajón · Subir y bajar",
    aliases: "cajon|box jump",
    moment: "al bajar del cajón",
    hooks: [
      "¿Saltas al cajón pensando en cómo vas a bajar?",
      "La repetición cuenta arriba. ¿En qué momento dudas tú?",
    ],
    scenes: [
      "Arriba del cajón el juez ya cuenta la repetición.",
      "Para ti queda la bajada y preparar el siguiente salto.",
      "Si ahí aparece la duda, incluye esa parte en el vídeo.",
    ],
    motif: "texto",
  },
  {
    zone: "hombro",
    objection: "adaptar",
    theme: "Butterfly · El regreso",
    aliases: "butterfly|mariposa",
    moment: "al encadenar butterfly",
    hooks: [
      "¿Te quedas en una sola butterfly cuando querías enlazar varias?",
      "¿Qué pasa después de la primera butterfly?",
    ],
    scenes: [
      "Una repetición suelta termina en cuanto sueltas la barra.",
      "Si quieres enlazarlas, queda la vuelta al siguiente balanceo.",
      "Señala dónde se rompe el ritmo en tu vídeo.",
    ],
    motif: "pizarra",
  },
  {
    zone: "lumbar",
    objection: "online",
    theme: "Toes to bar · El balanceo",
    aliases: "toes to bar|t2b|pies a barra",
    moment: "al bajar de un toes to bar",
    hooks: [
      "¿Consigues tocar la barra y ahí se acabó la serie?",
      "En tus toes to bar, ¿puedo ver también la bajada?",
    ],
    scenes: [
      "Al recortar el vídeo solemos quedarnos con el toque de pies.",
      "Déjame ver la bajada y el inicio del siguiente balanceo.",
      "¿Ahí cambia algo en cómo notas la espalda?",
    ],
    motif: "texto",
  },
  {
    zone: "hombro",
    objection: "tiempo",
    theme: "Wall balls · La vuelta del balón",
    aliases: "wall ball|wallball|balon",
    moment: "al recoger el balón del wall ball",
    hooks: [
      "El balón toca la diana. ¿Qué pasa cuando vuelve?",
      "¿Piensas más en lanzar el wall ball o en recibirlo?",
    ],
    scenes: [
      "Busca el instante en que el balón vuelve a tus manos.",
      "Mira ese mismo momento en la última repetición de la serie.",
      "¿Desde cuál empiezas a anticipar la recepción?",
    ],
    motif: "crono",
  },
  {
    zone: "lumbar",
    objection: "confianza",
    theme: "Clean · Suelo y hang",
    aliases: "clean|cargada",
    moment: "al despegar la barra del clean",
    hooks: [
      "¿El clean desde hang te da menos respeto que desde el suelo?",
      "En el clean, ¿te frena despegar o recibir la barra?",
    ],
    scenes: [
      "En el hang clean empiezas con la barra ya en las manos.",
      "Desde el suelo también tienes que despegarla.",
      "¿En qué punto aparece la diferencia para ti?",
    ],
    motif: "barra",
  },
  {
    zone: "rodilla",
    objection: "adaptar",
    theme: "Zancadas · El giro",
    aliases: "zancada|lunge",
    moment: "al girar entre zancadas",
    hooks: [
      "¿Las zancadas van bien hasta que llegas a la pared?",
      "¿En qué pierna apoyas al girar entre zancadas?",
    ],
    scenes: [
      "En la ida las zancadas van en línea recta.",
      "Al llegar al cono frenas, giras y vuelves a arrancar.",
      "¿Qué parte te gustaría enseñarme en el vídeo?",
    ],
    motif: "pizarra",
  },
  {
    zone: "hombro",
    objection: "precio",
    theme: "Push press · Qué revisar",
    aliases: "push press|press|overhead",
    moment: "al terminar el push press",
    hooks: [
      "¿Qué miraríamos en un vídeo de tu push press?",
      "En tu push press, ¿qué ocurre al devolver la barra a los hombros?",
    ],
    scenes: [
      "Antes de elegir ayuda, pregunta qué van a mirar contigo.",
      "En el push press podemos separar la subida, la pausa y la vuelta.",
      "¿En cuál de las tres partes notas el cambio?",
    ],
    motif: "barra",
  },
  {
    zone: "lumbar",
    objection: "tiempo",
    theme: "Burpees · La transición",
    aliases: "burpee",
    moment: "al levantarte del burpee",
    hooks: [
      "¿Lo que más te cuesta del burpee es volver a ponerte de pie?",
      "¿Qué segundo de un burpee enseñarías si solo pudieras elegir uno?",
    ],
    scenes: [
      "Separa la bajada, el apoyo en el suelo y la vuelta arriba.",
      "Piensa en el primer burpee y en el último del mismo minuto.",
      "¿Qué parte cambia más cuando vas con prisa?",
    ],
    motif: "crono",
  },
  {
    zone: "hombro",
    objection: "recaida",
    theme: "Fondos · Soltar las anillas",
    aliases: "fondos|anillas|ring dip",
    moment: "al salir de las anillas",
    hooks: [
      "¿Vuelves a los fondos pendiente de cómo vas a soltar las anillas?",
      "¿Tus fondos terminan arriba o cuando tocas el suelo?",
    ],
    scenes: [
      "La última repetición acaba con los brazos extendidos.",
      "Para salir aún tienes que apoyar los pies y soltar las anillas.",
      "Cuando cuentes qué te preocupa, incluye también esa salida.",
    ],
    motif: "texto",
  },
  {
    zone: "lumbar",
    objection: "precio",
    theme: "Sentadilla · El inicio de la serie",
    aliases: "sentadilla|squat",
    moment: "al sacar la barra de la sentadilla",
    hooks: [
      "¿Qué incluye revisar una sentadilla de principio a fin?",
      "¿La lumbar te preocupa antes de la primera sentadilla?",
    ],
    scenes: [
      "Cuando preguntes por una revisión en vídeo, concreta qué quieres ver.",
      "¿Incluye sacar la barra, dar los pasos y colocar los pies?",
      "También ahí puede estar el momento que te interesa comentar.",
    ],
    motif: "barra",
  },
  {
    zone: "tobillo",
    objection: "confianza",
    theme: "Comba · Volver a empezar",
    aliases: "comba|dobles|double under",
    moment: "al reiniciar los dobles de comba",
    hooks: [
      "¿Los dobles te salen hasta que tropiezas con la comba?",
      "¿Qué cambia en el primer salto después de fallar un doble?",
    ],
    scenes: [
      "En un vídeo de dobles seguidos todo parece ir a ritmo.",
      "Busca dónde tropiezas y vuelves a preparar la comba.",
      "¿Qué piensas justo antes de ese primer salto?",
    ],
    motif: "crono",
  },
  {
    zone: "lumbar",
    objection: "miedo",
    theme: "Fran · Transición al thruster",
    aliases: "fran|thruster",
    moment: "al volver al thruster en Fran",
    hooks: [
      "En Fran, ¿cuál es el thruster que más te preocupa?",
      "¿Qué ha pasado antes del primer thruster de la ronda de quince?",
    ],
    scenes: [
      "El primer thruster de Fran te pilla al empezar el WOD.",
      "Al llegar a la ronda de quince vienes de las dominadas.",
      "¿En qué vuelta a la barra cambia cómo notas la espalda?",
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
          moment: "en el WOD",
          motif: "texto",
          scenes: ["", "", ""],
          hooks: ["¿Qué instante te gustaría revisar?", "Hay un momento del vídeo que merece una pausa."],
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
  visual: "Empieza enseñando el movimiento y señala el instante que se suele pasar por alto.",
  contrast: "Abre con dos frases cortas de un atleta que contrasta lo que tolera y lo que le molesta.",
  specific: "Sitúa al atleta en una fase exacta del gesto y nombra la sensación que reconoce.",
  question: "Pregunta por una situación concreta que ocurra durante la serie.",
} as const;
type Pattern = keyof typeof patterns;
function patternOf(hook: string): Pattern {
  const clean = normal(hook);
  if (/^(asi|mira|te enseno|te muestro)\b/.test(clean)) return "visual";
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
function rank(args: Args, weekIndex: number) {
  const now = Date.now();
  const minimum = Number.isFinite(args.minLeads) ? Math.max(1, Math.ceil(args.minLeads)) : 2;
  const mature = args.history.filter(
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
  const deck = [...new Set([...cards, ...winners.keys()])];
  const options = deck
    .map((card, index) => {
      const seen = past.filter(({ theme }) => related(card, theme));
      const winner = winners.get(card);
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
      const score =
        36 +
        (matchIndex < 0 ? 0 : Math.max(1, 8 - matchIndex)) +
        history +
        interest * 7 +
        Math.min(18, Math.round(demand)) +
        Math.round((10 * rotation) / cards.length) -
        Math.min(14, seen.length * 2) -
        (recent && !winner ? 12 : 0);
      return { card, index, winner, interest, focus, score, rotation, styles };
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
const localOpeners = [
  "¿Dónde aparece la duda *?",
  "Si te graban *, que se vea también lo que pasa después.",
  "¿Qué cambia * en la última ronda?",
  "Un segundo del vídeo que me interesa ver *.",
  "¿En qué piensas justo *?",
  "Lo que pasa * también cuenta, aunque no salga en la pizarra.",
  "¿Qué te preocupa *? ¿Lo de antes o lo de después?",
  "Cuando te grabes *, deja unos segundos de margen.",
  "¿Qué te gustaría aclarar *?",
  "La primera y la última repetición. Mira qué pasa *.",
  "¿Qué parte te da más respeto *?",
  "Si aparece la duda *, dime en qué ronda estás.",
  "¿Notas lo mismo * al principio y al final del WOD?",
  "Pausa el vídeo *. ¿Qué acaba de pasar?",
  "¿Desde qué repetición vas pendiente de lo que pasa *?",
  "Hay un instante * que se pierde si recortas el vídeo.",
  "¿Qué segundo señalarías *?",
  "Volver al WOD también es recuperar confianza *.",
  "¿Cuándo fue la última vez que dudaste *?",
  "Para un segundo el vídeo *. ¿Qué ha cambiado?",
];

function localPair(o: Picked, weekIndex: number, used: Set<string>) {
  const pair: string[] = [];
  const offer = (text: string) => {
    const key = normal(text);
    if (pair.length < 2 && !used.has(key)) {
      used.add(key);
      pair.push(text);
    }
  };
  if (!o.winner) {
    // Mismo desarrollo en A y B. Priorizar una frase escrita a medida si ya
    // utiliza el recurso del histórico, en vez de añadirle un prefijo.
    for (const style of o.styles) {
      const own = o.card.hooks.find((h) => patternOf(h) === style);
      if (own) offer(own);
      else if (style === "visual")
        offer("Mira lo que pasa " + o.card.moment + ". ¿En qué momento lo notas tú?");
      else if (style === "question") offer("¿Qué notas " + o.card.moment + " cuando llevas varias rondas?");
    }
    o.card.hooks.forEach(offer);
  } else if (o.card.objection === "historial") o.card.hooks.forEach((h) => offer(o.card.theme + " · " + h));
  const offset = ((weekIndex + o.index) * 2) % localOpeners.length;
  for (let i = 0; pair.length < 2 && i < localOpeners.length; i++)
    offer(localOpeners[(offset + i) % localOpeners.length].replace("*", o.card.moment));
  // Si el archivo ya incluye todas las aperturas anteriores, combinar dos
  // preguntas complementarias en vez de numerar o reciclar una ya publicada.
  for (const first of localOpeners.filter((s) => s.startsWith("¿"))) {
    if (pair.length === 2) break;
    for (const end of [
      "¿Al empezar o al acabar?",
      "¿Cambia entre rondas?",
      "¿Y si miras los segundos anteriores?",
      "¿Qué se ve en tu vídeo?",
    ])
      offer(first.replace("*", o.card.moment) + " " + end);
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
        scenes: z.array(z.string().trim().min(12).max(110)).length(3),
      }),
    )
    .max(15),
});
const system = `Escribe Trial Reels para Ales de FisioFitCross en español de España, para quien entrena crosstraining y aún no conoce la cuenta. Cada ficha necesita DOS aperturas contrastadas de hasta 16 palabras y un único desarrollo que funcione con ambas. Si hay pautas de apertura, usa una para cada versión. Si no las hay, plantea una pregunta concreta y una observación que se entienda sola. Evita inventar horarios, descansos o pausas entre series y atribuir el dolor a una única causa. Conserva el nombre del movimiento en cada apertura. Las tres escenas juntas forman un guion hablado de 30 a 45 palabras, legible sin voz. Usa el gesto y el momento de la ficha y cambia el enfoque del texto de ejemplo. Escribe como en el box. Nunca des consejos clínicos, pautas de entrenamiento, cargas, diagnósticos, plazos ni promesas. No inventes casos, clientes ni testimonios. Sin nombres, enlaces, cifras, hashtags ni CTA. No escribas instrucciones técnicas de grabación. Devuelve solo JSON {"pairs":[{"index":0,"hooks":["...","..."],"scenes":["...","...","..."]}]} con los índices recibidos.`;

async function compose(pool: Picked[]) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const briefs = pool
    .filter((p) => !p.winner)
    .map(({ index, card, styles }) => ({
      index,
      tema: card.theme,
      ejemplo: card.scenes,
      interes: card.objection,
      aperturas: styles.map((s) => patterns[s]),
    }));
  if (!apiKey || !briefs.length) return [];
  try {
    const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 35000 });
    const input = { model, system, messages: [{ role: "user" as const, content: JSON.stringify(briefs) }] };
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
  animation:
    "Muestra el gesto desde el primer segundo. Anima cada fase del movimiento con el guion y cierra con la invitación a seguir la cuenta.",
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
  const generated = args.useAI ? await compose(pool) : [];
  const proposals = pool
    .map((o) => {
      const ai = generated.find((p) => p.index === o.index);
      const fresh =
        !!ai &&
        !o.winner &&
        ai.hooks.every((s) => !used.has(normal(s)) && related(o.card, normal(s))) &&
        new Set(ai.hooks.map(normal)).size === 2 &&
        new Set(ai.scenes.map(normal)).size === 3 &&
        !scripts.has(normal(ai.scenes.join(" "))) &&
        [...ai.hooks, ...ai.scenes].every((s) => safe(s) && !/[#\d\r\n]/.test(s));
      const hooks = fresh ? ai.hooks : localPair(o, weekIndex, used);
      hooks.forEach((h) => used.add(normal(h)));
      const scenes = o.winner ? [...o.winner.scenes] : fresh ? ai.scenes : o.card.scenes;
      scripts.add(normal(o.winner?.body ?? scenes.join(" ")));
      return { ...o, hooks, scenes, fresh };
    })
    .filter((p) => p.hooks.length === 2);
  if (proposals.length * 2 < count)
    throw new Error("No quedan suficientes aperturas inéditas en el banco editorial.");

  const quota = allocation(count, args.mix);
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
    selected.push(proposals.filter((p) => !selected.includes(p)).sort((a, b) => value(b) - value(a))[0]);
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
      const format =
        winner && fromFormat(winner.format) === source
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
        visual: direction[source] + "\nPlan: " + plan.join(", "),
        angle:
          (i === 0 ? "A" : "B") +
          " · " +
          (winner
            ? "Nuevo gancho sobre un guion probado"
            : (card.objection === "recaida" ? "recaída" : card.objection) + " · " + card.zone),
        originalId: winner?.id ?? "",
        repeat: !!winner,
      });
      const reason = [
        winner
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
  const usedAI = selected.some((p) => p.fresh);
  const ideas = proposals.length * 2;
  const summary = [
    `Selección de ${items.length} entre ${ideas} ganchos. Guiones distintos · ${selected.length}.`,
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
