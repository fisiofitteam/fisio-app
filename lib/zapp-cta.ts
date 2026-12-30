export type CtaMatch = {
  keyword: string;
  kind: "resource" | "conversation" | "signup" | "review";
  evidence: string;
  conflict: boolean;
};

export function normalizeKeyword(s: string): string {
  const word = s.normalize("NFKC").trim().toUpperCase();
  return /^[\p{L}\p{N}_]{1,40}$/u.test(word) && !/\d{7}/u.test(word) ? word : "";
}

// La clave conserva la ortografía que verá el usuario. Solo simplificamos los indicadores de intención.
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const action = /(?:^|[^\p{L}\p{N}_@#])(comenta|escribe|pon|d[eé]jame|deja)(?=[\s:👇👉\p{Emoji_Modifier}])/giu;
const place =
  /^(?:(?:aqu[ií]|abajo|en (?:los )?comentarios?|en un comentario|como comentario|la palabra(?: clave)?|con la palabra(?: clave)?)(?![\p{L}\p{N}_])[\s:👇👉\p{Emoji_Modifier}]*)+/iu;
const token = /^(?:["“«'‘]([^"”»'’\n]{1,80})["”»'’]|#?([\p{L}\p{N}_]+))/u;
const direct = /\b(?:dms?|md|privado|directo|inbox|whatsapp)\b/u;
const generic =
  /^(?:a|al|algo|aqui|abajo|arriba|con|cual|cuales|cuando|como|donde|el|ella|en|esa|ese|eso|esta|este|esto|la|las|lo|los|me|mi|para|por|que|quien|si|sobre|solo|su|te|tus?|un|una|y|mas|tambien|ahora|cualquier|de|del|sin|hoy|comentarios?|opinion|experiencia|nombre|telefono|correo|email|datos|sintomas|diagnostico|dudas?)$/u;
const anyComment =
  /\b(?:deja(?:me)?|escribe|comenta) (?:en (?:los )?comentarios? )?(?:cualquier (?:comentario|cosa|palabra)|lo que quieras)\b|\b(?:respondo|respondere|contesto|contestare) a (?:todos los comentarios|cualquier comentario)\b/u;

function intent(offer: string): CtaMatch["kind"] {
  if (/\b(?:diagnostic\w*|tratamiento|curar\w*|recet\w*|medicacion|garantiz\w*)\b/u.test(offer))
    return "review";
  if (
    /\b(?:acceso|apunt(?:arte|ar|ate|arme)|inscri(?:pcion|birte|birme|bete)|registr(?:arte|o)|plaza|unirte|reto gratuito)\b/u.test(
      offer,
    )
  )
    return "signup";
  if (
    /\b(?:guia|pdf|video|recurso|rutina|plantilla|checklist|lista|descarga|documento|manual|ejercicios|enlace|link|clase|te (?:la|lo) (?:mando|envio|paso|comparto))\b/u.test(
      offer,
    )
  )
    return "resource";
  if (
    /\b(?:te (?:escribo|contacto|respondo|cuento|ayudo|oriento)|cuentanos|cuentame|hablar|hablamos|charlar|charlamos|conversar|conversacion)\b/u.test(
      offer,
    )
  )
    return "conversation";
  return "review";
}

function review(evidence: string, keyword = "", conflict = true): CtaMatch {
  return { keyword, kind: "review", evidence, conflict };
}

// explicit pertenece al objetivo de leads aprobado. No pasar aquí la palabra heredada de la semana.
// La evidencia describe el indicio. No se guarda ningún fragmento libre del pie de foto.
export function detectCommentCta(caption: string, explicit = ""): CtaMatch | null {
  const text = caption.normalize("NFKC").replace(/\s+/gu, " ").trim();
  const expected = normalizeKeyword(explicit);
  const hits: CtaMatch[] = [];
  const open = fold(text)
    .split(/[.!?;¡¿]/u)
    .some((part) => anyComment.test(part) && !direct.test(part.split(/\b(?:y te|para recibir)\b/u)[0]));
  if (open) hits.push(review("Se pide cualquier comentario.", "", false));

  for (const match of text.matchAll(action)) {
    const verb = fold(match[1]);
    const before = fold(
      text
        .slice(Math.max(0, match.index! - 45), match.index!)
        .split(/[.!?;¡¿]/u)
        .pop() || "",
    );
    const rest = text.slice(match.index! + match[0].length).replace(/^[\s:👇👉\p{Emoji_Modifier}]+/u, "");
    const intro = rest.match(place)?.[0] || "";
    const found = rest.slice(intro.length).match(token);
    if (!found) continue;
    const raw = found[1] || found[2];
    const after = rest.slice(intro.length + found[0].length);
    const destination = fold(after.split(/[.!?;,]|\b(?:y|para|si)\b/iu)[0].slice(0, 40));
    if (direct.test(destination) || direct.test(before) || direct.test(fold(raw))) continue;
    if (/^[@+]|^\.[\p{L}\p{N}]/u.test(after)) continue;
    const located = /comentario/u.test(fold(intro + " " + destination + " " + before));
    if (verb.startsWith("deja") && !located) continue;
    const marked = !!found[1] || /palabra/iu.test(intro);
    if (!marked && generic.test(fold(raw)) && raw !== "SÍ" && !(raw === "A" && /^\s+o\s+B\b/iu.test(after)))
      continue;
    const word = normalizeKeyword(raw);
    if (!word) {
      if (marked) hits.push(review("La expresión no es una única palabra válida."));
      continue;
    }
    const tail = after.trimStart();
    const separator = /^(?:[\/|+]|(?:o|u)\s+|(?:,|y)\s*["“«'‘]|\s*[-_])/iu;
    const adjacent = tail.match(/^(?:(?:,|[yY])\s+)?([\p{Lu}\d_]{2,})(?![\p{L}\p{N}_])/u)?.[1];
    if (
      separator.test(tail) ||
      (adjacent && !["PARA", "SI", "EN", "TE", "AQUÍ", "ABAJO"].includes(adjacent))
    ) {
      hits.push(review("Hay varias palabras posibles en la llamada a comentar."));
      continue;
    }
    // El texto libre tras el verbo suele ser una pregunta, no una clave.
    if (
      tail &&
      !/^(?:[^\p{L}\p{N}_]|(?:y|si|para|en (?:los )?comentarios?|en un comentario|aqui|abajo|como comentario|que|te)\b)/u.test(
        fold(tail),
      )
    ) {
      if (marked || raw === word) hits.push(review("La instrucción no identifica una única palabra."));
      continue;
    }
    if (
      !marked &&
      verb !== "comenta" &&
      !located &&
      raw !== word &&
      !/^(?:y te|para recibir|si quieres)\b/iu.test(tail)
    )
      continue;
    const offer = fold(after.slice(0, 180).split(/[!?;¡¿]|\.(?!\s*(?:te|yo)\b)/iu)[0]);
    hits.push({
      keyword: word,
      kind: intent(offer),
      evidence: "Palabra solicitada en el texto de la publicación.",
      conflict: false,
    });
  }

  if (!hits.length)
    return explicit.trim() ? review("La palabra del objetivo no se confirma en el texto.", expected) : null;
  const first = hits[0];
  if (hits.some((h) => h.conflict || h.keyword !== first.keyword))
    return review("Hay varias palabras posibles o una expresión ambigua.");
  if (explicit.trim() && (!expected || expected !== first.keyword))
    return review("La palabra del objetivo no coincide con el texto.", first.keyword);
  const kinds = new Set(hits.map((h) => h.kind).filter((k) => k !== "review"));
  if (kinds.size > 1) return review("La palabra se usa con promesas distintas.", first.keyword);
  return hits.find((h) => h.kind !== "review") || first;
}
