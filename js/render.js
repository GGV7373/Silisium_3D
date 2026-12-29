"use strict";
// ---------- render ----------
let pic = null; // canvas with the finished image
function render() {
  if (busy) {
    job++;
    stopCrew();
    busy = false;
    fit();
    ui();
    touch();
    say("Render cancelled.");
    return;
  }
  leave();
  clearTimeout(fine);
  cancelAnimationFrame(fast);
  busy = true;
  fit();
  glc.className = "now off";
  const me = ++job,
    { sharp, scale, aa, deep, cols, dither } = OUT,
    [W, H] = wh().map((v) => (sharp ? v * scale : v)),
    px = sharp ? 1 : scale,
    cen = new Map(),
    im = new ImageData(W, H),
    c = cam(S.cam, W / H),
    t0 = performance.now();
  K = comp(S);
  cv.width = W;
  cv.height = H;
  cx.fillStyle = "#000";
  cx.fillRect(0, 0, W, H);
  overlay();
  ui();
  let y = 0,
    ready = 0;
  const strip = (y0, d) => {
    if (me != job) return;
    im.data.set(d, y0 * W * 4);
    const n = d.length / W / 4;
    ready += n;
    if (ready == H) return finish();
    cx.putImageData(im, 0, 0, 0, y0, W, n);
    cx.fillStyle = "#fff";
    if (!im.data[(y0 + n) * W * 4 + 3]) cx.fillRect(0, y0 + n, W, 1);
    say("Rendering line " + ready + " of " + H);
  };
  const jobData = { G, K: forWorker(K), MD: deep, W, H, c, sharp, aa };
  if (!crewRender(jobData, strip, go)) go();
  // the same on one core, if workers cannot be used
  function go() {
    if (me != job) return;
    const t = performance.now(),
      y0 = y;
    MD = deep;
    while (y < H && performance.now() - t < 24) {
      sharp ? crisp(im, W, H, c, y, cen, aa) : rows(im, W, H, c, y, y + 1, aa);
      y++;
    }
    cx.putImageData(im, 0, 0, 0, y0, W, y - y0);
    if (y < H) {
      cx.fillStyle = "#fff";
      cx.fillRect(0, y, W, 1);
      say("Rendering line " + y + " of " + H);
      setTimeout(go);
      return;
    }
    finish();
  }
  function finish() {
    if (cols) quant(im, cols, dither);
    cx.putImageData(im, 0, 0);
    const z = document.createElement("canvas");
    z.width = W * px;
    z.height = H * px;
    const q = z.getContext("2d");
    q.imageSmoothingEnabled = false;
    q.drawImage(cv, 0, 0, W * px, H * px);
    z.toBlob((b) => {
      pic = z;
      const f = new FileReader();
      f.onload = () => {
        if (me != job) return;
        busy = false;
        shown = true;
        const i = new Image();
        i.id = "res";
        i.alt = "Finished render";
        i.src = f.result;
        view.append(i);
        ui();
        say(
          "Finished in " +
            ((performance.now() - t0) / 1000).toFixed(1) +
            " seconds. " +
            W * px +
            " × " +
            H * px +
            ", " +
            (cols || "all") +
            " colors.",
        );
      };
      f.readAsDataURL(b);
    }, "image/png");
  }
}
function leave() {
  shown = false;
  $("res")?.remove();
  fit();
  ui();
}
function quant(im, n, dither) {
  const d = im.data,
    N = im.width * im.height,
    W = im.width,
    hist = new Map();
  for (let i = 0; i < N; i++) {
    const k =
      ((d[i * 4] >> 3) << 10) |
      ((d[i * 4 + 1] >> 3) << 5) |
      (d[i * 4 + 2] >> 3);
    hist.set(k, (hist.get(k) || 0) + 1);
  }
  const mk = (a) => {
    let lo = [31, 31, 31],
      hi = [0, 0, 0],
      c = 0;
    for (const p of a) {
      c += p[3];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], p[i]);
        hi[i] = Math.max(hi[i], p[i]);
      }
    }
    const e = hi.map((v, i) => v - lo[i]),
      ch = e.indexOf(Math.max(...e));
    return { a, c, ch, s: e[ch] * Math.sqrt(c) };
  };
  const bx = [
    mk([...hist].map(([k, c]) => [k >> 10, (k >> 5) & 31, k & 31, c])),
  ];
  while (bx.length < n) {
    let i = 0;
    bx.forEach((b, j) => {
      if (b.s > bx[i].s) i = j;
    });
    const b = bx[i];
    if (!b.s) break;
    b.a.sort((p, q) => p[b.ch] - q[b.ch]);
    let s = 0,
      j = 0;
    while (j < b.a.length - 1 && s + b.a[j][3] <= b.c / 2) s += b.a[j++][3];
    j = Math.max(1, j);
    bx.splice(i, 1, mk(b.a.slice(0, j)), mk(b.a.slice(j)));
  }
  const pal = bx.map((b) =>
      [0, 1, 2].map((i) =>
        Math.min(
          255,
          (b.a.reduce((s, p) => s + p[i] * p[3], 0) / b.c) * 8.2258,
        ),
      ),
    ),
    cache = new Int16Array(32768).fill(-1),
    er = new Float32Array((W + 2) * 3);
  let nx = new Float32Array((W + 2) * 3),
    cu = er;
  for (let y = 0; y < im.height; y++) {
    nx.fill(0);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        e = (x + 1) * 3,
        v = [0, 1, 2].map((c) => cl(d[i + c] + cu[e + c], 0, 255)),
        k = ((v[0] >> 3) << 10) | ((v[1] >> 3) << 5) | (v[2] >> 3);
      let b = cache[k];
      if (b < 0) {
        let m = 1e9;
        pal.forEach((p, j) => {
          const q =
            (p[0] - v[0]) ** 2 + (p[1] - v[1]) ** 2 * 1.6 + (p[2] - v[2]) ** 2;
          if (q < m) {
            m = q;
            b = j;
          }
        });
        cache[k] = b;
      }
      for (let c = 0; c < 3; c++) {
        const q = pal[b][c],
          f = cl(v[c] - q, -40, 40) / 16;
        d[i + c] = q;
        if (!dither) continue;
        cu[e + 3 + c] += f * 7;
        nx[e - 3 + c] += f * 3;
        nx[e + c] += f * 5;
        nx[e + 3 + c] += f;
      }
    }
    [cu, nx] = [nx, cu];
  }
}
