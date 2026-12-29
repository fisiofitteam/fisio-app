"use strict";
// Prueba local. No necesita cuenta, red, clave ni permisos de publicación.
const { renderSeries } = require("./render.cjs");
const { launchSeries, movementFor } = require("../../../lib/trial-series.ts");
async function batch() {
  const items = launchSeries();
  for (const [i, { value }] of items.entries()) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(String(i))) continue;
    const r = await renderSeries(value, movementFor(value.theme));
    console.log(i, value.theme, r.seconds, r.mp4.length, r.full ? "voz" : "visual");
  }
}
batch().catch((e) => {
  console.error(e.message.slice(-350));
  process.exitCode = 1;
});
