"use strict";
// ---------- worlds ----------
// ADD A WORLD: add one entry to WORLDS below. It gets its own button and
// thumbnail in the World tab. Leave out any setting to use the value in W0.
// ADD A SKY: add one entry to SKIES, then use its key as `sky` in a world.
// Check your changes with: node tests/data.test.js

// n: name in the menu
// r: color ramp from horizon (0) to straight up (1), lowest first
// amb: light in shadows, sun: sunlight, both as red, green, blue (1 = full)
// cloud: cloud color, m1 and m2: foot and top of the mountains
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
  // the user's own colors: skyOf() in raytracer.js makes the rest from them
  own: {
    n: "My own",
    r: [
      [0, "#4a5f9c"],
      [1, "#05060f"],
    ],
    amb: [0.2, 0.2, 0.25],
    sun: [1, 1, 1],
    cloud: "#8090b0",
    m1: "#304070",
    m2: "#101830",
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
  mars: {
    n: "Mars",
    r: [
      [-0.05, "#e8b48a"],
      [0, "#dfa277"],
      [0.12, "#c0704e"],
      [0.4, "#6e3330"],
      [1, "#1d0f1a"],
    ],
    amb: [0.42, 0.3, 0.27],
    sun: [1, 0.85, 0.72],
    cloud: "#f0c8a4",
    m1: "#a4573f",
    m2: "#5a2a28",
  },
  arctic: {
    n: "Arctic dawn",
    r: [
      [-0.05, "#ffe3d6"],
      [0, "#fbd3cf"],
      [0.12, "#c9b6dc"],
      [0.35, "#6f8fce"],
      [1, "#1d3a7a"],
    ],
    amb: [0.4, 0.42, 0.54],
    sun: [1, 0.88, 0.82],
    cloud: "#fff1f0",
    m1: "#e6e4f2",
    m2: "#8fa6d2",
  },
};
const FL = {
  check: "Checker",
  water: "Water",
  marble: "Marble",
  grid: "Grid",
  plain: "Solid",
  sand: "Sand",
  grass: "Grass",
  snow: "Snow",
  street: "Wet street",
  clear: "Clear water",
  none: "None",
};
// colors and reflection that make these floors look right, set when one is chosen
const FLOOR0 = {
  sand: { fa: "#e3c48f", fb: "#b48a55", frefl: 0 },
  grass: { fa: "#6d9c3f", fb: "#1f4a20", frefl: 0 },
  snow: { fa: "#c9d8ec", fb: "#f8faff", frefl: 0.04 },
  street: { fa: "#4a4d57", fb: "#14151b", frefl: 0.6 },
  clear: { fa: "#ecd9a6", fb: "#16a0ae", frefl: 0.5 }, // the bottom and the water
};
// Every world setting, with its standard value.
const W0 = (o) =>
  Object.assign(
    {
      sky: "sunset", // a key in SKIES
      top: "#05060f", // the colors of the sky "own": straight up,
      mid: "#1b2350", // a bit above the horizon,
      low: "#4a5f9c", // and at the horizon
      sunc: "#ffffff", // sun color, for "own" only
      sunp: 1, // sun strength, 0 to 3, for "own" only
      clouds: 0.7, // 0 to 1
      stars: true,
      mount: 0.6, // mountain height, 0 to 1.5
      planet: 0.21, // planet size, 0 = no planet
      paz: 23, // planet direction, -180 to 180
      palt: 17, // planet height, 0 to 60
      pcol: "#8cd0dc", // planet color
      saz: -132, // sun direction, -180 to 180
      salt: 30, // sun height, 3 to 88
      floor: "check", // a key in FL
      fa: "#ebe0f2", // floor color
      fb: "#1a1452", // floor color 2
      frefl: 0.26, // floor reflection, 0 to 1
      ft: 1.1, // tile size
      deep: 1.5, // how deep clear water is
      refl: true, // reflections on shapes and floor
      shad: true, // shadows
      soft: 0, // how soft shadow edges are, 0 = sharp, to 1
      rays: 0, // light rays from the sun, 0 to 1
      haze: 0, // how fast shapes fade with distance, 0 to 3. The floor always fades as if this is 1 or more
    },
    o,
  );
const WORLDS = {
  Sunset: {},
  "Tropical Sea": {
    sky: "day",
    floor: "water",
    fa: "#2f86a8",
    fb: "#0c3f63",
    frefl: 0.55,
    planet: 0,
    mount: 0.8,
    stars: false,
  },
  "Night Grid": {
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
  },
  "Green Moon": {
    sky: "alien",
    floor: "water",
    fa: "#2c8f86",
    fb: "#0b3a4a",
    frefl: 0.5,
    planet: 0.26,
    paz: -18,
    palt: 18,
    pcol: "#e8d27a",
    mount: 1,
  },
  "Marble Hall": {
    sky: "day",
    floor: "marble",
    fa: "#efe6dc",
    fb: "#7c6a72",
    frefl: 0.3,
    planet: 0,
    mount: 0.4,
    stars: false,
    clouds: 0.9,
  },
  Mars: {
    sky: "mars",
    floor: "plain",
    fa: "#b4603f",
    fb: "#7d3b2b",
    frefl: 0.03,
    planet: 0.07,
    paz: 14,
    palt: 22,
    pcol: "#cdb9a6",
    mount: 1.1,
    clouds: 0.3,
  },
  Arctic: {
    sky: "arctic",
    floor: "water",
    fa: "#a9c4e4",
    fb: "#3f64a0",
    frefl: 0.6,
    planet: 0.1,
    paz: 18,
    palt: 20,
    pcol: "#f3d9d2",
    mount: 1.3,
    stars: false,
  },
  Lagoon: { sky: "day", floor: "clear", ...FLOOR0.clear, planet: 0, mount: 0.7, stars: false },
  Desert: { sky: "day", floor: "sand", ...FLOOR0.sand, planet: 0, mount: 0.5, clouds: 0.2, stars: false },
  Meadow: { sky: "day", floor: "grass", ...FLOOR0.grass, planet: 0, mount: 0.9, stars: false },
  "Winter Night": { sky: "night", floor: "snow", ...FLOOR0.snow, planet: 0.1, paz: 20, palt: 20, pcol: "#e8e4d8", mount: 1.2, clouds: 0.3 },
  "Neon Street": { sky: "night", floor: "street", ...FLOOR0.street, planet: 0, mount: 0, clouds: 0.4 },
  Studio: {
    sky: "studio",
    floor: "check",
    fa: "#d9d9de",
    fb: "#15151a",
    frefl: 0.4,
    planet: 0,
    mount: 0,
    clouds: 0,
    stars: false,
    salt: 55,
  },
};
