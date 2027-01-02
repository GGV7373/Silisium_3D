"use strict";
// Checks that the code sent to the workers is complete and draws exactly the same
// pixels as the page itself. Run with: node tests/workers.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert"),
  code = require("./code.js");
const files = ["utils", "wasm", "rust", "library", "effects", "scenes", "mesh", "paint", "comp", "land", "melt", "build", "scatter", "text", "body", "people", "figure", "moves", "rig", "clothes", "cut", "detail", "settings", "workers", "program", "render", "film", "rope", "history"];
// a part of a file, when the rest of it needs the page
function cutOut(f, a, b) {
  const t = code(f);
  assert(t.includes(a) && t.includes(b), `${f}.js: "${a}" or "${b}" is gone`);
  return t.slice(t.indexOf(a), t.indexOf(b));
}
const src = files
  .map(code)
  .join("\n") + cutOut("files", "const num =", "// Puts the shapes of scene q");
global.Image = class {}; // pictures are put in by hand below
// the same number of workers on every computer, also one with two cores
Object.defineProperty(navigator, "hardwareConcurrency", { value: 4 });
const D = new Function(
  src +
    `
// the color of one ray from o in direction d, as exact as it is worked out
const rgb = (k, o, d) => onPage(() => {
  const at = RS.look(sceneOf(k), 5, ...o, ...d);
  return Array.from(new Float64Array(RS.memory.buffer, at, 3));
});
return { guessPlace, isUnder, standOf, byPiece, mul3, rotOf, ACTS, BODY, smoothPeople, SHOES, person, PEOPLE, POSES, relOf, bodyOf, piecesOf, HAIR, TOPS, LOWS, FACES, dropScenes: () => (scenes = new WeakMap()), oldModels: () => (sent = 1e9), sent: () => sent, crewRender, drawHere, noCrew: () => noCrew, nmBake, DEMO, WASM_OF, IMGS, CLOTH, LOGO_SIDES, K: () => K, set: (k) => (K = k), filmShots, flight, newFilm, clean, webm, FPS, BUMPS, TX, FL, FX, MATS, TY, O, W0, CAM, FLOOR0, fxObj, addMesh, MESH, usedMesh, load, comp, cam, G, forWorker, workerCode, addFlare, addGlints, holeAt, addBloom, addRetro, addLook, addTint, addCorners, addEdges, cleanOut, quant, OUT, OPT, objC: (o) => comp({ w: W0(), o: [o] }).o[0], aimAt, spinBy, anglesOf, made, shapesAt, stance, pack, slimMesh, copyBytes, crewSize, COPY_ROOM, cutShape, cornersOf, facesOf, wearFaces, readFaces, simplify, fewer, letterTris, BUILT, OUTLINES, TURN, outline, fitTurn, mirrored, arranged, flipMesh, spread, copyAt, LANDS, landY, landHeights, groundMat, melted, wearTris, unmelt, lighter, lighterFilm, lessOf, nmPack, nmUnpack, nmFlip, b64, MASK_N, FINE_N, H_STEP, SCAT, shapesIn, rgb, hit: (k, o, d) => { K = k; return findHit(...o, ...d) ? { t: hT, n: [hx, hy, hz], i: hI, id: hI < 0 ? null : hO.id, copy: hI >= 0 && !!hO.copy, l: hI < 0 ? null : [lx, lz] } : null; }, SIDES, BEND, OWN, newPart, partShapes, at: (k, o, d) => rgb(k, o, d).reduce((a, b) => a + b) };`,
)();
// a stand-in for a worker: runs the code in a scope of its own
const worker = (post) => new Function("post", "let onmessage; const postMessage = post;\n" + D.workerCode() + "\nreturn (d) => onmessage({ data: d });")(post);
assert.equal(D.WASM_OF, require("../rust/build.js")(), "js/made/wasm.js is old. Run: node rust/build.js");
// Small versions of pictures from before, so a change in the ray tracer that nobody meant is found.
// After one that was meant, look at the pictures and run: node tests/workers.test.js --keep
const KEPT = path.join(__dirname, "pictures.json"),
  keep = process.argv.includes("--keep"),
  kept = keep ? {} : JSON.parse(fs.readFileSync(KEPT, "utf8")),
  known = (name, d, W, H) => {
    const N = 6,
      small = [];
    for (let y = 0; y < H; y += N)
      for (let x = 0; x < W; x += N)
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s += d[((y + j) * W + x + i) * 4 + c];
          small.push(Math.round(s / N / N));
        }
    if (keep) return void (kept[name] = Buffer.from(small).toString("base64"));
    const was = Buffer.from(kept[name] || "", "base64"),
      off = Math.max(...small.map((v, i) => Math.abs(v - was[i])));
    // sine and the like may give other last digits in another version of Node
    assert(off <= 3, `${name}: the picture has changed by ${off}`);
  };
const mesh = D.addMesh([-1, 0, -1, 1, 0, -1, 0, 2, 0, -1, 0, 1, 1, 0, 1, 0, 2, 0]);
// a standing square with a picture: red, green, blue and see-through quarters
const skinned = D.addMesh(
  [-1, -1, 0, 1, 1, 0, 1, -1, 0, -1, -1, 0, -1, 1, 0, 1, 1, 0],
  [0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0],
  "data:image/png;base64,",
);
D.MESH[skinned].pic.px = {
  w: 2,
  h: 2,
  d: Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0]),
  cut: true,
};
// every pattern, shape and effect, on every floor
const o = [];
Object.keys(D.TX).forEach((t, i) =>
  o.push(D.O("sphere", [i - 5, 0.5, 2], [0.5, 0.5, 0.5], { ...D.MATS.Glass, tex: t, flick: i % 2 ? 0.5 : 0, blur: i % 3 ? 0 : 0.4, bump: Object.keys(D.BUMPS)[i % 4], glow: i % 2 ? 0.3 : 0 })),
);
o.find((q) => q.mat.tex == "plain").mat.glass = 0.8;
Object.keys(D.TY)
  .filter((t) => !["fx", "scat", "melt", "rope", "part"].includes(t))
  .forEach((t, i) => {
    const q = D.O(t, [i * 1.2 - 4, 1.8, 3], [0.5, 0.5, 0.5], "Chrome", 20, 10);
    if (t == "mesh") q.mesh = mesh;
    o.push(q);
    o.push({ ...structuredClone(q), p: [i * 1.2 - 4, 3.2, 3], twist: 90, curve: 60 });
  });
for (const twist of [0, 60])
  o.push({
    ...D.O("mesh", [twist / 60, 1, -1], [0.6, 0.6, 0.6], { ...D.MATS.Plastic, tex: "own", a: "#ffffff" }),
    mesh: skinned,
    twist,
  });
// those that came later have a picture of their own, so the others keep theirs
const LATER = ["papers", "curl", "motes"];
for (const k in D.FX) if (!LATER.includes(k)) o.push(D.fxObj(k));
// copies of a lamp, an effect and a model, terrain with everything, and melted shapes
const scatter = (of, on, more) => ({ ...D.O("scat", [0, 0, 0], [4, 1, 4], "Plastic"), scat: { ...D.SCAT(), of, on: on.map((q) => q.id), ...more } });
{
  const land = { ...D.O("land", [0, 0.5, 9], [6, 0.5, 4], D.groundMat("mountains")), land: { k: "mountains", v: 3, n: 3, r: 0.6 } },
    kit = [D.O("cone", [0, 0.4, 0], [0.2, 0.4, 0.2], "Bark"), { ...D.O("mesh", [0, 0.9, 0], [0.2, 0.2, 0.2], "Gold"), mesh }, { ...D.O("sphere", [0, 1.2, 0], [0.05, 0.05, 0.05], "Neon"), light: 0.3 }];
  o.push(land, scatter(kit, [land], { num: 25 }), scatter([D.fxObj("smoke"), kit[0]], [], { num: 3, size: 0.4 }));
  o.push(D.melted([D.O("sphere", [-3, 1, -1], [0.5, 0.5, 0.5], "Chrome"), D.O("cyl", [-2.5, 1, -1], [0.2, 0.7, 0.2], "Chrome", 0, 60)]));
}
o[0].light = 1;
D.IMGS.set("logo", { d: new Uint8ClampedArray(512 * 512 * 4).map((_, i) => i % 251) });
for (const q of o) if (D.CLOTH.includes(q.mat.tex) || q.type == "box") q.mat = { ...q.mat, logo: { src: "logo", on: "front", size: 1, x: 0, y: 0, turn: 20 } };
o.find((q) => q.type == "fx").light = 2;
const W = 48,
  H = 36,
  c = D.cam(D.CAM({ pitch: 12 }), W / H);
