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
const straight = { shoulder: [0, 315], hip: [0, 593], knee: [0, 831], ankle: [0, 1059] };
function bodyInk(
  c,
  { pose = straight, highlight = 0, phase = 0, ghost = false, sit = false, raise = 0 } = {},
) {
  const {
    shoulder: [sx, sy],
    hip: [hx, hy],
    knee: [kx, ky],
    ankle: [ax, ay],
  } = pose;
  const bound = (x) => Math.max(0, Math.min(1, x)),
    smooth = (x) => bound(x) ** 2 * (3 - 2 * bound(x));
  const r = sit ? 1 : 0,
    landed = 0;
  const armLen = Math.max(1, hypot(sx, sy)),
    flex = smooth((315 - armLen) / 210);
  const tilt = atan2(sx - hx, hy - sy),
    body = hypot(hx - sx, hy - sy),
    h = bound(highlight);
  const f = 0;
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
    at(x, y, sit ? 0 : foot + 0.82 + 0.46 * raise, back ? 0.93 : 0.98, 1, () => shoe(back));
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
  // Two-link elbow. The pull starts with the elbows out of the picture plane.
  const loose = [];
  function arm(side) {
    const far = side === 1,
      x = sx + side * 30,
      y = sy - side * 7;
    let wx = side * 45,
      wy = side * 6.9;
    const a = 160,
      b = 155,
      d = Math.max(1, armLen),
      u = (d * d + a * a - b * b) / (2 * d),
      v = Math.sqrt(Math.max(0, a * a - u * u)) * smooth((315 - d) / 32);
    const dx = -sx / d,
      dy = -sy / d;
    let ox = sx + u * dx - v * dy + side * (39 + 20 * flex) - f * 29;
    let oy = sy + u * dy + v * dx - side * 5;
    if (sit) {
      const theta = -Math.PI + 0.1 + raise * 3.79;
      const beta = theta - 0.12 - 0.55 * sin(raise * Math.PI);
      ox = x + 160 * cos(beta);
      oy = y + 160 * sin(beta);
      wx = ox + 155 * cos(theta);
      wy = oy + 155 * sin(theta);
    }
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
    if (r >= 0.095 && !ghost) {
      const angle = atan2(wy - oy, wx - ox);
      const curl = smooth((r - 0.026) / 0.15);
      at(wx, wy, angle + 0.04 * side, 0.7 + 0.3 * curl, 1, () => {
        ink(
          "M-3 -17 L15 -23 L31 -24 L55 -20 L60 -16 L62 -9 L69 -6 L71 0 L68 5 L65 6 L63 11 L58 12 L55 17 L44 20 L26 22 L12 18 L-3 17 Z",
          far ? rus : tan,
          3,
        );
        path("M7 15 L17 8 L36 11 L54 10 L58 13 L45 18 L25 20 Z", far ? um : rus);
        path(
          "M3 -13 L15 -20 L28 -19 L45 -14 L50 -7 L34 -11 L20 -10 L25 -6 L63 -5 L66 -1 L29 -1 L21 6 L12 1 Z",
          far ? tan : lit,
        );
        pen("M28 -9 L45 -8 L59 -11 M32 0 L53 1 L66 4 M31 9 L45 10 L58 11", um, 2);
        path(
          "M14 -18 L26 -28 L50 -28 Q55 -26 52 -21 L46 -17 L35 -18 L28 -10 L18 -6 Z",
          far ? tan : lit,
          um,
          2,
        );
        pen("M29 -23 L41 -25 M32 -4 L50 -4", far ? lit : hot, 2.4);
      });
    }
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
    at(loose[side + 1][0], -24 + loose[side + 1][1], 0.157, 1, 1, () => {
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
  function bar() {
    at(0, -24, 0.157, 1, 1, () => {
      const metal = c.createLinearGradient(0, -16, 0, 16);
      for (const [t, col] of [
        [0, "#294155"],
        [0.12, "#d1e5e9"],
        [0.22, "#6b8da1"],
        [0.43, "#3d5264"],
        [0.79, "#0a1421"],
        [0.94, "#435260"],
        [1, "#172032"],
      ])
        metal.addColorStop(t, col);
      ink("M-84 -16 H82 V16 H-84 Z", metal, 4);
      for (let j of [-1, 1]) {
        at(j * 75, 0, 0, 1, 1, () => {
          ink("M-4 -17 H4 V17 H-4 Z", gold, 1.8);
          path("M-3 -15 H3 V2 H-3 Z", sun);
        });
      }
      oval(83, 0, 9, 17, black);
      oval(83, 0, 7, 14, seam);
      oval(84, 0, 5, 11, cloth);
      oval(83, -2, 3, 7, black);
    });
  }
  arm(1);
  leg(1);
  oval(hx, hy - 8, 87, 64, edge, tilt);
  oval(hx, hy - 8, 83, 60, gold, tilt);
  leg(-1);
  at(sx, sy, tilt, 1, body / 278, torso);
  const neck = sit ? tilt : tilt * 0.73;
  const tuck = sit ? 0.03 + 0.22 * sin(raise * Math.PI) : -0.17 + 0.59 * raise;
  at(
    sx + 22 * cos(neck) + 91 * sin(neck),
    sy - 91 * cos(neck) + 22 * sin(neck),
    neck + tuck + 0.02 * sin(phase),
    1,
    1,
    head,
  );
  arm(-1);
  if (!ghost && !sit) {
    bar();
    grip(-1);
    grip(1);
  }
  if (h > 0 && !ghost) {
    at(sx - 28, sy + 6, 0, 1, 1, () => {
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
// Sagittal joint angles. Keep the hands on the bar and the limb lengths
// constant, with the hips travelling back as the legs come up.
const high = [-0.974, 0.04, 2.69, 2.5],
  dead = [0, 0, 0, 0];
const poses = [
  [0, dead],
  [0.14, [0.27, -0.11, -0.39, -0.71]],
  [0.26, dead],
  [0.35, [-0.32, 0.08, 0.56, 0.52]],
  [0.46, [-0.69, 0.2, 1.56, 1.12]],
  [0.55, [-0.96, 0.21, 2.48, 1.97]],
  [0.635, high],
  [0.66, high],
  [0.75, [-0.86, 0.19, 2.04, 1.8]],
  [0.89, [-0.27, 0.05, 0.79, 0.6]],
  [1, dead],
];
function position(q) {
  q = clamp(q);
  const a = poses.findIndex(([k]) => k >= q);
  if (a < 1) return dead;
  const [tb, b] = poses[a - 1],
    [tc, c] = poses[a];
  const before = poses[Math.max(a - 2, 0)][1],
    after = poses[Math.min(a + 1, poses.length - 1)][1];
  const f = (q - tb) / (tc - tb),
    sq = f * f,
    cu = sq * f;
  return b.map((val, i) => {
    const l = before[i],
      m = val,
      n = c[i],
      u = after[i];
    return m === n
      ? m
      : 0.5 * (2 * m + (-l + n) * f + (2 * l - 5 * m + 4 * n - u) * sq + (-l + 3 * m - 3 * n + u) * cu);
  });
}
function chain(q, mode) {
  const angles = position(q);
  if (mode === "knees" || mode === "strict") {
    const a = ramp(q, 0.27, 0.61) * (1 - ramp(q, 0.68, 0.99));
    if (mode === "strict") {
      angles[0] = -0.23 * a;
      angles[1] = 0.055 * a;
    } else {
      angles[0] += (-0.52 - angles[0]) * a;
      angles[1] += (0.095 - angles[1]) * a;
    }
    angles[2] += (2.08 - angles[2]) * a;
    angles[3] += (0.31 - angles[3]) * a;
    if (mode === "strict") {
      angles[2] = 1.84 * a;
      angles[3] = 0.23 * a;
    }
  }
  if (mode === "swing") {
    const swing = sin(q * Math.PI * 2);
    angles[0] = 0.29 * swing;
    angles[1] = -0.125 * swing;
    angles[2] = -0.42 * swing;
    angles[3] = -0.6 * swing;
  }
  let x = 0,
    y = 0;
  const pose = {};
  ["shoulder", "hip", "knee", "ankle"].forEach((key, i) => {
    const theta = angles[i],
      d = [315, 278, 238, 228][i];
    x += d * sin(theta);
    y += d * cos(theta);
    pose[key] = [x, y];
  });
  return pose;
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
  function line(x, y, u, v, col, w = 6) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function dot(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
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
  function rig() {
    const x = -504;
    line(x, -116, x, 1219, "#ced4d9", 10);
    line(x, -28, 3, -28, "#edf0f3", 10);
    line(x + 3, 141, x + 175, -27, "#c9ced4", 4);
    line(x - 21, 1219, x + 21, 1219, "#eceef1", 22);
    for (let i = 0; i < 5; i++) dot(x, 243 + i * 52, 3.8, black);
    line(x, 546, x, 616, sun, 12);
    line(x, 638, x, 651, sun, 12);
    line(-556, 1232, 575, 1232, "#93989b", 3);
  }
  function bar(x, y, s, q, h = 0, show = 1, mode) {
    const pose = chain(q, mode),
      raise = mode ? 0 : ramp(q, 0.38, 0.63) * (1 - ramp(q, 0.67, 0.91));
    at(x, y, s, 0, 1, () => {
      rig();
      at(0, 0, 1, 0, show, () => bodyInk(c, { pose, raise, highlight: h, phase: t }));
      const pulse = mode ? 0 : ramp(q, 0.59, 0.63) * (1 - ramp(q, 0.66, 0.72));
      at(98, -28, 1, 0, pulse, () => {
        for (let i = -1; i < 2; i++) {
          at(0, 0, 1, 0.65 * i, 1, () => line(15, 0, 48, 0, sun, 6));
        }
      });
    });
    return [x + s * (pose.shoulder[0] - 28), y + s * (pose.shoulder[1] + 6)];
  }
  function situp(raise) {
    const a = -1.55 + raise * 2.0;
    const position = {
      shoulder: [278 * sin(a), -278 * cos(a)],
      hip: [0, 0],
      knee: [163, -151],
      ankle: [319, 16],
    };
    at(599, 1196, 0.79, 0, 1, () => {
      line(-674, 77, 466, 77, "#93989b", 4);
      line(-513, 67, 374, 67, "#b4bbc5", 15);
      line(-513, 66, 374, 66, "#34373c", 10);
      c.fillStyle = "#32373c";
      c.strokeStyle = "#e2e4e6";
      c.lineWidth = 3.8;
      c.beginPath();
      c.moveTo(-269, 56);
      c.quadraticCurveTo(-166, -35, -42, 56);
      c.closePath();
      c.fill();
      c.stroke();
      line(-244, 51, -209, 51, sun, 6);
      bodyInk(c, { pose: position, sit: true, raise, phase: t });
    });
  }
  if (stage === 0) {
    const q = 0.25 + 0.75 * ramp(p, -0.04, 0.58) + 0.65 * ramp(p, 0.58, 1);
    const v = q >= 1 ? q - 1 : q;
    const h = ramp(p, 0.23, 0.33) * (1 - ramp(p, 0.4, 0.49)) + ramp(p, 0.69, 0.83);
    const [u, vv] = bar(474, 583, 0.698, v, h);
    const a = ramp(p, 0.173, 0.238) * (1 - ramp(p, 0.344, 0.396)) + ramp(p, 0.853, 0.91);
    at(755, 1286, 1, -0.069, a, () => text("¿Hombro?", 0, 0, 92, sun));
    const ring = (p * 4) % 1;
    at(u, vv, 1, 0, h * (1 - ring), () => {
      c.beginPath();
      c.arc(0, 0, 33 + ring * 61, 0, Math.PI * 2);
      c.strokeStyle = "#ff8045";
      c.lineWidth = 4;
      c.stroke();
    });
  } else if (lesson && stage === 1) {
    const sw = ramp(p, 0.2, 0.36);
    at(24 * (1 - sw), 0, 1, 0, ramp(sw, 0.7, 1), () => bar(747, 667, 0.462, 0));
    const a = 0.5 - 0.5 * cos(4 * Math.PI * p);
    at(524 - 263 * sw, 1199, 0.86 - 0.39 * sw, 0, 1, () => at(-583, -1196, 1, 0, 1, () => situp(a)));
    at(504 - 253 * sw, 754, 0.98 - 0.19 * sw, -0.042, 1, () => text("Sit-up", 0, 0, 95, sun));
    at(262, 1413, 1, -0.027, sw, () => text("En el suelo", 0, 0, 66, edge));
    at(752, 1413, 1, -0.027, sw, () => text("En la barra", 0, 0, 66, edge));
    if (sw > 0.9) line(510, 789, 510, 789 + 411 * ramp(sw, 0.9, 1), "#62666c", 3);
  } else if (lesson && stage === 2) {
    const q = ramp(p, 0.18, 0.54) * 0.64 + 0.36 * ramp(p, 0.66, 0.97);
    const [x, y] = bar(408, 609, 0.635, q, 0, 1, "strict");
    const pulse = 0.5 + 0.5 * sin(t * 4);
    at(754, 714, 1, -0.049, 1, () => {
      text("Sigues", 0, 0, 80, edge);
      text("colgado", 0, 81, 80, sun);
    });
    arrow(692, 850, 647, 893, x + 66, y + 3, ramp(p, 0.02, 0.3));
    at(x, y, 1, 0, 0.7, () => {
      c.beginPath();
      c.arc(0, 0, 42 + pulse * 10, 0, Math.PI * 2);
      c.strokeStyle = sun;
      c.lineWidth = 4;
      c.stroke();
    });
    at(513, 1494, 1, -0.018, ramp(p, 0.38, 0.54), () => text("Aunque subas las rodillas", 0, 0, 64, edge));
  } else if (lesson && (stage === 3 || stage === 4)) {
    const motion = stage === 3,
      left = 270,
      right = 756,
      y = 670,
      scale = 0.425;
    const wave = motion ? ((p / 0.63) * 2) % 1 : (p * 2) % 1;
    const onRight = ramp(p, 0.17, 0.34);
    bar(left, y, scale, motion ? 0 : wave, 0, 1, motion ? undefined : "knees");
    at(0, 0, 1, 0, 0.34 + 0.66 * onRight, () => {
      const full = p > 0.63 && motion;
      bar(
        right,
        y,
        scale,
        full ? ramp(p, 0.63, 0.94) * 0.635 : wave,
        0,
        1,
        motion && !full ? "swing" : undefined,
      );
      if (motion && p < 0.63) {
        arrow(647, 1246, 773, 1310, 887, 1246, ramp(p, 0.19, 0.41));
        arrow(887, 1246, 773, 1310, 647, 1246, ramp(p, 0.4, 0.65));
      }
    });
    at(left, 1420, 1, -0.05, 1, () => text(motion ? "Colgarte" : "Rodillas", 0, 0, 77, edge));
    at(right, 1420, 1, -0.05, 0.34 + 0.66 * onRight, () =>
      text(motion && p < 0.63 ? "Balancearte" : "Pies a barra", 0, 0, 69, sun),
    );
    if (!motion) {
      for (const [x, level] of [
        [left, y + 167],
        [right, y - 12],
      ]) {
        c.save();
        c.setLineDash([14, 12]);
        line(x - 142, level, x + 134, level, "#ffda2999", 4);
        c.restore();
      }
    }
  } else if (lesson && stage === 5) {
    const what = ["Colgarte", "Balancearte", "Subir los pies"];
    const current = Math.min(2, Math.floor(p * 3));
    for (let i = 0; i < 3; i++) {
      const x = 201 + i * 318,
        selected = i === current,
        co = selected ? sun : edge;
      const q = i === 0 ? 0 : i === 1 ? (p * 3.5) % 1 : 0.635 * (0.5 - 0.5 * cos(3.35 * Math.PI * p));
      at(x, 0, 1, 0, selected ? 1 : 0.63, () => {
        text(String(i + 1), 0, 695, 112, co, "Cond");
        bar(0, 814, 0.27, q, 0, 1, i === 1 ? "swing" : undefined);
        text(what[i], 0, 1290, 55, co);
        if (selected) line(-96, 1324, 96, 1317, sun, 5);
      });
    }
  } else if (stage === 1) {
    const a = ramp(p, 0, 0.49) * (1 - ramp(p, 0.56, 0.995));
    situp(a);
    at(255, 670, 1, -0.051, ramp(p, 0, 0.1), () => {
      text("Sit-ups", 0, 0, 103, sun);
      line(-118, 33, 117, 23, sun, 5);
    });
    at(510, 1401, 0.9 + 0.1 * ramp(p, 0.18, 0.3), -0.029, ramp(p, 0.18, 0.3), () =>
      text("WOD adaptado", 0, 0, 77, edge),
    );
  } else if (stage === 2) {
    const a = ramp(p, 0.1, 0.33);
    bar(432, 572, 0.68, 0.018 * sin(3 * t), 0, a);
    at(785, 868, 1, -0.047, ramp(p, 0.2, 0.4), () => text("¿Y aquí?", 0, 0, 83, sun));
    arrow(745, 921, 599, 978, 499, 844, ramp(p, 0.4, 0.73));
  } else if (stage === 3) {
    const q = 0.14 * ramp(p, 0.325, 0.469) + 0.12 * ramp(p, 0.47, 0.609) + 0.39 * ramp(p, 0.627, 0.922);
    const current = p < 0.339 ? 0 : p < 0.635 ? 1 : 2;
    const h =
      0.2 +
      0.8 *
        (ramp(p, 0.082, 0.177) * (1 - ramp(p, 0.303, 0.366)) +
          ramp(p, 0.404, 0.468) * (1 - ramp(p, 0.559, 0.617)) +
          ramp(p, 0.756, 0.871));
    bar(389, 572, 0.595, q, h);
    const what = ["Colgarte", "Balancearte", "Subir los pies"];
    for (let i = 0; i < 3; i++) {
      const selected = i === current,
        passed = i <= current;
      const co = selected ? sun : passed ? edge : "#8a8e97";
      const blink = [0, 0.34, 0.637][i];
      const s = selected ? 1 + 0.07 * sin(Math.PI * clamp((p - blink) / 0.1)) : 1;
      at(800, 751 + 228 * i, s, 0, 1, () => {
        text(String(i + 1), 0, 0, 116, co, "Cond");
        text(what[i], 0, 70, 59, co);
      });
    }
  } else {
    bar(527, 546, 0.518, p, 0);
  }
  c.restore();
}
module.exports = { draw };
