"use strict";
const { drawPress } = require("./press-body.cjs");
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
  drawPress(c, { pose, phase: pose.by * 0.003, plate });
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
const stand = [0.061, 0.103, 0.015, 0],
  dip = [0.395, 0.528, 0.068, 0],
  drive = [0.035, 0.051, -0.038, 17];
// Dip and drive precede the press. The bar clears the face and ends over the midfoot.
function pose(depth, heel, opening) {
  const rig = body(blend(blend(stand, dip, depth), drive, heel));
  const [sx, sy] = rig.shoulder;
  const retract = sin(PI * ramp(opening, 0.0, 0.75));
  const bx = lerp(sx + 83, 23, ramp(opening, 0.32, 0.94)) + 17 * retract;
  const by = sy - lerp(36, sqrt(315 ** 2 - 62 ** 2 - ((bx - sx) / 0.9) ** 2), opening);
  return { ...rig, bx, by, opening, retract };
}
function press(u) {
  const depth = ramp(u, 0.0, 0.28) * (1 - ramp(u, 0.28, 0.49));
  const heel = ramp(u, 0.38, 0.5) * (1 - ramp(u, 0.5, 0.71));
  return pose(depth, heel, ramp(u, 0.38, 0.87));
}
function cycle(u) {
  if (u < 0.34) return pose(0, 0, 1 - ramp(u, 0, 0.33));
  return press((u - 0.34) / 0.66);
}
function flare(c, x, y, u, t) {
  if (u <= 0 || u >= 1) return;
  c.save();
  c.globalAlpha *= ramp(u, 0, 0.11) * (1 - ramp(u, 0.75, 1));
  const r = 101 + 7 * sin(t * 12),
    g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "#ffec77f0");
  g.addColorStop(0.24, "#ff9142e1");
  g.addColorStop(0.44, "#ff5526be");
  g.addColorStop(1, "#ff290500");
  oval(c, x, y, r, r, g);
  const a = 1 - ((u * 2) % 1);
  c.globalAlpha *= a;
  oval(c, x, y, 32 + 68 * (1 - a), 32 + 68 * (1 - a), null, "#ffb16d", 4);
  c.restore();
}
function arrow(c, x, y, yy, p, col) {
  if (p <= 0) return;
  const dy = yy - y,
    z = lerp(y, yy, p);
  c.save();
  c.globalAlpha *= sat(p * 4);
  line(c, x, y, x, z, col, 6);
  line(c, x, z, x - 18, z - 26 * Math.sign(dy), col, 6);
  line(c, x, z, x + 18, z - 26 * Math.sign(dy), col, 6);
  c.restore();
}
function draw(c, { stage, p, t, lesson = false }) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  const x = 348,
    y = 1446,
    k = 0.765;
  if (stage === 0) {
    const a = p < 0.41 ? press(0.29 + (0.71 * p) / 0.41) : cycle((p - 0.41) / 0.59);
    lifter(c, x, y, k, a, t);
    const xx = x + k * (a.shoulder[0] - 35),
      yy = y + k * (a.shoulder[1] + 5);
    flare(c, xx, yy, sat((p - 0.57) / 0.5), t);
    c.save();
    c.globalAlpha *= 1 - ramp(p, 0.4, 0.52);
    tag(c, "La primera", 771, 1034, 82, white);
    c.restore();
    c.save();
    c.globalAlpha *= ramp(p, 0.53, 0.69);
    tag(c, "¿Y la", 770, 1024, 84);
    tag(c, "siguiente?", 772, 1107, 82);
    c.restore();
  } else if (lesson && stage <= 5) {
    const showPause = stage === 4,
      review = stage === 5;
    const end = stage === 2 ? 0.73 : stage === 3 ? 0.24 : showPause ? 0.36 : 0.31;
    const start = stage === 3 ? 0.11 : showPause ? 0.12 : 0.03;
    const down = ramp(p, start, end),
      next = review ? 0.67 : showPause ? 0.62 : 0.54;
    const up = sat((p - next) / (0.99 - next));
    const a =
      stage === 1
        ? press(sat((p - 0.2) / 0.765))
        : stage === 2 || p < next
          ? pose(0, 0, 1 - down)
          : press(up);
    lifter(c, x, y, k, a, t);
    const stop = p >= end && p < next;
    const xx = x + k * (a.shoulder[0] - 35),
      yy = y + k * (a.shoulder[1] + 5);
    if (stage === 3) flare(c, xx, yy, sat((p - 0.22) / 0.34), t);
    if (stage === 1) {
      arrow(c, 804, 983, 673, ramp(p, 0.44, 0.74), sun);
      tag(c, p < 0.46 ? "Flexiona" : "Empuja", 790, 1085, 80);
    } else if (stage === 2 || stage === 3) {
      const pushing = stage === 3 && p > next;
      if (pushing) arrow(c, 776, 947, 678, up, sun);
      else arrow(c, 776, 652, 926, down, stage === 3 ? "#ff8b67" : sun);
      tag(c, pushing ? "Otra vez" : stage === 3 ? "De golpe" : "Vuelve a", 791, 1054, 76, white);
      tag(c, pushing ? "arriba" : stage === 3 ? "¿Aquí?" : "los hombros", 791, 1134, 72);
    } else if (review) {
      const active = stop ? 1 : p >= next ? 2 : 0;
      for (const [i, name] of ["Bajar", "Apoyar", "Empujar"].entries()) {
        const col = active === i ? sun : off;
        tag(c, String(i + 1), 713, 815 + i * 155, 87, col, 0, "Cond");
        tag(c, name, 854, 818 + i * 155, 61, col);
      }
    } else if (stop) {
      line(c, 765, 781, 765, 897, sun, 30);
      line(c, 821, 781, 821, 897, sun, 30);
      tag(c, "Pausa", 792, 1035, 89, sun);
      oval(c, xx, yy, 57, 57, null, sun, 4);
    } else {
      const lifting = p >= next;
      arrow(c, 792, lifting ? 954 : 688, lifting ? 688 : 954, lifting ? up : down, sun);
      tag(c, lifting ? "Empuja" : "Apoya", 792, 1063, 82);
    }
  } else if (stage === 1) {
    const a = press(sat((p - 0.06) / 0.76));
    lifter(c, x, y, k, a, t);
    let z = ramp(p, 0.34, 0.72);
    arrow(c, 729, 973, 660, z, sun);
    c.save();
    c.globalAlpha *= ramp(p, 0.08, 0.28);
    tag(c, "Una vez", 761, 1094, 86);
    c.restore();
  } else if (stage === 2) {
    const a = cycle(sat((p - 0.13) / 0.84));
    lifter(c, x, y, k, a, t);
    let z = ramp(p, 0.14, 0.42),
      f = ramp(p, 0.57, 0.84);
    c.save();
    c.globalAlpha *= 1 - 0.56 * f;
    arrow(c, 716, 685, 942, z, white);
    c.globalAlpha *= sat(z * 4);
    tag(c, "Bajas", 695, 1030, 65, white);
    c.restore();
    arrow(c, 883, 941, 684, f, sun);
    c.save();
    c.globalAlpha *= sat(f * 4);
    tag(c, "Subes", 891, 611, 70);
    c.restore();
  } else if (stage === 3) {
    const a = cycle(sat(p * 1.08));
    lifter(c, x, y, k, a, t);
    const v = ramp(p, 0.27, 0.68);
    tag(c, "?", 785, 778, 255 + 22 * sin(PI * v), sun, 0, "Cond");
    tag(c, "seguidas", 785, 946, 75, white);
    const n = 3 * v;
    for (let i = 0; i < 3; i++) {
      const X = 709 + i * 76;
      oval(c, X, 1050, 19, 19, "#30343a", off, 2.4);
      const u = sin(PI * sat(n - i));
      if (u > 0) oval(c, X, 1050, 19 * u, 19 * u, sun);
    }
  } else {
    const a = p < 0.37 ? press(p / 0.37) : cycle((p - 0.37) / 0.63);
    lifter(c, 505, 1235, 0.59, a, t);
  }
  c.restore();
}
module.exports = { draw };
