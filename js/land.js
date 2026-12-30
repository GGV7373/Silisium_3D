"use strict";
// ---------- terrain ----------
// A shape of type "land" saves its settings in `land`:
//   k     the kind, a key in LANDS. Terrain from older scenes has none and stays as it was
//   v, n  variation and number of hills
//   r     roughness, 0 to 1
//   h     what is raised and lowered by painting, see brush.js
const LAND = () => ({ v: 1, n: 3 }),
  LAND_N = 48, // squares along each side of terrain from older scenes
  FINE_N = 96, // and of the kinds in LANDS
  H_STEP = 4000; // whole numbers in `h` for the full height of the terrain
// ADD A KIND OF TERRAIN: add one entry to LANDS.
// n:    name in the menu
// tall: height compared to the width, when it is chosen
// mat:  the colors for low ground, slopes and tops, and how high up the last two start
// up:   called with q; gives the height at q.x, q.z, which go from -1 to 1. q.X and q.Z are the
//       same for noise, where one hill is about 1 wide. q.f(x, z, n) is noise from 0 to 1,
//       about 0.5 on average, that follows the Roughness slider. Any height is fine, since the
//       top is moved to 1. Below 0 is under the floor.
// edge: how close to the edges it starts to go down: 4 is early, 24 is late
// flat: true to keep the height as it is
const soft = (t) => ((t = cl(t, 0, 1)), t * t * (3 - 2 * t));
const LANDS = {
  hills: {
    n: "Hills",
    tall: 0.16,
    mat: ["#5f9444", "#7d7464", "#eef2f6", 0.85, 1],
    up: ({ X, Z, f }) => 0.04 + Math.max(f(X, Z, 5) - 0.25, 0),
  },
  mountains: {
    n: "Mountains",
    tall: 0.42,
    mat: ["#55803f", "#77706c", "#f7faff", 0.32, 0.6],
    up({ x, z, X, Z, f, p }) {
      // sharp ridges: noise that is folded in the middle
      let s = 0,
        a = 1,
        t = 0,
        u = X * 0.7,
        w = Z * 0.7;
      for (let i = 0; i < 6; i++) {
        s += a * (1 - Math.abs(2 * noise(u + i * 13, w + i * 7) - 1)) ** 2;
        t += a;
        a *= p * 0.8;
        u *= 2.03;
        w *= 2.03;
      }
      const h = (s / t) ** 2 * (0.25 + 1.3 * f(X * 0.5 + 9, Z * 0.5 + 4, 2)) * (1 - 0.5 * Math.hypot(x, z) ** 2);
      // the tallest ones are held back, or a single peak would make the rest look small
      return 0.03 + 1 - Math.exp(-2.6 * Math.max(h, 0));
    },
  },
  dunes: {
    n: "Dunes",
    tall: 0.12,
    mat: ["#e4bd80", "#c99a5c", "#f6ddb0", 0.95, 0.9],
    up({ X, Z, f, r }) {
      // long waves with a gentle side and a steep side
      const a = X * 1.1 + Z * 0.35 + 1.6 * noise(X * 0.5 + 5, Z * 0.5 + 8),
        t = a - Math.floor(a),
        wave = t < 0.62 ? soft(t / 0.62) : soft((1 - t) / 0.38);
      return 0.15 + wave * (0.3 + 0.7 * noise(X * 0.55 + 9, Z * 0.55 + 3)) + (f(X * 3, Z * 3, 3) - 0.48) * 0.16 * r;
    },
  },
  island: {
    n: "Island",
    tall: 0.2,
    mat: ["#ead3a0", "#5d9447", "#8a8378", 0.1, 0.68],
    say: "Choose Clear water or Water under World, Floor, to put it in the sea.",
    up({ x, z, X, Z, f }) {
      // a flat beach around higher land, and a bottom that goes under the floor
      const d = 0.82 - Math.hypot(x, z) * 1.15 + (f(X * 0.8, Z * 0.8, 4) - 0.48) * 1.1;
      return d < 0 ? Math.max(d * 0.55, -0.3) : d < 0.16 ? d * 0.3 : 0.048 + (d - 0.16) ** 1.3 * (0.35 + 1.1 * f(X * 1.6 + 7, Z * 1.6 + 2, 5));
    },
  },
  canyon: {
    n: "Canyon",
    tall: 0.24,
    mat: ["#c89a66", "#a9502e", "#d98f5c", 0.12, 0.9],
    edge: 24,
    up({ x, z, X, Z, f, r }) {
      // a river bed that winds along, with walls in steps
      const bed = 0.32 * Si(X * 0.95) + 0.5 * (noise(X * 0.9 + 4, Z * 0.05 + 2) - 0.5),
        d = Math.abs(z - bed) - 0.1 + (f(X * 1.4, Z * 1.4, 4) - 0.48) * 0.35,
        t = cl(d / 0.5, 0, 1) * 4,
        s = Math.floor(t);
      return 0.05 + ((s + soft((t - s - 0.5) * 2.6)) / 4) * 0.9 + (f(X * 3 + x, Z * 3, 3) - 0.48) * 0.12 * r;
    },
  },
  flat: {
    n: "Flat with hills",
    tall: 0.14,
    mat: ["#6b9c48", "#7d7464", "#eef2f6", 0.9, 1],
    edge: 12,
    up: ({ X, Z, f }) => 0.12 + Math.max(noise(X * 0.8 + 3, Z * 0.8 + 6) - 0.58, 0) ** 1.2 * 3 * (0.4 + f(X, Z, 4)) + (f(X * 1.5, Z * 1.5, 3) - 0.48) * 0.05,
  },
  plain: {
    n: "Flat, to paint on",
    tall: 0.2,
    mat: ["#6b9c48", "#7d7464", "#f4f8ff", 0.55, 0.9],
    edge: 12,
    flat: true,
    up: ({ X, Z, f, r }) => 0.06 + (f(X, Z, 3) - 0.48) * 0.08 * r,
  },
};
// the surface with grass, rock and snow for kind k
const groundMat = (k) => {
  const [a, b, c, rock, snow] = LANDS[k].mat;
  return { ...fullMat({ tex: "ground", a, b, refl: 0.01, gloss: 0.12 }), c, rock, snow };
};
// The heights of all the points before painting, where 1 is the top
const BASE = new Map();
function landBase({ k, v, n, r = 0.5 }) {
  const key = [k, v, n, r].join();
  let H = BASE.get(key);
  if (H) return H;
  const N = FINE_N,
    { up, edge = 4, flat } = LANDS[k],
    // half as strong for each step is 0.5, as in fbm()
    p = 0.2 + 0.6 * r,
    f = (x, y, n) => {
      let s = 0,
        t = 0,
        a = 1;
      for (let i = 0; i < n; i++) {
        s += a * noise(x + i * 17, y + i * 9);
        t += a;
        x *= 2;
        y *= 2;
        a *= p;
      }
      return (s / t) * 0.97;
    };
  H = new Float64Array((N + 1) ** 2);
  let top = 1e-6;
  for (let j = 0, i = 0; j <= N; j++)
    for (let q = 0; q <= N; q++, i++) {
      const x = (q / N) * 2 - 1,
        z = (j / N) * 2 - 1,
        h = up({ x, z, X: (x + 1) * n + v * 7.3, Z: (z + 1) * n + v * 3.1, f, p, r });
      H[i] = h > 0 ? h * (1 - x ** edge) * (1 - z ** edge) : h;
      top = Math.max(top, H[i]);
    }
  if (!flat) for (let i = 0; i < H.length; i++) H[i] /= top;
  BASE.set(key, H);
  if (BASE.size > 12) BASE.delete(BASE.keys().next().value);
  return H;
}
const paintOf = (land) => (land.h ? new Int16Array(un64(land.h).buffer) : null);
// The heights with what is painted. The border stays down, so the shape is closed. The last
// number is the underside.
function landHeights(land) {
  const B = landBase(land),
    N = FINE_N,
    p = paintOf(land),
    H = new Float64Array(B.length + 1),
    least = B.reduce((a, b) => Math.min(a, b), 0),
    low = least < 0 ? least - 0.03 : 0;
  for (let j = 0, i = 0; j <= N; j++)
    for (let q = 0; q <= N; q++, i++) {
      const x = (q / N) * 2 - 1,
        z = (j / N) * 2 - 1;
      if (!q || !j || q == N || j == N) H[i] = low;
      else H[i] = p ? Math.max(B[i] + (p[i] / H_STEP) * (1 - x ** 12) * (1 - z ** 12), Math.min(B[i], 0.003)) : B[i];
    }
  H[B.length] = low;
  return H;
}
// the height at x, z, from -1 to 1 like the points of the model
function landY(H, x, z) {
  const N = FINE_N,
    u = cl(((x + 1) / 2) * N, 0, N - 1e-6),
    v = cl(((z + 1) / 2) * N, 0, N - 1e-6),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * (N + 1) + i;
  return ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N + 1] * (1 - a) + H[k + N + 2] * a) * b) * 2 - 1;
}
// Which points each triangle has, and the tree over the triangles. They are the same for all
// terrain, so only the boxes have to be found again when it changes.
let topo = null;
function landTopo() {
  if (topo) return topo;
  const N = FINE_N,
    mid = (N + 1) ** 2,
    V = [],
    at = (i, j) => j * (N + 1) + i;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) V.push(at(i, j), at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1));
  for (let i = 0; i < N; i++) {
    V.push(mid, at(i, 0), at(i + 1, 0), mid, at(i + 1, N), at(i, N));
    V.push(mid, at(0, i + 1), at(0, i), mid, at(N, i), at(N, i + 1));
  }
  const id = [],
    nd = [],
    node = (ax, kids) => {
      const me = nd.length;
      nd.push(0, 0, -1 - ax);
      kids[0]();
      nd[me] = nd.length / 3;
      kids[1]();
    },
    leaf = (a) => {
      nd.push(0, id.length, a.length);
      id.push(...a);
    },
    land = (i0, i1, j0, j1) => {
      const w = i1 - i0,
        h = j1 - j0;
      if (w * h < 3) {
        const a = [];
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) a.push((j * N + i) * 2, (j * N + i) * 2 + 1);
        return leaf(a);
      }
      const c = w >= h ? (i0 + i1) >> 1 : (j0 + j1) >> 1;
      if (w >= h) node(0, [() => land(i0, c, j0, j1), () => land(c, i1, j0, j1)]);
      else node(2, [() => land(i0, i1, j0, c), () => land(i0, i1, c, j1)]);
    },
    under = (a, b) => {
      if (b - a < 5) return leaf(Array.from({ length: b - a }, (_, i) => a + i));
      const c = (a + b) >> 1;
      node(0, [() => under(a, c), () => under(c, b)]);
    };
  node(1, [() => under(2 * N * N, V.length / 3), () => land(0, N, 0, N)]);
  return (topo = { V: Int32Array.from(V), id2: Int32Array.from(id), nd: Int32Array.from(nd) });
}
// The terrain as a model like the ones from meshOf(), but much quicker to make.
function landModel(land, rx, rz) {
  const { V, id2, nd } = landTopo(),
    N = FINE_N,
    H = landHeights(land),
    n = V.length / 3,
    M = (N + 1) ** 2,
    pts = new Float32Array((M + 1) * 3),
    up = new Int16Array(M * 3);
  let k = 1,
    r = 0;
  for (let j = 0, i = 0; j <= N; j++)
    for (let q = 0; q <= N; q++, i++) {
      const y = H[i] * 2 - 1,
        x = (q / N) * 2 - 1,
        z = (j / N) * 2 - 1,
        // how steep it is, from the points beside it
        a = ((H[i - (q ? 1 : 0)] - H[i + (q < N ? 1 : 0)]) * N) / (q && q < N ? 2 : 1) / rx,
        b = ((H[i - (j ? N + 1 : 0)] - H[i + (j < N ? N + 1 : 0)]) * N) / (j && j < N ? 2 : 1) / rz,
        l = 32767 / Math.hypot(a, 1, b);
      pts[i * 3] = x;
      pts[i * 3 + 1] = y;
      pts[i * 3 + 2] = z;
      up[i * 3] = a * l;
      up[i * 3 + 1] = l;
      up[i * 3 + 2] = b * l;
      k = Math.max(k, Math.abs(y));
      r = Math.max(r, Math.hypot(x * rx, y, z * rz));
    }
  pts[M * 3 + 1] = H[M] * 2 - 1;
  const P = new Float32Array(n * 9),
    I = new Int16Array(n * 9),
    F = new Int16Array(n * 9),
    z = 32767 / k;
  for (let c = 0; c < V.length; c++) {
    const v = V[c] * 3,
      o = c * 3,
      top = c < N * N * 6;
    for (let a = 0; a < 3; a++) {
      I[o + a] = Math.round(pts[v + a] * z);
      P[o + a] = I[o + a] / z;
      F[o + a] = top ? up[v + a] : a == 1 ? -32767 : 0;
    }
  }
  const bb = new Float32Array(nd.length * 2);
  for (let t = nd.length / 3 - 1; t >= 0; t--) {
    const b = t * 6,
      c = nd[t * 3 + 2];
    if (c < 0) {
      const p = b + 6,
        q = nd[t * 3] * 6;
      for (let a = 0; a < 3; a++) {
        bb[b + a] = Math.min(bb[p + a], bb[q + a]);
        bb[b + 3 + a] = Math.max(bb[p + 3 + a], bb[q + 3 + a]);
      }
      continue;
    }
    for (let a = 0; a < 3; a++) {
      let lo = 9,
        hi = -9;
      for (let i = nd[t * 3 + 1], e = i + c; i < e; i++)
        for (let v = 0; v < 9; v += 3) {
          const w = P[id2[i] * 9 + v + a];
          if (w < lo) lo = w;
          if (w > hi) hi = w;
        }
      bb[b + a] = lo - 1e-5;
      bb[b + 3 + a] = hi + 1e-5;
    }
  }
  return { dim: [rx, 1, rz], n, k, I, P, N: F, L: [], id2, bb, nd, skin: null, far: [farPoints(pts, [rx, 1, rz])], r, H };
}
// ---------- the same as a plain list of triangles, for shapes that are bent or cut ----------
// hills from -1 to 1 that sink to the floor along the edges; gives the point (i, j) and how
// many there are along each side
function landAt(land) {
  if (land.k) {
    const H = landHeights(land);
    return { N: LAND_N, p: (i, j) => [(i / LAND_N) * 2 - 1, H[j * 2 * (FINE_N + 1) + i * 2] * 2 - 1, (j / LAND_N) * 2 - 1], low: H.at(-1) * 2 - 1 };
  }
  const { v, n } = land,
    N = LAND_N,
    at = (i) => (i / N) * 2 - 1,
    H = Array.from({ length: (N + 1) ** 2 }, (_, k) => {
      const x = at(k % (N + 1)),
        z = at((k / (N + 1)) | 0);
      return (
        (0.04 + Math.max(fbm((x + 1) * n + v * 7.3, (z + 1) * n + v * 3.1, 5) - 0.25, 0)) *
        (1 - x ** 4) *
        (1 - z ** 4)
      );
    }),
    top = H.reduce((a, b) => Math.max(a, b));
  return { N, p: (i, j) => [at(i), (H[j * (N + 1) + i] / top) * 2 - 1, at(j)], low: -1 };
}
// a coarser grid for the wireframe
function landLines(land) {
  const { N, p } = landAt(land),
    a = Array.from({ length: N / 2 + 1 }, (_, i) => i * 2),
    b = a.filter((i) => i % 4 == 0);
  return [...b.map((i) => a.map((j) => p(i, j))), ...b.map((j) => a.map((i) => p(i, j)))];
}
// the terrain as triangles, closed underneath
function landTris(land) {
  const { N, p, low } = landAt(land),
    out = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const a = p(i, j),
        b = p(i + 1, j),
        c = p(i + 1, j + 1),
        d = p(i, j + 1);
      out.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
    const mid = [0, low, 0];
    out.push(...mid, ...p(i, 0), ...p(i + 1, 0), ...mid, ...p(i + 1, N), ...p(i, N));
    out.push(...mid, ...p(0, i + 1), ...p(0, i), ...mid, ...p(N, i), ...p(N, i + 1));
  }
  return out;
}
