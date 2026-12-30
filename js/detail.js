"use strict";
// ---------- simpler models far away, and normal maps ----------
// Moves all corners in the same small box to one place, and drops the triangles that disappear.
// The boxes divide each side in `g` steps. Every corner keeps its own direction and place in
// the picture, so the light and the texture stay as they were.
// P and N have 3 numbers for each corner, and uv 2 if there is any.
function rough(P, N, uv, g) {
  const size = [0, 1, 2].map((k) => {
      let m = 1e-9;
      for (let i = k; i < P.length; i += 3) m = Math.max(m, Math.abs(P[i]));
      return m;
    }),
    n = P.length / 3,
    box = new Map(),
    of = new Int32Array(n),
    sum = [],
    cell = (i, k) => cl(Math.floor((P[i * 3 + k] / size[k] / 2 + 0.5) * g[k]), 0, g[k] - 1);
  for (let i = 0; i < n; i++) {
    const key = (cell(i, 0) * 1024 + cell(i, 1)) * 1024 + cell(i, 2);
    let c = box.get(key);
    if (c === undefined) {
      box.set(key, (c = sum.length / 4));
      sum.push(0, 0, 0, 0);
    }
    of[i] = c;
    for (let k = 0; k < 3; k++) sum[c * 4 + k] += P[i * 3 + k];
    sum[c * 4 + 3]++;
  }
  const p = [],
    q = [],
    t = uv ? [] : null,
    had = new Set();
  for (let i = 0; i < n; i += 3) {
    const c = [of[i], of[i + 1], of[i + 2]];
    if (c[0] == c[1] || c[1] == c[2] || c[0] == c[2]) continue;
    // the same triangle may come from both of two that are close
    const a = Math.min(...c),
      j = c.indexOf(a),
      key = (a * 67108864 + c[(j + 1) % 3] * 8192 + c[(j + 2) % 3]) % 9007199254740991;
    if (!uv && sum.length < 32768 && had.has(key)) continue;
    had.add(key);
    for (let v = 0; v < 3; v++) {
      const s = c[v] * 4;
      for (let k = 0; k < 3; k++) {
        p.push(sum[s + k] / sum[s + 3]);
        q.push(N[(i + v) * 3 + k]);
      }
      if (uv) t.push(uv[(i + v) * 2], uv[(i + v) * 2 + 1]);
    }
  }
  return { P: p, N: q, uv: t };
}
// steps along each side, so the boxes are about as long as they are wide
const stepsOf = (dim, g) => dim.map((d) => cl(Math.round((g * d) / Math.max(...dim)), 2, 1000));
// How many steps model M needs in shape o, so that no corner moves more than `most` pixels when
// it is `far` away. `k` is how many pixels a shape gets that is as wide as it is far away.
const stepsAt = (o, far, k, most) => 2 ** Math.ceil(Math.log2(Math.max((2 * Math.max(...o.s) * k) / Math.max(far, 0.05) / most, 8)));
const FAR_TRI = 2500, // models with fewer triangles than this stay as they are
  LESS = new WeakMap(); // for each model, the simpler ones by number of steps
