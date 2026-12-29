const { createCanvas } = require("@napi-rs/canvas");
const { createFrames } = require("./frames.cjs");
const { plan, pace } = require("./plan.cjs");
const { launchSeries, movementFor } = require("../../../lib/trial-series.ts");
const { writeFileSync } = require("node:fs");
async function run() {
  const sheet = createCanvas(205 * 8, 365 * 5),
    c = sheet.getContext("2d");
  for (const [i, { value: item }] of launchSeries().entries()) {
    const cfg = await plan(item, movementFor(item.theme), pace);
    const draw = createFrames(cfg, 540);
    const at = [0.69, 0.67, 0.67, 0.83, 0.7, 0.7, 0.5].map(
      (p, n) => cfg.starts[n] + p * ((cfg.starts[n + 1] ?? cfg.seconds) - cfg.starts[n]),
    );
    if (i % 2 === 0)
      at.forEach((v, j) =>
        c.drawImage(draw(v), [0, 2, 3, 4, 5, 6, 7][j] * 205, Math.floor(i / 2) * 365, 205, 365),
      );
    else c.drawImage(draw(at[0]), 205, Math.floor(i / 2) * 365, 205, 365);
    console.log(i, item.theme, cfg.seconds, cfg.full);
  }
  writeFileSync("/tmp/serie.jpg", sheet.toBuffer("image/jpeg", 94));
}
run();
