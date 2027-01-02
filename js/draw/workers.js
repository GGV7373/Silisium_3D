"use strict";
// ---------- workers: the final render on all processor cores ----------
// Browsers refuse to load worker files when the page is opened from a folder, so
// the worker is put together from the functions that are already on this page.
// If rustWork() or takeJob() start to use a new function or variable, add its name here.
// tests/workers.test.js fails if one is missing.
const workerCode = () => {
  const fns = { toRust, modelToRust, sceneToRust, newRust, camNumbers, workNumbers, rustWork, takeJob },
    data = { WASM, RUST_LISTS, LS };
  return [
    '"use strict";',
    "let RM = null, SENT, sent = 0, J;",
    ...Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`),
    ...Object.entries(fns).map(([k, f]) => `const ${k} = ${f};`),
    "const RS = newRust();",
    "onmessage = (e) => { const m = e.data; takeJob(m); if (m.y1 == null) return; const { data: d, hot } = rustWork(J, m.y0, m.y1); postMessage({ y0: m.y0, d, hot }, [d.buffer, hot.buffer]); };",
  ].join("\n");
};
// What a worker does with a message: a new job, or the scene of the next frame
function takeJob(m) {
  if (m.G) {
    J = { ...m, K: null };
    toRust(m.G);
    RS.noise();
    J.meshes?.forEach(modelToRust);
    J.meshes = null;
    RS.keep();
  }
  if (!m.K) return;
  RS.frame();
  SENT = new WeakMap();
  sceneToRust(m.K, 0);
}
// K with f(model) in place of every model
function eachMesh(K, f) {
  const to = (a) => a.map((o) => (o.mesh == null ? o : { ...o, mesh: f(o.mesh) }));
  return { ...K, o: to(K.o), sets: K.sets.map((q) => ({ ...q, kit: { ...q.kit, o: to(q.kit.o) } })) };
}
// only what the ray tracer needs from a model, since every worker gets a copy
const slimMesh = ({ bb, nd, id2, I, N, k, dim, uv, pic, nm, rest }) => ({ bb, nd, id2, I, N, k, dim, uv, pic: pic && { px: pic.px }, nm, rest });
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
  const all = new Set(shapes.flatMap((o) => [o.m.img, o.m.logo?.px.d, o.m.paint?.px]));
  for (const M of [...meshes, ...shapes.map((o) => o.mesh)])
    if (M?.I) for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv, M.pic?.px?.d, M.nm?.px, M.rest]) all.add(a);
  let n = 0;
  for (const a of all) n += a?.byteLength || 0;
  return n;
}
const COPY_ROOM = 5e8, // bytes for the copies in all workers together
  // one core is left for the page itself
  cores = () => {
    const n = cl((navigator.hardwareConcurrency || 2) - 1, 1, 16),
      part = { half: 2, few: 4 }[SET.cores] || 1;
    // with only one, the page would have to draw by itself
    return Math.max(Math.min(n, 2), Math.round(n / part));
  },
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
  // the program has one copy for all cores
  const n = APP ? cores() : crewSize(copyBytes(job.meshes || [], shapesIn(job.K || sceneAt(0))), cores());
  try {
    if (APP) crew = appCrew(n);
    else {
      const url = URL.createObjectURL(new Blob([workerCode()], { type: "text/javascript" }));
      for (let i = 0; i < n; i++) crew.push(new Worker(url));
      URL.revokeObjectURL(url);
    }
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
