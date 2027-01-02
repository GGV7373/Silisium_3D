"use strict";
// ---------- the library: patterns, shapes, materials, objects and worlds ----------
// They are in data/library.json, which Rust reads too, and the folder models/. How to add one is in docs/developers.md
const {
  patterns: TX,
  bumps: BUMPS,
  shines: SHINES, // where the shine is another
  covers: COVERS, // what lies on top
  cloth: CLOTH, // patterns with threads, which also show through a logo
  oneColor: ONE_COLOR, // patterns that do not use color 2
  shapes: TY,
  // for turned shapes, from the bottom: [distance from the middle, height]. Hollow ones go up on
  // the outside and down on the inside. `h` is the height compared to the width
  outlines: OUTLINES,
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
  OWN_SKY = ["own", "fade"], // with the colors top, mid and low of the world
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
// new shapes from those in a file in models/, where a material leaves out what is standard
const fresh = (a) => copy(a).map(({ type, p, s, mat, ry, rx, ...more }) => Object.assign(O(type, p, s, fullMat(mat), ry, rx), more)),
  PARTS = MODELS.objects,
  // the shapes of the object n, as group g
  build = (n, g) => fresh(PARTS[n].o).map((o) => Object.assign(o, { g, gn: n }));

// ---------- ready-made scenes and image settings ----------
// lens: how blurry things out of focus are, 0 = everything is sharp.
// focus: distance to what is sharp, 0 = the point the camera is aimed at.
const CAM = (o) =>
  Object.assign({ yaw: -1, pitch: 3, dist: 10.4, t: [0, 1.55, 2], fov: 1, lens: 0, focus: 0 }, o);
// the ready-made scenes in models/scenes. Each has its own button
const DEMO = Object.fromEntries(Object.entries(MODELS.scenes).map(([n, q]) => [n, () => (q.saved ? readSaved(q.saved) : { ...copy(q), w: W0(q.w), cam: CAM(q.cam), o: fresh(q.o) })]));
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
    shade: 0, // fewer rays for soft shadows that are even or far away, see `quick` in trace.rs
    deep: 5, // how many times light bounces between mirrors and glass
    cols: 256, // 0 = all colors
    dither: 1,
    back: "world", // or a transparent background
    bloom: 0, // soft halo around bright things
    flare: 0, // circles from the sun and lamps
    glint: 0, // stars on shiny highlights
    look: "none", // the colors of the whole picture
    tint: "#20b0c0", // a color over the whole picture
    tinted: 0, // and how much of it, 0 to 1
    corners: 0, // dark corners, as from an old lens
    edges: 0, // and colors that come apart towards them
    retro: "none", // old screen, film or video tape
    type: "image/png",
    fps: 24, // pictures for each second of a video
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
  shade: { 0: "Full detail", 1: "Faster" },
  deep: { 0: "Off, fastest", 1: "One", 2: "Two", 5: "Standard", 8: "Extra deep" },
  cols: { 256: "256, like in 1990", 64: "64", 32: "32", 16: "16", 8: "8", 4: "4", 0: "All" },
  dither: { 1: "On", 0: "Off" },
  back: { world: "The world", clear: "Transparent" },
  bloom: { 0: "Off", 1: "Soft", 2: "Strong" },
  flare: { 0: "Off", 1: "Soft", 2: "Strong", 3: "Soft, only from the sun", 4: "Strong, only from the sun" },
  glint: { 0: "Off", 1: "Soft", 2: "Strong" },
  look: { none: "Normal", bw: "Black and white", sepia: "Sepia, like an old photo", warm: "Warm", cool: "Cool", bold: "Strong contrast" },
  corners: { 0: "Off", 1: "Soft", 2: "Strong" },
  edges: { 0: "Off", 1: "Soft", 2: "Strong" },
  retro: { none: "None", scan: "Scan lines", grain: "Film grain", vhs: "VHS tape" },
  fps: { 12: "12, like a drawn film", 24: "24, like in the cinema", 30: "30", 60: "60, very smooth" },
  move: { 0: "Off", 50: "Standard", 100: "Strong" },
  type: { "image/png": "PNG, best quality", "image/jpeg": "JPEG, small file" },
};
// Ready looks: settings that fit together, and the light that goes with them in the world
const STYLES = {
    None: { out: {}, w: {} },
    "Corporate 1989": { out: { cols: 256, bloom: 1, glint: 2, look: "bold", tint: "#2850b0", tinted: 0.12, corners: 1 }, w: { soft: 0.25, rays: 0, haze: 0.4, salt: 48 } },
    "Tape machine": { out: { cols: 0, bloom: 1, look: "warm", tint: "#c07838", tinted: 0.18, corners: 1, edges: 2, retro: "vhs" }, w: { soft: 0.6, rays: 0.2, haze: 1, salt: 26 } },
    "After hours": { out: { cols: 0, bloom: 2, glint: 1, look: "cool", tint: "#123058", tinted: 0.2, corners: 2, edges: 1, retro: "grain" }, w: { soft: 0.8, rays: 0.3, haze: 0.8, salt: 8 } },
  },
  // what a look decides, so that one does not leave something behind for the next
  STYLED = ["cols", "bloom", "glint", "look", "tint", "tinted", "corners", "edges", "retro"],
  styleOut = (name) => ({ ...Object.fromEntries(STYLED.map((k) => [k, OUT0[k]])), ...STYLES[name].out }),
  hasAll = (q, part) => Object.entries(part).every(([k, v]) => q[k] === v),
  // the look whose light the world has, if it has one
  litBy = () => Object.keys(STYLES).find((n) => n != "None" && hasAll(S.w, STYLES[n].w));
// The look that is on, or nothing if the settings are some other mix
function lookNow() {
  const n = Object.keys(STYLES).find((n) => hasAll(OUT, styleOut(n)));
  return n == "None" && litBy() ? undefined : n;
}
let unlit = null; // the light the world had before it got that of a look, and the id of that scene
// Turns look n on. "None" gives the world its own light back, or the standard one if that is not known
function wearLook(n) {
  const old = litBy();
  if (!old) unlit = { id: S.id, w: { ...S.w } };
  Object.assign(OUT, styleOut(n));
  if (n != "None") Object.assign(S.w, STYLES[n].w);
  else if (old) {
    const w = unlit?.id == S.id ? unlit.w : W0();
    for (const k in STYLES[old].w) S.w[k] = w[k];
  }
}
// keeps the valid settings from an earlier visit
const cleanOut = (q) => {
  const r = { ...OUT0, ...(Object.hasOwn(STYLES, q?.use) ? styleOut(q.use) : {}) };
  for (const k in OPT)
    if (typeof q?.[k] == typeof r[k] && Object.hasOwn(OPT[k], q[k]))
      r[k] = q[k];
  if (typeof q?.sharp == "boolean") r.sharp = q.sharp;
  // a color alone, as an AI may write it, is half strong
  if (/^#[0-9a-f]{6}$/i.test(q?.tint)) [r.tint, r.tinted] = [q.tint, 0.5];
  if (Number.isFinite(q?.tinted)) r.tinted = cl(q.tinted, 0, 1);
  return r;
};
const wh = () => OUT.size.split("x").map(Number);
