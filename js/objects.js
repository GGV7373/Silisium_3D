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
// pattern, color, color 2, reflection, transparency, gloss, density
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

// icon:    SVG drawn on a 28 x 28 grid
// mat:     material for all pieces, a name in MATS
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
  Saturn: {
    icon: '<circle cx="14" cy="14" r="7"/><ellipse cx="14" cy="14" rx="13" ry="4" transform="rotate(-20 14 14)"/>',
    mat: "Chrome",
    pieces: [
      { type: "sphere", at: [0, 0.6, 0], size: [1.8, 1.8, 1.8], mat: "Copper" },
      {
        type: "torus",
        at: [0, 1.44, 0],
        size: [3.4, 0.12, 3.4],
        mat: "Gold",
        tilt: -14,
        roll: 16,
      },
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
