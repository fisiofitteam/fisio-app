"use strict";
const { drawClean } = require("./clean-body.cjs");
const sun = "#ffda29",
  white = "#f6f7fa",
  off = "#aaafb5",
  steel = "#3c4248",
  black = "#111418";
const { cos, sin, PI, min, max, sqrt } = Math;
const sat = (x) => max(0, min(1, x)),
  lerp = (a, b, t) => a + t * (b - a);
const ease = (x) => sat(x) ** 2 * (3 - 2 * sat(x)),
  ramp = (t, a, b) => ease((t - a) / (b - a));
function line(c, x, y, u, v, col, w = 4) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
function oval(c, x, y, w, h, fill, stroke, l = 2) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2 * PI);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = l;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function plate(c, bx, by, side, phase) {
  c.save();
  c.translate(bx, by);
  c.rotate(-0.119);
  const metal = c.createLinearGradient(0, -14, 0, 16);
  ["#2b2e30", "#e6e9eb", "#888e97", "#171920", "#a9afb8"].forEach((col, i) =>
    metal.addColorStop(0.25 * i, col),
  );
  if (side === 0) {
    line(c, -257, 0, 257, 0, black, 32);
    line(c, -256, 0, 256, 0, metal, 25);
    for (let i of [-1, 1]) {
      line(c, i * 178, 0, i * 217, 0, white, 37);
      line(c, i * 178, 0, i * 216, 0, metal, 30);
      line(c, i * 181, 0, i * 181, 0, sun, 31);
    }
  } else {
    c.translate(239 * side, 0);
    c.rotate(0.119);
    const rim = c.createLinearGradient(-100, -100, 84, 100);
    rim.addColorStop(0, "#1c1f23");
    rim.addColorStop(0.3, "#3f444b");
    rim.addColorStop(0.65, "#191c1e");
    rim.addColorStop(1, "#0e1113");
    oval(c, side * 16, -side * 1, 94, 105, black, white, 4.2);
    oval(c, 0, 0, 94, 105, rim, white, 4.4);
    oval(c, 0, 0, 82, 92, black, "#989fa7", 2);
    oval(c, 0, 0, 74, 84, rim, steel, 4.5);
    c.save();
    c.scale(0.895, 1);
    c.rotate(phase);
    for (let i = 0; i < 2; i++) {
      c.rotate(PI);
      c.beginPath();
      c.arc(0, 0, 69, 0.74, 2.4);
      c.strokeStyle = sun;
      c.lineWidth = 7;
      c.stroke();
      for (let a of [-0.24, 0, 0.24]) line(c, 55 * cos(a), 55 * sin(a), 67 * cos(a), 67 * sin(a), off, 4);
    }
    c.restore();
    oval(c, 0, 0, 34, 38, black, white, 3);
    oval(c, 0, 0, 23, 26, metal, off);
    if (side < 0) {
      c.rotate(-0.119);
      c.fillStyle = metal;
      c.fillRect(-47, -21, 47, 42);
      oval(c, -47, 0, 18, 21, "#26282c", white, 3);
      oval(c, -47, 0, 12, 14, sun);
      oval(c, -47, 0, 7, 9, "#171a1d");
    }
  }
  c.restore();
}
const blend = (a, b, f) => a.map((v, i) => lerp(v, b[i], f));
function body([a, b, d, lift]) {
  const ax = 0,
    ay = -57 - lift,
    kx = 228 * sin(a),
    ky = ay - 228 * cos(a),
    hx = kx - 238 * sin(b),
    hy = ky - 238 * cos(b),
    sx = hx + 278 * sin(d),
    sy = hy - 278 * cos(d);
  return { ankle: [ax, ay], knee: [kx, ky], hip: [hx, hy], shoulder: [sx, sy], heel: lift / 95 };
}
function lifter(c, x, y, k, pose, t) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 30, 1, 218, 10, "#fafafa15");
  line(c, -336, 1, 338, 1, "#9b9fa4", 3.3);
  drawClean(c, { pose, phase: pose.by * 0.003, plate });
  c.restore();
}
function tag(c, text, x, y, sz, col = sun, angle = -0.05, family = "Chalk") {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.font = "700 " + sz + "px " + family;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(text, 0, 0);
  c.restore();
}
function arrow(c, x, y, xx, yy, f) {
  c.save();
  c.globalAlpha *= sat(f);
  const cx = x > 705 && x < 750 ? xx + 22 : x < 220 ? 55 : x - 6,
    cy = x > 705 && x < 750 ? y - 3 : yy - 25 * Math.sign(yy - y);
  const u = sat(f),
    v = 1 - u,
    X = x * v * v + 2 * cx * u * v + xx * u * u,
    Y = y * v * v + 2 * cy * u * v + yy * u * u;
  const ox = lerp(x, cx, u),
    oy = lerp(y, cy, u);
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(ox, oy, X, Y);
  c.strokeStyle = sun;
  c.lineWidth = 5;
  c.stroke();
  c.translate(X, Y);
  c.rotate(Math.atan2(Y - oy, X - ox));
  line(c, 0, 0, -22, -12, sun, 5);
  line(c, 0, 0, -21, 12, sun, 5);
  c.restore();
}
function level(c, x, y, xx, col = sun) {
  c.save();
  c.setLineDash([12, 11]);
  line(c, x, y, xx, y, col, 4);
  c.restore();
}
// Feet stay planted through the first pull. The knees move back as the bar passes.
const floor = [0.46, 1.493, 0.94, 0],
  knee = [0.18, 1.05, 0.86, 0],
  hang = [0.17, 0.791, 0.66, 0],
  stand = [0.05, 0.1, 0.045, 0],
  extend = [0.053, 0.091, -0.125, 17],
  catchPose = [0.395, 0.832, 0.25, 0];
