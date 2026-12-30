"use strict";
// ---------- the library: patterns, shapes, materials, objects and worlds ----------
// They are in data/library.json, which Rust reads too. How to add one is in docs/developers.md
const {
  patterns: TX,
  bumps: BUMPS,
  cloth: CLOTH, // patterns with threads, which also show through a logo
  oneColor: ONE_COLOR, // patterns that do not use color 2
  shapes: TY,
  // for turned shapes, from the bottom: [distance from the middle, height]. Hollow ones go up on
  // the outside and down on the inside. `h` is the height compared to the width
  outlines: OUTLINES,
  objects: PARTS,
  skies: SKIES,
  floors: FL,
  floorColors: FLOOR0, // set when one of these floors is chosen
  worlds: WORLDS,
} = LIBRARY;
// what a material does not say is as in the standard one
const fullMat = (q) => ({ ...LIBRARY.material, ...q }),
  MATS = Object.fromEntries(Object.entries(LIBRARY.materials).map(([n, q]) => [n, fullMat(q)])),
  BEND = LIBRARY.material.bend, // how much see-through materials bend light
  // one matte color
  paint = (a, glow = 0) => fullMat({ a, glow }),
  // every world setting, with its standard value
  W0 = (o) => ({ ...LIBRARY.world, ...o });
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
// the shapes of the object n, as group g
const build = (n, g) =>
  PARTS[n].pieces.map(({ type, at, size, mat = PARTS[n].mat, turn, tilt, roll, line, sharp, land, curve }) =>
    Object.assign(
      O(type, [at[0], at[1] + size[1] / 2, at[2]], size.map((v) => v / 2), MATS[mat] || fullMat(mat), turn, tilt),
      { rz: roll || 0, g, gn: n },
      line && { turn: { p: line.map((q) => [...q]), smooth: !sharp } },
      land && { land: { ...land } },
      curve && { curve },
    ),
  );

// ---------- ready-made scenes and image settings ----------
// lens: how blurry things out of focus are, 0 = everything is sharp.
// focus: distance to what is sharp, 0 = the point the camera is aimed at.
const CAM = (o) =>
  Object.assign({ yaw: -1, pitch: 3, dist: 10.4, t: [0, 1.55, 2], fov: 1, lens: 0, focus: 0 }, o);
const col = (x, z) =>
  [
    O("box", [x, 0.15, z], [0.62, 0.15, 0.62], "Marble"),
    O("cyl", [x, 2.3, z], [0.4, 2, 0.4], "Marble"),
    O("box", [x, 4.45, z], [0.6, 0.15, 0.6], "Marble"),
  ].map((o, _, a) =>
    Object.assign(o, { g: Math.round(z * 2) + 1, gn: "Column" }),
  );
