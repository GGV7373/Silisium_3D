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
  granite: "Granite",
  clouds: "Clouds",
  water: "Water",
  fire: "Fire",
  lava: "Lava",
  image: "Custom image",
  own: "From model", // the texture that came with a model
};
// surfaces that look rough without more triangles; see height() in raytracer.js
const BUMPS = {
  none: "None",
  scratches: "Scratches",
  bark: "Bark",
  scales: "Scales",
};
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

// icon:    SVG drawn on a 28 x 28 grid
// small:   true to show the button under Small world instead of Basic
// mat:     material for all pieces, a name in MATS or paint(color, glow)
// air:     true for things that hang around the camera; the button is under Effects
// stretch: true if Height should stretch the middle and keep top and bottom
// wide:    true if Width and Length should be separate even with round pieces
// pieces:  type  a key in TY
//          at    [sideways, underside above the floor, depth]
//          size  [width, height, length]
//          mat, turn, tilt, roll are optional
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
  // ---------- small world: little low-poly things, also for the background ----------
  House: {
    small: true,
    icon: '<path d="M3 13L14 4l11 9zM6 13v11h16V13M12 24v-7h4v7"/>',
    mat: paint("#f0dfc0"),
    pieces: [
      { type: "box", at: [0, 0, 0], size: [1.5, 1, 1.2] },
      { type: "box", at: [0.42, 1.1, 0.15], size: [0.2, 0.65, 0.2], mat: "Granite" },
      { type: "pyr", at: [0, 1, 0], size: [1.9, 0.85, 1.6], mat: paint("#c0402f") },
      { type: "box", at: [0, 0, -0.61], size: [0.3, 0.58, 0.06], mat: "Wood" },
      ...[-0.48, 0.48].map((x) => ({
        type: "box",
        at: [x, 0.4, -0.61],
        size: [0.28, 0.28, 0.06],
        mat: paint("#ffd76a", 0.9),
      })),
    ],
  },
  Pine: {
    small: true,
    icon: '<path d="M14 2l6 8h-3l5 7h-3l4 5H5l4-5H6l5-7H8zM12 22h4v4h-4z"/>',
    mat: "Leaves",
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [0.22, 0.4, 0.22], mat: "Wood" },
      { type: "pyr", at: [0, 0.35, 0], size: [1.2, 0.85, 1.2], turn: 10 },
      { type: "pyr", at: [0, 0.82, 0], size: [0.95, 0.75, 0.95], turn: 45 },
      { type: "pyr", at: [0, 1.25, 0], size: [0.65, 0.7, 0.65], turn: 80 },
    ],
  },
  Palm: {
    small: true,
    icon: '<path d="M14 9q-1 9-3 17h4q1-9 0-17M14 9Q8 3 3 10q6-2 11-1M14 9q6-6 11 1-6-2-11-1M14 9Q8 9 7 16q3-5 7-7M14 9q6 0 7 7-3-5-7-7"/>',
    mat: "Leaves",
    pieces: [
      ...[0, 1, 2, 3].map((i) => ({
        type: "cyl",
        at: [0.03 * i * i, i * 0.45, 0],
        size: [0.24 - i * 0.025, 0.52, 0.24 - i * 0.025],
        mat: "Wood",
        roll: -4 - i * 6,
      })),
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = (i * 2 * PI) / 7;
        return {
          type: "octa",
          at: [0.36 + 0.5 * Si(a), 1.6, 0.5 * C(a)],
          size: [0.36, 0.12, 1.2],
          turn: (i * 360) / 7,
          tilt: 22,
        };
      }),
      { type: "sphere", at: [0.26, 1.58, -0.14], size: [0.18, 0.18, 0.18], mat: "Wood" },
      { type: "sphere", at: [0.46, 1.56, -0.12], size: [0.18, 0.18, 0.18], mat: "Wood" },
    ],
  },
  Cactus: {
    small: true,
    icon: '<path d="M11 25V6q3-5 6 0v19zM11 18H5v-7h3v4h3M17 15h3v-5h3v8h-6"/>',
    mat: paint("#3f9a55"),
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [0.4, 1.4, 0.4] },
      { type: "sphere", at: [0, 1.2, 0], size: [0.4, 0.4, 0.4] },
      ...[
        [-1, 0.55, 0.45],
        [1, 0.8, 0.35],
      ].flatMap(([s, y, h]) => [
        { type: "box", at: [s * 0.3, y, 0], size: [0.5, 0.2, 0.2] },
        { type: "cyl", at: [s * 0.48, y, 0], size: [0.24, h, 0.24] },
        { type: "sphere", at: [s * 0.48, y + h - 0.12, 0], size: [0.24, 0.24, 0.24] },
      ]),
      { type: "octa", at: [0, 1.52, 0], size: [0.28, 0.2, 0.28], mat: paint("#ff5fa2") },
    ],
  },
  Mushroom: {
    small: true,
    icon: '<path d="M3 15Q4 4 14 4t11 11zM11 15v9h6v-9M9 10h2M15 8h2M19 12h2"/>',
    mat: paint("#f4ead6"),
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [0.32, 0.75, 0.32] },
      { type: "sphere", at: [0, 0.5, 0], size: [1.2, 0.7, 1.2], mat: paint("#d42f2f") },
      ...[0, 1, 2, 3, 4].map((i) => {
        const a = (i * 2 * PI) / 5 + PI;
        return {
          type: "sphere",
          at: [0.46 * Si(a), 0.99, 0.46 * C(a)],
          size: [0.2, 0.16, 0.2],
        };
      }),
      { type: "sphere", at: [0, 1.12, 0], size: [0.24, 0.14, 0.24] },
      { type: "cyl", at: [0.62, 0, -0.25], size: [0.14, 0.32, 0.14] },
      { type: "sphere", at: [0.62, 0.22, -0.25], size: [0.5, 0.3, 0.5], mat: paint("#d42f2f") },
    ],
  },
  Mountain: {
    small: true,
    icon: '<path d="M2 24L11 6l5 10 3-5 7 13zM8 12l2 2 2-2 2 2"/>',
    mat: "Granite",
    pieces: [
      [0, 0, 2.6, 2.2, 0],
      [1.2, 0.3, 1.8, 1.4, 25],
      [-1.2, -0.2, 1.6, 1, -20],
    ].flatMap(([x, z, w, h, turn]) => [
      { type: "pyr", at: [x, 0, z], size: [w, h, w], turn },
      {
        type: "pyr",
        at: [x, h * 0.7, z],
        size: [w * 0.33, h * 0.33, w * 0.33],
        turn,
        mat: paint("#f4f8ff"),
      },
    ]),
  },
  Volcano: {
    small: true,
    icon: '<path d="M3 25l8-14h6l8 14zM11 11l2 5 2-3 1 4 1-6M14 8V3M10 7L8 4M18 7l2-3"/>',
    mat: "Lava",
    pieces: [
      { type: "cone", at: [0, 0, 0], size: [2.8, 2, 2.8] },
      { type: "cyl", at: [0, 1.42, 0], size: [0.92, 0.16, 0.92], mat: paint("#2b2326") },
      { type: "cone", at: [0, 1.56, 0], size: [0.72, 0.9, 0.72], mat: "Fire" },
      { type: "octa", at: [0.12, 2.5, 0], size: [0.5, 0.4, 0.5], mat: paint("#8b8590"), turn: 20 },
      { type: "octa", at: [0.4, 2.85, 0.1], size: [0.7, 0.5, 0.7], mat: paint("#a39da8"), turn: 50 },
    ],
  },
  Cloud: {
    small: true,
    icon: '<path d="M7 21q-5-1-4-5t5-3q1-6 7-6 5 0 6 6 5 0 5 4t-4 4z"/>',
    mat: paint("#ffffff", 0.35),
    pieces: [
      { type: "octa", at: [0, 2.6, 0], size: [1.5, 0.95, 1], turn: 10 },
      { type: "octa", at: [-0.62, 2.6, 0.05], size: [1.2, 0.65, 0.9], turn: -15 },
      { type: "octa", at: [0.66, 2.62, 0], size: [1.2, 0.7, 0.9], turn: 25 },
      { type: "octa", at: [0.25, 2.55, -0.25], size: [1.3, 0.55, 0.8], turn: 5 },
    ],
  },
  Campfire: {
    small: true,
    icon: '<path d="M14 3q6 6 5 11t-5 5-5-5q0-3 2-5l2 3q2-4 1-9zM4 21l20 4M24 21L4 25"/>',
    mat: "Fire",
    pieces: [
      ...[0, 1, 2, 3, 4].map((i) => {
        const a = (i * 2 * PI) / 5;
        return {
          type: "cyl",
          at: [-0.22 * Si(a), -0.2, -0.22 * C(a)],
          size: [0.15, 0.8, 0.15],
          mat: "Wood",
          turn: i * 72,
          tilt: 72,
        };
      }),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
        type: "octa",
        at: [0.72 * Si((i * PI) / 4), 0, 0.72 * C((i * PI) / 4)],
        size: [0.34, 0.24, 0.3],
        mat: "Granite",
        turn: i * 33,
      })),
      { type: "cone", at: [0, 0.15, 0], size: [0.5, 1, 0.5] },
      { type: "cone", at: [-0.2, 0.15, -0.1], size: [0.32, 0.62, 0.32], roll: 8 },
      { type: "cone", at: [0.2, 0.15, -0.08], size: [0.32, 0.7, 0.32], roll: -8 },
    ],
  },
  Lighthouse: {
    small: true,
    icon: '<path d="M10 25l1-14h6l1 14zM9 11h10M11 11V7h6v4M10 7l4-4 4 4M20 8l5-2M20 10l5 2M8 8L3 6M8 10l-5 2M10.500 18h7"/>',
    mat: m("stripes", "#f4efe4", "#c8322b", 0.03, 0, 0.4, 0.7),
    pieces: [
      { type: "cyl", at: [0, 0, 0], size: [1.1, 0.25, 1.1], mat: "Granite" },
      { type: "cyl", at: [0, 0.25, 0], size: [0.66, 1.75, 0.66] },
      { type: "cyl", at: [0, 2, 0], size: [0.9, 0.08, 0.9], mat: paint("#2b2f3a") },
      { type: "cyl", at: [0, 2.08, 0], size: [0.44, 0.36, 0.44], mat: paint("#ffe27a", 1) },
      { type: "cone", at: [0, 2.44, 0], size: [0.7, 0.42, 0.7], mat: paint("#c8322b") },
    ],
  },
  Windmill: {
    small: true,
    icon: '<path d="M10 25l1-12h6l1 12zM14 11L6 3M14 11l8-8M14 11l-8 8M14 11l8 8"/>',
    mat: paint("#f4ead6"),
    pieces: [
      { type: "box", at: [0, 0, 0], size: [0.8, 1.5, 0.8] },
      { type: "pyr", at: [0, 1.5, 0], size: [1.05, 0.6, 1.05], mat: paint("#2f6f8f") },
      { type: "box", at: [0, 0, -0.41], size: [0.26, 0.5, 0.05], mat: "Wood" },
      { type: "sphere", at: [0, 1.32, -0.6], size: [0.2, 0.2, 0.3], mat: "Wood" },
      ...[20, 110, 200, 290].map((r) => {
        const a = (r * PI) / 180;
        return {
          type: "box",
          at: [-0.52 * Si(a), 1.42 + 0.52 * C(a) - 0.45, -0.62],
          size: [0.22, 0.9, 0.04],
          mat: paint("#e08a3c"),
          roll: r,
        };
      }),
    ],
  },
  Sailboat: {
    small: true,
    icon: '<path d="M3 20h22l-4 5H7zM14 20V3M12 6v11H5zM16 5v12h7z"/>',
    mat: "Wood",
    pieces: [
      { type: "octa", at: [0, 0, 0], size: [2.1, 0.7, 0.8] },
      { type: "box", at: [0, 0.36, 0], size: [1.1, 0.1, 0.42] },
      { type: "cyl", at: [0, 0.4, 0], size: [0.07, 1.85, 0.07] },
      { type: "pyr", at: [0.36, 0.6, 0], size: [0.78, 1.4, 0.06], mat: paint("#fff6e6") },
      { type: "pyr", at: [-0.34, 0.6, 0], size: [0.6, 1, 0.06], mat: paint("#ff7a4d") },
      { type: "box", at: [0.14, 2.08, 0], size: [0.28, 0.16, 0.03], mat: paint("#d42f2f") },
    ],
  },
  Crystals: {
    small: true,
    icon: '<path d="M14 2l4 6v16h-8V8zM10 14l-5-3-2 5 5 8M18 14l5-4 2 6-5 8M14 2v22"/>',
    mat: "Ice",
    pieces: [
      { type: "octa", at: [0, -0.3, 0], size: [0.6, 2, 0.6], turn: 15 },
      { type: "octa", at: [-0.38, -0.25, 0], size: [0.42, 1.4, 0.42], roll: 24 },
      { type: "octa", at: [0.4, -0.3, 0.05], size: [0.46, 1.5, 0.46], roll: -22, turn: 10 },
      { type: "octa", at: [0.1, -0.2, -0.38], size: [0.32, 0.95, 0.32], tilt: -26, mat: "Neon" },
      { type: "octa", at: [-0.15, -0.25, 0.36], size: [0.36, 1.2, 0.36], tilt: 24 },
    ],
  },
  Waterfall: {
    small: true,
    icon: '<path d="M3 4h8v14H3zM17 4h8v14h-8zM11 6q3-2 6 0M12 8v11M14 7v12M16 8v11M3 23q3-3 6 0t6 0 6 0 4 0"/>',
    mat: "Granite",
    pieces: [
      { type: "box", at: [0, 0, 0.5], size: [1.5, 1.5, 0.7] },
      { type: "box", at: [-0.68, 0, 0.25], size: [0.6, 1.75, 0.8], turn: 12 },
      { type: "box", at: [0.7, 0, 0.28], size: [0.6, 1.15, 0.8], turn: -15 },
      { type: "box", at: [0, 0.05, 0.1], size: [0.72, 1.5, 0.14], mat: "Water" },
      { type: "box", at: [0, 1.5, 0.45], size: [0.72, 0.05, 0.8], mat: "Water" },
      { type: "cyl", at: [0, 0, -0.5], size: [1.9, 0.12, 1.4], mat: "Water" },
      ...[-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((a, i) => ({
        type: "octa",
        at: [0.98 * Si(a), 0, -0.5 - 0.74 * C(a)],
        size: [0.42, 0.3, 0.36],
        turn: i * 37,
      })),
      { type: "pyr", at: [-0.68, 1.72, 0.3], size: [0.4, 0.7, 0.4], mat: "Leaves", turn: 20 },
    ],
  },
};
const build = (n, g) =>
  PARTS[n].pieces.map(({ type, at, size, mat, turn, tilt, roll }) =>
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
    ),
  );