// The page and a worker must draw exactly the same. Everything on every floor takes minutes, since
// each ray looks at every particle, so it is split up: all the shapes, all the effects, and then
// all the floors with a few of each.
{
  const same = (name, a, floor, sharp, lens = 0, rays = 0) => {
      const K = D.comp({ w: D.W0({ floor, rays, soft: sharp ? 0.6 : 0 }), o: a }),
        im = K.o.find((q) => q.m.tex == "image");
      // the picture data normally comes from an <img>, which Node does not have
      if (im) im.m.img = new Uint8ClampedArray(256 * 256 * 4).map((_, i) => i % 251);
      const job = { G: D.G, K: D.forWorker(K), MD: 3, W, H, cs: [{ ...c, lens }], sharp, aa: 2 },
        whole = D.drawHere({ ...job, K }, 0, H),
        out = new Uint8ClampedArray(W * H * 4),
        hot = new Uint8Array(W * H),
        send = worker((m) => {
          out.set(m.d, m.y0 * W * 4);
          hot.set(m.hot, m.y0 * W);
        });
      send(structuredClone(job));
      for (let y = 0; y < H; y += 10) send({ y0: y, y1: Math.min(H, y + 10) });
      name += `, floor ${floor}, sharp ${sharp}`;
      assert(new Set(whole.data).size > 20, `${name}: the picture is empty`);
      assert.deepEqual(out, whole.data, name);
      assert(whole.hot.some((v) => v), `${name}: nothing shines`);
      assert.deepEqual(hot, whole.hot, `${name}: shine`);
      known(name + (lens ? ", blurry" : ""), out, W, H);
    },
    solid = o.filter((q) => q.type != "fx"),
    fx = o.filter((q) => q.type == "fx"),
    // a lamp of glass, something bent, a model, and the smoke, which is a lamp too
    // a model with a normal map
    ball = D.melted([D.O("torus", [2, 1, 0], [0.7, 0.3, 0.7], "Chrome", 0, 50), D.O("sphere", [2, 1, 0], [0.5, 0.5, 0.5], "Chrome")]),
    few = [o[0], solid.find((q) => q.twist), solid.find((q) => q.mesh), fx[0]];
  D.wearTris(ball, Array.from(D.made(ball).P, (v, i) => v * ball.s[i % 3]), null);
  ball.type = "mesh";
  D.simplify([ball], 0.1, true);
  assert(D.MESH[ball.mesh].nm, "no normal map");
  for (const sharp of [true, false]) {
    same("light rays and a normal map", [o[0], ball], "plain", sharp, 0, 0.5);
    same("shapes", solid, "check", sharp);
    same("effects", [...o.slice(0, 2), ...fx], "plain", sharp);
    for (const k of LATER) same("effect " + k, [o[0], D.fxObj(k)], "plain", sharp);
    for (const floor in D.FL) same("a few shapes", few, floor, sharp, floor == "check" ? 0.5 : 0);
  }
}
// finding shapes
{
  const all = D.comp({ w: D.W0(), o }),
    look = (K, n = 2000) =>
      Array.from({ length: n }, (_, i) => {
        const a = [Math.sin(i * 7.1) * 6, 1 + Math.sin(i * 3.3), -5],
          d = [Math.sin(i * 5.7) * 6 - a[0], Math.sin(i * 2.9) * 2 + 1.2 - a[1], 14];
        return D.hit(K, a, d.map((v) => v / Math.hypot(...d)));
      });
  const first = look(all);
  assert(first.some((h) => h?.copy) && first.some((h) => h && !h.copy && h.i >= 0) && first.some((h) => h?.i == -2), "nothing to compare");
  // the floor can be taken away after the scene is made
  all.fl = "none";
  assert(look(all).every((h) => h?.i != -2), "a floor that is not there");
  // more scenes than there is room for, and then the first one again
  for (let i = 0; i < 12; i++) look(D.comp({ w: D.W0(), o: o.slice(i, i + 9) }), 60);
  look(all, 200);
  // a picture with clear parts that comes later than the model
  const M = D.MESH[skinned],
    K = D.comp({ w: D.W0({ floor: "none" }), o: o.filter((q) => q.mesh == skinned && !q.twist) }),
    px = M.pic.px,
    p = K.o[0].p,
    see = () => [-0.3, 0.3].map((x) => D.hit(K, [p[0] + x, p[1] - 0.3, -5], [0, 0, 1])),
    has = [];
  M.pic.px = null;
  has.push(see().filter(Boolean).length);
  M.pic.px = px;
  D.dropScenes(); // as after the next move of the mouse
  has.push(see().filter(Boolean).length);
  assert.deepEqual(has, [2, 1], "the clear part of a picture");
  // models that are not used any more are forgotten
  D.oldModels();
  look(D.comp({ w: D.W0(), o: o.slice(0, 5) }), 60);
  assert(D.sent() < 1e8, "old models stay");
  look(all, 200);
}
// the page draws the rest itself if the workers stop, also in a video where shapes move
const pageDraws = (async () => {
  const cs = [c, D.cam(D.CAM({ yaw: 30 }), W / H)],
    Ks = [0, 1].map((x) => D.comp({ w: D.W0(), o: [...o.slice(0, 4), D.O("box", [x, 1, 0], [0.4, 0.4, 0.4], "Gold"), o.find((q) => q.mesh == mesh)] })),
    meshes = [Ks[0].o.at(-1).mesh],
    job = { G: D.G, MD: 2, W, H, cs, sharp: true, aa: 2, from: 3, to: H + 30, meshes },
    right = Ks.map((K, f) => D.drawHere({ ...job, K }, f * H, f * H + H).data);
  let n = 0;
  global.Worker = class {
    constructor() {
      this.f = worker((d) => setTimeout(() => (n++ < 3 ? this.onmessage({ data: d }) : this.onerror({ preventDefault() {}, message: "a test" })), 1));
    }
    postMessage(m) {
      this.f(structuredClone(m));
    }
    terminate() {
      this.onmessage = this.onerror = () => {};
    }
  };
  for (const failed of [false, true]) {
    assert.equal(D.noCrew(), failed);
    const times = new Uint8Array(2 * H);
    await new Promise((done) =>
      D.crewRender(
        job,
        (y0, d) => {
          const f = Math.floor(y0 / H),
            at = (y0 - f * H) * W * 4;
          assert.deepEqual(d, right[f].slice(at, at + d.length), "drawn differently on the page");
          for (let y = 0; y < d.length / W / 4; y++) times[y0 + y]++;
          if (times.reduce((a, b) => a + b) == job.to - job.from) done();
        },
        (f) => D.pack(Ks[f], meshes),
      ),
    );
    assert(times.every((t, y) => t == (y >= job.from && y < job.to ? 1 : 0)), "a line is missing, or drawn twice");
  }
})();
for (const k in D.FX) assert(!D.FX[k].aim || Object.hasOwn(D.SIDES, D.FX[k].aim), `effect ${k}: unknown side`);
// a part of the picture has exactly the same pixels as the whole
for (const sharp of [false, true]) {
  const K = D.comp({ w: D.W0(), o: o.slice(0, 6) }),
    c = D.cam(D.CAM(), W / H),
    job = { G: D.G, K, MD: 2, W, H, sharp, aa: 2 },
    whole = D.drawHere({ ...job, cs: [c] }, 0, H),
    some = D.drawHere({ ...job, cs: [{ ...c, xs: [9, 31] }] }, 12, 25);
  for (let y = 12; y < 25; y++)
    for (let x = 0; x < W; x++) {
      const a = ((y - 12) * W + x) * 4,
        b = (y * W + x) * 4,
        want = x >= 9 && x < 31 ? whole.data.slice(b, b + 4) : [0, 0, 0, 0];
      assert.deepEqual([...some.data.slice(a, a + 4)], [...want], `part, sharp ${sharp}, ${x}, ${y}`);
    }
}
// a part of a picture with a transparent background and extra smooth edges, in the workers too
for (const aa of [1, 4]) {
  const K = { ...D.comp({ w: D.W0({ haze: 1 }), o: [...o.slice(0, 6), o.find((q) => q.type == "fx")] }), bare: true },
    job = { G: D.G, K: D.forWorker(K), MD: 2, W, H, cs: [{ ...c, xs: [9, 40] }], sharp: true, aa };
  let got;
  const send = worker((m) => (got = m));
  send(structuredClone(job));
  send({ y0: 8, y1: 30 });
  const right = D.drawHere({ ...job, K }, 8, 30);
  assert.deepEqual(got.d, right.data, `transparent, ${aa}`);
  assert.deepEqual(got.hot, right.hot, `transparent, shine, ${aa}`);
  const solid = new Set(got.d.filter((_, i) => i % 4 == 3 && ((i >> 2) % W) >= 9 && ((i >> 2) % W) < 40));
  assert(solid.has(0) && solid.has(255) && solid.size > 2, "nothing is transparent, or everything");
}
// smart speed: nearly the same picture with fewer rays, however it is split between the workers
{
  const K = D.comp({ w: D.W0({ soft: 0.6 }), o: [...o.slice(0, 6), D.O("sphere", [2, 1, 30], [3, 3, 3], { ...D.MATS.Chrome, blur: 0.5 })] }),
    view = D.cam(D.CAM(), W / H);
  for (const lens of [0, 0.3]) {
    const c = { ...view, lens, smart: view.focus * 2 },
      job = { G: D.G, K: D.forWorker(K), MD: 2, W, H, sharp: true, aa: 2 },
      full = D.drawHere({ ...job, K, cs: [{ ...view, lens }] }, 0, H).data,
      whole = D.drawHere({ ...job, K, cs: [c] }, 0, H).data,
      off = full.reduce((s, v, i) => s + Math.abs(v - whole[i]), 0) / full.length;
    assert(off > 0 && off < 1.5, `smart is ${off} away from the full picture`);
    let got;
    const send = worker((m) => (got = m.d));
    send(structuredClone({ ...job, cs: [c] }));
    for (const [a, b] of [[0, 11], [11, 24], [24, H]]) {
      send({ y0: a, y1: b });
      assert.deepEqual(got, whole.slice(a * W * 4, b * W * 4), `smart, lines ${a} to ${b}`);
    }
    const some = D.drawHere({ ...job, K, cs: [{ ...c, xs: [9, 31] }] }, 12, 25).data;
    for (let y = 12; y < 25; y++)
      assert.deepEqual(some.slice(((y - 12) * W + 9) * 4, ((y - 12) * W + 31) * 4), whole.slice((y * W + 9) * 4, (y * W + 31) * 4), `smart part, line ${y}`);
  }
}
// fewer rays for soft shadows: nearly the same picture, and the same in the workers. Without soft shadows nothing changes
for (const soft of [0, 0.8]) {
  const ball = (x, z) => D.O("sphere", [x, 1, z], [0.6, 0.6, 0.6], "Plastic"),
    K = D.comp({ w: D.W0({ soft }), o: [ball(0, 0), ball(1, 9), ball(3, 25), { ...D.O("sphere", [-2, 3, -2], [0.1, 0.1, 0.1], "Neon"), light: 3 }] }),
    view = D.cam(D.CAM({ pitch: 15 }), W / H),
    job = { G: D.G, K: D.forWorker(K), MD: 2, W, H, sharp: true, aa: 2 },
    [full, less] = [0, view.focus].map((quick) => D.drawHere({ ...job, K, cs: [{ ...view, quick }] }, 0, H).data),
    off = full.reduce((s, v, i) => s + Math.abs(v - less[i]), 0) / full.length;
  assert(soft ? off > 0 && off < 0.5 : off == 0, `fewer shadow rays are ${off} away from the full picture`);
  let got;
  const send = worker((m) => (got = m.d));
  // a camera that moves too, since its numbers come after
  const cs = [{ ...view, quick: view.focus, to: { ...view, e: [view.e[0] + 0.1, view.e[1], view.e[2]] } }];
  send(structuredClone({ ...job, cs }));
  send({ y0: 0, y1: H });
  assert.deepEqual(got, D.drawHere({ ...job, K, cs }, 0, H).data, "fewer shadow rays in a worker");
}
assert.equal(D.cleanOut({}).shade, 0);
assert.equal(D.cleanOut({ shade: 1 }).shade, 1);
// the frames of a video are the same as single pictures, each with its own camera
{
  const K = D.comp({ w: D.W0(), o: o.slice(0, 3) }),
    job = { G: D.G, K, MD: 2, W, H, sharp: true, aa: 2 },
    cs = [0, 40].map((yaw) => D.cam(D.CAM({ yaw }), W / H)),
    b = D.drawHere({ ...job, cs }, H + 10, H + 20),
    alone = D.drawHere({ ...job, cs: [cs[1]] }, 0, H);
  assert.deepEqual(b.data, alone.data.slice(W * 40, W * 80), "wrong frame");
}
// how bright a line of 161 pixels through the middle of the picture is, from 0 to 3
const seen = (K, c) => {
  const d = D.drawHere({ K, W: 161, H: 1, cs: [c], MD: 5, aa: 1 }, 0, 1).data;
  return Array.from({ length: 161 }, (_, i) => (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 255);
};
// camera flight: passes every saved camera, never goes past them, and turns the short way
{
  const cams = [{ yaw: 170, dist: 5 }, { yaw: -170, dist: 9 }, { yaw: -150, dist: 9, t: [4, 1, 0] }, { yaw: 100, dist: 3, focus: 7 }].map(D.CAM),
    a = D.flight({ long: 3, cam: { ...cams } }, 10);
  assert.equal(a.length, 31);
  assert.deepEqual(D.flight({ long: 3, cam: { ...cams } }, 10, 1, 2), a.slice(10, 21), "a part is not the same");
  cams.forEach((c, i) => {
    const f = a[i * 10];
    assert(Math.abs(Math.sin(((f.yaw - c.yaw) * Math.PI) / 360)) < 1e-9, "wrong turn");
    assert(Math.abs(f.dist - c.dist) < 1e-9 && Math.abs(f.t[0] - c.t[0]) < 1e-9, "misses a camera");
    assert(Math.abs(f.focus - (c.focus || c.dist)) < 1e-9, "wrong focus");
  });
  assert(a.every((f) => f.dist >= 3 - 1e-9 && f.dist <= 9 + 1e-9), "goes past a camera");
  assert(a.slice(1).every((f, i) => Math.abs(f.yaw - a[i].yaw) < 20), "turns the long way");
  assert(a[1].yaw - a[0].yaw < a[5].yaw - a[4].yaw, "does not start gently");
}
// an older scene, where every moment was a saved camera, gets keys at the same seconds
{
  const o = { ...D.O("box", [0, 0, 0], [1, 1, 1], D.MATS.Neon) },
    look = (a) => ({ a, b: "#000000", refl: 0, glass: 0, gloss: 0, glow: 0 }),
    old = () => structuredClone({
      cams: [{ n: "Camera 1", dist: 5, gap: 0.5 }, { n: "From above", dist: 9 }, { n: "Camera 3", dist: 3 }].map((c) => ({ ...D.CAM(), ...c })),
      o: [{ ...o, at: { 0: D.stance(o), 1: { ...D.stance(o), p: [4, 0, 0] }, 7: D.stance(o) }, hue: { 0: look("#000000"), 2: look("#ffffff") } }, o],
    }),
    S = D.clean(D.newFilm(old(), 2)),
    a = D.flight(S.film, 10);
  assert.equal(a.length, 26);
  for (const [f, d] of [[0, 5], [5, 9], [25, 3]]) assert(Math.abs(a[f].dist - d) < 1e-9, "a camera comes at the wrong time");
  assert.deepEqual([Object.keys(S.o[0].at), Object.keys(S.o[0].hue), S.o[1].at], [["0", "0.5"], ["0", "2.5"], undefined]);
  assert.equal(D.shapesAt(S.o, 0.5, 2.5)[0].p[0], 4);
  assert.equal(D.shapesAt(S.o, 1.25, 2.5)[0].mat.a, "#808080");
  assert.deepEqual(S.cams.map((c) => c.n), ["From above"], "the list is as long as before");
  assert.deepEqual(D.clean(structuredClone(S)), S, "it is changed again when it is opened again");
  // views that somebody saved, where nothing moves, all stay
  assert.equal(D.newFilm({ cams: [{ n: "Camera 1" }, { n: "Camera 2" }], o: [o] }).cams.length, 2);
  assert(!D.newFilm({ cams: [{ n: "Camera 1" }], o: [] }).film);
}
// people: every choice gives whole bodies, and arms and legs keep their length while they move
{
  const opts = [["hair", D.HAIR], ["top", D.TOPS], ["low", D.LOWS], ["face", D.FACES], ["shoe", D.SHOES], ["sex", { m: 1, f: 1 }]];
  for (const age of [3, 8, 15, 30, 95])
    for (const [k, opt] of opts)
      for (const v of Object.keys(opt)) {
        const a = D.person({ age, [k]: v }, 1, "x"),
          names = a.map((o) => o.limb.k);
        assert.equal(new Set(names).size, a.length, "two pieces with one name");
        a.forEach((o, i) => {
          assert(!i || names.indexOf(o.limb.up) < i && names.includes(o.limb.up), o.limb.k + " hangs on nothing");
          assert([...o.p, ...o.s, o.rx, o.ry, o.rz].every(Number.isFinite) && Math.min(...o.s) > 0, o.limb.k + " is broken");
        });
        for (const o of D.smoothPeople(a)) assert([...o.p, ...o.s, ...(o.flesh ? [...o.flesh.P, ...o.flesh.far.flat(2)] : [])].every(Number.isFinite), `${k} ${v} at ${age} is drawn wrong`);
      }
  // only grown-ups have the shape of a man or a woman, and everybody has the suit, underwear or clothes on
  {
    // rust/src/body/people.rs also tests the shape of the body
    for (const age of [3, 17, 18, 40])
      for (const sex of ["m", "f"]) {
        const a = D.smoothPeople(D.person({ age, sex }, 1, "x")),
          has = (k, c) => a.some((o) => o.limb.k == k && o.type == "flesh" && o.mat.a == c);
        if (age < 18) for (const k of ["chest", "hips"]) assert(has(k, "#a9a69e"), "the suit is gone");
        else {
          assert(has("hips", "#dedbd4"), "the underwear is gone");
          assert.equal(has("chest", "#dedbd4"), sex == "f", "wrong underwear on top");
        }
      }
  }
  // underwear finds its place by its name, and is never shown on somebody younger than 18
  for (const [n, on] of [["bh-sport-y-rygg", "bust"], ["boxer-herre", "hips"], ["truse-lav", "hips"], ["red-shirt", "top"], ["shorts", "low"], ["short-dress", "all"], ["short-sleeve-shirt", "top"]]) assert.equal(D.guessPlace([{ n }]), on, n);
  for (const age of [3, 17, 18, 40]) {
    const a = D.person({ age }, 1, "x"),
      { M, f } = D.standOf(a[0], D.byPiece(a)),
      cloth = (on) => ({ ...a[0], limb: undefined, who: undefined, id: 999, type: "box", p: [...a[0].p], s: [0.2, 0.1, 0.2], worn: { n: "x", set: 1, who: a[0].who, f, M, p: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], s: [0.2, 0.1, 0.2], fit: { on } } }),
      shown = (on) => D.smoothPeople([...a, cloth(on)]).some((o) => o.id == 999);
    assert(shown("low"), "clothes are gone at " + age);
    for (const on of ["bust", "hips"]) assert.equal(shown(on), age >= 18, "underwear at " + age);
  }
  // movements: walking gets somewhere, the feet stay on the floor, and it does not matter how one gets to a second
  for (const k in D.ACTS) {
    const a = D.person(D.PEOPLE.Woman, 1, "x"),
      low = (l) => Math.min(...l.filter((o) => o.limb.k.startsWith("foot")).map((o) => o.p[1]));
    a[0].act = { k, fast: 1, t: 0, h: 0, go: true };
    const far = D.shapesAt(a, 2, 0),
      steps = [0.3, 1.1, 2].reduce((l, s) => D.shapesAt(l, s, 0), a);
    far.forEach((o, i) => assert(o.p.every((v, c) => Math.abs(v - steps[i].p[c]) < 1e-6), k + " depends on the way there"));
    assert.equal(far[0].p[2] < a[0].p[2] - 1, !!D.ACTS[k].go, k + " goes the wrong way");
    if (k == "walk") assert(low(far) < low(a) + 0.12, "walking in the air");
  }
  for (const n in D.PEOPLE) {
    const a = D.person(D.PEOPLE[n], 1, n),
      B = D.bodyOf(a[0].who),
      up = D.piecesOf(B, { p: [2, 1, 0], R: [0, 0, 1, 0, 1, 0, -1, 0, 0], f: 1, rel: D.relOf(D.POSES.Cheer) }),
      // where the joint of piece i is, on the piece itself and on the one it hangs on
      R = (o) => D.objC(o).R,
      at = (o, q) => o.p.map((v, k) => v + [0, 1, 2].reduce((s, m) => s + R(o)[k * 3 + m] * q[m], 0));
    a.forEach((o, i) => (o.at = { 0: D.stance(o), 1: D.stance(up[i]) }));
    const long = (l, x, y) => {
      const p = l.find((o) => o.limb.k == x), q = l.find((o) => o.limb.k == y);
      return Math.hypot(...at(p, p.limb.j.map((v, k) => v * p.s[k])).map((v, k) => v - at(q, q.limb.j.map((v, m) => v * q.s[m]))[k]));
    };
    for (const s of [0, 0.3, 0.5, 0.8, 1]) {
      const now = D.shapesAt(a, s, 1);
      for (const [x, y] of [["arm.l", "fore.l"], ["fore.r", "hand.r"], ["thigh.l", "shin.l"]])
        assert(Math.abs(long(now, x, y) - long(a, x, y)) < 1e-6, `${n}: ${x} changes length at ${s}`);
      if (s == 1) now.forEach((o, i) => assert(o.p.every((v, k) => Math.abs(v - up[i].p[k]) < 1e-6), n + " does not get to the pose"));
    }
  }
}
// motion blur: soft edges while the camera turns, off by default, and workers can do it
{
  const f1 = (cams) => ({ long: 1, cam: { ...cams } }),
    cams = [0, 60].map((yaw) => D.CAM({ yaw, pitch: 0, dist: 6, t: [0, 1, 0] })),
    K = D.comp({
      w: D.W0({ floor: "none", shad: false, clouds: 0, planet: 0, mount: 0, stars: false }),
      o: [D.O("box", [0, 1, 6], [1, 9, 1], { ...D.MATS.Neon, a: "#000000", glow: 1, refl: 0, gloss: 0 })],
    }),
    line = (move, f = 12) => {
      const c = D.filmShots(f1(cams), 24, move, 1)[f];
      return seen(K, c);
    },
    // pixels between the dark box and the bright sky
    soft = (a) => a.filter((v) => v > 0.1 && v < 1.5).length;
  assert.equal(D.OUT.move, 0);
  assert.equal(D.filmShots(f1(cams), 24, 0, 1).length, 25);
  assert(D.filmShots(f1(cams), 24, 0, 1).every((c) => !c.to), "blur when it is off");
  assert(D.filmShots(f1([cams[0], cams[0]]), 24, 100, 1).every((c) => !c.to), "standing still must not blur");
  assert.equal(soft(line(0)), 0);
  assert(soft(line(50)) > 2 && soft(line(100)) > soft(line(50)), "no motion blur");
  assert.deepEqual(line(100), line(100), "must look the same every time");
  const cs = D.filmShots(f1(cams), 24, 100, W / H).slice(12, 13),
    job = { G: D.G, K: D.forWorker(K), MD: 2, W, H, cs, sharp: true, aa: 2 };
  let got;
  const send = worker((m) => (got = m.d));
  send(structuredClone(job));
  send({ y0: 0, y1: H });
  assert.deepEqual(got, D.drawHere(job, 0, H).data, "workers blur differently");
}
// the video file: every length fits, and the index points at the groups of frames
{
  const frames = Array.from({ length: 5 }, (_, i) => ({ d: new Uint8Array(i + 3), key: i % 3 == 0 })),
    b = Buffer.concat(D.webm(frames, 64, 48, "vp8")),
    inside = ["18538067", "1549a966", "1654ae6b", "ae", "e0", "1c53bb6b", "bb", "b7", "1f43b675"],
    seen = {},
    read = (p, end) => {
      while (p < end) {
        const at = p,
          n = Math.clz32(b[p]) - 23,
          id = b.toString("hex", p, p + n),
          size = Number(b.readBigUInt64BE(p + n) & 0xffffffffffffffn);
        p += n + 8;
        (seen[id] ||= []).push({ at, p, size });
        if (inside.includes(id)) read(p, p + size);
        p += size;
      }
      assert.equal(p, end, "a wrong length");
    };
  read(0, b.length);
  assert.equal(seen.a3.length, 5);
  const start = seen["18538067"][0].p;
  assert.deepEqual(seen.f1.map((q) => start + Number(b.readBigUInt64BE(q.p))), seen["1f43b675"].map((q) => q.at));
  assert.equal(b.readDoubleBE(seen["4489"][0].p), Math.round(5000 / D.FPS));
}
// a lamp lights the floor, a box in between gives shade, and light 0 changes nothing
{
  const lamp = D.O("sphere", [0, 2, 0], [0.2, 0.2, 0.2], "Plastic"),
    box = D.O("box", [0, 1, 0], [0.5, 0.1, 0.5], "Plastic"),
    w = D.W0({ floor: "plain", frefl: 0, salt: 5 }),
    // brightness of the floor at x = 0.3, seen from below the box
    floor = (light, o) => {
      lamp.light = light;
      return D.at(D.comp({ w, o }), [0.3, 0.5, 0], [0, -1, 0]);
    };
  const dark = floor(0, [lamp]);
  assert(floor(1, [lamp]) > dark + 0.1, "the lamp gives no light");
  assert.equal(floor(1, [lamp, box]), floor(0, [lamp, box]), "the box gives no shade");
  assert.equal(floor(undefined, [lamp]), dark, "scenes from before lamps changed");
}
// soft shadows: in-between tones only near the edge, and none when they are off
{
  const o = [D.O("box", [0, 3, 0], [2, 0.1, 2], "Plastic")],
    line = (soft) => {
      const K = D.comp({ w: D.W0({ floor: "plain", frefl: 0, salt: 88, soft }), o });
      return Array.from({ length: 81 }, (_, i) => D.at(K, [i * 0.05, 1, 0], [0, -1, 0]));
    },
    tones = (a) => {
      const lo = Math.min(...a),
        hi = Math.max(...a);
      return a.filter((v) => v > lo + (hi - lo) * 0.1 && v < hi - (hi - lo) * 0.1).length;
    },
    sharp = line(0),
    soft = line(1);
  assert(tones(sharp) <= 1, "sharp shadows got soft");
  assert(tones(soft) > 5, "soft shadows are not soft");
  assert(tones(line(0.3)) < tones(soft), "softness does nothing");
  for (const i of [0, 80])
    assert(Math.abs(soft[i] - sharp[i]) < 0.01, "changed far from the edge");
  assert.equal(D.W0().soft, 0);
}
// haze pulls far shapes toward the horizon color, more the higher it is, except shapes
// that are left out. It is off in new scenes
{
  const see = (haze, clear) => {
      const o = [Object.assign(D.O("box", [0, 0, 60], [9, 9, 1], "Plastic"), { clear })],
        K = D.comp({ w: D.W0({ floor: "none", haze }), o });
      return Math.abs(D.at(K, [0, 1, 0], [0, 0, 1]) - K.hz[0] - K.hz[1] - K.hz[2]);
    },
    plain = see(0);
  assert(see(1) < plain * 0.5, "no haze");
  assert(see(0.4) < plain && see(0.4) > see(1) && see(1) > see(2), "haze strength");
  assert.equal(see(1, true), plain, "haze on a shape without it");
  assert.equal(D.W0().haze, 0);
}
// how much glass bends light: old scenes keep their look, 1 goes straight through
{
  const ball = (bend) => {
      const mat = { ...D.MATS.Glass, a: "#ffffff", refl: 0, glass: 1, gloss: 0, bend };
      return D.O("sphere", [0, 1, 0], [1, 1, 1], mat);
    },
    see = (o) => D.at(D.comp({ w: D.W0({ floor: "grid", shad: false }), o }), [0, 1.4, -5], [0, 0, 1]);
  assert.equal(see([ball(undefined)]), see([ball(D.BEND)]), "old glass changed");
  assert.equal(D.BEND, 1.35);
  assert(Math.abs(see([ball(1)]) - see([])) < 1e-6, "1 must not bend light");
  assert.notEqual(see([ball(1.33)]), see([ball(2.2)]));
}
// aiming: the side points at the target, and groups keep their shape
{
  const axis = { top: [0, 1, 0], front: [0, 0, -1], back: [0, 0, 1], right: [1, 0, 0], left: [-1, 0, 0], bottom: [0, -1, 0] },
    turn = (o, v) => {
      const R = D.objC(o).R;
      return [0, 3, 6].map((r) => R[r] * v[0] + R[r + 1] * v[1] + R[r + 2] * v[2]);
    },
    near = (a, b, msg) => a.forEach((v, i) => assert(Math.abs(v - b[i]) < 1e-6, `${msg}: ${a} is not ${b}`)),
    dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  assert.deepEqual(Object.keys(D.SIDES).sort(), Object.keys(axis).sort());
  for (const [ry, rx, rz] of [[0, 0, 0], [30, 40, 50], [-170, -80, 120], [20, 90, 0], [20, -90, 70]]) {
    const o = Object.assign(D.O("box", [0, 0, 0], [1, 1, 1], "Gold"), { ry, rx, rz }),
      R = D.objC(o).R;
    near(D.objC({ ...o, ...D.anglesOf(R) }).R, R, "angles");
  }
  // turned around x, y and z of the world, however it stood before
  [[[0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, 0, -1]], [[0, 1, 0], [-1, 0, 0]]].forEach(([p, to], k) => {
    const o = Object.assign(D.O("box", p, [1, 1, 1], "Gold"), { ry: 20, rx: 30, rz: 40 }),
      was = structuredClone(o);
    D.spinBy([o], [0, 0, 0], k, 90);
    near(o.p, to, "spin " + k);
    D.spinBy([o], [0, 0, 0], k, -90);
    assert.deepEqual([o.ry, o.rx, o.rz], [was.ry, was.rx, was.rz]);
  });
  for (const side in axis)
    for (const to of [[3, 2, 1], [-4, -1, 2], [0, 5, 0], [0, -5, 0], [0, 0, -3], [-2, 0, 0]]) {
      const c = [1, 1, 1],
        n = [[1, 1, 1], [2, 1, 0], [1, 3, 2]].map((p, i) => Object.assign(D.O("box", p, [1, 1, 1], "Gold", i * 40, i * 25), { rz: i * 70 })),
        was = structuredClone(n),
        way = to.map((v) => v / Math.hypot(...to));
      assert(D.aimAt(n, c, to.map((v, i) => v + c[i]), side));
      near(turn(n[0], axis[side]), way, side);
      for (const i of [1, 2]) {
        assert(Math.abs(dist(n[i].p, n[0].p) - dist(was[i].p, was[0].p)) < 1e-6, "group came apart");
        // angles between the pieces stay the same
        const dot = (g) => turn(g[0], [1, 0, 0]).reduce((s, v, k) => s + v * turn(g[i], [0, 1, 0])[k], 0);
        assert(Math.abs(dot(n) - dot(was)) < 1e-6, "pieces turned differently");
      }
    }
  assert.equal(D.aimAt([D.O("box", [1, 1, 1], [1, 1, 1], "Gold")], [1, 1, 1], [1, 1, 1], "top"), false);
}
// blurry reflections: soft edges in the mirror, the same brightness, and 0 is a mirror
{
  const line = (blur) => {
      const mat = { ...D.MATS.Chrome, a: "#ffffff", refl: 1, gloss: 0, blur },
        o = [D.O("box", [0, 0, 0], [9, 0.1, 9], mat), D.O("box", [-5, 4, 6], [5, 4, 0.1], D.MATS.Neon)],
        K = D.comp({ w: D.W0({ floor: "none", shad: false }), o });
      return Array.from({ length: 81 }, (_, i) => D.at(K, [(i - 40) / 20, 2, -2], [0, -0.7071, 0.7071]));
    },
    jump = (a) => Math.max(...a.slice(1).map((v, i) => Math.abs(v - a[i]))),
    mean = (a) => a.reduce((s, v) => s + v, 0) / a.length,
    clear = line(0),
    soft = line(0.4);
  assert.deepEqual(line(undefined), clear, "old scenes changed");
  assert(jump(soft) < jump(clear) * 0.6, "not blurry");
  assert(Math.abs(mean(soft) - mean(clear)) < 0.15 * mean(clear), "wrong brightness");
  assert.deepEqual(line(0.4), soft, "must look the same every time");
}
// bumps: every pattern shades a flat side, height 0 is flat, and there is no seam on a ball
{
  const mat = (bump, rise) => ({ ...D.MATS.Plastic, refl: 0, gloss: 0, bump, rise }),
    line = (type, bump, rise, turn) => {
      const K = D.comp({ w: D.W0({ floor: "none", shad: false }), o: [D.O(type, [0, 0, 0], [1, 1, 1], mat(bump, rise), turn)] });
      return Array.from({ length: 200 }, (_, i) => D.at(K, [i / 250 - 0.4, 0.33, -5], [0, 0, 1]));
    },
    flat = line("box", "none", 0.5);
  assert.deepEqual(line("box", undefined, undefined), flat, "old scenes changed");
  for (const k of Object.keys(D.BUMPS).filter((k) => k != "none")) {
    assert.deepEqual(line("box", k, 0), flat, `${k}: height 0 must be flat`);
    const tones = (a) => new Set(a.map((v) => v.toFixed(3))).size;
    assert(tones(line("box", k, 0.5)) > tones(flat) + 5, `${k} does nothing`);
    for (const type of ["box", "sphere", "cyl", "cone", "torus", "octa"])
      assert(line(type, k, 1, 30).every(Number.isFinite), `${k} on ${type}`);
  }
}
// lens: what is in focus stays sharp, the rest gets blurry, and 0 changes nothing
{
  const K = D.comp({
      w: D.W0({ floor: "none", shad: false, clouds: 0, planet: 0, mount: 0, stars: false }),
      o: [[-5, 1, 0], [7, 1, 20]].map((p) => D.O("box", p, [5, 9, 0.01], { ...D.MATS.Neon, a: "#000000", glow: 1, refl: 0, gloss: 0 })),
    }),
    shot = (cam) => {
      const c = D.cam(D.CAM({ yaw: 0, pitch: 0, dist: 8, t: [0, 1, 0], ...cam }), 1);
      return seen(K, c);
    },
    // pixels that changed near the edge of the close box, and near the far box
    moved = (a, b, lo, hi) => a.slice(lo, hi).filter((v, i) => Math.abs(v - b[lo + i]) > 0.1).length,
    sharp = shot({}),
    old = shot({ lens: undefined, focus: undefined }),
    // the far edge of the far box is at x = 12, z = 20
    far = 80 + Math.round((80 * 12) / 28 / 0.54);
  assert.deepEqual(old, sharp, "old cameras changed");
  const near = shot({ lens: 1 }),
    back = shot({ lens: 1, focus: 28 });
  assert(moved(near, sharp, far - 8, far + 9) > 2, "the background is not blurry");
  assert(moved(back, sharp, far - 8, far + 9) <= 1, "the focus is in the wrong place");
  assert(moved(back, sharp, 70, 91) > moved(near, sharp, 70, 91), "the front is not blurry");
}
// the picture of a model: the right corner of it in the right place, holes let rays through,
// also when bent, and parts that share a picture save it once
{
  const see = (x, y, twist) => {
    const o = D.O("mesh", [0, 5, 0], [1, 1, 1], { ...D.MATS.Plastic, tex: "own", a: "#ffffff", refl: 0, gloss: 0, glow: 1 });
    const K = D.comp({ w: D.W0({ floor: "none" }), o: [{ ...o, mesh: skinned, twist }] });
    return D.rgb(K, [x, 5 + y, -5], [0, 0, 1]);
  };
  for (const twist of [0, 0.01]) {
    const most = (x, y) => {
      const c = see(x, y, twist);
      return c.indexOf(Math.max(...c));
    };
    assert.equal(most(-0.5, 0.5), 0, "red is top left");
    assert.equal(most(0.5, 0.5), 1, "green is top right");
    assert.equal(most(-0.5, -0.5), 2, "blue is bottom left");
    const K = D.comp({ w: D.W0({ floor: "none" }), o: [] });
    assert.deepEqual(see(0.5, -0.5, twist), D.rgb(K, [0.5, 4.5, -5], [0, 0, 1]), "no hole");
  }
  const twin = D.addMesh([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 1], "data:image/png;base64,");
  D.load({ o: [skinned, twin].map((mesh, id) => ({ id, type: "mesh", mesh })) });
  const saved = D.usedMesh();
  assert.equal(saved[twin].t, skinned);
  assert.equal(saved[skinned].t, "data:image/png;base64,");
}
// a ring is as tall as its size says
{
  const K = D.comp({ w: D.W0({ floor: "none" }), o: [D.O("torus", [0, 0, 0], [0.9, 0.25, 0.9], "Gold")] });
  assert(Math.abs(D.hit(K, [-0.648, 5, 0], [0, -1, 0]).t - 4.75) < 0.01, "ring height");
}
// bent, twisted and terrain models are closed, face outward and stay inside their radius
{
  for (const type of Object.keys(D.TY).filter((t) => !["fx", "mesh", "scat", "melt", "rope", "part"].includes(t)))
    for (const [twist, curve] of [[0, 0], [200, 0], [0, 70], [-120, -90]]) {
      const o = Object.assign(D.O(type, [0, 0, 0], [0.5, 1, 0.4], "Gold"), { twist, curve }),
        M = D.made(o),
        name = `${type}, twist ${twist}, bend ${curve}`;
      if (!D.BUILT[type] && !twist && !curve) {
        assert.equal(M, null, `${name}: must stay a simple shape`);
        continue;
      }
      let vol = 0;
      const edges = new Map(),
        key = (i) => [0, 1, 2].map((k) => M.P[i + k].toFixed(4)).join();
      for (let i = 0; i < M.P.length; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k) => M.P.slice(i + k, i + k + 3));
        vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
        for (const k of [0, 3, 6]) {
          const e = [key(i + k), key(i + ((k + 3) % 9))].sort().join("|");
          edges.set(e, (edges.get(e) || 0) + 1);
        }
      }
      assert(vol > 0, `${name}: inside out`);
      assert([...edges.values()].every((v) => v % 2 == 0), `${name}: has holes`);
      const R = Math.sqrt(D.objC(o).br);
      for (let i = 0; i < M.P.length; i += 3)
        assert(Math.hypot(...o.s.map((v, k) => v * M.P[i + k])) <= R, `${name}: outside its radius`);
    }
  // a quarter bend: the top ends up level, to the right
  const o = Object.assign(D.O("box", [0, 0, 0], [0.1, 1, 0.1], "Gold"), { curve: 90 }),
    top = D.made(o).far[0].map((p) => p[0] * 0.1);
  assert(Math.abs(Math.max(...top) - 4 / Math.PI) < 0.01, "wrong bend");
}
// the shapes made from settings are where they should be
{
  const w = D.W0({ floor: "none" }),
    ray = (o, a, d) => D.hit(D.comp({ w, o: [o] }), a, d),
    s = [1, 1, 1],
    down = (o, x, z = 0) => ray(o, [x, 5, z], [0, -1, 0]);
  const tube = { ...D.O("tube", [0, 0, 0], s, "Marble"), edge: 0.3 };
  assert.equal(down(tube, 0.6), null, "the tube is closed");
  assert(Math.abs(down(tube, 0.8).t - 4) < 1e-3, "the tube has no wall");
  const dome = D.O("dome", [0, 0, 0], s, "Marble");
  assert(Math.abs(down(dome, 0.6).t - (6 - 2 * 0.8)) < 0.01, "the half ball is not round");
  assert(Math.abs(ray(dome, [0.9, -5, 0], [0, 1, 0]).t - 4) < 1e-3, "the half ball is not flat below");
  // the edges of a box are as round whatever its proportions, and its sides are flat
  const box = { ...D.O("rbox", [0, 0, 0], [3, 1, 0.5], "Marble"), edge: 0.4 },
    at = (x) => 5 - down(box, x).t;
  assert(Math.abs(at(2.7) - 1) < 1e-3 && Math.abs(at(2.9) - (0.8 + Math.sqrt(0.04 - 0.01))) < 3e-3, "wrong edges");
  assert(down(box, 2.5, 0.2).n[1] > 0.9999, "a flat side is shaded as if it was round");
  assert(Math.abs(down(box, 2.9).n[0] - 0.5) < 0.02, "a round edge is shaded wrongly");
  // every outline is closed and fills its box, and drawing it the other way changes nothing
  const vol = (P) => {
    let v = 0;
    for (let i = 0; i < P.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => P.slice(i + k, i + k + 3));
      v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    return v / 6;
  };
  for (const k in D.OUTLINES)
    for (const smooth of [true, false]) {
      const o = { ...D.O("turn", [0, 0, 0], s, "Marble"), turn: { ...D.TURN(k), smooth } },
        M = D.made(o),
        back = D.made({ ...o, turn: { smooth, p: o.turn.p.toReversed() } });
      for (const c of [0, 1, 2]) {
        const v = M.P.filter((_, i) => i % 3 == c);
        assert(Math.abs(Math.max(...v) - 1) < 1e-3 && Math.abs(Math.min(...v) + 1) < 1e-3, `${k} does not fill its box`);
      }
      assert(vol(M.P) > 0.1 && Math.abs(vol(M.P) - vol(back.P)) < 1e-3, `${k} is inside out`);
    }
  // a cylinder has the volume of a cylinder, and odd outlines do not break anything
  assert(Math.abs(vol(D.made({ ...D.O("turn", [0, 0, 0], s, "Marble"), turn: { p: [[1, -1], [1, 1]] } }).P) - 2 * Math.PI) < 0.03);
  for (const p of [[[0, 0], [0, 1]], [[1, 0], [0.5, 0]], [[0, 0], [0, 0]], [[1, 1], [1, 1], [0, 0]]])
    assert(D.made({ ...D.O("turn", [0, 0, 0], s, "Marble"), turn: { p, smooth: true } }).P.every(Number.isFinite), "bad outline " + p);
  // fitting an outline to its box does not move the shape
  const o = { ...D.O("turn", [1, 2, 3], [0.5, 0.8, 0.5], "Marble", 30, 40), turn: { p: [[0.8, -0.6], [1.2, 0.3], [0.5, 1.3]], smooth: false } },
    old = structuredClone(o);
  D.fitTurn(o);
  assert(Math.max(...o.turn.p.map((q) => q[0])) == 1 && Math.max(...o.turn.p.map((q) => q[1])) == 1);
  for (let i = 0; i < 50; i++) {
    const a = [1 + Math.sin(i * 7.1) * 0.6, 2 + Math.sin(i * 3.7) * 0.8, -9],
      [p, q] = [old, o].map((k) => ray(k, a, [0, 0, 1]));
    if (p && q) assert(Math.abs(p.t - q.t) < 2e-3, "fitting moved the shape");
  }
}
// scatter: on top of the target, apart from each other and outside other shapes
{
  const rock = [D.O("sphere", [0, 0.3, 0], [0.3, 0.3, 0.3], "Granite")],
    wall = D.O("box", [2, 2, 0], [2, 4, 4], "Marble"),
    ball = D.O("sphere", [0, -2, 0], [4, 4, 4], "Gold"),
    run = (on, others, opt) => {
      const q = scatter(rock, on, { num: 15, ...opt }),
        L = D.spread(q, [...on, ...others, q]);
      return Object.assign(Array.from({ length: L.n }, (_, i) => D.copyAt(L, i, rock[0])), { L });
    };
  const flat = run([], [wall]);
  assert.equal(flat.length, 15);
  for (const o of flat) {
    assert(Math.abs(o.p[1] - o.s[1]) < 1e-9, "not on the floor");
    assert(o.s[0] <= 0.3 && o.s[0] >= 0.17, "wrong size");
    assert(o.p[0] < 0, "inside the wall");
    for (const q of flat) assert(q == o || Math.hypot(q.p[0] - o.p[0], q.p[2] - o.p[2]) > (q.s[0] + o.s[0]) * 0.89, "too close");
  }
  // leaning on a ball, the center is one radius out along the slope
  for (const o of run([ball], [], { lean: true }))
    assert(Math.abs(Math.hypot(o.p[0], o.p[1] + 2, o.p[2]) - 4 - o.s[1]) < 1e-6, "not on the ball");
  const full = run([], [], { num: 4000, vary: 0 });
  assert(full.length > 50 && full.length < 300 && full.L.full, "a full floor must stop");
  // more copies leave the first ones where they are, and another pattern does not
  const more = run([], [], { num: 30 }),
    few = run([], []);
  assert.deepEqual(more.slice(0, 15), [...few], "the copies move when there are more");
  assert.notDeepEqual([...run([], [], { v: 2 })], [...few], "the pattern does nothing");
  // two scatters stay apart
  {
    const a = scatter(rock, [], { num: 40 }),
      b = scatter(rock, [], { num: 40, v: 5 }),
      [p, q] = [a, b].map((o) => D.spread(o, [a, b]).spots);
    for (const [x, z, r] of p) for (const [u, w, t] of q) assert(Math.hypot(x - u, z - w) >= (r + t) * 0.9 - 1e-9, "two scatters overlap");
  }
  // along a path, which follows when the scatter is moved, turned and made larger
  {
    const path = { along: [[-1, 0, -1], [1, 0, -1], [1, 0, 1]], wide: 1, num: 30 },
      put = (more, opt) => D.spread(Object.assign(scatter(rock, [], { ...path, ...opt }), more), []).spots;
    const a = put({});
    assert(a.length > 8 && a.every(([x, z]) => (Math.abs(z + 4) <= 0.5 && Math.abs(x) <= 4) || (Math.abs(x - 4) <= 0.5 && Math.abs(z) <= 4)), "the copies are not along the path: " + a);
    assert(a.some(([, z]) => z > 0) && a.some(([x]) => x < 0), "a part of the path has nothing");
    assert(put({ p: [20, 0, 0], ry: 90 }).every(([x, z]) => Math.abs(x - 16) <= 0.5 || Math.abs(z + 4) <= 0.5), "the path does not turn with the scatter");
    // and they stay off a flat road, also with their sides
    const road = D.O("box", [0, 0.01, 0], [1, 0.01, 9], "Marble"),
      near = (opt) => run([], [road], { num: 60, ...opt }).filter((q) => Math.abs(q.p[0]) < 1 + q.s[0] * 0.9).length;
    assert(near() > 3 && near({ not: [road.id] }) == 0, `${near()} and ${near({ not: [road.id] })} copies are on the road`);
  }
  // they follow terrain that is changed, turned and moved, and stand on the ground there
  const land = { ...D.O("land", [1, 1, 2], [5, 1, 4], "Leaves", 30), land: { k: "hills", v: 2, n: 3, r: 0.5 } },
    w = D.W0({ floor: "none" });
  let first;
  for (const change of [{}, { p: [4, 3, -2] }, { ry: 100 }, { s: [5, 2, 4] }]) {
    Object.assign(land, change);
    const a = run([land], [], { num: 30, vary: 0, lean: true }),
      K = D.comp({ w, o: [land] });
    first ??= a.length;
    assert(Math.abs(a.length - first) < 12 && a.length > 10, `copies on terrain: ${a.length}`);
    for (let i = 0; i < a.L.n; i++) {
      const [x, y, z] = a.L.at.slice(i * 13);
      assert(Math.abs(20 - D.hit(K, [x, 20, z], [0, -1, 0]).t - y) < 1e-6, "not on the terrain");
    }
  }
  // a painted mask only takes copies away
  {
    const M = new Uint8Array(D.MASK_N ** 2);
    M.forEach((_, i) => (M[i] = i % D.MASK_N < D.MASK_N / 2 ? 255 : 0));
    const all = run([], [], { num: 60 }),
      half = run([], [], { num: 60, mask: D.b64(M) });
    assert(half.length > 15 && half.length < 45 && half.every((o) => o.p[0] < 0.2), "the mask is not followed");
    const had = new Set([...all].map((o) => o.p.join()));
    assert(half.every((o) => had.has(o.p.join())), "painting moves the copies");
  }
  // the picture is the same as with separate shapes
  {
    const kit = [D.O("cone", [0, 0.5, 0], [0.3, 0.5, 0.3], "Leaves"), D.O("cyl", [0.1, 0.1, 0], [0.1, 0.1, 0.1], "Chrome", 10, 20)],
      q = scatter(kit, [land], { num: 40, lean: true }),
      L = D.spread(q, [land, q]),
      world = D.W0(),
      A = D.comp({ w: world, o: [land, q] }),
      B = D.comp({ w: world, o: [land, ...Array.from({ length: L.n }, (_, i) => kit.map((t) => D.copyAt(L, i, t))).flat()] });
    let off = 0;
    for (let i = 0; i < 3000; i++) {
      // from above, and from the ground toward the sky
      const high = i % 2,
        from = high ? [4, 8, -9] : [4, 0.5, -11],
        d = [((i * 37) % 100) / 100 - 0.5, high ? -0.35 - ((i * 13) % 50) / 100 : ((i * 13) % 50) / 90, 0.6],
        l = Math.hypot(...d),
        a = D.rgb(A, from, d.map((v) => v / l)),
        b = D.rgb(B, from, d.map((v) => v / l));
      if (a.some((v, k) => Math.abs(v - b[k]) > 0.02)) off++;
    }
    assert(off < 8, `copies look different from separate shapes: ${off}`);
  }
}
// Parts of its own: drawn as the ordinary shapes would be, also turned, in another size and by a worker, and each is a
// shape to click on
{
  const of = [D.O("box", [0, 0, 0.1], [0.5, 0.7, 0.05], "Wood"), D.O("cyl", [0.2, 0.1, -0.05], [0.1, 0.3, 0.1], "Chrome", 10, 20), { ...D.fxObj("smoke"), p: [0, 0.3, 0], s: [0.1, 0.2, 0.1] }],
    h = [0.5, 0.7, 0.2],
    part = D.newPart({ n: "Window", h, of }),
    put = (id, x, f, ry, rx = 0) => ({ ...D.O("part", [x, 1.2, 0], h.map((v) => v * f), "Plastic", ry, rx), id, part }),
    o = [put(7, -1.5, 1, 0), put(8, 0, 0.6, 40, 20), put(9, 1.6, 1.4, -30)],
    w = D.W0(),
    [A, B] = [o, o.flatMap(D.partShapes)].map((o) => D.comp({ w, o })),
    W = 90,
    H = 60,
    c = D.cam(D.CAM({ yaw: 15, pitch: 8, dist: 6, t: [0, 1.2, 0] }), W / H),
    draw = (K) => D.drawHere({ K, W, H, cs: [c], MD: 3, aa: 1 }, 0, H).data,
    [a, b] = [A, B].map(draw);
  assert.equal(A.sets.length, 1, "equal parts are stored more than once");
  assert.equal(A.o.length, 0);
  assert(a.filter((v, i) => Math.abs(v - b[i]) > 6).length < a.length * 0.002, "parts look different from ordinary shapes");
  for (const { id, p } of o) assert.equal(D.hit(A, [p[0], 1.2, -9], [0, 0, 1])?.id, id, "the wrong part is hit");
  assert.deepEqual([...new Set(A.fx.map((q) => q.id))], [7, 8, 9], "the effects belong to the wrong parts");
  // one that is moved gives a new place, and the others stay
  const K = D.comp({ w, o: [o[0], { ...o[1], p: [0, 3, 0] }, o[2]] });
  assert(D.hit(K, [0, 3, -9], [0, 0, 1])?.id == 8 && D.hit(K, [-1.5, 1.2, -9], [0, 0, 1])?.id == 7, "a part that is moved is not there");
}
// every kind of terrain: closed, facing out, and the quick tree finds what is there
for (const k in D.LANDS) {
  const p = new Int16Array((D.FINE_N + 1) ** 2);
  p[40 * (D.FINE_N + 1) + 50] = 2 * D.H_STEP;
  for (const h of [null, D.b64(new Uint8Array(p.buffer))]) {
    const o = { ...D.O("land", [0, 0, 0], [3, 1, 2], D.groundMat(k)), land: { k, v: 5, n: 3, r: 0.7, ...(h ? { h } : {}) } },
      M = D.made(o),
      H = D.landHeights(o.land),
      K = D.comp({ w: D.W0({ floor: "none" }), o: [o] }),
      edges = new Map(),
      key = (i) => [0, 1, 2].map((c) => M.P[i + c].toFixed(4)).join();
    let vol = 0;
    for (let i = 0; i < M.P.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((q) => M.P.slice(i + q, i + q + 3));
      vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      for (const q of [0, 3, 6]) {
        const e = [key(i + q), key(i + ((q + 3) % 9))].sort().join("|");
        edges.set(e, (edges.get(e) || 0) + 1);
      }
    }
    assert(vol > 0 && [...edges.values()].every((v) => v % 2 == 0), `terrain ${k}: inside out or open`);
    for (let i = 0; i < 300; i++) {
      const x = ((i * 0.618) % 1) * 1.9 - 0.95,
        z = ((i * 0.414) % 1) * 1.9 - 0.95,
        t = D.hit(K, [x * 3, 30, z * 2], [0, -1, 0]);
      assert(t && Math.abs(30 - t.t - D.landY(H, x, z)) < 0.12, `terrain ${k}: wrong height at ${x}, ${z}`);
    }
    if (h) assert(30 - D.hit(K, [(50 / 48 - 1) * 3, 30, (40 / 48 - 1) * 2], [0, -1, 0]).t > 2, `terrain ${k}: painting does nothing`);
  }
}
// soft edges: what is seen goes down gently, also when it is bent, and 0 is as before
{
  const see = (land, more) => {
      const K = D.comp({ w: D.W0({ floor: "none" }), o: [{ ...D.O("land", [0, 0, 0], [3, 1, 2], D.groundMat("hills")), ...more, land: { v: 5, n: 3, ...land } }] });
      return [-0.95, -0.9, 0.9, 0.95].map((x) => 31 - (D.hit(K, [x * 3, 30, 0], [0, -1, 0])?.t ?? 31));
    };
  for (const land of [{ k: "hills", r: 0.5 }, {}]) {
    const old = see(land);
    assert.deepEqual(see({ ...land, slope: 0 }), old, "old terrain changed");
    assert(Math.max(...see({ ...land, slope: 1 })) < Math.max(...old) * 0.3, "the edges are still steep");
  }
  assert(Math.max(...see({ k: "hills", r: 0.5, slope: 1 }, { twist: 1 })) < Math.max(...see({ k: "hills", r: 0.5 }, { twist: 1 })) * 0.3, "the edges are steep when it is bent");
}
// melted shapes: closed, on the surface of a single ball, and one piece where two are close
{
  const ball = (x) => D.O("sphere", [x, 1, 0], [0.5, 0.5, 0.5], "Gold"),
    w = D.W0({ floor: "none" }),
    see = (o, x) => D.hit(D.comp({ w, o }), [x, 1, -5], [0, 0, 1]),
    one = D.melted([ball(0)]),
    two = D.melted([ball(-0.52), ball(0.52)]);
  assert(Math.abs(see([one], 0.2).t - see([ball(0)], 0.2).t) < 0.01, "a melted ball has another size");
  assert(!see([ball(-0.52), ball(0.52)], 0) && see([two], 0), "the balls do not flow over in each other");
  two.melt.soft = 0;
  assert(!see([two], 0), "no softness still melts them");
  // two fingers on a ball stay apart whichever shape comes first, but not in an older scene
  const finger = (x) => D.O("sphere", [x, 1.5, 0], [0.08, 0.3, 0.08], "Gold"),
    hand = [ball(0), finger(-0.13), finger(0.13)];
  for (const n of [hand, hand.toReversed()]) {
    const o = D.melted(n),
      at = (x) => D.hit(D.comp({ w, o: [o] }), [x, 1.62, -5], [0, 0, 1]);
    o.melt.soft = 0.6;
    assert(at(-0.13) && !at(0) && at(0.13), "small shapes disappear into large ones");
    o.melt.soft = 1;
    assert(at(0), "the softest is no softer");
    Object.assign(o.melt, { soft: 0.6, own: false });
    assert(at(0), "an older melted shape has changed");
  }
  // taking a turned and stretched one apart puts the shapes back
  Object.assign(two, { ry: 90, p: [1, 2, 3], s: two.s.map((v) => v * 2) });
  const a = D.unmelt(two);
  assert(Math.abs(a[0].s[0] - 1) < 1e-6 && Math.abs(Math.abs(a[0].p[2] - 3) - 1.04) < 1e-6, "taken apart wrong");
  for (const type of ["box", "rbox", "cyl", "cone", "pyr", "octa", "torus", "tube", "dome", "turn"]) {
    const o = D.O(type, [0, 1, 0], [0.6, 0.5, 0.6], "Gold", 20, 10),
      M = D.melted([o]),
      [A, B] = [[o], [M]].map((n) => D.comp({ w, o: n }));
    M.melt.soft = 0;
    let off = 0,
      n = 0;
    for (let i = 0; i < 400; i++) {
      const at = [((i * 0.618) % 1) * 1.2 - 0.6, 1 + ((i * 0.414) % 1) - 0.5, -4],
        [p, q] = [A, B].map((K) => D.hit(K, at, [0, 0, 1]));
      if (!p && !q) continue;
      n++;
      // the middle of a vase is filled
      if (!p != !q || Math.abs(p.t - q.t) > 0.08) off++;
    }
    assert(n > 80 && off < n * 0.13, `${type} looks wrong when it melts: ${off} of ${n}`);
  }
}
// screens: something is on them, they move with the time when they should, and the same in copies and after saving
{
  const shot = (mat, now) => {
      const box = { ...D.O("box", [0, 1, 0], [1, 1, 0.1], "Green screen"), id: 1 };
      Object.assign(box.mat, mat);
      const K = D.comp({ w: D.W0({ floor: "none" }), o: [box], now }, true);
      return D.drawHere({ K, W: 64, H: 64, cs: [D.cam(D.CAM({ yaw: 0, pitch: 0, dist: 3, t: [0, 1, 0] }), 1)], MD: 1, aa: 1 }, 0, 64).data;
    },
    same = (a, b) => a.every((v, i) => v == b[i]);
  for (const tex of ["text", "chart", "ticker"]) {
    const words = "GOLD 82 MARS 14",
      still = shot({ tex, words, run: 0 }, 0);
    assert(!same(still, shot({ tex: "plain" }, 0)), `nothing is on a screen with ${tex}`);
    assert(!same(still, shot({ tex, words: "SOMETHING ELSE", run: 0 }, 0)), `${tex} does not care about the words`);
    assert(same(still, shot({ tex, words, run: 0 }, 2)), `${tex} moves when it should stand still`);
    assert(same(still, shot({ tex, words, run: 3 }, 0)), `${tex} has moved before it starts`);
    assert(!same(still, shot({ tex, words, run: 3 }, 1)), `${tex} does not move`);
  }
  const keep = (mat) => D.clean({ w: {}, cam: {}, o: [{ type: "box", p: [0, 1, 0], s: [1, 1, 1], mat }] }).o[0].mat,
    kept = keep({ tex: "ticker", words: "x".repeat(2000), run: 900 });
  assert.deepEqual([kept.words.length, kept.run], [1000, 50]);
  const old = keep({ tex: "wood", words: "no", run: 3 });
  assert(!("words" in old) && !("run" in old), "wood has become a screen");
}
// a normal map gives a simple model the light of the fine one, also after saving and mirroring
{
  const N = 60,
    v = [],
    at = (i, j) => {
      const a = (i / N) * 2 * Math.PI,
        b = (j / N) * Math.PI,
        r = 1 + 0.04 * Math.sin(a * 9) * Math.sin(b * 9);
      return [r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * 0.7, r * Math.sin(b) * Math.sin(a)];
    };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (j) v.push(...a, ...b, ...c);
      if (j < N - 1) v.push(...a, ...c, ...d);
    }
  const id = D.addMesh(v),
    // stretched, since the slopes change with it
    fine = { ...D.O("mesh", [0, 0, 0], [1.4, 0.8, 0.9], { ...D.MATS.Plastic, refl: 0 }), mesh: id },
    w = D.W0({ floor: "none", shad: false }),
    [plain, map] = [false, true].map((keep) => {
      const o = structuredClone(fine);
      D.simplify([o], 0.06, keep);
      return o;
    }),
    far = (o, p = fine) => {
      const [A, B] = [p, o].map((q) => D.comp({ w, o: [q] }));
      let s = 0,
        n = 0;
      for (let i = 0; i < 900; i++) {
        const from = [((i % 30) / 30 - 0.5) * 2, (((i / 30) | 0) / 30 - 0.5) * 1.1, -4],
          [a, b] = [A, B].map((K) => D.hit(K, from, [0, 0, 1]));
        if (!a || !b) continue;
        s += Math.acos(Math.min(1, a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2]));
        n++;
      }
      return s / n;
    };
  assert(D.MESH[map.mesh].nm && !D.MESH[plain.mesh].nm);
  const small = (K, c, name) => known(name, D.drawHere({ K, W: 48, H: 36, cs: [c], MD: 3, aa: 2 }, 0, 36).data, 48, 36);
  for (const n in D.DEMO) {
    const s = D.DEMO[n]();
    small(D.comp(s), D.cam(s.cam, 4 / 3), n);
  }
  small(D.comp({ w, o: [map] }), D.cam(D.CAM({ yaw: 0, pitch: 5, dist: 3, t: [0, 0, 0] }), 4 / 3), "a model with a normal map");
  // also from a model that has a normal map itself, and one with clear parts in its picture
  for (const M of [D.MESH[map.mesh], D.MESH[skinned]]) assert(new Set(D.nmBake(D.MESH[plain.mesh].P, M, [1.4, 0.8, 0.9]).px).size > 100, "an empty normal map");
  assert(far(map) < far(plain) * 0.5, `the normal map does not help: ${far(map)} and ${far(plain)}`);
  const M = D.MESH[map.mesh],
    back = D.nmUnpack(D.nmPack(M.nm), M.n);
  assert(back.px.every((x, i) => Math.abs(x - M.nm.px[i]) < 4), "a normal map is lost when saving");
  assert.equal(D.nmUnpack(new Uint8Array(7), M.n), null);
  const [a, b] = [fine, map].map((o) => D.mirrored([o], 0, 0)[0]);
  assert(far(b, a) < far(map) + 0.03, `mirrored normal map: ${far(b, a)}`);
  // simpler models far away: fewer triangles, and the same picture
  const cam = (dist) => D.cam(D.CAM({ yaw: 0, pitch: 5, dist, t: [0, 0, 0] }), 1),
    K = D.comp({ w, o: [fine] });
  assert.equal(D.lighter(K, [cam(4)], 480).o[0].mesh, D.MESH[id], "a near model is changed");
  const L = D.lighter(K, [cam(250)], 480);
  assert(L.o[0].mesh.n < D.MESH[id].n / 2, `not simpler far away: ${L.o[0].mesh.n}`);
  assert.equal(D.lighter(K, [cam(250), cam(4)], 480).o[0].mesh, D.MESH[id], "the nearest camera does not decide");
  for (let i = 0; i < 40; i++) {
    const from = [Math.sin(i) * 0.9, Math.cos(i * 3) * 0.5, -4],
      [p, q] = [K, L].map((k) => D.hit(k, from, [0, 0, 1]));
    assert(!p == !q && (!p || Math.abs(p.t - q.t) < 0.12), "the simpler model is somewhere else");
  }
  // in a video where shapes move, only what stands still gets it, in every frame
  const put = (o, p) => ({ ...o, p }),
    still = put(fine, [0, 0, 0]),
    goes = { ...put(fine, [5, 0, 0]), id: 9001 },
    // one that is not known to move, such as something on a rope
    hangs = { ...put(fine, [-5, 0, 0]), id: 9002 },
    kit = { ...D.O("scat", [60, 0, 0], [9, 1, 9], "Plastic"), id: 9003, scat: { ...D.SCAT(), of: [put(fine, [0, 1, 0])], num: 5 } },
    frame = (x) => D.comp({ w, o: [still, put(goes, [5 + x, 0, 0]), put(hangs, [-5 - x, 0, 0]), kit] }),
    cs = [cam(900), cam(880)],
    first = frame(0),
    simpler = D.lighterFilm(first, cs, 480, new Set([goes.id])),
    [A, B] = [first, frame(1)].map(simpler),
    full = D.MESH[id];
  assert(A.o[0].mesh.n < full.n / 2 && A.o[0].mesh == B.o[0].mesh, "what stands still is not simpler in all frames");
  assert(A.o[1].mesh == full && B.o[1].mesh == full, "what moves is simpler");
  assert(A.o[2].mesh != full && B.o[2].mesh == full, "something is simpler where nobody looked");
  assert(A.sets[0].kit.o[0].mesh.n < full.n / 2 && A.sets[0].kit.o[0].mesh == B.sets[0].kit.o[0].mesh, "copies are not simpler");
  assert.equal(D.lighterFilm(first, [cam(900), cam(4)], 480, new Set())(first).o[0].mesh, full, "a camera that comes close is forgotten");
  assert(B.o.every((o, i) => o.p[0] == frame(1).o[i].p[0]), "something is moved");
}
// every look changes the colors, and not how solid they are
for (const kind of Object.keys(D.OPT.look).filter((k) => k != "none")) {
  const d = Uint8ClampedArray.from([200, 120, 40, 255, 20, 90, 160, 128, 0, 0, 0, 0]),
    old = d.slice();
  D.addLook(d, kind);
  assert.notDeepEqual(d, old, `${kind} does nothing`);
  assert.deepEqual([d[3], d[7], ...d.slice(8)], [255, 128, 0, 0, 0, 0], `${kind}: see-through`);
  if (kind == "bw") assert(d[0] == d[1] && d[1] == d[2] && d[4] == d[6], "black and white has colors");
}
// the tint is off unless a scene asks for it, and its color alone is enough
{
  assert.equal(D.cleanOut({ look: "warm" }).tinted, 0);
  assert.deepEqual([{ tint: "#ff0000" }, { tint: "#ff0000", tinted: 9 }, { tint: "red" }, { tint: "#ff0000", tinted: 0 }].map((q) => D.cleanOut(q)).map((q) => [q.tint, q.tinted]), [["#ff0000", 0.5], ["#ff0000", 1], [D.OUT.tint, 0], ["#ff0000", 0]]);
  const d = Uint8ClampedArray.from([200, 200, 200, 255, 0, 0, 0, 128]);
  D.addTint(d, "#800000", 1);
  assert.deepEqual([...d], [200, 0, 0, 255, 0, 0, 0, 128]);
}
// an old lens is off unless a scene asks for it, and a stronger one does more
for (const [k, add] of [["corners", D.addCorners], ["edges", D.addEdges]]) {
  assert.equal(D.cleanOut({ look: "warm" })[k], 0);
  assert.equal(D.cleanOut({ [k]: 2 })[k], 2);
  const old = Uint8ClampedArray.from({ length: 320 * 240 * 4 }, (_, i) => (i % 4 == 3 ? 255 : ((i >> 2) % 320 >> 4) % 2 ? 240 : 20)),
    off = [1, 2].map((power) => {
      const im = { width: 320, height: 240, data: old.slice() };
      add(im, power);
      assert(im.data.every((v, i) => i % 4 != 3 || v == 255), `${k}: see-through`);
      return im.data.reduce((s, v, i) => s + Math.abs(v - old[i]), 0);
    });
  assert(off[0] > 0 && off[1] > off[0] * 1.5, `${k}: ${off}`);
}
// every choice for smooth edges has its rays, and limited colors are never more than chosen
{
  const K = D.comp({ w: D.W0(), o: [D.O("sphere", [0, 1.5, 0], [1, 1, 1], "Neon")] }),
    all = Object.keys(D.OPT.aa).map((aa) => D.drawHere({ K, W, H, cs: [c], MD: 1, sharp: true, aa: +aa }, 0, H).data.join());
  assert.equal(new Set(all).size, all.length, "two choices for smooth edges are the same");
}
for (const n of Object.keys(D.OPT.cols).map(Number).filter(Boolean)) {
  const im = { width: 64, height: 64, data: Uint8ClampedArray.from({ length: 16384 }, (_, i) => (i % 4 == 3 ? 255 : (i * 37 + (i >> 6) * 11) % 256)) };
  D.quant(im, n, 1);
  const used = new Set(Array.from({ length: 4096 }, (_, i) => im.data.slice(i * 4, i * 4 + 3).join()));
  assert(used.size > 1 && used.size <= n, `${used.size} colors instead of ${n}`);
}
// every retro filter changes the picture, the same way each time, at any size
for (const kind of Object.keys(D.OPT.retro).filter((k) => k != "none"))
  for (const [width, height] of [[64, 48], [7, 5], [320, 1000]]) {
    const run = () => {
      const im = { width, height, data: new Uint8ClampedArray(width * height * 4) };
      im.data.forEach((_, i) => (im.data[i] = i % 4 == 3 ? 255 : 60 + ((i * 7) % 120)));
      const old = im.data.slice();
      D.addRetro(im, kind);
      assert.notDeepEqual(im.data, old, `${kind} does nothing`);
      assert(im.data.every((v, i) => i % 4 != 3 || v == 255), `${kind}: see-through`);
      const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      assert(Math.abs(mean(im.data) - mean(old)) < 25, `${kind}: wrong brightness`);
      return im.data;
    };
    assert.deepEqual(run(), run(), `${kind} must look the same every time`);
  }