function longArm(pose, bx) {
  const [x, y] = pose.shoulder;
  return { ...pose, bx, by: y + sqrt(315 ** 2 - 62 ** 2 - ((bx - x) / 0.9) ** 2) };
}
function firstPull(u) {
  const a = sat(u / 0.615),
    b = sat((u - 0.615) / 0.385);
  const pose = body(blend(blend(floor, knee, a), hang, b));
  return longArm(pose, 63 - 10 * a + 9 * b);
}
function clean(p) {
  if (p < 0.43) return firstPull(ease(p / 0.43));
  if (p < 0.57) {
    const u = ease((p - 0.43) / 0.14);
    return longArm(body(blend(hang, extend, u)), 62 + 6 * u);
  }
  const p1 = sat((p - 0.57) / 0.165),
    p2 = ramp(p, 0.775, 0.98);
  const down = ease(p1);
  const pose = body(blend(blend(extend, catchPose, down), stand, p2));
  const [x, y] = pose.shoulder;
  const start = longArm(body(extend), 68).by,
    top = body(catchPose).shoulder[1] - 38;
  const bx = lerp(68, x + 66, down) + 51 * sin(PI * p1);
  const by = p1 < 1 ? lerp(start, top, 1 - (1 - p1) ** 2) - 36 * sin(PI * p1) : y - 38;
  return { ...pose, bx, by, turn: ramp(p1, 0.41, 0.88) };
}
function pulse(c, x, y, u, r) {
  if (u <= 0 || u >= 1) return;
  c.save();
  c.globalAlpha *= sin(u * PI);
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "#ffec70a4");
  g.addColorStop(0.35, "#ffda297a");
  g.addColorStop(1, "#ffda2900");
  oval(c, x, y, r, r, g);
  const ring = r * (0.45 + 0.49 * u);
  oval(c, x, y, ring, ring, null, sun, 4);
  c.restore();
}
function onBlocks(c, x, y, k, start, pull, t) {
  const init = firstPull(start),
    pose = firstPull(start + (1 - start) * pull);
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  for (const side of [-1, 1]) {
    const center = init.bx + side * 237;
    const floor = -side * 28 - 29,
      top = init.by - side * 28 + 105;
    // The edge of the disc sits directly on its riser before the pull.
    c.fillStyle = "#23282b";
    c.strokeStyle = "#e2e5e8";
    c.lineWidth = 3.5;
    c.beginPath();
    c.roundRect(center - 123, top, 246, floor - top, 5);
    c.fill();
    c.stroke();
    line(c, center - 121, top, center + 121, top, sun, 7);
    line(c, center - 107, top + 14, center + 109, top + 14, "#52595e", 4);
    if (floor - top > 64) {
      const f = lerp(top, floor, 0.6);
      line(c, center - 52, f, center + 52, f, "#868c92", 17);
      line(c, center - 52, f, center + 52, f, black, 11);
    }
    line(c, center - 149, floor, center + 149, floor, "#999fa4", 3);
  }
  c.restore();
  lifter(c, x, y, k, pose, t);
}
function draw(c, { stage, p, t, lesson = false }) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  if (stage === 0) {
    const base = 1307,
      k = 0.592;
    const lift = ramp(p, 0.58, 0.96);
    const a = firstPull(0.12 * lift),
      b = longArm(body(blend(stand, hang, ramp(p, 0.08, 0.56))), 65);
    const zx = 267,
      zy = 721;
    tag(c, "Suelo", zx, 642, 84, sun);
    tag(c, "Hang", zy, 642, 85, white);
    lifter(c, zx, base, k, a, t);
    pulse(c, zx + k * (a.bx - 244), base + k * (a.by + 26), ramp(p, 0.18, 0.84), 111);
    arrow(c, zx - 94, 704, zx - 184, base + k * (a.by + 9) - 29, ramp(p, 0.05, 0.36));
    c.save();
    c.globalAlpha *= ramp(p, 0.4, 0.7);
    level(c, zy - 181, base + k * b.by, zy + 224, white);
    c.restore();
    lifter(c, zy, base, k, b, t);
  } else if (lesson && stage === 4) {
    const u = ramp(p, 0.29, 0.51) - ramp(p, 0.54, 0.67) + ramp(p, 0.73, 0.96);
    onBlocks(c, 391, 1404, 0.904, 0.455, u, t);
    tag(c, "Bajo las", 764, 682, 77, white);
    tag(c, "rodillas", 771, 770, 84);
    const y = 1404 + 0.904 * (firstPull(0.455).by + 77);
    arrow(c, 835, 851, 747, y, ramp(p, 0.07, 0.29));
    tag(c, "Desde bloques", 507, 1490, 71, white);
  } else if (lesson && stage === 5) {
    const levelA = 0.33,
      levelB = 0.57;
    const u = ramp(p, 0.13, 0.44) - ramp(p, 0.52, 0.86);
    onBlocks(c, 247, 1302, 0.593, levelA, u, t);
    onBlocks(c, 711, 1302, 0.593, levelB, u, t);
    tag(c, "Mismos kilos", 502, 579, 84, sun);
    tag(c, "Más bajo", 253, 1410, 71, white);
    tag(c, "Más alto", 739, 1410, 71, white);
  } else if (stage === 1) {
    const x = 383,
      y = 1423,
      k = lesson ? 0.858 : 0.943;
    const pose =
      lesson && p > 0.63
        ? clean(0.43 + 0.57 * ramp(p, 0.63, 0.94))
        : longArm(body(blend(stand, hang, ramp(p, 0.16, lesson ? 0.51 : 0.71))), 65);
    const height = y + k * pose.by;
    lifter(c, x, y, k, pose, t);
    let z = ramp(p, 0.1, 0.31);
    tag(c, "Hang", lesson ? 838 : 795, 748, lesson ? 85 : 92);
    arrow(c, 732, 792, x + k * (pose.bx + 78), height - 50, lesson ? z * (1 - ramp(p, 0.57, 0.65)) : z);
    pulse(c, x + k * (pose.bx - 62), height + 7, ramp(p, lesson ? 0.27 : 0.43, lesson ? 0.63 : 0.98), 88);
  } else if (stage === 2 || stage === 3) {
    const u = lesson
      ? stage === 2
        ? ramp(p, 0.21, 0.92)
        : ramp(p, 0.09, 0.43) - ramp(p, 0.55, 0.88)
      : stage === 2
        ? ramp(p, 0.43, 0.93) * 0.357
        : 0.357 * (1 - ramp(p, 0, 0.31)) + ramp(p, 0.46, 0.95) * 0.89;
    const x = 395,
      y = 1434,
      k = 0.969;
    const pose = firstPull(u);
    const tx = x + k * (pose.bx - 242),
      ty = y + k * (pose.by + 28);
    const from = y + k * (firstPull(0).by + 28);
    const z = stage === 2 ? ramp(p, 0.13, 0.45) : ramp(p, 0.01, 0.23);
    lifter(c, x, y, k, pose, t);
    c.save();
    c.globalAlpha *= z;
    tag(c, stage === 2 ? "Desde" : "El primer", 768, 730, 79, white);
    tag(c, stage === 2 ? "el suelo" : "tirón", 764, 815, 91);
    arrow(c, 800, 886, x + k * (pose.bx + 308), y + k * (pose.by - 129), z);
    c.restore();
    if (stage === 2) pulse(c, tx, ty, ramp(p, 0.11, 0.99), 144);
    if (stage === 3) {
      const ext = from - ty;
      if (ext > 14) {
        const xx = tx - 132;
        c.save();
        c.globalAlpha *= sat(ext / 56);
        line(c, xx, from, xx, ty, sun, 5);
        line(c, xx, ty, xx - 12, ty + 18, sun, 5);
        line(c, xx, ty, xx + 12, ty + 18, sun, 5);
        line(c, xx - 14, from, xx + 14, from, sun, 5);
        c.restore();
      }
    }
  } else {
    const pose = clean(sat(p * 1.07));
    lifter(c, 481, 1235, 0.754, pose, t);
  }
  c.restore();
}
module.exports = { draw };
