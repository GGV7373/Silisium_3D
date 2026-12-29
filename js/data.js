"use strict";
// ---------- data ----------
const SKIES = {
  sunset: {
    n: "Sunset",
    r: [
      [-0.05, "#ffb873"],
      [0, "#ffad6b"],
      [0.1, "#f27380"],
      [0.25, "#80459e"],
      [0.5, "#21216b"],
      [1, "#080a33"],
    ],
    amb: [0.34, 0.27, 0.42],
    sun: [1, 0.86, 0.7],
    cloud: "#ffccc7",
    m1: "#b86b8c",
    m2: "#4d2e6b",
  },
  night: {
    n: "Night",
    r: [
      [-0.05, "#2b4a86"],
      [0, "#2a467f"],
      [0.15, "#16255c"],
      [0.5, "#080d30"],
      [1, "#02030f"],
    ],
    amb: [0.26, 0.3, 0.48],
    sun: [0.85, 0.92, 1.1],
    cloud: "#4a5f9c",
    m1: "#223a6e",
    m2: "#0b1538",
  },
  day: {
    n: "Clear day",
    r: [
      [-0.05, "#dff0f7"],
      [0, "#d5ecf6"],
      [0.2, "#8cc6ea"],
      [0.5, "#3f8ed6"],
      [1, "#1c57ad"],
    ],
    amb: [0.4, 0.45, 0.52],
    sun: [0.95, 0.9, 0.8],
    cloud: "#ffffff",
    m1: "#9fc0cc",
    m2: "#5b8191",
  },
  alien: {
    n: "Green moon",
    r: [
      [-0.05, "#d8f2a0"],
      [0, "#c9ec95"],
      [0.12, "#54c2a0"],
      [0.35, "#14657d"],
      [1, "#04182e"],
    ],
    amb: [0.24, 0.38, 0.36],
    sun: [1, 0.96, 0.7],
    cloud: "#e4ffd8",
    m1: "#58a58c",
    m2: "#17506a",
  },
  studio: {
    n: "Black studio",
    r: [
      [-0.05, "#17171c"],
      [0, "#17171c"],
      [0.4, "#060608"],
      [1, "#000000"],
    ],
    amb: [0.26, 0.26, 0.3],
    sun: [1, 1, 1],
    cloud: "#444450",
    m1: "#101014",
    m2: "#08080a",
  },
};
const FL = {
  check: "Checker",
  water: "Water",
  marble: "Marble",
  grid: "Grid",
  plain: "Solid",
  none: "None",
};
const TX = {
  plain: "Solid",
  marble: "Marble",
  wood: "Wood",
  check: "Checker",
  stripes: "Stripes",
  granite: "Granite",
  clouds: "Clouds",
  image: "Custom image",
};
const TY = {
  sphere: "Sphere",
  box: "Box",
  cyl: "Cylinder",
  cone: "Cone",
  pyr: "Pyramid",
  octa: "Diamond",
  torus: "Ring",
  mesh: "Model",
};
const m = (tex, a, b, refl, glass, gloss, k) => ({
  tex,
  a,
  b,
  refl,
  glass,
  gloss,
  k: k || 1,
});
const MATS = {
  Chrome: m("plain", "#e6edff", "#808080", 0.86, 0, 1),
  Gold: m("plain", "#ffbd33", "#a06010", 0.38, 0, 0.9),
  Copper: m("plain", "#e0784a", "#70301a", 0.35, 0, 0.9),
  Glass: m("plain", "#d8f4f4", "#808080", 0.12, 0.85, 1),
  Marble: m("marble", "#eee1dc", "#6e5a68", 0.06, 0, 0.3),
  "Black marble": m("marble", "#23222b", "#cfc6b4", 0.16, 0, 0.6),
  Wood: m("wood", "#b9743a", "#6a3718", 0.04, 0, 0.25),
  Granite: m("granite", "#b9adb4", "#4c4450", 0.05, 0, 0.3),
  Plastic: m("plain", "#d8268a", "#808080", 0.12, 0, 1),
  Checker: m("check", "#f2efe6", "#1b8f8a", 0.1, 0, 0.6),
  Stripes: m("stripes", "#f6d04a", "#1f2a6b", 0.08, 0, 0.6),
  Clouds: m("clouds", "#3f8ed6", "#ffffff", 0.05, 0, 0.2),
};
let nid = 1;
const O = (type, p, s, mat, ry, rx) => ({
  id: nid++,
  type,
  p,
  s,
  ry: ry || 0,
  rx: rx || 0,
  rz: 0,
  mat: Object.assign({}, MATS[mat] || mat),
});
const W0 = (o) =>
  Object.assign(
    {
      sky: "sunset",
      clouds: 0.7,
      stars: true,
      mount: 0.6,
      planet: 0.21,
      paz: 23,
      palt: 17,
      pcol: "#8cd0dc",
      saz: -132,
      salt: 30,
      floor: "check",
      fa: "#ebe0f2",
      fb: "#1a1452",
      frefl: 0.26,
      ft: 1.1,
    },
    o,
  );
