"use strict";
// Makes the nature in models/small-world, the machine parts in models/machines and all of models/office and
// models/deco, which are too much to write by hand.
// Everything is in meters, and looks the same every time. Run after a change here, and then data/build.js:
//   node data/parts.js
const fs = require("fs"),
  path = require("path");
// ---------- shapes of triangles: a list of [a, b, c], each [x, y, z] ----------
let seed = 1;
const dice = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >> 8) / (0x7fffffff >> 8);
  },
  from = (a, b) => a + (b - a) * dice(),
  add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k),
  sub = (a, b) => add(a, b, -1),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1)),
  quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
// two directions across d
const across = (d) => {
  const u = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d));
  return [u, cross(d, u)];
};
// a pipe through points that gets thinner: r has a radius for each. The ends are closed
function pipe(points, r, sides = 6) {
  const out = [];
  let [u] = across(unit(sub(points[1], points[0])));
  const rings = points.map((p, i) => {
    const d = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]));
    u = unit(add(u, d, -dot(u, d)));
    const v = cross(d, u);
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * 2 * Math.PI;
      return add(add(p, u, Math.cos(a) * (r[i] ?? r)), v, Math.sin(a) * (r[i] ?? r));
    });
  });
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) out.push(...quad(rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]));
  for (let k = 1; k + 1 < sides; k++) out.push([rings[0][0], rings[0][k + 1], rings[0][k]], [rings.at(-1)[0], rings.at(-1)[k], rings.at(-1)[k + 1]]);
  return out;
}
// what goes around the y axis: outline has [radius, height] from the bottom
function turned(outline, sides, p = [0, 0, 0]) {
  const at = ([r, y], k) => [p[0] + r * Math.sin((k / sides) * 2 * Math.PI), p[1] + y, p[2] + r * Math.cos((k / sides) * 2 * Math.PI)],
    out = [];
  for (let i = 0; i + 1 < outline.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [at(outline[i], k), at(outline[i], k + 1), at(outline[i + 1], k + 1), at(outline[i + 1], k)];
      if (outline[i][0]) out.push([a, b, c]);
      if (outline[i + 1][0]) out.push([a, c, d]);
    }
  return out;
}
const turnX = (t, deg, at = [0, 0, 0]) => {
  const [s, c] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  return t.map((q) => q.map((p) => { const [x, y, z] = sub(p, at); return add([x, y * c - z * s, y * s + z * c], at); }));
};
// ---------- files ----------
const nice = (v) => +v.toFixed(5);
// one shape of triangles, with the material mat
function model(list, tris, n, mat) {
  const all = tris.flat(),
    [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((i) => all.reduce((v, p) => f(v, p[i]), all[0][i]))),
    d = [0, 1, 2].map((i) => Math.max((hi[i] - lo[i]) / 2, 1e-4)),
    mid = lo.map((v, i) => (v + hi[i]) / 2),
    q = Int16Array.from(all.flatMap((p) => p.map((v, i) => Math.round(((v - mid[i]) / d[i]) * 32767)))),
    id = "p" + (Object.keys(list.mesh).length + 1);
  list.mesh[id] = { d: d.map(nice), q: Buffer.from(q.buffer).toString("base64") };
  list.o.push({ type: "mesh", mesh: id, n, p: mid.map(nice), s: d.map(nice), mat });
}
const shape = (list, type, p, s, mat, more) => list.o.push({ type, p: p.map(nice), s: s.map(nice), ...more, mat });
// `colors` has names for the pieces without one, by their color
function file(dir, name, order, icon, make, colors) {
  const list = { o: [], mesh: {} };
  seed = 7;
  make(list);
  const o = list.o.map((q) => "  " + JSON.stringify({ ...q, g: 1, gn: name })).join(",\n"),
    mesh = Object.entries(list.mesh).map(([k, q]) => `  ${JSON.stringify(k)}: ${JSON.stringify(q)}`).join(",\n"),
    to = path.join(__dirname, "../models", dir);
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(
    path.join(to, name + ".silisium.json"),
    `{ "silisium": 1, "order": ${order},\n"button": ${JSON.stringify({ icon })},${colors ? `\n"colors": ${JSON.stringify(colors)},` : ""}\n"S": { "name": ${JSON.stringify(name)}, "o": [\n${o}\n] }${mesh ? `,\n"mesh": {\n${mesh}\n}` : ""} }\n`,
  );
  console.log(name.padEnd(16), list.o.length, "shapes,", Object.values(list.mesh).reduce((s, q) => s + Buffer.from(q.q, "base64").length / 18, 0), "triangles");
}
// ---------- nature ----------
function bareTree(list) {
  const t = [];
  (function branch(p, d, long, r, left) {
    const n = left > 4 ? 4 : left > 2 ? 3 : 2,
      points = [p],
      wide = [r];
    for (let i = 1; i <= n; i++) {
      // crooked, and the thin ones reach up again
      d = unit(add(add(d, [from(-1, 1), from(-0.7, 0.9), from(-1, 1)], left > 4 ? 0.09 : 0.24), [0, 1, 0], left < 3 ? 0.1 : 0));
      points.push(add(points.at(-1), d, long / n));
      wide.push(Math.max(r * (1 - (0.42 * i) / n), 0.011)); // thinner ones would have gaps in the picture
    }
    if (left == 6) wide[0] = r * 1.45; // wider at the root
    if (!left) wide[n] = 0.006;
    t.push(...pipe(points, wide, left > 4 ? 8 : left > 3 ? 5 : left > 2 ? 4 : 3));
    if (!left) return;
    const [u, v] = across(d),
      many = left == 6 ? 4 : left > 4 ? 3 : 2,
      turn = from(0, 7);
    for (let k = 0; k < many; k++) {
      const a = turn + (k / many) * 2 * Math.PI + from(-0.4, 0.4),
        out = k || left < 3 ? from(0.5, 1) : from(0.15, 0.35),
        // some grow out further down
        at = k > 1 ? points.at(-2) : points.at(-1);
      branch(at, unit(add(add(d, u, Math.cos(a) * out), v, Math.sin(a) * out)), long * from(0.66, 0.84), wide[n] * (k ? from(0.6, 0.8) : 0.95), left - 1);
    }
  })([0, 0, 0], [0.04, 1, 0], 1.9, 0.19, 6);
  model(list, t, "Bare tree", { tex: "wood", a: "#6f6154", b: "#3d342c", refl: 0, gloss: 0.08, k: 1.5, bump: "bark", rise: 0.35 });
}
function grass(list) {
  const t = [];
  for (let i = 0; i < 70; i++) {
    const a = from(0, 2 * Math.PI),
      r = 0.16 * Math.sqrt(dice()),
      out = [Math.cos(a), 0, Math.sin(a)],
      side = unit([from(-1, 1), 0, from(-1, 1)]),
      tall = from(0.22, 0.55),
      lean = from(0.1, 0.55) * tall,
      foot = out.map((v) => v * r),
      at = (k) => add(add(foot, out, lean * k * k), [0, tall * (k - 0.18 * k * k * (lean / tall)), 0]),
      w = from(0.005, 0.009);
    let was;
    for (const [k, f] of [[0, 1], [0.4, 0.85], [0.75, 0.5], [1, 0]]) {
      const now = [add(at(k), side, -w * f), add(at(k), side, w * f)];
      if (was) t.push([was[0], was[1], now[1]], ...(f ? [[was[0], now[1], now[0]]] : []));
      was = now;
    }
  }
  model(list, t, "Grass", { tex: "fade", a: "#a8a860", b: "#42521f", refl: 0, gloss: 0.1 });
}
function bush(list) {
  const twigs = [],
    leaves = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      up = 0.15 + 0.85 * ((i + 0.5) / 46),
      r = Math.sqrt(1 - up * up * 0.9),
      d = unit([Math.cos(a) * r, up, Math.sin(a) * r]),
      long = from(0.55, 0.85) * (1 - 0.15 * up),
      bend = [from(-0.1, 0.1), from(-0.02, 0.12), from(-0.1, 0.1)],
      at = (k) => add(add([0, 0, 0], d, long * k), bend, k * k);
    twigs.push(...pipe([0, 0.5, 1].map(at), [0.014, 0.009, 0.003], 3));
    for (let j = 0; j < 17; j++) {
      const p = add(at(0.3 + 0.7 * (j / 16)), [from(-1, 1), from(-1, 1), from(-1, 1)], 0.07),
        way = unit(add(d, [from(-1, 1), from(-0.6, 1), from(-1, 1)], 0.9)),
        [u] = across(way),
        v = cross(way, u),
        side = unit(add(u, v, from(-1, 1))),
        big = from(0.045, 0.085),
        tip = add(p, way, big * 1.5),
        mid = add(p, way, big * 0.7),
        fold = add(mid, cross(way, side), -big * 0.18);
      leaves.push([p, add(mid, side, big * 0.42), fold], [p, fold, add(mid, side, -big * 0.42)], [add(mid, side, big * 0.42), tip, fold], [fold, tip, add(mid, side, -big * 0.42)]);
    }
  }
  model(list, twigs, "Twigs", { a: "#54412f", refl: 0, gloss: 0.1 });
  // none of them in the ground
  for (const p of leaves.flat()) p[1] = Math.max(p[1], 0.005);
  model(list, leaves, "Leaves", { tex: "granite", a: "#5f7a35", b: "#2f4a1f", refl: 0, gloss: 0.25, k: 0.7 });
}
// a ball of triangles, where f gives how far out it is in each direction
function ball(times, f) {
  const g = (1 + Math.sqrt(5)) / 2,
    P = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let t = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((q) => q.map((i) => P[i]));
  for (let i = 0; i < times; i++)
    t = t.flatMap(([a, b, c]) => {
      const [p, q, r] = [[a, b], [b, c], [c, a]].map(([a, b]) => unit(add(a, b)));
      return [[a, p, r], [p, b, q], [r, q, c], [p, q, r]];
    });
  return t.map((q) => q.map(f));
}
function rock(list) {
  const cut = Array.from({ length: 26 }, () => [unit([from(-1, 1), from(-1, 1), from(-1, 1)]), from(0.72, 1)]),
    wave = Array.from({ length: 4 }, () => [[from(-5, 5), from(-5, 5), from(-5, 5)], from(0, 6)]),
    t = ball(3, (d) => {
      const r = Math.min(1.1, ...cut.map(([n, far]) => (dot(d, n) > 0.05 ? far / dot(d, n) : 9))) + 0.018 * wave.reduce((s, [k, a]) => s + Math.sin(dot(d, k) + a), 0);
      return [d[0] * r * 0.75, Math.max(0.3 + d[1] * r * 0.45, 0), d[2] * r * 0.6];
    }).filter(([a, b, c]) => Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-7);
  model(list, t, "Rock", { tex: "granite", a: "#8f8a82", b: "#57534d", refl: 0.01, gloss: 0.15, k: 1.6, bump: "bark", rise: 0.25 });
}
function flowers(list) {
  const green = [],
    white = [],
    yellow = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 0.05 + 0.045 * i,
      foot = [Math.cos(a) * r * 0.8, 0, Math.sin(a) * r * 0.8],
      tall = from(0.24, 0.42),
      lean = [Math.cos(a) * 0.05 + from(-0.03, 0.03), 0, Math.sin(a) * 0.05 + from(-0.03, 0.03)],
      at = (k) => add(add(foot, lean, k * k), [0, tall * k, 0]),
      up = unit(add([0, 1, 0], [from(-0.5, 0.5), 0, from(-0.9, 0.2)])),
      [u, v] = across(up),
      top = at(1),
      big = from(0.032, 0.045);
    green.push(...pipe([0, 0.5, 1].map(at), [0.005, 0.004, 0.003], 4));
    for (let j = 0; j < 3; j++) {
      const b = from(0, 6.3), d = [Math.cos(b), from(0.6, 1.3), Math.sin(b)], s = [-Math.sin(b) * 0.012, 0, Math.cos(b) * 0.012], p = at(0.05 + 0.15 * j), m = add(p, d, 0.05), e = add(p, [d[0], d[1] * 0.7, d[2]], 0.11);
      green.push([p, add(m, s), add(m, s, -1)], [add(m, s), e, add(m, s, -1)]);
    }
    for (let j = 0; j < 12; j++) {
      const b = (j / 12) * 2 * Math.PI, d = add(u.map((w) => w * Math.cos(b)), v, Math.sin(b)), s = cross(up, d), m = add(add(top, d, big * 0.75), up, 0.004), e = add(add(top, d, big * 1.15), up, from(-0.004, 0.006));
      white.push([add(top, d, big * 0.15), add(m, s, big * 0.2), add(m, s, -big * 0.2)], [add(m, s, big * 0.2), e, add(m, s, -big * 0.2)]);
    }
    yellow.push(...ball(1, (q) => add(add(top, up, 0.003), q.map((w, k) => w - up[k] * dot(q, up) * 0.5), big * 0.3)));
  }
  model(list, green, "Stems", { a: "#55752f", refl: 0, gloss: 0.15 });
  model(list, white, "Petals", { a: "#f1efe6", refl: 0, gloss: 0.15 });
  model(list, yellow, "Middles", { a: "#dba728", refl: 0, gloss: 0.1 });
}
const NATURE = "small-world";
file(NATURE, "Bare tree", 23, '<path d="M13 26V13M15 26V13M13 15L6 8M8 10V4M8 10H3M14 13V2M14 9l4-5M15 16l7-6M19 12h6M20 11l1-6"/>', bareTree);
file(NATURE, "Bush", 24, '<path d="M5 24q-4-4 0-8 0-6 6-6 4-6 8 0 6 0 5 6 3 5-1 8zM14 24v-8M14 20l-4-4M14 19l4-4"/>', bush);
file(NATURE, "Grass tuft", 25, '<path d="M14 25Q13 12 9 5M14 25q-4-9-10-12M14 25q0-13 5-21M14 25q3-10 10-13M14 25V8"/>', grass);
file(NATURE, "Flowers", 26, '<path d="M9 25q0-7 1-12M19 25q0-5-1-8M10 13l-4 1 2-4-2-4 4 1 4-1-2 4 2 4zM18 17l-3-1 2-3 2 1 3-1-1 3 1 3z"/>', flowers);
file(NATURE, "Rock", 27, '<path d="M3 23l3-10 7-6 8 4 4 12zM13 7l2 8 10 8M15 15L6 13M15 15l-4 8"/>', rock);
// ---------- machine parts ----------
const PAINTED = { a: "#8a8f8c", refl: 0.03, gloss: 0.35, shine: "worn", much: 0.9, k: 1.5 },
  DARK = { a: "#3b3f42", refl: 0.04, gloss: 0.35 },
  METAL = { a: "#8d9296", refl: 0.22, gloss: 0.6, blur: 0.4 },
  RUST = { tex: "rust", a: "#84878a", b: "#7c4526", refl: 0.06, gloss: 0.3, k: 1.3 };
