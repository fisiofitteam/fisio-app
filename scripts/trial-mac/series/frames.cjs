"use strict";
// Motor de la serie animada. Una función por gesto y un mismo sistema de subtítulos.
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { join } = require("node:path");
const { drawKip } = require("./kip.cjs");
const assets = join(process.cwd(), "media/serie");
let installed = false;
function createFrames(cfg, W = 1080) {
  if (!installed) {
    for (const name of ["Pop", "Chalk", "Cond"]) {
      if (!GlobalFonts.registerFromPath(join(assets, name + ".ttf"), name))
        throw Error("Falta tipografía " + name);
    }
    installed = true;
  }
  const words = cfg.words,
    dur = cfg.seconds;
  const scene = cfg.key === "kip" ? null : require("./" + cfg.key + ".cjs");
  const canvas = createCanvas(W, (W / 9) * 16),
    c = canvas.getContext("2d"),
    K = W / 1080;
  const { sin, cos, min, max, PI, abs, pow, round, floor } = Math,
    tau = 2 * PI;
  const black = "#101214",
    sun = "#ffda29",
    hot = "#ff7354",
    white = "#f6f7fa",
    muted = "#a3a6ac";
  const clamp = (t) => max(0, min(1, t)),
    ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    ramp = (t, a, b) => ease((t - a) / (b - a)),
    lerp = (a, b, t) => a + (b - a) * t,
    pop = (t) => 1 + 2.55 * (clamp(t) - 1) ** 3 + 1.55 * (clamp(t) - 1) ** 2,
    lift = (t, a, d = 0.32) => pop((t - a) / d),
    bump = (t, a, d = 0.28) => sin(PI * clamp((t - a) / d));
  function at(x, y, s, r, fn, alpha = 1) {
    if (alpha <= 0 || s === 0) return;
    c.save();
    c.translate(x, y);
    if (s !== 1) c.scale(s, s);
    if (r) c.rotate(r);
    c.globalAlpha *= clamp(alpha);
    fn();
    c.restore();
  }
  function rect(x, y, w, h, col, r = 0) {
    c.beginPath();
    if (r) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    c.fillStyle = col;
    c.fill();
  }
  function grad(x, y, X, Y, ...co) {
    let g = c.createLinearGradient(x, y, X, Y);
    co.forEach((v, i) => g.addColorStop(i / (co.length - 1), v));
    return g;
  }
  function line(x, y, X, Y, col, w = 4) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  }
  function circ(x, y, r, col, w = 0) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    if (w) {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    } else {
      c.fillStyle = col;
      c.fill();
    }
  }
  function ellipse(x, y, rx, ry, col) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fillStyle = col;
    c.fill();
  }
  function poly(pts, col) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  }
  function font(sz, f = "Pop") {
    c.font = "700 " + sz + 'px "' + f + '"';
    c.textBaseline = "alphabetic";
    c.textAlign = "center";
    c.lineJoin = "round";
  }
  function txt(s, x, y, sz, col = white, f = "Pop", stroke = 0, st = black, width = 1600) {
    font(sz, f);
    if (stroke > 0) {
      c.lineWidth = stroke;
      c.strokeStyle = st;
      c.strokeText(s, x, y, width);
    }
    c.fillStyle = col;
    c.fillText(s, x, y, width);
  }
  function glow(x, y, r, col) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, col.slice(0, 7) + "00");
    circ(x, y, r, g);
  }
  function wave(t, period = 1.38) {
    return (1 - cos((t * tau) / period)) * 0.5;
  }
  // Sagittal kipping cycle, constant link lengths
  const neutral = [
      [0, 315],
      [0, 593],
      [0, 831],
      [0, 1059],
    ],
    cup = [
      [-97, 299],
      [-73, 576],
      [17, 796],
      [115, 1002],
    ],
    chin = [
      [-108, -12],
      [-59, 262],
      [-14, 496],
      [20, 721],
    ];
  const anchors = [
    [0, chin],
    [
      0.12,
      [
        [-226, 96],
        [-120, 353],
        [-5, 561],
        [81, 772],
      ],
    ],
    [0.25, cup],
    [0.36, neutral],
    [
      0.5,
      [
        [93, 301],
        [60, 577],
        [-29, 798],
        [-173, 975],
      ],
    ],
    [0.65, neutral],
    [0.77, cup],
    [
      0.89,
      [
        [-218, 170],
        [-95, 419],
        [53, 614],
        [160, 815],
      ],
    ],
    [1, chin],
  ];
  const angles = anchors.map(([p, vec]) => [
    p,
    Math.hypot(...vec[0]),
    ...vec.map(([x, y], i) => Math.atan2(x - (i ? vec[i - 1][0] : 0), y - (i ? vec[i - 1][1] : 0))),
  ]);
  function pose(p) {
    p = ((p % 1) + 1) % 1;
    let idx = angles.findIndex(([a]) => a > p);
    const a = angles[(idx + 6) % 8],
      b = angles[idx - 1],
      d = angles[idx],
      e = angles[(idx + 1) % 8];
    const u = (p - b[0]) / (d[0] - b[0]),
      h = u * u,
      u3 = h * u;
    const val = (i) =>
      0.5 *
      (2 * b[i] +
        (-a[i] + d[i]) * u +
        (2 * a[i] - 5 * b[i] + 4 * d[i] - e[i]) * h +
        (-a[i] + 3 * b[i] - 3 * d[i] + e[i]) * u3);
    let x = 0,
      y = 0,
      body = {};
    ["shoulder", "hip", "knee", "ankle"].forEach((name, i) => {
      let angle = val(i + 2),
        l = [min(315, val(1)), 278, 238, 228][i];
      x += l * sin(angle);
      y += l * cos(angle);
      body[name] = [x, y];
    });
    return body;
  }

  const accents =
    /^(mango|rodillas|rodilla|tronco|cadera|curva|brazos|ayuda|manos|profundidad|piernas|bloqueas|recorrido|recibes|codos|colgado|bajada|apunta|enlazar|balanceo|dominadas?|suelta.?|seguidas|enlazas?|duele|pincha|hombro|diez|cero|dos|uno|cinco|ocho|enlaces?|toes|bar|wod|sit-ups|meses|colgarte|balancearte|subir|pies|barra|anillas|fondos|dolor|semanas|sostener|señal|snatch|squat|power|miedo|respeto|sentadilla|posición|recibirla|lumbar|espalda|remo|palada|cien|cuatrocientos|metro|metros|iguales|apuntas|sígueme|gestionar|lesiones|aprender|crossfit|clean|hang|press|rondas|treinta|recepción|diana|wall|balls|recoger|peso|muerto|fuerza|pesada|pesos|muertos|confianza|toler[a-z]*|molesta)$/iu;
  function speak(t) {
    let i = 0;
    while (i + 1 < words.length && t + 0.055 >= words[i + 1].start_time) i++;
    const indexes = cfg.plates.find((z) => z.at(-1) > i),
      start = indexes[0];
    const line1 = indexes.length === 3 ? 318 : 364;
    at(
      520,
      0,
      1,
      0,
      () => {
        const sizes = indexes.slice(1).map((end, j) => {
          font(78);
          const widths = words.slice(indexes[j], end).map((w) => c.measureText(w.text).width);
          return { widths, w: widths.reduce((x, y) => x + y, 0) + 18 * (widths.length - 1) };
        });
        const k = Math.min(1, 905 / Math.max(...sizes.map((s) => s.w)));
        for (let n = 0; n < sizes.length; n++) {
          const x = indexes[n],
            end = indexes[n + 1],
            { w, widths } = sizes[n];
          let dx = -w / 2,
            y = line1 + n * 95,
            phase = ramp(t + 0.06, words[start].start_time, words[start].start_time + 0.16);
          at(0, y + (start ? 15 * (1 - phase) : 0), k, 0, () => {
            for (let j = x; j < end; j++) {
              let word = words[j].text,
                width = widths[j - x],
                bold = accents.test(word.replace(/[¿?.,¡!“”]/gu, ""));
              const color = j <= i ? (bold ? sun : white) : "#e2e3e5";
              at(dx + width * 0.5, 0, 1 + 0.034 * bump(t + 0.055, words[j].start_time, 0.2), 0, () =>
                txt(word, 0, 0, 78, color),
              );
              dx += width + 18;
            }
          });
        }
      },
      1 - ramp(t, dur - 0.3, dur - 0.015),
    );
  }
  function back(t) {
    rect(0, 0, 1080, 1920, grad(0, 0, 0, 1920, "#090a0d", "#141619", "#131517", "#090a0b"));
    glow(525, 935, 780, "#67798d14");
  }
  function inkArrow(x1, y1, x2, y2, cx, cy, frac, col = sun, wt = 6) {
    if (frac <= 0) return;
    let u = clamp(frac),
      v = 1 - u,
      X = x1 * v * v + 2 * cx * u * v + x2 * u * u,
      Y = y1 * v * v + 2 * cy * u * v + y2 * u * u,
      tx = lerp(x1, cx, u),
      ty = lerp(y1, cy, u);
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(tx, ty, X, Y);
    c.strokeStyle = col;
    c.lineWidth = wt;
    c.stroke();
    let a = Math.atan2(Y - ty, X - tx);
    at(X, Y, min(1, u * 2), a, () => {
      line(-24, -14, 0, 0, col, wt);
      line(-28, 12, 0, 0, col, wt);
    });
  }
  function wordsByHand(text, x, y, scale, fade, co = sun, theta = -0.075) {
    at(x, y, scale, theta, () => txt(text, 0, 0, 78, co, "Chalk"), fade);
  }
  function rig() {
    const x = -436;
    line(x, -154, x, 1372, "#ced4d9", 10);
    line(x, -28, 3, -28, "#edf0f3", 10);
    line(x + 3, 141, x + 175, -27, "#c9ced4", 4);
    rect(x - 26, 1351, 54, 23, "#eceef1", 5);
    for (let i = 0; i < 5; i++) circ(x, 243 + i * 52, 3.8, black);
    rect(x - 6, 546, 12, 71, sun);
    rect(x - 6, 630, 12, 18, sun);
    line(-517, 1376, 513, 1376, "#93989b", 3);
  }
  function athlete(t, x, y, size, p, opts = {}) {
    let a = pose(p),
      r = clamp(opts.release || 0);
    if (r > 0) {
      let lift = 256 * Math.min(1, r / 0.55) ** 2,
        q = r < 0.55 ? 0 : r < 0.72 ? (r - 0.55) / 0.17 : 1 - (r - 0.72) / 0.28;
      a = {
        shoulder: [-10 * q, 315 + lift + 38 * q],
        hip: [-84 * q, 593 + lift + 28 * q],
        knee: [26 * q, 831 + lift + 2 * q],
        ankle: [0, 1059 + lift],
      };
    }
    at(x, y, size, 0, () => {
      rig();
      ellipse(15, 1375, 179, 8, "#fafafa14");
      if (opts.ghosts)
        for (let [z, alpha] of opts.ghosts)
          if (alpha > 0.001) drawKip(c, { pose: pose(z), ghost: alpha, phase: t });
      drawKip(c, { pose: a, highlight: opts.h || 0, phase: t, release: r });
    });
    return [x + size * (a.shoulder[0] - 28), y + size * (a.shoulder[1] + 6)];
  }
  function into(t, a, b) {
    return clamp((t - a) / (b - a));
  }
  function hook(t) {
    let k = ramp(t, 2.52, 3.39),
      x = 467 - 134 * k,
      y = 646 - 65 * k,
      s = 0.67 + 0.46 * k;
    let part = t < 1.88 ? 0 : 1;
    let p =
      part === 0
        ? 0.655 + 0.345 * ramp(t, 0, 0.77) + 0.36 * ramp(t, 0.87, 1.3)
        : 0.96 + 0.547 * ramp(t, 1.85, 3.19) - 0.009 * ramp(t, 3.21, 3.95);
    let [X, Y] = athlete(t, x, y, s, p, {
      release: part ? 0 : into(t, 1.3, 1.86),
      h: k,
      ghosts: part && p > 1.09 && p < 1.43 ? [[p - 0.055, 0.13]] : null,
    });
    if (!part) {
      let a = ramp(t, 0.04, 0.32);
      wordsByHand("Suelta", 763, 839, 1.16, a);
      inkArrow(754, 875, 561, 711, 610, 901, ramp(t, 0.26, 0.56));
    } else {
      wordsByHand("Al enlazar", 751, 766, 0.94, ramp(t, 1.88, 2.07));
      inkArrow(746, 813, lerp(548, X + 72, k), lerp(949, Y + 9, k), 718, 1002, ramp(t, 2.13, 2.53));
      if (k > 0) {
        at(
          X,
          Y,
          1,
          0,
          () => {
            let u = into(t, 2.88, 3.92);
            circ(
              0,
              0,
              71 + u * 46,
              "#ff815e" +
                max(0, floor((1 - u) * 215))
                  .toString(16)
                  .padStart(2, "0"),
              5,
            );
          },
          k,
        );
      }
    }
  }
  function dots(x, y, w, links, n, fade = 1, first = 0, r = 23) {
    let gap = w / 9;
    at(
      x - w / 2,
      y,
      1,
      0,
      () => {
        for (let i = 0; i < 5; i++) {
          let a = links[i] || 0,
            l = i * 2 * gap;
          if (a > 0) {
            line(l, 0, l + gap * a, 0, sun, 2 * r * 0.67);
            if (a > 0.52) glow(l + gap * 0.5, 0, 58, "#ffda2930");
          }
        }
        for (let i = 0; i < 10; i++) {
          let on = clamp(n - i),
            linked = links[floor(i / 2)] || 0,
            highlight = first && i < 2;
          let k = 1 + 0.1 * sin(PI * on) + 0.12 * sin(PI * linked);
          circ(i * gap, 0, r, "#3b3e40");
          if (on) circ(i * gap, 0, r * k * on, linked > 0.36 || highlight ? sun : white);
        }
      },
      fade,
    );
  }
  function single(t, start, peak, down, end) {
    return {
      p: 0.41 + 0.59 * ramp(t, start, peak) + 0.36 * ramp(t, peak + 0.05, down),
      release: into(t, down, end),
    };
  }
  function score(t, x, y, value, txtLabel, sc = 1, fade = 1, color = sun) {
    at(
      x,
      y,
      sc,
      0,
      () => {
        txt(String(value), 0, 0, 211, color, "Cond");
        txt(txtLabel, 0, 63, 59, white, "Cond");
      },
      fade,
    );
  }
  function board(t) {
    const slid = ramp(t, 4.0, 4.48),
      drop = 1 - ramp(t, 14.25, 14.38),
      showSl = 1 - ramp(t, 7.77, 7.98),
      dbs = ramp(t, 7.73, 7.99),
      once = ramp(t, 10.22, 11.38);
    let s = 0.439 + 0.032 * slid,
      x = 349,
      y = 561;
    const r1 = single(t, 4.03, 4.98, 5.48, 6.09),
      r2 = single(t, 6.19, 6.86, 7.3, 7.84);
    let r = t < 6.12 ? r1 : r2;
    if (t > 7.84)
      r = {
        p:
          t < 9.44
            ? 0.58 + (t - 7.84) * 0.92
            : t < 11.63
              ? 0.052 + 0.465 * ramp(t, 9.44, 10.77)
              : 0.517 +
                0.483 * ramp(t, 11.63, 12.41) +
                0.996 * ramp(t, 12.41, 13.7) +
                0.36 * ramp(t, 13.71, 14.1),
        release: into(t, 14.1, 14.72),
      };
    at(0, 0, 1, 0, () => athlete(t, x, y, s, r.p, { release: r.release }), drop);
    const big = lift(t, 3.96, 0.4);
    at(
      740,
      754,
      0.74 + 0.26 * big,
      0,
      () => {
        score(t, 0, -12, 10, "DOMINADAS", 1, drop, white);
      },
      big,
    );
    let nm =
      t < 6.4
        ? ""
        : t < 7.94
          ? "0"
          : t < 9.84
            ? String(min(5, 1 + floor((t - 7.94) / 0.123)))
            : t < 11.01
              ? "?"
              : "1";
    let nEnter = t < 7.92 ? 6.55 : t < 9.84 ? 7.92 : t < 11.01 ? 9.83 : 11;
    if (nm !== "")
      score(
        t,
        741,
        1069,
        nm,
        nm === "1" ? "ENLACE" : "ENLACES",
        0.98 + 0.11 * bump(t, nEnter, 0.32),
        ramp(t, 6.39, 6.82) * drop,
      );
    let amount = 10 * into(t, 4.26, 5.15);
    let connections = Array.from({ length: 5 }, (_, i) =>
      i === 0
        ? max(ramp(t, 7.83, 8.06), once)
        : ramp(t, 7.83 + i * 0.123, 8.06 + i * 0.123) * (1 - ramp(t, 9.98 + i * 0.13, 10.2 + i * 0.13)),
    );
    if (t > 11.74 && t < 14.29) amount = 2 + 8 * into(t, 12.84, 13.88);
    let ydot = 1324,
      xdot = 510;
    dots(xdot, ydot, 798, connections, amount, drop, 0, 25);
    if (t < 7.85)
      wordsByHand(
        "De una en una",
        xdot,
        1474,
        0.91,
        Math.min(ramp(t, 5.1, 5.44), 1 - ramp(t, 7.56, 7.81)),
        white,
        -0.025,
      );
    else if (t < 9.98)
      wordsByHand(
        "5 parejas",
        xdot,
        1474,
        1.02,
        Math.min(ramp(t, 7.96, 8.48), 1 - ramp(t, 9.48, 9.86)),
        sun,
        -0.038,
      );
    else {
      let u = ramp(t, 10.88, 11.37) * drop;
      wordsByHand("2 juntas", 303, 1491, 0.9, u);
      inkArrow(206, 1437, 151, 1370, 151, 1438, u);
      let v = ramp(t, 12.87, 13.42) * drop;
      wordsByHand("8 sueltas", 682, 1489, 0.94, v, white);
      inkArrow(597, 1437, 537, 1373, 542, 1437, v, white);
    }
  }
  function recap(t) {
    let op = ramp(t, 14.38, 14.46) * (1 - ramp(t, 15.43, 15.54));
    at(
      505,
      600,
      1,
      0,
      () => {
        txt("10 DOMINADAS", 0, 33, 86, white, "Cond");
        for (let j = 0; j < 3; j++) {
          let y = 192 + j * 234,
            L = [0, 5, 1][j],
            a = ramp(t, 14.31 + j * 0.07, 14.47 + j * 0.07);
          at(
            0,
            y,
            1,
            0,
            () => {
              if (j === 2) rect(-440, -76, 880, 193, "#ffdc2916", 24);
              dots(
                0,
                0,
                748,
                Array.from({ length: 5 }, (_, i) => +(i < L)),
                10,
                1,
                0,
                22,
              );
              txt(L + " " + (L === 1 ? "enlace" : "enlaces"), 0, 88, 60, j === 2 ? sun : white, "Chalk");
            },
            a,
          );
        }
      },
      op,
    );
  }

  function explainKip(stage, p, t) {
    if (stage === 1) {
      const f = 0.55 + 0.45 * ramp(p, 0.03, 0.35) + 0.36 * ramp(p, 0.53, 0.78);
      const r = into(p, 0.78, 0.9);
      athlete(t, 432, 630, 0.625, f, { release: r });
      wordsByHand(p < 0.56 ? "Una suelta" : "Te bajas", 752, 916, 0.94, ramp(p, 0.06, 0.22));
      inkArrow(750, 970, 590, 1290, 748, 1209, ramp(p, 0.56, 0.81));
    } else if (stage === 2) {
      const phase = 0.12 * ramp(p, 0, 0.2) + 0.4 * ramp(p, 0.2, 0.44) + 0.48 * ramp(p, 0.44, 0.74);
      const [X, Y] = athlete(t, 414, 660, 0.6, phase, {
        h: 0.54 * bump(p, 0.26, 0.45),
        ghosts: [
          [phase - 0.12, 0.13],
          [phase - 0.06, 0.24],
        ],
      });
      wordsByHand(
        p < 0.28 ? "Te separas" : p < 0.53 ? "Balanceo" : p < 0.76 ? "Subes" : "Un enlace",
        745,
        934,
        0.87,
        1,
      );
      inkArrow(722, 978, X + 58, Y + 10, 631, 1020, ramp(p, 0.02, 0.15));
      dots(514, 1550, 635, [ramp(p, 0.58, 0.82)], 2, 1, 1, 18);
    } else if (stage === 3 || stage === 4) {
      const double = stage === 3 ? ramp(p, 0.79, 0.92) : 1 - ramp(p, 0.53, 0.73);
      const remaining = stage === 4 ? ramp(p, 0.56, 0.72) : 0;
      const links = Array.from({ length: 5 }, (_, i) => (i === 0 ? max(remaining, double) : double));
      const n = stage === 3 ? round(5 * double) : round(4 * double) + 1;
      let q = stage === 3 && p < 0.7 ? (p * 3) % 1 : (p * 2.7) % 1;
      const on = stage === 3 ? p < 0.8 : p > 0.75;
      const phase = on ? 0.58 + 0.42 * ramp(q, 0, 0.4) + 0.36 * ramp(q, 0.43, 0.7) : 0.5 + q;
      athlete(t, 325, 594, 0.44, phase, { release: on ? into(q, 0.7, 0.99) : 0 });
      score(t, 733, 746, 10, "DOMINADAS", 0.93, 1, white);
      score(t, 733, 1085, n, n === 1 ? "ENLACE" : "ENLACES", 0.97, stage === 3 ? ramp(p, 0.56, 0.68) : 1);
      dots(512, 1323, 776, links, 10, 1, 0, 24);
      wordsByHand(
        stage === 3 && p < 0.8
          ? "De una en una"
          : stage === 4 && p > 0.6
            ? "2 juntas + 8 sueltas"
            : "5 parejas",
        512,
        1474,
        0.91,
        1,
      );
    } else {
      const u = 14.32 + 0.67 * ramp(p, 0, 0.16) + 0.28 * p;
      recap(u);
      wordsByHand("Apunta los enlaces", 507, 1499, 0.87, ramp(p, 0.43, 0.7), sun, -0.035);
    }
  }

  function frame(time, cover = false) {
    const stage = cfg.starts.findLastIndex((z) => z <= time),
      start = cfg.starts[stage],
      end = cfg.starts[stage + 1] ?? dur;
    const p = clamp((time - start) / (end - start));
    // Fijar la fase de la animación al inicio del desarrollo común, independiente del gancho.
    const t = stage === 0 ? time : time - cfg.starts[1] + 4;
    c.save();
    c.scale(K, K);
    c.lineJoin = "round";
    c.lineCap = "round";
    back(t);
    if (scene) scene.draw(c, { stage, p, t, lesson: cfg.lesson });
    else if (stage === 0) hook(3.96 * p);
    else if (cfg.lesson && stage < 6) explainKip(stage, p, t);
    else if (!cfg.lesson && stage < 4) {
      const u = 3.96 + ((time - cfg.starts[1]) * 11.57) / (cfg.starts[4] - cfg.starts[1]);
      if (u < 14.69) board(u);
      if (u > 14.2) recap(u);
    } else athlete(t, 530, 600, 0.485, 0.56 + (time - start) * 0.653);
    if (stage === (cfg.lesson ? 6 : 4)) {
      let dt = time - start;
      at(
        503,
        1401,
        0.88 + 0.12 * lift(dt, 0),
        -0.033,
        () => {
          txt("@fisiofitcross", 0, 0, 95, sun, "Pop", 0, black, 833);
          let w = ramp(dt, 0.36, 0.95);
          if (w > 0) line(-267, 63, -267 + w * 540, 54, sun, 7);
        },
        ramp(dt, 0, 0.13),
      );
    }
    if (cover) {
      // La portada debe identificar el gesto y el gancho entero antes de dar a play.
      txt(cfg.title.toLocaleUpperCase("es"), 524, 268, 88, sun, "Cond", 0, black, 885);
      const tokens = cfg.hook.split(" ");
      let k = 1;
      for (let i = 2; i < tokens.length; i++)
        if (
          Math.abs(tokens.slice(0, i).join(" ").length - cfg.hook.length / 2) <
          Math.abs(tokens.slice(0, k).join(" ").length - cfg.hook.length / 2)
        )
          k = i;
      [tokens.slice(0, k), tokens.slice(k)].forEach((a, i) =>
        txt(a.join(" "), 524, 350 + i * 65, 55, white, "Pop", 0, black, 906),
      );
    } else speak(time);
    c.restore();
    return canvas;
  }
  return frame;
}
module.exports = { createFrames };
