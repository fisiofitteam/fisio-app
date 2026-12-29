export const trialFormats = [
  "Animación IA",
  "Pizarra animada",
  "Cronómetro",
  "Ilustración o avatar",
  "Planos de apoyo",
  "A cámara",
  "Doble plano",
] as const;
export const trialKinds = ["Comparativa", "Demostración", "Otro"] as const;
export const trialSteps = ["Borrador", "En producción", "Listo", "Publicado", "Archivado"] as const;
export const trialDecisions = [
  "Sin decidir",
  "Repetir",
  "Ajustar",
  "Descartar",
  "Pasar al feed",
  "Candidato a anuncio",
] as const;
export const metrics = {
  views: "Visualizaciones",
  retention: "Retención a 3 s (%)",
  seconds: "Tiempo medio (s)",
  shares: "Compartidos",
  saves: "Guardados",
  follows: "Nuevos seguidores",
  reach72: "Cuentas alcanzadas a las 72 h",
  reach: "Cuentas alcanzadas",
  cold: "No seguidores alcanzados",
  visits: "Visitas al perfil",
  requests: "Peticiones de recurso",
  dms: "Personas que escriben",
  qualified: "Consultas cualificadas",
  booked: "Citas reservadas",
  calls: "Llamadas realizadas",
  sales: "Altas",
};
export type Measure = keyof typeof metrics;
export const windows = [
  { h: 24, label: "24 h", fields: ["views", "retention"] },
  { h: 72, label: "72 h", fields: ["follows", "reach72", "shares", "saves", "seconds"] },
  { h: 168, label: "7 días", fields: ["reach", "cold", "visits", "requests", "dms", "qualified"] },
  { h: 504, label: "21 días", fields: ["booked", "calls", "sales"] },
] as const;
export type TrialsMetrics = Partial<Record<Measure, number | null>>;
export type Variant = {
  theme: string;
  problem: string;
  angle: string;
  hook: string;
  body: string;
  cta: string;
  visual: string;
  scenes: string[];
  format: (typeof trialFormats)[number];
  kind: (typeof trialKinds)[number];
  status: (typeof trialSteps)[number];
  decision: (typeof trialDecisions)[number];
  planned: string;
  published: string;
  instagram: string;
  asset: string;
  minutes: number | null;
  m: TrialsMetrics;
  notes: string;
  originalId: string;
  repeat: boolean;
};
export type Trial = Variant & {
  id: string;
  code: string;
  batch: string;
  version: number;
  captures: Record<string, string>;
  mediaId: string | null;
};
export type Idea = Pick<Trial, "hook" | "body" | "cta" | "angle" | "scenes" | "visual">;
export const defaultCTA = "Sígueme para aprender a gestionar el dolor y las lesiones en CrossFit.";
export const legacyCTA = "Mándame este reel por privado y cuéntame qué movimiento quieres recuperar.";
// Al crear una versión, conserva los cierres escritos a mano y no alteres la ficha original.
export function nextTrialCTA(cta: string) {
  return !cta.trim() || cta.trim() === legacyCTA ? defaultCTA : cta;
}
export function blankTrial(planned = ""): Variant {
  return {
    theme: "",
    problem: "",
    angle: "",
    hook: "",
    body: "",
    cta: defaultCTA,
    visual: "",
    scenes: [],
    format: "Animación IA",
    kind: "Otro",
    status: "Borrador",
    decision: "Sin decidir",
    planned,
    published: "",
    instagram: "",
    asset: "",
    minutes: null,
    m: {},
    notes: "",
    originalId: "",
    repeat: false,
  };
}
export function localDay(d = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export function madridMinute(iso: string) {
  const d = new Date(iso);
  return (
    localDay(d) +
    "T" +
    new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d)
  );
}
export function fromMadrid(value: string) {
  if (!value) return "";
  const ms = Date.parse(value + "Z");
  if (!Number.isFinite(ms)) return "";
  let time = ms;
  for (let i = 0; i < 2; i++) time += ms - Date.parse(madridMinute(new Date(time).toISOString()) + "Z");
  return madridMinute(new Date(time).toISOString()) === value ? new Date(time).toISOString() : "";
}
export const dueAt = (published: string, hours: number) => Date.parse(published) + hours * 3600000;
export const niceDate = (s: string | number, time = false) =>
  new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "short",
    year: "2-digit",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(s));