// a rod between two places, and a box from its middle and half its size
const rod = (a, b, r, sides = 6) => pipe([a, b], [r, r], sides);
function block([x, y, z], [a, b, c]) {
  const p = (i, j, k) => [x + i * a, y + j * b, z + k * c];
  return [
    ...quad(p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), p(1, -1, -1)),
    ...quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)),
    ...quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)),
    ...quad(p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)),
    ...quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1)),
    ...quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)),
  ];
}
// the head of a bolt that looks at the camera
const bolt = (x, y, z, r = 0.022) => turnX(turned([[0, 0], [r, 0], [r, 0.014], [0, 0.018]], 6), -90).map((q) => q.map((p) => add(p, [x, y, z])));
function panel(list) {
  shape(list, "box", [0, 0.6, 0], [0.6, 0.6, 0.05], PAINTED);
  shape(list, "box", [-0.14, 0.76, -0.06], [0.36, 0.34, 0.03], PAINTED);
  shape(list, "box", [-0.14, 0.24, -0.06], [0.36, 0.1, 0.02], DARK);
  shape(list, "box", [0.42, 0.78, -0.055], [0.1, 0.32, 0.015], DARK);
  shape(list, "box", [0.42, 0.24, -0.06], [0.1, 0.1, 0.025], { a: "#c08a1e", refl: 0.03, gloss: 0.35, shine: "worn", k: 3 });
  const t = [];
  for (const x of [-0.54, 0, 0.54]) for (const y of [0.06, 1.14]) t.push(...bolt(x, y, -0.05));
  for (const x of [-0.54, 0.54]) for (const y of [0.42, 0.78]) if (x < 0) t.push(...bolt(x, y, -0.05));
  for (const x of [-0.45, 0.17]) for (const y of [0.47, 1.05]) t.push(...bolt(x, y, -0.09, 0.018));
  // a handle, and ribs to cool it
  t.push(...pipe([[0.1, 0.66, -0.09], [0.1, 0.66, -0.14], [0.1, 0.86, -0.14], [0.1, 0.86, -0.09]], 0.012, 6));
  for (let i = 0; i < 7; i++) t.push(...block([0.42, 0.52 + i * 0.087, -0.078], [0.085, 0.012, 0.012]));
  model(list, t, "Bolts", METAL);
}
function pipes(list) {
  const t = [],
    joint = (p, d, r) => {
      const [a, b] = [add(p, d, -0.035), add(p, d, 0.035)];
      t.push(...pipe([a, b], [r * 1.5, r * 1.5], 14));
    },
    // round corners
    way = (points, bend) => {
      const out = [points[0]];
      for (let i = 1; i + 1 < points.length; i++) {
        const [a, b] = [unit(sub(points[i - 1], points[i])), unit(sub(points[i + 1], points[i]))];
        for (let k = 0; k <= 6; k++) {
          const f = k / 6;
          out.push(add(add(points[i], a, bend * (1 - f) ** 2), b, bend * f ** 2));
        }
      }
      return [...out, points.at(-1)];
    };
  t.push(...pipe(way([[-0.3, 0, 0], [-0.3, 1.9, 0], [0.9, 1.9, 0], [0.9, 2.6, 0]], 0.28), 0.11, 14));
  joint([-0.3, 0.04, 0], [0, 1, 0], 0.11);
  joint([-0.3, 1, 0], [0, 1, 0], 0.11);
  joint([0.3, 1.9, 0], [1, 0, 0], 0.11);
  joint([0.9, 2.56, 0], [0, 1, 0], 0.11);
  t.push(...pipe(way([[0.12, 0, 0.02], [0.12, 1.5, 0.02], [0.5, 1.5, 0.02], [0.5, 0, 0.02]], 0.16), 0.055, 10));
  for (const x of [0.12, 0.5]) joint([x, 0.04, 0.02], [0, 1, 0], 0.055);
  // what holds them
  t.push(...block([0.1, 0.62, 0.13], [0.62, 0.035, 0.02]), ...block([0.3, 2.06, 0.13], [0.7, 0.035, 0.02]));
  model(list, t, "Pipes", RUST);
  // a valve with a wheel
  const w = [];
  const ring = Array.from({ length: 19 }, (_, i) => [-0.3 + 0.13 * Math.cos((i / 18) * 2 * Math.PI), 1, -0.24 + 0 * i].map((v, k) => (k == 1 ? 1 + 0.13 * Math.sin((i / 18) * 2 * Math.PI) : v)));
  w.push(...pipe(ring, 0.014, 6), ...rod([-0.3, 1, -0.08], [-0.3, 1, -0.26], 0.02, 8));
  for (const a of [0.5, 2.6, 4.7]) w.push(...rod([-0.3, 1, -0.24], [-0.3 + 0.13 * Math.cos(a), 1 + 0.13 * Math.sin(a), -0.24], 0.01));
  model(list, w, "Wheel", { tex: "rust", a: "#a03226", b: "#6a3a22", refl: 0.03, gloss: 0.4, k: 2 });
}
function vent(list) {
  shape(list, "box", [0, 0.45, 0.14], [0.6, 0.45, 0.02], DARK);
  for (const [p, s] of [[[0, 0.04, 0], [0.64, 0.04, 0.16]], [[0, 0.86, 0], [0.64, 0.04, 0.16]], [[-0.6, 0.45, 0], [0.04, 0.37, 0.16]], [[0.6, 0.45, 0], [0.04, 0.37, 0.16]]]) shape(list, "box", p, s, PAINTED);
  const t = [];
  for (let i = 0; i < 9; i++) t.push(...turnX(block([0, 0.13 + i * 0.08, -0.05], [0.56, 0.006, 0.055]), 38, [0, 0.13 + i * 0.08, -0.05]));
  for (const x of [-0.59, 0.59]) for (const y of [0.05, 0.85]) t.push(...bolt(x, y, -0.16));
  model(list, t, "Slats", METAL);
}
function antenna(list) {
  const t = [],
    at = (i, y) => {
      const a = (i / 3) * 2 * Math.PI, r = 0.42 - 0.052 * y;
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    };
  for (let i = 0; i < 3; i++) {
    t.push(...rod(at(i, 0), at(i, 6), 0.028));
    t.push(...block(add(at(i, 0), [0, 0.03, 0]), [0.09, 0.03, 0.09]));
    for (let k = 0; k < 10; k++) {
      const [y, z] = [k * 0.6, (k + 1) * 0.6];
      t.push(...rod(at(i, z), at(i + 1, z), 0.013, 4), ...(k % 2 ? rod(at(i, y), at(i + 1, z), 0.011, 4) : rod(at(i + 1, y), at(i, z), 0.011, 4)));
    }
  }
  t.push(...pipe([[0, 5.9, 0], [0, 7.2, 0], [0, 8.4, 0]], [0.035, 0.02, 0.008], 6));
  // short rods across it, as for television
  for (let k = 0; k < 6; k++) t.push(...rod([-0.5 + k * 0.035, 6.5, -0.35 + k * 0.17], [0.5 - k * 0.035, 6.5, -0.35 + k * 0.17], 0.011, 4));
  t.push(...rod([0, 6.5, -0.45], [0, 6.5, 0.6], 0.016, 5));
  for (const y of [4.1, 4.9]) for (const s of [-1, 1]) t.push(...rod([0, y, 0], [s * 0.55, y, 0], 0.014, 5), ...rod([s * 0.55, y - 0.3, 0], [s * 0.55, y + 0.3, 0], 0.03, 7));
  model(list, t, "Mast", RUST);
  shape(list, "sphere", [0, 6.03, -0.14], [0.06, 0.08, 0.06], { a: "#ff3020", glow: 0.9, gloss: 0.5, refl: 0.02 });
}
function ladder(list) {
  const t = [];
  for (const x of [-0.24, 0.24]) t.push(...pipe([[x, 0, 0], [x, 3.9, 0], [x, 4.1, 0.07], [x, 4.15, 0.25]], 0.025, 8));
  for (let i = 0; i < 13; i++) t.push(...rod([-0.24, 0.3 + i * 0.3, 0], [0.24, 0.3 + i * 0.3, 0], 0.016));
  for (const y of [0.45, 2.1, 3.75]) for (const x of [-0.24, 0.24]) t.push(...rod([x, y, 0], [x, y, 0.25], 0.016), ...block([x, y, 0.25], [0.05, 0.05, 0.008]));
  model(list, t, "Ladder", RUST);
}
function leg(list) {
  const t = [],
    foot = [0, 0.1, -0.75];
  t.push(...turned([[0, 0], [0.3, 0], [0.34, 0.03], [0.3, 0.07], [0.1, 0.1], [0, 0.1]], 20, [0, 0, -0.75]));
  t.push(...rod([0, 1.45, 0.3], [0, 0.72, -0.235], 0.085, 14), ...rod([-0.28, 1.45, 0.3], [-0.03, 0.72, -0.25], 0.032, 8), ...rod([0.28, 1.45, 0.3], [0.03, 0.72, -0.25], 0.032, 8));
  t.push(...block([0, 1.48, 0.3], [0.4, 0.05, 0.12]), ...ball(1, (d) => add([0, 0.14, -0.75], d, 0.075)));
  t.push(...rod([0, 1.45, 0.06], [0, 0.55, -0.38], 0.022, 8));
  model(list, t, "Leg", { a: "#a9aeb0", refl: 0.05, gloss: 0.4 });
  // the part that slides in
  model(list, [...rod([0, 0.78, -0.191], foot, 0.05, 12)], "Piston", { a: "#dfe5ea", refl: 0.6, gloss: 1 });
}
function dish(list) {
  const tilt = (t) => turnX(t, -52, [0, 1.75, 0]).map((q) => q.map((p) => add(p, [0, 0, -0.15]))),
    R = 1.3,
    deep = (r) => 1.75 + 0.3 * (r / R) ** 2,
    rs = [0, 0.2, 0.42, 0.64, 0.86, 1.08, R],
    // the inside, the edge and the outside, which is a bit thicker
    bowl = turned([...rs.map((r) => [r, deep(r)]), [R + 0.03, deep(R) + 0.01], [R + 0.03, deep(R) - 0.03], ...rs.slice(0, -1).reverse().map((r) => [r, deep(r) - 0.04])], 36),
    t = [],
    top = [0, 2.75, 0];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * Math.PI + 0.5;
    t.push(...rod([Math.sin(a) * 1.1, deep(1.1), Math.cos(a) * 1.1], top, 0.016, 5));
  }
  t.push(...turned([[0, 2.66], [0.06, 2.66], [0.1, 2.72], [0.1, 2.9], [0, 2.92]], 12), ...turned([[0, 1.48], [0.2, 1.48], [0.24, 1.72], [0, 1.72]], 14));
  // ribs behind it
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI, p = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    t.push(...rod(p(0.2, 1.6), p(1.15, deep(1.15) - 0.06), 0.018, 5));
  }
  model(list, tilt(bowl), "Dish", { tex: "rust", a: "#d3d4cc", b: "#8a6a4a", refl: 0.02, gloss: 0.3, k: 0.45 });
  const foot = [...turned([[0, 0], [0.42, 0], [0.42, 0.07], [0.16, 0.12], [0.13, 1.35], [0.2, 1.38], [0.2, 1.5], [0, 1.5]], 18), ...rod([-0.26, 1.6, 0.05], [0.26, 1.6, 0.05], 0.07, 10)];
  for (const s of [-1, 1]) foot.push(...block([s * 0.24, 1.55, 0.03], [0.03, 0.2, 0.12]));
  model(list, [...tilt(t), ...foot], "Mount", RUST);
}
const MACHINES = "machines";
file(MACHINES, "Panel", 1, '<path d="M4 4h20v20H4zM7 7h10v9H7zM7 19h10v2H7zM20 7h1M20 10h1M20 13h1M20 16h1M20 20h1"/>', panel, { Plates: PAINTED.a, Dark: DARK.a, Button: "#c08a1e" });
file(MACHINES, "Pipes", 2, '<path d="M5 26V11q0-5 5-5h6V2M11 26V15q0-3 3-3h2M3 20h10M16 4h4v10h-4zM20 7h5M20 11h5"/>', pipes);
file(MACHINES, "Vent", 3, '<path d="M4 5h20v18H4zM7 9h14M7 12h14M7 15h14M7 18h14"/>', vent, { Frame: PAINTED.a, Inside: DARK.a });
file(MACHINES, "Antenna", 4, '<path d="M14 2v7M9 26l4-17h2l4 17M12 14h4l-6 7h8M10 21l6-7M8 5h12M10 7h8"/>', antenna, { Lamp: "#ff3020" });
file(MACHINES, "Ladder", 5, '<path d="M9 2v24M19 2v24M9 6h10M9 10h10M9 14h10M9 18h10M9 22h10"/>', ladder);
file(MACHINES, "Landing leg", 6, '<path d="M8 3h14v3H8zM18 6l-8 15M9 6l5 8M4 24q6-5 12 0z"/>', leg);
file(MACHINES, "Satellite dish", 7, '<path d="M5 5q-2 12 12 14zM11 12l7-7M17 4l2 2M12 18l-2 7h8l-3-6M7 25h14"/>', dish);
// ---------- office ----------
const LACQUER = { tex: "wood", a: "#7a2c1a", b: "#3a120b", refl: 0.12, gloss: 1.1, k: 1.2 },
  BRASS = { a: "#d8b04c", b: "#7a5a1e", refl: 0.45, gloss: 0.9, blur: 0.12 },
  LEATHER = { tex: "granite", a: "#3a2018", b: "#2d1811", refl: 0.04, gloss: 0.5, k: 5, bump: "bark", rise: 0.08 },
  CHROME = { a: "#c4cace", refl: 0.55, gloss: 1, blur: 0.1 },
  BLACK = { a: "#1b1b1e", refl: 0.06, gloss: 0.6 };
