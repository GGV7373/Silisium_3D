"use strict";
// ---------- between JavaScript and the ray tracer in rust/src ----------
// The workers draw with it, and so does the page: small pictures, normal maps, what a ray hits, and
// everything when workers cannot be used. The ray tracer in JavaScript is for browsers without
// WebAssembly. Both give exactly the same picture in Node, which workers.test.js checks. After a
// change in rust/, run: node rust/build.js
let RS = null, // what rust/src/wasm.rs offers, or null
  RM = null, // the code, ready to start
  SENT = new WeakMap(), // the numbers of the models and pictures that are there
  sent = 0; // bytes moved there
// Rust gets the places in these lists instead of the names. scene.rs has the same order
const RUST_LISTS = {
  shape: ["sphere", "box", "cyl", "cone", "pyr", "octa", "torus", "mesh"],
  tex: ["plain", "marble", "wood", "check", "stripes", "fade", "brick", "tiles", "rust", "carbon", "circuit", "weave", "denim", "knit", "granite", "clouds", "water", "fire", "lava", "image", "ground", "own"],
  bump: ["", "scratches", "bark", "scales", "folds"],
  floor: ["check", "water", "marble", "grid", "plain", "sand", "grass", "snow", "street", "clear", "none"],
};
function newRust() {
  RM ||= new WebAssembly.Module(Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)));
  return new WebAssembly.Instance(RM).exports;
}
// for a worker
function startRust() {
  try {
    RS = newRust();
  } catch {}
}
// Copies some numbers into the memory of the Rust code
function toRust(a) {
  sent += a.byteLength;
  const p = RS.room(a.byteLength);
  new Uint8Array(RS.memory.buffer, p, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
}
// Moves a model there, and gives its number
function modelToRust(M) {
  const px = M.pic?.px,
    m = M.nm,
    none = new Uint8Array(0);
  for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv || none, px?.d || none, m?.px || none]) toRust(a);
  return RS.mesh(M.k, ...M.dim, px?.w || 0, px?.h || 0, !!(M.uv && px?.cut), m?.cols || 0, m?.q || 0, m?.W || 0, m?.R || 0);
}
// Moves everything in K there, as scene number `slot`. The order is the same as in Scene::read() in
// scene.rs. Models that stay for a whole video are numbers already
function sceneToRust(K, slot) {
  const v = [],
    put = (...a) => {
      for (const x of a.flat()) v.push(+x);
    },
    list = (a, f) => {
      put(a.length);
      for (const x of a) f(x);
    },
    // a list of numbers, n for each entry
    flat = (a, n = 1) => {
      put(a.length / n);
      for (const x of a) v.push(x);
    },
    kind = (k, name) => {
      const i = RUST_LISTS[k].indexOf(name);
      if (i < 0) throw Error("RUST_LISTS has no " + k + " " + name);
      put(i);
    },
    // models and pictures that are there already are not moved again
    once = (a, f) => {
      if (!SENT.has(a)) SENT.set(a, f());
      return SENT.get(a);
    },
    pic = (d, n) =>
      once(d, () => {
        toRust(d);
        return RS.pic(n, n);
      }),
    model = (M) => {
      if (M == null || typeof M == "number") return M ?? -1;
      // its picture may still be loading
      return M.pic && !M.pic.px ? modelToRust(M) : once(M.I, () => modelToRust(M));
    },
    tree = (t) => {
      flat(t.id);
      flat(t.bb, 6);
      flat(t.nd, 3);
    },
    solids = (q) => {
      list(q.o, (o) => {
        const m = o.m,
          g = m.logo;
        kind("shape", o.type);
        put(model(o.mesh), o.p, o.br, o.s, o.R, o.lit, o.clear);
        kind("tex", m.tex);
        kind("bump", m.bump);
        put(m.a, m.b, m.c, m.refl, m.glass, m.gloss, m.k, m.glow, m.flick, m.bend, m.blur, m.rise || 0, m.rock, m.snow);
        put(m.img ? pic(m.img, TS) : -1);
        if (g) put(pic(g.px.d, LS), g.n, g.u, g.v);
        else put(-1);
      });
      tree(q.tree);
    };
  solids(K);
  list(K.sets, (q) => {
    flat(q.at, 13);
    tree(q.tree);
    solids(q.kit);
  });
  list(K.lamps, (q) => put(q.p, q.c, q.k));
  flat(K.lut, 3);
  flat(K.mt);
  put(K.P, K.R, K.U, K.pr, K.pc, K.ps, K.pcol, K.sun, K.amb, K.sc, K.cloud, K.m1, K.m2, K.clouds, !!K.stars, K.hz);
  kind("floor", K.fl);
  put(K.fa, K.fb, K.fr, K.ft, K.deep, !!K.refl, !!K.shad, K.soft, K.haze, K.rays, !!K.bare);
  const d = new Float32Array(K.fx.reduce((n, B) => n + B.d.length, 0));
  let n = 0;
  for (const B of K.fx) {
    d.set(B.d, n);
    n += B.d.length;
  }
  toRust(Float64Array.from(K.fx.flatMap((B) => [B.x, B.y, B.z, B.r, B.d.length])));
  toRust(d);
  toRust(Float64Array.from(v));
  RS.scene(slot);
}
const camNumbers = (c) => [...c.e, ...c.f, ...c.R, ...c.U, c.h, c.v, c.lens, c.focus];
// work(), in Rust. strip() in wasm.rs reads the numbers in the same order
function rustWork(J, y0, y1, slot = 0) {
  const { W, H, cs, sharp, aa, MD } = J,
    f = Math.floor(y0 / H),
    c = cs[f],
    n = W * (y1 - y0),
    [x0, x1] = c.xs || [0, W];
  toRust(
    Float64Array.from([
      ...camNumbers(c),
      ...[c.smart || 0, c.n || 0, W, H, x0, x1, y0 - f * H, y1 - f * H, MD, sharp ? 1 : 0, aa],
      ...(c.to ? camNumbers(c.to) : []),
    ]),
  );
  // first draw, since the memory gets a new buffer when it grows
  const d = RS.strip(slot),
    m = RS.memory.buffer;
  return { data: new Uint8ClampedArray(m, d, n * 4).slice(), hot: new Uint8Array(m, RS.shine(), n).slice() };
}
// ---------- on the page itself ----------
// Models and the last scenes stay from one time to the next. A scene is made for every move of the
// mouse, and copying a large model each time would be slow.
const SLOTS = 8; // scenes that stay. Scatter goes back and forth between two
let noRust = false,
  scenes, // the number of each scene that is there
  sceneN, // how many there have been
  most; // bytes to move before everything is forgotten
