import { randomInt } from "node:crypto";

export type Kind = "reto" | "gracias" | "interes" | "precio" | "programa";
type Network = "tiktok" | "youtube";
type Reply = { text: string; source: string };

// Solo se admiten expresiones completas. Si hay una segunda consulta, crítica,
// relato clínico, nombre, edad o teléfono, lo revisa personalmente el equipo.
const simple: Record<Kind, readonly string[]> = {
  reto: [
    "recupera",
    "reto recupera",
    "quiero recupera",
    "quiero el reto",
    "quiero el reto recupera",
    "me interesa el reto",
    "me apunto al reto",
    "me apunto a recupera",
    "me apunto al reto recupera",
    "quiero apuntarme al reto",
    "quiero apuntarme a recupera",
    "quiero apuntarme al reto recupera",
    "quiero participar en el reto",
    "como me apunto al reto",
    "como me apunto a recupera",
    "como me inscribo en el reto",
    "donde me apunto al reto",
    "como puedo apuntarme al reto",
    "me pasas el enlace del reto",
    "enlace del reto",
    "quiero info del reto",
    "info del reto",
    "informacion del reto",
    "cuanto cuesta el reto",
    "cuanto cuesta recupera",
    "precio del reto",
    "es gratis el reto",
    "el reto es gratis",
    "es gratuito el reto",
  ],
  gracias: [
    "gracias",
    "gracias ales",
    "muchas gracias",
    "muchas gracias ales",
    "muchisimas gracias",
    "mil gracias",
    "gracias por compartir",
    "gracias por compartirlo",
    "gracias por el video",
    "muchas gracias por el video",
    "gracias por la explicacion",
    "gracias por la info",
    "gracias por la informacion",
    "me ha servido mucho",
  ],
  interes: [
    "info",
    "informacion",
    "mas informacion",
    "mas info",
    "me interesa",
    "me interesa info",
    "me gustaria mas informacion",
    "me gustaria recibir informacion",
    "quiero info",
    "quiero mas info",
    "quiero informacion",
    "quiero mas informacion",
    "quiero saber mas",
    "me pasas info",
    "me pasas mas informacion",
    "me das mas info",
    "como funciona",
    "me podeis dar mas informacion",
    "podrias darme mas informacion",
    "me puedes dar mas informacion",
    "como me apunto",
  ],
  precio: [
    "precio",
    "precios",
    "cuanto cuesta",
    "cuanto vale",
    "que precio tiene",
    "cual es el precio",
    "cuanto cuesta esto",
  ],
  programa: [
    "programa",
    "me interesa el programa",
    "como funciona el programa",
    "precio del programa",
    "cuanto cuesta el programa",
    "que precio tiene el programa",
    "cuanto vale el programa",
    "cuanto cuesta el acompañamiento",
    "busco ayuda individual",
    "quiero trabajar contigo",
    "quiero trabajar con vosotros",
    "como puedo trabajar con vosotros",
    "como puedo trabajar contigo",
    "trabajais online",
    "como trabajais",
    "como contacto con vosotros",
    "como os contacto",
    "quiero hablar con el equipo",
    "info del programa",
    "quiero informacion del programa",
    "quiero mas informacion del programa",
    "me interesa el acompañamiento",
  ],
};
const matches = new Map<string, Kind>();
for (const kind of Object.keys(simple) as Kind[])
  for (const phrase of simple[kind]) matches.set(phrase, kind);

export function classify(text: string): Kind | null {
  if (typeof text !== "string" || !text || text.length > 140) return null;
  const s = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/á/g, "a")
    .replace(/é/g, "e")
    .replace(/í/g, "i")
    .replace(/ó/g, "o")
    .replace(/ú/g, "u")
    .replace(/(?:[🙏🙌👏💪👍][🏻🏼🏽🏾🏿]?|[❤🔥⚡😊🤗])\uFE0F?/gu, " ")
    .replace(/[¿?¡!,.\s]+/gu, " ")
    .trim()
    .replace(/^(?:hola|buenos dias|buenas tardes|buenas noches|buenas) /, "")
    .replace(/ (?:porfa|por favor)$/, "");
  return matches.get(s) ?? null;
}

