"use strict";
// ---------- particle effects ----------
// An effect is an object in the scene with type "fx". Its particles are worked
// out from the settings in o.fx, so the same settings always give the same picture.
// ADD AN EFFECT: add one entry to FX, and a function with the same name that makes the particles in
// rust/src/effects.rs. Then run node rust/build.js. It gets its own button.
// Check your changes with: node tests/data.test.js

const GLOW = 1; // the kind of particle that adds light. effects.rs has all kinds
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// n:    name in the menu
// kind: one of KINDS, for the menu beside the search
// icon: SVG drawn on a 28 x 28 grid
// size: [width, height, length] when it is added
// a, b: colors
// wide: true for weather that covers the scene
// aim:  the side it flies towards, if that is not the top; see SIDES
// span: true if it stretches between two selected shapes; it must point right
// num:  number of steps at normal amount
const KINDS = ["Action", "Sci-fi", "Nature", "Magic", "Show"];
const FX = {
  smoke: {
    n: "Smoke",
    kind: "Nature",
    icon: '<path d="M12 25q-5-4 0-8t0-8q-3-4 2-6M18 25q-4-4 0-7t1-8q-1-3 2-5"/>',
    size: [1.4, 3, 1.4],
    a: "#6f6a78",
    b: "#d8d2dc",
    num: 80,
  },
  fog: {
    n: "Fog",
    kind: "Nature",
    icon: '<path d="M3 9h16M8 14h17M3 19h14M10 24h13"/>',
    size: [9, 1.1, 7],
    a: "#d9d3e6",
    b: "#ffffff",
    wide: true,
    num: 90,
  },
  dust: {
    n: "Dust",
    kind: "Nature",
    icon: '<path d="M3 23h22M5 20q-3-4 2-6 1-5 6-4 4-4 7 1 6 0 4 6 1 2-1 3M10 6h1M16 3h1M22 7h1"/>',
    size: [3.4, 1.1, 2.8],
    a: "#8f7452",
    b: "#d9c29a",
    num: 110,
  },
  flames: {
    n: "Flames",
    kind: "Action",
    icon: '<path d="M14 2q8 8 7 15t-7 8-7-8q0-4 3-7l2 4q3-5 2-12z"/>',
    size: [1, 1.7, 1],
    a: "#ffd23c",
    b: "#ff3808",
    num: 110,
  },
  sparks: {
    n: "Sparks",
    kind: "Action",
    icon: '<path d="M14 25V14M14 14L5 6M14 14l9-8M14 10V3M9 15l-6 1M19 15l6 1M9 20l-4 4M19 20l4 4"/>',
    size: [2.4, 2.2, 2.4],
    a: "#fff3b0",
    b: "#ff8a1e",
    num: 45,
  },
  flash: {
    n: "Flash",
    kind: "Action",
    icon: '<path d="M14 2l2 10 10 2-10 2-2 10-2-10-10-2 10-2zM7 7l3 3M21 7l-3 3M7 21l3-3M21 21l-3-3"/>',
    size: [2.6, 2.6, 2.6],
    a: "#ffffff",
    b: "#7fb8ff",
    num: 8,
  },
  explosion: {
    n: "Explosion",
    kind: "Action",
    icon: '<path d="M14 3l3 6 6-3-2 7 5 3-6 2 1 7-6-4-5 4v-6l-7-1 5-5-4-6 7 2z"/>',
    size: [3, 3, 3],
    a: "#ffe08a",
    b: "#ff4a10",
    num: 130,
  },
  muzzle: {
    n: "Muzzle flash",
    kind: "Action",
    icon: '<path d="M2 12h5v5H2zM8 14l6-3-3-7 7 6 8 4-8 5-7 6 3-7z"/>',
    size: [1.8, 1, 1],
    a: "#fff6c8",
    b: "#ff7a1a",
    aim: "right",
    num: 60,
  },
  tracers: {
    n: "Tracers",
    kind: "Action",
    icon: '<path d="M2 8h9M15 8h3M9 14h10M23 14h3M3 20h7M14 20h3"/><circle cx="13" cy="8" r="1.5"/><circle cx="21" cy="14" r="1.5"/><circle cx="12" cy="20" r="1.5"/>',
    size: [7, 0.7, 0.7],
    a: "#fffbd6",
    b: "#ff5a1c",
    aim: "right",
    num: 6,
  },
  shockwave: {
    n: "Shockwave",
    kind: "Action",
    icon: '<ellipse cx="14" cy="17" rx="12" ry="6"/><ellipse cx="14" cy="17" rx="6" ry="2.5"/><path d="M14 11V3M6 11L3 6M22 11l3-5"/>',
    size: [6, 0.8, 6],
    a: "#a8927a",
    b: "#efe4d0",
    num: 340,
  },
  debris: {
    n: "Flying debris",
    kind: "Action",
    icon: '<path d="M4 8l4-3 3 4-4 3zM17 3l5 1 1 5-5 0zM12 13l5 1-1 5-5-1zM21 15l4 2-2 4-4-2zM3 18l4-1 2 4-4 2z"/>',
    size: [4, 3, 4],
    a: "#7d6b5a",
    b: "#aab4c0",
    num: 30,
  },
  splatter: {
    n: "Splatter",
    kind: "Action",
    icon: '<path d="M3 14q5-6 10-3l10-6-7 8 9 1-9 3 5 6-8-4q-6 3-10-5z"/><circle cx="25" cy="20" r="1.5"/><circle cx="17" cy="4" r="1.5"/>',
    size: [3, 1.6, 1.6],
    a: "#c01018",
    b: "#5e0408",
    aim: "right",
    num: 90,
  },
  fireball: {
    n: "Fireball",
    kind: "Magic",
    icon: '<circle cx="19" cy="14" r="6"/><path d="M17 8Q10 5 2 7q5 1 7 3-4 0-7 3 5 0 7 2-3 1-5 5 7-2 13 0"/>',
    size: [3.2, 1.2, 1.2],
    a: "#ffe58a",
    b: "#ff3c08",
    aim: "right",
    num: 150,
  },
  lightning: {
    n: "Lightning",
    kind: "Nature",
    icon: '<path d="M16 2L6 16h7l-3 10 12-15h-7z"/>',
    size: [1.8, 5, 1.8],
    a: "#ffffff",
    b: "#8a7bff",
    num: 4,
  },
  laser: {
    n: "Laser show",
    kind: "Show",
    icon: '<path d="M14 25L3 4M14 25L9 3M14 25V3M14 25l5-22M14 25L25 4M10 25h8"/>',
    size: [5, 4, 0.8],
    a: "#ff2fd0",
    b: "#22e6ff",
    num: 5,
  },
  magic: {
    n: "Magic",
    kind: "Magic",
    icon: '<path d="M4 24L17 11M20 3l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM8 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM23 17l1 3 2 1-2 1-1 3-1-3-3-1 3-1z"/>',
    size: [2.2, 2.8, 2.2],
    a: "#ffe66b",
    b: "#ff5fd7",
    num: 110,
  },
  fireflies: {
    n: "Fireflies",
    kind: "Nature",
    icon: '<circle cx="7" cy="9" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="14" cy="16" r="3"/><circle cx="23" cy="20" r="2"/><circle cx="6" cy="22" r="2"/>',
    size: [7, 2.6, 6],
    a: "#fbffb0",
    b: "#a8ff3c",
    wide: true,
    num: 34,
  },
  bubbles: {
    n: "Bubbles",
    kind: "Nature",
    icon: '<circle cx="10" cy="17" r="7"/><circle cx="20" cy="8" r="4"/><circle cx="22" cy="21" r="3"/><path d="M6 16q1-3 4-3"/>',
    size: [2.4, 3.2, 2.4],
    a: "#bdf3ff",
    b: "#ffb8f0",
    num: 26,
  },
  snow: {
    n: "Snow",
    kind: "Nature",
    icon: '<path d="M14 2v24M4 8l20 12M24 8L4 20M11 4l3 3 3-3M11 24l3-3 3 3"/>',
    size: [13, 7, 12],
    a: "#ffffff",
    b: "#dbe8ff",
    wide: true,
    num: 420,
  },
  rain: {
    n: "Rain",
    kind: "Nature",
    icon: '<path d="M6 13q-3-1-2-4t5-2q1-5 6-4t5 5q4 0 4 3t-4 2zM8 17l-2 7M14 17l-2 7M20 17l-2 7"/>',
    size: [12, 7, 11],
    a: "#cfe4ff",
    b: "#8fb4e8",
    wide: true,
    num: 170,
  },
  confetti: {
    n: "Confetti",
    kind: "Show",
    icon: '<path d="M4 25l5-13 8 8zM14 9q0-4 3-6M19 14q4-3 6 0M18 10l5-5M11 3h2M24 9h2M23 20h2"/>',
    size: [5, 3.4, 4],
    a: "#ff3fa4",
    b: "#ffd23c",
    num: 190,
  },
  blast: {
    n: "Fire blast",
    kind: "Action",
    icon: '<path d="M2 14q8-3 12-9l1 5 7-6-1 6 5-1-3 5 3 5-5-1 1 6-7-6-1 5q-4-6-12-9z"/>',
    size: [3.6, 1.8, 1.8],
    a: "#ffe58a",
    b: "#ff3c08",
    aim: "right",
    num: 190,
  },
  splash: {
    n: "Water splash",
    kind: "Nature",
    icon: '<path d="M4 20L2 9l6 7 2-11 4 10 4-10 2 11 6-7-2 11"/><ellipse cx="14" cy="21" rx="11" ry="4"/><circle cx="14" cy="4" r="1.500"/>',
    size: [2.8, 1.8, 2.8],
    a: "#f2fbff",
    b: "#5fa8d8",
    num: 20,
  },
  steam: {
    n: "Steam jet",
    kind: "Action",
    icon: '<path d="M2 11h6v6H2zM8 12l17-6M8 14h18M8 16l17 6M18 10l4 1M18 18l4-1"/>',
    size: [3.4, 0.9, 0.9],
    a: "#ffffff",
    b: "#c4ccd6",
    aim: "right",
    num: 190,
  },
  welding: {
    n: "Welding sparks",
    kind: "Action",
    icon: '<path d="M3 4l7 7M10 11q8-4 9 11M10 11q12-5 15 11M10 11q3 2 4 11M19 22q2-5 4-1"/><circle cx="10" cy="11" r="2"/>',
    size: [2.8, 1.6, 1.6],
    a: "#fffbe0",
    b: "#ff9a2e",
    aim: "right",
    num: 60,
  },
  rocket: {
    n: "Rocket flame",
    kind: "Sci-fi",
    icon: '<path d="M10 2h8l2 5H8zM9 7q-3 9 5 19 8-10 5-19M14 10l2 3-2 3-2-3zM14 17l1 2-1 2-1-2z"/>',
    size: [1, 4.4, 1],
    a: "#8fc4ff",
    b: "#ff7a1a",
    aim: "bottom",
    num: 260,
  },
  speed: {
    n: "Speed lines",
    kind: "Action",
    icon: '<path d="M2 6h17M8 11h18M2 16h13M10 21h14M19 16h5"/>',
    size: [5, 1.8, 1.8],
    a: "#ffffff",
    b: "#7fc8ff",
    aim: "right",
    num: 22,
  },
  meteor: {
    n: "Meteor",
    kind: "Sci-fi",
    icon: '<circle cx="20" cy="19" r="6"/><path d="M15 15L3 3M19 13L11 3M14 19L3 12"/><circle cx="19" cy="18" r="1.500"/>',
    size: [5, 1.4, 1.4],
    a: "#ffe08a",
    b: "#ff4a10",
    aim: "right",
    num: 190,
  },
  fireworks: {
    n: "Fireworks",
    kind: "Show",
    icon: '<path d="M10 9V2M10 13v7M8 11H2M12 11h6M8.500 9.500l-4-4M11.500 9.500l4-4M8.500 12.500l-4 4M11.500 12.500l4 4M21 21v-3M21 23v3M20 22h-3M22 22h3"/>',
    size: [8, 5, 5],
    a: "#ffd23c",
    b: "#ff3f7a",
    wide: true,
    num: 5,
  },
  portal: {
    n: "Spark portal",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="8"/><circle cx="14" cy="14" r="4"/><path d="M14 6q7-4 12 0M22 14q4 7 0 12M14 22q-7 4-12 0M6 14q-4-7 0-12"/>',
    size: [2.8, 2.8, 0.5],
    a: "#fff0b0",
    b: "#ff8a1e",
    num: 210,
  },
  galaxy: {
    n: "Galaxy",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="2.500"/><path d="M16 13q3-5-3-6-8 0-9 7M12 15q-3 5 3 6 8 0 9-7"/><path d="M22 5h1M5 23h1M24 22h1M4 6h1"/>',
    size: [8, 4, 5],
    a: "#fff1d0",
    b: "#7f8cff",
    num: 900,
  },
  warp: {
    n: "Warp stars",
    kind: "Sci-fi",
    icon: '<path d="M14 11V2M14 17v9M11 14H2M17 14h9M12 12L5 5M16 12l7-7M12 16l-7 7M16 16l7 7"/>',
    size: [16, 10, 24],
    a: "#ffffff",
    b: "#6fa8ff",
    wide: true,
    aim: "front",
    num: 120,
  },
  embers: {
    n: "Embers",
    kind: "Nature",
    icon: '<circle cx="8" cy="20" r="2"/><circle cx="14" cy="12" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="19" cy="20" r="1.500"/><circle cx="7" cy="8" r="1.500"/>',
    size: [2, 3, 2],
    a: "#ffd23c",
    b: "#ff3808",
    num: 60,
  },
  leaves: {
    n: "Falling leaves",
    kind: "Nature",
    icon: '<path d="M4 12Q5 4 14 3q0 9-10 9zM4 12l6-6M15 24q-1-8 10-10 0 9-10 10zM15 24l6-6"/>',
    size: [9, 4.5, 8],
    a: "#e8862a",
    b: "#b8321e",
    wide: true,
    num: 110,
  },
  sand: {
    n: "Sandstorm",
    kind: "Nature",
    icon: '<path d="M2 7h15q5 0 5-3M5 12h20M2 17h16q5 0 5 4M7 22h7M4 26h2M18 26h2M22 8h2"/>',
    size: [14, 4.5, 11],
    a: "#c98a52",
    b: "#e8c08a",
    wide: true,
    num: 150,
  },
  wisps: {
    n: "Soul wisps",
    kind: "Magic",
    icon: '<path d="M8 25q-6-6 0-11t2-11q6 6 1 12t-3 10zM19 25q-4-5 0-8t1-9q5 6 1 9t-2 8z"/>',
    size: [2.4, 3.2, 2.4],
    a: "#f0fffb",
    b: "#58c8d8",
    num: 6,
  },
  heal: {
    n: "Healing glow",
    kind: "Magic",
    icon: '<path d="M12 10h4v4h4v4h-4v4h-4v-4H8v-4h4zM5 8V4M3 6h4M23 9V5M21 7h4"/>',
    size: [1.8, 2.8, 1.8],
    a: "#eaffd0",
    b: "#3cff7a",
    num: 70,
  },
  poison: {
    n: "Poison cloud",
    kind: "Magic",
    icon: '<path d="M6 22q-5-1-4-5t5-3q1-6 7-6t6 6q6-1 6 4t-5 4z"/><circle cx="11" cy="17" r="1.500"/><circle cx="17" cy="17" r="1.500"/><circle cx="9" cy="4" r="1.500"/><circle cx="19" cy="5" r="1"/>',
    size: [4, 1.1, 4],
    a: "#4f8f1e",
    b: "#b4e04a",
    num: 150,
  },
  beams: {
    n: "Searchlights",
    kind: "Show",
    icon: '<path d="M6 25L2 3h7zM20 25L14 4l8-1zM4 25h5M18 25h5"/>',
    size: [8, 6, 2],
    a: "#ffffff",
    b: "#a8c8ff",
    num: 4,
  },
  arcs: {
    n: "Electric arcs",
    kind: "Sci-fi",
    icon: '<circle cx="4" cy="14" r="2.500"/><circle cx="24" cy="14" r="2.500"/><path d="M6 13l4-5 3 5 3-6 2 5 4 1M6 15l4 4 3-3 4 5 2-5 3-1"/>',
    size: [4, 0.9, 0.9],
    a: "#ffffff",
    b: "#5aa8ff",
    aim: "right",
    span: true,
    num: 5,
  },
  hologram: {
    n: "Hologram",
    kind: "Sci-fi",
    icon: '<path d="M12 24L3 5M16 24l9-19M10 25h8"/><ellipse cx="14" cy="5" rx="11" ry="2.500"/><ellipse cx="14" cy="11" rx="8" ry="2"/><ellipse cx="14" cy="17" rx="5" ry="1.500"/>',
    size: [2.2, 2.8, 2.2],
    a: "#d8fbff",
    b: "#25b4ff",
    num: 15,
  },
  field: {
    n: "Force field",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="11.500"/><path d="M14 9l4.500 2.500v5L14 19l-4.500-2.500v-5zM14 9V2.500M18.500 11.500l5.500-3M18.500 16.500l5.500 3M14 19v6.500M9.500 16.500l-5.500 3M9.500 11.500l-5.500-3"/>',
    size: [3, 3, 3],
    a: "#c8f4ff",
    b: "#2a8cff",
    num: 3,
  },
  aurora: {
    n: "Northern lights",
    kind: "Nature",
    icon: '<path d="M3 20q4-6 8-3t8-1 6-4M3 20V9M7 16V4M11 17V6M15 18V5M19 16V3M22 14V4M25 12V5"/>',
    size: [34, 14, 16],
    a: "#4dffa0",
    b: "#8a4dff",
    wide: true,
    num: 3,
  },
  circle: {
    n: "Magic circle",
    kind: "Magic",
    icon: '<ellipse cx="14" cy="16" rx="12" ry="8"/><ellipse cx="14" cy="16" rx="8.500" ry="5.500"/><path d="M14 10.500l7 8H7zM14 21.500l7-8H7zM6 5v3M14 2v3M22 5v3"/>',
    size: [3.6, 0.9, 3.6],
    a: "#ffe9a8",
    b: "#ff6a1e",
    num: 14,
  },
  data: {
    n: "Data rain",
    kind: "Sci-fi",
    icon: '<path d="M4 3h3v4H4zM4 11h3M4 15h3v4H4zM12 7h3v4h-3zM12 15v4h3M12 23h3M20 3v4h3M20 11h3v4h-3zM21 19v5"/>',
    size: [9, 6, 3],
    a: "#e4ffe8",
    b: "#18d848",
    num: 34,
  },
  underwater: {
    n: "Underwater",
    kind: "Nature",
    icon: '<path d="M2 4q3-3 6 0t6 0 6 0 6 0M9 8L4 22M15 8l-3 15"/><circle cx="21" cy="12" r="3"/><circle cx="18" cy="19" r="2"/><circle cx="23" cy="23" r="1.500"/>',
    size: [12, 7, 10],
    a: "#d8fbff",
    b: "#2f8fc0",
    wide: true,
    num: 130,
  },
  // put where the user clicks, see holeAt() in build.js; its underside is on the surface
  hole: {
    n: "Bullet hole",
    kind: "Action",
    icon: '<circle cx="14" cy="14" r="4"/><path d="M14 10l-1-8M17 11l6-6M18 15l8 2M16 18l3 7M12 18l-5 6M10 15l-8 1M11 11L5 6"/>',
    size: [0.4, 0.07, 0.4],
    a: "#c9c2b6",
    b: "#0b0908",
    num: 7,
  },
  // built by the user: how the dots move, what they look like, tail, fall and spread
  own: {
    n: "Own effect",
    icon: '<path d="M14 5v18M5 14h18"/><circle cx="6" cy="6" r="2"/><circle cx="22" cy="6" r="2"/><circle cx="6" cy="22" r="2"/><circle cx="22" cy="22" r="2"/>',
    size: [2.4, 2.4, 2.4],
    a: "#fff3b0",
    b: "#ff5fd7",
    more: { m: "burst", d: "glow", t: 0.4, g: 0, w: 0.6 },
    num: 80,
  },
};
// The movements and dots of an own effect. A movement also needs an entry in movement() in effects.rs, and dots
// in own_effect()
const MOVES = {
  burst: { n: "Bursts out" },
  rise: { n: "Rises" },
  jet: { n: "Shoots up" },
  ring: { n: "Goes in a ring" },
  spiral: { n: "Spirals up" },
  fill: { n: "Floats everywhere" },
};
const DOTS = {
  glow: { n: "Glowing" },
  soft: { n: "Smoke" },
  hard: { n: "Solid" },
  bubble: { n: "Bubbles" },
};
// standard settings: n amount, r particle size, s strength, v variation, and for an own
// effect m movement, d dots, t tail, g fall, w spread
const fx0 = (k) => ({ k, a: FX[k].a, b: FX[k].b, n: 1, r: 1, s: 1, v: 1, ...FX[k].more });
const fxObj = (k) =>
  Object.assign(O("fx", [0, FX[k].size[1] / 2, 0], FX[k].size.map((v) => v / 2), "Plastic"), {
    fx: fx0(k),
  });
