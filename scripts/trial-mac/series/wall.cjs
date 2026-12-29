"use strict";
const { Path2D } = require(
  require.resolve("@napi-rs/canvas", { paths: [__dirname, __dirname + "/../render-qa", process.cwd()] }),
);
const shapes = new Map();
const edge = "#f8f8f8",
  tan = "#17191B",
  lit = "#2a2d30",
  hot = "#eeeeef",
  rus = "#131517",
  um = "#191b1d",
  dark = "#232628",
  blue = "#f3f5f8";
const cloth = "#17191b",
  black = "#101113",
  fold = "#27292d",
  seam = "#808388",
  sun = "#ffda29",
  gold = "#ffcd12",
  ice = "#fcfcfc";
const { sin, cos, atan2, hypot } = Math;
function shooter(c, { pose, phase, h }) {
  const {
    shoulder: [sx, sy],
    hip: [hx, hy],
    knee: [kx, ky],
    ankle: [ax, ay],
  } = pose;
  const tilt = atan2(sx - hx, hy - sy),
    body = hypot(hx - sx, hy - sy);
  const { wx, wy } = pose;
  const path = (d, f, l = null, w = 2) => {
    let a = shapes.get(d);
    if (!a) {
      a = new Path2D(d);
      shapes.set(d, a);
    }
    if (f) {
      c.fillStyle = f;
      c.fill(a);
    }
    if (l) {
      c.strokeStyle = l;
      c.lineWidth = w;
      c.stroke(a);
    }
  };
  const ink = (d, f, w = 4) => path(d, f, edge, w * 0.81);
  const pen = (d, l, w = 2) => path(d, null, l, w);
  const at = (x, y, r, kx, ky, draw) => {
    c.save();
    c.translate(x, y);
    if (r) c.rotate(r);
    c.scale(kx, ky);
    draw();
    c.restore();
  };
  const oval = (x, y, rx, ry, f, r = 0) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
    c.fillStyle = f;
    c.fill();
  };
  const along = (x, y, xx, yy, len, width, draw) =>
    at(x, y, atan2(yy - y, xx - x) - Math.PI / 2, width, hypot(xx - x, yy - y) / len, draw);
  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  function shoe(back) {
    ink(
      "M-34 -21 Q-24 -17 -7 -12 Q13 -10 18 -24 L30 -19 L42 -8 L59 5 L91 17 Q109 20 112 31 L112 42 L104 48 L68 51 L-27 51 L-40 44 L-41 25 L-38 13 L-39 -11 Z",
      cloth,
    );
    path(
      "M-38 24 L-24 13 L-22 -8 L-4 -5 L8 0 L23 -18 L39 -8 L67 16 L57 21 L43 17 L37 11 L9 6 L-8 9 L-25 23 L-26 35 L-39 34 Z",
      fold,
    );
    path("M19 11 L43 19 L60 28 L73 23 L105 26 L104 22 L77 17 L66 15 L57 9 L48 8 L42 12 L31 8 Z", seam);
    path("M-38 4 L-23 13 L-3 15 L23 7 L14 18 L-2 24 L-22 20 L-36 13 Z", sun);
    path("M-39 14 L-18 25 L-5 25 L-21 29 L-38 23 Z", gold);
    path("M-35 -19 L-27 -17 L-30 -9 L-35 -5 Z M-24 2 L-17 4 L-18 10 L-24 7 Z", ice);
    ink(
      "M-40 28 L-13 34 L38 35 L83 33 L112 29 L112 42 L103 48 L71 51 L-28 51 L-40 44 Z",
      back ? seam : ice,
      3,
    );
    path("M-39 35 L-12 40 L37 41 L73 39 L109 35 L110 42 L93 47 L59 49 L-28 49 L-39 44 Z", back ? fold : seam);
    path("M26 37 L64 36 L57 44 L30 45 Z", sun);
    for (let i = 0; i < 4; i++) {
      pen("M" + (-19 + 12 * i) + " 44 l4 5", edge, 3);
      pen("M" + (21 + 8 * i) + " " + (-12 + 6 * i) + " l-8 10", ice, 3.8);
    }
    pen("M79 42 L84 48 M90 40 L95 47", edge, 3);
    pen("M66 20 L73 27 M58 18 L65 25", edge, 2);
  }
  function shin(back) {
    ink(
      "M-28 10 Q-38 43 -32 88 C-30 119 -17 148 -19 196 L-22 225 L22 225 Q21 187 26 148 L34 53 Q38 24 26 2 Z",
      back ? rus : tan,
      4.7,
    );
    path("M-31 13 Q-39 65 -27 110 L-15 145 L-12 101 L-20 66 L-16 29 Z", back ? dark : um);
    path("M-17 9 L-9 49 Q-14 82 -3 110 L-5 73 L7 40 L8 72 L-1 116 L14 114 L27 23 Z", back ? um : rus);
    path(
      "M-25 32 L-20 48 L-11 71 L-9 91 L-20 82 L-26 70 L-29 46 Z M9 32 L18 21 L30 17 L26 61 L15 112 L9 84 L13 51 Z",
      back ? tan : lit,
    );
    pen("M28 34 L23 71 L18 85", back ? lit : hot, 3);
    pen("M-30 40 Q-36 67 -29 84", blue, 2);
    ink("M-26 114 Q2 125 29 113 Q20 174 23 227 L-24 227 Q-14 186 -26 114 Z", cloth, 4);
    path("M-19 122 L-8 124 L-2 151 L-8 183 L-6 214 L-19 212 L-16 173 Z", black);
    path("M8 123 L21 117 L14 184 L9 211 L5 202 Z", fold);
    pen("M-24 124 Q1 134 26 123 M-23 132 Q2 142 25 131", sun, 4);
    pen("M0 148 L-2 166 M-10 146 L-11 159 M15 148 L14 166", seam, 2);
    pen("M-20 149 L-18 161", blue, 2.4);
  }
  function thigh(back) {
    ink(
      "M-56 -10 Q-68 48 -54 111 Q-38 166 -34 213 Q-30 256 -5 257 L16 254 Q36 243 34 210 Q55 153 57 86 L42 -1 Z",
      back ? rus : tan,
      4.7,
    );
    path("M-49 112 L-22 128 L-12 176 L-16 199 L-27 216 L-35 178 Z", back ? dark : um);
    path(
      "M-19 137 L3 141 L-5 191 L-19 205 L-9 185 Z M17 140 L47 137 L27 192 L21 206 L6 210 L-2 197 Z",
      back ? tan : lit,
    );
    path("M-29 204 Q3 227 24 207 L29 205 L14 222 L17 232 L-11 238 L-17 247 L-30 237 Z", back ? um : rus);
    path("M25 218 L32 212 L29 236 L17 248 L1 244 L-2 236 L15 235 Z", back ? tan : lit);
    pen("M43 149 L29 187 L26 199 L17 205", back ? lit : hot, 3);
    pen("M-12 216 L9 219 L16 216 M-20 189 L-17 177", um, 2.3);
    ink(
      "M-48 -60 Q-66 -49 -70 -23 Q-79 -5 -69 27 L-63 87 L-59 130 L-64 143 Q-28 160 1 159 L56 156 L61 129 L58 113 Q71 83 63 45 L48 4 L23 -55 Z",
      back ? gold : sun,
      5,
    );
    path(
      "M-61 -15 L-56 17 L-46 53 L-54 70 L-46 103 L-20 119 L-37 124 L-27 151 L-53 145 L-57 122 L-60 125 L-55 73 L-66 32 Z",
      "#e1ac00",
    );
    path(
      "M46 8 L54 19 L62 61 L50 49 L43 38 L49 60 L34 46 L16 18 L-13 13 L-17 7 L17 -3 L32 -2 Z M39 61 L59 84 L51 110 L37 95 L50 126 L6 83 L21 103 L-11 91 Z",
      "#ffe674",
    );
    path("M-49 18 L-39 39 L-38 87 L-28 109 L-25 140 L-36 143 L-44 97 L-47 69 Z", "#fff2b0");
    path("M-37 34 L-28 45 L-29 86 L-18 125 L-27 104 Z", "#ebbc0e");
    path("M37 121 L54 130 L52 147 L46 146 L49 137 L29 129 Z M31 134 L40 140 L36 147 L28 143 Z", "#fff2b0");
    pen("M-56 135 L-31 143 L14 148 L53 146 M-7 58 L20 70", "#bb8d1c", 2);
    pen("M-60 74 L-55 102", blue, 3);
  }
  function leg(side) {
    const back = side === 1,
      x = ax + side * 39,
      y = ay - side * 7,
      k = kx + side * 34,
      hip = hy - 7 * side;
    const knee = ky - 7 * side;
    at(x, y, pose.heel || 0, back ? 0.93 : 0.98, 1, () => shoe(back));
    along(k, knee, x, y, 228, back ? 0.93 : 1, () => shin(back));
    along(hx + side * 22, hip, k, knee, 238, back ? 0.93 : 1, () => thigh(back));
  }
  function torso() {
    ink(
      "M-60 -3 L-23 -37 L22 -40 L69 -27 Q111 0 94 63 L83 86 Q77 144 73 152 Q84 189 59 213 L55 259 L-52 263 Q-78 251 -71 218 L-66 165 Q-89 95 -80 35 Z",
      cloth,
      5,
    );
    path(
      "M-75 62 L-50 67 L-29 87 L-20 109 L-56 78 L-36 154 L-52 142 L-31 204 L-60 170 Z M-67 217 L-44 226 L-6 219 L13 206 L15 224 L4 250 L-59 244 Z",
      black,
    );
    path(
      "M38 -18 L66 -23 L86 -9 L94 18 L64 34 L52 29 L53 47 L89 54 L67 72 L74 103 L51 89 L22 58 L35 105 L-7 76 Z M59 105 L75 106 L71 129 L49 143 L64 139 L71 155 L46 191 L21 192 L34 166 L27 141 Z",
      fold,
    );
    path(
      "M-67 -2 L-41 -22 L-18 -26 L-1 3 L38 58 L-4 40 L-25 79 L-8 168 L-24 206 L-26 146 L-36 86 L-46 65 Z",
      sun,
    );
    path("M-38 97 L-28 149 L-34 180 L-42 96 Z M35 -28 L50 -26 L83 8 L65 -5 Z", gold);
    path("M15 -28 L48 -30 L58 -18 L44 -5 Z M37 29 L60 38 L80 23 L69 46 L58 53 L44 46 Z", sun);
    pen("M-65 145 L-60 171 M-60 184 L-62 207", blue, 3);
    pen("M12 116 L46 147 L19 139 M-36 228 L5 231 L55 210", seam, 3);
    ink("M-65 220 L9 225 L65 210 L68 232 L60 244 L-68 251 Z", black);
    path("M-59 227 L8 231 L55 222 L15 237 L-54 238 Z", fold);
    pen("M6 240 L17 231 L24 241 M20 236 L32 259", ice, 2.7);
    ink("M-12 -67 L48 -65 L38 -51 L53 -28 Q59 -13 62 -8 L14 -12 L-12 -22 L-32 -19 L-50 -29 L-26 -45 Z", tan);
    path("M-12 -66 L44 -63 L40 -34 L54 -18 L18 -29 L-7 -53 L-28 -49 Z", um);
    path("M-20 -46 L-8 -50 L4 -26 L25 -15 L-25 -26 Z", lit);
    pen("M-23 -21 L8 -20 L36 -10 L60 -7", sun, 5);
  }
  function head() {
    ink(
      "M-49 -39 L5 -65 L46 -50 L56 -21 L54 -3 L51 3 L65 19 L65 23 L54 26 L53 36 L49 39 L52 44 L47 61 L33 67 L9 63 L-27 40 L-45 17 L-55 -4 Z",
      tan,
    );
    path(
      "M17 -51 L42 -43 L54 -26 L51 -9 L37 -8 L30 -3 L30 8 L42 15 L24 25 L14 25 L6 49 L-10 34 L-15 -1 Z",
      lit,
    );
    path("M46 8 L57 17 L63 19 L52 20 L47 15 Z M40 -31 L50 -26 L48 -14 L37 -19 L20 -13 Z", hot);
    path("M-28 1 L-4 0 L6 27 L2 43 L-9 37 L-19 41 L-40 8 Z M41 23 L50 20 L56 24 L46 26 Z", rus);
    ink(
      "M-48 21 L-57 8 L-56 -10 L-66 -20 L-58 -21 L-64 -33 L-60 -42 L-67 -52 L-54 -49 L-46 -65 L-24 -66 L-16 -75 L-7 -69 L8 -77 L25 -68 L35 -74 L38 -69 L60 -62 L66 -54 L60 -41 L52 -36 L38 -35 L23 -40 L14 -31 L15 -18 L8 -10 L-6 -15 L-11 0 L-26 7 L-33 25 Z",
      black,
      4.6,
    );
    path(
      "M-55 -48 L-34 -58 L-33 -63 L-10 -64 L-21 -53 L9 -66 L22 -63 L9 -55 L36 -61 L58 -54 L40 -50 L34 -54 L20 -46 L-7 -47 L-32 -36 L-23 -50 Z",
      fold,
    );
    path("M-45 -30 L-23 -35 L12 -31 L8 -16 L-7 -14 L-5 8 L-31 16 L-45 11 L-52 -7 Z", cloth);
    path("M-53 -8 L-37 -2 L-31 -8 L-27 2 L-19 -5 L-18 17 L-36 24 L-49 14 Z", dark);
    pen("M-49 -57 L-29 -64 L-21 -64 M-58 -40 L-45 -45", blue, 3);
    ink("M-6 2 Q-19 -15 -25 -6 Q-33 0 -25 16 L-16 25 L-9 23 L-5 17", lit, 3);
    path("M-22 8 Q-27 -4 -17 0 L-9 8 L-15 9 L-14 16 L-20 11 Z", rus);
    path("M27 -8 L35 -10 L52 -6 L49 -1 L35 -4 L23 -1 Z", edge);
    path("M32 2 L48 2 L46 7 L36 7 Z", ice);
    oval(43, 4, 3.8, 4, black);
    pen("M29 2 L46 1 L49 2", edge, 2.4);
    path(
      "M-10 13 L3 24 L14 41 L30 42 L36 34 L47 29 L53 29 L53 33 L40 35 L36 43 L42 45 L50 42 L48 59 L38 67 L20 68 L-4 53 L-16 42 L-22 28 L-13 30 L-9 21 Z",
      dark,
    );
    path("M-7 32 L9 49 L29 53 L45 49 L40 61 L24 63 L5 55 L-9 43 Z", cloth);
    pen("M37 37 L52 37 M45 21 L50 22", dark, 2.3);
    pen("M18 9 L24 10 M11 34 L15 37 M7 32 L9 34 M-2 23 L1 25", rus, 1.8);
  }
  // The palms cup the underside of the ball. Move the elbows with
  // a two-segment solver to preserve bone lengths through extension.
  function arm(side) {
    const far = side === 1,
      x = sx + side * 35,
      y = sy - side * 5;
    const gx = wx + side * 31,
      gy = wy - side * 8;
    const dx = gx - x,
      dy = gy - y;
    const a = 160,
      b = 155,
      d = hypot(dx, dy);
    const u = (d * d + a * a - b * b) / (2 * d),
      v = Math.sqrt(Math.max(0, a * a - u * u));
    const ox = x + (dx * u - dy * v) / d,
      oy = y + (dy * u + dx * v) / d;
    const theta = atan2(oy - y, ox - x);
    along(x, y, ox, oy, 146, 1, () => {
      ink(
        "M-39 -8 Q-51 8 -43 34 L-43 65 L-31 114 L-30 139 Q-30 163 -9 167 Q22 174 26 148 L29 113 Q49 73 42 46 L36 2 Z",
        far ? rus : tan,
      );
      path("M-40 23 L-29 48 L-26 93 L-12 104 L-11 131 L7 142 L-23 143 L-37 84 Z", far ? um : rus);
      path(
        "M-31 62 Q-27 92 -10 103 L-6 84 L-12 52 L-2 78 L1 114 L-12 122 L-24 109 Z M18 36 L35 35 L38 64 L28 95 L15 117 L4 119 L5 85 Z",
        far ? tan : lit,
      );
      pen("M27 47 L34 52 L32 70 L23 84 M16 40 L24 53", far ? lit : hot, 3);
      pen("M-39 49 L-36 74", blue, 2.4);
      pen("M-22 129 L-6 137 L11 132 M10 77 L14 56", rus, 2);
    });
    along(ox, oy, gx, gy, 129, 1, () => {
      ink(
        "M-26 -5 Q-17 -20 16 -12 Q39 4 35 34 L19 116 L18 133 L-17 135 L-31 65 Q-42 38 -34 13 Z",
        far ? rus : tan,
      );
      path("M-29 10 Q-36 36 -20 66 L-20 81 L-7 110 L-13 45 L-23 22 Z", far ? um : rus);
      path("M-7 -3 Q-19 24 -1 56 L-7 29 L12 63 L9 88 L20 77 L29 25 L14 3 L9 7 L3 -1 Z", far ? tan : lit);
      pen("M24 13 L30 24 L20 57", far ? lit : hot, 3);
      pen("M-16 -4 L-24 19 L-20 31 M-1 48 L6 90", rus, 2.3);
      ink("M-25 98 Q-7 104 24 98 L23 129 L-21 131 Z", black, 3.5);
      path("M-23 105 L-13 109 L-9 127 L-17 126 Z M6 104 L21 101 L18 125 L9 123 Z", seam);
      path("M-21 109 L-3 112 L20 107 L21 116 L-2 121 L-20 117 Z", sun);
    });
    at(ox, oy, atan2(gy - y, gx - x), 1, 1, () => {
      path(
        "M-24 -20 Q-17 -25 -6 -24 L6 -23 L16 -21 L18 -11 L20 16 L11 22 L-9 22 L-20 11 L-22 0 Z",
        far ? rus : tan,
      );
      path("M-16 -19 L-5 -23 L1 -15 L-7 -7 L-3 15 L-15 7 L-19 -3 Z", far ? um : rus);
      pen("M2 -14 L13 -5 L8 8", far ? tan : lit, 4);
    });
    at(x, y, theta, 1, 1, () => {
      ink(
        "M-26 -37 Q16 -50 39 -27 Q58 -10 43 23 L30 37 L6 42 Q-29 46 -44 20 Q-58 -10 -26 -37 Z",
        far ? rus : tan,
      );
      path("M-40 13 L-9 27 L15 30 L33 22 L19 37 L-4 38 L-25 34 Z", far ? um : rus);
      path("M-36 -14 L-17 -33 L12 -36 L30 -27 L42 -6 L30 13 L13 21 L-17 15 L-37 7 Z", far ? tan : lit);
      path("M-18 -26 L2 -33 L22 -28 L34 -15 L30 -3 L17 -11 L1 -16 L-25 -14 Z", far ? lit : hot);
      pen("M-37 -19 L-29 -29 L-20 -33", blue, 3);
      pen("M-15 21 L-1 27 L12 26", rus, 2);
    });
  }

  function palm(side) {
    const far = side === 1;
    at(wx + side * 31, wy - side * 8, -0.52 - 0.26 * pose.stretch + 1.93 * pose.lower, 1, 1, () => {
      ink(
        "M-12 13 L-14 -10 L7 -24 L16 -42 Q22 -51 28 -43 L25 -21 L58 -34 Q68 -35 69 -28 L76 -25 L79 -18 L76 -12 Q85 0 75 4 L66 13 L39 22 L12 23 Z",
        far ? rus : tan,
      );
      path("M-8 -7 L12 -19 L20 -36 L18 -16 L39 -19 L31 -10 L8 0 L24 9 L52 3 L29 17 L3 15 Z", lit);
      pen("M38 -18 L67 -27 M43 -8 L76 -17 M46 2 L75 -6 M40 12 L69 5", seam, 2.1);
      pen("M21 -39 L17 -28 M54 -26 L65 -29 M59 -15 L73 -20", edge, 2.3);
    });
  }
  arm(1);
  palm(1);
  leg(1);
  oval(hx, hy - 8, 87, 64, edge, tilt);
  oval(hx, hy - 8, 83, 60, gold, tilt);
  leg(-1);
  at(sx, sy, tilt, 1, body / 278, torso);
  at(
    sx + 22 + 40 * sin(tilt),
    sy - 88 * cos(0.6 * tilt),
    -0.38 + 0.08 * tilt + 0.015 * sin(phase * 1.1),
    1,
    1,
    head,
  );
  ball(c, pose.ballX, pose.ballY, pose.roll);
  arm(-1);
  palm(-1);
  if (h > 0) {
    at(sx - 35, sy + 5, 0, 1, 1, () => {
      c.globalAlpha *= h;
      const r = 94 + 6 * sin(phase * 5.4),
        g = c.createRadialGradient(0, 0, 2, 0, 0, r);
      g.addColorStop(0, "#ffed86ec");
      g.addColorStop(0.16, "#ff8b38f0");
      g.addColorStop(0.37, "#ff3925ce");
      g.addColorStop(0.65, "#ff31216a");
      g.addColorStop(1, "#ff292000");
      oval(0, 0, r, r, g);
      c.rotate(phase * 0.75);
      for (let i = 0; i < 3; i++) {
        c.rotate((2 * Math.PI) / 3);
        c.beginPath();
        c.arc(0, 0, r * 0.58, 0.17, 1.66);
        c.strokeStyle = "#ff9a54";
        c.lineWidth = 3.6;
        c.stroke();
      }
    });
  }
  c.restore();
}
const clamp = (x) => Math.max(0, Math.min(x, 1));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const ramp = (t, a, b) => ease((t - a) / (b - a));
const mix = (a, b, f) => a + (b - a) * f;
function line(c, x, y, u, v, col, w = 6) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
function oval(c, x, y, rx, ry, col, stroke, w = 4) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (col) {
    c.fillStyle = col;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function ball(c, x, y, angle) {
  c.save();
  c.translate(x, y);
  const g = c.createRadialGradient(-32, -46, 5, -12, -12, 104);
  g.addColorStop(0, "#61666e");
  g.addColorStop(0.51, "#31353c");
  g.addColorStop(1, "#090d12");
  oval(c, 0, 0, 89, 89, g, edge, 5);
  c.save();
  c.rotate(angle);
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI);
    c.beginPath();
    c.moveTo(-78, -37);
    c.bezierCurveTo(-31, -24, 24, -29, 72, -48);
    c.bezierCurveTo(32, -103, -41, -99, -78, -37);
    c.fillStyle = sun;
    c.fill();
    c.beginPath();
    c.moveTo(-79, -32);
    c.bezierCurveTo(-31, -19, 23, -23, 76, -43);
    c.lineWidth = 5;
    c.strokeStyle = "#101113";
    c.stroke();
    c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(-75, -41);
    c.bezierCurveTo(-34, -29, 24, -32, 68, -51);
    c.lineWidth = 2;
    c.strokeStyle = "#8c6e0e";
    c.stroke();
    c.setLineDash([]);
  }
  for (const z of [-1, 1]) {
    c.beginPath();
    c.moveTo(z * 30, -82);
    c.bezierCurveTo(z * 66, -42, z * 64, 41, z * 30, 82);
    c.strokeStyle = "#111418";
    c.lineWidth = 5;
    c.stroke();
    c.beginPath();
    c.moveTo(z * 33, -81);
    c.bezierCurveTo(z * 69, -43, z * 67, 41, z * 33, 81);
    c.strokeStyle = "#ffffff47";
    c.lineWidth = 3;
    c.stroke();
  }
  for (let j = 0; j < 4; j++) line(c, -18 + 12 * j, -9, -18 + 12 * j, 10, edge, 4);
  line(c, -24, 0, 24, 0, edge, 2);
  c.restore();
  c.beginPath();
  c.arc(0, 0, 81, 3.54, 4.41);
  c.strokeStyle = "#ffffff8a";
  c.lineWidth = 4;
  c.stroke();
  c.restore();
}
function motion(q, drop) {
  const down = 1 - ramp(q, 0, 0.24) + (drop ? 0 : ramp(q, 0.704, 0.986));
  const reach = ramp(q, 0.132, 0.259) * (1 - ramp(q, drop ? 0.317 : 0.65, drop ? 0.575 : 0.802));
  const lower = drop ? ramp(q, 0.317, 0.575) : 0;
  const lift = 18 * ramp(q, 0.186, 0.266) * (1 - ramp(q, 0.28, 0.355));
  const a = 0.045 + 0.61 * down,
    b = 0.066 + 1.714 * down,
    d = 0.08 + 0.456 * down - 0.11 * reach;
  const ax = 0,
    ay = -57 - lift,
    kx = 228 * sin(a),
    ky = ay - 228 * cos(a),
    hx = kx - 238 * sin(b),
    hy = ky - 238 * cos(b),
    sx = hx + 278 * sin(d),
    sy = hy - 278 * cos(d);
  const wx = sx + mix(145, 140, reach) - 100 * lower,
    wy = sy + mix(23, -280, reach) + 272 * lower;
  const hand = { x: wx + 63, y: wy - 69 };
  const floor = -90,
    targetX = 478,
    targetY = -1470;
  let ballX = hand.x,
    ballY = hand.y,
    roll = 0.1;
  if (q > 0.26 && q < 0.46) {
    const f = (q - 0.26) / 0.2;
    ballX = mix(190, targetX, f);
    ballY = mix(-1168, targetY, f) - 271 * f * (1 - f);
    roll = 0.1 + f * 1.46;
  } else if (q >= 0.46) {
    if (drop) {
      const f = clamp((q - 0.46) / 0.348);
      const bounce = clamp((q - 0.808) / 0.133);
      ballX = mix(targetX, 280, f) - 26 * bounce;
      ballY = mix(targetY, floor, f * f) - 368 * bounce * (1 - bounce);
      roll = 1.56 - 2.42 * f - 1.11 * bounce;
    } else {
      const f = clamp((q - 0.46) / 0.19);
      if (f < 1) {
        ballX = mix(targetX, 190, f);
        ballY = mix(targetY, -1148, f * f);
      }
      roll = 1.56 - 1.46 * f;
    }
  }
  return {
    ankle: [ax, ay],
    knee: [kx, ky],
    hip: [hx, hy],
    shoulder: [sx, sy],
    heel: lift / 95,
    wx,
    wy,
    stretch: reach,
    lower,
    ballX,
    ballY,
    roll,
  };
}
function shortToss(u) {
  const rig = motion(0.705, false);
  const [sx, sy] = rig.shoulder;
  const f = ramp(u, 0.05, 0.22) - ramp(u, 0.5, 0.7);
  const arc = clamp((u - 0.22) / 0.28);
  rig.wx = sx + 162;
  rig.wy = sy + 20 - 60 * f;
  rig.ballX = rig.wx + 63;
  rig.ballY = rig.wy - 69 - 139 * 4 * arc * (1 - arc);
  rig.roll = 0.1 + 1.6 * arc;
  return rig;
}
function draw(c, { stage, p, t, lesson = false }) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  function at(x, y, s, r, a, fn) {
    if (a <= 0 || s <= 0.001) return;
    c.save();
    c.globalAlpha *= clamp(a);
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    fn();
    c.restore();
  }
  function text(str, x, y, size, color = edge, font = "Chalk") {
    c.fillStyle = color;
    c.font = "700 " + size + 'px "' + font + '"';
    c.fillText(str, x, y);
  }
  function diagram(x, y, s, q, drop, h = 0) {
    const pose = motion(q, drop);
    at(x, y, s, 0, 1, () => {
      // Floor, upright, and the yellow scoring face.
      line(c, -364, 3, 677, 3, "#93989b", 4);
      oval(c, 2, 4, 179, 9, "#ffffff14");
      line(c, 612, 0, 612, -1599, "#cccfd3", 16);
      line(c, 592, -12, 636, -12, edge, 20);
      for (let i = 0; i < 8; i++) oval(c, 612, -249 - i * 79, 4, 4, black);
      line(c, 612, -931, 612, -844, sun, 16);
      line(c, 612, -989, 612, -963, sun, 16);
      line(c, 610, -1470, 591, -1470, edge, 23);
      oval(c, 582, -1470, 28, 125, "#727882", edge, 5);
      oval(c, 579, -1470, 21, 116, cloth, sun, 5);
      oval(c, 576, -1470, 12, 69, sun);
      oval(c, 571, -1470, 4, 26, cloth);
      const hit = ramp(q, 0.417, 0.451) * (1 - ramp(q, 0.468, 0.553));
      at(556, -1470, 1, 0, hit, () => {
        for (let z of [-1, 1])
          for (let i = 0; i < 3; i++) {
            at(-5, -z * 84, 1, z * (0.5 + i * 0.31) + Math.PI, 1, () => line(c, 67, 0, 110, 0, sun, 9));
          }
      });
      if (drop && q > 0.48 && q < 0.843) {
        const r = clamp((q - 0.48) / 0.326);
        const a = 1 - ramp(q, 0.765, 0.843);
        for (let j = 0; j < 9; j++) {
          const f = (j + 1) / 10;
          if (f > r) break;
          at(478 - 198 * f, -1470 + 1380 * f * f, 1, 0, 0.8 * a, () => oval(c, 0, 0, 8, 8, edge));
        }
      }
      if (drop && q > 0.75) {
        const a = ramp(q, 0.759, 0.81) * (1 - ramp(q, 0.836, 0.96));
        at(276, -15, 1, 0, a, () => {
          for (const z of [-1, 1]) {
            line(c, z * 110, -24, z * 143, -79, sun, 8);
            line(c, z * 117, -11, z * 174, -34, sun, 7);
          }
        });
      }
      shooter(c, { pose, phase: t, h });
    });
    return [x + s * (pose.shoulder[0] - 35), y + s * (pose.shoulder[1] + 5)];
  }
  if (lesson && (stage === 1 || stage === 2)) {
    const up = stage === 1;
    const q = up ? 0.47 * ramp(p, 0.04, 0.86) : 0.46 + 0.54 * ramp(p, 0.02, 0.99);
    diagram(419, 1424, 0.56, q, false);
    const name = up ? "Lanzar" : "Recoger";
    at(247, 708, 1, -0.05, 1, () => text(name, 0, 0, 84, sun));
    const sign = up ? -1 : 1;
    const x = 246,
      y = up ? 1015 : 795,
      end = y + sign * 202 * ramp(p, 0.13, 0.69);
    line(c, x, y, x, end, sun, 6);
    if (Math.abs(y - end) > 25) {
      line(c, x - 13, end - sign * 24, x, end, sun, 6);
      line(c, x + 13, end - sign * 24, x, end, sun, 6);
    }
    if (!up) {
      const v = motion(q, false);
      at(
        419 + 0.56 * v.ballX,
        1424 + 0.56 * v.ballY,
        1,
        0,
        ramp(q, 0.64, 0.73) * (1 - ramp(q, 0.83, 0.97)),
        () => {
          oval(c, 0, 0, 72, 72, null, sun, 5);
        },
      );
    }
  } else if (lesson && stage === 4) {
    const v = shortToss((p * 2) % 1);
    at(359, 1430, 0.78, 0, 1, () => {
      line(c, -262, 1, 357, 1, "#93989b", 4);
      shooter(c, { pose: v, phase: t, h: 0 });
    });
    const h = 1430 + 0.78 * (v.shoulder[1] - 49);
    c.save();
    c.setLineDash([12, 11]);
    line(c, 642, h, 944, h, sun, 4);
    c.restore();
    at(802, 950, 1, -0.05, ramp(p, 0.13, 0.28), () => {
      text("A la altura", 0, 0, 65, edge);
      text("de la cara", 0, 78, 70, sun);
    });
    text("Lanzamiento corto", 768, 1230, 61, sun);
  } else if (lesson && stage === 5) {
    const q = 0.65 + 0.35 * ramp(p, 0.01, 0.3) + 0.99 * ramp(p, 0.31, 0.99);
    diagram(444, 1438, 0.573, q % 1, false);
    const catchBall = q < 1 || q > 1.55;
    text(catchBall ? "Recoger" : "Diana", 258, 738, 78, sun);
    text(catchBall ? "La vuelta" : "La ida", 258, 827, 69, edge);
  } else if (stage === 0 || stage === 1) {
    const drop = stage === 1;
    const q = drop ? 0.04 + 0.96 * p : 0.035 + 0.95 * p;
    const h = drop ? 0 : ramp(q, 0.617, 0.705) * (1 - ramp(q, 0.881, 0.998));
    const [u, v] = diagram(437, 1442, 0.565, q, drop, h);
    const a = ramp(p, 0.1, 0.21) * (1 - ramp(p, 0.39, 0.455));
    if (!drop) {
      at(282, 715, 1, -0.068, a, () => text("Lanzar", 0, 0, 92, sun));
      at(289, 728, 1, -0.082, ramp(p, 0.52, 0.62), () => text("Recoger", 0, 0, 89, sun));
      at(u, v, 1, 0, h, () => oval(c, 0, 0, 61 + 6 * sin(8 * t), 61 + 6 * sin(8 * t), null, "#ff815e", 4));
    } else {
      at(244, 747, 1, -0.039, ramp(p, 0.18, 0.39), () => text("Al suelo", 0, 0, 84, sun));
    }
  } else if (stage === 2 || stage === 3) {
    const q = lesson ? 0.04 + 0.96 * ramp(p, 0, 0.81) : stage === 2 ? 0.06 + 0.713 * p : 0.773 + 0.22 * p;
    diagram(264, 1412, 0.525, q, true);
    const count =
      stage === 2 || lesson ? Math.min(10, Math.floor(10 * ramp(p, lesson ? 0.29 : 0.014, 0.85))) : 10;
    at(807, 779, 1, 0, 1, () => {
      text(String(count), 0, 0, 204, edge, "Cond");
      text(count === 1 ? "DIANA" : "DIANAS", 0, 74, 60, edge, "Cond");
      for (let i = 0; i < 10; i++) {
        const f = i < count;
        oval(c, ((i % 5) - 2) * 50, 145 + 51 * Math.floor(i / 5), 18, 18, f ? sun : "#3d4146");
      }
    });
    if (stage === 3) {
      const f = lesson ? ramp(p, 0.6, 0.83) : ramp(p, 0, 0.27);
      at(807, 1229, 0.85 + 0.15 * f + 0.11 * sin(f * Math.PI), 0, f, () => {
        text("0", 0, 0, 207, sun, "Cond");
        text("RECEPCIONES", 0, 70, 53, edge, "Cond");
      });
    }
  } else {
    diagram(459, 1218, 0.432, p, false);
  }
  c.restore();
}
module.exports = { draw };
