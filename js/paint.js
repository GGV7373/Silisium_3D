"use strict";
// ---------- paint ----------
// Paint is a box of small cells around a shape, each with a color, so it works on every surface without
// seams. `paint` on a shape is the name of one in PAINT, or { a, b, t } on the way from one to another in
// a video. A stroke never changes one that is there, so undo only needs the names.
const PAINT = {}, // { n: cells each way, c: the middle, h: half the size, z: the cells, packed }
  LIVE = new Map(), // those that are being painted now
  CELLS = new Map(), // unpacked, the ones used last
  MAX_CELLS = 1.2e6;
let paintNo = 0;
// Whole cells in rows of the same color, or as they are: a count, and then the color or the cells
function packCells(px) {
  const w = new Uint32Array(px.buffer, px.byteOffset, px.byteLength >> 2),
    out = new Uint32Array(w.length * 2 + 2);
  let n = 0,
    from = 0;
  const plain = (to) => {
    if (to == from) return;
    out[n++] = to - from;
    out.set(w.subarray(from, to), n);
    n += to - from;
  };
  for (let i = 0; i < w.length; ) {
    let j = i + 1;
    while (j < w.length && w[j] == w[i]) j++;
    if (j - i > 2) {
      plain(i);
      out[n++] = 0x80000000 + j - i;
      out[n++] = w[i];
      from = j;
    }
    i = j;
  }
  plain(w.length);
  return new Uint8Array(out.slice(0, n).buffer);
}
// null if it does not have exactly `cells` cells
function unpackCells(z, cells) {
  if (z.length & 3) return null;
  const a = new Uint32Array(z.slice().buffer),
    w = new Uint32Array(cells);
  let at = 0;
  for (let i = 0; i < a.length; ) {
    const v = a[i++],
      same = v >= 0x80000000,
      n = same ? v - 0x80000000 : v;
    if (!n || at + n > cells || i + (same ? 1 : n) > a.length) return null;
    if (same) w.fill(a[i++], at, at + n);
    else {
      w.set(a.subarray(i, i + n), at);
      i += n;
    }
    at += n;
  }
  return at == cells ? new Uint8Array(w.buffer) : null;
}
const cellsIn = (n) => n[0] * n[1] * n[2];
function keepCells(key, q) {
  CELLS.delete(key);
  CELLS.set(key, q);
  if (CELLS.size > 12) CELLS.delete(CELLS.keys().next().value);
  return q;
}
// The paint called q, ready to use: { key, px, n, c, h }, or null. The colors are already multiplied by how solid they are
function paintAt(q) {
  if (!q) return null;
  if (typeof q == "string") {
    if (LIVE.has(q)) return LIVE.get(q);
    const P = PAINT[q];
    if (!P) return null;
    return keepCells(q, CELLS.get(q) || { key: q, px: unpackCells(P.z, cellsIn(P.n)), n: P.n, c: P.c, h: P.h });
  }
  const key = [q.a, q.b, q.t].join(),
    had = CELLS.get(key);
  if (had) return keepCells(key, had);
  const [A, B] = [paintAt(q.a), paintAt(q.b)],
    P = A || B;
  if (!P) return null;
  // two that do not have the same cells cannot be mixed
  if (A && B && String([A.n, A.c, A.h]) != String([B.n, B.c, B.h])) return q.t < 0.5 ? A : B;
  const px = new Uint8Array(P.px.length),
    t = Math.round(q.t * 256),
    [a, b] = [A?.px, B?.px];
  for (let i = 0; i < px.length; i++) px[i] = ((a ? a[i] : 0) * (256 - t) + (b ? b[i] : 0) * t + 128) >> 8;
  return keepCells(key, { ...P, key, px });
}
// which paints o uses, also in videos
const paintsOf = (o) => [o.paint, ...Object.values(o.hue || {}).map((q) => q.paint)].flatMap((q) => (q?.t != null ? [q.a, q.b] : q)).filter((k) => typeof k == "string");
// those in the scene, ready to be saved
function usedPaint() {
  const out = {};
  for (const k of S.o.flatMap((o) => (o.scat ? o.scat.of : [o])).flatMap(paintsOf))
    if (PAINT[k]) {
      const { n, c, h, z } = PAINT[k];
      out[k] = { n, c, h, z: (PAINT[k].text ||= b64(z)) };
    }
  return out;
}
// Takes in the paint of a file, and gives the shapes its new names
function paints(m, list) {
  const map = new Map();
  for (const [k, q] of Object.entries(Object(m))) {
    const three = (a, ok) => Array.isArray(a) && a.length == 3 && a.every((v) => Number.isFinite(v) && ok(v));
    if (!three(q?.n, (v) => Number.isInteger(v) && v > 1 && v <= 256) || cellsIn(q.n) > MAX_CELLS * 1.5 || !three(q.c, (v) => Math.abs(v) < 1e4) || !three(q.h, (v) => v > 0 && v < 1e4)) continue;
    try {
      const z = un64(q.z);
      if (!unpackCells(z, cellsIn(q.n))) continue;
      map.set(k, newPaint({ n: q.n, c: q.c, h: q.h, z }));
    } catch {} // not base64
  }
  const to = (q) => (q && typeof q == "object" ? { ...q, a: map.get(q.a), b: map.get(q.b) } : map.get(q));
  for (const o of list) {
    if (!o || typeof o != "object") continue;
    if (o.paint) o.paint = to(o.paint);
    for (const q of Object.values(Object(o.hue))) if (q?.paint) q.paint = to(q.paint);
  }
}
function newPaint(P) {
  const k = "p" + ++paintNo;
  PAINT[k] = P;
  return k;
}
// what is not in the scene or in an undo step can go
function dropPaint() {
  if (Object.keys(PAINT).length < 150) return;
  const text = [...un, ...re, last, JSON.stringify(S), JSON.stringify([...ready.values()])].join();
  for (const k in PAINT) if (!text.includes('"' + k + '"')) delete PAINT[k];
}
// ---------- colors that change in a video ----------
// `hue` on a shape has its colors at some of the moments, by their number, like `at` for places
const HUES = ["a", "b", "c", "refl", "glass", "gloss", "glow"],
  hueOf = (o) => ({ ...Object.fromEntries(HUES.filter((k) => o.mat[k] != null).map((k) => [k, o.mat[k]])), ...(o.paint ? { paint: o.paint } : {}) }),
  hasHue = (o) => !!o.hue && Object.keys(o.hue).length > 0;
