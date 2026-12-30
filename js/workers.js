"use strict";
// ---------- workers: the final render on all processor cores ----------
// Browsers refuse to load worker files when the page is opened from a folder, so
// the worker is put together from the functions that are already on this page.
// If the ray tracer starts to use a new function or variable, add its name here.
// tests/workers.test.js fails if one is missing.
const workerCode = () => {
  const fns = {
      cl,
      noise,
      fbm,
      sky,
      tsd,
      loc,
      nmRead,
      meets,
      hit,
      rustHit,
      rustHaze,
      toRust,
      modelToRust,
      sceneToRust,
      startRust,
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
    data = { WASM, TS, CLOTH, E, pl, SUB, PN, SOFT, GLOW, HARD, BUBBLE };
  return [
    '"use strict";',
    "const C = Math.cos, Si = Math.sin, PI = Math.PI, stk = new Int32Array(128), near = new Int32Array(1024), nearC = new Int32Array(4096), stack = new Int32Array(64);",
    "let RS = null, RO, J, G, K, MD, cM, r0, g0, b0, nx, ny, nz, hT, hI, hO, hx, hy, hz, lx, ly, lz, qx, qy, qz, mU, mV, hU, hV, tr, tg, tb, ux, uy, uz, gw = 0, al = 1, farOff = 1e9, afar = false;",
    ...Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`),
    ...Object.entries(fns).map(([k, f]) => `const ${k} = ${f};`),
    // startRust() puts the ones in Rust in their place
    `let meshHit = ${meshHit}, haze = ${haze};`,
    `const work = ${work};`,
    `${eachMesh}`,
    `const unpack = ${unpack};`,
    "startRust();",
    "onmessage = (e) => { const m = e.data; takeJob(m); if (m.y1 == null) return; const { data: d, hot } = work(J, m.y0, m.y1); postMessage({ y0: m.y0, d, hot }, [d.buffer, hot.buffer]); };",
  ].join("\n");
};
// ---------- Rust ----------
// The slowest functions are also in Rust, in rust/src/lib.rs, and the workers use those. The
// JavaScript ones are for the page itself, and for browsers without WebAssembly. Both give
// exactly the same picture. After a change in rust/, run: node rust/build.js
let RS = null, // what rust/src/wasm.rs offers, or null
  RO = null; // the answers from it
function startRust() {
  try {
    const b = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0));
    RS = new WebAssembly.Instance(new WebAssembly.Module(b)).exports;
  } catch {
    return;
  }
  meshHit = rustHit;
  haze = rustHaze;
}
function rustHit(M, ox, oy, oz, dx, dy, dz, max, any) {
  const t = RS.hit(M.at, ox, oy, oz, dx, dy, dz, max, any);
  if (t < 1e9 && !any) {
    nx = RO[0];
    ny = RO[1];
    nz = RO[2];
    mU = RO[3];
    mV = RO[4];
  }
  return t;
}
function rustHaze(ox, oy, oz, dx, dy, dz, T) {
  const s = K.sun;
  RS.haze(ox, oy, oz, dx, dy, dz, T, s[0], s[1], s[2], r0, g0, b0, al);
  r0 = RO[0];
  g0 = RO[1];
  b0 = RO[2];
  al = RO[3];
}
// Copies some numbers into the memory of the Rust code
function toRust(a) {
  const p = RS.room(a.byteLength);
  new Uint8Array(RS.memory.buffer, p, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
}
// Moves a model there. What is left has its number, `at`, and the picture for texel()
function modelToRust(M) {
  if (M.at != null) return M;
  const px = M.uv && M.pic?.px,
    m = M.nm,
    none = new Uint8Array(0);
  for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv || none]) toRust(a);
  // only how solid each pixel is
  toRust(px?.cut ? Uint8Array.from({ length: px.w * px.h }, (_, i) => px.d[i * 4 + 3]) : none);
  toRust(m ? m.px : none);
  return { pic: M.pic, at: RS.mesh(M.k, ...M.dim, px?.w || 0, px?.h || 0, m?.cols || 0, m?.q || 0, m?.W || 0, m?.R || 0) };
}
// The same for all models and particles in K
function sceneToRust(K) {
  const done = new Map();
  K = eachMesh(K, (M) => {
    if (!done.has(M)) done.set(M, modelToRust(M));
    return done.get(M);
  });
  const d = new Float32Array(K.fx.reduce((n, B) => n + B.d.length, 0));
  let n = 0;
  for (const B of K.fx) {
    d.set(B.d, n);
    n += B.d.length;
  }
  toRust(Float64Array.from(K.fx.flatMap((B) => [B.x, B.y, B.z, B.r, B.d.length])));
  toRust(d);
  RS.dust();
  // the memory gets a new buffer when it grows
  RO = new Float64Array(RS.memory.buffer, RS.out(), 5);
  return K;
}
// What a worker does with a message: a new job, or the scene of the next frame
function takeJob(m) {
  if (m.G) {
    J = { ...m };
    G = J.G;
    if (RS) {
      if (J.meshes) J.meshes = J.meshes.map(modelToRust);
      RS.keep();
    }
  } else if (m.K) RS?.frame();
  if (!m.K) return;
  J.K = J.meshes ? unpack(m.K, J.meshes) : m.K;
  if (RS) J.K = sceneToRust(J.K);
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
