"use strict";
// Makes pictures with tools/render.js, and compares one with what the page itself draws. Run with:
// node tests/render.test.js. It is skipped if there is no browser
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  assert = require("assert"),
  png = require("./png.js"),
  { spawnSync } = require("child_process");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silisium-")),
  D = new Function(
    ["utils", "wasm", "rust", "library", "effects", "scenes", "mesh", "paint", "comp", "land", "melt", "build", "scatter", "body", "people", "figure", "moves", "rig", "clothes", "cut", "detail", "settings", "workers", "film"]
      .map(require("./code.js"))
      .join("\n") + "\nreturn { DEMO, OUT0, comp, cam, drawHere };",
  )(),
  scene = path.join(dir, "scene.json"),
  run = (S, OUT, name, ...how) => {
    fs.writeFileSync(scene, typeof S == "string" ? S : JSON.stringify({ silisium: 1, S, OUT }));
    const out = path.join(dir, name),
      r = spawnSync(process.execPath, [path.join(__dirname, "../tools/render.js"), ...how, scene, out], { encoding: "utf8", timeout: 60000 });
    return { ...r, file: fs.existsSync(out) ? fs.readFileSync(out) : null };
  };
try {
  const S = D.DEMO["Chrome Chess"](),
    OUT = { ...D.OUT0, size: "320x240", scale: 3, cols: 0, far: 0, smart: 0 },
    a = run({ ...S, w: { ...S.w, soft: 0.6 } }, OUT, "a.png", "--draft");
  if (/^No browser/.test(a.stderr)) console.log("SKIPPED: no browser found, so tools/render.js is not tested.");
  else {
    assert.equal(a.status, 0, `no picture: ${a.error || a.stderr}`);
    const { w, h, n, px } = png(a.file),
      right = D.drawHere({ K: D.comp({ ...S, w: { ...S.w, soft: 0 } }, true), W: 320, H: 240, cs: [D.cam(S.cam, 4 / 3)], MD: OUT.deep, sharp: true, aa: 1 }, 0, 240).data;
    assert.deepEqual([w, h], [320, 240], "the draft is not small");
    let off = 0;
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) off += Math.abs(px[i * n + c] - right[i * 4 + c]);
    off /= w * h * 3;
    assert(off < 0.1, `the picture is not the one the page draws: ${off}`);
    // what is wrong is told, and the rest is drawn. The text in it must not end the script in the page
    const wrong = run({ name: "</script>$&", o: [{ type: "box", n: "</script>", mat: "Cheese" }] }, { ...OUT, scale: 1 }, "b.jpg");
    assert(wrong.status == 0 && /no material "Cheese"/.test(wrong.stderr) && wrong.file.readUInt16BE(0) == 0xffd8, `a wrong material gives ${wrong.status}: ${wrong.stderr}`);
    const still = run(D.DEMO["Empty Scene"](), OUT, "c.png", "--sheet");
    assert(still.status == 1 && /no animation/.test(still.stderr) && !still.file, `a contact sheet without an animation gives ${still.status}: ${still.stderr}`);
    console.log(`tools/render.js draws the same picture as the page (${off.toFixed(4)} apart).`);
  }
  const half = run('{ "S": ', null, "d.png");
  assert(half.status == 1 && /cannot be opened/.test(half.stderr), `half a file gives ${half.status}: ${half.stderr}`);
} finally {
  fs.rmSync(dir, { recursive: true });
}
