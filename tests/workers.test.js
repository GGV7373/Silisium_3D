"use strict";
// Checks that the code sent to the workers is complete and draws exactly the same
// pixels as the page itself. Run with: node tests/workers.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const files = ["utils", "worlds", "objects", "effects", "scenes", "mesh", "raytracer", "workers"];
const src = files
  .map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8"))
  .join("\n");
const D = new Function(
  src +
    "\nreturn { TX, FL, FX, MATS, TY, O, W0, CAM, fxObj, addMesh, comp, cam, G, forWorker, workerCode, work, objC };",
)();
// a stand-in for a worker: runs the code in a scope of its own
const worker = new Function(
  "post",
  "let onmessage; const postMessage = post;\n" + D.workerCode() + "\nreturn (d) => onmessage({ data: d });",
);
const mesh = D.addMesh([-1, 0, -1, 1, 0, -1, 0, 2, 0, -1, 0, 1, 1, 0, 1, 0, 2, 0]);
// every pattern, shape and effect, on every floor
const o = [];
Object.keys(D.TX).forEach((t, i) =>
  o.push(D.O("sphere", [i - 5, 0.5, 2], [0.5, 0.5, 0.5], { ...D.MATS.Glass, tex: t, glow: i % 2 ? 0.3 : 0 })),
);
o.find((q) => q.mat.tex == "plain").mat.glass = 0.8;
Object.keys(D.TY)
  .filter((t) => t != "fx")
  .forEach((t, i) => {
    const q = D.O(t, [i * 1.2 - 4, 1.8, 3], [0.5, 0.5, 0.5], "Chrome", 20, 10);
    if (t == "mesh") q.mesh = mesh;
    o.push(q);
  });
for (const k in D.FX) o.push(D.fxObj(k));
const W = 48,
  H = 36,
  c = D.cam(D.CAM({ pitch: 12 }), W / H);
for (const floor in D.FL)
  for (const sharp of [true, false]) {
    const K = D.comp({ w: D.W0({ floor }), o });
    // the picture data normally comes from an <img>, which Node does not have
    K.o.find((q) => q.m.tex == "image").m.img = new Uint8ClampedArray(256 * 256 * 4).map((_, i) => i % 251);
    const job = { G: D.G, K: D.forWorker(K), MD: 3, W, H, c, sharp, aa: 2 },
      whole = D.work({ ...job, K }, 0, H),
      out = new Uint8ClampedArray(W * H * 4);
    const send = worker((m) => out.set(m.d, m.y0 * W * 4));
    send(structuredClone(job));
    for (let y = 0; y < H; y += 10) send({ y0: y, y1: Math.min(H, y + 10) });
    assert(new Set(whole).size > 20, "the picture is empty");
    assert.deepEqual(out, whole, `floor ${floor}, sharp ${sharp}`);
  }
console.log("Workers draw the same picture as the page.");
