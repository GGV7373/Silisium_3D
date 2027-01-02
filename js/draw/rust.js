"use strict";
// ---------- between JavaScript and the ray tracer in rust/src ----------
// The workers draw with it, and so does the page: small pictures, normal maps, what a ray hits, and
// everything when workers cannot be used. After a change in rust/, run: node rust/build.js
let RS = null, // what rust/src/wasm.rs offers, or null
  RM = null, // the code, ready to start
  SENT = new WeakMap(), // the numbers of the models and pictures that are there
  sent = 0; // bytes moved there
// Rust gets the places in these lists instead of the names. scene.rs has the same order
const RUST_LISTS = {
  shape: ["sphere", "box", "cyl", "cone", "pyr", "octa", "torus", "mesh"],
  tex: ["plain", "marble", "wood", "check", "stripes", "fade", "brick", "tiles", "rust", "carbon", "circuit", "weave", "denim", "knit", "granite", "clouds", "water", "fire", "lava", "image", "ground", "own", "fans", "burst", "steps", "lines", "text", "chart", "ticker"],
  bump: ["", "scratches", "bark", "scales", "folds"],
  shine: ["", "wet", "prints", "worn", "inlay"],
  cover: ["", "snow", "dust", "moss"],
  floor: ["check", "water", "marble", "grid", "plain", "sand", "grass", "snow", "street", "clear", "none", "neon"],
};
function newRust() {
  RM ||= new WebAssembly.Module(Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)));
  return new WebAssembly.Instance(RM).exports;
}
// Copies some numbers into the memory of the Rust code
function toRust(a) {
  if (RS.put) return RS.put(a); // see tape() in program.js
  sent += a.byteLength;
  const p = RS.room(a.byteLength);
  new Uint8Array(RS.memory.buffer, p, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
}
// Other work is done by Rust code with a memory of its own, since RS can be busy with a scene, or be the program.
// `name` in rust/src/wasm.rs gets the lists and the numbers, and gives lists of these kinds back. A list can also be
// text, or an array of ordinary numbers. What comes back is a new list, or fills one that is given instead of its kind
let HELPER = null,
  roomy = false; // true while a finished picture is changed, since each step needs as much memory as the one before
const F64 = Float64Array;
function putIn(R, a) {
  if (typeof a == "string") a = new TextEncoder().encode(a);
  else if (Array.isArray(a)) a = new F64(a); // much quicker than F64.from()
  const to = R.room(a.byteLength);
  new a.constructor(R.memory.buffer, to, a.length).set(a);
}
function askRust(name, kinds, lists, ...numbers) {
  const R = HELPER || newRust();
  if (!HELPER) {
    putIn(R, G);
    R.noise();
  }
  HELPER = null; // it is not used again if something goes wrong
  const out = askIn(R, name, kinds, lists, numbers);
  HELPER = R;
  if (!roomy) letGo();
  return out;
}
// the memory never shrinks, so after a large model or picture it is let go
function letGo() {
  if (HELPER?.memory.buffer.byteLength >= 1e8) HELPER = null;
}
// The same in the memory of R. If there is `more`, the first list starts with how many times lists of those kinds follow
function askIn(R, name, kinds, lists, numbers, more = []) {
  for (const a of lists) putIn(R, a);
  const at = R[name](...numbers), // before the buffer, which is new when the memory grows
    m = R.memory.buffer,
    list = (Kind, i) => {
      const [from, n] = new Uint32Array(m, at + i * 8, 2);
      return typeof Kind == "function" ? new Kind(m, from, n).slice() : Kind.set(new Kind.constructor(m, from, n));
    },
    out = kinds.map(list);
  if (more.length) for (let k = 0; k < out[0][0]; k++) more.forEach((Kind) => out.push(list(Kind, out.length)));
  return out;
}
// Moves a model there, and gives its number
function modelToRust(M) {
  const had = RS.known?.(M);
  if (had != null) return had;
  const px = M.pic?.px,
    m = M.nm,
    none = new Uint8Array(0);
  for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv || none, px?.d || none, m?.px || none, M.rest || none]) toRust(a);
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
        put(m.a, m.b, m.c, m.refl, m.glass, m.gloss, m.k, m.glow, m.flick, m.bend, m.blur, m.rise || 0, m.rock, m.snow, m.oil);
        kind("shine", m.shine);
        put(m.much);
        kind("cover", m.cover);
        put(m.lay);
        put(m.img ? pic(m.img, Math.sqrt(m.img.length / 4)) : -1, m.run || 0);
        if (g) put(pic(g.px.d, LS), g.n, g.u, g.v);
        else put(-1);
        const q = m.paint;
        if (q) put(once(q.px, () => (toRust(q.px), RS.pic(q.n[0], q.n[1] * q.n[2]))), q.n, q.c, q.h);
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
  list(K.lamps, (q) => put(q.p, q.c, q.k, q.r, q.tan, q.soft, q.through, ...q.flat));
  flat(K.lut, 3);
  flat(K.mt);
  put(K.P, K.R, K.U, K.pr, K.pc, K.ps, K.bars, K.city, K.pcol, K.ptop, K.sun, K.amb, K.sc, K.cloud, K.m1, K.m2, K.clouds, !!K.stars, !!K.fade, K.hz);
  kind("floor", K.fl);
  put(K.fa, K.fb, K.fr, K.ft, K.deep, !!K.refl, !!K.shad, K.soft, K.haze, K.rays, K.halo, !!K.bare);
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
// The opposite: K from the numbers that Scene::write() in scene.rs gives. `kept` has the shapes in it, one list for the
// scene and one for each scatter or part, and `things` the models, pictures and paints. The names of patterns and the like are
// those of the shapes, so one that Rust does not know is found in sceneToRust()
function sceneFromRust(v, kept, things) {
  let at = 0;
  const n = () => v[at++],
    // written out, since Array.from() on thousands of small parts takes most of the time
    a3 = () => [v[at++], v[at++], v[at++]],
    a4 = () => [v[at++], v[at++], v[at++], v[at++]],
    thing = () => things[n()] ?? null,
    // copied, since the workers would get all of v with a part of it
    flat = (k = 1) => {
      const many = n() * k;
      return v.slice(at, (at += many));
    },
    tree = () => ({ id: flat(), bb: flat(6), nd: flat(3) }),
    mat = (M) => {
      at++; // the pattern
      const m = {
          tex: M.tex, bump: n() ? M.bump : "", a: a3(), b: a3(), c: a3(),
          refl: n(), glass: n(), gloss: n(), k: n(), glow: n(), flick: n(), bend: n(), blur: n(), rise: n(), rock: n(), snow: n(), oil: n(), shine: n() ? M.shine : "", much: n(), cover: n() ? M.cover : "", lay: n(),
          img: thing(), run: n(), logo: null, paint: null,
        },
        px = thing();
      if (px) m.logo = { px, n: a3(), u: a4(), v: a4() };
      m.paint = thing();
      if (m.paint) at += 9; // it has the same numbers itself
      return m;
    },
    solids = (from) => {
      const o = Array.from({ length: n() }, (_, i) => {
        const q = from[i],
          type = RUST_LISTS.shape[n()],
          mesh = thing() ?? undefined;
        // `many` is a copy from before scatter was one object
        return { id: q.id, type, mesh, p: a3(), br: n(), s: a3(), R: [...a3(), ...a3(), ...a3()], lit: !!n(), clear: !!n(), m: mat(q.mat), many: q.gn == "Scattered" };
      });
      return { o, tree: tree() };
    };
  const K = solids(kept[0]);
  K.sets = Array.from({ length: n() }, (_, i) => {
    flat(CN);
    tree();
    return { kit: solids(kept[i + 1]) };
  });
  K.lamps = Array.from({ length: n() }, () => ({ p: a3(), c: a3(), k: n(), r: [...a3(), ...a3(), ...a3()], tan: n(), soft: n(), through: n(), flat: [n(), n()] }));
  K.lut = flat(3);
  K.mt = flat();
  for (const k of ["P", "R", "U"]) K[k] = a3();
  for (const k of ["pr", "pc", "ps", "bars", "city"]) K[k] = n();
  for (const k of ["pcol", "ptop", "sun", "amb", "sc", "cloud", "m1", "m2"]) K[k] = a3();
  K.clouds = n();
  K.stars = !!n();
  K.fade = !!n();
  K.hz = a3();
  K.fl = RUST_LISTS.floor[n()];
  for (const k of ["fa", "fb"]) K[k] = a3();
  for (const k of ["fr", "ft", "deep"]) K[k] = n();
  for (const k of ["refl", "shad"]) K[k] = !!n();
  for (const k of ["soft", "haze", "rays", "halo"]) K[k] = n();
  return K;
}
const camNumbers = (c) => [...c.e, ...c.f, ...c.R, ...c.U, c.h, c.v, c.lens, c.focus];
// What strip() needs to draw lines y0 to y1 of job J. J.cs has a camera for each frame, and the lines count on from one
// frame to the next. `c.xs`, if there, is the first pixel of each line to draw and the one after the
// last. Job::read() in store.rs has the numbers in the same order
function workNumbers(J, y0, y1) {
  const { W, H, cs, sharp, aa, MD } = J,
    f = Math.floor(y0 / H),
    c = cs[f],
    [x0, x1] = c.xs || [0, W];
  return Float64Array.from([
    ...camNumbers(c),
    ...[c.smart || 0, c.n || 0, W, H, x0, x1, y0 - f * H, y1 - f * H, MD, sharp ? 1 : 0, aa, c.quick || 0],
    ...(c.to ? camNumbers(c.to) : []),
  ]);
}
// draws them, in the scene in this slot
function rustWork(J, y0, y1, slot = 0) {
  const n = J.W * (y1 - y0);
  toRust(workNumbers(J, y0, y1));
  // first draw, since the memory gets a new buffer when it grows
  const d = RS.strip(slot),
    m = RS.memory.buffer;
  return { data: new Uint8ClampedArray(m, d, n * 4).slice(), hot: new Uint8Array(m, RS.shine(), n).slice() };
}
// ---------- on the page itself ----------
// Models and the last scenes stay from one time to the next. A scene is made for every move of the
// mouse, and copying a large model each time would be slow.
const SLOTS = 8; // scenes that stay. Scatter goes back and forth between two
let scenes, // the number of each scene that is there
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
// Does something with Rust on the page. If its memory is full, it gets a new one and tries again
function onPage(f) {
  if (!RS) startPage();
  try {
    return f();
  } catch (e) {
    console.warn("Starting the Rust code again.", e);
    startPage();
    return f();
  }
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
// draws lines y0 to y1 of job J on the page
const drawHere = (J, y0, y1) => onPage(() => rustWork(J, y0, y1, sceneOf(J.K)));
// lines y0 to y1 of a picture of the sky in K, w wide
const skyHere = (K, w, y0, y1) =>
  onPage(() => {
    const at = RS.sky(sceneOf(K), w, y0, y1);
    return new Uint8Array(RS.memory.buffer, at, w * (y1 - y0) * 4).slice();
  });
// The scene being shown, and what the last findHit() hit: how far away, the place in K.o (-1 nothing,
// -2 the floor), the shape, which way the surface faces, the place on the shape,
// and hP, the place for paint
let K,
  hT = 0,
  hI = -1,
  hO = null,
  hP = null,
  hx = 0,
  hy = 0,
  hz = 0,
  lx = 0,
  lz = 0;
// how far down the first surface of scene K is from a place, or nothing if there is none
const downIn = (K, p) =>
  onPage(() => {
    const at = RS.find(sceneOf(K), false, ...p, 0, -1, 0),
      [far, i] = new Float64Array(RS.memory.buffer, at, 2);
    return i >= 0 ? far : null;
  });
// Finds what a ray hits in K, from a place and in a direction that is 1 long. For a copy, hO has no
// place or size of its own. The floor may be taken out of K after comp()
const findHit = (...ray) =>
  onPage(() => {
    const at = RS.find(sceneOf(K), K.fl != "none", ...ray),
      a = new Float64Array(RS.memory.buffer, at, 12),
      Q = K.sets[a[2]];
    [hT, hI, , hx, hy, hz, lx, lz] = a;
    hP = Array.from(a.subarray(8, 11));
    if (Q) {
      hO = { ...Q.kit.o[hI], id: Q.ids ? Q.ids[a[11]] : Q.id, copy: true };
      hI = K.o.length;
    } else if (hI >= 0) hO = K.o[hI];
    return hI != -1;
  });
