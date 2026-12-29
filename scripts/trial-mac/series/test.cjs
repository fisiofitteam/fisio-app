"use strict";
const { strict: assert } = require("node:assert");
const { plan, pace } = require("./plan.cjs");
const { permit, marks, narrator } = require("./voice.cjs");
const { launchSeries, movementFor, seriesMovements } = require("../../../lib/trial-series.ts");
const { createFrames } = require("./frames.cjs");
const { seriesLessons } = require("../../../lib/trial-lessons.ts");
const wallet = { currency: "usd", remaining_balance: 5, auto_reload: { enabled: false } };
const valid = (patch) => permit({ billing_type: "wallet", wallet: { ...wallet, ...patch } });
assert.ok(valid({}));
assert.ok(!valid({ auto_reload: { enabled: true } }));
assert.ok(!valid({ remaining_balance: 0 }));
assert.ok(!valid({ currency: "other" }));
assert.ok(!permit({ billing_type: "subscription" }));
assert.equal(
  marks("Uno dos", {
    duration: 0.9,
    original_words: [
      { start_time: 0.01, end_time: 0.2 },
      { start_time: 0.34, end_time: 0.7 },
    ],
  }).words[1].start_time,
  0.34,
);
assert.equal(
  marks("Una", {
    duration: 1,
    original_characters: Array.from("Una", (text, i) => ({
      text,
      start_time: i * 0.1,
      end_time: i * 0.1 + 0.1,
    })),
  }).words[0].start_time,
  0,
);
(async () => {
  const items = launchSeries();
  for (const [i, { value: v }] of items.entries()) {
    const cfg = await plan(v, movementFor(v.theme), narrator("TR-270104-01", null));
    assert.equal(cfg.lesson, true);
    assert.equal(cfg.words.map((w) => w.text).join(" "), [v.hook, v.body, v.cta].join(" "));
    assert.equal(cfg.plates.at(-1).at(-1), cfg.words.length);
    assert.equal(cfg.starts.length, 7);
    assert.ok(cfg.seconds >= 35 && cfg.seconds <= 50);
    assert.ok(cfg.parts.at(-1).file);
    assert.deepEqual(v.scenes, items[i - (i % 2)].value.scenes);
    assert.ok(v.scenes.every((s) => s.length <= 180));
  }
  const v = items[0].value;
  for (const key of Object.values(seriesMovements)) {
    const scenes = seriesLessons[key].scenes;
    assert.ok(scenes.join("").length <= 800);
    const cfg = await plan({ ...v, scenes, body: scenes.join(" ") }, key, pace);
    assert.ok(cfg.seconds >= 35 && cfg.seconds <= 50);
    const paint = createFrames(cfg, 270);
    for (let n = 0; n < 7; n++)
      assert.equal(paint((cfg.starts[n] + (cfg.starts[n + 1] ?? cfg.seconds)) / 2).height, 480);
  }
  console.log("10 guiones, 10 movimientos, 70 escenas, voz, controles y cierre verificados");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
