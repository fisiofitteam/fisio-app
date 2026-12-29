"use strict";
const { strict: assert } = require("node:assert");
const { plan, pace } = require("./plan.cjs");
const { permit, marks, narrator } = require("./voice.cjs");
const { launchSeries, movementFor, seriesMovements } = require("../../../lib/trial-series.ts");
const { createFrames } = require("./frames.cjs");
const sample = JSON.parse(require("node:fs").readFileSync("media/serie/voice.json"));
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
    assert.equal(cfg.full, i === 0);
    assert.equal(cfg.words.map((w) => w.text).join(" "), [v.hook, v.body, v.cta].join(" "));
    assert.equal(cfg.plates.at(-1).at(-1), cfg.words.length);
    assert.equal(cfg.starts.length, 5);
    assert.ok(cfg.seconds > 10 && cfg.seconds < 25);
    assert.ok(cfg.parts.at(-1).file);
    if (!i) {
      assert.equal(cfg.seconds, 19.68);
      assert.equal(cfg.words.map((w) => w.text).join(" "), sample.text);
    }
  }
  const v = items[0].value;
  for (const key of Object.values(seriesMovements)) {
    const cfg = await plan(v, key, pace);
    const paint = createFrames(cfg, 270);
    for (let n = 0; n < 5; n++)
      assert.equal(paint((cfg.starts[n] + (cfg.starts[n + 1] ?? cfg.seconds)) / 2).height, 480);
  }
  console.log("10 guiones, 10 movimientos, 50 escenas, voz, controles y cierre verificados");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