// Claude compone con fragmentos revisados. Solo puede devolver dos índices.
// No viajan comentarios, datos del perfil, identificadores ni enlaces externos.
type Parts = { intro: [string, string, string]; body: [string, string, string]; url?: string };
const phrases: Record<Kind | "cerrado", Parts> = {
  reto: {
    intro: ["¡Vamos!", "¡Qué bien que te animes!", "¡Genial!"],
    body: [
      "Para apuntarte gratis, escribe esta dirección en tu navegador.",
      "Abre esta dirección en el navegador y rellena el formulario gratuito.",
      "Apuntarte es gratis. Entra desde tu navegador en",
    ],
    url: "app.fisiofitteam.com/reto",
  },
  cerrado: {
    intro: ["¡Gracias por el interés!", "¡Gracias por preguntar!", "¡Gracias por pasarte!"],
    body: [
      "Las inscripciones de RECUPERA están cerradas.",
      "Ahora mismo no está abierto el registro de RECUPERA.",
      "De momento, el reto RECUPERA tiene las inscripciones cerradas.",
    ],
  },
  gracias: {
    intro: ["¡Gracias a ti!", "¡Mil gracias por pasarte!", "¡Gracias por verlo!"],
    body: ["Me alegra leerte 💪🏾", "Seguimos por aquí ⚡️", "¡Un abrazo! 🙌"],
  },
  interes: {
    intro: ["¡Claro!", "¡Vamos!", "¡Genial!"],
    body: [
      "¿Quieres info del reto o del programa individual?",
      "¿Te interesa RECUPERA o prefieres saber cómo trabajamos contigo?",
      "¿Buscas el reto o te cuento cómo funciona el acompañamiento individual?",
    ],
  },
  precio: {
    intro: ["Para orientarte bien,", "Para aclararme,", "Para afinar,"],
    body: [
      "¿preguntas por el reto o por el programa individual?",
      "¿te refieres a RECUPERA o al acompañamiento con el equipo?",
      "¿quieres saber el precio del programa o preguntas por el reto?",
    ],
  },
  programa: {
    intro: ["¡Claro!", "¡Genial!", "¡Vamos!"],
    body: [
      "Aquí te explicamos cómo trabajamos y puedes hablar con el equipo por WhatsApp.",
      "Abre esta página en el navegador y pulsa el botón de WhatsApp para hablar con el equipo.",
      "Para ver cómo trabajamos y contactar por WhatsApp, entra en",
    ],
    url: "app.fisiofitteam.com/metodo",
  },
};
function shuffled(options: string[]) {
  const a = [...options];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export async function compose(kind: Kind, service: Network, open: boolean): Promise<Reply> {
  if (
    !Object.prototype.hasOwnProperty.call(simple, kind) ||
    !["tiktok", "youtube"].includes(service) ||
    typeof open !== "boolean"
  )
    throw new Error("Consulta no admitida.");
  const parts = phrases[kind === "reto" && !open ? "cerrado" : kind];
  const intro = shuffled(parts.intro),
    body = shuffled(parts.body);
  function join(i: number, j: number, source: string) {
    const text = [intro[i], body[j], parts.url].filter(Boolean).join(" ");
    if (!text || text.length > 150) throw new Error("Respuesta inválida.");
    return { text, source };
  }
  const fallback = join(0, 0, "Plantilla");
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fallback;
  try {
    const result = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": key },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 16,
        system:
          "Compón una respuesta pública de FisioFitCross en castellano de España, de tú y natural. Escoge un inicio y una frase que encajen con la intención y la red. En reto abierto y programa se añade la dirección al final. Para YouTube prioriza cómo entrar desde el navegador. Responde únicamente con dos cifras, del 1 al 3, sin separador. La primera elige el inicio y la segunda la frase. " +
          JSON.stringify({ inicios: intro, frases: body }),
        messages: [{ role: "user", content: JSON.stringify({ kind, service, open }) }],
      }),
    });
    if (!result.ok) return fallback;
    const data = await result.json();
    if (
      data?.stop_reason !== "end_turn" ||
      data?.content?.length !== 1 ||
      data.content[0]?.type !== "text" ||
      typeof data.content[0].text !== "string"
    )
      return fallback;
    const choice = data.content[0].text.trim();
    if (!/^[1-3]{2}$/.test(choice)) return fallback;
    return join(Number(choice[0]) - 1, Number(choice[1]) - 1, "Claude");
  } catch {
    return fallback;
  }
}
