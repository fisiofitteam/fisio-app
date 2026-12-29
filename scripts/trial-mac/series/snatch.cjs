"use strict";
const { drawSnatch } = require("./snatch-body.cjs");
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
// Shin, femur and torso angles wrt vertical. A contact, a squat and a standing pose all keep the feet on the platform.
const hang = [0.215, 0.76, 0.62, 0],
  extension = [0.045, 0.109, -0.157, 18],
  power = [0.31, 0.605, 0.277, 0],
  squat = [0.645, 1.79, 0.565, 0],
  stand = [0.035, 0.059, 0.074, 0];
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
function locked(rig, bx = 20) {
  const [sx, sy] = rig.shoulder;
  return { ...rig, bx, by: sy - sqrt(315 ** 2 - 202 ** 2 - ((sx - bx) / 0.9) ** 2) };
}
function movement(drop, depth = 0, standUp = 0) {
  // Hang snatch. The bar accelerates at the hip; as it continues upwards,
  // the lifter moves underneath it. Preserve arm length once locked out.
  let target = blend(power, squat, depth);
  if (drop >= 1) return locked(body(blend(target, stand, standUp)));
  const u = ramp(drop, 0.05, 0.36);
  const v = ramp(drop, 0.36, 1);
  const pose = body(blend(blend(hang, extension, u), target, v));
  const bx = lerp(64, 31, u) + 56 * Math.sin(PI * v) - 11 * v;
  const [sx, sy] = pose.shoulder;
  const free = sy + sqrt(315 ** 2 - 202 ** 2 - ((sx - bx) / 0.9) ** 2);
  if (drop < 0.36) return { ...pose, bx, by: free };
  const EXT = body(extension).shoulder;
  let maxY = locked(body(target)).by;
  const start = EXT[1] + sqrt(315 ** 2 - 202 ** 2 - ((EXT[0] - 31) / 0.9) ** 2);
  const d = sat((drop - 0.36) / 0.64);
  const arc = lerp(start, maxY, 1 - (1 - d) ** 2) - sin(d * PI) * 18;
  return { ...pose, bx, by: max(locked(pose, bx).by, min(arc, free)) };
}
function lifter(c, x, y, k, pose, t) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  oval(c, 30, 1, 218, 10, "#fafafa15");
  line(c, -336, 1, 338, 1, "#9b9fa4", 3.3);
  drawSnatch(c, { pose, phase: t * 0.3 + pose.by * 0.002, plate });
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
  const cx = x - 6,
    cy = yy - 25 * Math.sign(yy - y);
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
function lessonSnatch(c, stage, p, t) {
  if (stage === 1) return draw(c, { stage: 1, p, t });
  if (stage === 2 || stage === 3 || stage === 5) {
    const y = 1330,
      k = 0.59,
      a = 263,
      b = 742,
      rewind = stage === 3 ? ramp(p, 0.05, 0.38) : 0;
    let left = movement(1, stage === 3 ? 1 - rewind : ramp(p, 0.15, 0.57));
    let right = movement(
      stage === 2
        ? 0.06 + 0.94 * ramp(p, 0.01, 0.46)
        : stage === 3
          ? 1 - 0.13 * rewind + 0.13 * ramp(p, 0.47, 0.77)
          : 0.06 + 0.94 * ramp(p, 0.07, 0.45),
      1,
    );
    const target = y + k * movement(1, 1).by;
    level(c, 73, target, 950, off);
    lifter(c, a, y, k, left, t);
    lifter(c, b, y, k, right, t);
    tag(c, stage === 5 ? "Estar abajo" : "Power + bajada", a, 1420, 55, white);
    tag(c, stage === 5 ? "Llegar abajo" : "Squat snatch", b, 1420, 56);
    if (stage === 3) {
      for (const [x, pose] of [
        [a, left],
        [b, right],
      ]) {
        const Y = y + k * pose.by;
        oval(c, x + k * (pose.bx - 127), Y + 29, 37, 37, null, sun, 4);
        level(c, x - 176, Y, x + 178, sun);
      }
      tag(c, "Bloqueo", 500, 583, 70);
    } else if (p > 0.6) {
      c.save();
      c.globalAlpha = ramp(p, 0.6, 0.74);
      tag(c, stage === 5 ? "¿En qué momento?" : "Misma posición", 503, 664, 72);
      c.restore();
    }
    return;
  }
  const y = 1448,
    x = 370,
    k = 0.785,
    deep = 0.07 + 0.5 * ramp(p, 0.42, 0.67);
  const pose = movement(0.05 + 0.95 * ramp(p % 0.5, 0, 0.32), deep);
  const stick = (ctx, bx, by, side) => {
    if (!side) {
      line(ctx, bx - 310, by + 37, bx + 310, by - 37, "#e1ba7a", 17);
      line(ctx, bx - 310, by + 33, bx + 310, by - 41, "#ffe9b0", 3);
    }
  };
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  line(c, -336, 1, 338, 1, off, 3);
  drawSnatch(c, { pose, phase: t, plate: stick });
  c.restore();
  for (const [n, h] of [0, 0.57, 1].entries()) {
    const Y = y + k * movement(1, h).by;
    level(c, 108, Y, 661, n === 1 ? sun : off);
    tag(c, ["Power", "Intermedia", "Abajo"][n], 795, Y, 60, n === 1 ? sun : white);
  }
}
function draw(c, { stage, p, t, lesson = false }) {
  if (lesson && stage > 0 && stage < 6) return lessonSnatch(c, stage, p, t);
  if (lesson && stage === 6) stage = 4;
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  if (stage === 2) {
    let bottom = 1331,
      k = 0.586,
      xa = 268,
      xb = 732;
    const a = movement(1, ramp(p, 0.34, 0.73)),
      b = movement(0.07 + 0.93 * ramp(p, 0.04, 0.68), 1);
    const yy = bottom + k * locked(body(squat)).by;
    c.save();
    c.globalAlpha *= 0.25 + 0.75 * ramp(p, 0.55, 0.72);
    level(c, 68, yy, 964);
    c.restore();
    lifter(c, xa, bottom, k, a, t);
    lifter(c, xb, bottom, k, b, t);
    tag(c, "Power + bajada", xa, 1413, 55, white);
    tag(c, "Squat snatch", xb, 1413, 56);
    const delta = yy - (bottom + k * locked(body(power)).by);
    let z = ramp(p, 0.56, 0.82);
    c.save();
    c.globalAlpha *= z;
    tag(c, "Misma altura", 505, yy - delta - 42, 71, sun, -0.028);
    arrow(c, 505, yy - delta + 8, 511, yy - 14, z);
    c.restore();
  } else if (stage === 4) {
    const pose = movement(0.08 + 0.92 * ramp(p, 0.04, 0.41), 1, ramp(p, 0.49, 0.93));
    lifter(c, 516, 1230, 0.621, pose, t);
  } else {
    let x = 370,
      y = 1435,
      k = 0.773;
    const catchY = (deep) => y + k * movement(1, deep).by;
    let deep = stage === 1 ? ramp(p, 0.58, 0.94) : 1;
    const drop =
      stage === 0
        ? 0.34 + 0.66 * ramp(p, 0, 0.46)
        : stage === 1
          ? 0.06 + 0.94 * ramp(p, 0, 0.39)
          : 0.05 + 0.95 * ramp(p, 0.04, 0.67);
    const pose = movement(drop, deep);
    const lock = stage === 1 ? 0 : 1,
      yy = catchY(lock);
    if (stage === 3) {
      c.save();
      c.globalAlpha *= 0.6 * (1 - ramp(p, 0.7, 0.87));
      level(c, 130, catchY(0), 682, off);
      tag(c, "Power", 792, catchY(0), 67, white);
      c.restore();
    }
    c.save();
    c.globalAlpha *= stage === 1 ? ramp(p, 0.14, 0.4) : stage === 0 ? ramp(p, 0.19, 0.42) : ramp(p, 0.1, 0.3);
    level(c, 96, yy, 625);
    c.restore();
    lifter(c, x, y, k, pose, t);
    if (stage === 0 || stage === 3) {
      const lockStart = stage === 0 ? 0.45 : 0.65;
      const u = sat((p - lockStart) / 0.35),
        fade = Math.sin(Math.PI * u);
      const ox = x + k * (pose.shoulder[0] - 35),
        oy = y + k * (pose.shoulder[1] + 5);
      if (fade > 0.001) {
        c.save();
        c.globalAlpha *= fade;
        const r = 94,
          g = c.createRadialGradient(ox, oy, 4, ox, oy, r);
        g.addColorStop(0, "#ffec7099");
        g.addColorStop(0.32, "#ffda2966");
        g.addColorStop(1, "#ffda2900");
        oval(c, ox, oy, r, r, g);
        oval(c, ox, oy, 45 + 33 * u, 45 + 33 * u, null, sun, 3.8);
        c.restore();
      }
    }
    if (stage === 1) {
      let z = ramp(p, 0.28, 0.44);
      c.save();
      c.globalAlpha *= z;
      tag(c, "Power", 775, yy - 12, 80);
      arrow(c, 764, yy + 49, 663, yy + 6, z);
      c.restore();
      const ypos = catchY(deep);
      if (deep > 0) {
        c.save();
        c.globalAlpha *= sat(deep * 4);
        line(c, 710, yy + 112, 710, max(yy + 112, ypos), sun, 5);
        if (ypos > yy + 112) {
          line(c, 710, ypos, 694, ypos - 22, sun, 5);
          line(c, 710, ypos, 726, ypos - 22, sun, 5);
        }
        tag(c, "Bajas", 825, ypos, 71, white);
        c.restore();
      }
    } else {
      let z = stage === 0 ? ramp(p, 0.24, 0.46) : ramp(p, 0.39, 0.69);
      c.save();
      c.globalAlpha *= z;
      tag(c, stage === 0 ? "¿Aquí?" : "Recibes", 787, yy - 122, stage === 0 ? 94 : 79);
      if (stage === 3) tag(c, "abajo", 786, yy - 45, 80);
      arrow(c, 781, yy + (stage === 0 ? -56 : 13), 651, yy + 1, z);
      c.restore();
    }
  }
  c.restore();
}
module.exports = { draw };
