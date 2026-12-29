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
    "\nreturn { TX, FL, FX, MATS, TY, O, W0, CAM, fxObj, addMesh, comp, cam, G, forWorker, workerCode, work, objC, at: (k, o, d) => { K = k; trace(...o, ...d, 0); return r0 + g0 + b0; } };",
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
o[0].light = 1;
o.find((q) => q.type == "fx").light = 2;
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
console.log("Workers draw the same picture as the page.");
