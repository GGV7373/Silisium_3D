"use strict";
// ---------- building tools: triangles, bend and twist, terrain, scatter ----------
// Every simple shape as triangles: [corners, normals]. The preview draws these.
const TRI = (() => {
  const grid = (nu, nv, fn) => {
      const p = [],
        n = [];
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++)
          for (const [a, b] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
          ]) {
            const [q, m] = fn(((i + a) / nu) * 2 * PI, (j + b) / nv);
            p.push(...q);
            n.push(...m);
          }
      return [p, n];
    },
    cat = (...a) => [a.flatMap((x) => x[0]), a.flatMap((x) => x[1])];
  const cap = (y) => {
      const p = [],
        n = [];
      for (let i = 0; i < 64; i++) {
        for (const a of [null, i, i + 1])
          p.push(
            ...(a === null
              ? [0, y, 0]
              : [C((a / 32) * PI), y, Si((a / 32) * PI)]),
          );
        n.push(0, y, 0, 0, y, 0, 0, y, 0);
      }
      return [p, n];
    },
    poly = (tr) => {
      const p = [],
        n = [];
      for (const [N, ...v] of tr)
        for (let i = 2; i < v.length; i++) {
          p.push(...v[0], ...v[i - 1], ...v[i]);
          n.push(...N, ...N, ...N);
        }
      return [p, n];
    };
  return {
    sphere: grid(64, 32, (a, b) => {
      const q = [Si(b * PI) * C(a), C(b * PI), Si(b * PI) * Si(a)];
      return [q, q];
    }),
    torus: grid(64, 32, (a, b) => {
      b *= 2 * PI;
      const l = 0.72 + 0.28 * C(b);
      return [
        [l * C(a), Si(b), l * Si(a)],
        [C(b) * C(a), Si(b) * 0.28, C(b) * Si(a)],
      ];
    }),
    cyl: cat(
      grid(64, 1, (a, b) => [
        [C(a), b * 2 - 1, Si(a)],
        [C(a), 0, Si(a)],
      ]),
      cap(1),
      cap(-1),
    ),
    cone: cat(
      grid(64, 8, (a, b) => [
        [C(a) * (1 - b), b * 2 - 1, Si(a) * (1 - b)],
        [C(a), 0.5, Si(a)],
      ]),
      cap(-1),
    ),
    box: poly(
      [0, 1, 2].flatMap((k) =>
        [1, -1].map((q) => {
          const N = [0, 0, 0];
          N[k] = q;
          return [
            N,
            ...[
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([a, b]) => {
              const v = [0, 0, 0];
              v[k] = q;
              v[(k + 1) % 3] = a;
              v[(k + 2) % 3] = b;
              return v;
            }),
          ];
        }),
      ),
    ),
    pyr: poly([
      [
        [0, -1, 0],
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
      ...[
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ].map(([a, b]) => [
        [2 * a, 1, 2 * b],
        [a + b, -1, b + a],
        [a - b, -1, b - a],
        [0, 1, 0],
      ]),
    ]),
    octa: poly(
      pl.octa.map((N) => [N, [N[0], 0, 0], [0, N[1], 0], [0, 0, N[2]]]),
    ),
  };
})();
// ---------- shapes that become a model while drawing ----------
const LAND = () => ({ v: 1, n: 3 }); // variation and number of hills
const LAND_N = 48; // squares along each side of the terrain
// hills from -1 to 1 that sink to the floor along the edges; gives the point (i, j)
function landAt({ v, n }) {
  const N = LAND_N,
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
  return (i, j) => [at(i), (H[j * (N + 1) + i] / top) * 2 - 1, at(j)];
}
// a coarser grid for the wireframe
function landLines(land) {
  const p = landAt(land),
    a = Array.from({ length: LAND_N / 2 + 1 }, (_, i) => i * 2),
    b = a.filter((i) => i % 4 == 0);
  return [...b.map((i) => a.map((j) => p(i, j))), ...b.map((j) => a.map((i) => p(i, j)))];
}
// the terrain as triangles, closed underneath
function landTris(land) {
  const N = LAND_N,
    p = landAt(land),
    out = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const a = p(i, j),
        b = p(i + 1, j),
        c = p(i + 1, j + 1),
        d = p(i, j + 1);
      out.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
    const mid = [0, -1, 0];
    out.push(...mid, ...p(i, 0), ...p(i + 1, 0), ...mid, ...p(i + 1, N), ...p(i, N));
    out.push(...mid, ...p(0, i + 1), ...p(0, i), ...mid, ...p(N, i), ...p(N, i + 1));
  }
  return out;
}
// the corners of a shape before it is bent, with every triangle facing out
function baseTris(o) {
  if (o.type == "land") return landTris(o.land || LAND());
  if (o.type == "mesh") return Array.from(MESH[o.mesh].P);
  const [p, n] = TRI[o.type],
    out = [];
  for (let i = 0; i < p.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => p.slice(i + k, i + k + 3)),
      u = b.map((v, k) => v - a[k]),
      w = c.map((v, k) => v - a[k]),
      // the normals of the corners together, since those at a tip may be odd
      d = [0, 1, 2].reduce(
        (s, k) =>
          s +
          (u[(k + 1) % 3] * w[(k + 2) % 3] - u[(k + 2) % 3] * w[(k + 1) % 3]) *
            (n[i + k] + n[i + 3 + k] + n[i + 6 + k]),
        0,
      );
    if (Math.abs(d) > 1e-9) out.push(...a, ...(d > 0 ? b : c), ...(d > 0 ? c : b));
  }
  return out;
}
// Cuts triangles until none is taller than 1/8. An edge is always cut in the middle,
// so two triangles that share it still fit together.
// Each triangle is 3 corners of [x, y, z] or [x, y, z, u, v].
function cutTris(todo) {
  const out = [];
  while (todo.length) {
    const t = todo.pop(),
      h = t.map((a, k) => Math.abs(a[1] - t[(k + 1) % 3][1])),
      k = h.indexOf(Math.max(...h));
    if (h[k] <= 0.1251) {
      out.push(t);
      continue;
    }
    const a = t[k],
      b = t[(k + 1) % 3],
      c = t[(k + 2) % 3],
      m = a.map((v, i) => (v + b[i]) / 2);
    todo.push([a, m, c], [m, b, c]);
  }
  return out;
}
// A function that moves a point of shape o, where the shape goes from -1 to 1. The
// bottom stays in place, and a positive bend goes to the right.
function warp(o, rx, rz) {
  const tw = ((o.twist || 0) * PI) / 180,
    be = ((o.curve || 0) * PI) / 180;
  return ([x, y, z]) => {
    const t = (y + 1) / 2,
      a = tw * t;
    x *= rx;
    z *= rz;
    [x, z] = [x * C(a) + z * Si(a), z * C(a) - x * Si(a)];
    if (be) {
      const r = 2 / be;
      y = (r - x) * Si(be * t) - 1;
      x = r - (r - x) * C(be * t);
    }
    return [x / rx, y, z / rz];
  };
}
const MAX_BEND = 10000; // triangles in a model that can be bent, so the sliders stay quick
const canBend = (o) =>
  o.type != "fx" && (o.type != "mesh" || (!!MESH[o.mesh] && MESH[o.mesh].n <= MAX_BEND));
