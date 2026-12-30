"use strict";
// Makes the undershirts and long johns in undertoy/ and the everyday clothes in clothes/, cut out of the grown-up bodies in
// models/people/body.js. In meters, facing +z as GLB files do. Run with: node data/clothes.js [another folder]
const fs = require("fs"),
  path = require("path"),
  OUT = (name) => process.argv[2] || path.join(__dirname, "..", EVERYDAY.includes(name) ? "clothes" : "undertoy"),
  // the same files as in tests/workers.test.js
  src = ["utils", "library", "effects", "scenes", "mesh", "paint", "comp", "land", "melt", "build", "scatter", "text", "body", "people", "figure", "moves", "rig", "clothes", "cut", "detail", "wasm", "rust", "workers", "program", "render", "film", "history"]
    .map((f) => fs.readFileSync(path.join(__dirname, f == "body" ? "../models/people" : "../js", f + ".js"), "utf8"))
    .join("\n");
global.Image = class {};
const { bodyData, formOf, WHO, finer, cutOut, outOf, blend, dot3, sub3, bend, bonesOf, standOf, piecesOf, bodyOf, relOf, byPiece } = new Function(src + "\nreturn { bodyData, formOf, WHO, finer, cutOut, outOf, blend, dot3, sub3, bend, bonesOf, standOf, piecesOf, bodyOf, relOf, byPiece };")();

// how far out from the body, in the numbers of the model, where 1 is about 11 cm
const CLOTH = 0.05,
  EDGE = 0.03; // how thick the edges are
const EVERYDAY = ["shirt", "crop-top", "trousers", "shorts"];
// Each garment. For a new one, add a line to GARMENTS, and its name above if it is not underwear: the body, colors for cloth, edges and waistband, and where it is, above 0 inside.
// `high` is 0 at the hips and 1 at the neck, `tilt` the same but lower in front, `x` how far from the middle,
// `arm` 1 at the elbow and 2 at the wrist, `leg` 1 at the knee and 2 at the ankle
// The app makes a garment as high as the part of the body it is for, so these are just that high and keep their size
const HEM = -0.04,
  // a round neck that is `deep` in the middle, and holes for the arms that leave `strap` on the shoulders
  tank = (deep, curve, strap) => (q) => Math.min((deep + curve * q.x ** 2 - q.tilt) * 4, strap + 9 * Math.max(0.74 - q.high, 0) ** 1.5 - q.x, 0.1 - q.arm, (q.high - HEM) * 4),
  shirt = (sleeve, collar) => (q) => Math.min((collar + 0.12 * q.x ** 2 - q.tilt) * 4, sleeve - q.arm, q.arm > 0.2 ? 9 : (q.high - HEM) * 4),
  legs = (long, waist) => (q) => Math.min(long - q.leg, (waist - q.high) * 4, -0.1 - q.arm),
  // the app sees from "top" in a name that it is not trousers
  GARMENTS = {
    "singlet-top-herre": ["m", "#efece4", "#d9d5ca", null, tank(0.8, 0.4, 1.25)],
    "singlet-top-dame": ["f", "#8fa3ad", "#aebbc3", null, tank(0.78, 0.7, 1.05)],
    "t-troye-herre": ["m", "#4a4d55", "#5c606a", null, shirt(0.55, 0.93)],
    "ulltroye": ["m", "#2b3550", "#3d4a6c", null, shirt(1.9, 1)],
    "stillongs-herre": ["m", "#2b3550", "#3d4a6c", "#e9e6df", legs(1.96, 0.29)],
    "stillongs-dame": ["f", "#7c2f40", "#a04858", "#5c2230", legs(1.91, 0.28)],
    shirt: ["m", "#a02020", "#801818", null, shirt(1.9, 0.95)],
    "crop-top": ["f", "#c8a030", "#a08020", null, (q) => Math.min(shirt(0.5, 0.93)(q), q.arm > 0.2 ? 9 : (q.high - 0.5) * 4)],
    trousers: ["m", "#30486e", "#26395a", null, legs(1.96, 0.29)],
    shorts: ["m", "#6b5a3a", "#5a4a30", null, legs(0.8, 0.2)],
  };

