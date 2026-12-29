// Motor de vídeo local. La misma línea de tiempo se usa para la vista previa,
// la portada y los fotogramas del archivo final.
export type MotionInput = {
  code: string;
  hook: string;
  body: string;
  cta: string;
  scenes: string[];
  visual: string;
  theme: string;
};
export type MotionStyle = "timer" | "board" | "plates" | "type";
type Pen = CanvasRenderingContext2D;
const yellow = "#FFDC36",
  chalk = "#F8F8F4",
  ink = "#101217";
const type = (size: number) => "700 " + size + 'px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
const tau = Math.PI * 2;

export function motionPlan(visual: string): MotionStyle[] {
  const line = visual.match(/^[ \t]*plan[ \t]*:[ \t]*([^\r\n]+)$/im)?.[1];
  if (!line) return [];
  const labels = new Map<string, MotionStyle>([
    ["barra", "plates"],
    ["texto", "type"],
    ["crono", "timer"],
    ["pizarra", "board"],
  ]);
  const tokens = line.trim().toLowerCase().replace(/\.$/, "").split(",");
  const result: MotionStyle[] = [];
  for (const token of tokens) {
    const motif = labels.get(token.trim());
    if (!motif || result.length === 7) return [];
    result.push(motif);
  }
  return result;
}

export function inferStyle({ hook, theme, visual }: MotionInput): MotionStyle {
  const cue = [visual, theme, hook].join(" ");
  if (/cron[oó]|tiempo|timer|descanso|reloj|segundos|minutos/i.test(cue)) return "timer";
  if (/pizarra|\bfran\b|repeticion|rondas|21[– -]+15|amrap/i.test(cue)) return "board";
  if (/peso muerto|deadlift|barra|snatch|kg|discos|thruster|carga|kilos/i.test(cue)) return "plates";
  return "type";
}

function phrases(text: string) {
  // Avoid losing a long caption just because the user didn't add line breaks.
  const parts: string[] = [];
  for (const sentence of text.match(/(?:[^.!?\n]|\.(?=\d))+[.!?]*/g) || []) {
    let line = "";
    for (const word of sentence.trim().split(/\s+/)) {
      if (line.length > 0 && line.length + word.length > 86) {
        parts.push(line);
        line = "";
      }
      line = (line + " " + word).trim();
    }
    if (line) parts.push(line);
  }
  return parts;
}

export function timeline(
  item: MotionInput,
  style: MotionStyle,
  voice = 0,
  speed = 1,
  directions: MotionStyle[] = [],
) {
  const clean = (s: string) => s.trim().replace(/\s+/g, " ");
  const hook = clean(item.hook),
    cta = clean(item.cta);
  const supplied = item.scenes.map(clean).filter(Boolean);
  // Several lines of captions can belong to the same scripted scene.
  const middle = (supplied.length ? supplied : [item.body])
    .filter((s) => clean(s) !== hook && clean(s) !== cta)
    .flatMap((s, scene) => phrases(s).map((text) => ({ text, scene: scene + 1 })))
    .filter((s) => s.text !== hook && s.text !== cta);
  if (!supplied.length)
    middle.forEach((s, i) => {
      s.scene = i + 1;
    });
  const parts = [{ text: hook, scene: 0 }, ...middle, { text: cta, scene: -1 }].filter((s) => s.text);
  const weights = parts.map((s) => Math.max(2.2, 0.65 + s.text.split(" ").length / 3));
  const total = weights.reduce((s, n) => s + n, 0) || 1;
  const duration = voice || total / speed;
  let cursor = 0;
  const shots = parts.map(({ text, scene }, i) => {
    const start = cursor;
    cursor += (duration * weights[i]) / total;
    return {
      text,
      start,
      end: cursor,
      cta: scene === -1,
      style: directions[Math.min(scene, directions.length - 1)] || style,
    };
  });
  const fran = /\bfran\b/i.test([item.theme, item.body, item.hook, item.visual].join(" "));
  return { shots, style, duration, fran };
}

export type Timeline = ReturnType<typeof timeline>;

function label(ctx: Pen, text: string, x: number, y: number, size: number, color = chalk, max = 860) {
  ctx.fillStyle = color;
  ctx.font = type(size);
  ctx.fillText(text, x, y, max);
}

function stroke(ctx: Pen, x: number, y: number, tx: number, ty: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
}