// the shapes n with the colors they have after s seconds, where moment i is at T[i]
function huesAt(n, s, T) {
  if (!n.some(hasHue)) return n;
  return n.map((o) => {
    const at = hasHue(o) ? Object.keys(o.hue).map(Number).filter((i) => i < T.length).sort((a, b) => a - b) : [];
    if (!at.length) return o;
    const j = Math.max(0, at.findLastIndex((i) => T[i] <= s + 1e-6)),
      [i0, i1] = [at[j], at[Math.min(j + 1, at.length - 1)]],
      t = i1 > i0 ? Math.round(cl((s - T[i0]) / (T[i1] - T[i0]), 0, 1) * 1000) / 1000 : 0,
      [A, B] = [o.hue[i0], o.hue[i1]],
      mat = { ...o.mat };
    for (const k of HUES)
      if (A[k] != null) mat[k] = B[k] == null || !t ? A[k] : typeof A[k] == "string" ? toHex(mix3(hex(A[k]), hex(B[k]), t)) : A[k] + (B[k] - A[k]) * t;
    const q = { ...o, mat },
      same = JSON.stringify(A.paint) == JSON.stringify(B.paint);
    delete q.paint;
    // one that is itself between two is used as it is
    const paint = same || t <= 0 || typeof (A.paint ?? "") != "string" ? A.paint : t >= 1 || typeof (B.paint ?? "") != "string" ? B.paint : { a: A.paint, b: B.paint, t };
    if (paint) q.paint = paint;
    return q;
  });
}
