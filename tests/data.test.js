"use strict";
// Checks that every world, material, object and scene is filled in correctly.
// Run with: node tests/data.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const src = ["utils", "worlds", "objects", "scenes"]
  .map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8"))
  .join("\n");
const D = new Function(
  src + "\nreturn { SKIES, FL, W0, WORLDS, TX, TY, MATS, PARTS, build, DEMO, OUT, OPT, cleanOut };",
)();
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
  color(M.a, `material ${n}`);
  color(M.b, `material ${n}`);
}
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
for (const [n, P] of Object.entries(D.PARTS)) {
  assert(P.icon, `object ${n}: needs an icon`);
  for (const p of P.pieces)
    if (typeof (p.mat || P.mat) == "string")
      has(D.MATS, p.mat || P.mat, `object ${n}: material`);
  for (const o of D.build(n, 1)) shape(o, `object ${n}`);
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