const isBent = (o) => !!(o.twist || o.curve) && canBend(o);
// ponytail: only the 100 models used last are kept. A scene with more different bent
// shapes than that makes them all again at every change, so raise it if that is slow.
const MADE = new Map();
// The model for terrain and for bent or twisted shapes, or null for all others. It is
// made from the settings each time, so only those are saved.
function made(o) {
  const bent = isBent(o);
  if (!bent && o.type != "land") return null;
  // only the proportions matter, not the size
  const rx = +(o.s[0] / o.s[1]).toPrecision(3),
    rz = +(o.s[2] / o.s[1]).toPrecision(3),
    land = o.type == "land" && (o.land || LAND()),
    key = [o.type, o.mesh, land.v, land.n, bent && o.twist, bent && o.curve, rx, rz].join();
  let D = MADE.get(key);
  if (D) MADE.delete(key);
  else {
    let p = baseTris(o),
      skin = o.type == "mesh" ? MESH[o.mesh].skin : null;
    const dim = [rx, 1, rz];
    if (bent) {
      const f = warp(o, rx, rz),
        corner = (i) => [
          ...p.slice(i * 3, i * 3 + 3),
          ...(skin ? skin.uv.subarray(i * 2, i * 2 + 2) : []),
        ],
        c = cutTris(
          Array.from({ length: p.length / 9 }, (_, t) => [0, 1, 2].map((k) => corner(t * 3 + k))),
        ).flat();
      p = c.flatMap(f);
      if (skin) skin = { pic: skin.pic, uv: Float32Array.from(c.flatMap((v) => v.slice(3))) };
    }
    const k = p.reduce((a, v) => Math.max(a, Math.abs(v)), 0),
      q = Int16Array.from(p, (v) => Math.round((v / k) * 32767)),
      far = [];
    D = meshOf(null, new Uint8Array(q.buffer), dim, k, skin);
    // the outermost points in 26 directions, to find the bounds quickly
    for (let d = 0; d < 27; d++) {
      const e = [(d % 3) - 1, (((d / 3) | 0) % 3) - 1, ((d / 9) | 0) - 1];
      let best = -1e9,
        at = 0;
      for (let i = 0; i < p.length; i += 3) {
        const v = p[i] * dim[0] * e[0] + p[i + 1] * e[1] + p[i + 2] * dim[2] * e[2];
        if (v > best) {
          best = v;
          at = i;
        }
      }
      far.push(p.slice(at, at + 3));
    }
    D.far = [far];
    D.r = 0; // radius compared to half the height
    for (let i = 0; i < p.length; i += 3)
      D.r = Math.max(D.r, Math.hypot(p[i] * dim[0], p[i + 1], p[i + 2] * dim[2]));
  }
  MADE.set(key, D);
  if (MADE.size > 100) MADE.delete(MADE.keys().next().value);
  return D;
}
// ---------- copies ----------
// the shapes n as a list of groups and single shapes
const units = (n) => Object.values(Object.groupBy(n, (o) => (o.g ? "g" + o.g : "o" + o.id)));
// the id of a model that is the mirror image of model k, left to right
function flipMesh(k) {
  const M = MESH[k];
  if (MESH[M.flip]) return M.flip;
  // the last two corners change places too, or the triangles would face inwards
  const swap = (a, size) =>
      a.map((_, i) => {
        const c = Math.floor(i / size) % 3;
        return a[i + (c == 1 ? size : c == 2 ? -size : 0)];
      }),
    ints = (u) => new Int16Array(u.buffer.slice(u.byteOffset, u.byteOffset + (u.byteLength & ~1))),
    q = swap(ints(M.q), 3).map((v, i) => (i % 3 ? v : -v)),
    s = M.skin;
  let i = 1;
  while (MESH["m" + i]) i++;
  meshOf("m" + i, new Uint8Array(q.buffer), M.dim, 1, s && { ...s, t: null, u: new Uint8Array(swap(ints(s.u), 2).buffer), uv: swap(s.uv, 2) });
  MESH["m" + i].flip = k;
  return (M.flip = "m" + i);
}
// Copies of n seen in a mirror that stands at `at` on axis k: 0 sideways, 1 up, 2 depth.
function mirrored(n, k, at) {
  return copy(n).map((o) => {
    const R = rotOf(o),
      // the shape itself is flipped left to right, so its rotation stays a real one
      A = R.map((v, i) => (((i / 3) | 0) == k ? -v : v) * (i % 3 ? 1 : -1));
    // an effect that flies to the right is turned around instead
    if (o.type == "fx" && FX[o.fx.k].aim == "right") for (const i of [0, 2, 3, 5, 6, 8]) A[i] *= -1;
    Object.assign(o, anglesOf(A));
    o.p[k] = 2 * at - o.p[k];
    if (o.twist) o.twist *= -1;
    if (o.curve) o.curve *= -1;
    if (o.mesh) o.mesh = flipMesh(o.mesh);
    return o;
  });
}
// Copies of n in a row or a ring, one list for each. `num` counts the first one too. The
// ring goes away from the viewer, with n in front.
function arranged(n, B, { ring, num, gap, axis, r, turn }) {
  const mid = B[0].map((v, k) => (v + B[1][k]) / 2),
    c = [mid[0], mid[1], mid[2] + r];
  return Array.from({ length: num - 1 }, (_, i) => {
    const k = copy(n),
      a = ((i + 1) * 360) / num;
    if (!ring) for (const o of k) o.p[axis] += (i + 1) * gap;
    else {
      turnBy(k, c, rotOf({ ry: a, rx: 0, rz: 0 }));
      if (!turn) {
        // back to the way it faced, around its own middle
        const m = [c[0] - r * Si((a * PI) / 180), c[1], c[2] - r * C((a * PI) / 180)];
        turnBy(k, m, rotOf({ ry: -a, rx: 0, rz: 0 }));
      }
    }
    return k;
  });
}
// ---------- bullet holes ----------
// a bullet hole where this ray hits a shape, and the id of that shape; null if it misses
function holeAt(ray) {
  if (!hit(...ray) || hI < 0) return null;
  const { id } = K.o[hI],
    r = cl(Math.sqrt(K.b[hI * 4 + 3]) * 0.12, 0.04, 0.3),
    o = fxObj("hole"),
    // out of the surface, on the side that was hit
    side = hx * ray[3] + hy * ray[4] + hz * ray[5] > 0 ? -1 : 1,
    n = [hx * side, hy * side, hz * side];
  o.s = [r, r * 0.17, r];
  o.p = n.map((v, i) => ray[i] + ray[i + 3] * hT + v * o.s[1]);
  Object.assign(o, aimAngles(n, "top"));
  return { id, o };
}
// ---------- scatter ----------
// Spreads copies of the shapes n, with bounds B, over the shapes `on` inside bounds A,
// or over the floor if `on` is null. Copies never stand inside each other or inside
// `others`. Returns a list with the shapes of each copy, fewer than `num` if it is full.
function scatter(n, B, on, A, others, { num, vary, lean }, rand = Math.random) {
  const old = K,
    from = [(B[0][0] + B[1][0]) / 2, B[0][1], (B[0][2] + B[1][2]) / 2],
    wide = (B[1][0] - B[0][0] + B[1][2] - B[0][2]) / 4,
    tall = B[1][1] - B[0][1],
    solid = (a) => ({ fl: "none", ...solids(a) }),
    ground = on && solid(on),
    rest = solid(others),
    out = [],
    spots = [],
    // the way out of a closed shape goes through its back
    inside = (x, y, z) => {
      K = rest;
      return hit(x, y, z, 0, 1, 0) && hy > 0;
    };
  try {
    for (let i = 0; i < num * 40 && out.length < num; i++) {
      const x = A[0][0] + rand() * (A[1][0] - A[0][0]),
        z = A[0][2] + rand() * (A[1][2] - A[0][2]),
        f = 1 - vary * 0.8 * rand(),
        r = wide * f;
      let y = 0,
        up = [0, 1, 0];
      if (ground) {
        K = ground;
        if (!hit(x, A[1][1] + 1, z, 0, -1, 0)) continue;
        y = A[1][1] + 1 - hT;
        up = hy < 0 ? [-hx, -hy, -hz] : [hx, hy, hz];
        if (up[1] < 0.4) continue; // too steep to stand on
      }
      if (spots.some((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z) < (q[3] + r) * 0.9)) continue;
      if (
        [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) =>
          [0.1, 0.5].some((h) => inside(x + a * r, y + h * tall * f, z + b * r)),
        )
      )
        continue;
      spots.push([x, y, z, r]);
      // standing straight on a slope: sink a bit, so no side hangs in the air
      const c = [x, lean ? y : y - (r * 0.5 * Math.hypot(up[0], up[2])) / up[1], z],
        k = copy(n),
        tilt = (a) => rotOf({ ...n[0], rx: 0, rz: 0, ...a });
      for (const o of k) {
        o.p = o.p.map((v, j) => c[j] + (v - from[j]) * f);
        o.s = o.s.map((v) => v * f);
      }
      turnBy(k, c, tilt({ ry: rand() * 360 }));
      if (lean) turnBy(k, c, tilt(aimAngles(up, "top")));
      out.push(k);
    }
  } finally {
    K = old;
  }
  return out;
}
