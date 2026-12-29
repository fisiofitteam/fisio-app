"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  { spawn, execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");

const { plan, pace } = require("./plan.cjs");
const { createFrames } = require("./frames.cjs");
const folder = path.resolve("runs/series");
const framesPerSecond = 25;
function validate(input, seconds) {
  const result = JSON.parse(
    execFileSync(process.env.FFPROBE_PATH || "ffprobe", [
      "-v",
      "error",
      "-show_streams",
      "-of",
      "json",
      input,
    ]),
  );
  const [v, a] = result.streams;
  if (
    v.width !== 1080 ||
    v.height !== 1920 ||
    v.codec_name !== "h264" ||
    v.pix_fmt !== "yuv420p" ||
    a?.codec_name !== "aac" ||
    +v.nb_frames !== Math.round(seconds * 25) ||
    !(Math.abs(+a.duration - seconds) < 0.07) ||
    fs.statSync(input).size > 59999999
  )
    throw Error("El MP4 no ha superado el control");
}
async function encode(cfg, frame, file) {
  const args = [
    "-hide_banner",
    "-nostdin",
    "-loglevel",
    "error",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    "1080x1920",
    "-r",
    "25",
    "-i",
    "pipe:0",
    "-stream_loop",
    "-1",
    "-i",
    "media/serie/bed.m4a",
  ];
  let audio = [],
    tracks = [
      "[1:a]volume=" +
        (cfg.full ? "-9.5dB" : "-6.5dB") +
        ",atrim=duration=" +
        cfg.seconds +
        ",afade=t=out:st=" +
        (cfg.seconds - 1.04) +
        ":d=1.04[m]",
    ];
  for (const part of cfg.parts)
    if (part.file) {
      const n = audio.length;
      args.push("-i", part.file);
      tracks.push(
        "[" +
          (2 + n) +
          ":a]atrim=start=" +
          (part.in || 0) +
          ":duration=" +
          part.length +
          ",asetpts=PTS-STARTPTS,highpass=f=65,aresample=48000,volume=2dB,afade=in:d=0.008,afade=out:st=" +
          (part.length - 0.012) +
          ":d=0.012,atempo=" +
          cfg.tempo +
          ",adelay=" +
          Math.round(part.at * 1000) +
          ":all=1[v" +
          n +
          "]",
      );
      audio.push("[v" + n + "]");
    }
  tracks.push(
    "[m]" +
      audio.join("") +
      "amix=inputs=" +
      (1 + audio.length) +
      ":duration=first:normalize=0,alimiter=limit=0.85:attack=4:release=60:level=false:latency=true[f]",
  );
  args.push(
    "-filter_complex",
    tracks.join(";"),
    "-map",
    "0:v:0",
    "-map",
    "[f]",
    "-c:v",
    "libx264",
    "-threads",
    "4",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-g",
    "50",
    "-c:a",
    "aac",
    "-b:a",
    "160k",
    "-ar",
    "48000",
    "-t",
    String(cfg.seconds),
    "-movflags",
    "+faststart",
    "-metadata",
    "artist=FisioFitCross",
    "-y",
    file,
  );
  const child = spawn(process.env.FFMPEG_PATH || "ffmpeg", args, {
    stdio: ["pipe", "ignore", "pipe"],
    timeout: 320000,
  });
  let issue = "",
    closed = false;
  child.stderr.on("data", (b) => {
    issue = (issue + b).slice(-600);
  });
  child.stdin.on("error", () => {
    closed = true;
  });
  const stop = new Promise((resolve) => {
    child.once("error", () => resolve(-1));
    child.once("close", (n) => {
      closed = true;
      resolve(n);
    });
  });
  try {
    for (let n = 0; n < Math.round(cfg.seconds * framesPerSecond); n++) {
      if (closed || child.stdin.destroyed) break;
      if (!child.stdin.write(frame(n / framesPerSecond).data())) {
        const ok = await new Promise((r) => {
          const cleanup = () => {
            child.stdin.off("close", end);
            child.stdin.off("drain", drain);
          };
          const end = () => {
              cleanup();
              r(false);
            },
            drain = () => {
              cleanup();
              r(true);
            };
          child.stdin.once("drain", drain);
          child.stdin.once("close", end);
        });
        if (!ok) break;
      }
    }
    child.stdin.end();
    if ((await stop) !== 0) throw Error("FFmpeg " + issue);
  } finally {
    if (!closed) child.kill("SIGKILL");
  }
}
async function renderSeries(item, key, narrate = pace) {
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const cfg = await plan(item, key, narrate);
  const id = createHash("sha256")
    .update(JSON.stringify([8, cfg]))
    .digest("hex")
    .slice(0, 22);
  const file = path.join(folder, id + ".mp4"),
    poster = path.join(folder, id + ".jpg");
  if (!fs.existsSync(file) || !fs.existsSync(poster)) {
    const tmp = file + "." + process.pid + ".mp4";
    const makeFrame = createFrames(cfg);
    try {
      await encode(cfg, makeFrame, tmp);
      validate(tmp, cfg.seconds);
      const cover = makeFrame(cfg.starts[1] * 0.72, true).toBuffer("image/jpeg", 93);
      fs.writeFileSync(poster, cover, { mode: 0o600 });
      fs.renameSync(tmp, file);
      fs.writeFileSync(
        file + ".json",
        JSON.stringify({ id, hook: item.hook, seconds: cfg.seconds, full: cfg.full }),
        { mode: 0o600 },
      );
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  validate(file, cfg.seconds);
  return { mp4: fs.readFileSync(file), jpg: fs.readFileSync(poster), seconds: cfg.seconds, full: cfg.full };
}
module.exports = { renderSeries, validate };