const nameOf = (o) =>
  o.type == "fx" ? FX[o.fx.k].n : o.scat ? "Scattered " + kitName(o.scat.of).toLowerCase() : TY[o.type];
// what is copied by a scatter
const kitName = (a) => (a.length > 1 && a[0].gn) || a[0].n || nameOf(a[0]);
// numbers per particle: x, y, z, radius, red, green, blue, strength, kind
const PN = 9;
// The particles of an effect in world coordinates, with colors lit by `light` and by lamps, which nothing blocks here.
// R is the rotation from rotOf(). See dust() in wasm.rs for the lists it gives
function askDust(kinds, o, R, light, lamps) {
  const f = o.fx,
    name = f.k == "own" ? `own ${f.m} ${f.d}` : f.k,
    num = Math.max(1, Math.round(FX[f.k].num * f.n)),
    v = [o.p, o.s, R, light, hex(f.a), hex(f.b), f.r, f.s, f.v, num, f.t ?? 0, f.g ?? 0, f.w ?? 0, lamps.map((l) => [l.p, l.c, l.k])];
  return askRust("dust", kinds, [v.flat(3), name]);
}
// The particles in small bundles, so a ray can skip most of them
function bundles(o, R, light, lamps) {
  const [heads, d] = askDust([F64, Float32Array], o, R, light, lamps),
    out = [];
  for (let i = 0, at = 0; i < heads.length; i += 5) {
    const [x, y, z, r, n] = heads.subarray(i);
    out.push({ id: o.id, x, y, z, r, d: d.slice(at, (at += n)) });
  }
  return out;
}
