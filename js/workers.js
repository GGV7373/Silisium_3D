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
    "let RS = null, RM = null, SENT = new WeakMap(), sent = 0, J, G, K, MD, cM, r0, g0, b0, nx, ny, nz, hT, hI, hO, hx, hy, hz, lx, ly, lz, qx, qy, qz, mU, mV, hU, hV, tr, tg, tb, ux, uy, uz, gw = 0, al = 1, farOff = 1e9, afar = false;",
    ...Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`),
    ...Object.entries(fns).map(([k, f]) => `const ${k} = ${f};`),
    `const work = ${work};`,
    `${eachMesh}`,
    `const unpack = ${unpack};`,
    "startRust();",
    "onmessage = (e) => { const m = e.data; takeJob(m); if (m.y1 == null) return; const { data: d, hot } = (RS ? rustWork : work)(J, m.y0, m.y1); postMessage({ y0: m.y0, d, hot }, [d.buffer, hot.buffer]); };",
  ].join("\n");
};
// What a worker does with a message: a new job, or the scene of the next frame
function takeJob(m) {
  if (m.G) {
    J = { ...m, K: null };
    G = J.G;
    if (RS) {
      toRust(G);
      RS.noise();
      J.meshes?.forEach(modelToRust);
      J.meshes = null;
      RS.keep();
    }
  }
  if (!m.K) return;
  if (!RS) return void (J.K = unpack(m.K, J.meshes));
  RS.frame();
  SENT = new WeakMap();
  sceneToRust(m.K, 0);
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
  noCrew = false,
  run = 0; // goes up when drawing stops
function stopCrew() {
  run++;
  for (const w of crew) w.terminate();
  crew = [];
}
// Draws the picture, or only lines job.from to job.to, in strips, with a worker for each core. The
// page does it itself with job.here, or if workers cannot be used. strip(y0, pixels, shine) is called
// for each finished one. If shapes move in a video, sceneAt(frame) gives the scene of a frame, and
// job.K is not used.
function crewRender(job, strip, sceneAt) {
  stopCrew();
  const { H, to: all } = job,
    back = []; // strips from workers that failed
  let y = job.from,
    left = all - y;
  // the next lines to draw: first and last. A strip never holds lines of two frames
  const take = (step) => {
    if (back.length || y >= all) return back.pop();
    const s = [y, Math.min(y + step, y - (y % H) + H, all)];
    y = s[1];
    return s;
  };
  function here() {
    const me = run;
    let step = 4,
      frame = -1,
      { K } = job;
    setTimeout(function go() {
      const s = me == run && take(step);
      if (!s) return;
      const t = performance.now(),
        f = Math.floor(s[0] / H);
      if (sceneAt && f != frame) K = unpack(sceneAt((frame = f)), job.meshes);
      const { data, hot } = drawHere({ ...job, K }, ...s);
      // short enough that the page still answers
      step = cl(Math.round((step * 40) / (performance.now() - t)), 4, 32);
      setTimeout(go);
      strip(s[0], data, hot);
    });
  }
  const bad = (e) => {
    if (noCrew) return;
    console.warn("Rendering on one core instead.", e?.message || e);
    noCrew = true;
    back.push(...crew.map((w) => w.at).filter(Boolean));
    stopCrew();
    here();
  };
  if (job.here || noCrew || cores() < 2) return here();
  const n = crewSize(copyBytes(job.meshes || [], shapesIn(job.K || sceneAt(0))), cores());
  try {
    const url = URL.createObjectURL(
      new Blob([workerCode()], { type: "text/javascript" }),
    );
    for (let i = 0; i < n; i++) crew.push(new Worker(url));
    URL.revokeObjectURL(url);
    const next = (w) => {
      // long strips first, since each one also needs the lines next to it, and short
      // ones at the end, so all cores finish together
      w.at = take(cl(Math.ceil((all - y) / n / 3), 8, 32));
      if (!w.at) return;
      const f = Math.floor(w.at[0] / H),
        m = { y0: w.at[0], y1: w.at[1] };
      if (sceneAt && w.frame != f) {
        w.frame = f;
        m.K = sceneAt(f);
      }
      w.postMessage(m);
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
        bad(e);
      };
      w.postMessage(job);
    }
    crew.forEach(next);
  } catch (e) {
    bad(e);
  }
}
