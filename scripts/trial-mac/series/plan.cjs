"use strict";
const path = require("node:path"),
  fs = require("node:fs");
const assets = path.resolve("media/serie");
const base = JSON.parse(fs.readFileSync(path.join(assets, "voice.json")));
const baseAudio = path.join(assets, "kip.ogg");
const split = (s) => s.trim().split(/\s+/);
const sample = split(base.text);
function recorded(from, until, start, end) {
  return {
    file: baseAudio,
    in: start,
    length: end - start,
    words: base.words
      .slice(from, until)
      .map((e, j) => ({
        text: sample[from + j],
        start_time: e.start_time - start,
        end_time: e.end_time - start,
      })),
  };
}
function pace(text) {
  let length = 0.08;
  const words = split(text).map((text) => {
    const start_time = length;
    length += Math.max(0.175, Math.min(0.585, 0.128 + text.length * 0.04));
    const end_time = length;
    length += /[.?!]$/.test(text) ? 0.225 : /,$/.test(text) ? 0.11 : 0.023;
    return { text, start_time, end_time };
  });
  return { words, length: Math.ceil((length + 0.11) * 25) / 25 };
}
// Partir por grupos sintácticos. El separador / marca el salto de línea y | un plano nuevo.
const layout = {
  "¿Puedes hacer dominadas sueltas, pero cuando las enlazas te duele el hombro?": "2/2|4/4",
  "Una dominada, sin problema. Enlazas dos y te pincha el hombro.": "2/2|4/3",
  "Hoy tocan diez. Si las haces de una en una, practicas cero enlaces.": "3|3/4|3",
  "De dos en dos, cinco.": "4/1",
  "¿Y si de momento tu hombro solo tolera uno? Pues dos seguidas y las otras ocho sueltas. Siguen siendo diez.":
    "4/5|3/5|3",
  "¿Cambias los toes to bar por sit-ups porque te duele el hombro?": "2/3|3/4",
  "¿Llevas meses haciendo sit-ups y echas de menos los toes to bar?": "2/2|4/4",
  "Los sit-ups te resuelven el WOD.": "2/4",
  "Para volver a la barra, concreta.": "5/1",
  "¿Te molesta al colgarte, al balancearte o al subir los pies?": "2/2|2/5",
  "¿El hombro ya no te duele o llevas dos semanas sin hacer fondos?": "2/4|4/3",
  "Dos semanas sin dolor de hombro. Dos semanas sin tocar las anillas.": "2/4|2/4",
  "Que no te moleste en el día a día es buena señal.": "4/5|3",
  "Ahora falta saber qué pasa": "2/3",
  "cuando vuelves a sostener tu peso en las anillas.": "4/5",
  "¿Te da miedo meterte debajo de la barra en el snatch?": "3/1|4/3",
  "El power snatch te sale. El squat snatch te da respeto.": "3/2|3/3",
  "Haces un power y bajas en sentadilla.": "3/4",
  "Misma barra. Acabas en la misma posición.": "2|3/2",
  "Pero ¿te fías del hombro para recibirla directamente ahí?": "3/2|2/2",
  "¿Te molesta la lumbar en el remo? Hay un dato que igual no apuntas.": "4/3|4/3",
  "¿Te molesta la espalda desde la primera palada o al final del remo?": "4/4|5",
  "Mismo ritmo. Ayer empezó en el metro cien. Hoy, en el cuatrocientos.": "2|2/4|3/1",
  "Si solo apuntas “dolor”, parecen dos días iguales.": "4|4",
  "Anota el metro en que empezó.": "3/3",
  "Sígueme para aprender a gestionar el dolor y las lesiones en CrossFit.": "3/4|3/2",
};
function platesFor(text, start) {
  const w = split(text);
  const groups = layout[text]?.split("|").map((g) => g.split("/").map(Number));
  if (groups && groups.flat().reduce((a, b) => a + b, 0) === w.length)
    return groups.map((g) => [start, ...g.map((n) => (start += n))]);
  if (groups) throw Error("Texto no alineado: " + text);
  const out = [];
  let i = 0;
  while (i < w.length) {
    const starts = [i];
    for (let line = 0; line < 2 && i < w.length; line++) {
      let k = i++;
      while (i < w.length && w.slice(k, i + 1).join(" ").length <= 21 && !/[.!?]$/.test(w[i - 1])) i++;
      starts.push(i);
    }
    out.push(starts.map((n) => n + start));
  }
  return out;
}
// Equilibra los subtítulos por frase, evitando dejar artículos o preposiciones al final.
function lines(w) {
  const cost = [0],
    prev = [-1];
  const weak =
    /^(?:a|al|la|las|los|el|y|o|si|su|sus|de|del|en|que|un|una|por|para|me|te|se|con|tu|tus|pero|ese|esas|esa)$/i;
  for (let j = 1; j <= w.length; j++) {
    cost[j] = Infinity;
    for (let i = j - 1; i >= 0; i--) {
      const s = w.slice(i, j).join(" ");
      if (s.length > 23 && j > i + 1) break;
      const bad = j < w.length && weak.test(w[j - 1]) ? 50 : 0;
      const score =
        cost[i] +
        18 +
        bad +
        (s.length - 17) ** 2 * 0.24 +
        (s.length < 7 ? 40 : 0) -
        (/[,;]$/.test(w[j - 1]) ? 18 : 0);
      if (score < cost[j]) {
        cost[j] = score;
        prev[j] = i;
      }
    }
  }
  const out = [];
  for (let j = w.length; j > 0; j = prev[j]) out.unshift(j);
  return out;
}
function phrasePlates(text, start) {
  const w = split(text),
    out = [];
  for (let i = 0; i < w.length; ) {
    let j = i + 1;
    while (j < w.length && !/[.?!]$/.test(w[j - 1])) j++;
    const ends = lines(w.slice(i, j));
    let a = i + start;
    while (ends.length) {
      const b = ends.splice(0, 2).map((n) => n + i + start);
      out.push([a, ...b]);
      a = b.at(-1);
    }
    i = j;
  }
  return out;
}
async function plan(item, key, getVoice) {
  const { hook, body, cta, scenes } = item;
  const lesson = scenes.length === 5;
  if (!key || (!lesson && scenes.length !== 3) || scenes.join(" ") !== body || !hook || !cta)
    throw Error("Guion sin correspondencia");
  const original = [sample.slice(0, 12), sample.slice(12, 50), sample.slice(50)].map((w) => w.join(" "));
  const parts = [],
    words = [],
    starts = [0],
    plates = [];
  let time = 0;
  const blocks = lesson ? [hook, ...scenes, cta] : [hook, body, cta];
  for (const [i, text] of blocks.entries()) {
    const ref = i === 0 ? 0 : i === blocks.length - 1 ? 2 : lesson ? -1 : 1;
    const piece =
      original[ref] === text
        ? [recorded(0, 12, 0, 3.96), recorded(12, 50, 3.96, 15.53), recorded(50, 62, 15.53, 19.68)][ref]
        : await getVoice(text, i);
    if (!piece?.words?.length || piece.words.map((z) => z.text).join(" ") !== text || !(piece.length > 0))
      throw Error("Falta locución o marcas de tiempo");
    if (i > 0) starts.push(time);
    if (!lesson && i === 1) {
      let a = split(scenes[0]).length;
      starts.push(
        time + piece.words[a].start_time - 0.06,
        time + piece.words[a + split(scenes[1]).length].start_time - 0.06,
      );
    }
    for (const w of piece.words)
      words.push({ ...w, start_time: w.start_time + time, end_time: w.end_time + time });
    parts.push({ ...piece, at: time });
    time += piece.length;
  }
  let at = 0;
  for (const s of [hook, ...scenes, cta]) {
    plates.push(...(layout[s] ? platesFor(s, at) : phrasePlates(s, at)));
    at += split(s).length;
  }
  if (
    !Number.isFinite(time) ||
    time > 64 ||
    time < 4 ||
    starts.some((z, i) => !Number.isFinite(z) || (i && z <= starts[i - 1]))
  )
    throw Error("Duración no válida");
  // Ajuste de tempo solo cuando la locución natural sale del intervalo. Se mantienen los tonos y se escalan las marcas.
  const tempo = lesson ? time / Math.min(49.8, Math.max(35.2, time)) : 1;
  if (lesson && (tempo < 0.82 || tempo > 1.3)) throw Error("Revisar el ritmo de la explicación");
  if (tempo !== 1) {
    for (const w of words) {
      w.start_time /= tempo;
      w.end_time /= tempo;
    }
    for (let i = 0; i < starts.length; i++) starts[i] /= tempo;
    for (const p of parts) p.at /= tempo;
    time /= tempo;
  }
  return {
    lesson,
    tempo,
    key,
    title: item.theme.split(" · ")[0],
    hook,
    parts,
    words,
    starts,
    plates,
    seconds: Math.ceil(time * 25 - 1e-6) / 25,
    full: parts.every((p) => p.file),
  };
}
module.exports = { plan, pace, platesFor };
