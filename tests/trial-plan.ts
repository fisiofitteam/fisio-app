import { launchSeries, movementFor } from "../lib/trial-series";
import { trialExamples } from "../lib/trial-examples";
import assert from "node:assert/strict";
import { planWeek } from "../lib/trial-plan";
import { motionPlan } from "../lib/trial-motion";
import { blankTrial, defaultCTA, type Trial } from "../lib/trial-reels";
import { trialInput } from "../lib/trial-store";

// node --import tsx tests/trial-plan.ts
type Input = Parameters<typeof planWeek>[0];
const base: Input = {
  week: "2027-01-04",
  count: 10,
  topics: [],
  history: [],
  signals: {},
  useAI: false,
  mix: [],
  minLeads: 2,
};
const test = (partial: Partial<Input> = {}) => planWeek({ ...base, ...partial });
const winner: Trial = {
  ...blankTrial(),
  id: "winner",
  code: "D2",
  batch: "old",
  version: 2,
  mediaId: "123456789012345",
  captures: {},
  theme: "Kipping · Bajada",
  status: "Publicado",
  published: new Date(Date.now() - 192 * 3600000).toISOString(),
  hook: "¿Y al bajar de la dominada?",
  body: "En las dominadas sueltas te bajas de la barra. El enlace queda pendiente.",
  cta: "Envíame el reel y dime qué parte quieres comentar.",
  scenes: ["La vuelta después de la dominada"],
  notes: "NOTAS_PRIVADAS",
  asset: "https://example.invalid",
  instagram: "123456789012345",
  format: "Pizarra animada",
  m: { qualified: 3, visits: 20, reach: 2000 },
};