function round(ctx: Pen, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

function circle(ctx: Pen, r: number, color: string, width: number, to = tau) {
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, to - Math.PI / 2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function timer(ctx: Pen, sec: number, progress: number) {
  circle(ctx, 258, "#ffffff15", 2);
  circle(ctx, 238, "#ffffff22", 15);
  circle(ctx, 238, yellow, 15, progress * tau);
  for (let i = 0; i < 60; i++) {
    ctx.rotate(tau / 60);
    stroke(ctx, 0, 211, 0, i % 5 ? 200 : 185, i % 5 ? "#727A84" : chalk, i % 5 ? 2 : 5);
  }
  const time = Math.floor(sec);
  const digits = (n: number) => String(n).padStart(2, "0");
  label(ctx, digits(Math.floor(time / 60)) + ":" + digits(time % 60), 0, 42, 147, chalk, 334);
  label(ctx, "TIEMPO", 0, -83, 37, yellow);
  label(ctx, "." + digits(Math.floor((sec % 1) * 100)), 0, 117, 57, yellow);
}

function plates(ctx: Pen, t: number) {
  const wave = Math.sin(t * 2.35);
  ctx.save();
  ctx.rotate(-0.2);
  ctx.translate(0, -95 * wave);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    for (let i = 0; i < 4; i++)
      stroke(ctx, 272 + i * 23, 188, 272 + i * 23, 205 + i * 12 + Math.max(0, wave * 26), "#ffffff36", 4);
    ctx.restore();
  }
  const steel = ctx.createLinearGradient(0, -21, 0, 21);
  steel.addColorStop(0, "#707887");
  steel.addColorStop(0.28, "#f8f8ff");
  steel.addColorStop(0.6, "#81899a");
  steel.addColorStop(1, "#303845");
  ctx.fillStyle = steel;
  ctx.fillRect(-431, -18, 862, 36);
  for (let x = -155; x < 156; x += 8) if (Math.abs(x) > 62) stroke(ctx, x, -15, x + 5, 16, "#22242b60", 2);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    for (const [x, r, col] of [
      [225, 181, "#777F8B"],
      [274, 190, yellow],
      [325, 150, "#3e4859"],
    ] as const) {
      const shade = ctx.createLinearGradient(0, -r, 0, r);
      shade.addColorStop(0, col);
      shade.addColorStop(0.15, col);
      shade.addColorStop(0.74, "#171a20");
      shade.addColorStop(1, "#353940");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(x, 0, 50, r, 0, Math.PI / 2, 1.5 * Math.PI);
      ctx.lineTo(x + 45, -r);
      ctx.ellipse(x + 45, 0, 50, r, 0, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x + 45, 0);
      ctx.scale(50 / r, 1);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, tau);
      ctx.fillStyle = col;
      ctx.fill();
      circle(ctx, r - 4, "#ffffff44", 5);
      circle(ctx, r - 18, "#00000066", 12);
      circle(ctx, r * 0.4, "#14171D", 20);
      ctx.restore();
    }
    ctx.fillStyle = steel;
    ctx.fillRect(365, -23, 76, 46);
    for (let i = 0; i < 5; i++) stroke(ctx, 390 + i * 9, -22, 390 + i * 9, 22, "#161a2344", 2);
    ctx.restore();
  }
  ctx.restore();
}

function board(ctx: Pen, index: number, progress: number, fran: boolean) {
  ctx.save();
  ctx.rotate(-0.038);
  round(ctx, -378, -242, 756, 484, 20, "#393E48");
  round(ctx, -364, -228, 728, 456, 10, "#142625");
  const rows = fran ? ["21", "15", "9"] : ["INICIO", "SERIE", "FINAL"];
  label(ctx, fran ? "FRAN" : "WOD", 0, -114, 90);
  stroke(ctx, -321, -78, 322, -78, "#FFFFFF55", 3);
  for (let i = 0; i < rows.length; i++) {
    const active = i === index % 3;
    const x = (i - 1) * 218;
    label(ctx, rows[i], x, 95, fran ? 146 : 77, active ? yellow : chalk, 205);
    if (active) {
      ctx.beginPath();
      ctx.ellipse(x, 51, 111, 105, -0.19, 0, tau * ease(progress * 3));
      ctx.strokeStyle = yellow;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }
  round(ctx, 196, 211, 115, 14, 6, chalk);
  ctx.restore();
}

function kinetic(ctx: Pen, text: string, time: number) {
  const word =
    text
      .toUpperCase()
      .match(
        /SNATCH|KIPPING|DOMINADAS?|BUTTERFLY|WOD|LUMBAR|HOMBRO|THRUSTERS?|FUERZA|DOLOR|MOVILIDAD|PESO MUERTO|BARRA|CARGA|FRAN|BURPEES?|HSPU|CODO|RODILLA/,
      )?.[0] ||
    text
      .replace(/[^A-ZÁÉÍÓÚÜÑ0-9 ]/gi, "")
      .split(" ")
      .sort((a, b) => b.length - a.length)[0]
      ?.toUpperCase() ||
    "WOD";
  ctx.save();
  ctx.rotate(-0.07);
  ctx.font = type(193);
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#FFFFFF42";
    ctx.strokeText(word, side * 46 * Math.sin(time * 1.7), 54 + side * 170, 800);
  }
  round(ctx, -430, -104, 860, 198, 12, yellow);
  label(ctx, word, 0, 57, 171, ink, 770);
  ctx.restore();
}