// the points of a rectangle with round corners, half as wide as w and half as high as h, the way the clock goes
function rounded(w, h, r, n = 4) {
  const out = [];
  for (const [i, [x, y]] of [[1, 1], [1, -1], [-1, -1], [-1, 1]].entries())
    for (let k = 0; k <= n; k++) {
      const a = ((i + k / n) * Math.PI) / 2;
      out.push([x * (w - r) + Math.sin(a) * r, y * (h - r) + Math.cos(a) * r]);
    }
  return out;
}
// rings with as many points each, from the front to the back. The ends are closed from their middles, if `closed`
function loft(rings, closed = true) {
  const out = [],
    n = rings[0].length,
    mid = (r) => r.reduce((s, p) => add(s, p, 1 / n), [0, 0, 0]);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) out.push(...quad(rings[i][k], rings[i + 1][k], rings[i + 1][(k + 1) % n], rings[i][(k + 1) % n]));
  if (closed) for (const [r, back] of [[rings[0], 0], [rings.at(-1), 1]]) for (let k = 0, m = mid(r); k < n; k++) out.push(back ? [m, r[(k + 1) % n], r[k]] : [m, r[k], r[(k + 1) % n]]);
  return out;
}
// an outline [x, y], the way the clock goes, as thick as from z to back
const thick = (outline, z, back) => loft([z, back].map((d) => outline.map(([x, y]) => [x, y, d])));
// an outline [z, y] seen from the right, from x to -x
const wedge = (outline, x) => loft([x, -x].map((d) => outline.map(([z, y]) => [d, y, z])));
// Flat rectangles [x, y, wide, high] from the corner down to the left. put gives the place of a point
const tiles = (a, put) => a.flatMap(([x, y, w, h]) => quad(put(x, y), put(x, y + h), put(x + w, y + h), put(x + w, y)));
// Letters of 3 x 5 squares. Each digit is a row from the top, with 4, 2 and 1 for the squares from the left
const FONT = { A: 25755, B: 65656, C: 34443, D: 65556, E: 74647, F: 74644, G: 34553, H: 55755, I: 72227, J: 11152, K: 55655, L: 44447, M: 57755, N: 65555, O: 25552, P: 65644, Q: 25563, R: 65655, S: 34216, T: 72222, U: 55557, V: 55552, W: 55775, X: 55255, Y: 55222, Z: 71247, 0: 75557, 1: 26227, 2: 61247, 3: 61216, 4: 55711, 5: 74616, 6: 34757, 7: 71222, 8: 75757, 9: 75716, ".": "00002", ":": "02020", ">": 42124, "-": "00700", "+": "02720", "/": 11244 };
// the rectangles of a text from its corner up to the left, where a square is px wide and as high as tall
function letters(text, x, y, px, tall = px) {
  const out = [];
  [...text].forEach((c, i) => [...String(FONT[c] ?? "00000")].forEach((row, j) => {
    for (const [v, from, many] of { 1: [[1, 2, 1]], 2: [[2, 1, 1]], 3: [[3, 1, 2]], 4: [[4, 0, 1]], 5: [[4, 0, 1], [1, 2, 1]], 6: [[6, 0, 2]], 7: [[7, 0, 3]] }[row] || [])
      if (v) out.push([x + (i * 4 + from) * px, y - (j + 1) * tall, many * px, tall]);
  }));
  return out;
}
const onFront = (z) => (x, y) => [x, y, z],
  onTop = (y) => (x, z) => [x, y, z];
