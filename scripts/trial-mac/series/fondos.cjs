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
// A side view, in local units. The wrists are fixed on the lower arcs,
// with a slight offset between the two shoulders to give the rings depth.
function athlete(c, { depth, phase, highlight, top, ghost = false, empty = false, assisted = false }) {
  const pitch = 0.115 + 0.415 * depth;
  const sx = 30 + 116 * depth,
    sy = -313 + 173 * depth;
  const hx = sx - 278 * sin(pitch),
    hy = sy + 278 * cos(pitch);
  const thighAngle = 0.16 + 0.07 * depth;
  let kx = hx + 238 * sin(thighAngle),
    ky = hy + 238 * cos(thighAngle);
  const calf = 1.13 + 0.2 * depth;
  let ax = kx - 228 * sin(calf),
    ay = ky + 228 * cos(calf);
  if (assisted) {
    // Solve the bent knee between the moving hip and a fixed shoe.
    ax = 76;
    ay = 400;
    const dx = ax - hx,
      dy = ay - hy,
      d = hypot(dx, dy);
    const along = (238 ** 2 - 228 ** 2 + d * d) / (2 * d),
      across = Math.sqrt(Math.max(0, 238 ** 2 - along ** 2));
    kx = hx + (along * dx + across * dy) / d;
    ky = hy + (along * dy - across * dx) / d;
  }
  const landed = 0,
    flex = depth,
    tilt = pitch,
    body = 278,
    h = highlight,
    f = 0;
  const bound = (x) => Math.max(0, Math.min(1, x));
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
  if (ghost) c.globalAlpha *= typeof ghost === "number" ? bound(ghost) : 0.25;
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
      x = ax + side * (19 + 15 * landed),
      y = ay - side * 8,
      k = kx + side * 22,
      hip = hy - 7 * side;
    const knee = ky - 7 * side,
      foot = atan2(kx - ax, ay - ky);
    at(x, y, assisted ? 0 : foot + 0.73 - 0.1 * flex, back ? 0.93 : 0.98, 1, () => shoe(back));
    along(k, knee, x, y, 228, back ? 0.93 : 1, () => shin(back));
    along(hx + side * 25, hip, k, knee, 238, back ? 0.93 : 1, () => thigh(back));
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
  const loose = [];
  const wristX = (side) => side * (76 + 6 * sin(phase * 3.4)) + (empty ? -9 * sin(phase * 2.7) : 0);
  const wristY = (side) => -side * 15;
  function arm(side) {
    const far = side === 1,
      x = sx + side * 64,
      y = sy - side * 15;
    const wx = wristX(side),
      wy = wristY(side);
    const a = 160,
      b = 155,
      d = hypot(wx - x, wy - y),
      u = (d * d + a * a - b * b) / (2 * d),
      v = Math.sqrt(Math.max(0, a * a - u * u));
    const dx = (wx - x) / d,
      dy = (wy - y) / d;
    const ox = x + u * dx - v * dy,
      oy = y + u * dy + v * dx;
    loose[side + 1] = [wx, wy];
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
    along(ox, oy, wx, wy, 129, 1, () => {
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
    at(ox, oy, atan2(wy - y, wx - x), 1, 1, () => {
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
  function grip(side) {
    const far = side === 1;
    at(loose[side + 1][0], 24 + loose[side + 1][1], -0.09, 1, -1, () => {
      ink(
        "M-19 27 L-23 14 Q-36 6 -29 -11 L-24 -23 Q-21 -31 -15 -25 Q-7 -32 0 -25 Q10 -29 14 -21 Q23 -26 26 -18 L29 -1 L24 11 L16 29 Z",
        far ? rus : tan,
        4,
      );
      path(
        "M-27 -16 L-22 -23 L-14 -22 L-6 -26 L4 -22 L13 -18 L22 -19 L25 -12 L17 2 L12 8 L10 0 L0 12 L-12 8 L-24 0 Z",
        far ? tan : lit,
      );
      path("M-26 -8 L-21 1 L-8 9 L-1 18 L14 11 L21 6 L17 18 L8 26 L-12 26 L-16 16 L-24 11 Z", far ? um : rus);
      path("M-27 4 Q-23 9 -9 11 L0 15 L-5 20 L-17 17 L-26 10 Z", far ? tan : lit, um, 2);
      pen("M-16 -23 L-15 -12 L-18 -4 M-2 -24 L-2 -8 L-6 0 M13 -19 L10 -7 L6 1 M22 -11 L18 2", um, 2);
      pen("M-24 -17 L-21 -20 M-11 -22 L-6 -23 M3 -20 L9 -19 M16 -17 L20 -15", hot, 3);
      pen("M-22 8 L-11 13 M-6 23 L7 25", rus, 2);
    });
  }
  // The straps are suspended from a narrow steel beam. Two separate
  // layers let the hand pass over the grip and under the strap.
  function rig(side) {
    const x = wristX(side),
      y = wristY(side) + 23;
    const anchor = side * 210;
    const far = side === 1;
    const base = far ? "#888f94" : "#d5d9de";
    const line = (x, y, j, k, v, w) => {
      c.strokeStyle = v;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(j, k);
      c.stroke();
    };
    const rx = empty ? 92 : 86,
      ry = 98;
    const cy = y - ry;
    const btm = cy - ry;
    line(anchor, top + 9, x, btm, base, 19);
    line(anchor, top + 9, x, btm, "#23272d", 14);
    line(anchor + 2, top + 9, x + 2, btm, far ? "#525a63" : "#717983", 3);
    const phi = atan2(anchor - x, btm - top - 9);
    at(anchor, top + 9, phi, 1, 1, () => {
      ink("M-12 -1 L12 -1 L12 30 L-12 30 Z", black, 3.8);
      path("M-12 7 H12 V16 H-12 Z", sun);
      ink("M-13 100 L13 100 L13 137 L-13 137 Z", cloth, 3);
      pen("M-12 108 H12 M-12 126 H12", base, 3);
      pen("M-6 148 H6 M-6 156 H6", sun, 4);
    });
    function arc(v, w, scale = 0, a = 0, b = 2 * Math.PI) {
      c.strokeStyle = v;
      c.lineWidth = w;
      c.beginPath();
      c.ellipse(x, cy, rx + scale, ry + scale, 0, a, b);
      c.stroke();
    }
    arc("#050506", 35);
    arc(far ? "#a0a8ae" : "#f2f5f8", 31);
    arc(far ? "#282c31" : "#3f4246", 25);
    arc(far ? "#6a7176" : "#b9bec3", 16);
    arc(far ? "#d6dbe2" : "#fff", 6, -2, Math.PI * 0.87, Math.PI * 1.41);
    arc(far ? "#d2d7dd" : "#f8f8f8", 5, 0, -1.23, 0.12);
    at(x, btm, phi, 1, 1, () => {
      ink("M-12 -41 Q1 -38 12 -41 L15 6 Q17 22 0 23 Q-17 22 -15 5 Z", black, 2.4);
      path("M-11 -24 H11 V-15 H-11 Z", sun);
      pen("M-9 10 H9 M-10 4 H10", seam, 2);
    });
  }
  pen("M-300 " + (top + 9) + " H300", seam, 12);
  pen("M-300 " + (top + 7) + " H300", edge, 6);
  rig(1);
  if (!empty) {
    arm(1);
    grip(1);
    leg(1);
    oval(hx, hy - 8, 87, 64, edge, tilt);
    oval(hx, hy - 8, 83, 60, gold, tilt);
    leg(-1);
    at(sx, sy, tilt, 1, body / 278, torso);
    at(
      sx + 22 + 78 * sin(tilt),
      sy - 88 * cos(0.6 * tilt),
      -0.035 + 0.63 * tilt + 0.016 * sin(phase * 1.1),
      1,
      1,
      head,
    );
  }
  rig(-1);
  if (!empty) {
    arm(-1);
    grip(-1);
  }
  if (h > 0 && !ghost) {
    at(sx - 64, sy + 15, 0, 1, 1, () => {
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
  function line(x, y, u, v, col, w = 6) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function arrow(x, y, h, k, u, v, a) {
    if (a <= 0) return;
    const b = 1 - a,
      X = b * b * x + 2 * a * b * h + a * a * u,
      Y = b * b * y + 2 * a * b * k + a * a * v,
      J = x * b + h * a,
      K = y * b + k * a;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(J, K, X, Y);
    c.strokeStyle = sun;
    c.lineWidth = 6;
    c.stroke();
    at(X, Y, Math.min(1, 2 * a), atan2(Y - K, X - J), 1, () => {
      line(-23, -11, 0, 0, sun);
      line(-26, 12, 0, 0, sun);
    });
  }
  function bars(x, y, s, depth = 0, highlight = 0, empty = false) {
    at(x, y, s, 0, 1, () => athlete(c, { depth, phase: t, highlight, top: (501 - y) / s, empty }));
  }
  function calendar(progress, opacity, x = 744, y = 952, s = 1) {
    const n = Math.min(14, Math.floor(progress * 14));
    at(x, y, s, 0, opacity, () => {
      text(String(n), 0, -72, 227, sun, "Cond");
      text(n === 1 ? "DÍA" : "DÍAS", 0, 1, 76, edge, "Cond");
      for (let j = 0; j < 14; j++) {
        const a = clamp(14 * progress - j),
          u = ((j % 7) - 3) * 57,
          v = 77 + 60 * Math.floor(j / 7);
        c.beginPath();
        c.roundRect(u - 20, v - 20, 40, 40, 6);
        c.fillStyle = "#33373a";
        c.fill();
        at(u, v, 0.75 + 0.25 * a + 0.2 * sin(a * Math.PI), -0.055, a, () => {
          line(-12, -11, 12, 11, edge, 5.5);
          line(-11, 12, 11, -11, edge, 5.5);
        });
      }
      at(0, 253, 1, -0.052, 1, () => text("Sin fondos", 0, 0, 76, sun));
    });
  }
  function support(x, y, s, d, force = 0) {
    const floor = y + s * 462;
    line(x - 199 * s, floor, x + 342 * s, floor, "#989fa5", 3);
    line(x + 23 * s, floor, x + 201 * s, floor, sun, 6);
    at(x, y, s, 0, 1, () =>
      athlete(c, { depth: d, phase: t, highlight: 0, assisted: true, top: (501 - y) / s }),
    );
    if (force) {
      const X = x + 251 * s;
      arrow(X, floor - 16, X, floor - 84 * s, X, floor - (118 + 103 * force) * s, 1);
    }
  }
  function title(msg, x, y, color = sun, sz = 77) {
    at(x, y, 1, -0.047, 1, () => text(msg, 0, 0, sz, color));
  }
  function depthGuide(x, y, s, d) {
    const a = y - 313 * s,
      b = a + 173 * s;
    line(x, a, x, b, "#697078", 6);
    line(x - 19, a, x + 19, a, edge, 5);
    line(x - 19, b, x + 19, b, edge, 5);
    line(x, a, x, a + 173 * d * s, sun, 8);
    c.beginPath();
    c.arc(x, a + 173 * d * s, 13, 0, Math.PI * 2);
    c.fillStyle = sun;
    c.fill();
  }
  if (stage === 0) {
    const swap = ramp(p, 0.51, 0.65),
      d = 0.23 + 0.77 * ramp(p, 0, 0.29) - ramp(p, 0.33, 0.62);
    const x = 380 - 66 * swap,
      y = 989 - 15 * swap,
      s = 0.905 - 0.114 * swap;
    bars(x, y, s, d, ramp(p, 0.02, 0.22) * (1 - ramp(p, 0.36, 0.56)));
    const a = 1 - ramp(p, 0.39, 0.5);
    at(785, 723, 0.93 + 0.07 * ramp(p, 0, 0.12), -0.072, a, () => text("¿Dolor?", 0, 0, 94, sun));
    at(0, 0, 1, 0, a, () =>
      arrow(
        744,
        771,
        796,
        1023,
        x + (30 + 116 * d - 64 + 64) * s,
        y + (-313 + 173 * d + 62) * s,
        ramp(p, 0.015, 0.15),
      ),
    );
    calendar(ramp(p, 0.52, 0.946), swap, 760 + 34 * (1 - swap), 952, 0.99);
  } else if (lesson && stage === 1) {
    bars(299, 1034, 0.8, 0, 0, true);
    calendar(ramp(p, 0.02, 0.56), 1, 760, 952, 0.99);
    const q = ramp(p, 0.49, 0.68);
    at(294, 1184, 0.75 + 0.25 * q + 0.12 * sin(Math.PI * q), -0.06, q, () => {
      text("Sin dolor", 0, 0, 77, edge);
      line(-125, 29, 116, 29, sun, 6);
    });
  } else if (lesson && stage === 2) {
    const d = 0.94 * ramp(p, 0.24, 0.49) * (1 - ramp(p, 0.74, 0.98));
    bars(269, 985, 0.737, 0.012 + 0.008 * sin(t * 3));
    bars(752, 985, 0.737, d);
    title("Apoyo", 265, 1434, edge);
    title("Bajada", 745, 1434);
    depthGuide(552, 985, 0.737, d);
  } else if (lesson && stage === 3) {
    const d = 0.62 * (0.5 - 0.5 * cos(4 * Math.PI * p));
    support(364, 970, 0.863, d, 0.42 + d * 0.57);
    title("Anillas", 780, 703, edge, 75);
    title("bajas", 780, 784, sun, 77);
    arrow(762, 826, 739, 980, 503, 997, ramp(p, 0.08, 0.28));
    at(746, 1265, 1, -0.05, ramp(p, 0.34, 0.52), () => {
      text("Ayuda de", 0, 0, 66, edge);
      text("los pies", 0, 70, 71, sun);
    });
  } else if (lesson && stage === 4) {
    const swing = 0.5 - 0.5 * cos(4 * Math.PI * p),
      deep = ramp(p, 0.425, 0.55);
    const d = (0.34 + 0.31 * deep) * swing;
    support(325, 972, 0.856, d, 0.65);
    depthGuide(591, 972, 0.856, d);
    title(deep < 0.5 ? "Menos" : "Más", 793, 773, edge, 76);
    title("recorrido", 793, 854, sun, 75);
    title("Misma ayuda", 722, 1316, edge, 67);
  } else if (lesson && stage === 5) {
    const d = 0.73 * (0.5 - 0.5 * cos(4 * Math.PI * p));
    const a = ramp(p, 0.41, 0.62);
    support(342, 975, 0.85, d, 0.66);
    depthGuide(604, 975, 0.85, d);
    title("¿Cuánto", 795, 758, a > 0.5 ? sun : edge, 71);
    title("bajas?", 795, 835, a > 0.5 ? sun : edge, 73);
    title("¿Cuánto", 761, 1226, a > 0.5 ? edge : sun, 71);
    title("te ayudas?", 761, 1304, a > 0.5 ? edge : sun, 73);
  } else if (stage === 1) {
    bars(299, 1034, 0.8, 0, 0, true);
    calendar(1, 1, 760, 952, 0.99);
    const q = ramp(p, 0.2, 0.6);
    at(294, 1184, 0.75 + 0.25 * q + 0.12 * sin(Math.PI * q), -0.06, q, () => {
      text("Sin dolor", 0, 0, 77, edge);
      line(-125, 29, 116, 29, sun, 6);
    });
  } else if (stage === 2) {
    const q = ramp(p, 0, 0.45);
    calendar(1, 1 - q, 760 + 80 * q, 952, 0.99 - 0.18 * q);
    bars(299 + 224 * q, 1034 - 30 * q, 0.8 + 0.405 * q, 0, 0, true);
    const a = ramp(p, 0.19, 0.56);
    at(523, 1298, 0.7 + 0.3 * a + 0.1 * sin(a * Math.PI), -0.035, a, () => text("¿Y ahora?", 0, 0, 109, sun));
  } else if (stage === 3) {
    const d = 0.04 + 0.026 * sin(4 * t) + 0.06 * (1 - ramp(p, 0, 0.28));
    bars(639, 1020, 0.98, d);
    const q = ramp(p, 0.05, 0.22);
    at(286, 756, 0.9 + 0.1 * q, -0.065, q, () => text("En apoyo", 0, 0, 75, sun));
    arrow(283, 802, 292, 1047, 502, 1059, ramp(p, 0.19, 0.42));
    const a = ramp(p, 0.37, 0.59);
    at(264, 1210, 0.84 + 0.16 * a, -0.05, a, () => text("¿Molesta?", 0, 0, 78, edge));
  } else {
    const d = 0.03 + 0.9 * (0.5 - 0.5 * cos(2 * Math.PI * p));
    bars(527, 849, 0.642, d);
  }
  c.restore();
}
module.exports = { draw };