// the cloth where where() is above 0, `far` outside the body
function cut(s, where, far) {
  const q = cutOut({ ...s, P: s.P.map((v, i) => v + s.N[i] * far) }, (i) => where(s.at[i]));
  // standing straight with the arms halfway down, like the body that the app saves
  const { P } = bend(q.P, q.W, s.bones);
  return { T: q.T, P, N: outOf(q.T, P) };
}
// a thin tube along every edge of the cloth s
function edges(s, r) {
  const next = new Map(),
    sides = new Set(),
    T = [],
    P = [],
    N = [],
    n = 6;
  for (let t = 0; t < s.T.length; t++) sides.add(s.T[t] + "," + s.T[t % 3 == 2 ? t - 2 : t + 1]);
  for (const k of sides) {
    const [a, b] = k.split(",").map(Number);
    if (!sides.has(b + "," + a)) next.set(a, b);
  }
  const at = (i) => [0, 1, 2].map((c) => s.P[i * 3 + c]),
    unit = (v) => {
      const l = Math.hypot(...v) || 1;
      return v.map((q) => q / l);
    };
  while (next.size) {
    const ring = [];
    for (let i = next.keys().next().value; next.has(i); ) {
      const to = next.get(i);
      next.delete(i);
      ring.push(i);
      i = to;
    }
    // points that nearly touch would twist the tube
    const line = ring.map(at).filter((p, i, a) => !i || Math.hypot(...p.map((v, c) => v - a[i - 1][c])) > 0.0005);
    if (line.length < 8) continue;
    const from = P.length / 3,
      m = line.length,
      out = line.map((_, i) => [0, 1, 2].map((c) => s.N[ring[Math.floor((i * ring.length) / m)] * 3 + c]));
    line.forEach((p, i) => {
      const a = line[(i + m - 1) % m],
        b = line[(i + 1) % m],
        d = unit(b.map((v, c) => v - a[c])),
        o = out[i],
        dot = o[0] * d[0] + o[1] * d[1] + o[2] * d[2],
        u = unit(o.map((v, c) => v - d[c] * dot)),
        w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      for (let k = 0; k < n; k++) {
        const g = (k / n) * 2 * Math.PI,
          e = u.map((v, c) => v * Math.cos(g) + w[c] * Math.sin(g));
        N.push(...e);
        P.push(...p.map((v, c) => v + e[c] * r));
        const [x, y] = [from + i * n, from + ((i + 1) % m) * n],
          k1 = (k + 1) % n;
        T.push(x + k, y + k, y + k1, x + k, y + k1, x + k1);
      }
    });
  }
  return { T, P, N };
}
const linear = (hex) => [...hex.slice(1).match(/../g).map((v) => +((parseInt(v, 16) / 255) ** 2.2).toFixed(4)), 1];
function saveGLB(file, parts) {
  const J = { asset: { version: "2.0", generator: "Silisium 3D" }, scene: 0, scenes: [{ nodes: parts.map((_, i) => i) }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] },
    bin = [];
  let size = 0;
  const add = (a, type, more) => {
    const b = Buffer.from(a.buffer);
    J.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length, target: type == "SCALAR" ? 34963 : 34962 });
    bin.push(b);
    size += b.length;
    return J.accessors.push({ bufferView: J.bufferViews.length - 1, componentType: type == "SCALAR" ? 5125 : 5126, count: a.length / (type == "SCALAR" ? 1 : 3), type, ...more }) - 1;
  };
  parts.forEach(({ name, color, rough, T, P, N }, i) => {
    const min = [9, 9, 9],
      max = [-9, -9, -9];
    P = Float32Array.from(P);
    P.forEach((v, k) => {
      min[k % 3] = Math.min(min[k % 3], v);
      max[k % 3] = Math.max(max[k % 3], v);
    });
    J.nodes.push({ name, mesh: i });
    J.materials.push({ name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: linear(color), roughnessFactor: rough, metallicFactor: 0 } });
    J.meshes.push({ name, primitives: [{ attributes: { POSITION: add(P, "VEC3", { min, max }), NORMAL: add(Float32Array.from(N), "VEC3") }, indices: add(Uint32Array.from(T), "SCALAR"), material: i }] });
  });
  J.buffers.push({ byteLength: size });
  let json = Buffer.from(JSON.stringify(J));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, " ")]);
  const head = Buffer.alloc(20),
    mid = Buffer.alloc(8);
  [0x46546c67, 2, 28 + json.length + size, json.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  mid.writeUInt32LE(size, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([head, json, mid, ...bin]));
}

