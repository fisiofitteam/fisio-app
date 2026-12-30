import assert from "node:assert/strict";
import { detectCommentCta as detect, normalizeKeyword, type CtaMatch } from "../lib/zapp-cta";

assert.equal(normalizeKeyword("  man\u0303ana "), "MAÑANA");
assert.equal(normalizeKeyword("gui\u0301a_2"), "GUÍA_2");
for (const invalid of ["dos palabras", "@perfil", "a".repeat(41), "123456789", ""]) {
  assert.equal(normalizeKeyword(invalid), "");
}

const cases: [string, string, CtaMatch["kind"]][] = [
  ["Comenta RECUPERA y te doy acceso", "RECUPERA", "signup"],
  ["Escribe RECUPERA para recibir el acceso a la Semana", "RECUPERA", "signup"],
  ["Comenta RECUPERA y te paso por privado el enlace para apuntarte al reto gratuito", "RECUPERA", "signup"],
  ["Comenta AYUDA y te escribo", "AYUDA", "conversation"],
  ["Escribe RECUPERA si quieres hablar de tus objetivos", "RECUPERA", "conversation"],
  ["Déjame en comentarios la palabra “mañana” y te envío el PDF.", "MAÑANA", "resource"],
  ["Pon «Guía» en los comentarios y te la paso por DM en vídeo", "GUÍA", "resource"],
  ["Escribe en los comentarios: 'AYUDA' y te escribo por privado", "AYUDA", "conversation"],
  ["Comenta la palabra clave: 👇\nPLAN_2 y te envío la guía", "PLAN_2", "resource"],
  ["Comenta guia y te paso la plantilla. Comenta GUIA.", "GUIA", "resource"],
  ["Comenta GUÍA", "GUÍA", "review"],
  ["Comenta aquí 👇🏽GUÍA y te la paso por DM", "GUÍA", "resource"],
  ["Comenta PLAN y te escribo para diagnosticarte", "PLAN", "review"],
  ["Comenta lo que quieras y te respondo.", "", "review"],
  ["Deja cualquier comentario.", "", "review"],
  ["Respondo a todos los comentarios", "", "review"],
];
for (const [text, keyword, kind] of cases) {
  const match = detect(text);
  assert.ok(match, text);
  assert.equal(match.keyword, keyword, text);
  assert.equal(match.kind, kind, text);
  assert.equal(match.conflict, false, text);
  assert.ok(match.evidence && !match.evidence.includes(text), text);
}
assert.equal(detect("Comenta GUÍA y te envío el PDF.", "gui\u0301a")?.conflict, false);
assert.equal(detect("Comenta GUÍA y te envío el PDF.", "PLAN")?.keyword, "GUÍA");

for (const text of [
  "",
  "Sígueme para aprender más.",
  "Mándame un DM con GUÍA",
  "Escribe GUÍA por privado.",
  "Escribe cualquier palabra por DM.",
  "Por DM, escribe PLAN y hablamos.",
  "Escribe «GUÍA» en un mensaje directo.",
  "¿Qué opinas? Comenta abajo.",
  "Comenta si te pasa.",
  "Comenta qué ejercicio prefieres.",
  "Comenta con tu compañero.",
  "Puedes comentarlo con tu equipo.",
  "Déjame tu opinión.",
  "Escribe tu correo en comentarios.",
  "Pon los pies en el suelo.",
  "Comenta @ejemplo",
  "Escribe inventado@example.org en los comentarios.",
  "Comenta 123456789",
  "Comenta tus síntomas.",
  "Comparte esta publicación y guarda la guía.",
  "¿Qué quieres que prepare? Deja un comentario.",
])
  assert.equal(detect(text), null, text);

for (const [text, explicit] of [
  ["Comenta GUÍA y te envío el PDF", "PLAN"],
  ["Comenta GUÍA o PLAN"],
  ["Comenta A o B"],
  ["Comenta la palabra quiero entrar"],
  ["Comenta «QUIERO ENTRAR»"],
  ["Escribe PLAN / GUÍA"],
  ["Comenta PLAN y te escribo. Comenta GUÍA y te envío el PDF."],
  ["Comenta PLAN y te escribo. Comenta PLAN y te doy acceso."],
  ["Comenta cualquier cosa", "PLAN"],
  ["Texto sin llamada", "GUÍA"],
]) {
  const result = detect(text, explicit);
  assert.equal(result?.kind, "review", text);
  assert.equal(result?.conflict, true, text);
}
console.log("Detección de palabras en comentarios de Instagram OK");
