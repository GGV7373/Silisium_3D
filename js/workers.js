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
      meshHit,
      meets,
      hit,
      shade,
      fan,
      shadow,
      smear,
      texel,
      tex,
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
    data = { TS, E, pl, SUB, PN, SOFT, GLOW, HARD, BUBBLE };
  return [
    '"use strict";',
    "const C = Math.cos, Si = Math.sin, PI = Math.PI, stk = new Int32Array(128), near = new Int32Array(1024), stack = new Int32Array(64);",
    "let G, K, MD, cM, r0, g0, b0, nx, ny, nz, hT, hI, hx, hy, hz, lx, ly, lz, qx, qy, qz, mU, mV, hU, hV, tr, tg, tb, ux, uy, uz, gw = 0, al = 1, farOff = 1e9, afar = false;",
    ...Object.entries(data).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`),
    ...Object.entries(fns).map(([k, f]) => `const ${k} = ${f};`),
    `const work = ${work};`,
    `const unpack = ${unpack};`,
    "let J; onmessage = (e) => { if (e.data.G) { J = e.data; G = J.G; return; } if (e.data.K) J.K = unpack(e.data.K, J.meshes); const { data: d, hot } = work(J, e.data.y0, e.data.y1); postMessage({ y0: e.data.y0, d, hot }, [d.buffer, hot.buffer]); };",
  ].join("\n");
};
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
// only what the ray tracer needs from a model, since every worker gets a copy
const slimMesh = ({ bb, nd, id2, I, N, k, dim, uv, pic }) => ({ bb, nd, id2, I, N, k, dim, uv, pic: pic && { px: pic.px } });
function forWorker(K) {
  const m = new Map(),
    slim = (M) => {
      if (!m.has(M)) m.set(M, slimMesh(M));
      return m.get(M);
    };
  return { ...K, o: K.o.map((o) => (o.mesh ? { ...o, mesh: slim(o.mesh) } : o)) };
}
// The scene as it is in one frame of a video. The models that never change are in `meshes`
// already, so only their number is sent.
const unpack = (K, meshes) => ({ ...K, o: K.o.map((o) => (typeof o.mesh == "number" ? { ...o, mesh: meshes[o.mesh] } : o)) });
function pack(K, meshes) {
  return {
    ...K,
    o: K.o.map((o) => {
      if (!o.mesh) return o;
      const i = meshes.indexOf(o.mesh);
      return { ...o, mesh: i < 0 ? slimMesh(o.mesh) : i };
    }),
  };
}
// How many bytes the models and pictures take in each worker. The same one in several shapes
// is copied once. `shapes` can have numbers instead of models, see pack().
function copyBytes(meshes, shapes) {
  const all = new Set(shapes.map((o) => o.m.img));
  for (const M of [...meshes, ...shapes.map((o) => o.mesh)])
    if (M?.I) for (const a of [M.bb, M.nd, M.id2, M.I, M.N, M.uv, M.pic?.px?.d]) all.add(a);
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
  const n = crewSize(copyBytes(job.meshes || [], (job.K || sceneAt(0)).o), most);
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
