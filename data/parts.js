"use strict";
// Makes the nature in models/small-world, which is too much to write by hand.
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
function file(dir, name, order, icon, make, more) {
  const list = { o: [], mesh: {} };
  seed = 7;
  make(list);
  const o = list.o.map((q) => "  " + JSON.stringify({ ...q, g: 1, gn: name })).join(",\n"),
    mesh = Object.entries(list.mesh).map(([k, q]) => `  ${JSON.stringify(k)}: ${JSON.stringify(q)}`).join(",\n"),
    to = path.join(__dirname, "../models", dir);
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(
    path.join(to, name + ".silisium.json"),
    `{ "silisium": 1, "order": ${order},\n"button": ${JSON.stringify({ icon, ...more })},\n"S": { "name": ${JSON.stringify(name)}, "o": [\n${o}\n] }${mesh ? `,\n"mesh": {\n${mesh}\n}` : ""} }\n`,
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