function caption(ctx: Pen, text: string, elapsed: number, opening: boolean) {
  let size = 116;
  const split = (s: number) => {
    ctx.font = type(s);
    const lines: string[] = [];
    for (const w of text.split(" ")) {
      const i = lines.length - 1,
        next = (lines[i] || "") + " " + w;
      if (i < 0 || ctx.measureText(next).width > 850) lines.push(w);
      else lines[i] = next;
    }
    return lines;
  };
  let lines = split(size);
  while (size > 44 && lines.length * size * 1.06 > 435) {
    size -= 4;
    lines = split(size);
  }
  const step = Math.min(size * 1.06, 435 / lines.length);
  size = Math.min(size, step * 0.95);
  lines.forEach((s, i) => {
    const entrance = ease((elapsed - i * 0.06 + 0.07) / 0.32);
    const y = 1256 + (i - (lines.length - 1) / 2) * step + size * 0.32;
    ctx.globalAlpha = opening ? 1 : 0.15 + 0.85 * entrance;
    label(
      ctx,
      s,
      0,
      y + (opening ? 14 : 35) * (1 - entrance),
      size,
      i === lines.length - 1 ? yellow : chalk,
      850,
    );
  });
  ctx.globalAlpha = 1;
}

export function drawMotion(ctx: Pen, plan: Timeline, sec: number, image?: HTMLImageElement | null) {
  const { shots, duration } = plan;
  const current = shots.findIndex((s) => sec < s.end);
  const index = current < 0 ? shots.length - 1 : current;
  const shot = shots[index];
  ctx.save();
  ctx.scale(ctx.canvas.width / 1080, ctx.canvas.height / 1920);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1080, 1920);
  if (!shot) {
    ctx.restore();
    return;
  }
  const style = shot.style;
  const age = Math.max(0, sec - shot.start),
    progress = clamp(age / (shot.end - shot.start));
  const glow = ctx.createRadialGradient(510 + 100 * Math.sin(sec), 682, 55, 520, 684, 800);
  glow.addColorStop(0, "#303745");
  glow.addColorStop(1, ink);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1920);
  for (let x = -86 + ((sec * 9) % 86); x < 1080; x += 86) stroke(ctx, x, 0, x, 1920, "#ffffff06", 2);
  for (let y = 0; y < 1920; y += 86) stroke(ctx, 0, y, 1080, y, "#ffffff06", 2);
  ctx.translate(511, 0);
  ctx.textAlign = "center";
  ctx.save();
  ctx.translate(0, 250);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.font = type(46);
  label(ctx, "FISIOFIT", -ctx.measureText("CROSS").width / 2, 0, 46);
  label(ctx, "CROSS", ctx.measureText("FISIOFIT").width / 2, 0, 46, yellow);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 676);
  const zoom = 0.94 + 0.06 * ease(age / 0.4) + 0.04 * progress;
  ctx.scale(zoom, zoom);
  if (image) {
    const scale = Math.min(823 / image.naturalWidth, 560 / image.naturalHeight);
    const w = scale * image.naturalWidth,
      h = scale * image.naturalHeight;
    round(ctx, -w / 2 - 9, -h / 2 + 9, w, h, 16, yellow);
    round(ctx, -w / 2, -h / 2, w, h, 16, ink);
    ctx.clip();
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  } else if (shot.cta) {
    circle(ctx, 230, "#ffffff44", 8);
    circle(ctx, 230, yellow, 8, Math.max(0.1, ease(progress * 2)) * tau);
    ctx.translate(0, 10 * Math.sin(age * 5));
    ctx.strokeStyle = chalk;
    ctx.lineWidth = 15;
    ctx.lineJoin = "round";
    if (/\bs[íi]gueme\b/i.test(shot.text)) {
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-42, -65, 62, 0, tau);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-151, 110);
      ctx.bezierCurveTo(-151, -3, 67, -3, 67, 110);
      ctx.stroke();
      ctx.translate(111, -21);
      const size = 40 * ease(age / 0.3);
      stroke(ctx, -size, 0, size, 0, yellow, 18);
      stroke(ctx, 0, -size, 0, size, yellow, 18);
    } else {
      ctx.beginPath();
      ctx.moveTo(-143, -25);
      ctx.lineTo(129, -122);
      ctx.lineTo(46, 141);
      ctx.lineTo(-29, 46);
      ctx.closePath();
      ctx.stroke();
      stroke(ctx, -29, 46, 129, -122, chalk, 15);
    }
  } else if (style === "timer") timer(ctx, sec, sec / duration);
  else if (style === "plates") plates(ctx, sec);
  else if (style === "board") board(ctx, index, progress, plan.fran);
  else kinetic(ctx, shot.text, sec);
  ctx.restore();
  caption(ctx, shot.text, age, index === 0);
  const n = shots.length,
    gap = 8,
    width = (835 - (n - 1) * gap) / n;
  if (width > 0)
    for (let i = 0; i < n; i++) {
      const x = -417 + i * (width + gap);
      ctx.fillStyle = "#464C54";
      ctx.fillRect(x, 1530, width, 7);
      ctx.fillStyle = yellow;
      ctx.fillRect(x, 1530, width * (i === index ? progress : i < index ? 1 : 0), 7);
    }
  label(ctx, "@fisiofitcross", 0, 1610, 39, "#B9BFC6");
  ctx.restore();
}