// an effect at p. s and f can change its size and settings
const fx = (k, p, s, f) => {
  const o = fxObj(k);
  o.p = p;
  if (s) o.s = s;
  Object.assign(o.fx, f);
  return o;
};
// a ready-made object at x, z, as group g: k times as large, turned, and lifted to y
const stand = (n, g, x, z, k = 1, turn = 0, y = 0) => {
  const a = (turn * PI) / 180;
  return build(n, g).map((o) => {
    const [u, v, w] = o.p;
    o.p = [x + (u * C(a) + w * Si(a)) * k, y + v * k, z + (w * C(a) - u * Si(a)) * k];
    o.s = o.s.map((v) => v * k);
    o.ry += turn;
    return o;
  });
};
// a turned shape with an outline of its own
const shaped = (p, c, s, mat) => ({ ...O("turn", c, s, mat), turn: { p, smooth: true } });
// ADD A READY-MADE SCENE: add one entry here. It gets its own button.
// O(type, [x, y, z] of the center, [half width, half height, half length], material, turn, tilt)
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
        fullMat({ a: "#0dbfb8", refl: 0.3, gloss: 1 }),
        30,
      ),
      O("sphere", [-2.2, 0.42, -1.5], [0.42, 0.42, 0.42], "Plastic"),
      O("sphere", [-1.25, 0.25, -2.4], [0.25, 0.25, 0.25], "Gold"),
    ],
  }),
  "Glass Island": () => ({
    name: "glass-island",
    w: W0(WORLDS["Tropical Sea"]),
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
    w: W0(WORLDS["Night Grid"]),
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
  "Sunny Room": () => ({
    name: "sunny-room",
    w: W0({ ...WORLDS["Tropical Sea"], floor: "check", fa: "#d8b98a", fb: "#7c4f2c", frefl: 0.18, ft: 0.8, saz: 14, salt: 27 }),
    cam: CAM({ yaw: 4, pitch: 5, dist: 8, t: [0, 1.8, 0.5] }),
    o: [
      ...build("Room", 1),
      { ...O("sphere", [0, 3.3, 0], [0.22, 0.22, 0.22], paint("#ffe2b0", 1)), light: 1.6 },
      O("sphere", [1.9, 0.8, 0.8], [0.8, 0.8, 0.8], "Chrome"),
      O("cyl", [-1.9, 0.5, 0.9], [0.9, 0.5, 0.9], "Marble"),
      O("turn", [-1.9, 1.6, 0.9], [0.4, 0.6, 0.4], "Tiles"),
      O("rbox", [1.1, 0.3, -1.4], [0.5, 0.3, 0.5], "Plastic", 30),
    ],
  }),
  "Volcano Storm": () => ({
    name: "volcano-storm",
    w: W0({ ...WORLDS["Night Grid"], floor: "water", fa: "#1c4f7a", fb: "#0a1836" }),
    cam: CAM({ yaw: -4, pitch: 5, dist: 11 }),
    o: [
      O("sphere", [2.4, 1, 0], [1, 1, 1], "Chrome"),
      ...stand("Volcano", 1, -1.8, 3),
      ...stand("Palm", 2, -3.7, -0.4),
      ...stand("Campfire", 3, 0.1, -1.6),
      fx("smoke", [-1.4, 4, 3], [0.9, 1.9, 0.9]),
      fx("sparks", [-1.8, 2.7, 3], [1.3, 1, 1.3]),
      fx("lightning", [3.6, 3.4, 7], [1.3, 3.4, 1.3]),
      fx("fog", [0, 0.4, 5], null, { s: 0.7 }),
      fx("sparks", [0.1, 1.3, -1.6], [0.5, 0.7, 0.5], { v: 4, n: 0.5 }),
    ],
  }),
  "Sunset Harbor": () => ({
    name: "sunset-harbor",
    w: W0({ ...WORLDS.Lagoon, sky: "sunset", fa: "#e8c49a", fb: "#1f7f94", mount: 0.8, stars: true, clouds: 0.8, saz: -60, salt: 24, soft: 0.3 }),
    cam: CAM({ yaw: 8, pitch: 7, dist: 11.5, t: [0, 1.5, 1.5] }),
    o: [
      O("sphere", [2.9, -0.35, 4], [3.2, 0.8, 2.2], paint("#d9bd86")),
      ...stand("Lighthouse", 1, 3.4, 4.2, 1.55, 0, 0.25),
      ...stand("House", 2, 1.5, 3.9, 0.85, 25, 0.35),
      ...stand("Palm", 3, 4.9, 3.1, 1.1, 0, 0.2),
      ...stand("Palm", 4, 0.4, 4.6, 0.95, 150, 0.2),
      ...stand("Sailboat", 5, -2.6, 0.6, 1.35, -20, -0.15),
      ...stand("Sailboat", 6, -5.6, 8, 1.1, 15, -0.12),
      ...stand("Sailboat", 7, -0.4, 13, 1.1, 160, -0.12),
      // a jetty
      O("box", [1.1, 0.34, 0.9], [0.45, 0.05, 1.7], "Wood", 8),
      ...[-0.6, 0.5, 1.6].flatMap((z) => [-0.4, 0.4].map((x) => O("cyl", [1.1 + x + (z - 0.9) * 0.14, 0, z], [0.07, 0.55, 0.07], "Bark"))),
      { ...O("sphere", [1.23, 0.72, -0.62], [0.13, 0.16, 0.13], paint("#ffc46b", 1)), light: 0.8 },
    ],
  }),
  "Neon Rain": () => {
    const glow = (c) => ({ ...MATS.Neon, a: c, glow: 1 }),
      wall = fullMat({ a: "#262a3c", refl: 0.08, gloss: 0.5 }),
      // a tower with lit windows on the side toward the street
      tower = (x, z, w, h, c, g) => {
        const q = Math.sign(x);
        return [
          O("box", [x, h / 2, z], [w, h / 2, 1.3], wall),
          ...Array.from({ length: Math.floor(h / 0.8) * 3 }, (_, i) => i)
            .filter((i) => (i * 7 + g * 3) % 5 < 3)
            .map((i) =>
              O("box", [x - q * w, 0.9 + ((i / 3) | 0) * 0.8, z - 0.8 + (i % 3) * 0.8], [0.03, 0.22, 0.24], paint((i + g) % 4 ? "#ffd890" : "#8fd8ff", 0.9)),
            ),
          // and toward the camera
          ...Array.from({ length: Math.floor(h / 0.8) * 3 }, (_, i) => i)
            .filter((i) => (i * 3 + g) % 7 < 3)
            .map((i) => O("box", [x + (((i % 3) - 1) * w) / 1.6, 0.9 + ((i / 3) | 0) * 0.8, z - 1.3], [0.24, 0.22, 0.03], paint((i + g) % 3 ? "#ffd890" : "#ff9ad0", 0.9))),
          O("box", [x - q * (w + 0.06), h * 0.55, z - 1.32], [0.05, h * 0.3, 0.05], glow(c)),
        ].map((o) => Object.assign(o, { g, gn: "Tower" }));
      };
    return {
      name: "neon-rain",
      w: W0({ ...WORLDS["Neon Street"], haze: 0.8 }),
      cam: CAM({ yaw: 0, pitch: 3, dist: 9, t: [0, 1.9, 1] }),
      o: [
        ...tower(-5, 2, 1.6, 6, "#ff2fa0", 1),
        ...tower(-5.2, 5.4, 1.6, 8, "#25e0ff", 2),
        ...tower(-5, 8.8, 1.6, 6.5, "#ffb020", 3),
        ...tower(-5.2, 12, 1.6, 10, "#b04cff", 4),
        ...tower(5.2, 2.2, 1.6, 7, "#25e0ff", 5),
        ...tower(5, 5.6, 1.6, 5.5, "#ff2fa0", 6),
        ...tower(5.2, 9, 1.6, 9, "#7dff5a", 7),
        ...tower(5, 12, 1.6, 7, "#ff5a3c", 8),
        O("sphere", [0, 1.75, 1.6], [1, 1, 1], "Chrome"),
        { ...O("tube", [0, 1.75, 1.6], [1.5, 0.05, 1.5], glow("#ff2fa0"), 35, 70), edge: 0.05, light: 1.2 },
        { ...O("tube", [0, 1.75, 1.6], [1.68, 0.05, 1.68], glow("#25e0ff"), -40, 110), edge: 0.05, light: 1.2 },
        O("cone", [0, 0.4, 1.6], [0.7, 0.4, 0.7], "Black marble"),
        fx("rain", [0, 3.5, 3]),
        fx("fog", [0, 0.4, 9], null, { s: 0.6 }),
      ],
    };
  },
  "Northern Lights": () => ({
    name: "northern-lights",
    w: W0({ ...WORLDS["Winter Night"], planet: 0, clouds: 0, soft: 0.3 }),
    cam: CAM({ yaw: 3, pitch: 1, dist: 11, t: [0, 2.4, 1] }),
    o: [
      fx("aurora", [0, 9, 24], [22, 8, 8], { a: "#4dffa6", b: "#8f5cff", s: 1.4 }),
      ...stand("House", 1, 1.6, 2.6, 1.35, 20),
      { ...O("sphere", [1.2, 0.75, 0.6], [0.1, 0.13, 0.1], paint("#ffcf7a", 1)), light: 0.5 },
      ...[[-5.4, 4.5, 1.7], [-3.9, 6.5, 1.5], [-6.6, 2, 1.4], [4.4, 5, 1.9], [6, 3.2, 1.5], [7.4, 6, 2], [-1.6, 9, 1.4], [3, 9.5, 1.6]].flatMap(([x, z, k], i) =>
        stand("Pine", 2 + i, x, z, k, i * 50),
      ),
      // a snowman
      ...[
        O("sphere", [-2, 0.55, 0], [0.66, 0.6, 0.66], paint("#f4f8ff")),
        O("sphere", [-2, 1.38, 0], [0.46, 0.44, 0.46], paint("#f4f8ff")),
        O("sphere", [-2, 2.02, 0], [0.33, 0.32, 0.33], paint("#f4f8ff")),
        O("cone", [-2, 2, -0.48], [0.07, 0.22, 0.07], paint("#ff8a2a"), 0, -90),
        ...[-0.12, 0.12].map((x) => O("sphere", [-2 + x, 2.11, -0.29], [0.04, 0.04, 0.04], paint("#15151c"))),
        ...[1.55, 1.3].map((y) => O("sphere", [-2, y, -0.45], [0.045, 0.045, 0.045], paint("#15151c"))),
        O("torus", [-2, 1.76, 0], [0.4, 0.1, 0.4], paint("#d42f2f")),
        O("cyl", [-2, 2.3, 0], [0.4, 0.03, 0.4], paint("#1b1b24")),
        O("cyl", [-2, 2.5, 0], [0.26, 0.2, 0.26], paint("#1b1b24")),
      ].map((o) => Object.assign(o, { g: 20, gn: "Snowman" })),
      fx("snow", [0, 3.5, 3], null, { n: 0.5 }),
    ],
  }),
  "Mars Launch": () => ({
    name: "mars-launch",
    w: W0({ ...WORLDS.Mars, soft: 0.3 }),
    cam: CAM({ yaw: -6, pitch: 0, dist: 13, t: [0, 3.1, 2] }),
    o: [
      ...[
        shaped([[0.55, -1], [0.8, -0.8], [1, -0.3], [1, 0.2], [0.75, 0.65], [0.35, 0.92], [0, 1]], [0, 4.6, 2], [0.75, 2.1, 0.75], "Chrome"),
        O("torus", [0, 4.05, 2], [0.8, 0.07, 0.8], paint("#d42f2f")),
        O("cyl", [0, 5.15, 1.36], [0.24, 0.1, 0.24], "Gold", 0, 90),
        O("cyl", [0, 5.15, 1.33], [0.17, 0.1, 0.17], paint("#8fe8ff", 0.6), 0, 90),
        ...[45, 165, 285].map((r) => O("rbox", [Si((r * PI) / 180) * 0.85, 2.9, 2 + C((r * PI) / 180) * 0.85], [0.06, 0.75, 0.42], paint("#d42f2f"), r)),
        shaped([[1, -1], [0.6, 0.2], [0.5, 1]], [0, 2.35, 2], [0.45, 0.25, 0.45], "Brushed steel"),
      ].map((o) => Object.assign(o, { g: 1, gn: "Rocket" })),
      { ...fx("rocket", [0, 1.2, 2], [0.55, 1.2, 0.55]), light: 2 },
      fx("dust", [0, 0.55, 2], [3, 0.7, 2.4], { a: "#e8c0a0", n: 2 }),
      // the base
      ...[[-4.6, 4.5, 1.6], [-7, 7, 1.2], [5.2, 6.5, 1.9]].flatMap(([x, z, r], i) =>
        [
          O("dome", [x, r / 2, z], [r, r / 2, r], "Glass"),
          O("torus", [x, 0.1, z], [r * 1.04, 0.12, r * 1.04], "Brushed steel"),
          O("sphere", [x, 0.4, z], [r * 0.45, 0.4, r * 0.45], "Leaves"),
        ].map((o) => Object.assign(o, { g: 2 + i, gn: "Dome" })),
      ),
      ...[[-3, -1.6, 0.35], [3.6, -0.8, 0.5], [2.9, -2, 0.22], [-4.5, 0.6, 0.6]].map(([x, z, s]) => O("sphere", [x, s * 0.4, z], [s, s * 0.7, s * 0.8], { ...MATS.Granite, a: "#b4704f", b: "#6e3a2b", bump: "bark" }, x * 40)),
    ],
  }),
  "Wizard Ruins": () => ({
    name: "wizard-ruins",
    w: W0({ ...WORLDS["Green Moon"], floor: "marble", fa: "#5f7f78", fb: "#1c3a3c", frefl: 0.25, planet: 0.2, palt: 21, soft: 0.3 }),
    cam: CAM({ yaw: 0, pitch: 7, dist: 11, t: [0, 1.8, 2] }),
    o: [
      // a half circle of columns, some of them broken
      ...[1, 0.55, 1, 0.8, 1, 0.35, 1].flatMap((h, i) => {
        const a = ((i * 30 - 90) * PI) / 180,
          x = Si(a) * 4.6,
          z = 2.5 + C(a) * 4.6;
        return [
          O("box", [x, 0.13, z], [0.62, 0.13, 0.62], "Marble", i * 30),
          O("cyl", [x, 0.26 + h * 1.9, z], [0.4, h * 1.9, 0.4], "Marble"),
          ...(h == 1 ? [O("box", [x, 4.2, z], [0.62, 0.14, 0.62], "Marble", i * 30)] : []),
        ].map((o) => Object.assign(o, { g: i + 1, gn: "Column" }));
      }),
      O("cyl", [-2.9, 0.4, -0.6], [0.4, 0.9, 0.4], "Marble", 60, 90),
      O("cyl", [0, 0.12, 2.5], [1.9, 0.12, 1.9], "Black marble"),
      O("octa", [0, 2.5, 2.5], [0.75, 1.2, 0.75], "Crystal", 20),
      { ...O("sphere", [0, 0.55, 2.5], [0.24, 0.24, 0.24], paint("#6cf5ff", 1)), light: 2 },
      fx("circle", [0, 0.72, 2.5], [2.3, 0.48, 2.3]),
      fx("wisps", [-2.4, 1.5, 1.4]),
      fx("wisps", [2.5, 1.5, 1.6], null, { v: 4 }),
      fx("fireflies", [0, 1.4, 1]),
      ...stand("Crystals", 9, 3.2, -0.7, 0.9),
      ...stand("Mushroom", 10, -1.6, -1.7, 0.6),
    ],
  }),
  "Chrome Chess": () => {
    const base = [[1, -1], [1, -0.88], [0.8, -0.8], [0.72, -0.68]],
      // outline, radius and half height of each piece
      piece = {
        pawn: [[...base, [0.38, -0.4], [0.32, 0.15], [0.62, 0.24], [0.4, 0.34], [0.55, 0.52], [0.58, 0.7], [0.4, 0.92], [0, 1]], 0.36, 0.6],
        rook: [[...base, [0.5, -0.45], [0.46, 0.35], [0.74, 0.5], [0.74, 1], [0.52, 1], [0.52, 0.8], [0, 0.8]], 0.42, 0.75],
        bishop: [[...base, [0.36, -0.4], [0.28, 0.25], [0.6, 0.32], [0.32, 0.4], [0.48, 0.56], [0.42, 0.74], [0.12, 0.88], [0.15, 0.94], [0, 1]], 0.42, 1],
        queen: [[...base, [0.38, -0.45], [0.28, 0.3], [0.62, 0.4], [0.34, 0.47], [0.62, 0.8], [0.44, 0.82], [0.16, 0.9], [0.14, 0.97], [0, 1]], 0.46, 1.2],
        king: [[...base, [0.4, -0.45], [0.3, 0.35], [0.66, 0.44], [0.38, 0.52], [0.6, 0.9], [0.3, 1], [0, 1]], 0.48, 1.25],
      },
      place = (k, x, z, mat) => {
        const [line, r, h] = piece[k],
          o = shaped(line, [x * 1.1 + 0.55, h, z * 1.1 + 0.55], [r, h, r], mat);
        return k == "king"
          ? [o, O("box", [o.p[0], h * 2 + 0.17, o.p[2]], [0.05, 0.2, 0.05], mat), O("box", [o.p[0], h * 2 + 0.2, o.p[2]], [0.15, 0.05, 0.05], mat)]
          : [o];
      };
    return {
      name: "chrome-chess",
      w: W0({ ...WORLDS.Studio, sky: "own", top: "#0a0d2c", mid: "#3a3f8c", low: "#f0a6b8", fa: "#e6dfe6", fb: "#1c1636", soft: 0.4 }),
      cam: CAM({ yaw: 18, pitch: 11, dist: 8.4, t: [0, 1.1, 1.2] }),
      o: [
        ["rook", -4, 4], ["bishop", -2, 4], ["queen", -1, 4], ["king", 0, 3], ["bishop", 2, 4], ["rook", 3, 4],
        ["pawn", -3, 2], ["pawn", -2, 3], ["pawn", 1, 3], ["pawn", 2, 2],
      ].flatMap(([k, x, z]) => place(k, x, z, "Chrome"))
        .concat([["king", -2, -1], ["queen", 1, 0], ["bishop", 0, -2], ["pawn", -1, 0], ["pawn", 2, -1], ["pawn", -4, 0]].flatMap(([k, x, z]) => place(k, x, z, "Gold"))),
    };
  },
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
  // The standard values give the classic look.
  OUT = {
    size: "640x480", // shape of the picture; `scale` makes it larger
    scale: 2,
    sharp: true, // draw every pixel, instead of blocks of scale x scale
    aa: 2, // edge smoothing
    far: 1, // simpler models where nobody can see it, see lighter()
    smart: 0, // fewer rays where the picture is even, blurry or far away
    deep: 5, // how many times light bounces between mirrors and glass
    cols: 256, // 0 = all colors
    dither: 1,
    back: "world", // or a transparent background
    bloom: 0, // soft halo around bright things
    flare: 0, // circles from the sun and lamps
    glint: 0, // stars on shiny highlights
    look: "none", // the colors of the whole picture
    retro: "none", // old screen, film or video tape
    type: "image/png",
    leg: 3, // seconds from one saved camera to the next in a video
    move: 0, // motion blur in a video: how much of each frame the shutter is open, in %
  };
const OUT0 = { ...OUT }; // the standard values, since OUT itself changes
const SIZES = {
  "640x480": "Landscape, 4:3",
  "640x360": "Widescreen, 16:9",
  "640x274": "Cinema, 21:9",
  "512x512": "Square",
  "480x640": "Portrait, 3:4",
  "390x844": "Phone",
  "320x240": "Small, 4:3",
};
// choices for the other image settings
const OPT = {
  size: SIZES,
  scale: { 1: "Tiny", 2: "Standard", 3: "Large", 4: "Extra large", 6: "Huge", ...(APP ? { 10: "Poster", 16: "Large poster" } : {}) },
  aa: { 1: "Off", 2: "Standard", 4: "Extra smooth", 8: "Smoothest, slow" },
  far: { 1: "Simpler, not visible", 0: "Full detail" },
  smart: { 0: "Full detail", 1: "Smart, faster" },
  deep: { 0: "Off, fastest", 1: "One", 2: "Two", 5: "Standard", 8: "Extra deep" },
  cols: { 256: "256, like in 1990", 64: "64", 32: "32", 16: "16", 8: "8", 4: "4", 0: "All" },
  dither: { 1: "On", 0: "Off" },
  back: { world: "The world", clear: "Transparent" },
  bloom: { 0: "Off", 1: "Soft", 2: "Strong" },
  flare: { 0: "Off", 1: "Soft", 2: "Strong", 3: "Soft, only from the sun", 4: "Strong, only from the sun" },
  glint: { 0: "Off", 1: "Soft", 2: "Strong" },
  look: { none: "Normal", bw: "Black and white", sepia: "Sepia, like an old photo", warm: "Warm", cool: "Cool", bold: "Strong contrast" },
  retro: { none: "None", scan: "Scan lines", grain: "Film grain", vhs: "VHS tape" },
  leg: { 1: "1 second", 2: "2 seconds", 3: "3 seconds", 5: "5 seconds", 10: "10 seconds" },
  move: { 0: "Off", 50: "Standard", 100: "Strong" },
  type: { "image/png": "PNG, best quality", "image/jpeg": "JPEG, small file" },
};
// keeps the valid settings from an earlier visit
const cleanOut = (q) => {
  const r = { ...OUT0 };
  for (const k in OPT)
    if (typeof q?.[k] == typeof r[k] && Object.hasOwn(OPT[k], q[k]))
      r[k] = q[k];
  if (typeof q?.sharp == "boolean") r.sharp = q.sharp;
  return r;
};
const wh = () => OUT.size.split("x").map(Number);