export function nextCut(row: Variant) {
  if (!row.published || row.status !== "Publicado") return;
  return windows.find((w) => w.fields.some((k) => row.m[k] === undefined));
}
export function ratio(n: number | null | undefined, d: number | null | undefined, scale = 1000) {
  return n != null && d != null && d > 0 ? (n * scale) / d : null;
}
// No se usa el alcance a siete días ni el crecimiento global de la cuenta.
export function followsPerThousand({ m }: Variant) {
  if (m.follows != null && m.reach72 != null && m.follows > m.reach72) return null;
  return ratio(m.follows, m.reach72);
}
export function rates(row: Variant) {
  return {
    visits: ratio(row.m.visits, row.m.reach),
    leads: ratio(row.m.qualified, row.m.reach),
    hourly: ratio(row.m.qualified, row.minutes, 60),
  };
}
export function aggregate(group: Trial[], now = Date.now()) {
  const counted = group.filter(
    (r) => r.status === "Publicado" && !r.repeat && dueAt(r.published, 168) <= now,
  );
  const closed = counted.filter((r) => dueAt(r.published, 504) <= now);
  function sum(key: Measure | "minutes") {
    const values = (key === "calls" || key === "sales" ? closed : counted).map((r) =>
      key === "minutes" ? r.minutes : r.m[key],
    );
    if (!values.length || values.some((x) => x == null)) return null;
    return (values as number[]).reduce((a, b) => a + b, 0);
  }
  const n = sum("qualified"),
    reach = sum("reach");
  return {
    count: counted.length,
    closed: closed.length,
    n,
    reach,
    leads: ratio(n, reach),
    visits: ratio(sum("visits"), reach),
    hourly: ratio(n, sum("minutes"), 60),
    calls: sum("calls"),
    sales: sum("sales"),
  };
}
export function suggestion(r: Variant, now = Date.now()) {
  if (!r.published || r.status !== "Publicado") return "Sin publicar";
  if (dueAt(r.published, 168) > now) return "Esperar 7 días";
  if (r.m.qualified == null || !r.m.reach) return "Faltan datos";
  if (r.m.qualified > 0 && (r.m.visits ?? 0) > 0)
    return r.m.qualified === 1 ? "Señal inicial" : "Probar otro gancho";
  if (r.m.qualified > 0) return "Revisar el origen";
  return (r.m.visits ?? 0) > 0 ? "Revisar el cierre" : "Revisar el gancho";
}
export function igKey(raw: string) {
  const key = raw.trim();
  if (/^\d{10,30}$/.test(key)) return "id:" + key;
  const slug = key.match(
    /^https:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:reel|reels|p)\/([a-zA-Z0-9_-]{5,60})\/?(?:[?#].*)?$/i,
  )?.[1];
  return slug ? "slug:" + slug : "";
}
export function asVariant(source: Variant): Variant {
  const value = blankTrial();
  for (const k of Object.keys(value) as (keyof Variant)[]) Object.assign(value, { [k]: source[k] });
  return value;
}
export function alternative(r: Variant, idea: Partial<Idea>, repeat = false): Variant {
  return {
    ...blankTrial(),
    theme: r.theme,
    problem: r.problem,
    kind: r.kind,
    format: r.format,
    hook: r.hook,
    angle: r.angle,
    visual: r.visual,
    scenes: [...r.scenes],
    body: r.body,
    ...idea,
    cta: nextTrialCTA(idea.cta ?? r.cta),
    repeat,
  };
}
const motionPlans: Record<string, string> = {
  D1: "barra, barra, texto, texto",
  C1: "barra, barra, pizarra, crono, crono",
  C2: "pizarra, pizarra, pizarra, texto, texto",
  D2: "texto, texto, crono, texto, texto",
  D3: "barra, barra, barra, texto",
  C3: "texto, texto, crono, texto",
};
export const pilot: { code: string; v: Variant }[] = [
  [
    "D1",
    "2027-01-30",
    "Snatch · Recepción",
    "¿En qué momento te lo piensas, al tirar o al recibir abajo?",
    "Me da respeto meterme debajo de la barra.",
    "¿En qué segundo dudas?",
    "A veces me dices que te molesta el snatch. Al ver el vídeo, el tirón va bien. Es justo al meterte debajo cuando frenas. Ese es el segundo que me interesa ver.",
    "Una barra asciende entre dos marcas. Congela el rótulo RECEPCIÓN. Alternativa grabada con PVC de perfil.",
    ["Tirón y recepción", "¿Dónde aparece la duda?", "Ese segundo me interesa"],
    "Animación IA",
  ],
  [
    "C1",
    "2027-01-30",
    "Peso muerto · Fuerza y remo",
    "¿Cómo puede ser que levantes 100 kilos y con 40 te empiece a dar guerra la lumbar?",
    "Tolero la barra pesada y la ligera se me atraganta en el WOD.",
    "Qué pasa entre rondas",
    "Entre dos series pesadas, ¿cuánto descansas? Ahora mira el WOD. Antes de volver a la barra te bajas del remo. Cuando me enseñes el peso muerto, enséñame también qué has hecho justo antes.",
    "Crono con dos ritmos. Contrasta el descanso de la serie pesada con el tramo de remo. Sin actores.",
    ["100 kg en fuerza", "40 kg en el WOD", "Entre series descansas", "Entre rondas remas"],
    "Cronómetro",
  ],
  [
    "C2",
    "2027-02-06",
    "Fran · Ronda de 15",
    "En Fran, enséñame la primera y la última de la ronda de 15.",
    "Empiezo bien y me bloqueo en la ronda de 15.",
    "Una ronda, dos momentos",
    "En el vídeo de la primera repetición igual no veo lo que te preocupa. Si me dices en qué repetición empiezas a dudar y qué hiciste antes, ya sé qué dos momentos comparar contigo.",
    "Pizarra con 21, 15 y 9. Destacar el 15 y comparar primera y última repetición.",
    ["21 · 15 · 9", "Ronda de 15", "La primera frente a la última", "¿Cuándo cambia?"],
    "Pizarra animada",
  ],
  [
    "D2",
    "2027-02-06",
    "Kipping · Bajada",
    "Llegas arriba. ¿Y qué pasa justo cuando empiezas a bajar?",
    "Me cuesta enlazar las dominadas.",
    "Detener la bajada",
    "Siempre me mandas la parte en la que pasas la barbilla. Déjame ver también cómo bajas y cómo empieza la siguiente repetición. Es justo lo que queda fuera del vídeo.",
    "Cronología ilustrada. Marcar arriba, bajada y enlace. Si hay vídeo usar una bajada real de kipping.",
    ["Arriba", "La bajada", "El inicio de la siguiente", "¿Qué parte te frena?"],
    "Animación IA",
  ],
  [
    "D3",
    "2027-02-13",
    "Peso muerto · Altura",
    "¿A qué altura empiezas a dudar cuando despegas la barra?",
    "Desde bloques voy cómodo y desde el suelo dudo.",
    "Cambiar la altura",
    "Me enseñas la barra sobre los bloques. Ahora cuéntame qué cambia cuando quitas una altura. Quiero entender si te preocupa el inicio del tirón o repetirlo dentro del WOD.",
    "Dos referencias de altura y una barra ligera. Mantener el mismo peso. Usar material distinto al feed.",
    ["Misma barra", "Dos alturas", "¿El primer tirón o las rondas?"],
    "Animación IA",
  ],
  [
    "C3",
    "2027-02-13",
    "Butterfly · Después de la barbilla",
    "Te voy a poner el segundo que siempre cortamos en el vídeo.",
    "No termino de enlazar las butterfly.",
    "Qué viene después de pasar la barbilla",
    "Justo aquí, cuando tu barbilla supera la barra, se corta el vídeo. Y si la duda aparece al enlazar dos butterfly, esa vuelta es lo que quiero que veamos juntos.",
    "Línea de tiempo. Comparar el paso de la barbilla y el inicio de la vuelta. Con imágenes, usar butterfly real.",
    ["La barbilla pasa la barra", "¿Y después?", "Falta la vuelta"],
    "Pizarra animada",
  ],
  [
    "C4",
    "2027-02-20",
    "Repetir comparativa",
    "",
    "",
    "",
    "",
    "Elegir una comparativa con visitas y consultas. Cambiar solo el inicio.",
    [],
    "Animación IA",
  ],
  [
    "D4",
    "2027-02-20",
    "Repetir demostración",
    "",
    "",
    "",
    "",
    "Elegir una demostración con visitas y consultas. Cambiar solo el inicio.",
    [],
    "Animación IA",
  ],
].map((row) => {
  const [code, planned, theme, hook, problem, angle, body, visual, scenes, format] = row as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string[],
    Variant["format"],
  ];
  return {
    code,
    v: {
      ...blankTrial(planned),
      theme,
      hook,
      problem,
      angle,
      body,
      visual: motionPlans[code] ? visual + "\nPlan: " + motionPlans[code] : visual,
      scenes,
      format,
      kind: code[0] === "C" ? "Comparativa" : "Demostración",
      repeat: code.endsWith("4"),
    },
  };
});
