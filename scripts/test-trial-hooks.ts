import assert from "node:assert/strict";
import { readTrialIdeas, trialGeneration, trialPrompt } from "../lib/trial-hooks";
import { defaultCTA, legacyCTA } from "../lib/trial-reels";

const topic = { mode: "hooks", problem: "Me cuesta volver a las dominadas" };
const base = {
  body: "Enseña tu última repetición.",
  scenes: ["Mira el final de la subida", "Y ahora el comienzo de la bajada"],
  visual: "Pizarra animada",
};
const hooks = Array.from({ length: 10 }, (_, i) => ({
  hook: `Apertura ${i + 1}`,
  angle: `Enfoque ${i + 1}`,
}));
const cta = "Mándame el reel por privado.";

for (const count of [0, -1, 1.5, 11])
  assert.equal(trialGeneration.safeParse({ ...topic, count }).success, false);
assert.equal(trialGeneration.safeParse({ mode: "hooks", problem: " " }).success, false);
assert.equal(trialGeneration.safeParse({ ...topic, scenes: Array(7).fill("a") }).success, false);
assert.equal(trialGeneration.safeParse({ ...topic, visual: "x".repeat(1201) }).success, false);

const first = trialGeneration.parse({ ...topic, body: "", hook: "", count: 10, cta });
const batch = readTrialIdeas(first, JSON.stringify({ ...base, hooks, cta: "Otro cierre" }));
assert.deepEqual(
  batch,
  hooks.map((h) => ({ ...base, ...h, cta })),
);

const current = trialGeneration.parse({ ...topic, ...base, cta, count: 1, hook: "¿Qué harías aquí?" });
const oneHook = hooks.slice(0, 1);
const expected = [{ ...base, ...oneHook[0], cta }];
assert.deepEqual(readTrialIdeas(current, JSON.stringify({ hooks: oneHook })), expected);
assert.deepEqual(
  readTrialIdeas(current, JSON.stringify({ hooks: oneHook, body: "Cambio", visual: "Cambio", scenes: [] })),
  expected,
);
assert.throws(() =>
  readTrialIdeas(current, JSON.stringify({ hooks: [{ hook: "QUE HARIAS AQUI", angle: "Pregunta" }] })),
);
assert.throws(() => readTrialIdeas(first, JSON.stringify({ hooks: oneHook, ...base })));
assert.throws(() => readTrialIdeas(first, JSON.stringify({ hooks: Array(10).fill(hooks[0]), ...base })));
assert.throws(() => readTrialIdeas(first, "texto inválido"));
const prompt = trialPrompt(first, {
  brand: "Marca de prueba",
  voiceTone: "",
  dos: "",
  donts: "",
  structureHints: "",
  goodExamples: "",
  badExamples: "",
});
assert.match(prompt.system, /10 aperturas/);
assert.match(prompt.system, /sin cámara/);
assert.equal(JSON.parse(prompt.user).marca.brand, "Marca de prueba");
assert.equal(JSON.parse(prompt.user).encargo.cta, cta);

const angles = trialGeneration.parse({ ...topic, mode: "angles", cta });
const ideas = hooks.slice(0, 3).map((h, i) => ({ ...base, ...h, body: `Desarrollo ${i}` }));
for (const previous of ["", legacyCTA]) {
  assert.ok(
    readTrialIdeas({ ...first, cta: previous }, JSON.stringify({ ...base, hooks })).every(
      (i) => i.cta === defaultCTA,
    ),
  );
  assert.ok(
    readTrialIdeas({ ...angles, cta: previous }, JSON.stringify({ ideas })).every(
      (i) => i.cta === defaultCTA,
    ),
  );
}
assert.deepEqual(
  readTrialIdeas(angles, JSON.stringify({ ideas })),
  ideas.map((i) => ({ ...i, cta })),
);
assert.throws(() =>
  readTrialIdeas(angles, JSON.stringify({ ideas: ideas.map((i) => ({ ...i, body: "Igual" })) })),
);
assert.throws(() => readTrialIdeas(angles, JSON.stringify({ ideas: ideas.slice(1) })));
for (const unsuitable of [
  "Cuando me pasas un vídeo",
  "Me mandas tu serie.",
  "Grábate de perfil.",
  "Otra vez ".repeat(15).trim(),
  "¿Subes? ¿Bajas?",
]) {
  assert.throws(() => readTrialIdeas(first, JSON.stringify({ ...base, hooks, body: unsuitable })));
  assert.throws(() =>
    readTrialIdeas(
      angles,
      JSON.stringify({ ideas: [{ ...ideas[0], scenes: [unsuitable] }, ...ideas.slice(1)] }),
    ),
  );
  assert.throws(() =>
    readTrialIdeas(current, JSON.stringify({ hooks: [{ ...oneHook[0], hook: unsuitable }] })),
  );
  const manual = { ...current, body: unsuitable, scenes: [unsuitable] };
  assert.equal(readTrialIdeas(manual, JSON.stringify({ hooks: oneHook }))[0].body, unsuitable);
}
console.log("Trial Reels · validación, conservación de guion, diez ganchos y tres enfoques correctos.");