// bloom spreads light evenly from a shining spot, and only from there
{
  const im = { width: 41, height: 31, data: new Uint8ClampedArray(41 * 31 * 4) },
    hot = new Uint8Array(41 * 31),
    red = (x, y) => im.data[(y * 41 + x) * 4];
  for (let y = 13; y < 18; y++)
    for (let x = 18; x < 23; x++) im.data[(y * 41 + x) * 4] = 255;
  D.addBloom(im, hot, 1);
  assert.equal(red(16, 15), 0, "bloom from something that does not shine");
  hot.fill(255);
  D.addBloom(im, hot, 1);
  assert(red(16, 15) > red(12, 15) && red(12, 15) > 0, "no halo");
  assert.equal(red(16, 15), red(24, 15), "the halo is not even");
  assert.equal(red(20, 11), red(20, 19), "the halo is not even");
}
// a mirror image is hit in exactly the mirrored place, whatever the shape, turn and bend
{
  const w = D.W0({ floor: "none" }),
    // a crooked model with nothing the same on both sides
    odd = D.addMesh([-1, -1, 0, 1, -0.6, 0.2, 0.3, 1, -0.4, -1, -1, 0, 0.3, 1, -0.4, -0.2, 0.1, 0.9]);
  for (const type of Object.keys(D.TY).filter((t) => !["fx", "land", "scat", "melt", "rope", "part"].includes(t)))
    for (const bent of [{}, { twist: 70, curve: 50 }]) {
      const o = { ...D.O(type, [2, 1, 0.5], [0.8, 1.1, 0.5], "Marble", 35, 20), rz: 15, ...bent, ...(type == "mesh" ? { mesh: odd } : {}) },
        K = D.comp({ w, o: [o] });
      for (const k of [0, 1, 2]) {
        const M = D.comp({ w, o: D.mirrored([o], k, 0.25) });
        let hits = 0,
          off = 0,
          edges = 0;
        for (let i = 0; i < 400; i++) {
          const a = [2 + Math.sin(i * 7.1), 1 + Math.sin(i * 3.7), -9],
            d = [0, 0, 1],
            b = [...a],
            e = [...d];
          b[k] = 0.5 - b[k];
          e[k] *= -1;
          const p = D.hit(K, a, d),
            q = D.hit(M, b, e);
          // rays along the very edge may differ
          if (!p || !q) {
            if (!p != !q) edges++;
            continue;
          }
          hits++;
          const far = Math.abs(p.t - q.t);
          // bent shapes are made of flat pieces, which are not cut the same way on both sides,
          // so a few rays may be off. With a wrong bend it is far more than a few.
          assert(bent.twist || far < 2e-3, `${type} mirrored on ${k}${bent.twist ? ", bent" : ""}: ${p.t} and ${q.t}`);
          if (far > 0.05) off++;
        }
        assert(hits > 20, `${type}: only ${hits} rays hit`);
        assert(off <= hits * 0.1, `${type} mirrored on ${k}: ${off} of ${hits} are off`);
        assert(edges <= hits * 0.05, `${type} mirrored on ${k}: another outline`);
      }
    }
  assert.equal(D.flipMesh(D.flipMesh(odd)), odd, "mirrored twice gives a new model");
  const s = D.MESH[D.flipMesh(skinned)];
  assert(s.pic == D.MESH[skinned].pic && s.uv.length == D.MESH[skinned].uv.length, "the texture is lost");
}
// rows and circles
{
  const o = [D.O("box", [1, 2, 0], [0.5, 0.5, 0.5], "Marble")],
    B = [[0.5, 1.5, -0.5], [1.5, 2.5, 0.5]],
    row = D.arranged(o, B, { num: 4, gap: 2, axis: 0 }).flat();
  assert.deepEqual(row.map((q) => q.p), [[3, 2, 0], [5, 2, 0], [7, 2, 0]]);
  for (const turn of [true, false]) {
    const all = [...o, ...D.arranged(o, B, { ring: true, num: 12, r: 5, turn }).flat()];
    assert.equal(all.length, 12);
    all.forEach((q, i) => {
      const next = all[(i + 1) % 12];
      assert(Math.abs(Math.hypot(q.p[0] - 1, q.p[2] - 5) - 5) < 1e-9 && Math.abs(q.p[1] - 2) < 1e-9, "not on the circle");
      assert(Math.abs(Math.hypot(q.p[0] - next.p[0], q.p[2] - next.p[2]) - 10 * Math.sin(Math.PI / 12)) < 1e-9, "not evenly spread");
      const f = D.objC(q).R,
        out = turn ? [(q.p[0] - 1) / 5, (q.p[2] - 5) / 5] : [0, -1];
      assert(Math.abs(-f[2] - out[0]) < 1e-9 && Math.abs(-f[8] - out[1]) < 1e-9, "faces the wrong way");
    });
  }
}
// the air around lamps: off in old scenes, more near the lamp, not through a wall, and a beam from a spotlight
{
  const lamp = (more) => ({ ...D.O("sphere", [0, 5, 20], [0.1, 0.1, 0.1], "Neon"), light: 1.5, lc: "#ffffff", ...more }),
    see = (halo, x, y, more, others = []) => {
      const K = D.comp({ w: D.W0({ sky: "night", stars: false, clouds: 0, floor: "none", halo }), o: [lamp(more), ...others] }, true),
        d = [x, y - 5, 20],
        l = Math.hypot(...d);
      return D.at(K, [0, 5, 0], d.map((v) => v / l));
    },
    // how much it adds in the direction of a place beside the lamp
    adds = (halo, ...a) => see(halo, ...a) - see(0, ...a);
  assert.equal(D.W0().halo, 0);
  const near = adds(1, 0.5, 5);
  assert(near > 0.3, "no glow around a lamp: " + near);
  assert(adds(0.3, 0.5, 5) > 0.05 && adds(0.3, 0.5, 5) < near, "the strength does nothing");
  assert(adds(1, 3, 5) < near * 0.5 && adds(1, 3, 5) > 0, "it is not weaker farther away");
  assert(adds(1, 0, 60) < 0.01, "it fills the sky");
  // a wall between the eye and the lamp
  const wall = D.O("box", [0, 5, 18], [9, 9, 0.2], "Plastic");
  assert(adds(1, 0.5, 5, {}, [wall]) < 0.01, "the glow goes through a wall: " + adds(1, 0.5, 5, {}, [wall]));
  // it shines straight down, 40 degrees wide
  const spot = { light: 6, reach: 40, spot: { wide: 40, soft: 0.2 } };
  assert(adds(1, 0, 2, spot) > 0.05 && Math.abs(adds(1, 0, 7, spot)) < 1e-9 && Math.abs(adds(1, 3, 3, spot)) < 1e-9, "the beam is in the wrong place: " + [adds(1, 0, 2, spot), adds(1, 0, 7, spot), adds(1, 3, 3, spot)]);
}
// a flat lamp: nothing comes out of its back, the shadow of a box is softer than that of an ordinary lamp, and dark in the
// middle. Without a side it is the same as before
{
  const see = (panel, x, light = 3, more = []) => {
      const K = D.comp({ w: D.W0({ sky: "night", stars: false, clouds: 0, floor: "plain", fa: "#808080", refl: false }), o: [{ ...D.O("box", [0, 4, 0], [1, 0.05, 1], "Neon"), light, panel, lc: "#ffffff" }, ...more] }, true),
        d = [0, -3, 0.01],
        l = Math.hypot(...d);
      return D.at(K, [x, 3, 0], d.map((v) => v / l));
    },
    box = D.O("box", [0, 1, 0], [0.6, 0.02, 0.6], "Plastic"),
    lit = (panel, x, more) => see(panel, x, 3, more) - see(panel, x, 0, more),
    shade = (panel, x) => lit(panel, x, [box]) / lit(panel, x, []);
  // weaker far out to the side
  assert(lit("bottom", 2) > 0.05 && lit("bottom", 6) > 0 && lit("bottom", 6) < 0.8 * lit(undefined, 6), "a flat lamp has the wrong strength: " + [lit("bottom", 2), lit("bottom", 6), lit(undefined, 6)]);
  assert(Math.abs(lit("top", 2)) < 1e-9, "light comes out of the back");
  // the edge of the shadow, from dark to light
  const at = [0.5, 0.7, 0.9, 1.1, 1.3].map((x) => [shade("bottom", x), shade(undefined, x)]);
  const between = (i) => at.filter((q) => q[i] > 0.02 && q[i] < 0.98).length;
  assert(between(0) >= 2 && between(0) > between(1), "the shadow is not soft: " + at.join(" "));
}
// light rays: none behind a wall, some beside it, and off changes nothing
{
  const look = (rays, x) => D.rgb(D.comp({ w: D.W0({ sky: "night", floor: "none", saz: 90, salt: 3, clouds: 0, stars: false, planet: 0, mount: 0, rays }), o: [D.O("box", [2, 0, 5], [0.1, 9, 2], "Marble")] }), [x, 0, 0], [0, 0, 1])[0];
  assert.equal(look(0, 1), look(0, 3));
  assert(look(0.1, 3) > look(0, 3) + 0.05, "no light rays");
  assert(look(0.1, 3) > look(0.1, 1) + 0.005, "no shadow in the light rays");
}
// shapes that move between the cameras
{
  const part = (p, ry = 0) => ({ ...D.O("box", p, [0.2, 0.3, 0.4], "Marble", ry), g: 1 }),
    a = [part([0, 0, 0]), part([2, 0, 0])],
    still = D.O("sphere", [5, 5, 5], [1, 1, 1], "Gold"),
    // the group turns half around its middle and goes 10 up, and one piece also moves by itself
    put = (o, i, p, ry) => ((o.p = p), (o.ry = ry), (o.at = { ...o.at, [i]: D.stance(o) }));
  put(a[0], 0, [0, 0, 0], 0);
  put(a[1], 0, [2, 0, 0], 0);
  put(a[0], 2, [2, 10, 0], 180);
  put(a[1], 2, [0, 10, 0], 180);
  const at = (u) => D.shapesAt([...a, still], u, 2),
    near = (p, q, text) => assert(p.every((v, i) => Math.abs(v - q[i]) < 1e-6), `${text}: ${p}, not ${q}`);
  near(at(0)[0].p, [0, 0, 0], "start");
  near(at(2)[0].p, [2, 10, 0], "end");
  near(at(2)[1].p, [0, 10, 0], "end");
  for (let u = 0; u <= 2; u += 0.125) {
    const [p, q, s] = at(u);
    assert.equal(s, still);
    assert(Math.abs(Math.hypot(...p.p.map((v, i) => v - q.p[i])) - 2) < 1e-6, "the group is squeezed at " + u);
    near([(p.p[0] + q.p[0]) / 2], [1], "the middle");
  }
  near([at(1)[0].p[1]], [5], "half way");
  // a stop in between is reached, also by a piece with stops of its own
  put(a[0], 1, [0, 3, 1], 20);
  near(at(1)[0].p, [0, 3, 1], "stop");
  near([at(1)[0].ry], [20], "stop");
  near(at(2)[1].p, [0, 10, 0], "the other piece");
  // every frame looks the same in a worker, which gets the models only once
  const W = 24,
    H = 18,
    crowd = [{ ...D.O("mesh", [0, 0, 0], [1, 1, 1], "Gold"), mesh }, D.O("dome", [2, 1, 0], [1, 1, 1], "Marble"), { ...D.O("box", [-2, 1, 0], [0.4, 1, 0.4], "Marble"), twist: 40 }];
  for (const o of crowd) {
    o.at = { 0: D.stance(o) };
    o.p = [o.p[0], 2, 1];
    o.twist = 90;
    o.at[1] = D.stance(o);
  }
  const frame = (u) => D.comp({ w: D.W0(), o: D.shapesAt(crowd, u, 1) }),
    meshes = [...new Set(frame(0).o.map((o) => o.mesh))],
    cs = [0, 1, 2].map(() => D.cam(D.CAM(), W / H)),
    job = { G: D.G, MD: 2, W, H, cs, sharp: true, aa: 2 };
  let got;
  const send = worker((m) => (got = m));
  send(structuredClone({ ...job, meshes: meshes.map(D.slimMesh) }));
  const seen = new Set();
  for (const f of [0, 1, 2]) {
    const K = frame(f / 2);
    send(structuredClone({ y0: f * H, y1: f * H + 9, K: D.pack(K, meshes) }));
    const one = got.d;
    send({ y0: f * H + 9, y1: (f + 1) * H });
    const right = D.drawHere({ ...job, K }, f * H, (f + 1) * H).data;
    assert.deepEqual([...one, ...got.d], [...right], "frame " + f);
    seen.add(right.join());
  }
  assert.equal(seen.size, 3, "nothing moves");
}
// how many workers a scene gets: all of them if it is small, fewer if the copies need much memory
{
  const { crewSize, COPY_ROOM } = D;
  assert.equal(crewSize(0, 15), 15);
  assert.equal(crewSize(COPY_ROOM / 15, 15), 15);
  assert.equal(crewSize(COPY_ROOM / 6, 15), 6);
  assert.equal(crewSize(COPY_ROOM / 6, 4), 4, "more workers than cores");
  assert.equal(crewSize(COPY_ROOM * 5, 15), 2, "at least two");
  const M = D.MESH[skinned],
    size = [M.bb, M.nd, M.id2, M.I, M.N, M.uv, M.pic.px.d].reduce((s, a) => s + a.byteLength, 0),
    img = new Uint8ClampedArray(400),
    two = [0, 3].map((x) => ({ ...D.O("mesh", [x, 1, 0], [1, 1, 1], "Gold"), mesh: skinned })),
    K = D.comp({ w: D.W0(), o: [...two, D.O("box", [0, 1, 5], [1, 1, 1], "Gold"), D.O("box", [3, 1, 5], [1, 1, 1], "Gold")] });
  for (const o of K.o) if (!o.mesh) o.m.img = img;
  assert.equal(D.copyBytes([], D.forWorker(K).o), size + 400, "the same model or picture is counted twice");
  assert.equal(D.copyBytes([D.slimMesh(M)], D.pack(K, [M]).o), size + 400, "a video counts differently");
}
// clear water: shapes under it are seen, deeper ones less, and foam only around shapes
{
  const w = (deep) => D.W0({ sky: "day", floor: "clear", ...D.FLOOR0.clear, deep, refl: false }),
    ball = (y) => ({ ...D.O("sphere", [0, y, 0], [0.5, 0.5, 0.5], "Plastic"), mat: { ...D.MATS.Plastic, a: "#ff0000" } }),
    down = (deep, o, x = 0) => D.rgb(D.comp({ w: w(deep), o }), [x, 3, 0], [0, -1, 0]),
    red = (c) => c[0] - c[1];
  const none = down(8, []),
    near = down(8, [ball(-0.7)]),
    far = down(8, [ball(-3)]);
  assert(red(near) > red(far) + 0.1 && red(far) > red(none) + 0.02, `under water: ${red(near)}, ${red(far)}, ${red(none)}`);
  assert.deepEqual(down(1, [ball(-3)]), down(1, []), "seen through the bottom");
  let foam = 0;
  for (let x = 0.55; x < 0.8; x += 0.01) foam += down(8, [ball(0)], x)[0] - down(8, [], x)[0];
  assert(foam > 1, "no foam: " + foam);
}
// cutting and simplifying
{
  const vol = (o) => {
      const P = (D.made(o) || D.MESH[o.mesh]).P;
      let v = 0;
      for (let i = 0; i < P.length; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k) => P.slice(i + k, i + k + 3));
        v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      }
      return v * o.s[0] * o.s[1] * o.s[2];
    },
    w = D.W0({ floor: "none" }),
    // every ray must come out as often as it goes in, where the shape should be
    through = (o, a, d) => {
      const K = D.comp({ w, o: [o] }),
        l = [];
      let at = 0;
      for (let h; (h = D.hit(K, a.map((v, i) => v + d[i] * at), d)); ) l.push((at += h.t + 1e-6));
      return l;
    },
    box = D.O("box", [1, 2, 3], [1, 1, 1], "Marble", 30, 10),
    put = (type, p, s, turn) => ({ ...D.O(type, p, s, "Gold", turn) });
  assert.equal(D.cutShape(box, [put("box", [9, 9, 9], [1, 1, 1])]), box, "cut by something far away");
  assert.equal(D.cutShape(box, [put("sphere", [1, 2, 3], [3, 3, 3])]), null, "something is left");
  // a tunnel: a square one straight through, and round ones by every kind of shape
  const flat = D.O("box", [0, 0, 0], [1, 1, 1], "Marble"),
    tunnel = D.cutShape(flat, [put("box", [0, 0, 0], [0.5, 0.5, 2])]);
  assert(Math.abs(vol(tunnel) - 6) < 1e-3, `tunnel: ${vol(tunnel)}`);
  assert.deepEqual(through(tunnel, [0.1, 0.1, -5], [0, 0, 1]), []);
  assert.equal(through(tunnel, [-5, 0.1, 0.1], [1, 0, 0]).length, 4);
  // sides that lie in each other: a notch that is flush with the top
  const notch = D.cutShape(flat, [put("box", [0, 0.5, 0], [0.5, 0.5, 1])]);
  assert(Math.abs(vol(notch) - 6) < 1e-3, `notch: ${vol(notch)}`);
  assert(Math.abs(through(notch, [0.1, 5, 0.1], [0, -1, 0])[0] - 5) < 1e-3, "the notch has a lid");
  // side by side, with a side in common, nothing happens
  assert.equal(D.cutShape(flat, [put("box", [2, 0, 0], [1, 1, 1])]), flat);
  // what is cut away and what is left are the whole, for all shapes, turned
  for (const type of Object.keys(D.TY).filter((t) => !["fx", "mesh", "scat", "melt", "rope", "part"].includes(t))) {
    const by = put(type, [1.7, 2.6, 2.5], [0.7, 0.8, 0.6], 50),
      left = D.cutShape(box, [by]);
    assert.equal(left.type, "mesh");
    let off = 0,
      n = 0;
    for (let i = 0; i < 300; i++) {
      const a = [1 + Math.sin(i * 7.1) * 1.5, 2 + Math.sin(i * 3.7) * 1.5, -9],
        d = [0, 0, 1],
        len = (l) => l.reduce((s, v, k) => s + (k % 2 ? v : -v), 0),
        A = through(box, a, d),
        // a ring is found step by step, so a ray cannot start on it; a model of one is the same
        B = through(type == "torus" ? { ...by, twist: 1e-3 } : by, a, d),
        L = through(left, a, d);
      if ((A.length | B.length | L.length) & 1) continue; // along an edge
      if (!A.length) continue;
      // both together
      let both = 0;
      for (let x = 0; x < A.length; x += 2) for (let y = 0; y < B.length; y += 2) both += Math.max(0, Math.min(A[x + 1], B[y + 1]) - Math.max(A[x], B[y]));
      n++;
      if (Math.abs(len(L) - (len(A) - both)) > 0.02) off++;
    }
    assert(n > 60 && off <= n * 0.02, `cut with ${type}: ${off} of ${n} rays are wrong`);
  }
  // a cut ball still looks round: the way out is that of a ball, also beside the cut
  const ball = D.O("sphere", [0, 0, 0], [1, 1, 1], "Chrome"),
    K = D.comp({ w, o: [D.cutShape(ball, [put("box", [1, 1, 0], [0.8, 0.8, 0.3], 20)])] });
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const h = D.hit(K, [Math.sin(i * 7.1) * 0.7, Math.sin(i * 3.7) * 0.7, -5], [0, 0, 1]);
    if (!h || Math.abs(Math.hypot(Math.sin(i * 7.1) * 0.7, Math.sin(i * 3.7) * 0.7, h.t - 5) - 1) > 0.004) continue;
    worst = Math.max(worst, 1 - (h.n[0] * Math.sin(i * 7.1) * 0.7 + h.n[1] * Math.sin(i * 3.7) * 0.7 + h.n[2] * (h.t - 5)));
  }
  assert(worst < 0.004, `a cut ball is not round: ${worst}`);
  // a model with a texture keeps it
  const own = { ...D.O("mesh", [0, 0, 0], [1, 1, 1], { ...D.MATS.Plastic, tex: "own" }), mesh: skinned },
    cut = D.cutShape(own, [put("box", [0.6, 0, 0], [0.5, 0.3, 5])]);
  assert(cut != own && D.MESH[cut.mesh].uv.length == D.MESH[cut.mesh].n * 6, "the texture is lost");
  // fewer triangles: the same place and nearly the same shape
  const many = { ...D.O("mesh", [1, 2, 3], [1, 1, 1], "Gold", 40), mesh: D.addMesh(D.made(D.O("turn", [0, 0, 0], [1, 1, 1], "Gold")).P) },
    few = structuredClone(many),
    n = D.simplify([few], 0.2);
  assert(n <= D.MESH[many.mesh].n * 0.2 + 1 && n > D.MESH[many.mesh].n * 0.18, `${n} triangles`);
  assert(Math.abs(vol(few) / vol(many) - 1) < 0.02, `the volume changed: ${vol(few)}, ${vol(many)}`);
  assert(few.p.every((v, i) => Math.abs(v - many.p[i]) < 0.02) && few.s.every((v, i) => Math.abs(v - many.s[i]) < 0.02), "it moved");
  // a flat sheet keeps its outline, and its texture stays in place
  const sheet = [],
    at = [];
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 10; j++)
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        sheet.push(i + a, j + b, 0);
        at.push((i + a) / 10, (j + b) / 10);
      }
  const s = D.fewer(sheet, at, 40);
  assert(s.v.length / 9 < 60, "the sheet has too many triangles");
  let size = 0;
  for (let i = 0; i < s.v.length; i += 9) size += Math.abs((s.v[i + 3] - s.v[i]) * (s.v[i + 7] - s.v[i + 1]) - (s.v[i + 6] - s.v[i]) * (s.v[i + 4] - s.v[i + 1])) / 2;
  assert(Math.abs(size - 100) < 1e-6, "the sheet has a hole");
  for (let i = 0; i < s.uv.length / 2; i++) assert(Math.abs(s.uv[i * 2] - s.v[i * 3] / 10) < 1e-6 && Math.abs(s.uv[i * 2 + 1] - s.v[i * 3 + 1] / 10) < 1e-6, "the texture moved");
}
// faces with shared points: every shape can become one, and stays the same through changes, mirrors and files
{
  const vol = (o) => {
      let n = 0;
      const P = (D.made(o) || D.MESH[o.mesh]).P;
      for (let i = 0; i < P.length; i += 9) {
        const [a, b, c, d, e, f, g, h, k] = P.subarray(i, i + 9);
        n += (a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g)) / 6;
      }
      return n * o.s[0] * o.s[1] * o.s[2];
    },
    // the lists that Faces::pack() in rust/src/editing/faces.rs puts in one. The points are at the size of o
    look = (o, a = D.facesOf(o)) => {
      const [points, many] = a,
        n = a.subarray(3 + points * 3).subarray(0, many),
        i = a.subarray(3 + points * 3 + many).subarray(0, n.reduce((s, v) => s + v, 0));
      return { p: Array.from(new Float32Array(a.buffer, 12, points * 3), (v, k) => v * o.s[k % 3]), n, i };
    },
    // the sides that do not have one face on each side
    open = (q) => {
      const all = new Set();
      let at = 0,
        twice = 0;
      for (const n of q.n) {
        for (let k = 0; k < n; k++) {
          const s = q.i[at + k] + "," + q.i[at + ((k + 1) % n)];
          twice += all.has(s);
          all.add(s);
        }
        at += n;
      }
      return twice + [...all].filter((s) => !all.has(s.split(",").reverse().join())).length;
    },
    // where the points v of shape o are in the scene
    world = (o, v) => {
      const R = D.rotOf(o);
      return Array.from(v, (_, i) => o.p[i % 3] + [0, 1, 2].reduce((s, m) => s + R[(i % 3) * 3 + m] * v[i - (i % 3) + m], 0));
    },
    near = (a, b, far, name) => assert(a.length == b.length && a.every((v, i) => Math.abs(v - b[i]) < far), name);
  for (const type of Object.keys(D.TY).filter((t) => !["fx", "mesh", "scat", "melt", "rope", "part"].includes(t)))
    for (const twist of [0, 50]) {
      const o = Object.assign(D.O(type, [1, 2, 3], [0.5, 1, 0.4], "Gold", 30, 10), { twist }),
        name = `${type}, twist ${twist}`,
        was = D.cornersOf(o, o),
        q = D.facesOf(o),
        k = structuredClone(o);
      D.wearFaces(k, q);
      assert(k.type == "mesh" && !k.twist && D.MESH[k.mesh].faces, name);
      assert(open(look(o, q)) == 0, `${name}: ${open(look(o, q))} open sides`);
      let size = 0;
      for (let i = 0; i < was.length; i += 15) {
        const [a, b, c, , , d, e, f, , , g, h, j] = was.subarray(i, i + 15);
        size += (a * (e * j - f * h) - b * (d * j - f * g) + c * (d * h - e * g)) / 6;
      }
      assert(Math.abs(vol(k) / size - 1) < 2e-3, `${name}: the volume is ${vol(k)}, not ${size}`);
      near(world(k, look(k).p), world(o, look(o, q).p), 1e-5, `${name}: the points moved`);
    }
  // one point of a box is moved: three faces follow, and the others stay where they are in the scene
  const box = D.O("box", [1, 2, 3], [1, 0.5, 2], "Marble", 30, 10),
    q = D.facesOf(box),
    more = structuredClone(box);
  assert.deepEqual([q[0], [...look(box, q).n]], [8, [4, 4, 4, 4, 4, 4]]);
  const point = new Float32Array(q.buffer, 12, 3);
  for (let m = 0; m < 3; m++) point[m] *= 2;
  D.wearFaces(more, q);
  near(world(more, look(more).p), world(box, look(box, q).p), 1e-5, "the other points moved");
  assert(vol(more) > 8.1 && open(look(more)) == 0 && box.type == "box");
  // in a mirror, and back again
  const twin = D.flipMesh(more.mesh),
    flipped = { ...more, mesh: twin };
  assert(Math.abs(vol(flipped) - vol(more)) < 1e-3 && open(look(flipped)) == 0);
  const M = D.MESH[twin],
    T = D.facesOf(flipped);
  const again = structuredClone(flipped);
  D.wearFaces(again, T);
  assert(Math.abs(vol(again) - vol(more)) < 1e-3, "the faces of the mirror image are inside out");
  // in a file, where wrong ones are left out
  D.load({ o: [flipped] });
  const text = JSON.parse(JSON.stringify(D.usedMesh()))[twin].f,
    wrong = M.faces.slice();
  assert.deepEqual(D.readFaces(text, M), M.faces);
  wrong[1]++;
  for (const [bad, m] of [
    [text, { n: M.n + 1 }],
    [text, { n: M.n, uv: [] }],
    ["%", M],
    ["", M],
    [{}, M],
    [D.b64(new Uint8Array(wrong.buffer)), M],
  ])
    assert.equal(D.readFaces(bad, m), undefined);
  // a model with a texture keeps it
  const own = { ...D.O("mesh", [0, 0, 0], [1, 1, 1], { ...D.MATS.Plastic, tex: "own" }), mesh: skinned },
    sheet = D.facesOf(own);
  // 4 points, 1 face and a picture
  assert.deepEqual([...sheet.subarray(0, 3)], [4, 1, 1]);
  D.wearFaces(own, sheet);
  assert(D.MESH[own.mesh].pic == D.MESH[skinned].pic);
  const P = D.MESH[own.mesh];
  for (let i = 0; i < 6; i++) near([P.uv[i * 2], P.uv[i * 2 + 1]], [(P.P[i * 3] + 1) / 2, (1 - P.P[i * 3 + 1]) / 2], 1e-3, "the texture moved");
}
// letters: a ring and a dot have the right volume, a hole, and all sides face outward
{
  const w = 80,
    h = 60,
    f = Float32Array.from({ length: w * h }, (_, i) => {
      const x = i % w,
        y = Math.floor(i / w),
        r = Math.hypot(x - 28.3, y - 30.2),
        ring = Math.min(20 - r, r - 10),
        dot = 6 - Math.max(Math.abs(x - 62), Math.abs(y - 12));
      return Math.min(Math.max(Math.max(ring, dot) + 0.5, 0), 1);
    }),
    flat = Math.PI * (400 - 100) + 144;
  for (const cut of [0, 2]) {
    const p = D.letterTris(f, w, h, 16, cut);
    let vol = 0;
    for (let i = 0; i < p.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => p.slice(i + k, i + k + 3));
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    // cut edges take away a triangle all the way around, on both sides
    const full = flat * 16 - (cut * cut) / 2 * 2 * (2 * Math.PI * 30 + 48);
    assert(Math.abs(vol / full - 1) < 0.02, `letters with edge ${cut}: ${vol} instead of ${full}`);
    const M = D.addMesh(p),
      dim = D.MESH[M].dim,
      K = D.comp({ w: D.W0({ floor: "none" }), o: [{ ...D.O("mesh", [0, 0, 0], dim, "Glass"), mesh: M }] }),
      // pixels to the size of the model, which is as wide as the ring and the dot together
      k = (2 * dim[0]) / (68 - 8.3),
      at = (x, y) => D.hit(K, [(x - (68 + 8.3) / 2) * k, ((60 - y) - (60 - (6 + 50.2) / 2)) * k, -9], [0, 0, 1]);
    assert.equal(at(28.3, 30), null, "the hole is filled");
    assert(at(28.3, 15.5) && at(62, 12), "the ring or the dot is missing");
    assert.equal(at(62, 30), null, "something stands between them");
    assert(at(62, 12).n[2] < -0.999, "the front is not flat");
  }
}
// a logo: the right way up on every side, nowhere else, and where the sliders put it
{
  const n = 512,
    // red, green, blue and clear quarters
    d = new Uint8ClampedArray(n * n * 4).map((_, i) => {
      const p = i >> 2,
        q = (p % n < n / 2 ? 0 : 1) + (p < (n * n) / 2 ? 0 : 2);
      return i % 4 == 3 ? (q < 3 ? 255 : 0) : i % 4 == q ? 255 : 0;
    }),
    src = "data:image/png;base64,logo";
  D.IMGS.set(src, { d });
  const see = (at, dir, logo, type = "box", more) => {
    const mat = { ...D.MATS.Plastic, a: "#000000", refl: 0, gloss: 0, glow: 1, ...more, logo: { src, on: "front", size: 1, x: 0, y: 0, turn: 0, ...logo } },
      K = D.comp({ w: D.W0({ floor: "none", shad: false }), o: [D.O(type, [0, 0, 0], [2, 1, 1], mat)] }),
      c = D.rgb(K, at, dir);
    return Math.max(...c) < 0.3 ? -1 : c.indexOf(Math.max(...c));
  };
  const ways = {
    front: [[1, 0, 0], [0, 1, 0], [0, 0, -1]],
    back: [[-1, 0, 0], [0, 1, 0], [0, 0, 1]],
    right: [[0, 0, 1], [0, 1, 0], [1, 0, 0]],
    left: [[0, 0, -1], [0, 1, 0], [-1, 0, 0]],
    top: [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
    bottom: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  };
  assert.deepEqual(Object.keys(ways), D.LOGO_SIDES);
  for (const [on, [r, u, f]] of Object.entries(ways)) {
    const look = (x, y, q) => see(r.map((v, i) => v * x + u[i] * y + f[i] * 5), f.map((v) => -v), { on, ...q });
    assert.deepEqual([look(-0.4, 0.4), look(0.4, 0.4), look(-0.4, -0.4), look(0.4, -0.4)], [0, 1, 2, -1], `logo on ${on}`);
    assert.equal(see(r.map((v, i) => v * -0.4 + u[i] * 0.4 - f[i] * 5), f, { on }), -1, `the logo on ${on} shows on the other side`);
    assert.equal(look(-0.4, 0.4, { size: 0.3 }), -1, "size");
    assert.equal(look(-0.4, -0.4, { turn: 90 }), -1, "turn");
  }
  assert.equal(see([-1.4, 0.4, -5], [0, 0, 1], {}), -1, "it is not stretched on a wide shape");
  assert.equal(see([-1.4, 0.4, -5], [0, 0, 1], { x: -0.5 }), 0, "sideways");
  assert.equal(see([-0.2, 0.2, -5], [0, 0, 1], {}, "sphere", { tex: "weave", glass: 0.9 }), 0, "on a ball of cloth and glass");
}
// your own sky: its colors, and how strong the sun is
{
  const w = (q) => D.W0({ sky: "own", top: "#ff0000", mid: "#00ff00", low: "#0000ff", floor: "none", clouds: 0, stars: false, mount: 0, planet: 0, ...q }),
    look = (q, d) => D.rgb(D.comp({ w: w(q), o: [] }), [0, 1, 0], d);
  assert.deepEqual(look({}, [0, 1, 0]), [1, 0, 0]);
  assert.deepEqual(look({}, [0, -1, 0]), [0, 0, 1]);
  assert(look({}, [0.968, 0.25, 0])[1] > 0.95);
  // a fade goes evenly past the horizon, from the top to the bottom
  const fade = (y) => look({ sky: "fade" }, [Math.sqrt(1 - y * y), y, 0]);
  assert.deepEqual([fade(1), fade(-1)], [[1, 0, 0], [0, 0, 1]]);
  assert(fade(0)[1] > 0.98 && Math.abs(fade(0.2)[0] - fade(-0.2)[2]) < 0.03 && fade(0.2)[0] > 0.3 && fade(0.2)[0] < 0.6, "the fade is not even");
  const lit = (q) => D.comp({ w: w(q), o: [] });
  assert.deepEqual(lit({ sunc: "#ff0000", sunp: 2 }).sc, [2, 0, 0]);
  assert(lit({ top: "#000000", mid: "#000000", low: "#000000" }).amb[2] < lit({}).amb[2], "a dark sky is as light");
}
// brick and the like have no seam around a cylinder and use both colors
for (const tex of ["brick", "tiles", "rust", "carbon", "circuit", "weave", "denim", "knit", "fans", "burst", "steps", "lines"]) {
  const K = D.comp({ w: D.W0({ floor: "none", shad: false, refl: false }), o: [D.O("cyl", [0, 0, 0], [0.83, 1, 0.71], { ...D.MATS.Plastic, tex, a: "#ff0000", b: "#0000ff", refl: 0, gloss: 0 })] }),
    c = Array.from({ length: 900 }, (_, i) => D.rgb(K, [(i % 30) / 25 - 0.6, Math.floor(i / 30) / 18 - 0.8, -5], [0, 0, 1])),
    part = c.map(([r, , b]) => b / (r + b));
  assert(Math.max(...part) > 0.7 && Math.min(...part) < 0.4, `${tex} has one color`);
}
// the street mirrors more in a puddle than beside it, and the other floors are not flat
{
  const look = (floor, x, z) => D.rgb(D.comp({ w: D.W0({ floor, ...D.FLOOR0[floor], shad: false }), o: [] }), [x, 2, z], [0, -1, 0]);
  for (const f in D.FLOOR0) {
    const a = Array.from({ length: 200 }, (_, i) => look(f, i * 0.13, i * 0.07)[1]);
    assert(a.every(Number.isFinite) && Math.max(...a) - Math.min(...a) > 0.05, `${f} is flat`);
  }
  // no black spots far away, where slopes are seen from the side
  const far = D.comp({ w: D.W0({ sky: "day", floor: "snow", ...D.FLOOR0.snow, shad: false }), o: [] });
  for (let i = 0; i < 400; i++) {
    const d = [Math.sin(i) * 0.4, -0.03 - (i % 20) * 0.004, 1],
      l = Math.hypot(...d);
    assert(D.rgb(far, [0, 1.5, 0], d.map((v) => v / l))[1] > 0.3, "a black spot in the snow");
  }
  const wet = (K, x) => D.rgb(K, [x, 1, 0], [0, -0.6, 0.8]),
    K = D.comp({ w: D.W0({ floor: "street", fa: "#000000", fb: "#000000", frefl: 1, shad: false, clouds: 0, stars: false, planet: 0 }), o: [] }),
    b = Array.from({ length: 200 }, (_, i) => wet(K, i * 0.2)[2]);
  assert(Math.max(...b) > 2 * Math.min(...b), "no puddles");
}
// lamp settings: the light can have its own color and reach
{
  const lit = (q, x = 0) => {
    const K = D.comp({ w: D.W0({ sky: "night", floor: "plain", shad: false, refl: false }), o: [{ ...D.O("sphere", [0, 6, 0], [0.2, 0.2, 0.2], { ...D.MATS.Neon, a: "#ff0000" }), light: 4, ...q }] });
    return D.rgb(K, [x, 1, 0], [0, -1, 0]);
  };
  const [r, g] = lit({}),
    dark = lit({ light: 0 }),
    blue = lit({ lc: "#0000ff" });
  assert.deepEqual(lit({ reach: 20 }), [r, g, lit({})[2]], "the standard reach changes old scenes");
  assert(r > dark[0] && Math.abs(g - dark[1]) < 1e-9, "the lamp does not follow the shape");
  assert(blue[2] > dark[2] && Math.abs(blue[0] - dark[0]) < 1e-9, "the lamp has no color of its own");
  assert.deepEqual(lit({ reach: 5 }), dark, "the light goes past its reach");
  assert(lit({ reach: 60 }, 30)[0] > lit({}, 30)[0], "the light does not reach further");
}
// a transparent background: nothing where there is no shape, solid shapes, soft edges
for (const sharp of [true, false]) {
  const K = D.comp({ w: D.W0(), o: [D.O("sphere", [0, 1.55, 2], [1.5, 1.5, 1.5], "Marble"), { ...D.fxObj("smoke"), p: [3, 1.5, 2] }] }),
    job = { G: D.G, MD: 2, W, H, cs: [D.cam(D.CAM(), W / H)], sharp, aa: 2 },
    full = D.drawHere({ ...job, K }, 0, H).data,
    d = D.drawHere({ ...job, K: { ...K, bare: true } }, 0, H).data,
    at = (x, y) => (y * W + x) * 4,
    solid = [];
  for (let i = 0; i < d.length; i += 4) {
    assert(d[i] <= d[i + 3] && d[i + 1] <= d[i + 3] && d[i + 2] <= d[i + 3], "a color is stronger than it is solid");
    if (d[i + 3] == 255) solid.push(i);
  }
  assert.equal(d[at(2, 2) + 3], 0, "the sky is not transparent");
  assert.equal(d[at(2, H - 3) + 3], 0, "the floor is not transparent");
  assert(solid.includes(at(W / 2, H / 2)), "the ball is not solid");
  assert(solid.every((i) => [0, 1, 2, 3].every((k) => d[i + k] == full[i + k])), "a solid pixel has another color");
  const soft = d.filter((v, i) => i % 4 == 3 && v > 0 && v < 255).length;
  assert(soft > 20, "no soft edges or smoke");
}
// lens flare: from a light in view, but not behind a shape, behind the camera or below the hills
{
  const flare = (saz, salt, o = [], w = {}) => {
    const im = { width: 80, height: 60, data: new Uint8ClampedArray(80 * 60 * 4) };
    D.set(D.comp({ w: D.W0({ planet: 0, mount: 0, saz, salt, ...w }), o }));
    D.addFlare(im, D.cam(D.CAM({ yaw: 0, pitch: 0 }), 4 / 3), 1);
    return im.data.reduce((s, v) => s + v, 0);
  };
  assert(flare(10, 10) > 0, "no flare from the sun");
  assert.equal(flare(190, 10), 0, "flare from behind the camera");
  assert.equal(flare(10, 10, [D.O("box", [0, 5, 5], [20, 20, 1], "Marble")]), 0, "flare through a wall");
  assert.equal(flare(10, 10, [], { planet: 0.5, paz: 10, palt: 10 }), 0, "flare through the planet");
  assert(flare(190, 10, [{ ...D.O("sphere", [1, 2, 0], [0.3, 0.3, 0.3], "Neon"), light: 2 }]) > 0, "no flare from a lamp");
}
// a city far away: houses in front of the sky all the way around, with no seam, and lit windows only under a dark sky
{
  const look = (sky, city) => {
    const K = D.comp({ w: D.W0({ sky, floor: "none", clouds: 0, stars: false, planet: 0, mount: 0, city }), o: [] });
    return (turn, y) => D.rgb(K, [0, 1, 0], [Math.sin(turn) * Math.sqrt(1 - y * y), y, Math.cos(turn) * Math.sqrt(1 - y * y)]);
  };
  const turns = Array.from({ length: 1500 }, (_, i) => (i / 1500) * Math.PI * 2),
    [none, night, day] = [look("night", 0), look("night", 1), look("day", 1)],
    apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))),
    houses = (y) => turns.filter((t) => apart(night(t, y), none(t, y)) > 0.005).length / 1500,
    lit = (f) => turns.filter((t) => { const [r, , b] = f(t, 0.0165); return r > b + 0.15; }).length;
  assert(houses(0.005) > 0.95 && houses(0.06) > 0.1 && houses(0.06) < 0.9 && houses(0.3) == 0, "the city is not in the sky: " + [0.005, 0.06, 0.3].map(houses));
  assert(lit(night) > 100 && lit(day) == 0, "the windows are wrong: " + [lit(night), lit(day)]);
  assert(Array.from({ length: 100 }, (_, i) => night(Math.PI - 0.1 + i / 500, 0.06)).some((c) => apart(c, none(0, 0.06)) > 0.005), "nothing behind us");
}
// star glints: on a highlight of something shiny, and not on what glows or is dull
{
  const glint = (mat) => {
    const im = { width: 80, height: 60, data: new Uint8ClampedArray(80 * 60 * 4) },
      hot = new Uint8Array(80 * 60);
    hot[30 * 80 + 40] = 255;
    D.set(D.comp({ w: D.W0(), o: [D.O("box", [0, 1.55, 2], [2, 2, 2], mat)] }));
    D.addGlints(im, hot, D.cam(D.CAM(), 4 / 3), 1);
    return im.data.reduce((s, v) => s + v, 0);
  };
  assert(glint("Chrome") > 0, "no star on chrome");
  for (const m of ["Neon", "Marble"]) assert.equal(glint(m), 0, "a star on " + m);
}
// the tree finds the same shape as looking at every one, also in an empty scene
{
  let s = 5;
  const q = () => (s = (s * 16807) % 2147483647) / 2147483647,
    types = ["sphere", "box", "cyl", "cone", "pyr", "octa", "torus"],
    o = Array.from({ length: 300 }, (_, i) => ({
      ...D.O(types[i % 7], [q() * 16 - 8, q() * 6, q() * 16 - 8], [0.1 + q(), 0.1 + q(), 0.1 + q()], "Glass", q() * 360, q() * 90),
      twist: i % 9 ? 0 : 120,
    })),
    K = D.comp({ w: D.W0({ floor: "none" }), o }),
    // one leaf with every shape in it
    all = { ...K, tree: { id: Int32Array.from(o.keys()), bb: Float64Array.of(-99, -99, -99, 99, 99, 99), nd: Int32Array.of(0, 0, 300) } };
  let hits = 0;
  for (let i = 0; i < 3000; i++) {
    // every third ray is straight along an axis
    const d = i % 3 ? [q() - 0.5, q() - 0.5, q() - 0.5] : [0, 0, 0].map((_, k) => (k == (i / 3) % 3 ? 1 : 0)),
      l = Math.hypot(...d),
      ray = [[q() * 20 - 10, q() * 6, q() * 20 - 10], d.map((v) => v / l)],
      a = D.hit(K, ...ray);
    assert.deepEqual(a, D.hit(all, ...ray), "the tree hides a shape");
    if (i % 10 == 0) assert.deepEqual(D.rgb(K, ...ray), D.rgb(all, ...ray), "the tree hides a shadow");
    if (a) hits++;
  }
  assert(hits > 500 && hits < 3000, "the rays test nothing");
  assert.equal(D.hit(D.comp({ w: D.W0({ floor: "none" }), o: [] }), [0, 1, 0], [0, 0, 1]), null);
}
// a bullet hole lies on the surface, faces the one who shoots, and misses the floor
{
  D.set(D.comp({ w: D.W0(), o: [D.O("box", [0, 1, 0], [1, 1, 1], "Marble", 30)] }));
  const { id, o } = D.holeAt([0, 1, -9, 0, 0, 1]),
    R = D.rotOf(o),
    out = [R[1], R[4], R[7]];
  assert.equal(id, D.K().o[0].id);
  assert(out[2] < -0.8 && Math.abs(out[1]) < 1e-9, "the hole faces the wrong way");
  const under = o.p.map((v, i) => v - out[i] * o.s[1]);
  assert(Math.abs(under[0]) < 1e-9 && Math.abs(under[2] + 1 / Math.cos(Math.PI / 6)) < 1e-6, "the hole is not on the surface");
  assert.equal(D.holeAt([5, 3, 0, 0, -1, 0]), null, "a hole in the floor");
}
// shine that differs: some places on a box are another than without it, and not all. 0 of it changes nothing
{
  const at = (mat, half = 1) => {
      const K = D.comp({ w: D.W0({ sky: "day", floor: "none" }), o: [D.O("box", [0, 0, 0], [half, half, half], { ...D.MATS.Plastic, a: "#803020", b: "#e0c060", refl: 0.1, ...mat })] });
      return (x, y) => D.rgb(K, [x * half, y * half, -5], [0, 0, 1]);
    },
    places = Array.from({ length: 900 }, (_, i) => [((i % 30) + 0.5) / 15 - 1, (Math.floor(i / 30) + 0.5) / 15 - 1]),
    changed = (mat, old = {}, where = () => true) => {
      const [a, b] = [at({ ...old, ...mat }), at(old)],
        all = places.filter((p) => where(...p));
      return all.filter((p) => a(...p).some((v, i) => Math.abs(v - b(...p)[i]) > 0.02)).length / all.length;
    },
    edge = (x, y) => Math.max(Math.abs(x), Math.abs(y)) > 0.96;
  for (const shine of ["wet", "prints", "worn", "inlay"]) {
    const n = changed({ shine, much: 1 }, { tex: "stripes", ...(shine == "prints" ? { refl: 0.9 } : {}) });
    assert(n > 0.04 && n < 0.9, `the shine ${shine} changes ${n}`);
    assert.equal(changed({ shine, much: 0 }, { tex: "stripes" }), 0, `none of the shine ${shine} changes something`);
  }
  assert(changed({ shine: "worn", much: 1 }, {}, edge) > 0.6 && changed({ shine: "worn", much: 1 }, {}, (x, y) => !edge(x, y)) < 0.3, "the edges are not worn");
  assert.equal(changed({ shine: "inlay", much: 1 }), 0, "one color has an inlay");
}
// snow, dust and moss lie on top of a ball, and not on its sides or below. 0 of it changes nothing
{
  const top = (mat, y) => {
    const K = D.comp({ w: D.W0({ sky: "day", floor: "none", shad: false, refl: false }), o: [D.O("sphere", [0, 0, 0], [1, 1, 1], { ...D.MATS.Plastic, a: "#a02080", ...mat })] });
    return Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * 2 * Math.PI, r = Math.sqrt(1 - y * y), n = [r * Math.cos(a), y, r * Math.sin(a)];
      return D.rgb(K, n.map((v) => v * 3), n.map((v) => -v));
    });
  };
  for (const cover of ["snow", "dust", "moss"]) {
    const off = (lay, y) => { const [a, b] = [top({ cover, lay }, y), top({}, y)]; return a.filter((c, i) => c.some((v, k) => Math.abs(v - b[i][k]) > 0.05)).length; };
    assert(off(0.8, 0.95) > 30 && off(0.8, -0.5) == 0 && off(0.5, 0) == 0, `${cover} is not on top: ${[off(0.8, 0.95), off(0.8, -0.5), off(0.5, 0)]}`);
    assert(off(0.3, 0.95) < off(0.8, 0.95) && off(0, 1) == 0, `less ${cover} is not less`);
  }
}
// oil: a white ball gets other colors, which change with the angle. 0 leaves it alone
{
  const K = (oil) => D.comp({ w: D.W0({ shad: false, refl: false }), o: [D.O("box", [0, 1, 0], [1, 1, 1], { ...D.MATS.Plastic, a: "#ffffff", refl: 0, gloss: 0, glow: 1, oil })] }),
    // the same place, seen straight on and from the side
    look = (oil, x) => { const l = Math.hypot(x, 3); return D.rgb(K(oil), [-x, 1.2, -4], [x / l, 0, 3 / l]); },
    gray = (c) => Math.max(...c) - Math.min(...c);
  assert.deepEqual(look(0, 0), look(undefined, 0));
  assert(gray(look(0, 0)) < 0.01 && gray(look(1, 0)) > 0.2, "oil has no colors");
  assert(look(1, 0).some((v, i) => Math.abs(v - look(1, 5)[i]) > 0.15), "the colors of oil do not change with the angle");
  assert(look(0, 0).every((v, i) => Math.abs(v - look(0, 5)[i]) < 0.01), "without oil they change");
}
// neon flicker: some of the sign is dark and some is not, and 0 leaves it alone
{
  const line = (flick) => {
    const K = D.comp({ w: D.W0(), o: [D.O("box", [0, 1, 0], [9, 0.2, 0.2], { ...D.MATS.Neon, flick })] });
    return Array.from({ length: 80 }, (_, i) => D.at(K, [i / 5 - 8, 1, -5], [0, 0, 1]));
  };
  const on = line(0),
    half = line(0.5);
  assert.deepEqual(line(undefined), on);
  assert(half.some((v, i) => v < on[i] - 0.1) && half.some((v, i) => Math.abs(v - on[i]) < 1e-9), "no flicker");
}
// undo, opening files and dragging; these parts of the page are cut out, since the rest
// of their files needs a browser
{
  const read = code,
    cut = (f, a, b) => {
      const t = read(f);
      assert(t.includes(a) && t.includes(b), `${f}.js: "${a}" or "${b}" is gone`);
      return t.slice(t.indexOf(a), t.indexOf(b));
    },
    P = new Function(
      src +
        "let dr = null;\n" +
        cut("input", "const put = (d)", 'view.addEventListener("pointerdown"') +
        "const FULL = true, timeOn = false, recording = false, ui = () => {}, panel = ui, touch = ui, say = ui, localStorage = { setItem() {} };" +
        "return { inView, canPick, canAdd, cur, toLayer, layNow, load, clean, cleanGlb, commit, step, comp, put, O, W0, CAM, S: () => S, nid: () => nid, un: () => un, re: () => re, drag: (n) => (dr = { n, p: n.map((o) => o.p.slice()) }) };",
    )(),
    scene = (n) => P.clean({ o: Array.from({ length: n }, () => ({ type: "box" })) });
  P.load(scene(8));
  P.commit();
  P.S().o[0].p[0] = 3;
  P.step(P.un(), P.re()); // before the change is an undo step of its own
  assert.equal(P.S().o[0].p[0], 0, "undo does nothing");
  assert.equal(P.re().length, 1, "a quick undo loses redo");
  P.step(P.re(), P.un());
  assert.equal(P.S().o[0].p[0], 3, "redo does nothing");
  P.load(scene(1));
  P.commit();
  P.step(P.un(), P.re());
  assert.equal(P.S().o.length, 8);
  assert(P.nid() > 8, "a new shape would get an id that is taken");
  const odd = P.clean({ w: { sky: "constructor", floor: "toString" }, o: [{ type: "box", mat: { tex: "constructor" } }] });
  assert.deepEqual([odd.w.sky, odd.w.floor, odd.o[0].mat.tex], ["sunset", "check", "plain"]);
  P.comp(odd);
  // layers: hidden shapes leave the views, but not the scene
  P.load(
    P.clean({
      layers: [{ id: 1, n: "A" }, { id: 4, n: "B", off: true }, { id: 4 }, { id: "x" }, null],
      lay: 4,
      o: [{ type: "box" }, { type: "box", l: 4 }, { type: "box", off: true }, { type: "box", l: 99 }],
    }),
  );
  assert.deepEqual(P.S().layers, [{ id: 1, n: "A" }, { id: 4, n: "B", off: true }]);
  assert.deepEqual(P.inView().map((o) => o.id), [1, 4], "wrong shapes hidden");
  assert.equal(P.comp(P.S()).o.length, 4, "a hidden shape is missing in the render");
  assert.deepEqual(P.clean(JSON.parse(JSON.stringify(P.S()))), (({ id, ...q }) => q)(P.S()), "layers are not saved");
  P.toLayer([P.S().o[2]]);
  assert.deepEqual(P.inView().map((o) => o.id), [1, 2, 3, 4], "a new shape is hidden");
  assert.deepEqual([["wet", 9], ["worn"], ["none", 1], ["x", 1]].map(([shine, much]) => P.clean({ o: [{ type: "box", mat: { shine, much } }] }).o[0].mat).map((m) => [m.shine, m.much]), [["wet", 1], ["worn", 0.7], [undefined, undefined], [undefined, undefined]]);
  assert.deepEqual([["moss", 9], ["snow"], ["none", 1], ["x", 1]].map(([cover, lay]) => P.clean({ o: [{ type: "box", mat: { cover, lay } }] }).o[0].mat).map((m) => [m.cover, m.lay]), [["moss", 1], ["snow", 0.6], [undefined, undefined], [undefined, undefined]]);
  assert.deepEqual([0.4, 7, 0, undefined].map((oil) => P.clean({ o: [{ type: "box", mat: { oil } }] }).o[0].mat.oil), [0.4, 1, undefined, undefined]);
  assert.deepEqual([0.4, 7].map((flick) => P.clean({ o: [{ type: "box", mat: { flick } }] }).o[0].mat.flick), [0.4, 1]);
  assert.deepEqual((({ lc, reach }) => [lc, reach])(P.clean({ o: [{ type: "box", lc: "#0000ff", reach: 900 }] }).o[0]), ["#0000ff", 200]);
  // settings of the shapes that are made from them
  {
    const [a, b, c, d] = P.clean({
      o: [
        { type: "tube", edge: 7 },
        { type: "turn", turn: { p: [[0.5, -9], ["x", 1], 3, [9, 0]], smooth: false } },
        { type: "turn", turn: { p: "no" } },
        { type: "box", edge: 0.5, turn: {} },
      ],
    }).o;
    assert.equal(a.edge, 1);
    assert.deepEqual(b.turn, { p: [[0.5, -1.5], [0, 1], [1.5, 0]], smooth: false });
    assert(c.turn.p.length > 2 && !("edge" in d) && !("turn" in d));
  }
  // places at some seconds
  assert.deepEqual(P.clean({ o: [{ type: "box", at: { 1: { p: [1, 999, "x"], ry: 40 }, 99999: { p: [1, 1, 1] }, x: { p: [1, 1, 1] }, 2: 5 } }] }).o[0].at, {
    1: { p: [1, 200, 0], rx: 0, ry: 40, rz: 0, twist: 0, curve: 0 },
  });
  assert(!("at" in P.clean({ o: [{ type: "box", at: "no" }] }).o[0]));
  // where a model came from is kept, and nonsense is not
  {
    const glb = { f: "a".repeat(40), k: 2, from: [1, 2, 3], p: [0, 1, 0], s: [1, 1, 1], c: [1, 0, 0, 0, 0, 0.5, 0], t: "", a: 1, at: 0.5, of: 2 },
      kept = (q) => P.clean({ meshes: {}, o: [{ type: "box", glb: q }] }).o[0].glb;
    assert.equal(kept(glb), undefined, "only models have a file");
    assert.deepEqual(P.cleanGlb(glb).glb, glb);
    for (const bad of [null, 3, { ...glb, f: "../x" }, { ...glb, k: 0 }, { ...glb, c: 1 }]) assert.deepEqual(P.cleanGlb(bad), {});
  }
  // own effects keep their settings, and bad ones are replaced
  {
    const own = (fx) => P.clean({ o: [{ type: "fx", fx: { k: "own", ...fx } }] }).o[0].fx,
      a = own({ m: "ring", d: "soft", t: 0.2, g: -0.5, w: 0.9 });
    assert.deepEqual([a.m, a.d, a.t, a.g, a.w], ["ring", "soft", 0.2, -0.5, 0.9]);
    const b = own({ m: "toString", d: 4, t: 9 });
    assert.deepEqual([b.m, b.d, b.t, b.g], ["burst", "glow", 1, 0]);
  }
  // reordering layers must not move shapes that came without a layer
  P.load(P.clean({ layers: [{ id: 1, n: "A" }, { id: 2, n: "B", off: true }], o: [{ type: "box" }, { type: "box", l: 2 }] }));
  P.S().layers.reverse();
  assert.deepEqual(P.S().o.map((o) => o.l), [1, 2], "a shape has no layer");
  assert.deepEqual(P.canPick().map((o) => o.id), [1], "reordering hides the wrong shapes");
  // a locked layer is seen, but cannot be selected or added to
  P.load(
    P.clean({
      layers: [{ id: 1, n: "A", lock: true }, { id: 2, n: "B", lock: "yes" }],
      lay: 1,
      o: [{ type: "box", l: 1 }, { type: "box", l: 2 }],
    }),
  );
  assert.deepEqual(P.S().layers, [{ id: 1, n: "A", lock: true }, { id: 2, n: "B" }], "the lock is not saved");
  assert.equal(P.inView().length, 2, "a locked shape is hidden");
  assert.deepEqual(P.canPick().map((o) => o.id), [2], "a locked shape can be pressed");
  assert.equal(P.cur().id, 2, "a locked shape is selected");
  assert(!P.canAdd(1), "a shape was added to a locked layer");
  P.S().lay = 2;
  assert(P.canAdd(1));
  // undo back to when the layer of the selected shape was locked
  P.S().layers[1].lock = true;
  P.commit();
  delete P.S().layers[1].lock;
  P.commit();
  P.step(P.un(), P.re());
  assert.equal(P.cur(), undefined, "undo leaves a locked shape selected");
  P.load(scene(1));
  assert.equal(P.layNow().id, 1, "an old scene has no layer");
  const n = [70, 80].map((x) => ({ p: [x, 0, 0] })),
    x = () => n.map((o) => o.p[0]);
  P.drag(n);
  P.put([1, 0, 0]);
  assert.deepEqual(x(), [71, 81], "dragging squashes the group");
  P.put([500, 0, 0]);
  assert.deepEqual(x(), [190, 200], "the edge squashes the group");
}
pageDraws.then(() => {
  if (keep) fs.writeFileSync(KEPT, JSON.stringify(kept, null, 1) + "\n");
  console.log(keep ? "Kept small versions of the pictures." : "Workers draw the same picture as the page.");
});
