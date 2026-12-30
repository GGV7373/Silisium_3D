"use strict";
// ---------- workers: the final render on all processor cores ----------
// Browsers refuse to load worker files when the page is opened from a folder, so
// the worker is put together from the functions that are already on this page.
// If the ray tracer starts to use a new function or variable, add its name here.
// tests/workers.test.js fails if one is missing.
const workerCode = () => {
  const fns = {
      cl,
      hyp,
      noise,
      fbm,
      sky,
      tsd,
      loc,
      meshHit,
      nmRead,
      meets,
      hit,
      toRust,
      modelToRust,
      sceneToRust,
      newRust,
      startRust,
      camNumbers,
      rustWork,
      takeJob,
      strike,
      among,
      veil,
      shade,
      fan,
      shadow,
      smear,
      texel,
      tex,
      thread,
      stamp,
      height,
      bump,
      haze,
      shine,
      trace,
      toB,
      dot,
      across,
      dice,
      puddle,
      beams,
      under,
      foam,
      ray,
      between,
      eye,
      rows,
      crisp,
    },
    data = { WASM, RUST_LISTS, TS, LS, CLOTH, E, pl, SUB, PN, SOFT, GLOW, HARD, BUBBLE };
  return [
    '"use strict";',
    "const C = Math.cos, Si = Math.sin, PI = Math.PI, stk = new Int32Array(128), near = new Int32Array(1024), nearC = new Int32Array(4096), stack = new Int32Array(64);",
    "let RS = null, RM = null, J, G, K, MD, cM, r0, g0, b0, nx, ny, nz, hT, hI, hO, hx, hy, hz, lx, ly, lz, qx, qy, qz, mU, mV, hU, hV, tr, tg, tb, ux, uy, uz, gw = 0, al = 1, farOff = 1e9, afar = false;",
    ...Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`),
    ...Object.entries(fns).map(([k, f]) => `const ${k} = ${f};`),
    `const work = ${work};`,
    `${eachMesh}`,
    `const unpack = ${unpack};`,
    "startRust();",
    "onmessage = (e) => { const m = e.data; takeJob(m); if (m.y1 == null) return; const { data: d, hot } = (RS ? rustWork : work)(J, m.y0, m.y1); postMessage({ y0: m.y0, d, hot }, [d.buffer, hot.buffer]); };",
  ].join("\n");
};
// ---------- Rust ----------
// The workers use the ray tracer in rust/src, and so does the page for small pictures and normal
// maps, and to find what a ray hits. The one in JavaScript is for browsers without WebAssembly. They give exactly the same picture in Node, which
// workers.test.js checks. After a change in rust/, run: node rust/build.js
let RS = null, // what rust/src/wasm.rs offers, or null
  RM = null; // the code, ready to start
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
function startRust() {
  try {
    RS = newRust();
  } catch {}
}
// Does something on the page itself with rust(), or with js() if WebAssembly does not work
let noRust = false;
function rustFails(e) {
  console.warn("Using JavaScript instead of Rust.", e);
  RS = FIND = null;
  noRust = true;
}
function onPage(rust, js) {
  if (!noRust)
    try {
      if (!RS) {
        startRust();
        toRust(G);
        RS.keep();
      }
      return rust();
    } catch (e) {
      rustFails(e);
    }
  return js();
}
// ---------- what a ray hits, in Rust ----------
// This has a memory of its own, where models stay from one scene to the next. A scene is made for
// every move of the mouse, and copying a large model each time would be slow.
let FIND = null; // rs, the models and scenes that are there, how many scenes so far, and bytes of models
const FINDS = 8, // scenes that stay. Scatter goes back and forth between two
  O3 = [0, 0, 0],
  // rays only need the shapes, so this is what the rest of the scene is
  BLANK = { lamps: [], fx: [], lut: [], mt: [], P: O3, R: O3, U: O3, pr: 0, pc: 0, ps: 0, pcol: O3, sun: O3, amb: O3, sc: O3, cloud: O3, m1: O3, m2: O3, clouds: 0, hz: O3, fl: "none", fa: O3, fb: O3, fr: 0, ft: 0, deep: 0, soft: 0, haze: 0, rays: 0 },
  BLANK_MAT = { tex: "plain", bump: "", a: O3, b: O3, c: O3, refl: 0, glass: 0, gloss: 0, k: 0, glow: 0, flick: 0, bend: 0, blur: 0, rock: 0, snow: 0 };
// the picture of a model only matters if rays go through some of it
const findMesh = (M) => ({ ...slimMesh(M), ...(!(M.uv && M.pic?.px?.cut) && { uv: null, pic: null }) });
// the number of scene K there, which is moved there first if it is new
function finderOf(K) {
  const at = FIND?.scenes.get(K);
  if (at >= FIND?.n - FINDS) return at % FINDS;
  const need = copyBytes(meshesOf(K).map(findMesh), []);
  // forget the models when many are not used any more. The memory itself never shrinks
  if (FIND && FIND.bytes > need * 2 + 5e7) {
    const { rs } = FIND;
    rs.frame();
    FIND = rs.memory.buffer.byteLength > need * 4 + 2e8 ? null : { rs };
  }
  if (!FIND?.scenes) FIND = { rs: FIND?.rs || newRust(), models: new WeakMap(), scenes: new WeakMap(), n: 0, bytes: 0 };
  const F = FIND,
    old = RS,
    model = (M) => {
      const q = F.models.get(M);
      // the picture can come later than the model
      if (q && q.px == M.pic?.px && q.nm == M.nm) return q.i;
      const m = findMesh(M),
        i = modelToRust(m);
      F.models.set(M, { i, px: M.pic?.px, nm: M.nm });
      F.bytes += copyBytes([m], []);
      return i;
    },
    bare = (q) => ({ tree: q.tree, o: q.o.map((o) => ({ ...o, m: BLANK_MAT, mesh: o.mesh && model(o.mesh) })) });
  RS = F.rs;
  try {
    sceneToRust({ ...BLANK, ...bare(K), sets: K.sets.map((q) => ({ at: q.at, tree: q.tree, kit: bare(q.kit) })) });
    RS.finder(F.n % FINDS);
  } finally {
    RS = old;
  }
  F.scenes.set(K, F.n);
  return F.n++ % FINDS;
}
// hit() for the page, with the answer in the same variables: hT, hI, hO, hx, hy, hz, lx and lz.
// For a copy, hO has no place or size of its own
function findHit(...ray) {
  if (!noRust)
    try {
      const i = finderOf(K),
        { rs } = FIND,
        at = rs.find(i, K.fl != "none", ...ray),
        a = new Float64Array(rs.memory.buffer, at, 8),
        Q = K.sets[a[2]];
      [hT, hI, , hx, hy, hz, lx, lz] = a;
      if (Q) {
        hO = { ...Q.kit.o[hI], id: Q.id, copy: true };
        hI = K.o.length;
      } else if (hI >= 0) hO = K.o[hI];
      return hI != -1;
    } catch (e) {
      rustFails(e);
    }
  return hit(...ray);
}
// The pixels of a small picture of K, drawn at once
function smallPic(K1, W, H, c) {
  const J = { K: K1, W, H, cs: [c], MD: 3, aa: 2 };
  return onPage(
    () => {
      RS.frame();
      sceneToRust(K1);
      return rustWork(J, 0, H).data;
    },
    () => {
      const old = [K, MD],
        { data } = work(J, 0, H);
      [K, MD] = old;
      return data;
    },
  );
}
// Copies some numbers into the memory of the Rust code
function toRust(a) {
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
// Moves everything in K there. The order is the same as in Scene::read() in scene.rs. Models that
// stay for a whole video are numbers already
function sceneToRust(K) {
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
    seen = new Map(),
    once = (a, f) => {
      if (!seen.has(a)) seen.set(a, f(a));
      return seen.get(a);
    },
    pic = (d, n) =>
      once(d, () => {
        toRust(d);
        return RS.pic(n, n);
      }),
    model = (M) => (M == null ? -1 : typeof M == "number" ? M : once(M, modelToRust)),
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
  RS.scene();
}
const camNumbers = (c) => [...c.e, ...c.f, ...c.R, ...c.U, c.h, c.v, c.lens, c.focus];
// work(), in Rust. strip() in wasm.rs reads the numbers in the same order
function rustWork(J, y0, y1) {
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
  const d = RS.strip(),
    m = RS.memory.buffer;
  return { data: new Uint8ClampedArray(m, d, n * 4).slice(), hot: new Uint8Array(m, RS.shine(), n).slice() };
}
// What a worker does with a message: a new job, or the scene of the next frame
function takeJob(m) {
  if (m.G) {
    J = { ...m, K: null };
    G = J.G;
    if (RS) {
      toRust(G);
      J.meshes?.forEach(modelToRust);
      J.meshes = null;
      RS.keep();
    }
  }
  if (!m.K) return;
  if (!RS) return void (J.K = unpack(m.K, J.meshes));
  RS.frame();
  sceneToRust(m.K);
}
// Draws lines y0 to y1 of job J; runs inside the worker. J.cs has a camera for each
// frame, and the lines count on from one frame to the next.
function work(J, y0, y1) {
  const { W, H, cs, sharp, aa } = J,
    f = Math.floor(y0 / H),
    c = cs[f],
    d = new Uint8ClampedArray(W * (y1 - y0) * 4),
    im = { data: d, top: y0 - f * H, hot: new Uint8Array(W * (y1 - y0)) },
    cen = new Map();
  y0 -= f * H;
  y1 -= f * H;
  ({ K, MD } = J);
  if (sharp) for (let y = y0; y < y1; y++) crisp(im, W, H, c, y, cen, aa);
  else rows(im, W, H, c, y0, y1, aa);
  return im;
}
// K with f(model) in place of every model
function eachMesh(K, f) {
  const to = (a) => a.map((o) => (o.mesh == null ? o : { ...o, mesh: f(o.mesh) }));
  return { ...K, o: to(K.o), sets: K.sets.map((q) => ({ ...q, kit: { ...q.kit, o: to(q.kit.o) } })) };
}
// only what the ray tracer needs from a model, since every worker gets a copy
const slimMesh = ({ bb, nd, id2, I, N, k, dim, uv, pic, nm }) => ({ bb, nd, id2, I, N, k, dim, uv, pic: pic && { px: pic.px }, nm });
function forWorker(K) {
  const m = new Map(),
    slim = (M) => {
      if (!m.has(M)) m.set(M, slimMesh(M));
      return m.get(M);
    };
  return eachMesh(K, slim);
}
// The scene as it is in one frame of a video. The models that never change are in `meshes`
// already, so only their number is sent.
const unpack = (K, meshes) => eachMesh(K, (M) => (typeof M == "number" ? meshes[M] : M));
const pack = (K, meshes) =>
  eachMesh(K, (M) => {
    const i = meshes.indexOf(M);
    return i < 0 ? slimMesh(M) : i;
  });
// all the shapes in K, also the ones that are copied, and their models
const shapesIn = (K) => [...K.o, ...K.sets.flatMap((q) => q.kit.o)],
  meshesOf = (K) => [...new Set(shapesIn(K).map((o) => o.mesh).filter(Boolean))];
// How many bytes the models and pictures take in each worker. The same one in several shapes
// is copied once. `shapes` can have numbers instead of models, see pack().
function copyBytes(meshes, shapes) {
  const all = new Set(shapes.flatMap((o) => [o.m.img, o.m.logo?.px.d]));
  for (const M of [...meshes, ...shapes.map((o) => o.mesh)])
    if (M?.I) for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv, M.pic?.px?.d, M.nm?.px]) all.add(a);
  let n = 0;
  for (const a of all) n += a?.byteLength || 0;
  return n;
}
const COPY_ROOM = 5e8, // bytes for the copies in all workers together
  // one core is left for the page itself
  cores = () => cl((navigator.hardwareConcurrency || 2) - 1, 1, 16),
  // fewer workers for a large scene, or the memory could run out
  crewSize = (bytes, most) => Math.min(most, Math.max(2, Math.floor(COPY_ROOM / Math.max(bytes, 1))));
let crew = [],
  noCrew = false;
function stopCrew() {
  for (const w of crew) w.terminate();
  crew = [];
}
// Hands out the picture, or only lines job.from to job.to, in strips. strip(y0, pixels, shine) is called for each finished
// one, fail() if workers cannot be used. Returns false if it could not start. If shapes move
// in a video, sceneAt(frame) gives the scene of a frame, and job.K is not used.
function crewRender(job, strip, fail, sceneAt) {
  stopCrew();
  const most = cores();
  if (noCrew || most < 2) return false;
  const n = crewSize(copyBytes(job.meshes || [], shapesIn(job.K || sceneAt(0))), most);
  const H = job.H,
    all = job.to;
  let y = job.from,
    left = all - y;
  const bad = (e) => {
    console.warn("Rendering on one core instead.", e?.message || e);
    noCrew = true;
    stopCrew();
  };
  try {
    const url = URL.createObjectURL(
      new Blob([workerCode()], { type: "text/javascript" }),
    );
    for (let i = 0; i < n; i++) crew.push(new Worker(url));
    URL.revokeObjectURL(url);
    const next = (w) => {
      if (y >= all) return;
      // long strips first, since each one also needs the lines next to it, and short
      // ones at the end, so all cores finish together
      const step = cl(Math.ceil((all - y) / n / 3), 8, 32);
      // a strip never holds lines of two frames
      const y1 = Math.min(y + step, y - (y % H) + H, all);
      const f = Math.floor(y / H),
        m = { y0: y, y1 };
      if (sceneAt && w.frame != f) {
        w.frame = f;
        m.K = sceneAt(f);
      }
      w.postMessage(m);
      y = y1;
    };
    for (const w of crew) {
      w.onmessage = ({ data: { y0, d, hot } }) => {
        left -= d.length / job.W / 4;
        next(w);
        if (!left) stopCrew();
        strip(y0, d, hot);
      };
      w.onerror = (e) => {
        e.preventDefault();
        if (noCrew) return;
        bad(e);
        fail();
      };
      w.postMessage(job);
    }
    crew.forEach(next);
    return true;
  } catch (e) {
    bad(e);
    return false;
  }
}