async function run() {
  const first = await test();
  assert.equal(trialExamples.length, 5);
  assert.equal(new Set(trialExamples.flatMap((e) => e.hooks)).size, 10);
  for (const entry of trialExamples) {
    assert.ok(entry.hooks.every((h) => h.split(/\s+/).length <= 16));
    assert.ok(entry.scenes.every((s) => s.length <= 180));
    assert.ok(entry.ref.startsWith("https://www.instagram.com/reel/"));
  }
  assert.equal(first.ideas, 30);
  assert.equal(first.usedAI, false);
  assert.equal(first.items.length, 10);
  assert.deepEqual(first, await test());
  assert.deepEqual(
    ["animation", "clip", "avatar", "camera"].map((s) => first.items.filter((t) => t.source === s).length),
    [4, 3, 2, 1],
  );
  assert.equal(new Set(first.items.map((x) => x.value.hook)).size, 10);
  assert.equal(new Set(first.items.map((x) => x.value.body)).size, 5);
  assert.equal(first.items.filter((x) => x.reason.includes("Cambia también el formato")).length, 2);
  for (let i = 0; i < 10; i += 2) {
    const [a, b] = first.items.slice(i, i + 2);
    for (const k of ["theme", "body", "cta", "scenes", "problem"] as const)
      assert.deepEqual(a.value[k], b.value[k]);
    assert.notEqual(a.value.hook, b.value.hook);
    assert.equal(a.value.cta, defaultCTA);
  }
  for (let count = 1; count <= 14; count++) {
    const { items } = await test({ count, mix: [1, 0, 0, 0] });
    assert.equal(items.length, count);
    for (const x of items) {
      assert.equal(x.source, "animation");
      assert.ok(x.score >= 1 && x.score <= 100 && x.reason.length);
      assert.equal(x.caption.split("\n\n")[0], x.value.hook);
      assert.equal(x.caption.split("\n\n").at(-1), defaultCTA);
      assert.equal(x.caption.split(defaultCTA).length, 2);
      assert.equal(motionPlan(x.value.visual).length, x.value.scenes.length + 1);
      assert.equal(x.value.planned, "");
      assert.ok(trialInput.safeParse(x.value).success);
    }
    if (count >= 4)
      for (const z of ["hombro", "lumbar"]) assert.ok(items.some((x) => x.value.angle.includes(z)));
  }
  await assert.rejects(test({ week: "2027-01-05" }));
  await assert.rejects(test({ week: "2027-02-31" }));
  await assert.rejects(test({ count: 0 }));
  await assert.rejects(test({ count: 15 }));
  const focused = await test({ topics: ["Cambios en dominadas"] });
  assert.ok(focused.items[0].value.theme.includes("Dominadas"));
  const references = [
    { hook: "Así se ve el hombro al enlazar dominadas", reach: 42000, saves: 1450, shares: 520 },
  ];
  const inspired = await test({ topics: ["dominadas"], references });
  const kipping = "¿Puedes hacer dominadas sueltas, pero cuando las enlazas te duele el hombro?";
  assert.equal(focused.items[0].value.hook, kipping);
  assert.equal(inspired.items[0].value.hook, kipping);
  assert.match(inspired.items[1].value.hook, /Enlazas dos/);
  const workedExample = [
    "Hoy tocan diez. Si las haces de una en una, practicas cero enlaces.",
    "De dos en dos, cinco.",
    "¿Y si de momento tu hombro solo tolera uno? Pues dos seguidas y las otras ocho sueltas. Siguen siendo diez.",
  ];
  assert.deepEqual(inspired.items[0].value.scenes, workedExample);
  const withoutCopy = await test({
    topics: ["dominadas"],
    references: [{ ...references[0], hook: kipping }],
  });
  assert.ok(withoutCopy.items.every((i) => i.value.hook !== kipping));
  assert.match(inspired.summary, /últimos seis meses/);
  assert.ok(
    inspired.items.every((i) => i.value.hook !== references[0].hook && i.caption.endsWith(defaultCTA)),
  );
  const objections = await test({ signals: { "objeción:precio": 40 } });
  assert.match(objections.items[0].value.angle, /precio/);
  assert.match(objections.items[0].reason, /precio/);
  assert.deepEqual(first, await test({ signals: { precio: -12, lumbar: NaN, tiempo: Infinity } }));
  const control = await test({ history: [winner] });
  for (const { value: v } of control.items.slice(0, 2)) {
    assert.equal(v.originalId, winner.id);
    assert.equal(v.repeat, true);
    assert.equal(v.format, winner.format);
    assert.equal(v.body, winner.body);
    assert.deepEqual(v.scenes, winner.scenes);
    assert.equal(v.cta, defaultCTA);
    assert.notEqual(v.hook, winner.hook);
    assert.equal(v.status, "Borrador");
    assert.deepEqual(v.m, {});
    assert.ok(!v.instagram && !v.published && !v.notes && !v.asset);
  }
  assert.equal(control.items.filter((t) => t.value.repeat).length, 2);
  for (const x of control.items) {
    assert.ok(!x.caption.includes(winner.cta));
    assert.ok(x.caption.endsWith(defaultCTA));
  }
  const updated = await test({ history: [{ ...winner, cta: defaultCTA }] });
  assert.equal(updated.items.filter((x) => x.value.originalId === winner.id).length, 2);
  assert.match(control.summary, /Pizarra animada/);
  const custom = await test({ history: [{ ...winner, theme: "Vuelta al box después de vacaciones" }] });
  assert.equal(custom.items[0].value.originalId, winner.id);
  for (const partial of [
    { status: "Archivado" as const },
    { published: new Date().toISOString() },
    { repeat: true },
    { decision: "Descartar" as const },
    { m: { qualified: 1, visits: 900 } },
    { m: { qualified: 3, visits: null } },
    { m: { qualified: 6, visits: 0 } },
    { m: { qualified: null, visits: 7 } },
    { body: "Escríbeme a ejemplo@example.invalid" },
    { body: "Siempre me mandas la parte en la que pasas la barbilla." },
    { body: "¿Cómo bajas? ¿En qué momento te molesta?" },
    { body: "Una frase larga. ".repeat(16) },
    { scenes: ["Cuando me pasas un vídeo, veo el final."] },
  ]) {
    const p = await test({ history: [{ ...winner, ...partial }] });
    assert.ok(!p.items.some((t) => t.value.originalId));
  }
  const prev = { ...winner, id: "other", repeat: true, originalId: winner.id };
  const repeated = await test({ history: [winner, prev] });
  assert.ok(!repeated.items.some((t) => t.value.repeat));
  const next = await test({ week: "2027-01-11" });
  assert.notDeepEqual(next.items, first.items);
  const launch = launchSeries();
  assert.equal(launch.length, 10);
  assert.equal(new Set(launch.map((e) => e.value.hook)).size, 10);
  assert.equal(launch[0].value.hook, kipping);
  const known = new Set<string>();
  const seriesHistory: Trial[] = [];
  for (let n = 0; n < 12; n++) {
    const week = new Date(Date.parse(base.week) + 604800000 * n).toISOString().slice(0, 10);
    const plan = await test({ week, mix: [100, 0, 0, 0], series: true, history: seriesHistory });
    assert.equal(new Set(plan.items.map((e) => movementFor(e.value.theme))).size, 5);
    for (const [k, item] of plan.items.entries()) {
      const v = item.value;
      assert.ok(movementFor(v.theme));
      assert.ok(!known.has(v.hook));
      assert.equal(item.source, "animation");
      assert.equal(v.cta, defaultCTA);
      assert.equal(v.body, plan.items[k - (k % 2)].value.body);
      known.add(v.hook);
      seriesHistory.push({ ...winner, ...v, id: week + "-" + k, planned: week });
    }
  }
  console.log("Serie animada · 120 propuestas comprobadas.");
  const archive: Trial[] = [];
  const hooks = new Set<string>();
  for (let i = 0; i < 52; i++) {
    const week = new Date(Date.parse(base.week) + i * 604800000).toISOString().slice(0, 10);
    const p = await test({ week, history: archive });
    for (const { value } of p.items) {
      assert.ok(!hooks.has(value.hook));
      assert.ok(value.hook.split(/\s+/).length <= 16, value.hook);
      assert.ok(value.body === workedExample.join(" ") || value.body.split(/\s+/).length <= 28, value.body);
      for (const text of [value.hook, value.body, value.scenes.join(" ")]) {
        assert.doesNotMatch(text, /v[ií]deo|grab[aá]|me (mandas|pasas|dices|cuentas)|ens[eé]ñame|descanso/i);
        assert.ok((text.match(/\?/g)?.length ?? 0) <= 1, text);
      }
      assert.equal(value.cta, defaultCTA);
      hooks.add(value.hook);
      archive.push({
        ...winner,
        ...value,
        id: "t" + archive.length,
        code: "T" + archive.length,
        planned: week,
      });
    }
  }
  assert.equal(hooks.size, 520);
  console.log(
    "Trial planner OK. Señales, controles, cuotas, guiones y 52 semanas con 520 aperturas locales distintas.",
  );

  // El SDK se ejecuta con fetch sustituido, sin credenciales ni llamadas reales.
  delete process.env.ANTHROPIC_API_KEY;
  assert.deepEqual(await test({ useAI: true }), first);
  process.env.ANTHROPIC_API_KEY = "mock";
  process.env.ANTHROPIC_BASE_URL = "https://test.invalid";
  let attempts = 0,
    mode = "ok";
  globalThis.fetch = async (input, init) => {
    attempts++;
    const url = new URL(String(input));
    assert.equal(url.host, "test.invalid");
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.model, "claude-haiku-5-5");
    assert.doesNotMatch(
      JSON.stringify(payload),
      /NOTAS_PRIVADAS|TEMA_PRIVADO|Así se ve el hombro al enlazar|ejemplo\.invalid|123456789012345/,
    );
    if (url.pathname.endsWith("/count_tokens"))
      return Response.json({ input_tokens: mode === "over" ? 10001 : 900 });
    assert.equal(payload.max_tokens, 6000);
    assert.equal(payload.service_tier, "standard_only");
    if (mode === "failure")
      return Response.json({ error: { type: "overloaded_error", message: "test" } }, { status: 529 });
    const briefs = JSON.parse(payload.messages[0].content) as {
      index: number;
      tema: string;
      ejemplo: string[];
    }[];
    assert.match(payload.system, /28 palabras/);
    const pairs = briefs.map(({ index, tema, ejemplo }) => {
      const title = tema.split(" · ")[0];
      return {
        index,
        hooks: [title + " en el box. ¿Cuándo dudas?", title + " al empezar el WOD."],
        scenes:
          mode === "unsafe"
            ? ["Un diagnóstico sin garantías", ...ejemplo.slice(1)]
            : mode === "video"
              ? ["Cuando me mandas un vídeo", ...ejemplo.slice(1)]
              : mode === "long"
                ? [
                    "Lo que te quiero decir es que ".repeat(3),
                    "Lo que te pasa es normal, hay varios ejemplos.",
                    "Una frase más.",
                  ]
                : mode === "questions"
                  ? ["¿Qué te duele?", "¿Qué notas?", "¿Es aquí?"]
                  : ejemplo,
      };
    });
    return Response.json({
      content: [{ type: "text", text: mode === "bad" ? "{}" : JSON.stringify({ pairs }) }],
      stop_reason: "end_turn",
    });
  };
  const ai = await test({ references, useAI: true, topics: ["TEMA_PRIVADO"], history: [winner] });
  assert.equal(attempts, 2);
  assert.equal(ai.usedAI, true);
  assert.equal(ai.items[0].value.body, winner.body);
  const fixed = await test({ useAI: true, topics: ["dominadas"], references });
  assert.equal(fixed.items[0].value.hook, kipping);
  assert.equal(fixed.items[1].value.body, workedExample.join(" "));
  for (mode of ["bad", "failure", "over", "unsafe", "video", "long", "questions"]) {
    attempts = 0;
    assert.deepEqual(await test({ useAI: true }), first);
    assert.equal(attempts, mode === "over" ? 1 : 2);
  }
  attempts = 0;
  assert.deepEqual(await test(), first);
  assert.equal(attempts, 0);
  console.log(
    "Trial planner AI OK. Credenciales simuladas, límites de consumo, privacidad y recuperación editorial.",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