// Model M with g steps, or M itself if that hardly makes it any smaller. The preview needs no
// `tree` for rays, which is what takes time to make.
function lessOf(M, g, tree) {
  if (M.n < FAR_TRI || M.nm || g > 512) return M;
  let all = LESS.get(M);
  if (!all) LESS.set(M, (all = new Map()));
  let L = all.get(g);
  if (!L) {
    const { P, N, uv } = rough(M.P, M.N, M.uv, stepsOf(M.dim, g));
    L = P.length < 36 || P.length > M.n * 9 * 0.7 ? M : { P, N: Int16Array.from(N), uv: uv && Float32Array.from(uv), dim: M.dim, n: P.length / 9, pic: M.pic };
    all.set(g, L);
  }
  if (!tree || L == M) return L;
  if (!L.tree) {
    const q = Int16Array.from(L.P, (v) => Math.round((v / M.k) * 32767));
    L.tree = meshOf(null, new Uint8Array(q.buffer), M.dim, M.k, L.uv && { ...M.skin, uv: L.uv, pic: M.pic });
    L.tree.N = L.N;
  }
  return L.tree;
}
// The scene K with simpler models where the cameras cs are far away. No corner moves more than
// a third of a pixel, so it cannot be seen, but it takes less memory in every worker. For the
// quick preview, `most` can be larger and there is no need for a tree.
function lighter(K, cs, H, most = 0.33, tree = true) {
  const eyes = cs.flatMap((c) => (c.to ? [c, c.to] : [c])),
    k = H / 2 / Math.min(...eyes.map((c) => c.v)),
    near = (p, r) => Math.min(...eyes.map(({ e }) => Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]))) - r,
    to = (o, far, f = 1) => (o.mesh && o.mesh.n >= FAR_TRI ? { ...o, mesh: lessOf(o.mesh, stepsAt(o, far, k * f, most), tree) } : o);
  return {
    ...K,
    o: K.o.map((o) => to(o, near(o.p, Math.sqrt(o.br)))),
    sets: K.sets.map((Q) => {
      if (!Q.kit.o.some((o) => o.mesh && o.mesh.n >= FAR_TRI)) return Q;
      // the copy that needs the most detail decides
      let best = 1e9,
        f = 1;
      const r = Math.max(...Q.kit.o.map((o) => Math.hypot(...o.p) + Math.sqrt(o.br)));
      for (let i = 0; i < Q.at.length; i += CN) {
        const s = Q.at[i + 3],
          far = Math.max(near(Q.at.subarray(i, i + 3), r * s), 0.05);
        if (far / s < best / f) {
          best = far;
          f = s;
        }
      }
      return { ...Q, kit: { ...Q.kit, o: Q.kit.o.map((o) => to(o, best, f)) } };
    }),
  };
}
// ---------- normal maps ----------
// A picture of which way the surface faced in a finer model. Light and reflections follow it, so
// a simple model looks as if the details were still there. `nm` of a model has:
//   px   4 whole numbers for each pixel: x, y, z from -127 to 127 and 0
//   W, H the size, and `q` the width of the squares it is divided into. Two triangles share each
//   R    how many pixels one side of a triangle gets
// A corner of a triangle is at pixel 0.5, 0.5 of its square, and the others R to the right and
// R up. The second triangle in the square is turned halfway around.
const NM_SIZE = 1024;
function nmGrid(n) {
  const cols = Math.ceil(Math.sqrt(n / 2)),
    q = Math.min(Math.floor(NM_SIZE / cols), 32);
  return { cols, q, R: q - 4, W: cols * q, H: Math.ceil(n / 2 / cols) * q };
}
// where pixel i, j of triangle t is
function nmPixel({ cols, q, W }, t, i, j) {
  const s = t >> 1,
    x = (s % cols) * q + (t & 1 ? q - 1 - i : i),
    y = ((s / cols) | 0) * q + (t & 1 ? q - 1 - j : j);
  return (y * W + x) * 4;
}
// the place in the picture for each corner, for the preview
function nmPlaces({ cols, q, R, W, H }, n) {
  const out = new Float32Array(n * 6);
  for (let t = 0; t < n; t++) {
    const s = t >> 1,
      X = (s % cols) * q,
      Y = ((s / cols) | 0) * q;
    [[0.5, 0.5], [R + 0.5, 0.5], [0.5, R + 0.5]].forEach(([x, y], c) => {
      out[t * 6 + c * 2] = (X + (t & 1 ? q - x : x)) / W;
      out[t * 6 + c * 2 + 1] = (Y + (t & 1 ? q - y : y)) / H;
    });
  }
  return out;
}
// Reads the picture at u, v of triangle t into nx, ny and nz. See meshHit()
function nmRead(m, t, u, v) {
  const { px, cols, q, W, R } = m,
    s = t >> 1,
    x = u * R,
    y = v * R,
    i = x | 0,
    j = y | 0,
    a = x - i,
    b = y - j,
    d = t & 1 ? -1 : 1,
    k = ((((s / cols) | 0) * q + (d < 0 ? q - 1 - j : j)) * W + (s % cols) * q + (d < 0 ? q - 1 - i : i)) * 4,
    X = d * 4,
    Y = d * W * 4,
    c0 = (1 - a) * (1 - b),
    c1 = a * (1 - b),
    c2 = (1 - a) * b,
    c3 = a * b;
  nx = px[k] * c0 + px[k + X] * c1 + px[k + Y] * c2 + px[k + X + Y] * c3;
  ny = px[k + 1] * c0 + px[k + X + 1] * c1 + px[k + Y + 1] * c2 + px[k + X + Y + 1] * c3;
  nz = px[k + 2] * c0 + px[k + X + 2] * c1 + px[k + Y + 2] * c2 + px[k + X + Y + 2] * c3;
}
// Makes a picture for the simple triangles v, 9 numbers each, from the finer model M. Both have
// the size of the shape, where M is `size` large. Returns it, or null if there are too many.
function nmBake(v, M, size) {
  const n = v.length / 9,
    g = nmGrid(n);
  if (g.R < 3) return null;
  const low = meshOf(null, new Uint8Array(Int16Array.from(v, (w) => Math.round((w / 4) * 32767)).buffer), [1, 1, 1], 4);
  return { ...g, px: onPage(() => rustBake(v, low.N, M, size, g), () => jsBake(v, low.N, M, size, g)) };
}
// the pixels, in Rust and without it. N is which way the corners in v face
function rustBake(v, N, M, size, { cols, q, W, H, R }) {
  const model = modelToRust(M);
  toRust(Float64Array.from(v));
  toRust(N);
  const at = RS.normals(model, ...size, cols, q, W, H, R), // before the buffer, which is new when the memory grows
    px = new Int8Array(RS.memory.buffer, at, W * H * 4).slice();
  RS = null; // its memory never shrinks, and the model can be large
  return px;
}
function jsBake(v, N, M, size, g) {
  const px = new Int8Array(g.W * g.H * 4),
    most = Math.max(...size) * 0.12, // how far away the finer surface may be
    ray = (p, d) => {
      const t = meshHit(M, ...p.map((w, k) => w / size[k]), ...d.map((w, k) => w / size[k]), most, false);
      return t < most ? { t, n: unit([nx / size[0], ny / size[1], nz / size[2]]) } : null;
    },
    unit = (a) => {
      const l = hyp(...a) || 1;
      return a.map((w) => w / l);
    };
  for (let t = 0; t < v.length / 9; t++) {
    const o = t * 9;
    for (let j = 0; j <= g.R + 2; j++)
      for (let i = 0; i + j <= g.R + 2; i++) {
        let a = Math.min(i / g.R, 1),
          b = Math.min(j / g.R, 1);
        const over = Math.max(a + b - 1, 0) / 2;
        a = cl(a - over, 0, 1);
        b = cl(b - over, 0, 1 - a);
        const c = 1 - a - b,
          p = [0, 1, 2].map((k) => v[o + k] * c + v[o + 3 + k] * a + v[o + 6 + k] * b),
          m = unit([0, 1, 2].map((k) => N[o + k] * c + N[o + 3 + k] * a + N[o + 6 + k] * b)),
          // the nearest side of the finer model that faces the same way
          [q] = [m, m.map((w) => -w)]
            .map((d) => ray(p.map((w, k) => w - d[k] * most * 1e-3), d))
            .filter((h) => h && h.n[0] * m[0] + h.n[1] * m[1] + h.n[2] * m[2] > 0.1)
            .sort((x, y) => x.t - y.t),
          w = q ? q.n : m,
          at = nmPixel(g, t, i, j);
        for (let k = 0; k < 3; k++) px[at + k] = Math.round(w[k] * 127);
      }
  }
  return px;
}
// The picture for a model whose size is changed by f along each side: slopes change with it
function nmFit(m, f) {
  const px = m.px;
  for (let i = 0; i < px.length; i += 4) {
    const a = [px[i] / f[0], px[i + 1] / f[1], px[i + 2] / f[2]],
      l = Math.hypot(...a);
    if (l) for (let k = 0; k < 3; k++) px[i + k] = Math.round((a[k] / l) * 127);
  }
  return m;
}
// Saved with 2 numbers for each pixel: the directions are folded out on a square
function nmPack({ px }) {
  const out = new Int8Array(px.length / 2);
  for (let i = 0; i < px.length; i += 4) {
    let [x, y, z] = [px[i], px[i + 1], px[i + 2]];
    const l = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (!l) {
      out[i / 2] = out[i / 2 + 1] = -128;
      continue;
    }
    x /= l;
    z /= l;
    if (y < 0) [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
    out[i / 2] = Math.round(x * 127);
    out[i / 2 + 1] = Math.round(z * 127);
  }
  return new Uint8Array(out.buffer);
}
// the opposite, for a model with n triangles; null if the size is wrong
function nmUnpack(u, n) {
  const g = nmGrid(n);
  if (g.R < 3 || u.length != g.W * g.H * 2) return null;
  const s = new Int8Array(u.buffer, u.byteOffset, u.length),
    px = new Int8Array(s.length * 2);
  for (let i = 0; i < s.length; i += 2) {
    if (s[i] == -128) continue;
    let x = s[i] / 127,
      z = s[i + 1] / 127;
    const y = 1 - Math.abs(x) - Math.abs(z);
    if (y < 0) [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
    const l = Math.hypot(x, y, z) / 127;
    px[i * 2] = Math.round(x / l);
    px[i * 2 + 1] = Math.round(y / l);
    px[i * 2 + 2] = Math.round(z / l);
  }
  return { ...g, px };
}
// the same picture for the mirror image of a model, where the last two corners change places
function nmFlip(m, n) {
  const px = new Int8Array(m.px.length);
  for (let t = 0; t < n; t++)
    for (let j = 0; j <= m.R + 2; j++)
      for (let i = 0; i + j <= m.R + 2; i++) {
        const a = nmPixel(m, t, i, j),
          b = nmPixel(m, t, j, i);
        px[a] = -m.px[b];
        px[a + 1] = m.px[b + 1];
        px[a + 2] = m.px[b + 2];
      }
  return { ...m, px };
}
