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
    { sharp, scale, aa, deep, cols, dither, bloom } = OUT,
    [W, H] = wh().map((v) => (sharp ? v * scale : v)),
    px = sharp ? 1 : scale,
    cen = new Map(),
    im = new ImageData(W, H),
    hot = (im.hot = new Uint8Array(W * H)),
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
  const strip = (y0, d, h) => {
    if (me != job) return;
    im.data.set(d, y0 * W * 4);
    hot.set(h, y0 * W);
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
    if (bloom) addBloom(im, hot, bloom);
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
// Averages of 2r + 1 values along each line. The result is turned on its side, so
// running it twice blurs both ways.
function blurLines(a, w, h, r) {
  const o = new Float32Array(a.length),
    n = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++)
    for (let c = 0; c < 3; c++) {
      const at = (x) => (x < 0 || x >= w ? 0 : a[(y * w + x) * 3 + c]);
      let s = 0;
      for (let x = 0; x < r; x++) s += at(x);
      for (let x = 0; x < w; x++) {
        s += at(x + r) - at(x - r - 1);
        o[(x * h + y) * 3 + c] = s * n;
      }
    }
  return o;
}
// Soft halo around the pixels marked in `hot`, worked out in a small copy of the
// picture so it looks the same and stays quick at every size.
function addBloom(im, hot, power) {
  const { width: W, height: H, data: d } = im,
    s = Math.max(1, Math.round(Math.max(W, H) / 320)),
    w = Math.ceil(W / s),
    h = Math.ceil(H / s);
  let a = new Float32Array(w * h * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const q = hot[y * W + x] / (65025 * s * s);
      if (!q) continue;
      const i = (y * W + x) * 4,
        k = (((y / s) | 0) * w + ((x / s) | 0)) * 3;
      for (let c = 0; c < 3; c++) a[k + c] += d[i + c] * q;
    }
  const blur = (r) => {
    for (let i = 0; i < 3; i++) a = blurLines(blurLines(a, w, h, r), h, w, r);
    return a;
  };
  // a tight halo and a wide one
  const near = blur(2),
    wide = blur(8),
    sum = near.map((v, i) => (v * 0.6 + wide[i] * 0.9) * power);
  for (let y = 0; y < H; y++) {
    const v = cl((y + 0.5) / s - 0.5, 0, h - 1),
      j = v | 0,
      fy = v - j,
      j1 = Math.min(j + 1, h - 1);
    for (let x = 0; x < W; x++) {
      const u = cl((x + 0.5) / s - 0.5, 0, w - 1),
        i = u | 0,
        fx = u - i,
        i1 = Math.min(i + 1, w - 1),
        k = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const g =
          (sum[(j * w + i) * 3 + c] * (1 - fx) + sum[(j * w + i1) * 3 + c] * fx) * (1 - fy) +
          (sum[(j1 * w + i) * 3 + c] * (1 - fx) + sum[(j1 * w + i1) * 3 + c] * fx) * fy;
        d[k + c] = 255 - (255 - d[k + c]) * (1 - Math.min(g, 1));
      }
    }
  }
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
