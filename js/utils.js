"use strict";
// custom images are stored as TS x TS pixels, or as many as `px` in the material says; must be a power of two
const TS = 256,
  FINER_PX = [512, 1024],
  LS = 512; // logos are sharper, since they are often small on a large shape
// calls the Rust code of the program, see program.js. Not there on the website
const APP = globalThis.__TAURI__?.core;
const $ = (i) => document.getElementById(i),
  C = Math.cos,
  Si = Math.sin,
  PI = Math.PI,
  cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  copy = (o) => JSON.parse(JSON.stringify(o));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255),
  // the opposite: #rrggbb from three numbers
  toHex = (c) => "#" + c.map((v) => Math.round(cl(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");
// ---------- noise ----------
let sd = 7;
const rnd = () =>
    ((sd = (Math.imul(sd, 1664525) + 1013904223) | 0) >>> 0) / 4294967296,
  G = new Float32Array(65536).map(rnd);
function noise(x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y);
  let u = x - xi,
    v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = xi & 255,
    b = yi & 255,
    a1 = (a + 1) & 255,
    b1 = (b + 1) & 255;
  return (
    (G[(b << 8) | a] * (1 - u) + G[(b << 8) | a1] * u) * (1 - v) +
    (G[(b1 << 8) | a] * (1 - u) + G[(b1 << 8) | a1] * u) * v
  );
}
function fbm(x, y, n) {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * noise(x + i * 17, y + i * 9);
    x *= 2;
    y *= 2;
    a *= 0.5;
  }
  return s;
}