const CAM = (o) =>
  Object.assign({ yaw: -1, pitch: 3, dist: 10.4, t: [0, 1.55, 2], fov: 1 }, o);
const col = (x, z) =>
  [
    O("box", [x, 0.15, z], [0.62, 0.15, 0.62], "Marble"),
    O("cyl", [x, 2.3, z], [0.4, 2, 0.4], "Marble"),
    O("box", [x, 4.45, z], [0.6, 0.15, 0.6], "Marble"),
  ].map((o, _, a) =>
    Object.assign(o, { g: Math.round(z * 2) + 1, gn: "Column" }),
  );
const DEMO = {
  "Chrome Ball": () => ({
    name: "chrome-ball",
    w: W0(),
    cam: CAM(),
    o: [
      O("sphere", [-0.3, 1.65, 1.2], [1.35, 1.35, 1.35], "Chrome"),
      O("cyl", [-0.3, 0.15, 1.2], [0.75, 0.15, 0.75], "Marble"),
      ...[1.5, 5, 8.5].flatMap((z) => col(-4.1, z)),
      ...[0.6, 1, 0.8, 1.5, 2.3].map((h, i) =>
        O(
          "box",
          [3.1 + i * 0.85, h / 2, 3.2 + i * 0.2],
          [0.24, h / 2, 0.24],
          "Gold",
          17,
        ),
      ),
      O(
        "octa",
        [1.75, 0.95, -2.2],
        [0.62, 0.68, 0.62],
        m("plain", "#0dbfb8", "#808080", 0.3, 0, 1),
        30,
      ),
      O("sphere", [-2.2, 0.42, -1.5], [0.42, 0.42, 0.42], "Plastic"),
      O("sphere", [-1.25, 0.25, -2.4], [0.25, 0.25, 0.25], "Gold"),
    ],
  }),
  "Glass Island": () => ({
    name: "glass-island",
    w: W0({
      sky: "day",
      floor: "water",
      fa: "#2f86a8",
      fb: "#0c3f63",
      frefl: 0.55,
      planet: 0,
      mount: 0.8,
      stars: false,
    }),
    cam: CAM({ yaw: 14, pitch: 6 }),
    o: [
      O("cyl", [0, 0.1, 2], [3, 0.18, 3], "Granite"),
      O("pyr", [0, 1.58, 2], [1.5, 1.3, 1.5], "Glass", 35),
      O("torus", [-3.6, 1.5, 4], [1.4, 0.35, 1.4], "Copper", 20, 90),
      O("sphere", [2.9, 0.55, -0.6], [0.55, 0.55, 0.55], "Stripes", 20, 20),
      O("cone", [4.4, 1.4, 4], [0.7, 1.4, 0.7], "Checker"),
    ],
  }),
  "Night Office": () => ({
    name: "night-office",
    w: W0({
      sky: "night",
      floor: "grid",
      fa: "#25d0c4",
      fb: "#0a0d24",
      frefl: 0.3,
      planet: 0.13,
      paz: -20,
      palt: 20,
      pcol: "#d8b48c",
      mount: 0.3,
      salt: 42,
    }),
    cam: CAM({ yaw: -16, pitch: 7, dist: 12 }),
    o: [
      ...[1, 1.6, 1.3, 2.2, 3.1].map((h, i) =>
        O(
          "box",
          [-2.6 + i * 1.3, h / 2, 2],
          [0.4, h / 2, 0.4],
          i == 4 ? "Gold" : "Copper",
        ),
      ),
      O("torus", [2.6, 4.2, 2], [0.7, 0.2, 0.7], "Gold", 30, 90),
      O("box", [0, 0.45, -2], [0.45, 0.45, 0.45], "Black marble", 30),
      O("sphere", [-2.6, 0.5, -1.6], [0.5, 0.5, 0.5], "Glass"),
    ],
  }),
  "Empty Scene": () => ({
    name: "my scene",
    w: W0(),
    cam: CAM({ t: [0, 1, 0] }),
    o: [O("sphere", [0, 1, 0], [1, 1, 1], "Chrome")],
  }),
};
let S,
  sel = null,
  tab = "form",
  OUT = { size: "640x480", cols: 256 };
const SIZES = {
  "640x480": "Landscape, 640 × 480",
  "512x512": "Square, 512 × 512",
  "390x844": "Phone, 390 × 844",
  "320x240": "Extra coarse, 320 × 240",
};
const wh = () => OUT.size.split("x").map(Number);
