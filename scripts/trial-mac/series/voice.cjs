"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const { privateDecrypt, createHash, constants } = require("node:crypto");
const { pace } = require("./plan.cjs");
const voice = "c0f5221ea3f240338b2efdb43e4a64a3";
const root = path.resolve("runs/voice-series");
const limit = 5000;
const fingerprint = (s) => createHash("sha256").update(s).digest("hex");
function check(value) {
  if (!value) throw Error("Comprobación de voz fallida");
}
async function getBytes(response, max) {
  check(response.ok && response.body && !(Number(response.headers.get("content-length")) > max));
  const chunks = [];
  let n = 0;
  for await (const chunk of response.body) {
    n += chunk.length;
    check(n <= max);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function request(key, route, payload, id) {
  const h = { "x-api-key": key, accept: "application/json" };
  if (id) h["Idempotency-Key"] = id;
  if (payload) h["content-type"] = "application/json";
  const r = await fetch("https://api.heygen.com/v3/" + route, {
    method: payload ? "POST" : "GET",
    headers: h,
    body: payload ? JSON.stringify(payload) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(payload ? 75000 : 12000),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  const value = JSON.parse((await getBytes(r, 1600000)).toString("utf8"));
  check(value.data && !value.error);
  return value.data;
}
function permit(me) {
  const w = me?.wallet;
  return (
    me?.billing_type === "wallet" &&
    w &&
    Number.isFinite(w.remaining_balance) &&
    (w.currency?.toLowerCase() === "usd"
      ? w.remaining_balance >= 0.01
      : w.currency?.toLowerCase() === "credits" && w.remaining_balance >= 0.2) &&
    (w.auto_reload == null || w.auto_reload.enabled === false)
  );
}
function marks(text, r) {
  const length = Math.ceil((r.duration + 0.035) * 25) / 25;
  check(length > 0 && length < 25);
  const raw = text.split(/\s+/),
    chars = r.original_characters;
  let words;
  if (Array.isArray(chars) && chars.map((c) => c.text).join("") === text) {
    words = Array.from(text.matchAll(/\S+/gu), ({ 0: token, index }) => {
      const span = chars.slice(index, index + token.length).filter((q) => /[\p{L}\p{N}]/u.test(q.text));
      return { text: token, start_time: span[0]?.start_time, end_time: span.at(-1)?.end_time };
    });
  } else if (r.original_words?.length === raw.length) {
    words = r.original_words.map((w, i) => ({
      text: raw[i],
      start_time: w.start_time,
      end_time: w.end_time,
    }));
  }
  if (
    !words ||
    words.some(
      (w, i) =>
        !Number.isFinite(w.start_time) ||
        w.end_time < w.start_time ||
        !Number.isFinite(w.end_time) ||
        w.end_time > length + 0.09 ||
        (i && w.start_time < words[i - 1].start_time),
    )
  ) {
    const approx = pace(text);
    words = approx.words.map((w) => ({
      ...w,
      start_time: (w.start_time * length) / approx.length,
      end_time: (w.end_time * length) / approx.length,
    }));
  }
  return { length, words };
}
function reserve(week, ref, size) {
  check(/^TR-\d{6}$/.test(week));
  const dir = path.join(root, week);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = path.join(dir, ".lock");
  fs.mkdirSync(lock);
  try {
    const total = fs
      .readdirSync(dir)
      .filter((n) => n.endsWith(".json"))
      .reduce((s, n) => s + JSON.parse(fs.readFileSync(path.join(dir, n))).size, 0);
    check(total + size <= limit);
    fs.writeFileSync(path.join(dir, ref + ".json"), JSON.stringify({ size }), { flag: "wx", mode: 0o600 });
  } finally {
    fs.rmdirSync(lock);
  }
}
function narrator(code, wrapped) {
  let key = "",
    blocked = false;
  const week = code.slice(0, 9);
  return async (text) => {
    try {
      check(
        /^TR-\d{6}-\d{2}$/.test(code) &&
          text.length <= 480 &&
          !/[<>\[\]{}@]|https?:|www\.|\d{4}|\p{C}/iu.test(text),
      );
      fs.mkdirSync(root, { recursive: true, mode: 0o700 });
      const ref = fingerprint([voice, "es", "0.98", text].join("\n"));
      const file = path.join(root, ref + ".wav"),
        meta = file + ".json";
      if (fs.existsSync(file) && fs.existsSync(meta)) return { ...JSON.parse(fs.readFileSync(meta)), file };
      if (!wrapped || blocked) return pace(text);
      const keyRef = fingerprint(wrapped);
      const block = path.join(root, week + "-" + keyRef + ".blocked");
      if (fs.existsSync(block)) return pace(text);
      if (!key) {
        key = privateDecrypt(
          {
            key: fs.readFileSync("avatar.pem"),
            padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: "sha256",
          },
          Buffer.from(wrapped, "base64"),
        )
          .toString("utf8")
          .trim();
        check(key && !/\s/.test(key));
        const me = await request(key, "users/me");
        check(permit(me));
        const v = await request(key, "models/audio/voices/" + voice);
        check(v.voice_id === voice && v.status === "ACTIVE" && v.mode === "instant");
      }
      const id = fingerprint(week + ref + keyRef);
      reserve(week, id, text.length);
      try {
        const r = await request(
          key,
          "models/audio/tts",
          { voice_id: voice, text, language: "es", speed: 0.98, with_timestamps: true },
          id,
        );
        const pending = file + ".pending";
        fs.writeFileSync(pending, JSON.stringify(r), { mode: 0o600 });
        const url = new URL(r.audio_url);
        check(
          url.protocol === "https:" &&
            (url.hostname === "heygen-resources-prod.s3.amazonaws.com" ||
              /^(?:resource|files|cdn|assets)[0-9]*\.heygen\.(?:ai|com)$/.test(url.hostname)) &&
            !url.username &&
            !url.password &&
            !url.port,
        );
        const wav = await getBytes(
          await fetch(url, { redirect: "error", signal: AbortSignal.timeout(45000) }),
          8000000,
        );
        check(wav.toString("ascii", 0, 4) === "RIFF" && wav.toString("ascii", 8, 12) === "WAVE");
        const timing = marks(text, r);
        fs.writeFileSync(file, wav, { mode: 0o600 });
        fs.writeFileSync(meta, JSON.stringify(timing), { mode: 0o600 });
        fs.unlinkSync(pending);
        return { ...timing, file };
      } catch (e) {
        // Nunca generar a ciegas después de una respuesta sin confirmar.
        fs.writeFileSync(block, /^HTTP \d{3}$/.test(e.message) ? e.message : "sin confirmación", {
          mode: 0o600,
        });
        throw e;
      }
    } catch (e) {
      blocked = true;
      console.warn(
        code,
        "Revisar voz",
        /^HTTP \d{3}$/.test(e.message) ? e.message : "permisos, saldo o caché",
      );
      return pace(text);
    }
  };
}
module.exports = { narrator, permit, marks };
