"use strict";
// ---------- shapes, materials and parts ----------
// ADD A MATERIAL: add one line to MATS.
// ADD AN OBJECT: add one entry to PARTS. It gets its own button.
// Check your changes with: node tests/data.test.js
const TX = {
  plain: "Solid",
  marble: "Marble",
  wood: "Wood",
  check: "Checker",
  stripes: "Stripes",
  fade: "Fade", // color at the top, color 2 at the bottom
  brick: "Brick",
  tiles: "Tiles",
  rust: "Rust",
  carbon: "Carbon",
  circuit: "Circuit board",
  weave: "Woven cloth",
  denim: "Denim",
  knit: "Knitted",
  granite: "Granite",
  clouds: "Clouds",
  water: "Water",
  fire: "Fire",
  lava: "Lava",
  image: "Custom image",
  ground: "Grass, rock and snow", // by height and slope, with a third color
  own: "From model", // the texture that came with a model
};
// surfaces that look rough without more triangles; see height() in raytracer.js
const BUMPS = {
  none: "None",
  scratches: "Scratches",
  bark: "Bark",
  scales: "Scales",
  folds: "Soft folds",
};
// patterns with threads, which also show through a logo
const CLOTH = ["weave", "denim", "knit"];
// patterns that do not use color 2
const ONE_COLOR = ["plain", "image", "own"];
const TY = {
  sphere: "Sphere",
  box: "Box",
  cyl: "Cylinder",
  cone: "Cone",
  pyr: "Pyramid",
  octa: "Diamond",
  torus: "Ring",
  mesh: "Model",
  fx: "Effect", // see effects.js
  land: "Terrain", // this and the rest: see BUILT in build.js
  tube: "Tube",
  dome: "Half ball",
  rbox: "Round box",
  turn: "Turned shape",
  melt: "Melted shape", // shapes that flow over in each other, see melt.js
  scat: "Scatter", // many copies as one object, see scatter.js
};
// how much see-through materials bend light: 1 = not at all, water 1.33, diamond 2.4
const BEND = 1.35;
// pattern, color, color 2, reflection, transparency, gloss, density, glow, bend, blur, bump
const m = (tex, a, b, refl, glass, gloss, k, glow, bend, blur, bump) => ({
  tex,
  a,
  b,
  refl,
  glass,
  gloss,
  k: k || 1,
  glow: glow || 0,
  bend: bend || BEND,
  blur: blur || 0, // of reflections: 0 is a mirror
  bump: bump || "none",
  rise: 0.5, // how high the bumps are
});
// one matte color for a piece of an object
const paint = (a, glow) => m("plain", a, "#808080", 0.02, 0, 0.2, 1, glow);
const MATS = {
  Chrome: m("plain", "#e6edff", "#808080", 0.86, 0, 1),
  Gold: m("plain", "#ffbd33", "#a06010", 0.38, 0, 0.9),
  Copper: m("plain", "#e0784a", "#70301a", 0.35, 0, 0.9),
  "Brushed steel": m("plain", "#c3cad6", "#808080", 0.7, 0, 0.8, 1, 0, 0, 0.35),
  Glass: m("plain", "#d8f4f4", "#808080", 0.12, 0.85, 1, 1, 0, 1.5),
  Crystal: m("plain", "#eaf6ff", "#808080", 0.2, 0.88, 1.2, 1, 0, 2.2),
  Marble: m("marble", "#eee1dc", "#6e5a68", 0.06, 0, 0.3),
  "Black marble": m("marble", "#23222b", "#cfc6b4", 0.16, 0, 0.6),
  Wood: m("wood", "#b9743a", "#6a3718", 0.04, 0, 0.25),
  Granite: m("granite", "#b9adb4", "#4c4450", 0.05, 0, 0.3),
  Plastic: m("plain", "#d8268a", "#808080", 0.12, 0, 1),
  Checker: m("check", "#f2efe6", "#1b8f8a", 0.1, 0, 0.6),
  Stripes: m("stripes", "#f6d04a", "#1f2a6b", 0.08, 0, 0.6),
  Clouds: m("clouds", "#3f8ed6", "#ffffff", 0.05, 0, 0.2),
  Water: m("water", "#2f9fe6", "#e2fbff", 0.2, 0.4, 1, 1, 0, 1.33),
  Fire: m("fire", "#ffe257", "#ee2a05", 0, 0.15, 0, 1, 0.95),
  Lava: m("lava", "#2a1a1c", "#ff7a14", 0.02, 0, 0.2, 1, 0.9),
  Ice: m("clouds", "#8fd0ee", "#f2fcff", 0.18, 0.4, 1, 1, 0, 1.31),
  Neon: m("plain", "#ff3fc8", "#808080", 0.05, 0, 0.6, 1, 0.85),
  Bark: m("wood", "#8a5a36", "#4a2c18", 0.02, 0, 0.15, 1, 0, 0, 0, "bark"),
  Scales: m("plain", "#2f9d6a", "#808080", 0.12, 0, 0.9, 1, 0, 0, 0, "scales"),
  Brick: m("brick", "#a4492f", "#cfc4b4", 0, 0, 0.1),
  Tiles: m("tiles", "#e4edf0", "#74838a", 0.18, 0, 0.9),
  "Rusty metal": m("rust", "#9a9ca4", "#8a3c16", 0.08, 0, 0.35),
  Carbon: m("carbon", "#565b66", "#0b0c0f", 0.12, 0, 0.9),
  "Circuit board": m("circuit", "#0f5a35", "#e0b34a", 0.06, 0, 0.6),
  Cotton: m("weave", "#ece4d2", "#8d8068", 0, 0, 0.05, 1, 0, 0, 0, "folds"),
  Denim: m("denim", "#2c4674", "#c9d3e2", 0, 0, 0.08, 1, 0, 0, 0, "folds"),
  "Knitted wool": m("knit", "#b8393f", "#4f1218", 0, 0, 0.05),
  Silk: m("plain", "#a8264f", "#808080", 0.12, 0, 0.7, 1, 0, 0, 0.7, "folds"),
  Leaves: m("granite", "#2f8f4a", "#174f33", 0.02, 0, 0.15),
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

// ---------- helpers for the pieces of objects ----------
// outlines for turned shapes, from the bottom: [width, height], see OUTLINES in build.js
const CAPSULE = [[0.6, -1], [0.95, -0.85], [1, -0.6], [1, 0.6], [0.85, 0.85], [0.45, 0.98], [0, 1]],
  FLAME = [[0, -1], [0.75, -0.8], [1, -0.45], [0.8, 0], [0.35, 0.5], [0, 1]];
// A piece of height h that stands on the point p and leans `lean` degrees, toward the right
// when `turn` is 0. A positive curve bends it further down.
function from(type, p, h, [w, d], turn, lean, more) {
  const a = (turn * PI) / 180,
    b = (lean * PI) / 180,
    r = (Si(b) * h) / 2;
  return {
    type,
    at: [p[0] + r * C(a), p[1] + ((C(b) - 1) * h) / 2, p[2] - r * Si(a)],
    size: [w, h, d],
    turn,
    roll: -lean,
    ...more,
  };
}
// a lit window with a frame, in a wall that faces the camera at z
const windowOf = (x, y, z, w, h) => [
  { type: "box", at: [x, y, z], size: [w, h, 0.06], mat: paint("#fbf6ea") },
  { type: "box", at: [x, y + 0.03, z - 0.01], size: [w - 0.06, h - 0.06, 0.06], mat: paint("#ffd76a", 0.9) },
  { type: "box", at: [x, y, z - 0.015], size: [0.025, h, 0.06], mat: paint("#fbf6ea") },
  { type: "box", at: [x, y + h / 2 - 0.012, z - 0.015], size: [w, 0.025, 0.06], mat: paint("#fbf6ea") },
];
// a mushroom at x, z: w wide and h high, with n white spots
function toadstool([x, z], w, h, n) {
  const cap = h * 0.52,
    y = h - cap;
  return [
    { type: "turn", line: [[1, -1], [0.95, -0.75], [0.66, -0.2], [0.6, 0.5], [0.72, 1]], at: [x, 0, z], size: [w * 0.32, y + cap * 0.35, w * 0.32] },
    { type: "torus", at: [x, y * 0.72, z], size: [w * 0.36, h * 0.05, w * 0.36] },
    {
      type: "turn",
      line: [[0.2, -0.62], [0.8, -0.86], [0.96, -1], [1, -0.8], [0.93, -0.2], [0.68, 0.5], [0.35, 0.9], [0, 1]],
      at: [x, y, z],
      size: [w, cap, w],
      mat: m("plain", "#d42f2f", "#808080", 0.06, 0, 0.8),
    },
    // they lie flat on the cap: the top one, and the others in two rings
    ...Array.from({ length: n }, (_, i) => {
      const a = i * 2.4 + 1.2,
        far = i ? (i % 2 ? 0.8 : 0.5) : 0,
        s = w * (i % 2 ? 0.13 : 0.17),
        up = far > 0.7 ? 0.2 : far ? 0.75 : 1;
      return {
        type: "sphere",
        at: [x + (far * w * C(a)) / 2, y + (cap * (1 + up)) / 2 - s * 0.2, z - (far * w * Si(a)) / 2],
        size: [s, s * 0.4, s],
        turn: (a * 180) / PI,
        roll: far > 0.7 ? -52 : far ? -28 : 0,
      };
    }),
  ];
}

// icon:    SVG drawn on a 28 x 28 grid
// small:   true to show the button under Small world instead of Basic
// mat:     material for all pieces, a name in MATS or paint(color, glow)
// air:     true for things that hang around the camera; the button is under Effects
// stretch: true if Height should stretch the middle and keep top and bottom
// wide:    true if Width and Length should be separate even with round pieces
// pieces:  type  a key in TY
//          at    [sideways, underside above the floor, depth]
//          size  [width, height, length]
//          mat, turn, tilt, roll are optional, and so are
//          line, sharp   the outline of a turned shape, and true for hard edges
//          land          { v, n }, the variation and number of hills of a terrain
//          curve         degrees to bend it to the right
const PARTS = {
  Column: {
    icon: '<path d="M7 3h14v3H7zM7 22h14v3H7zM10 6v16M18 6v16M14 6v16"/>',
    mat: "Marble",
    stretch: true,
    pieces: [
      { type: "box", at: [0, 0, 0], size: [1.24, 0.26, 1.24] },
      { type: "cyl", at: [0, 0.26, 0], size: [1.04, 0.14, 1.04] },
      { type: "cyl", at: [0, 0.4, 0], size: [0.8, 3.8, 0.8] },
      { type: "cyl", at: [0, 4.2, 0], size: [1.04, 0.14, 1.04] },
      { type: "box", at: [0, 4.34, 0], size: [1.24, 0.26, 1.24] },
    ],
  },
  Portal: {
    icon: '<path d="M3 4h22v4H3zM6 8v16M10 8v16M18 8v16M22 8v16M4 24h8M16 24h8"/>',
    mat: "Marble",
    stretch: true,
    wide: true,
    pieces: [
      ...[-1.5, 1.5].flatMap((x) => [
        { type: "box", at: [x, 0, 0], size: [1, 0.26, 1] },
        { type: "cyl", at: [x, 0.26, 0], size: [0.64, 3.6, 0.64] },
        { type: "box", at: [x, 3.86, 0], size: [1, 0.26, 1] },
      ]),
      { type: "box", at: [0, 4.12, 0], size: [4.2, 0.6, 1.1] },
    ],
  },
  Room: {
    icon: '<path d="M3 4h22v20H3zM3 4l5 4h12l5-4M8 8v11h12V8M3 24l5-5M25 24l-5-5M12 10h4v5h-4z"/>',
    mat: paint("#e4dac8"),
    wide: true,
    say: "Look in from the open side. For sunlight through the window, set the Direction of the sun to about 20 under World.",
    // open toward the camera, with a window in the back
    pieces: [
      ...[-1, 1].flatMap((q) => [
        { type: "box", at: [q * 4.1, 0, 0], size: [0.2, 3.8, 7] },
        { type: "box", at: [q * 2.7, 0, 3.6], size: [3, 3.8, 0.2] },
      ]),
      { type: "box", at: [0, 0, 3.6], size: [2.4, 1, 0.2] },
      { type: "box", at: [0, 2.8, 3.6], size: [2.4, 1, 0.2] },
      { type: "box", at: [0, 1, 3.6], size: [0.08, 1.8, 0.08], mat: "Wood" },
      { type: "box", at: [0, 1.86, 3.6], size: [2.4, 0.08, 0.08], mat: "Wood" },
      { type: "box", at: [0, 0.96, 3.45], size: [2.7, 0.08, 0.4], mat: "Wood" },
      { type: "box", at: [0, 3.8, 0.1], size: [8.4, 0.2, 7.2], mat: paint("#f2eee6") },
    ],
  },
  Temple: {
    icon: '<path d="M14 3L3 9h22zM3 9h22v3H3zM6 12v10M11 12v10M17 12v10M22 12v10M2 22h24v3H2z"/>',
    mat: "Marble",
    wide: true,
    pieces: [
      { type: "box", at: [0, 0, 0], size: [5.4, 0.25, 4] },
      { type: "box", at: [0, 0.25, 0], size: [5, 0.25, 3.6] },
      ...[-2, -0.67, 0.67, 2].flatMap((x) =>
        [-1.3, 1.3].map((z) => ({
          type: "cyl",
          at: [x, 0.5, z],
          size: [0.5, 2.6, 0.5],
        })),
      ),
      { type: "box", at: [0, 3.1, 0], size: [5, 0.35, 3.6] },
      { type: "pyr", at: [0, 3.45, 0], size: [5.2, 1, 3.8] },
    ],
  },
  Stairs: {
    icon: '<path d="M3 24h22V6h-5v4h-5v5h-5v4H3z"/>',
    mat: "Granite",
    pieces: [0, 1, 2, 3, 4].map((i) => ({
      type: "box",
      at: [0, 0, i * 0.5],
      size: [2.4, 0.3 + i * 0.3, 0.5],
    })),
  },
  Podium: {
    icon: '<ellipse cx="14" cy="8" rx="6" ry="2"/><path d="M8 8v5M20 8v5M5 13h18v5M5 13v5M2 18h24v6H2z"/>',
    mat: "Marble",
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [3.2, 0.24, 3.2] },
      { type: "cyl", at: [0, 0.24, 0], size: [2.5, 0.24, 2.5] },
      { type: "cyl", at: [0, 0.48, 0], size: [1.8, 0.24, 1.8] },
    ],
  },
  Obelisk: {
    icon: '<path d="M14 2l3 4v16h-6V6zM8 22h12v4H8z"/>',
    mat: "Black marble",
    stretch: true,
    pieces: [
      { type: "box", at: [0, 0, 0], size: [1.3, 0.4, 1.3] },
      { type: "box", at: [0, 0.4, 0], size: [0.8, 3.4, 0.8] },
      { type: "pyr", at: [0, 3.8, 0], size: [0.8, 0.7, 0.8], mat: "Gold" },
    ],
  },
  "Floating shapes": {
    air: true,
    icon: '<circle cx="7" cy="8" r="4"/><path d="M20 3l5 9H15zM4 18l5-2 5 2v6l-5 2-5-2zM4 18l5 2 5-2M9 20v6"/><circle cx="21" cy="20" r="3"/>',
    mat: "Chrome",
    pieces: Array.from({ length: 24 }, (_, i) => {
      const a = i * 2.39996,
        d = 0.9 + 0.75 * Math.sqrt(i),
        s = 0.18 + 0.05 * ((i * 7) % 5);
      return {
        type: ["sphere", "cone", "box"][i % 3],
        at: [C(a) * d, 0.5 + ((i * 11) % 24) * 0.17, Si(a) * d],
        size: [s, s, s],
        mat: i % 4 ? "Chrome" : "Gold",
        turn: i * 40,
        tilt: i * 25,
        roll: i * 15,
      };
    }),
  },
  // ---------- small world: little things, also for the background ----------
  House: {
    small: true,
    icon: '<path d="M3 13L14 4l11 9zM6 13v11h16V13M12 24v-7h4v7"/>',
    mat: paint("#f3e6cd"),
    pieces: [
      { type: "box", at: [0, 0, 0], size: [1.62, 0.14, 1.32], mat: "Granite" },
      { type: "box", at: [0, 0.14, 0], size: [1.5, 0.9, 1.2] },
      // a box on its edge makes the wall under the roof
      { type: "box", at: [0, 0.51, 0], size: [1.06, 1.06, 1.18], roll: 45 },
      ...[-1, 1].map((q) => ({
        type: "box",
        at: [q * 0.47, 1.36, 0],
        size: [1.36, 0.09, 1.5],
        mat: m("tiles", "#c4452f", "#7d2519", 0.02, 0, 0.3, 2.4),
        roll: q * -45,
      })),
      { type: "box", at: [0.48, 1.25, 0.25], size: [0.24, 0.72, 0.24], mat: "Brick" },
      { type: "box", at: [0.48, 1.97, 0.25], size: [0.31, 0.06, 0.31], mat: "Granite" },
      { type: "rbox", at: [0, 0.1, -0.6], size: [0.4, 0.68, 0.08], mat: paint("#fbf6ea") },
      { type: "rbox", at: [0, 0.1, -0.62], size: [0.31, 0.62, 0.08], mat: paint("#2f6f6a") },
      { type: "sphere", at: [0.1, 0.37, -0.68], size: [0.05, 0.05, 0.05], mat: "Gold" },
      { type: "box", at: [0, 0, -0.78], size: [0.52, 0.08, 0.28], mat: "Granite" },
      ...[-0.5, 0.5].flatMap((x) => windowOf(x, 0.42, -0.6, 0.32, 0.36)),
      { type: "cyl", at: [0, 1.18, -0.6], size: [0.26, 0.05, 0.26], tilt: 90, mat: paint("#fbf6ea") },
      { type: "cyl", at: [0, 1.18, -0.615], size: [0.19, 0.05, 0.19], tilt: 90, mat: paint("#ffd76a", 0.9) },
      ...[[-0.62, 0.3], [-0.36, 0.22], [0.42, 0.24], [0.66, 0.3]].map(([x, s]) => ({
        type: "sphere",
        at: [x, -0.05, -0.78],
        size: [s, s, s * 0.9],
        mat: "Leaves",
      })),
    ],
  },
  Pine: {
    small: true,
    icon: '<path d="M14 2l6 8h-3l5 7h-3l4 5H5l4-5H6l5-7H8zM12 22h4v4h-4z"/>',
    mat: m("granite", "#2c7d46", "#123f2b", 0.02, 0, 0.15, 1.6),
    pieces: [
      { type: "cone", at: [0, 0, 0], size: [0.3, 1.2, 0.3], mat: "Bark" },
      // branches that hang down a little, smaller toward the top
      ...[0, 1, 2, 3, 4, 5].map((i) => ({
        type: "turn",
        line: [[0.55, -0.72], [1, -1], [0.94, -0.86], [0.55, -0.35], [0.24, 0.35], [0, 1]],
        at: [0, 0.26 + i * 0.27, 0],
        size: [1.26 - i * 0.18, 0.66 - i * 0.03, 1.26 - i * 0.18],
        turn: i * 50,
        tilt: i % 2 ? 3 : -3,
      })),
    ],
  },
  Palm: {
    small: true,
    icon: '<path d="M14 9q-1 9-3 17h4q1-9 0-17M14 9Q8 3 3 10q6-2 11-1M14 9q6-6 11 1-6-2-11-1M14 9Q8 9 7 16q3-5 7-7M14 9q6 0 7 7-3-5-7-7"/>',
    mat: m("stripes", "#3aa352", "#2c8a45", 0.03, 0, 0.35, 3),
    pieces: [
      // rings from old leaves all the way up
      {
        type: "turn",
        line: Array.from({ length: 23 }, (_, i) => [(i % 2 ? 0.86 : 1) * (1 - 0.45 * (i / 22) ** 0.6), i / 11 - 1]),
        sharp: true,
        at: [0, 0, 0],
        size: [0.3, 1.9, 0.3],
        curve: 24,
        mat: m("wood", "#a87848", "#6d4526", 0.02, 0, 0.15),
      },
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
        from("sphere", [0.37, 1.83, 0], 1.15 - 0.12 * (i % 3), [0.04, 0.32], i * 40 + 8, 48 + 14 * (i % 3), { curve: 75 }),
      ),
      ...[0, 1, 2].map((i) => ({
        type: "sphere",
        at: [0.37 + 0.12 * C(i * 2.1), 1.66, 0.12 * Si(i * 2.1)],
        size: [0.17, 0.18, 0.17],
        mat: m("wood", "#6b4526", "#4a2c18", 0.04, 0, 0.4),
      })),
      { type: "sphere", at: [0, -0.16, 0], size: [1.1, 0.26, 0.9], mat: paint("#e6cf98") },
    ],
  },
  Cactus: {
    small: true,
    icon: '<path d="M11 25V6q3-5 6 0v19zM11 18H5v-7h3v4h3M17 15h3v-5h3v8h-6"/>',
    mat: paint("#3f9a55"),
    pieces: [
      // ribs around a darker middle
      { type: "turn", line: CAPSULE, at: [0, 0, 0], size: [0.42, 1.62, 0.42], mat: paint("#2c7440") },
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
        type: "sphere",
        at: [0.15 * C(i * 0.698), -0.16, 0.15 * Si(i * 0.698)],
        size: [0.15, 1.84, 0.15],
      })),
      from("turn", [0.1, 0.62, 0], 0.95, [0.23, 0.23], 0, 80, { line: CAPSULE, curve: -80 }),
      from("turn", [-0.1, 0.42, 0], 0.85, [0.21, 0.21], 180, 80, { line: CAPSULE, curve: -80 }),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        from("sphere", [0, 1.63, 0], 0.24, [0.05, 0.13], i * 60, 58, { mat: paint("#ff5fa2") }),
      ),
      { type: "sphere", at: [0, 1.62, 0], size: [0.11, 0.09, 0.11], mat: paint("#ffd23c") },
      { type: "sphere", at: [0, -0.12, 0], size: [1.5, 0.2, 1.2], mat: paint("#dcb878") },
      { type: "sphere", at: [0.42, -0.02, -0.3], size: [0.24, 0.17, 0.2], mat: "Granite" },
      { type: "sphere", at: [-0.38, -0.02, -0.34], size: [0.15, 0.12, 0.17], mat: "Granite" },
    ],
  },
  Mushroom: {
    small: true,
    icon: '<path d="M3 15Q4 4 14 4t11 11zM11 15v9h6v-9M9 10h2M15 8h2M19 12h2"/>',
    mat: paint("#f7f0e0"),
    pieces: [
      ...toadstool([0, 0], 1.25, 1.12, 8),
      ...toadstool([0.68, -0.22], 0.55, 0.52, 5),
      ...toadstool([-0.6, -0.3], 0.38, 0.34, 4),
      ...[-0.42, -0.3, 0.3, 0.42, 0.95].map((x, i) =>
        from("cone", [x, 0, -0.42 + 0.06 * (i % 3)], 0.3 + 0.05 * (i % 2), [0.05, 0.05], i * 77, 12, { curve: 40, mat: paint("#4f9a45") }),
      ),
    ],
  },
  Mountain: {
    small: true,
    icon: '<path d="M2 24L11 6l5 10 3-5 7 13zM8 12l2 2 2-2 2 2"/>',
    mat: paint("#5f8f56"),
    pieces: [
      // hills around the foot
      ...[[0, 0, 4.6, 0.6], [-1.1, -0.7, 2.2, 0.8], [1.2, -0.6, 2.1, 0.7], [0.1, -1, 2, 0.6]].map(([x, z, w, h]) => ({
        type: "sphere",
        at: [x, -h / 2, z],
        size: [w, h, w * 0.8],
      })),
      // snow at the top, and rough rock below
      ...[
        [0, 0.1, 2.7, 2.7, 12],
        [0.35, 0.25, 2.3, 2.2, 52],
        [1.05, 0, 1.9, 1.6, 30],
        [-1.05, 0.1, 1.9, 1.75, -22],
        [-0.65, -0.5, 1.5, 1.05, 20],
        [0.7, -0.6, 1.4, 0.9, -8],
      ].map(([x, z, w, h, turn]) => ({
        type: "pyr",
        at: [x, 0, z],
        size: [w, h, w * 0.9],
        turn,
        mat: { ...m("fade", "#f8fbff", "#77727f", 0.02, 0, 0.2, 2.6 + (h < 1.5 ? -1.4 : 0)), bump: "bark", rise: 0.6 },
      })),
      ...[[-1.5, -1.25, 0.5], [-1.15, -1.5, 0.36], [1.2, -1.35, 0.46], [1.6, -1.1, 0.36], [0.1, -1.45, 0.4]].map(([x, z, h]) => ({
        type: "cone",
        at: [x, 0.08, z],
        size: [h * 0.6, h, h * 0.6],
        mat: "Leaves",
      })),
    ],
  },
  Volcano: {
    small: true,
    icon: '<path d="M3 25l8-14h6l8 14zM11 11l2 5 2-3 1 4 1-6M14 8V3M10 7L8 4M18 7l2-3"/>',
    mat: "Lava",
    pieces: [
      {
        type: "turn",
        line: [[1, -1], [0.72, -0.66], [0.48, -0.05], [0.33, 0.7], [0.31, 1], [0.25, 0.95], [0.18, 0.55], [0, 0.5]],
        at: [0, 0, 0],
        size: [3, 1.7, 3],
      },
      { type: "cyl", at: [0, 1.36, 0], size: [0.66, 0.1, 0.66], mat: m("fire", "#ffd84a", "#ff5a10", 0, 0, 0, 1, 1) },
      ...[[0, 0, 1.1, 0], [-0.16, 0.05, 0.75, 14], [0.17, -0.04, 0.8, -14]].map(([x, z, h, roll]) => ({
        type: "turn",
        line: FLAME,
        at: [x, 1.4, z],
        size: [0.36, h, 0.36],
        roll,
        mat: "Fire",
      })),
      // smoke that gets wider and lighter
      ...[[0.05, 2.45, 0.3], [0.2, 2.62, 0.38], [0.02, 2.78, 0.42], [0.36, 2.9, 0.5], [0.12, 3.05, 0.48], [0.56, 3.16, 0.56], [0.3, 3.34, 0.52]].map(
        ([x, y, s], i) => ({ type: "sphere", at: [x, y, 0.06 * (i % 2)], size: [s, s * 0.85, s], mat: paint(["#8a8590", "#a09ba6", "#b5b0ba", "#cac6ce"][i >> 1]) }),
      ),
      ...[[-0.5, 2.2, 0.12], [0.62, 2.05, 0.1], [-0.3, 2.55, 0.08], [0.42, 2.4, 0.07]].map(([x, y, s], i) => ({
        type: "octa",
        at: [x, y, -0.1],
        size: [s, s, s],
        turn: i * 40,
        mat: paint("#ff7a1c", 1),
      })),
      ...[[-1.35, -0.7, 0.36], [1.3, -0.85, 0.42], [0.75, -1.35, 0.3], [-0.6, -1.45, 0.26]].map(([x, z, s]) => ({
        type: "sphere",
        at: [x, -0.05, z],
        size: [s, s * 0.7, s * 0.9],
        mat: paint("#3a3034"),
      })),
    ],
  },
  Cloud: {
    small: true,
    icon: '<path d="M7 21q-5-1-4-5t5-3q1-6 7-6 5 0 6 6 5 0 5 4t-4 4z"/>',
    mat: paint("#ffffff", 0.35),
    pieces: [
      // flat below and round above
      ...[
        [0, 0, 1.15, 0.95],
        [-0.62, 0.05, 0.9, 0.62],
        [0.64, 0, 0.95, 0.68],
        [-1.08, 0, 0.62, 0.34],
        [1.12, 0.04, 0.62, 0.36],
        [0.3, -0.34, 0.8, 0.5],
        [-0.34, -0.32, 0.78, 0.46],
        [0.28, 0.36, 0.8, 0.56],
        [-0.3, 0.34, 0.8, 0.6],
      ].map(([x, z, w, h]) => ({ type: "dome", at: [x, 2.6, z], size: [w, h, w * 0.95] })),
      { type: "sphere", at: [0, 2.5, 0], size: [2.3, 0.22, 1.1] },
      { type: "sphere", at: [0.32, 3.12, 0.02], size: [0.62, 0.56, 0.6] },
      { type: "sphere", at: [-0.3, 3.1, 0.05], size: [0.5, 0.44, 0.5] },
    ],
  },
  Campfire: {
    small: true,
    icon: '<path d="M14 3q6 6 5 11t-5 5-5-5q0-3 2-5l2 3q2-4 1-9zM4 21l20 4M24 21L4 25"/>',
    mat: "Fire",
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [1.25, 0.03, 1.25], mat: paint("#2c2523") },
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => [
        from("cyl", [0.5 * C(i * 1.047), 0.05, -0.5 * Si(i * 1.047)], 0.82, [0.14, 0.14], i * 60 + 180, 52, { mat: "Bark" }),
        // the cut end of the log
        from("cyl", [0.51 * C(i * 1.047), 0.04, -0.51 * Si(i * 1.047)], 0.02, [0.12, 0.12], i * 60 + 180, 52, { mat: paint("#d9ab6c") }),
      ]),
      ...Array.from({ length: 11 }, (_, i) => {
        const a = (i * 2 * PI) / 11,
          s = 0.27 + 0.05 * ((i * 7) % 3);
        return { type: "sphere", at: [0.76 * Si(a), -0.03, 0.76 * C(a)], size: [s * 1.15, s * 0.8, s], turn: i * 33, mat: "Granite" };
      }),
      { type: "sphere", at: [0, -0.05, 0], size: [0.6, 0.26, 0.6], mat: m("lava", "#3a1a12", "#ff6a14", 0, 0, 0, 1, 1) },
      { type: "turn", line: FLAME, at: [0, 0.12, 0], size: [0.46, 1.25, 0.46], curve: 10 },
      { type: "turn", line: FLAME, at: [-0.2, 0.12, -0.06], size: [0.32, 0.8, 0.32], roll: 12 },
      { type: "turn", line: FLAME, at: [0.2, 0.12, -0.04], size: [0.32, 0.9, 0.32], roll: -12 },
      { type: "turn", line: FLAME, at: [0.03, 0.12, -0.2], size: [0.26, 0.6, 0.26], tilt: -10 },
    ],
  },
  Lighthouse: {
    small: true,
    icon: '<path d="M10 25l1-14h6l1 14zM9 11h10M11 11V7h6v4M10 7l4-4 4 4M20 8l5-2M20 10l5 2M8 8L3 6M8 10l-5 2M10.500 18h7"/>',
    mat: m("stripes", "#f4efe4", "#c8322b", 0.03, 0, 0.4, 0.7),
    pieces: [
      ...[[0, 0, 1.5, 0.42], [-0.55, -0.2, 0.66, 0.4], [0.55, 0.1, 0.72, 0.46], [0.3, -0.5, 0.6, 0.32], [-0.3, 0.5, 0.7, 0.4], [-0.25, -0.58, 0.42, 0.24]].map(
        ([x, z, w, h], i) => ({ type: "sphere", at: [x, -0.1, z], size: [w, h, w * 0.85], turn: i * 50, mat: "Granite" }),
      ),
      { type: "turn", line: [[1, -1], [0.8, -0.5], [0.68, 0.2], [0.62, 1]], at: [0, 0.18, 0], size: [0.86, 1.86, 0.86] },
      { type: "rbox", at: [0, 0.26, -0.4], size: [0.24, 0.42, 0.1], mat: "Wood" },
      ...[0.95, 1.5].map((y) => ({ type: "rbox", at: [0, y, -0.29], size: [0.12, 0.2, 0.06], mat: paint("#ffd76a", 0.9) })),
      { type: "cone", at: [0, 1.92, 0], size: [0.92, 0.2, 0.92], tilt: 180, mat: paint("#2b2f3a") },
      { type: "cyl", at: [0, 2.08, 0], size: [0.94, 0.06, 0.94], mat: paint("#2b2f3a") },
      ...Array.from({ length: 10 }, (_, i) => ({
        type: "cyl",
        at: [0.43 * C(i * 0.628), 2.14, 0.43 * Si(i * 0.628)],
        size: [0.025, 0.2, 0.025],
        mat: paint("#e8e4da"),
      })),
      { type: "torus", at: [0, 2.32, 0], size: [0.9, 0.03, 0.9], mat: paint("#e8e4da") },
      { type: "cyl", at: [0, 2.14, 0], size: [0.46, 0.4, 0.46], mat: "Glass" },
      { type: "sphere", at: [0, 2.2, 0], size: [0.26, 0.28, 0.26], mat: paint("#ffe27a", 1) },
      { type: "dome", at: [0, 2.54, 0], size: [0.6, 0.3, 0.6], mat: paint("#c8322b") },
      { type: "sphere", at: [0, 2.81, 0], size: [0.1, 0.1, 0.1], mat: "Gold" },
      { type: "cyl", at: [0, 2.88, 0], size: [0.02, 0.24, 0.02], mat: paint("#2b2f3a") },
    ],
  },
  Windmill: {
    small: true,
    icon: '<path d="M10 25l1-12h6l1 12zM14 11L6 3M14 11l8-8M14 11l-8 8M14 11l8 8"/>',
    mat: paint("#f4ead6"),
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [1.12, 0.2, 1.12], mat: "Brick" },
      { type: "turn", line: [[1, -1], [0.82, -0.3], [0.68, 1]], sharp: true, at: [0, 0.2, 0], size: [1, 1.35, 1] },
      { type: "torus", at: [0, 1.52, 0], size: [0.78, 0.08, 0.78], mat: "Wood" },
      { type: "dome", at: [0, 1.56, 0], size: [0.76, 0.42, 0.76], mat: m("tiles", "#2f6f8f", "#1b4258", 0.04, 0, 0.5, 2) },
      { type: "rbox", at: [0, 0.12, -0.46], size: [0.3, 0.52, 0.12], mat: "Wood" },
      ...windowOf(0, 0.85, -0.4, 0.2, 0.24),
      { type: "cyl", at: [0, 1.4, -0.52], size: [0.09, 0.56, 0.09], tilt: 90, mat: "Wood" },
      { type: "sphere", at: [0, 1.59, -0.8], size: [0.18, 0.18, 0.16], mat: "Gold" },
      // each arm is a pole with cloth on one side, held by thin bars
      ...[20, 110, 200, 290].flatMap((r) => {
        const a = (r * PI) / 180,
          on = (up, side, w, h, d, z, mat) => ({
            type: "box",
            at: [-up * Si(a) + side * C(a), 1.68 + up * C(a) + side * Si(a) - h / 2, z],
            size: [w, h, d],
            roll: r,
            mat,
          });
        return [
          on(0.55, 0, 0.05, 1.1, 0.05, -0.74, "Wood"),
          on(0.67, 0.13, 0.22, 0.8, 0.015, -0.72, paint("#fff3dc")),
          on(0.67, 0.245, 0.02, 0.84, 0.03, -0.735, "Wood"),
          ...[0.27, 0.54, 0.8, 1.07].map((u) => on(u, 0.12, 0.26, 0.02, 0.03, -0.737, "Wood")),
        ];
      }),
    ],
  },
  Sailboat: {
    small: true,
    icon: '<path d="M3 20h22l-4 5H7zM14 20V3M12 6v11H5zM16 5v12h7z"/>',
    mat: "Wood",
    pieces: [
      { type: "dome", at: [0, 0, 0], size: [2.2, 0.5, 0.84], tilt: 180 },
      { type: "torus", at: [0, 0.45, 0], size: [2.24, 0.09, 0.88], mat: paint("#f7f0e0") },
      { type: "cyl", at: [0, 0.46, 0], size: [2.1, 0.05, 0.76], mat: m("stripes", "#c99258", "#a8713c", 0.04, 0, 0.3, 4) },
      { type: "rbox", at: [-0.5, 0.48, 0], size: [0.56, 0.26, 0.42], mat: paint("#f7f0e0") },
      ...[-0.62, -0.4].map((x) => ({ type: "cyl", at: [x, 0.55, -0.2], size: [0.11, 0.05, 0.11], tilt: 90, mat: paint("#2f6f8f") })),
      { type: "cyl", at: [0.1, 0.3, 0], size: [0.06, 2.1, 0.06] },
      { type: "cyl", at: [-0.36, 0.42, 0], size: [0.045, 0.95, 0.045], roll: 90 },
      // the wind is in the sails
      { type: "pyr", at: [-0.34, 0.93, 0], size: [0.05, 1.36, 0.84], turn: 90, curve: 16, mat: paint("#fff6e6") },
      { type: "pyr", at: [0.55, 0.62, 0], size: [0.04, 1.3, 0.78], turn: 90, curve: 20, mat: paint("#ff7a4d") },
      { type: "box", at: [-0.03, 2.24, 0], size: [0.24, 0.13, 0.02], mat: paint("#d42f2f") },
      { type: "box", at: [-1.02, 0.12, 0], size: [0.12, 0.36, 0.03] },
      { type: "torus", at: [0.55, 0.26, -0.37], size: [0.2, 0.06, 0.2], tilt: 78, mat: paint("#ff7a4d") },
    ],
  },
  Crystals: {
    small: true,
    icon: '<path d="M14 2l4 6v16h-8V8zM10 14l-5-3-2 5 5 8M18 14l5-4 2 6-5 8M14 2v22"/>',
    mat: "Ice",
    pieces: [
      ...[
        [0, 0, 1.25, 0.36, 0, 3],
        [0.2, 0.02, 0.95, 0.27, 10, 26],
        [-0.2, 0.05, 1, 0.28, 185, 24],
        [0.05, -0.2, 0.75, 0.24, 80, 30],
        [-0.08, 0.2, 0.85, 0.26, 265, 26],
        [0.28, -0.22, 0.5, 0.18, 40, 48],
        [-0.3, -0.2, 0.5, 0.17, 140, 50],
      ].flatMap(([x, z, h, w, turn, lean], i) => {
        const mat = i == 3 || i == 6 ? "Neon" : i % 2 ? m("clouds", "#a78bf0", "#eadcff", 0.18, 0.4, 1, 1, 0.1, 1.31) : "Ice",
          a = from("box", [x, 0.05, z], h, [w, w], turn, lean, { mat }),
          l = (lean * PI) / 180,
          t = (turn * PI) / 180;
        return [a, from("pyr", [x + h * Si(l) * C(t), 0.05 + h * C(l), z - h * Si(l) * Si(t)], w * 1.3, [w, w], turn, lean, { mat })];
      }),
      ...[[0, 0, 1, 0.3], [0.48, -0.1, 0.5, 0.26], [-0.46, 0, 0.54, 0.3], [0.1, -0.44, 0.52, 0.24]].map(([x, z, w, h], i) => ({
        type: "sphere",
        at: [x, -0.06, z],
        size: [w, h, w * 0.8],
        turn: i * 40,
        mat: "Granite",
      })),
    ],
  },
  Waterfall: {
    small: true,
    icon: '<path d="M3 4h8v14H3zM17 4h8v14h-8zM11 6q3-2 6 0M12 8v11M14 7v12M16 8v11M3 23q3-3 6 0t6 0 6 0 4 0"/>',
    mat: { ...MATS.Granite, bump: "bark" },
    pieces: [
      { type: "rbox", at: [0, 0, 0.6], size: [1.3, 1.5, 0.9] },
      { type: "rbox", at: [-0.78, 0, 0.35], size: [0.75, 1.78, 0.95], turn: 12 },
      { type: "rbox", at: [0.8, 0, 0.4], size: [0.72, 1.35, 0.95], turn: -15 },
      { type: "rbox", at: [-1.15, 0, 0.1], size: [0.6, 0.85, 0.7], turn: 30 },
      { type: "rbox", at: [1.14, 0, 0.1], size: [0.56, 0.6, 0.66], turn: -35 },
      // grass on the cliffs
      { type: "sphere", at: [-0.78, 1.68, 0.35], size: [0.82, 0.2, 0.98], turn: 12, mat: "Leaves" },
      { type: "sphere", at: [0.8, 1.25, 0.4], size: [0.78, 0.2, 0.98], turn: -15, mat: "Leaves" },
      { type: "sphere", at: [-1.15, 0.77, 0.1], size: [0.64, 0.16, 0.7], turn: 30, mat: "Leaves" },
      { type: "box", at: [0, 1.46, 0.6], size: [0.7, 0.08, 0.94], mat: "Water" },
      // the water leans out from the edge
      { type: "box", at: [0, 0.02, 0.04], size: [0.7, 1.52, 0.1], tilt: 4, mat: "Water" },
      { type: "cyl", at: [0, 0, -0.55], size: [2.3, 0.12, 1.5], mat: "Water" },
      ...[[-0.28, 0.24], [-0.1, 0.32], [0.12, 0.3], [0.3, 0.22]].map(([x, s], i) => ({
        type: "sphere",
        at: [x, 0.02, -0.1 - 0.05 * (i % 2)],
        size: [s, s * 0.7, s],
        mat: paint("#f4fbff", 0.2),
      })),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = i * 0.36 - 1.44,
          s = 0.32 + 0.07 * ((i * 5) % 3);
        return { type: "sphere", at: [1.16 * Si(a), -0.04, -0.55 - 0.76 * C(a)], size: [s, s * 0.72, s * 0.85], turn: i * 37 };
      }),
      { type: "cone", at: [-0.88, 1.8, 0.45], size: [0.42, 0.5, 0.42], mat: "Leaves" },
      { type: "cone", at: [-0.88, 2.02, 0.45], size: [0.32, 0.45, 0.32], mat: "Leaves" },
      { type: "cone", at: [0.95, 1.38, 0.5], size: [0.32, 0.55, 0.32], mat: "Leaves" },
    ],
  },
};
const build = (n, g) =>
  PARTS[n].pieces.map(({ type, at, size, mat, turn, tilt, roll, line, sharp, land, curve }) =>
    Object.assign(
      O(
        type,
        [at[0], at[1] + size[1] / 2, at[2]],
        size.map((v) => v / 2),
        mat || PARTS[n].mat,
        turn,
        tilt,
      ),
      { rz: roll || 0, g, gn: n },
      line && { turn: { p: line.map((q) => [...q]), smooth: !sharp } },
      land && { land: { ...land } },
      curve && { curve },
    ),
  );