function desk(list) {
  const handles = [];
  shape(list, "box", [0, 0.735, 0], [0.92, 0.025, 0.44], LACQUER);
  shape(list, "box", [0, 0.7, 0], [0.885, 0.01, 0.405], BRASS);
  for (const s of [-1, 1]) {
    shape(list, "box", [s * 0.64, 0.37, 0], [0.23, 0.32, 0.39], LACQUER);
    shape(list, "box", [s * 0.64, 0.025, 0], [0.215, 0.025, 0.37], BLACK);
    // drawers on the side of the one who sits there
    for (const [y, h] of [[0.59, 0.075], [0.42, 0.075], [0.19, 0.135]]) {
      shape(list, "box", [s * 0.64, y, 0.395], [0.205, h, 0.01], { ...LACQUER, a: "#8f3a22" });
      handles.push(...pipe([[s * 0.64 - 0.06, y, 0.4], [s * 0.64 - 0.06, y, 0.43], [s * 0.64 + 0.06, y, 0.43], [s * 0.64 + 0.06, y, 0.4]], 0.006, 8));
    }
    // a frame on the front
    for (const [x, y, w, h] of [[0, 0.6, 0.17, 0.004], [0, 0.14, 0.17, 0.004], [-0.17, 0.37, 0.004, 0.234], [0.17, 0.37, 0.004, 0.234]]) handles.push(...block([s * 0.64 + x, y, -0.39], [w, h, 0.005]));
  }
  shape(list, "box", [0, 0.43, -0.33], [0.41, 0.26, 0.015], { ...LACQUER, a: "#8f3a22" });
  shape(list, "box", [0, 0.762, 0.14], [0.36, 0.003, 0.24], { ...LEATHER, a: "#1f3a2c", b: "#12241b" });
  model(list, handles, "Handles", BRASS);
}
function chair(list) {
  const t = [],
    wheels = [],
    soft = (p, s, edge, more) => shape(list, "rbox", p, s, LEATHER, { edge, ...more });
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * 2 * Math.PI,
      at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    t.push(...pipe([at(0.02, 0.125), at(0.16, 0.115), at(0.3, 0.08)], [0.03, 0.024, 0.016], 8));
    for (const s of [-1, 1]) wheels.push(...rod(add(at(0.3, 0.03), [Math.cos(a), 0, -Math.sin(a)], s * 0.008), add(at(0.3, 0.03), [Math.cos(a), 0, -Math.sin(a)], s * 0.026), 0.03, 14));
  }
  t.push(...turned([[0, 0.09], [0.045, 0.09], [0.045, 0.15], [0.028, 0.16], [0.028, 0.33], [0, 0.33]], 18), ...block([0, 0.335, 0], [0.14, 0.012, 0.14]));
  // what holds the back, and the arms
  t.push(...pipe([[0, 0.34, 0.1], [0, 0.34, 0.28], [0, 0.42, 0.34], [0, 0.72, 0.385]], 0.016, 8));
  for (const s of [-1, 1]) {
    t.push(...pipe([[s * 0.2, 0.345, 0.02], [s * 0.32, 0.345, 0.02], [s * 0.325, 0.4, 0.02], [s * 0.325, 0.64, 0.02]], 0.014, 8));
    soft([s * 0.325, 0.655, 0.03], [0.035, 0.025, 0.17], 0.9);
  }
  soft([0, 0.4, 0], [0.28, 0.06, 0.28], 0.75);
  // the back leans away, and has one roll above the other
  for (let i = 0; i < 4; i++) soft([0, 0.56 + i * 0.165, 0.275 + i * 0.028], [0.265 - (i > 2 ? 0.02 : 0), 0.092, 0.06], 0.85, { rx: 10 });
  model(list, t, "Base", CHROME);
  model(list, wheels, "Wheels", BLACK);
}
function phone(list) {
  const top = (z) => 0.035 + ((z + 0.11) / 0.22) * 0.045,
    PHONE = { a: "#d9cfb8", refl: 0.03, gloss: 0.6 },
    // what stands on the sloping top
    lid = (x, z, w, d, h) => wedge([[z - d, top(z - d) - 0.002], [z - d, top(z - d) + h], [z + d, top(z + d) + h], [z + d, top(z + d) - 0.002]], w).map((q) => q.map((p) => add(p, [x, 0, 0])));
  model(list, wedge([[-0.11, 0], [-0.11, 0.03], [-0.105, 0.035], [0.105, 0.08], [0.11, 0.075], [0.11, 0]], 0.105), "Phone", PHONE);
  const keys = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) keys.push(...lid(0.01 + i * 0.03, -0.065 + j * 0.026, 0.011, 0.009, 0.006));
  for (let i = 0; i < 4; i++) keys.push(...lid(-0.005 + i * 0.027, 0.085, 0.01, 0.007, 0.005));
  model(list, keys, "Keys", { a: "#f2efe6", refl: 0.03, gloss: 0.5 });
  model(list, lid(0.04, 0.052, 0.05, 0.012, 0.0015), "Display", { a: "#3d4a34", refl: 0.1, gloss: 1 });
  // the receiver lies along the left side, with a round end in each of two holes
  const h = [],
    at = (z, up) => [-0.063, top(z) + up, z];
  h.push(...loft([[-0.088, 0.032, 0.012], [-0.06, 0.036, 0.012], [-0.03, 0.045, 0.009], [0, 0.048, 0.009], [0.03, 0.045, 0.009], [0.06, 0.036, 0.012], [0.088, 0.032, 0.012]].map(([z, up, r]) => rounded(0.022, r, r * 0.8).map(([x, y]) => add(at(z, up), [x, y, 0])))));
  for (const z of [-0.07, 0.07]) h.push(...turned([[0, 0], [0.026, 0], [0.03, 0.01], [0.027, 0.036], [0, 0.038]], 20, at(z, 0)));
  model(list, h, "Receiver", PHONE);
  // the cord is a coil that lies on the table
  const way = (k) => [-0.115 - 0.055 * Math.sin(k * Math.PI), 0.0095, -0.07 + 0.16 * k],
    cord = Array.from({ length: 26 * 8 + 1 }, (_, i) => {
      const a = (i / 8) * 2 * Math.PI;
      return add(way(i / 208), [Math.cos(a) * 0.0065, Math.sin(a) * 0.0065, 0]);
    });
  model(list, pipe(cord, 0.0022, 4), "Cord", { ...PHONE, a: "#a89f8a" });
}
function screen(list) {
  const CASE = { a: "#cfc8b4", refl: 0.02, gloss: 0.3 },
    ring = (w, h, r, z, y = 0.245) => rounded(w, h, r).map(([x, v]) => [x, y + v, z]);
  model(list, loft([ring(0.155, 0.118, 0.02, -0.15), ring(0.165, 0.128, 0.02, -0.17), ring(0.19, 0.16, 0.014, -0.17), ring(0.195, 0.165, 0.018, -0.165), ring(0.195, 0.165, 0.018, -0.04), ring(0.18, 0.15, 0.03, -0.03), ring(0.12, 0.1, 0.03, 0.17), ring(0.11, 0.09, 0.03, 0.18)], false), "Case", CASE);
  model(list, [...turned([[0, 0], [0.13, 0], [0.135, 0.008], [0.12, 0.022], [0.07, 0.035], [0.07, 0.085], [0, 0.085]], 28), ...thick(ring(0.11, 0.09, 0.03, 0).map(([x, y]) => [x, y]), 0.175, 0.182)], "Stand", CASE);
  const bulge = (x, y) => -0.156 + 0.35 * (x * x + (y - 0.245) ** 2);
  glassAnd(list, bulge, 0.158, 0.121, 0.245, [
    ...letters("SILISIUM", -0.13, 0.342, 0.0036),
    ...letters("09:41", 0.06, 0.342, 0.0036),
    ...[["STEEL", "104.5", "+2.1"], ["GOLD", "388.0", "-0.4"], ["OIL", "21.60", "+1.3"], ["BANKS", "77.25", "+0.8"]].flatMap(([a, b, c], i) => [...letters(a, -0.13, 0.305 - i * 0.021, 0.0026), ...letters(b, -0.06, 0.305 - i * 0.021, 0.0026), ...letters(c, 0.015, 0.305 - i * 0.021, 0.0026)]),
    // in pieces, since a long one goes into the glass
    ...Array.from({ length: 13 }, (_, i) => [-0.13 + i * 0.02, 0.316, 0.02, 0.0014]),
    // a chart that goes up
    ...[3, 4, 3.4, 5, 6, 5.2, 7, 8.4, 7.6, 9, 10.5, 9.8, 12].map((h, i) => [-0.13 + i * 0.0205, 0.148, 0.013, h * 0.0052]),
  ], { a: "#ffb02e", glow: 0.9 });
  model(list, block([0.15, 0.096, -0.172], [0.006, 0.003, 0.002]), "Light", { a: "#58e070", glow: 0.9 });
}
// dark glass that bulges, w and h to each side of 0, y, with rectangles that glow on it. f(x, y) is its z
function glassAnd(list, f, w, h, y, lit, mat) {
  const n = 10,
    at = (i, j) => [(i / n * 2 - 1) * w, y + (j / n * 2 - 1) * h],
    put = (d) => ([a, b]) => [a, b, f(a, b) - d],
    t = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) t.push(...quad(...[at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)].map(put(0))));
  model(list, t, "Glass", { a: "#10130f", refl: 0.1, gloss: 1.2 });
  model(list, tiles(lit, (a, b) => put(0.0012)([a, b])), "Letters", { refl: 0, gloss: 0, ...mat });
}
function deskLamp(list) {
  model(list, [...turned([[0, 0], [0.095, 0], [0.095, 0.012], [0.08, 0.016], [0.08, 0.026], [0.03, 0.034], [0.014, 0.05], [0.011, 0.14], [0.018, 0.15], [0.011, 0.16], [0.009, 0.33], [0, 0.33]], 28), ...rod([-0.125, 0.325, 0], [0.125, 0.325, 0], 0.006, 10), ...[-1, 1].flatMap((s) => ball(1, (d) => add([s * 0.128, 0.325, 0], d, 0.011))), ...pipe([[0.04, 0.3, -0.03], [0.04, 0.2, -0.03]], 0.0015, 4), ...ball(1, (d) => add([0.04, 0.197, -0.03], d, 0.006))], "Brass", BRASS);
  // a green half pipe, which is thicker than a sheet so no light comes through
  const arc = (r, x) => Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * Math.PI;
      return [x, 0.292 + Math.sin(a) * r * 0.8, -Math.cos(a) * r];
    }),
    ring = (x, k) => [...arc(0.075 * k, x), ...arc(0.07 * k, x).reverse()];
  model(list, [...loft([ring(0.12, 1), ring(-0.12, 1)], false), ...[-1, 1].flatMap((s) => { const a = arc(0.075, s * 0.12); return a.slice(1).map((p, i) => [[s * 0.12, 0.292, 0], a[i], p]); })], "Shade", { a: "#0f6a41", refl: 0.14, gloss: 1.2, glow: 0.12 });
  list.o.push({ type: "cyl", n: "Lamp", p: [0, 0.302, 0], s: [0.014, 0.085, 0.014], rz: 90, light: 1, lc: "#ffd9a0", reach: 4, mat: { a: "#fff0d0", glow: 1 } });
}
function newspaper(list) {
  // folded once, with loose edges
  const t = [];
  for (let i = 0; i < 5; i++) t.push(...block([from(-0.002, 0.002), 0.0015 + i * 0.0028, (i % 2 ? 0.0015 : -0.0015) + from(-0.001, 0.001)], [0.148, 0.0011, 0.195]));
  t.push(...pipe([[-0.148, 0.0071, 0.194], [0.148, 0.0071, 0.194]], 0.0067, 8));
  model(list, t, "Paper", { a: "#ded8c6", refl: 0, gloss: 0.05 });
  const ink = [
    ...letters("SILISIUM TIMES", -0.129, 0.178, 0.0047, 0.006),
    [-0.135, 0.14, 0.27, 0.0015],
    [-0.135, 0.129, 0.27, 0.0008],
    ...letters("MARKETS SOAR", -0.1295, 0.12, 0.0055, 0.0075),
  ];
  // lines in columns, with room for a picture
  for (let c = 0; c < 4; c++) for (let i = 0; i < 27; i++) {
    const z = 0.07 - i * 0.0093;
    if ((c == 1 || c == 2) && i < 13) continue;
    ink.push([-0.135 + c * 0.069, z, i % 7 == 6 ? 0.035 : 0.062 - from(0, 0.004), 0.0032]);
  }
  model(list, tiles(ink, onTop(0.0145)), "Ink", { a: "#2b2926", refl: 0, gloss: 0.05 });
  // a town under a grey sky
  const photo = [[-0.066, -0.045, 0.131, 0.118]],
    town = [0.03, 0.05, 0.085, 0.06, 0.1, 0.07, 0.045, 0.078, 0.04].map((h, i) => [-0.066 + i * 0.01456, -0.045, 0.0146, h]);
  model(list, tiles(photo, onTop(0.0145)), "Photo", { a: "#a29d90", refl: 0, gloss: 0.05 });
  model(list, tiles(town, onTop(0.0155)), "Town", { a: "#55514a", refl: 0, gloss: 0.05 });
}
function coffee(list) {
  const CHINA = { a: "#f1ede4", refl: 0.06, gloss: 1 };
  model(list, [...turned([[0, 0], [0.045, 0], [0.05, 0.004], [0.078, 0.014], [0.08, 0.017], [0.076, 0.018], [0.045, 0.009], [0, 0.008]], 36)], "Saucer", CHINA);
  model(list, [...turned([[0, 0.009], [0.026, 0.009], [0.028, 0.014], [0.038, 0.03], [0.042, 0.055], [0.043, 0.082], [0.041, 0.083], [0.039, 0.08], [0.038, 0.055], [0.034, 0.03], [0, 0.02]], 36), ...pipe(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [0.039 + Math.sin(a) * 0.027, 0.05 + Math.cos(a) * 0.02, 0]; }), 0.0042, 8)], "Cup", CHINA);
  model(list, turned([[0.0385, 0.072], [0, 0.072]], 36), "Coffee", { a: "#2a1408", refl: 0.1, gloss: 1.2 });
}
function blinds(list) {
  const t = [],
    cords = [];
  for (let i = 0; i < 34; i++) t.push(...turnX(block([0, 0.06 + i * 0.0435, 0], [0.7, 0.0012, 0.025]), -28, [0, 0.06 + i * 0.0435, 0]));
  model(list, t, "Slats", { a: "#d8d0bc", refl: 0.05, gloss: 0.6 });
  for (const x of [-0.5, 0, 0.5]) for (const z of [-0.026, 0.026]) cords.push(...rod([x, 0.02, z], [x, 1.55, z], 0.0016, 4));
  cords.push(...rod([0.6, 0.55, -0.045], [0.6, 1.55, -0.045], 0.0016, 4), ...turned([[0, 0], [0.008, 0], [0.004, 0.04], [0, 0.04]], 8, [0.6, 0.52, -0.045]), ...rod([-0.6, 0.7, -0.045], [-0.6, 1.55, -0.045], 0.0045, 6));
  model(list, cords, "Cords", { a: "#b9b09a", refl: 0.02, gloss: 0.3 });
  shape(list, "box", [0, 1.57, 0], [0.71, 0.03, 0.035], { a: "#c9c0aa", refl: 0.05, gloss: 0.6 });
  shape(list, "box", [0, 0.014, 0], [0.7, 0.014, 0.022], { a: "#c9c0aa", refl: 0.05, gloss: 0.6 });
}
const OFFICE = "office";
file(OFFICE, "Desk", 1, '<path d="M2 9h24v3H2zM4 12h7v12H4zM17 12h7v12h-7zM6 16h3M19 16h3M6 20h3M19 20h3M11 19h6"/>', desk, { Wood: LACQUER.a, Front: "#8f3a22", Edge: BRASS.a, Feet: BLACK.a, Leather: "#1f3a2c" });
file(OFFICE, "Office chair", 2, '<path d="M9 2h10v11H9zM7 14h14v4H7zM9 6h10M9 9h10M14 18v4M7 26l7-4 7 4M14 22v4M5 9v5M23 9v5"/>', chair, { Leather: LEATHER.a });
file(OFFICE, "Phone", 3, '<path d="M4 9q10-7 20 0v4h-5v-3H9v3H4zM8 14h12l4 10H4zM11 17h1M14 17h1M17 17h1M10 20h1M14 20h1M18 20h1"/>', phone);
file(OFFICE, "Screen", 4, '<path d="M3 4h22v16H3zM6 7h16v10H6zM8 15v-2M11 15v-4M14 15v-3M17 15v-5M20 15V9M11 20v3h6v-3M8 24h12"/>', screen);
file(OFFICE, "Desk lamp", 5, '<path d="M4 11q0-7 10-7t10 7zM14 11v12M8 24h12M18 11v4"/>', deskLamp);
file(OFFICE, "Newspaper", 6, '<path d="M4 4h20v20H4zM7 8h14M7 12h6v5H7zM16 12h5M16 15h5M16 18h5M7 21h14"/>', newspaper);
file(OFFICE, "Coffee", 7, '<path d="M6 11h13v7q0 5-5 5h-3q-5 0-5-5zM19 13h2q3 0 3 3t-3 3h-2M4 25h18M10 8q-2-2 0-5M15 8q-2-2 0-5"/>', coffee);
file(OFFICE, "Blinds", 8, '<path d="M3 3h22v3H3zM4 9h20M4 12h20M4 15h20M4 18h20M4 21h20M3 24h22M8 6v18M20 6v18"/>', blinds, { Rails: "#c9c0aa" });
// ---------- deco ----------
const STONE = { tex: "marble", a: "#1d1c24", b: "#8f8570", refl: 0.14, gloss: 0.9, k: 0.7 },
  IVORY = { a: "#d9c9a4", refl: 0.03, gloss: 0.4 },
  GREEN = { a: "#123f3b", refl: 0.1, gloss: 0.9 },
  GLOW = { a: "#ffdf9c", glow: 0.9 };
