"use strict";
// Ejecutar solo a mano en el Mac de edición. Nunca reclama, aprueba o publica trabajos del piloto.
const { readFile, stat } = require("node:fs/promises");
const { sign, createPrivateKey, randomUUID } = require("node:crypto");
const { put } = require("@vercel/blob/client");
const { join } = require("node:path");

async function main() {
  const name = process.argv[2];
  if (!name || !/\.mp4$/i.test(name)) throw new Error("archivo");
  const file = await stat(name);
  if (!file.isFile() || file.size < 32 || file.size > 60000000) throw new Error("tamaño");
  const data = await readFile(name);
  if (data.toString("ascii", 4, 8) !== "ftyp") throw new Error("formato");
  const signer = createPrivateKey(await readFile(join(__dirname, "../../device.pem")));
  const key = randomUUID();
  const body = JSON.stringify({ op: "sample", at: Date.now(), key });
  const result = await fetch("https://app.fisiofitteam.com/api/integrations/trial-render", {
    method: "POST",
    body,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      "content-type": "application/json",
      "x-trial-signature": sign(null, Buffer.from(body), signer).toString("base64"),
    },
  });
  if (!result.ok) throw new Error("HTTP " + result.status);
  const { path, token } = await result.json();
  if (!token || path !== "trial-previews/" + key + ".mp4") throw new Error("destino");
  const output = await put(path, data, {
    access: "private",
    token,
    contentType: "video/mp4",
    abortSignal: AbortSignal.timeout(120000),
  });
  if (
    output.pathname !== path ||
    !/^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/.test(new URL(output.url).hostname)
  )
    throw new Error("verificación");
  console.log("Muestra privada disponible en Trial Reels → Piloto.", data.length, "bytes");
}
main().catch((e) => {
  console.error(
    "No se pudo verificar la muestra.",
    /^(HTTP [0-9]{3}|archivo|tamaño|formato|destino|verificación)$/.test(e.message) ? e.message : e.name,
  );
  process.exitCode = 1;
});
