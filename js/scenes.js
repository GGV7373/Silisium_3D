"use strict";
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
        m("plain", "#0dbfb8", "#808080", 0.3, 0, 1),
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
  "Volcano Storm": () => {
    const fx = (k, p, s, f) => {
        const o = fxObj(k);
        o.p = p;
        if (s) o.s = s;
        Object.assign(o.fx, f);
        return o;
      },
      at = (n, g, x, z) =>
        build(n, g).map((o) => {
          o.p[0] += x;
          o.p[2] += z;
          return o;
        });
    return {
      name: "volcano-storm",
      w: W0({ ...WORLDS["Night Grid"], floor: "water", fa: "#1c4f7a", fb: "#0a1836" }),
      cam: CAM({ yaw: -4, pitch: 5, dist: 11 }),
      o: [
        O("sphere", [2.4, 1, 0], [1, 1, 1], "Chrome"),
        ...at("Volcano", 1, -1.8, 3),
        ...at("Palm", 2, -3.7, -0.4),
        ...at("Campfire", 3, 0.1, -1.6),
        fx("smoke", [-1.4, 4, 3], [0.9, 1.9, 0.9]),
        fx("sparks", [-1.8, 2.7, 3], [1.3, 1, 1.3]),
        fx("lightning", [3.6, 3.4, 7], [1.3, 3.4, 1.3]),
        fx("fog", [0, 0.4, 5], null, { s: 0.7 }),
        fx("sparks", [0.1, 1.3, -1.6], [0.5, 0.7, 0.5], { v: 4, n: 0.5 }),
      ],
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
  scale: { 1: "Tiny", 2: "Standard", 3: "Large", 4: "Extra large", 6: "Huge" },
  aa: { 1: "Off", 2: "Standard", 4: "Extra smooth", 8: "Smoothest, slow" },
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