// rays like those of the sun from x, y, between two angles in degrees, where 0 is straight up. far(i) is how long each is
function rays(x, y, from, to, n, near, far, z, back, w) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180,
      [s, c] = [Math.sin(a), Math.cos(a)],
      at = (r, side) => [x + s * r + c * side, y + c * r - s * side],
      r = far(i);
    out.push(...thick([at(near, -w * 0.3), at(r, -w), at(r + w * 1.5, 0), at(r, w), at(near, w * 0.3)], z, back));
  }
  return out;
}
const round = (x, y, r, n = 48) => Array.from({ length: n }, (_, i) => [x + r * Math.sin((i / n) * 2 * Math.PI), y + r * Math.cos((i / n) * 2 * Math.PI)]);
// a flat ring that stands, from the radius r to R
const hoop = (x, y, r, R, z, back, n = 48) => loft([[r, back], [r, z], [R, z], [R, back]].map(([q, d]) => round(x, y, q, n).map((p) => [...p, d])).reverse(), false);
function lobby(list) {
  const gold = [],
    lamps = [],
    box = (p, s, mat) => shape(list, "box", p, s, mat);
  box([0, 0.005, 0], [5, 0.005, 4], STONE);
  for (const s of [-1, 1]) box([s * 5.1, 2.5, 0], [0.1, 2.5, 4], IVORY);
  box([0, 2.5, 4.1], [5.2, 2.5, 0.1], IVORY);
  // dark stone along the floor, and the ceiling in three steps with light behind each
  for (const s of [-1, 1]) box([s * 4.97, 0.45, 0], [0.03, 0.44, 4], STONE);
  box([0, 0.45, 3.97], [4.94, 0.44, 0.03], STONE);
  box([0, 5.1, 0.1], [5.2, 0.1, 4.1], IVORY);
  for (let i = 0; i < 2; i++) {
    const [x, y, z] = [4.3 - i * 0.55, 4.55 + i * 0.22, 3.4 - i * 0.55];
    for (const s of [-1, 1]) box([s * (x + 5) / 2, y + 0.11, 0], [(5 - x) / 2, 0.11, 4], IVORY);
    box([0, y + 0.11, (z + 4) / 2], [x, 0.11, (4 - z) / 2], IVORY);
    for (const s of [-1, 1]) lamps.push(...block([s * (x - 0.012), y + 0.19, (z - 4) / 2], [0.012, 0.02, (z + 4) / 2]));
    lamps.push(...block([0, y + 0.19, z - 0.012], [x - 0.024, 0.02, 0.012]));
  }
  // pillars that get thinner in steps, at the back and along the sides
  const pillar = (x, z, back) => {
    for (let i = 0; i < 3; i++) {
      const [w, d, h] = [0.34 - i * 0.09, 0.07 + i * 0.06, 2.27 - (2 - i) * 0.22];
      box([x - (back ? 0 : Math.sign(x) * d), h, z - (back ? d : 0)], back ? [w, h, d] : [d, h, w], GREEN);
    }
    // gold lines up the middle, and a lamp like a fan
    for (const k of [-0.09, 0, 0.09]) gold.push(...(back ? block([x + k, 2.27, z - 0.385], [0.008, 2.27, 0.006]) : block([x - Math.sign(x) * 0.385, 2.27, z + k], [0.006, 2.27, 0.008])));
    const put = (t) => t.map((q) => q.map(([a, b, c]) => (back ? [x + a, 2.35 + b, z - 0.39 + c] : [x - Math.sign(x) * (0.39 - c), 2.35 + b, z + a * Math.sign(x)])));
    lamps.push(...put(rays(0, 0, -60, 60, 5, 0.06, (i) => [0.36, 0.48, 0.56, 0.48, 0.36][i], -0.1, -0.01, 0.055)));
    gold.push(...put([...thick([[-0.17, 0.08], [0.17, 0.08], [0.1, -0.08], [0, -0.22], [-0.1, -0.08]], -0.13, 0)]));
  };
  for (const s of [-1, 1]) {
    pillar(s * 2, 4, true);
    pillar(s * 4.5, 4, true);
    for (const z of [-2.9, 0.4]) pillar(s * 5, z, false);
  }
  // gold along the walls, and a sun in the floor
  for (const y of [0.9, 0.95]) {
    gold.push(...block([0, y, 3.945], [4.94, 0.008, 0.006]));
    for (const s of [-1, 1]) gold.push(...block([s * 4.945, y, 0], [0.006, 0.008, 4]));
  }
  const floor = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 2 * Math.PI, r = i % 2 ? 1.75 : 2.5, w = 0.055, at = (q, e) => [Math.sin(a + e) * q, 0.013, Math.cos(a + e) * q];
    floor.push([at(0.6, 0), at(r * 0.8, -w), at(r, 0)], [at(0.6, 0), at(r, 0), at(r * 0.8, w)]);
  }
  for (const [r, R] of [[0.42, 0.5], [2.62, 2.67], [2.74, 2.86]]) for (let i = 0; i < 64; i++) {
    const at = (q, k) => [Math.sin((k / 32) * Math.PI) * q, 0.013, Math.cos((k / 32) * Math.PI) * q];
    floor.push(...quad(at(r, i), at(R, i), at(R, i + 1), at(r, i + 1)));
  }
  model(list, gold, "Gold", BRASS);
  model(list, floor, "Sun", { ...BRASS, refl: 0.3 });
  model(list, lamps, "Lamps", GLOW);
  // what lights up the room: two unseen lamps under the ceiling
  for (const s of [-1, 1]) list.o.push({ type: "sphere", n: "Light", p: [s * 2.4, 3.5, -0.4], s: [0.06, 0.06, 0.06], unseen: true, light: 1.7, lc: "#ffdca8", reach: 18, mat: GLOW });
}
function elevator(list) {
  const gold = [];
  // a frame in steps
  for (let i = 0; i < 3; i++) {
    const [x, h, d] = [0.72 + i * 0.16, 2.5 + (2 - i) * 0.14, 0.17 - i * 0.045];
    for (const s of [-1, 1]) shape(list, "box", [s * (x + 0.08), h / 2, 0.1 - d], [0.08, h / 2, d], STONE);
    gold.push(...[-1, 1].flatMap((s) => block([s * (x + 0.15), h / 2, 0.1 - 2 * d], [0.01, h / 2, 0.008])));
  }
  shape(list, "box", [0, 2.5, -0.07], [0.72, 0.28, 0.17], STONE);
  shape(list, "box", [0, 1.12, 0.09], [0.72, 1.12, 0.01], BLACK);
  // two doors, with half a sun on each
  for (const s of [-1, 1]) {
    shape(list, "box", [s * 0.361, 1.11, 0.04], [0.357, 1.11, 0.02], GREEN, { n: s < 0 ? "Left door" : "Right door" });
    const t = rays(0, 0.75, s * 6, s * 174, 15, 0.2, (i) => {
      // as far as the edge of the door
      const a = ((6 + (168 * i) / 14) * Math.PI) / 180;
      return Math.min(0.62 / Math.sin(a), Math.cos(a) > 0 ? 1.34 / Math.cos(a) : 0.62 / -Math.cos(a));
    }, 0.008, 0.021, 0.014);
    t.push(...thick(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [s * (0.006 + Math.sin(a) * 0.17), 0.75 + Math.cos(a) * 0.17]; })[s < 0 ? "reverse" : "slice"](), 0.004, 0.021));
    for (const [x, y, w, h] of [[0.36, 0.035, 0.33, 0.008], [0.36, 2.185, 0.33, 0.008], [0.03, 1.11, 0.006, 1.08], [0.69, 1.11, 0.006, 1.08]]) t.push(...block([s * x, y, 0.016], [w, h, 0.006]));
    model(list, t, s < 0 ? "Left sun" : "Right sun", BRASS);
  }
  // the half clock that shows which floor it is on
  const face = Array.from({ length: 25 }, (_, i) => { const a = (-90 + i * 7.5) * (Math.PI / 180); return [Math.sin(a) * 0.3, 2.38 + Math.cos(a) * 0.3]; });
  model(list, thick(face, -0.25, -0.24), "Dial", { a: "#ead9ae", glow: 0.55 });
  const marks = [];
  for (let i = 0; i < 9; i++) {
    const a = (-80 + i * 20) * (Math.PI / 180), at = (r, e) => [Math.sin(a) * r + Math.cos(a) * e, 2.38 + Math.cos(a) * r - Math.sin(a) * e];
    marks.push(...thick([at(0.22, -0.007), at(0.28, -0.007), at(0.28, 0.007), at(0.22, 0.007)], -0.254, -0.25));
  }
  marks.push(...thick([[-0.016, 2.385], [0.118, 2.58], [0.014, 2.368]], -0.262, -0.256));
  model(list, marks, "Marks", BLACK);
  gold.push(...loft([[0.3, -0.24], [0.3, -0.265], [0.33, -0.265], [0.33, -0.24]].map(([r, z]) => Array.from({ length: 25 }, (_, i) => { const a = (-90 + i * 7.5) * (Math.PI / 180); return [Math.sin(a) * r, 2.38 + Math.cos(a) * r, z]; }).concat([[0, 2.36, z]])), false));
  gold.push(...block([0, 2.368, -0.255], [0.36, 0.012, 0.015]), ...thick(round(0, 2.39, 0.022, 20), -0.27, -0.24));
  // steps on the top
  for (let i = 0; i < 3; i++) gold.push(...block([0, 2.79 + i * 0.035, -0.06 + i * 0.01], [0.62 - i * 0.2, 0.0175, 0.14 - i * 0.02]));
  // the button beside it
  gold.push(...block([1.12, 1.15, 0.0], [0.045, 0.1, 0.012]));
  model(list, gold, "Gold", BRASS);
  model(list, [1.19, 1.11].flatMap((y) => thick(round(1.12, y, 0.018, 20), -0.02, -0.01)), "Buttons", { a: "#ffb040", glow: 0.8 });
}
function clock(list) {
  const y = 0.62,
    at = (deg, r, e = 0) => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * r + Math.cos(a) * e, y + Math.cos(a) * r - Math.sin(a) * e]; },
    // a hand with a tip, that reaches a little past the middle
    hand = (deg, r, w, z) => thick([at(deg, -0.05, -w * 0.5), at(deg, r * 0.75, -w), at(deg, r, 0), at(deg, r * 0.75, w), at(deg, -0.05, w * 0.5)], z, z + 0.006);
  model(list, rays(0, y, 0, 345, 24, 0.27, (i) => (i % 2 ? 0.44 : i % 6 ? 0.52 : 0.59), -0.012, 0.03, 0.02), "Rays", BRASS);
  model(list, thick(round(0, y, 0.3), -0.02, 0.04), "Face", { ...STONE, a: "#14141a", k: 2 });
  model(list, [...hoop(0, y, 0.285, 0.33, -0.05, 0.04), ...hoop(0, y, 0.165, 0.172, -0.024, -0.018)], "Ring", BRASS);
  const marks = [];
  for (let i = 0; i < 60; i++) {
    const [r, w] = i % 5 ? [0.262, 0.002] : i % 15 ? [0.215, 0.007] : [0.195, 0.013];
    marks.push(...thick([at(i * 6, r, -w * 0.6), at(i * 6, 0.275, -w), at(i * 6, 0.275, w), at(i * 6, r, w * 0.6)], -0.024, -0.018));
  }
  model(list, marks, "Marks", { a: "#e9cf86", refl: 0.2, gloss: 0.9 });
  // ten past ten
  model(list, [...hand(305, 0.16, 0.013, -0.034), ...hand(60, 0.245, 0.01, -0.042), ...thick(round(0, y, 0.022, 20), -0.05, -0.02)], "Hands", { a: "#f4ead0", refl: 0.15, gloss: 0.9 });
}
function tower(list) {
  const trim = [],
    dark = [],
    lit = [],
    // each part: half its width, and from where to where
    parts = [[1.5, 0, 0.9], [1.25, 0.9, 2.5], [1, 2.5, 4.6], [0.72, 4.6, 6], [0.46, 6, 6.8], [0.26, 6.8, 7.25]];
  for (const [w, a, b] of parts) {
    shape(list, "box", [0, (a + b) / 2, 0], [w, (b - a) / 2, w], { a: "#b9a98a", refl: 0.02, gloss: 0.25 });
    // corners that are cut in, and a gold edge on the top
    shape(list, "box", [0, (a + b) / 2 - 0.06, 0], [w + 0.05, (b - a) / 2 - 0.06, w * 0.6], { a: "#b9a98a", refl: 0.02, gloss: 0.25 });
    shape(list, "box", [0, (a + b) / 2 - 0.06, 0], [w * 0.6, (b - a) / 2 - 0.06, w + 0.05], { a: "#b9a98a", refl: 0.02, gloss: 0.25 });
    const n = Math.max(2, Math.round((w * 1.2) / 0.16)),
      rows = Math.max(1, Math.floor((b - a - 0.3) / 0.13)),
      step = (w * 1.2) / n;
    for (let side = 0; side < 4; side++) {
      const turn = (t) => t.map((q) => q.map(([x, y, z]) => [[x, y, z], [-z, y, x], [-x, y, -z], [z, y, -x]][side]));
      for (let i = 0; i <= n; i++) trim.push(...turn(block([-w * 0.6 + i * step, (a + b) / 2 - 0.02, -w - 0.055], [0.016, (b - a) / 2 - 0.02, 0.022])));
      for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
        const q = [[-w * 0.6 + (i + 0.5) * step - step * 0.27, a + 0.14 + j * 0.13, step * 0.54, 0.085]];
        (dice() < 0.34 ? lit : dark).push(...turn(tiles(q, onFront(-w - 0.054))));
      }
      trim.push(...turn(rays(0, b - 0.13, -50, 50, 5, 0.02, (k) => (w > 0.3 ? [0.1, 0.15, 0.2, 0.15, 0.1][k] : 0.05), -w - 0.085, -w - 0.05, 0.02)));
    }
  }
  // the door
  for (const [i, c] of [[0, trim], [1, lit]]) c.push(...block([0, 0.19 - i * 0.03, -1.56 - i * 0.015], [0.2 - i * 0.05, 0.19 - i * 0.03, 0.02]));
  model(list, trim, "Trim", { ...BRASS, a: "#c79f52" });
  model(list, dark, "Windows", { a: "#1c2530", refl: 0.2, gloss: 1 });
  model(list, lit, "Lit windows", { a: "#ffd58a", glow: 0.85 });
  model(list, turned([[0.2, 7.25], [0.2, 7.35], [0.13, 7.38], [0.12, 7.55], [0.06, 7.6], [0.035, 7.9], [0.008, 8.7], [0, 8.7]], 8), "Spire", CHROME);
}
function eagle(list) {
  const t = [],
    flip = (q) => q.map((tri) => [...tri].reverse().map(([x, y, z]) => [-x, y, z])),
    both = (q) => t.push(...q, ...flip(q)),
    // a long feather from p, so many degrees from straight up, with a tip and a ridge
    feather = ([x, y, z], deg, long, w, d) => {
      const a = (deg * Math.PI) / 180, at = (r, e, k) => [x + Math.sin(a) * r + Math.cos(a) * e, y + Math.cos(a) * r - Math.sin(a) * e, z + k],
        edge = [[0, -w * 0.6], [long * 0.8, -w], [long * 0.95, -w * 0.55], [long, 0], [long * 0.95, w * 0.55], [long * 0.8, w], [0, w * 0.6]],
        front = edge.map(([r, e]) => at(r, e, 0)), back = edge.map(([r, e]) => at(r, e, d * 0.6)), ridge = [at(0, 0, -d), at(long * 0.85, 0, -d)];
      return [...loft([front, back], false), ...edge.map((_, i) => [at(long * 0.5, 0, d * 0.6), back[(i + 1) % 7], back[i]]),
        [ridge[0], front[0], front[1]], [ridge[0], front[1], ridge[1]], [ridge[1], front[1], front[2]], [ridge[1], front[2], front[3]], [ridge[1], front[3], front[4]], [ridge[1], front[4], front[5]], [ridge[1], front[5], ridge[0]], [ridge[0], front[5], front[6]], [ridge[0], front[6], front[0]]];
    };
  // the wings reach up, in three layers with the longest feathers at the back
  for (const [n, far, w, z, up, from, to] of [[9, 1, 0.05, 0.07, 0, 12, 100], [7, 0.66, 0.05, 0.035, 0, 16, 96], [5, 0.38, 0.052, 0, 0, 20, 88]])
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      both(feather([0.13 + 0.2 * (1 - k) * 0.9, 0.98 + 0.1 * (1 - k) - 0.16 * k + up, z], from + (to - from) * k, far * (1 - 0.42 * k ** 1.5), w, 0.022));
    }
  // the shoulder, the breast with rows of feathers, and the legs
  both(pipe([[0.08, 0.92, 0], [0.2, 1.06, -0.02], [0.34, 1.12, 0.01], [0.42, 1.14, 0.03]], [0.1, 0.085, 0.055, 0.02], 12));
  const body = [[0.5, 0.05, 0.05], [0.58, 0.115, 0.1], [0.7, 0.155, 0.13], [0.84, 0.165, 0.14], [0.98, 0.14, 0.12], [1.08, 0.1, 0.09], [1.16, 0.08, 0.075], [1.22, 0.078, 0.078], [1.28, 0.068, 0.072], [1.32, 0.035, 0.04]];
  t.push(...loft(body.map(([y, a, c]) => Array.from({ length: 16 }, (_, i) => [Math.sin((i / 8) * Math.PI) * a, y, Math.cos((i / 8) * Math.PI) * c - (y > 1.1 ? 0.03 : 0)])).reverse()));
  for (let r = 0; r < 6; r++) {
    const y = 1.04 - r * 0.075, a = r < 1 ? 0.11 : 0.15 - Math.max(0, r - 3) * 0.018;
    for (let i = 0; i < 7; i++) {
      const b = ((i - 3 + (r % 2) * 0.5) * 0.36), p = [Math.sin(b) * a, y, -Math.cos(b) * (a * 0.84) - 0.004];
      if (Math.abs(b) < 1.2) t.push(...feather(p, 180, 0.1, 0.027, 0.012));
    }
  }
  for (let i = 0; i < 7; i++) t.push(...feather([(i - 3) * 0.022, 0.6, 0.04 + Math.abs(i - 3) * 0.008], 180 - (i - 3) * 9, 0.42 - Math.abs(i - 3) * 0.03, 0.04, 0.016));
  both(pipe([[0.075, 0.66, -0.03], [0.085, 0.5, -0.06], [0.085, 0.36, -0.05]], [0.075, 0.055, 0.028], 10));
  for (const e of [-0.035, 0, 0.035]) both(pipe([[0.085, 0.36, -0.05], [0.085 + e, 0.35, -0.11], [0.085 + e * 1.3, 0.3, -0.14]], [0.02, 0.016, 0.005], 7));
  // it looks to the side, with a bent beak
  t.push(...loft([[0.03, 1.25, 0.05, 0.045], [0.09, 1.245, 0.04, 0.036], [0.135, 1.225, 0.027, 0.024], [0.16, 1.19, 0.015, 0.014], [0.162, 1.155, 0.003, 0.003]].map(([x, y, a, c]) => Array.from({ length: 10 }, (_, i) => [x + (x > 0.13 ? 0.6 : 0) * Math.sin((i / 5) * Math.PI) * a, y + Math.sin((i / 5) * Math.PI) * a, -0.03 + Math.cos((i / 5) * Math.PI) * c]))));
  t.push(...block([0.045, 1.285, -0.03], [0.05, 0.01, 0.078]));
  model(list, t, "Eagle", { ...BRASS, a: "#c9a04a" });
  model(list, [-1, 1].flatMap((s) => ball(1, (d) => add([0.05, 1.262, -0.03 + s * 0.066], d, 0.013))), "Eyes", BLACK);
  // what it stands on, in steps
  for (const [i, [w, y, h]] of [[0.34, 0.06, 0.06], [0.26, 0.16, 0.04], [0.19, 0.25, 0.05]].entries()) shape(list, "box", [0, y, 0], [w, h, w * 0.62], { ...STONE, k: 2 + i });
  model(list, [...block([0, 0.121, 0], [0.3, 0.006, 0.19]), ...block([0, 0.201, 0], [0.225, 0.006, 0.14])], "Gold", BRASS);
}
const DECO = "deco";
file(DECO, "Lobby", 1, '<path d="M2 3h24v22H2zM2 3l5 5h14l5-5M7 8v12h14V8M2 25l5-5M26 25l-5-5M10 8v12M18 8v12M14 25v-2M10 24l2-2M18 24l-2-2"/>', lobby, { Floor: STONE.a, Walls: IVORY.a, Pillars: GREEN.a });
file(DECO, "Elevator door", 2, '<path d="M4 25V7h3V4h14v3h3v18zM8 25V10h12v15M14 10v15M14 20l-5-7M14 20l5-7M14 20H8M14 20h6M11 8q3-4 6 0"/>', elevator, { Frame: STONE.a, Shaft: BLACK.a });
file(DECO, "Clock", 3, '<path d="M14 7a7 7 0 1 1 0 14a7 7 0 1 1 0-14M14 14l-3-3M14 14l4-2M14 1v4M14 23v4M1 14h4M23 14h4M5 5l3 3M20 20l3 3M23 5l-3 3M5 23l3-3"/>', clock);
file(DECO, "Stepped tower", 4, '<path d="M4 26v-7h3v-6h3V8h2V5h4v3h2v5h3v6h3v7zM14 5V1M12 26v-9M16 26v-9M12 14v-3M16 14v-3M8 23v-1M20 23v-1"/>', tower, { Walls: "#b9a98a" });
file(DECO, "Eagle", 5, '<path d="M14 9q-2 3-1 9l1 4 1-4q1-6-1-9zM12 12Q6 12 2 3q1 10 10 13M16 12q6 0 10-9-1 10-10 13M14 9q-1-4 2-4l2 2M9 25h10M11 22h6"/>', eagle, { Base: STONE.a });
// ---------- machines as in films from around 1980 ----------
const BEIGE = { a: "#c9bd9f", refl: 0.02, gloss: 0.3, shine: "worn", much: 0.35, k: 2 },
  BROWN = { a: "#4a3d33", refl: 0.03, gloss: 0.35 },
  ORANGE = { a: "#d9641e", refl: 0.03, gloss: 0.5 },
  GREY = { a: "#8d8a80", refl: 0.02, gloss: 0.3 };
