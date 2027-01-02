"use strict";
// Checks that every world, material, object and scene is filled in correctly.
// Run with: node tests/data.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
assert.equal(
  fs.readFileSync(path.join(__dirname, "../js/made/library.js"), "utf8").replace(/\r\n/g, "\n"),
  require("../data/build.js")(),
  "js/made/library.js is old. Run: node data/build.js",
);
const src = ["utils", "wasm", "rust", "library", "effects", "scenes"]
  .map(require("./code.js"))
  .join("\n");
const D = new Function(
  src + "\nreturn { SKIES, FL, W0, WORLDS, TX, TY, MATS, BUMPS, PARTS, build, DEMO, OUT, OPT, cleanOut, MOVES, DOTS, FX, KINDS, fxObj, askDust, bundles, PN };",
)();
// all the particles, with all their decimals
const particles = (o, R, light, lamps = []) => {
  const a = D.askDust([Float64Array, Float32Array, Float64Array], o, R, light, lamps)[2];
  return Array.from({ length: a.length / D.PN }, (_, i) => Array.from(a.subarray(i * D.PN, (i + 1) * D.PN)));
};
const has = (o, k, msg) =>
  assert(Object.hasOwn(o, k), `${msg}: unknown "${k}"`);
const color = (v, msg) =>
  assert.match(v, /^#[0-9a-f]{6}$/i, `${msg}: bad color`);
const nums = (a, msg) =>
  assert(a.length == 3 && a.every(Number.isFinite), `${msg}: needs 3 numbers`);
for (const [k, s] of Object.entries(D.SKIES)) {
  assert(s.n, `sky ${k}: needs a name`);
  assert(s.r.length > 1, `sky ${k}: needs at least 2 colors`);
  s.r.forEach(([h, c], i) => {
    color(c, `sky ${k}`);
    assert(!i || h > s.r[i - 1][0], `sky ${k}: heights must increase`);
  });
  for (const c of [s.cloud, s.m1, s.m2]) color(c, `sky ${k}`);
  nums(s.amb, `sky ${k} amb`);
  nums(s.sun, `sky ${k} sun`);
}
const std = D.W0();
const world = (w, n) => {
  for (const k in w) {
    has(std, k, `world ${n}`);
    assert.equal(typeof w[k], typeof std[k], `world ${n}: wrong kind of ${k}`);
  }
  const f = D.W0(w);
  has(D.SKIES, f.sky, `world ${n}`);
  has(D.FL, f.floor, `world ${n}`);
  for (const c of [f.fa, f.fb, f.pcol]) color(c, `world ${n}`);
};
for (const n in D.WORLDS) world(D.WORLDS[n], n);
for (const [n, M] of Object.entries(D.MATS)) {
  has(D.TX, M.tex, `material ${n}`);
  has(D.BUMPS, M.bump, `material ${n}`);
  color(M.a, `material ${n}`);
  color(M.b, `material ${n}`);
}
// those for an office, where only the smoked glass is see-through, and the lacquer is shinier than wood
for (const n of ["Lacquered wood", "Brass", "Smoked glass", "Leather", "Carpet"]) {
  has(D.MATS, n, "materials");
  assert.equal(D.MATS[n].glass > 0, n == "Smoked glass", `material ${n}: glass`);
}
assert(D.MATS["Lacquered wood"].gloss > D.MATS.Wood.gloss && D.MATS["Lacquered wood"].refl > D.MATS.Wood.refl && D.MATS.Carpet.gloss == 0);
const shape = (o, n) => {
  has(D.TY, o.type, n);
  nums(o.p, `${n} position`);
  nums(o.s, `${n} size`);
  assert(
    o.s.every((v) => v > 0),
    `${n}: size must be above 0`,
  );
  has(D.TX, o.mat.tex, `${n}: material`);
  color(o.mat.a, `${n}: material`);
};
const AI_GUIDE = fs.readFileSync(path.join(__dirname, "../docs/ai.md"), "utf8");
for (const [n, P] of Object.entries(D.PARTS)) {
  assert(P.icon, `object ${n}: needs an icon`);
  // each piece has a name for "colors" in a scene file, and docs/ai.md has all of them
  {
    const o = (P.saved?.S || P).o,
      used = Object.values(P.colors || {}).flat(),
      line = AI_GUIDE.split("\n").find((l) => l.startsWith(`- \`${n}\`: `)) || "";
    for (const q of o) assert(q.n || used.includes(q.mat.a), `object ${n}: what has the color ${q.mat.a} needs a name in "colors"`);
    for (const c of used) assert(o.some((q) => !q.n && q.mat.a == c), `object ${n}: nothing has the color ${c}`);
    assert.equal(new Set(used).size, used.length, `object ${n}: one color has two names`);
    for (const k of new Set([...Object.keys(P.colors || {}), ...o.map((q) => q.n).filter(Boolean)])) assert(line.includes(`\`${k}\``), `docs/ai.md does not say that ${n} has ${k}`);
  }
  if (P.saved) continue;
  for (const o of D.build(n, 1)) {
    shape(o, `object ${n}`);
    assert(o.type != "turn" || o.turn.p.every(([r, y]) => r >= 0 && r <= 1 && Math.abs(y) <= 1), `object ${n}: outline`);
  }
  // changing one copy must not change the next one
  for (const o of D.build(n, 1)) if (o.turn) o.turn.p[0][0] = 9;
  assert(D.build(n, 1).every((o) => !o.turn || o.turn.p[0][0] < 9), `object ${n}: copies share an outline`);
}
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
for (const [k, f] of Object.entries(D.FX)) {
  const n = `effect ${k}`,
    o = D.fxObj(k),
    all = () => particles(o, I, [1, 1, 1]);
  assert(f.n && f.icon, `${n}: needs a name and an icon`);
  assert(k == "own" || D.KINDS.includes(f.kind), `${n}: needs a kind`);
  color(f.a, n);
  color(f.b, n);
  nums(f.size, n);
  const a = all();
  assert(a.length, `${n}: no particles`);
  for (const p of a)
    assert(
      p.length == D.PN && p.every(Number.isFinite) && p[3] > 0,
      `${n}: bad particle ${p}`,
    );
  assert.deepEqual(all(), a, `${n}: must look the same every time`);
  o.fx.v = 2;
  if (k != "flash") assert.notDeepEqual(all(), a, `${n}: variation`);
  // no particle gets lost, and each is inside its bundle
  o.fx.v = 1;
  const B = D.bundles(o, I, [1, 1, 1], []);
  assert.equal(B.reduce((s, b) => s + b.d.length, 0), a.length * D.PN, n);
  for (const b of B)
    for (let i = 0; i < b.d.length; i += D.PN)
      assert(
        Math.hypot(b.d[i] - b.x, b.d[i + 1] - b.y, b.d[i + 2] - b.z) +
          b.d[i + 3] <
          b.r + 1e-3,
        `${n}: bundle`,
      );
}
// the flash is as large from every side
{
  const a = particles(D.fxObj("flash"), I, [1, 1, 1]).filter((p) => p[3] < 0.5),
    wide = [0, 1, 2].map((k) => Math.max(...a.map((p) => p[k])) - Math.min(...a.map((p) => p[k])));
  assert(wide.every((v) => Math.abs(v - wide[0]) < 1e-6), `flash is flat: ${wide}`);
}
// thin smoke goes straight up from one point, and is much wider at the top
{
  const a = particles(D.fxObj("curl"), I, [1, 1, 1]),
    wide = (lo, hi) => Math.max(...a.filter((p) => p[1] > lo && p[1] < hi).map((p) => Math.hypot(p[0], p[2])));
  assert(wide(0, 0.25) < 0.02 && wide(1, 1.5) > 0.1, `thin smoke is ${wide(0, 0.25)} and ${wide(1, 1.5)} wide`);
}
// dust in a beam stays in the beam, which starts narrow at the top
{
  const o = D.fxObj("motes"),
    a = particles(o, I, [1, 1, 1]).filter((p) => p[3] < 0.1),
    wide = (lo, hi) => Math.max(...a.filter((p) => p[1] > lo && p[1] < hi).map((p) => Math.hypot(p[0], p[2])));
  assert(a.length == 260 && wide(3, 3.6) < 0.4 && wide(0, 0.4) > 0.6, `the beam is ${wide(3, 3.6)} and ${wide(0, 0.4)} wide`);
}
// sheets of paper are as large in a larger box, and some lie on the floor
{
  const sheets = (s, n) => {
      const o = { ...D.fxObj("papers"), s };
      o.fx.n = n;
      return particles(o, I, [1, 1, 1]);
    },
    // the longest way across one sheet
    wide = (a) => Math.max(...a.map((p) => Math.max(...a.map((q) => Math.hypot(...[0, 1, 2].map((k) => p[k] - q[k])))))),
    [small, large] = [[3, 1.7, 2.5], [9, 4, 9]].map((s) => wide(sheets(s, 1 / 45))),
    all = sheets([3, 1.7, 2.5], 1);
  assert(small > 0.3 && small < 0.4 && Math.abs(small - large) < 0.01, `a sheet is ${small} or ${large} across`);
  assert(all.length == 45 * 165 && Math.min(...all.map((p) => p[1])) < 0.1, "no paper on the floor");
}
// every own effect stays inside its box
for (const m in D.MOVES)
  for (const d in D.DOTS) {
    const o = D.fxObj("own");
    Object.assign(o.fx, { m, d, t: 1, g: 1, w: 1, n: 0.5 });
    const a = particles(o, I, [1, 1, 1]);
    assert(a.length > 40 && a.every((p) => p.every(Number.isFinite) && p[3] > 0), `own ${m} ${d}`);
    assert(a.every((p) => [0, 1, 2].every((i) => Math.abs(p[i] - o.p[i]) <= o.s[i] + 1e-9)), `own ${m} leaves its box`);
  }
// a red lamp makes the near side of smoke redder, and leaves glowing dots alone
{
  const lamp = [{ p: [-2, 0, 0], c: [2, 0, 0], k: 1 }],
    dim = [0.2, 0.2, 0.2],
    lit = (k) => {
      const o = D.fxObj(k),
        a = particles(o, I, dim);
      return particles(o, I, dim, lamp).map((p, i) => [p[0], p[4] - a[i][4], p[5] - a[i][5]]);
    },
    smoke = lit("smoke").sort((a, b) => a[0] - b[0]);
  assert(smoke[0][1] > smoke.at(-1)[1] && smoke.at(-1)[1] > 0, "lamp on smoke");
  assert(smoke.every((p) => p[2] == 0), "a red lamp added green");
  assert(lit("sparks").every((p) => p[1] == 0), "lamp on sparks");
}
for (const n in D.DEMO) {
  const s = D.DEMO[n]();
  world(s.w, n);
  for (const o of s.o) shape(o, `scene ${n}`);
}
for (const k in D.OPT) has(D.OPT[k], D.OUT[k], `image setting ${k}`);
// settings from an older version keep their values, bad ones are ignored
assert.deepEqual(
  D.cleanOut({ size: "512x512", cols: 0, sharp: false, scale: 99, aa: "4" }),
  { ...D.OUT, size: "512x512", cols: 0, sharp: false },
);
assert.deepEqual(D.cleanOut(), D.OUT);
console.log("All worlds, materials, objects and scenes are OK.");
