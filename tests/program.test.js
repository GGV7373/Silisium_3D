"use strict";
// Makes a picture and a video with the program, and compares the picture with the one the website
// draws. Run with: node tests/program.test.js [the program, or a command that starts it]
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  zlib = require("zlib"),
  assert = require("assert"),
  { spawnSync } = require("child_process");
const root = path.join(__dirname, ".."),
  [cmd, ...first] = process.argv.length > 2 ? process.argv.slice(2) : [path.join(root, "app/target/release/silisium-3d")],
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "silisium-"));
const D = new Function(
  ["utils", "wasm", "rust", "library", "effects", "scenes", "mesh", "paint", "comp", "land", "melt", "build", "scatter", "body", "people", "figure", "moves", "rig", "clothes", "cut", "detail", , "workers", "film"]
    .map(require("./code.js"))
    .join("\n") + "\nreturn { DEMO, CAM, OUT0, comp, cam, drawHere };",
)();
// the pixels of a PNG file with 8 bits for each color
function png(b) {
  let w, h, n, at = 8;
  const parts = [];
  while (at < b.length) {
    const size = b.readUInt32BE(at),
      kind = b.toString("latin1", at + 4, at + 8),
      d = b.subarray(at + 8, at + 8 + size);
    if (kind == "IHDR") [w, h, n] = [d.readUInt32BE(0), d.readUInt32BE(4), { 2: 3, 6: 4 }[d[9]]];
    if (kind == "IDAT") parts.push(d);
    at += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)),
    px = new Uint8Array(w * h * n),
    row = w * n;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < row; x++) {
      const i = y * row + x,
        l = x < n ? 0 : px[i - n],
        u = y ? px[i - row] : 0,
        c = y && x >= n ? px[i - row - n] : 0,
        p = l + u - c,
        [a, e, f] = [l, u, c].map((v) => Math.abs(p - v)),
        add = [0, l, u, (l + u) >> 1, a <= e && a <= f ? l : e <= f ? u : c][raw[y * (row + 1)]];
      px[i] = raw[y * (row + 1) + 1 + x] + add;
    }
  return { w, h, n, px };
}
const make = (S, OUT, name, how = "--render") => {
  const [scene, out] = ["scene.silisium.json", name].map((f) => path.join(dir, f));
  fs.writeFileSync(scene, JSON.stringify({ silisium: 1, S, OUT }));
  const r = spawnSync(cmd, [...first, how, scene, out], { encoding: "utf8", timeout: 100000 });
  assert.equal(r.status, 0, `the program gave ${r.status ?? r.signal}: ${r.error || r.stderr}`);
  return fs.readFileSync(out);
};
try {
  const S = D.DEMO["Chrome Chess"](),
    plain = { ...D.OUT0, size: "320x240", scale: 1, sharp: true, aa: 2, far: 0, smart: 0, cols: 0, bloom: 0, flare: 0, glint: 0, look: "none", retro: "none", back: "world", type: "image/png" },
    { w, h, n, px } = png(make(S, plain, "a.png")),
    right = D.drawHere({ K: D.comp(S, true), W: 320, H: 240, cs: [D.cam(S.cam, 4 / 3)], MD: +plain.deep, sharp: true, aa: 2 }, 0, 240).data;
  assert.deepEqual([w, h], [320, 240]);
  let off = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) off += Math.abs(px[i * n + c] - right[i * 4 + c]);
  off /= w * h * 3;
  assert(off < 0.1, `the picture is not the one the website draws: ${off}`);
  // a draft is small, and the same as a picture without smooth edges and soft shadows, whatever the settings are
  const quick = png(make({ ...S, w: { ...S.w, soft: 0.6 } }, { ...plain, scale: 3, aa: 4 }, "draft.png", "--draft")),
    rough = D.drawHere({ K: D.comp({ ...S, w: { ...S.w, soft: 0 } }, true), W: 320, H: 240, cs: [D.cam(S.cam, 4 / 3)], MD: +plain.deep, sharp: true, aa: 1 }, 0, 240).data;
  assert.deepEqual([quick.w, quick.h], [320, 240], "the draft is not small");
  let apart = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) apart += Math.abs(quick.px[i * quick.n + c] - rough[i * 4 + c]);
  assert(apart / (w * h * 3) < 0.1, "the draft is not drawn as a draft");
  // a texture that is drawn in the file is there when the picture is made
  const box = { type: "box", p: [0, 1, 0], s: [1, 1, 1], mat: { glow: 1, px: 512, svg: "<svg viewBox='0 0 2 2'><rect width='2' height='2' fill='#ff0000'/></svg>" } },
    red = png(make({ name: "Red", cam: { yaw: 0, pitch: 0, dist: 4, t: [0, 1, 0] }, o: [box] }, plain, "red.png")),
    mid = (120 * 320 + 160) * red.n;
  assert(red.px[mid] > 200 && red.px[mid + 1] < 60, "the texture is not in the picture: " + red.px.subarray(mid, mid + 3));
  // shapes move, so every frame has a scene of its own
  S.cams = [0, 1].map((i) => ({ n: "Camera " + i, ...S.cam, yaw: S.cam.yaw + i * 20 }));
  const o = S.o.at(-1);
  o.at = { 0: { p: o.p }, 1: { p: [o.p[0], o.p[1] + 1, o.p[2]] } };
  // an older scene, with a saved camera for every moment
  // beside it is the start of another video, which was cut off. It is not used, and it is gone when the video is ready
  const about = Buffer.from(JSON.stringify({ print: "another", codec: "vp8", n: 1, sizes: [[3, 1]] })),
    size = Buffer.alloc(4),
    kept = path.join(dir, "a.webm.kept");
  size.writeUInt32LE(about.length);
  fs.writeFileSync(kept, Buffer.concat([size, about, Buffer.from([1, 2, 3]), size, about.subarray(0, 9)]));
  const film = make(S, { ...plain, leg: 1 }, "a.webm");
  assert(film.length > 10000 && film.readUInt32BE(0) == 0x1a45dfa3, "no video");
  assert(!fs.existsSync(kept), "the pictures of a finished video are still there");
  // 12 small pictures of it in one. The camera turns, so those beside each other are not the same
  const sheet = png(make(S, { ...plain, leg: 1 }, "sheet.png", "--sheet")),
    gap = 3,
    cell = (i) => [gap + (i % 4) * (160 + gap), gap + Math.floor(i / 4) * (120 + gap)],
    cellOff = (i, j) => {
      let s = 0;
      const [[a, b], [c, d]] = [cell(i), cell(j)],
        at = (x, y) => sheet.px[(y * sheet.w + x) * sheet.n];
      for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) s += Math.abs(at(a + x, b + y) - at(c + x, d + y));
      return s / 90 / 160;
    };
  assert.deepEqual([sheet.w, sheet.h], [4 * 163 + 3, 3 * 123 + 3]);
  for (let i = 1; i < 12; i++) assert(cellOff(i - 1, i) > 0.5, `pictures ${i - 1} and ${i} of the contact sheet are the same`);
  // one without an animation cannot be made, and the program says so
  const still = path.join(dir, "still.json");
  fs.writeFileSync(still, JSON.stringify({ silisium: 1, S: D.DEMO["Empty Scene"]() }));
  const no = spawnSync(cmd, [...first, "--sheet", still, path.join(dir, "no.png")], { encoding: "utf8", timeout: 100000 });
  assert(no.status == 1 && /no animation/.test(no.stderr), `a contact sheet without an animation gives ${no.status}: ${no.stderr}`);
  // --check tells what is wrong, and only that which must be corrected gives an error
  const checked = (text) => {
    fs.writeFileSync(still, text);
    return spawnSync(cmd, [...first, "--check", still], { encoding: "utf8", timeout: 100000 });
  };
  const ball = { type: "sphere", n: "Ball", p: [0, 3, 0] },
    [up, bad, half] = [JSON.stringify({ S: { w: "Studio", o: [ball] } }), JSON.stringify({ S: { o: [{ ...ball, mat: "Cheese" }] } }), '{ "S": '].map(checked);
  assert(up.status == 0 && /"Ball" at .* floats/.test(up.stdout), `a ball in the air gives ${up.status}: ${up.stdout}${up.stderr}`);
  assert(/A picture: 1 shape and 0 triangles. It takes about .* MB of memory/.test(up.stdout), `no cost: ${up.stdout}`);
  assert(bad.status == 1 && /no material "Cheese"/.test(bad.stdout), `a wrong material gives ${bad.status}: ${bad.stdout}${bad.stderr}`);
  assert(half.status == 1 && /not complete JSON/.test(half.stderr), `half a file gives ${half.status}: ${half.stderr}`);
  console.log(`The program draws the same picture as the website (${off.toFixed(4)} apart) and makes videos.`);
} finally {
  fs.rmSync(dir, { recursive: true });
}