// a key or a button on the front that is smaller outside. x, y is its middle, and w and h half its size
const key = (x, y, w, h, z, out) => loft([[0.78, z - out], [1, z - out * 0.5], [1, z]].map(([k, d]) => rounded(w * k, h * k, Math.min(w, h) * 0.3, 2).map(([a, b]) => [x + a, y + b, d])));
// a plate on the front with round corners and a soft edge
const plate = (x, y, w, h, r, z, back, soft = 0.012) => loft([[soft, z], [0, z + soft], [0, back]].map(([k, d]) => rounded(w - k, h - k, r).map(([a, b]) => [x + a, y + b, d])));
// a flat one with sharp edges
const sheet = (x, y, w, h, r, z, back) => thick(rounded(w, h, r).map(([a, b]) => [x + a, y + b]), z, back);
function terminal(list) {
  // a desk in one piece: seen from the right, with the glass on top and the keys on a slope
  model(list, [...wedge([[-0.2, 0], [-0.2, 0.6], [-0.42, 0.68], [-0.42, 0.72], [-0.08, 0.84], [0.3, 0.84], [0.3, 0]], 0.42)], "Desk", BEIGE);
  const y = 1.12,
    at = (w, h, r, z, dy = 0) => rounded(w, h, r).map(([a, b]) => [a, y + dy + b, z]);
  model(list, loft([at(0.215, 0.165, 0.04, -0.07), at(0.235, 0.185, 0.04, -0.11), at(0.33, 0.265, 0.04, -0.11), at(0.35, 0.285, 0.06, -0.09), at(0.35, 0.285, 0.06, 0.06), at(0.25, 0.2, 0.05, 0.3, -0.04), at(0.24, 0.19, 0.05, 0.31, -0.04)], false), "Hood", BEIGE);
  model(list, loft([at(0.24, 0.19, 0.05, 0.305, -0.04), at(0.235, 0.185, 0.05, 0.315, -0.04)]), "Back", BROWN);
  const line = (text, x, row, px = 0.0042) => letters(text, x, 1.255 - row * 0.0335, px, px * 1.15);
  glassAnd(list, (a, b) => -0.088 + 0.25 * (a * a + (b - y) ** 2), 0.222, 0.172, y, [
    ...line("MAIN SYSTEM 7", -0.185, 0),
    ...Array.from({ length: 18 }, (_, i) => [-0.185 + i * 0.0205, 1.2235, 0.0205, 0.002]),
    ...line("> OXYGEN", -0.185, 2), ...line("98.2", 0.1, 2),
    ...line("> REACTOR", -0.185, 3), ...line("71.5", 0.1, 3),
    ...line("> HULL", -0.185, 4), ...line("OK", 0.1, 4),
    ...line("> CREW", -0.185, 5), ...line("6 / 7", 0.1, 5),
    ...line("READY", -0.185, 7.4),
    [-0.095, 0.98, 0.0165, 0.025],
  ], { a: "#58f08a", glow: 0.9 });
  // the slope goes from z -0.42, y 0.72 to z -0.08, y 0.84
  const [s, c] = [0.12, 0.34].map((v) => v / Math.hypot(0.12, 0.34)),
    lie = (t) => t.map((q) => q.map(([a, b, d]) => [a, 0.72 + b * s - d * c, -0.42 + b * c + d * s])),
    keys = [],
    special = [];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) {
    const mine = (i == 11 && r) || (!i && r == 3);
    (mine ? special : keys).push(...lie(key(-0.285 + i * 0.036 + (r % 2) * 0.008, 0.13 + r * 0.038, 0.0155, 0.0155, 0, 0.016)));
  }
  keys.push(...lie(key(-0.09, 0.09, 0.11, 0.0155, 0, 0.016)));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) (r == 3 && i == 2 ? special : keys).push(...lie(key(0.215 + i * 0.038, 0.13 + r * 0.038, 0.0155, 0.0155, 0, 0.016)));
  model(list, lie([...sheet(-0.085, 0.168, 0.235, 0.105, 0.015, -0.003, 0.002), ...sheet(0.253, 0.187, 0.065, 0.085, 0.015, -0.003, 0.002)]), "Dark", BROWN);
  model(list, keys, "Keys", { a: "#e4dcc4", refl: 0.02, gloss: 0.4 });
  model(list, special, "Special keys", ORANGE);
  // on the front: a slot for tapes, a stripe and holes for air
  const dark = sheet(0.16, 0.4, 0.16, 0.055, 0.012, -0.205, -0.19);
  for (let i = 0; i < 9; i++) dark.push(...block([-0.2, 0.16 + i * 0.026, -0.2], [0.15, 0.006, 0.004]));
  model(list, dark, "Slots", BLACK);
  model(list, [...block([0, 0.52, -0.2], [0.42, 0.012, 0.003]), ...block([0, 0.49, -0.2], [0.42, 0.005, 0.003])], "Stripe", ORANGE);
  const light = (i) => turned([[0, 0], [0.008, 0], [0.006, 0.006], [0, 0.007]], 12).map((q) => q.map(([a, b, d]) => [0.25 + i * 0.03 + a, 0.9 + d, -0.111 - b]));
  model(list, [0, 1].flatMap(light), "Lights", { a: "#ff5a30", glow: 0.9 });
}
function tapes(list) {
  // a cabinet as high as a grown-up, with two reels on the front
  model(list, plate(0, 0.95, 0.4, 0.9, 0.04, -0.3, 0.3, 0.02), "Cabinet", BEIGE);
  shape(list, "box", [0, 0.03, 0.02], [0.36, 0.03, 0.26], BLACK);
  model(list, sheet(0, 1.27, 0.35, 0.5, 0.03, -0.306, -0.29), "Panel", { ...GREY, a: "#857a68" });
  const wheels = [],
    tape = [],
    hubs = [],
    places = [[-0.02, 1.53], [-0.02, 1.07]];
  for (const [n, [x, y]] of places.entries()) {
    // a wheel with three large holes: a rim, three arms and a middle
    wheels.push(...hoop(x, y, 0.185, 0.21, -0.37, -0.362), ...hoop(x, y, 0.05, 0.075, -0.37, -0.362));
    for (let i = 0; i < 3; i++) {
      const a = ((i * 120 + 20 + n * 47) * Math.PI) / 180, [s, c] = [Math.sin(a), Math.cos(a)], at = (r, e) => [x + s * r + c * e, y + c * r - s * e];
      wheels.push(...thick([at(0.07, -0.03), at(0.19, -0.05), at(0.19, 0.05), at(0.07, 0.03)], -0.37, -0.362));
    }
    wheels.push(...thick(round(x, y, 0.21), -0.32, -0.312));
    // one has more tape than the other
    tape.push(...thick(round(x, y, n ? 0.115 : 0.165), -0.36, -0.322));
    hubs.push(...thick(round(x, y, 0.05, 30), -0.385, -0.35), ...[0, 120, 240].flatMap((g) => block([x + Math.sin((g * Math.PI) / 180) * 0.028, y + Math.cos((g * Math.PI) / 180) * 0.028, -0.387], [0.006, 0.006, 0.004])));
  }
  // the tape goes over rollers on the right, past the head
  const way = [[0.143, 1.555], [0.27, 1.5], [0.285, 1.3], [0.27, 1.1], [0.09, 1.04]];
  for (let i = 0; i + 1 < way.length; i++) {
    const [[x, y], [X, Y]] = [way[i], way[i + 1]], l = Math.hypot(X - x, Y - y), e = [(-(Y - y) / l) * 0.0012, ((X - x) / l) * 0.0012];
    tape.push(...loft([-0.355, -0.325].map((z) => [[x + e[0], y + e[1], z], [X + e[0], Y + e[1], z], [X - e[0], Y - e[1], z], [x - e[0], y - e[1], z]])));
  }
  const steel = way.slice(1, 4).flatMap(([x, y]) => thick(round(x - 0.012, y, 0.013, 18), -0.365, -0.3));
  steel.push(...block([0.255, 1.3, -0.33], [0.02, 0.045, 0.03]));
  model(list, wheels, "Reels", { a: "#c9ccca", refl: 0.25, gloss: 0.9, blur: 0.3 });
  model(list, tape, "Tape", { a: "#2a1712", refl: 0.1, gloss: 0.9 });
  model(list, hubs, "Hubs", ORANGE);
  model(list, steel, "Rollers", CHROME);
  // buttons and lights below, and a door with holes for air
  model(list, [0, 1, 2, 3].flatMap((i) => key(-0.3 + i * 0.065, 0.69, 0.026, 0.02, -0.298, 0.016)), "Buttons", { a: "#e4dcc4", refl: 0.02, gloss: 0.4 });
  model(list, [0, 1, 2, 3, 4, 5].flatMap((i) => key(0.1 + i * 0.04, 0.69, 0.012, 0.012, -0.298, 0.006)), "Lights", { a: "#ffb040", glow: 0.9 });
  model(list, [...block([0, 0.625, -0.3], [0.35, 0.01, 0.004]), ...block([0, 1.805, -0.3], [0.35, 0.01, 0.004])], "Stripe", ORANGE);
  model(list, Array.from({ length: 11 }, (_, i) => block([0, 0.2 + i * 0.034, -0.3], [0.3, 0.008, 0.004])).flat(), "Slots", BLACK);
}
function buttons(list) {
  model(list, plate(0, 0.4, 0.6, 0.4, 0.04, -0.04, 0.05, 0.015), "Plate", BEIGE);
  const groups = { Dark: [], Buttons: [], "Red buttons": [], "Lit buttons": [], Knobs: [], Lines: [], Needles: [], Dials: [] };
  // large buttons in a field to the left, where some are lit
  groups.Dark.push(...sheet(-0.26, 0.47, 0.28, 0.265, 0.02, -0.046, -0.03));
  for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) {
    const d = dice();
    groups[d < 0.25 ? "Lit buttons" : d < 0.38 ? "Red buttons" : "Buttons"].push(...key(-0.48 + i * 0.088, 0.66 - r * 0.095, 0.036, 0.036, -0.045, 0.025));
  }
  // two dials with needles
  for (const [n, x] of [0.16, 0.42].entries()) {
    groups.Dark.push(...hoop(x, 0.6, 0.095, 0.112, -0.06, -0.03, 36));
    groups.Dials.push(...thick(round(x, 0.6, 0.096, 36), -0.048, -0.038));
    for (let i = 0; i < 11; i++) {
      const a = ((-120 + i * 24) * Math.PI) / 180, [s, c] = [Math.sin(a), Math.cos(a)], w = i % 5 ? 0.0015 : 0.003, r = i % 5 ? 0.072 : 0.064;
      groups.Lines.push(...thick([[x + s * r - c * w, 0.6 + c * r + s * w], [x + s * 0.085 - c * w, 0.6 + c * 0.085 + s * w], [x + s * 0.085 + c * w, 0.6 + c * 0.085 - s * w], [x + s * r + c * w, 0.6 + c * r - s * w]], -0.0505, -0.048));
    }
    const a = ((n ? 62 : -48) * Math.PI) / 180, [s, c] = [Math.sin(a), Math.cos(a)];
    groups.Needles.push(...thick([[x - s * 0.02 - c * 0.005, 0.6 - c * 0.02 + s * 0.005], [x + s * 0.078, 0.6 + c * 0.078], [x - s * 0.02 + c * 0.005, 0.6 - c * 0.02 - s * 0.005]], -0.054, -0.0515));
  }
  // knobs to turn, each with a line, and switches below them
  for (let i = 0; i < 4; i++) {
    const x = 0.1 + i * 0.127, a = ((-70 + i * 55) * Math.PI) / 180, [s, c] = [Math.sin(a), Math.cos(a)];
    groups.Knobs.push(...loft([[0.026, -0.085], [0.029, -0.08], [0.032, -0.05], [0.04, -0.045], [0.04, -0.038]].map(([r, z]) => round(x, 0.38, r, 24).map((p) => [...p, z]))));
    groups.Needles.push(...thick([[x + s * 0.006 - c * 0.003, 0.38 + c * 0.006 + s * 0.003], [x + s * 0.025 - c * 0.003, 0.38 + c * 0.025 + s * 0.003], [x + s * 0.025 + c * 0.003, 0.38 + c * 0.025 - s * 0.003], [x + s * 0.006 + c * 0.003, 0.38 + c * 0.006 - s * 0.003]], -0.0875, -0.084));
    groups.Dark.push(...sheet(x, 0.22, 0.032, 0.05, 0.008, -0.046, -0.03));
    groups.Knobs.push(...turnX(block([x, 0.22, -0.065], [0.009, 0.009, 0.025]), i % 3 ? 28 : -28, [x, 0.22, -0.045]));
  }
  // names under them, and a stripe
  for (const [text, x, y] of [["PRESSURE", 0.16, 0.475], ["DRIVE", 0.42, 0.475], ["A", 0.1, 0.31], ["B", 0.227, 0.31], ["C", 0.354, 0.31], ["D", 0.481, 0.31], ["AIR LOCK", -0.26, 0.17]]) groups.Lines.push(...tiles(letters(text, x - (text.length * 4 - 1) * 0.0021, y, 0.0042), onFront(-0.0415)));
  model(list, [...block([0, 0.1, -0.04], [0.56, 0.01, 0.003]), ...block([0, 0.075, -0.04], [0.56, 0.005, 0.003])], "Stripe", ORANGE);
  const mats = { Dark: BROWN, Buttons: { a: "#e4dcc4", refl: 0.02, gloss: 0.4 }, "Red buttons": { a: "#b5301f", refl: 0.03, gloss: 0.5 }, "Lit buttons": { a: "#ffb545", glow: 0.85 }, Knobs: BLACK, Lines: BROWN, Needles: ORANGE, Dials: { a: "#f0e6c6", glow: 0.35 } };
  for (const [n, t] of Object.entries(groups)) model(list, t, n, mats[n]);
}
function airVent(list) {
  // a frame with very round corners, and slots that lean. The hole is behind them
  const ring = (w, h, r, z) => rounded(w, h, r, 8).map(([x, y]) => [x, 0.4 + y, z]);
  model(list, loft([ring(0.46, 0.26, 0.1, 0.08), ring(0.46, 0.26, 0.1, -0.05), ring(0.49, 0.29, 0.12, -0.08), ring(0.57, 0.37, 0.17, -0.08), ring(0.6, 0.4, 0.2, -0.05), ring(0.6, 0.4, 0.2, 0.1)], false), "Frame", BEIGE);
  model(list, thick(rounded(0.47, 0.27, 0.1, 8).map(([x, y]) => [x, 0.4 + y]), 0.07, 0.08), "Inside", BLACK);
  // each slat is as wide as the hole is there
  const t = [];
  for (let i = 0; i < 8; i++) {
    const y = 0.19 + i * 0.06, d = Math.max(0, Math.abs(y - 0.4) - 0.16), w = 0.36 + Math.sqrt(0.01 - d * d);
    t.push(...turnX(block([0, y, 0], [w, 0.007, 0.05]), 35, [0, y, 0]));
  }
  for (const x of [-0.16, 0.16]) t.push(...block([x, 0.4, 0.02], [0.008, 0.255, 0.012]));
  model(list, t, "Slats", GREY);
  const bolts = [];
  for (const x of [-0.49, 0.49]) for (const y of [0.11, 0.69]) bolts.push(...bolt(x, y, -0.079, 0.016));
  model(list, bolts, "Bolts", METAL);
  // a small sign
  model(list, plate(0, 0.737, 0.09, 0.017, 0.006, -0.084, -0.07, 0.002), "Sign", ORANGE);
  model(list, tiles(letters("AIR 04", -0.046, 0.7467, 0.004), onFront(-0.0855)), "Letters", BLACK);
}
file(MACHINES, "Terminal", 8, '<path d="M6 3h16v12H6zM9 6h10v6H9zM7 15h14l3 5H4zM6 20v6h16v-6M9 17h10M11 8h3M11 10h5"/>', terminal);
file(MACHINES, "Tape reels", 9, '<path d="M5 2h18v24H5zM13 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8M13 13a4 4 0 1 1 0 8a4 4 0 1 1 0-8M13 7v2M13 16v2M17 8l3 2v5l-3 2M8 23h12"/>', tapes, { Foot: BLACK.a });
file(MACHINES, "Button panel", 10, '<path d="M2 5h24v18H2zM5 8h3v3H5zM10 8h3v3h-3zM5 13h3v3H5zM10 13h3v3h-3zM5 18h8M19 8a3 3 0 1 1 0 6a3 3 0 1 1 0-6M19 11l2-2M17 17v3M20 17v3M23 17v3"/>', buttons);
file(MACHINES, "Air vent", 11, '<path d="M7 5h14q5 0 5 5v8q0 5-5 5H7q-5 0-5-5v-8q0-5 5-5zM7 10h14M6 13h16M6 16h16M7 19h14"/>', airVent);
