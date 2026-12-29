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
function drawSquat(c, { pose, phase, plate }) {
  const {
    shoulder: [sx, sy],
    hip: [hx, hy],
    knee: [kx, ky],
    ankle: [ax, ay],
  } = pose;
  const tilt = atan2(sx - hx, hy - sy),
    body = hypot(hx - sx, hy - sy);
  const { bx, by } = pose;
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
  // Resolve elbow in 3D, then project a back-squat grip onto the plane.
  const loose = [];
  function arm(side) {
    const far = side === 1,
      x = sx + side * 35,
      y = sy - side * 5;
    const dx = (bx - sx) / 0.9,
      dy = by - sy,
      dz = side * 116;
    const wx = bx + side * 85,
      wy = by - side * 10.2;
    const a = 160,
      b = 155,
      d = hypot(dx, dy, dz);
    const u = (d * d + a * a - b * b) / (2 * d),
      v = Math.sqrt(Math.max(0, a * a - u * u));
    const hx = dx / d,
      hy = dy / d,
      hz = dz / d;
    const lateral = side * 0.43,
      up = 1,
      rear = -0.31 - 0.86 * tilt;
    const dot = hx * rear + hy * up + hz * lateral;
    const qx = rear - hx * dot,
      qy = up - hy * dot,
      qz = lateral - hz * dot;
    const norm = hypot(qx, qy, qz);
    const ex = hx * u + (qx * v) / norm,
      ey = hy * u + (qy * v) / norm,
      ez = hz * u + (qz * v) / norm;
    const ox = x + 0.9 * ex + 0.435 * ez,
      oy = y + ey - 0.05 * ez;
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
    at(loose[side + 1][0], loose[side + 1][1], -0.119, 1, 1, () => {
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
  plate(c, bx, by, 1, phase);
  arm(1);
  plate(c, bx, by, 0, phase);
  grip(1);
  leg(1);
  oval(hx, hy - 8, 87, 64, edge, tilt);
  oval(hx, hy - 8, 83, 60, gold, tilt);
  leg(-1);
  at(sx, sy, tilt, 1, body / 278, torso);
  at(
    sx + 23 + 73 * sin(tilt),
    sy - 88 * cos(0.85 * tilt),
    -0.06 + 0.42 * tilt + 0.018 * sin(phase * 1.1),
    1,
    1,
    head,
  );
  arm(-1);
  c.save();
  c.translate(bx, by);
  c.rotate(-0.119);
  line(c, -248, 0, -65, 0, edge, 24);
  line(c, -243, 4, -68, 4, seam, 10);
  c.restore();
  grip(-1);
  plate(c, bx, by, -1, phase);
  if (pose.heat) {
    at(hx + 88 * sin(tilt) - 59 * cos(tilt), hy - 88 * cos(tilt) - 59 * sin(tilt), 0, 1, 1, () => {
      c.globalAlpha *= pose.heat;
      const r = 91,
        g = c.createRadialGradient(0, 0, 3, 0, 0, r);
      g.addColorStop(0, "#ffed86ec");
      g.addColorStop(0.16, "#ff8b38f0");
      g.addColorStop(0.37, "#ff3925ce");
      g.addColorStop(0.65, "#ff31216a");
      g.addColorStop(1, "#ff292000");
      oval(0, 0, r, r, g);
      c.rotate(phase * 5);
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

const white = "#f6f7fa",
  off = "#aaafb5",
  steel = "#3c4248";
const { PI, min, max, sqrt } = Math;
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
function disc(c, x, y, w, h, fill, stroke, l = 2) {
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
    disc(c, side * 16, -side * 1, 94, 105, black, white, 4.2);
    disc(c, 0, 0, 94, 105, rim, white, 4.4);
    disc(c, 0, 0, 82, 92, black, "#989fa7", 2);
    disc(c, 0, 0, 74, 84, rim, steel, 4.5);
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
    disc(c, 0, 0, 34, 38, black, white, 3);
    disc(c, 0, 0, 23, 26, metal, off);
    if (side < 0) {
      c.rotate(-0.119);
      c.fillStyle = metal;
      c.fillRect(-47, -21, 47, 42);
      disc(c, -47, 0, 18, 21, "#26282c", white, 3);
      disc(c, -47, 0, 12, 14, sun);
      disc(c, -47, 0, 7, 9, "#171a1d");
    }
  }
  c.restore();
}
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
// Fixed shins and femurs. Solve torso tilt so the bar on the upper back
// travels over the midfoot during the descent and drive.
function squatAt(d) {
  const shank = 0.067 + 0.61 * d + 0.026 * sin(PI * d);
  const thigh = 0.035 + 1.79 * d;
  const hipX = 228 * sin(shank) - 238 * sin(thigh);
  const bx = 25;
  const tilt = Math.asin((bx - hipX) / hypot(321, 43)) + atan2(43, 321);
  const pose = body([shank, thigh, tilt, 0]);
  const by = pose.shoulder[1] - 43 * (cos(tilt) + sin(tilt));
  return { ...pose, bx, by };
}
function figure(c, x, y, k, d, heat, heavy) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const pose = squatAt(d);
  disc(c, 32, 1, 206, 11, "#ffffff14");
  line(c, -328, 1, 380, 1, "#acb0b6", 3);
  const stack = (ctx, bx, by, side, phase) => {
    if (heavy && side) plate(ctx, bx + side * 29, by - side * 3, side, phase);
    plate(ctx, bx, by, side, phase);
  };
  drawSquat(c, { pose: { ...pose, heat }, phase: -pose.by * 0.002, plate: stack });
  c.restore();
}
function score(c, p, stage) {
  const final = stage === 3,
    u = final ? ramp(p, 0, 0.235) : 0;
  const rise = final ? 5 : 5 * ramp(p, 0.1, 0.88);
  const x = 782;
  tag(c, "WOD", x, 610, 91, white, -0.044);
  if (u < 1) {
    c.save();
    c.globalAlpha *= 1 - u;
    tag(c, "5", x, 810, 228, sun, 0, "Cond");
    tag(c, "RONDAS", x, 944, 72, white, 0, "Cond");
    tag(c, "de 10", x, 1037, 76, sun, -0.028);
    c.restore();
  }
  if (u > 0) {
    c.save();
    c.globalAlpha *= u;
    tag(c, "50", x, 835, 238, sun, 0, "Cond");
    tag(c, "SENTADILLAS", x, 981, 65, white, 0, "Cond");
    c.restore();
  }
  const pitch = 83;
  for (let col = 0; col < 10; col++) {
    for (let row = 0; row < 5; row++) {
      const X = 139 + col * pitch,
        Y = 1170 + row * 66;
      const progress = ramp(rise, row + col * 0.068, row + col * 0.068 + 0.388);
      const pulse = final && p > 0.22 ? sin(PI * sat((p - 0.22 - col * 0.038 - row * 0.04) / 0.236)) : 0;
      const r = 22 * progress * (1 + 0.21 * pulse);
      disc(c, X, Y, 22, 22, "#363a3e");
      if (r > 0) disc(c, X, Y, r, r, row % 2 ? white : sun);
    }
  }
}
function levels(c, p, stage) {
  const first = stage === 4,
    z = first ? 1 : 0;
  const left = 268,
    right = 748,
    base = 1300,
    k = 0.585;
  const guide = base + k * squatAt(0.74).hip[1];
  const a = first ? ramp(p, 0.24, 0.55) - ramp(p, 0.87, 0.99) : ramp(p, 0.05, 0.38) - ramp(p, 0.53, 0.88);
  const b = first ? ramp(p, 0.56, 0.81) - ramp(p, 0.89, 1) : a;
  const f = ramp(p, 0.12, 0.34);
  tag(c, first ? "Dos profundidades" : "Misma referencia", 511, 560, 73, sun);
  for (const [x, heavy, d] of [
    [left, true, 0.74 * a],
    [right, false, (0.74 + 0.26 * z) * b],
  ]) {
    const pos = squatAt(d);
    figure(c, x, base, k, d, 0, heavy);
    tag(c, heavy ? "Fuerza" : "WOD", x, 1415, 78, white);
    const xx = x + k * pos.hip[0],
      yy = base + k * pos.hip[1];
    disc(c, xx, yy, 15, 15, black, sun, 5);
    line(c, x - 176, yy, xx - 18, yy, sun, 4);
  }
  c.save();
  c.globalAlpha *= f;
  c.setLineDash([17, 11]);
  line(c, 75, guide, 943, guide, white, 4);
  c.restore();
  if (first && b > 0.77) {
    const y = base + k * squatAt(b).hip[1];
    if (y > guide + 13) {
      line(c, 912, guide, 912, y, sun, 5);
      line(c, 900, y - 16, 912, y, sun, 5);
      line(c, 924, y - 16, 912, y, sun, 5);
    }
  }
}
function draw(c, { stage, p, t, lesson = false }) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  const u = (t / 2.39) % 1,
    d = ramp(u, 0.04, 0.45) - ramp(u, 0.492, 0.91);
  if (lesson && (stage === 4 || stage === 5)) levels(c, p, stage);
  else if (lesson && stage === 1) {
    const d1 = ramp(p, 0.02, 0.22) - ramp(p, 0.23, 0.46);
    figure(c, 264, 1300, 0.595, d1 * 0.74, 0, true);
    const f = ramp(p, 0.35, 0.55);
    c.save();
    c.globalAlpha *= f;
    tag(c, "5 × 10", 751, 635, 119, sun, 0, "Cond");
    figure(c, 744, 1300, 0.595, d, p > 0.73 ? 0.8 : 0, false);
    tag(c, p > 0.73 ? "4.ª ronda" : "WOD", 749, 1415, 73, p > 0.73 ? sun : white);
    c.restore();
    tag(c, "Fuerza", 261, 1415, 74, white);
  } else if (lesson && stage === 3) {
    figure(c, 296, 1064, 0.593, d, 0, false);
    const rise = 3 * ramp(p, 0.02, 0.37) + 2 * ramp(p, 0.59, 0.925),
      n = Math.floor(rise * 10);
    tag(c, n < 30 ? "WOD" : n === 30 ? "3 rondas" : n === 50 ? "5 rondas" : "WOD", 775, 640, 72, white);
    tag(c, String(n), 775, 843, 214, sun, 0, "Cond");
    tag(c, "SENTADILLAS", 775, 991, 61, white, 0, "Cond");
    for (let i = 0; i < 50; i++) {
      const row = Math.floor(i / 10),
        col = i % 10;
      const x = 139 + col * 83,
        y = 1170 + row * 66;
      disc(c, x, y, 22, 22, "#363a3e");
      if (i < n) disc(c, x, y, 22, 22, row >= 3 ? white : sun);
    }
  } else if (stage === 4 || (lesson && stage === 6)) figure(c, 500, 1224, 0.731, d, 0, false);
  else if (stage === 0) {
    figure(c, 499, 1311, 0.823, d, 0.82 + 0.18 * sin(6 * t), false);
    c.save();
    c.globalAlpha *= ramp(p, 0.035, 0.15) * (1 - ramp(p, 0.9, 0.99));
    tag(c, "¿Y en el WOD?", 518, 1415, 90, sun, -0.043);
    line(c, 344, 1465, 721, 1451, sun, 5);
    c.restore();
  } else if (stage === 1 || (lesson && stage === 2)) {
    const load = ramp(p, 0.015, 0.39) - ramp(p, 0.427, 0.875);
    figure(c, 311, 1302, 0.658, lesson ? 0.74 * load : load, 0, true);
    const pulse = sin(PI * sat((p - 0.75) / 0.235));
    tag(c, "Fuerza", 787, 715, 98, white, -0.04);
    tag(c, "1", 778, 926, 287 + 18 * pulse, sun, 0, "Cond");
    tag(c, "REPETICIÓN", 786, 1098, 68, white, 0, "Cond");
    c.save();
    c.globalAlpha *= ramp(p, 0.58, 0.796);
    tag(c, lesson ? "Una bajada y una subida" : "¿Cuánto peso?", 521, 1414, lesson ? 68 : 93, sun, -0.041);
    c.restore();
  } else {
    figure(c, 296, 1064, 0.593, d, 0, false);
    score(c, p, stage);
  }
  c.restore();
}
module.exports = { draw };