function startPage() {
  RS = newRust();
  toRust(G);
  RS.noise();
  forget();
}
function forget() {
  RS.frame();
  SENT = new WeakMap();
  scenes = new WeakMap();
  sceneN = sent = most = 0;
}
// Does something with rust(), or with js() if WebAssembly does not work
function onPage(rust, js) {
  if (!noRust)
    try {
      if (!RS) startPage();
      return rust();
    } catch (e) {
      console.warn("Using JavaScript instead of Rust.", e);
      RS = null;
      noRust = true;
    }
  return js();
}
// the number of scene K, which is moved there first if it is new
function sceneOf(K) {
  let at = scenes.get(K);
  if (at >= sceneN - SLOTS) return at % SLOTS;
  // most of the models may be old ones by now. The memory itself never shrinks
  const full = sent > most;
  if (full) RS.memory.buffer.byteLength > 3e8 ? startPage() : forget();
  sceneToRust(K, (at = sceneN++) % SLOTS);
  scenes.set(K, at);
  if (full || !most) most = sent * 2 + 5e7;
  return at % SLOTS;
}
// work() on the page
const drawHere = (J, y0, y1) =>
  onPage(
    () => rustWork(J, y0, y1, sceneOf(J.K)),
    () => {
      const old = [K, MD],
        im = work(J, y0, y1);
      [K, MD] = old;
      return im;
    },
  );
// hit() for the page, with the answer in the same variables: hT, hI, hO, hx, hy, hz, lx and lz.
// For a copy, hO has no place or size of its own. The floor may be taken out of K after comp()
const findHit = (...ray) =>
  onPage(
    () => {
      const at = RS.find(sceneOf(K), K.fl != "none", ...ray),
        a = new Float64Array(RS.memory.buffer, at, 8),
        Q = K.sets[a[2]];
      [hT, hI, , hx, hy, hz, lx, lz] = a;
      if (Q) {
        hO = { ...Q.kit.o[hI], id: Q.id, copy: true };
        hI = K.o.length;
      } else if (hI >= 0) hO = K.o[hI];
      return hI != -1;
    },
    () => hit(...ray),
  );