const D = bodyData(),
  n = D.up.length * 3,
  bodies = {};
// a grown-up body with smaller triangles, evened out so it looks like cloth
function bodyFor(sex) {
  const who = { ...WHO(), age: 30, sex },
    { V, u } = formOf(who),
    b = piecesOf(bodyOf(who), { p: bodyOf(who)[0].c, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], f: 1, rel: relOf({ arm: [0, 0, 45] }) }),
    T = D.parts.tights,
    P = blend(T, V.slice(0, n), 3, 2),
    s = finer({ T, P, N: outOf(T, P), R: D.ref.subarray(0, n), W: D.W, arm: D.arm, leg: D.leg, up: D.up });
  blend(s.T, s.P, 3, 2);
  b[0].who = who;
  const { M, f } = standOf(b[0], byPiece(b));
  // where each point is, for the garments
  const [S, E, Wr, H, K, A, neck] = ["arm.l", "fore.l", "hand.l", "thigh.l", "shin.l", "foot.l", "neck"].map((k) => D.jointOf(V, k)),
    on = (p, a, b) => dot3(sub3(p, a), sub3(b, a)) / dot3(sub3(b, a), sub3(b, a)),
    at = Array.from(s.up, (_, i) => {
      const [x, y, z] = [Math.abs(s.P[i * 3]), s.P[i * 3 + 1], s.P[i * 3 + 2]],
        p = [x, y, z],
        above = (h) => (h - H[1]) / (neck[1] - H[1]),
        arm = s.arm[i] < 0.2 ? s.arm[i] : on(p, E, Wr) > 0 ? 1 + on(p, E, Wr) : on(p, S, E);
      return { x, high: above(y), tilt: above(y - 0.25 * z), arm, leg: s.arm[i] > 0 ? -1 : y > K[1] ? (H[1] - y) / (H[1] - K[1]) : 1 + (K[1] - y) / (K[1] - A[1]) };
    });
  return { ...s, N: outOf(s.T, s.P), at, u, bones: bonesOf(who, M, f) };
}
for (const [name, [sex, color, edge, band, where]] of Object.entries(GARMENTS)) {
  const s = (bodies[sex] ||= bodyFor(sex)),
    cloth = cut(s, where, CLOTH),
    parts = [
      { name: "Stoff", color, rough: 0.85, ...cloth },
      { name: "Kanter", color: edge, rough: 0.75, ...edges(cloth, EDGE * s.u) },
    ];
  if (band) parts.push({ name: "Strikk i livet", color: band, rough: 0.7, ...cut(s, (q) => Math.min(where(q), (q.high - (name.endsWith("dame") ? 0.2 : 0.21)) * 4), CLOTH + 0.025) });
  // turned to face +z, with the lowest point at 0
  let low = 1e9;
  for (const { P } of parts) for (let i = 1; i < P.length; i += 3) low = Math.min(low, P[i]);
  for (const q of parts) q.P = Array.from(q.P, (v, i) => (i % 3 == 1 ? v - low : -v));
  for (const q of parts) q.N = q.N.map((v, i) => (i % 3 == 1 ? v : -v));
  fs.mkdirSync(OUT(name), { recursive: true });
  saveGLB(path.join(OUT(name), name + ".glb"), parts);
  console.log(name, parts.reduce((t, q) => t + q.T.length / 3, 0), "triangles");
}
