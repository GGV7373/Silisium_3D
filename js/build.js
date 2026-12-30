"use strict";
// ---------- building tools: triangles, bend and twist, shapes that are made ----------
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
// the corners of a shape before it is bent, with every triangle facing out
// ---------- shapes that are made from their settings ----------
const EDGE_W = 0.25; // how thick a tube is, or how round the edges of a box are
const MAX_LINE = 24, // points in an outline
  TURN = (k = "vase") => ({ p: copy(OUTLINES[k].p), smooth: true });
// the whole outline of a turned shape, from the middle and back to it
function outline({ p, smooth }) {
  const top = Math.max(...p.map((q) => q[0])),
    // never so thin that nothing is left
    a = top < 0.05 ? p.map(([, y]) => [0.05, y]) : p,
    ys = a.map((q) => q[1]),
    lo = Math.min(...ys),
    hi = Math.max(...ys),
    out = [[0, a[0][1]], a[0]];
  for (let i = 1; i < a.length; i++) {
    const q = [a[i - 2] || a[i - 1], a[i - 1], a[i], a[i + 1] || a[i]];
    for (let k = 1; k < 6 && smooth; k++) {
      // a soft curve through all the points, but never outside them
      const t = k / 6,
        [r, y] = [0, 1].map(
          (c) =>
            (2 * q[1][c] +
              (q[2][c] - q[0][c]) * t +
              (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * t * t +
              (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * t * t * t) /
            2,
        );
      out.push([cl(r, 0, Math.max(top, 0.05)), cl(y, lo, hi)]);
    }
    out.push(a[i]);
  }
  return [...out, [0, a.at(-1)[1]]];
}
// triangles for an outline that is spun around the middle in n steps
function spin(line, n = 64) {
  const area = line.reduce((s, [r, y], i) => s + (i ? line[i - 1][0] * y - r * line[i - 1][1] : 0), 0),
    a = area < 0 ? line.toReversed() : line, // or it would be inside out
    at = (i, [r, y]) => [r * C(((i % n) * 2 * PI) / n), y, r * Si(((i % n) * 2 * PI) / n)],
    out = [];
  for (let j = 1; j < a.length; j++) {
    const [p, q] = [a[j - 1], a[j]];
    if (p[0] == q[0] && p[1] == q[1]) continue;
    for (let i = 0; i < n; i++) {
      if (p[0] > 0) out.push(...at(i, p), ...at(i, q), ...at(i + 1, p));
      if (q[0] > 0) out.push(...at(i, q), ...at(i + 1, q), ...at(i + 1, p));
    }
  }
  return out;
}
// the same outline as lines: rings, and the outline itself on eight sides
const spinLines = (line, rings) => [
  ...rings.filter(([r]) => r > 0).map(([r, y]) => ring(y, r)),
  ...ring(0, 1, 8).slice(1).map(([x, , z]) => line.map(([r, y]) => [r * x, y, r * z])),
];
const tubeLine = (e) => {
    const r = 1 - Math.min(e, 0.98);
    return [[1, -1], [1, 1], [r, 1], [r, -1], [1, -1]];
  },
  domeLine = () => [
    [0, -1],
    ...Array.from({ length: 16 }, (_, i) => [C((i / 32) * PI), Si((i / 32) * PI) * 2 - 1]),
    [0, 1],
  ],
  // half the size of a box, and the radius of its edges, when it is 1 high
  boxEdge = (e, rx, rz) => [[rx, 1, rz], e * Math.min(rx, 1, rz)];
function rboxTris(e, rx, rz) {
  const [d, r] = boxEdge(e, rx, rz),
    // each quarter turn has its own steps, with the flat sides between them
    steps = [0, 1, 2, 3].flatMap((q) => Array.from({ length: 9 }, (_, i) => [((q + i / 8) * PI) / 2, q])),
    at = ([v, q], [u, c]) => {
      const flat = (k, side) => side * (d[k] - r),
        w = Si(v) * r;
      return [
        (flat(0, c == 0 || c == 3 ? 1 : -1) + C(u) * w) / d[0],
        flat(1, q ? -1 : 1) + C(v) * r,
        (flat(2, c < 2 ? 1 : -1) + Si(u) * w) / d[2],
      ];
    },
    down = steps.slice(0, 18),
    out = [],
    quad = (a, b, c, g) => out.push(...a, ...b, ...c, ...a, ...c, ...g);
  for (let j = 1; j < 18; j++)
    steps.forEach((u, i) => {
      const w = steps[(i + 1) % 36];
      quad(at(down[j - 1], u), at(down[j - 1], w), at(down[j], w), at(down[j], u));
    });
  for (const v of [down[0], down[17]]) {
    const c = [0, 9, 18, 27].map((i) => at(v, steps[i]));
    quad(...(v[1] ? c : c.reverse()));
  }
  // the tips have triangles without a size
  return out.length ? dropEmpty(out) : out;
}
function dropEmpty(p) {
  const out = [],
    same = (a, b) => [0, 1, 2].every((k) => Math.abs(p[a + k] - p[b + k]) < 1e-6);
  for (let i = 0; i < p.length; i += 9)
    if (!same(i, i + 3) && !same(i + 3, i + 6) && !same(i, i + 6)) out.push(...p.slice(i, i + 9));
  return out;
}
// the edge of each flat side
function rboxLines(e, rx, rz) {
  const [d, r] = boxEdge(e, rx, rz),
    f = d.map((v) => 1 - r / v);
  return [0, 1, 2].flatMap((k) =>
    [1, -1].map((side) =>
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => {
        const v = [0, 0, 0];
        v[k] = side;
        v[(k + 1) % 3] = a * f[(k + 1) % 3];
        v[(k + 2) % 3] = b * f[(k + 2) % 3];
        return v;
      }),
    ),
  );
}
// For each type: its settings, its triangles and its lines. rx and rz are the width and
// length compared to the height. `smooth` gives the exact way out at a point, if the
// triangles alone would make flat sides look round.
const BUILT = {
  // the parts of a person, see figure.js. The triangles are there already
  flesh: { set: ({ flesh: { key, b, tris, skin, rest } }) => Object.defineProperties({ key, b }, { tris: { value: tris }, skin: { value: skin }, rest: { value: rest } }), tris: (t) => t.tris, lines: () => [] },
  land: { set: (o) => o.land || LAND(), tris: landTris, lines: landLines },
  melt: { set: (o) => o.melt, tris: meltTris, lines: (t) => meltLines(t) },
  tube: { set: (o) => o.edge ?? EDGE_W, tris: (e) => spin(tubeLine(e)), lines: (e) => spinLines(tubeLine(e), tubeLine(e)) },
  dome: { set: () => 0, tris: () => spin(domeLine()), lines: () => spinLines(domeLine(), domeLine().filter((_, i) => i % 5 == 1)) },
  rbox: {
    set: (o) => o.edge ?? EDGE_W,
    tris: rboxTris,
    lines: rboxLines,
    smooth(p, e, rx, rz) {
      const [d, r] = boxEdge(e, rx, rz);
      return p.map((v, k) => v * d[k] - cl(v * d[k], r - d[k], d[k] - r));
    },
  },
  turn: { set: (o) => o.turn || TURN(), tris: (t) => spin(outline(t), 48), lines: (t) => spinLines(outline(t), t.p) },
};
// Makes an outline fill its box again after a change, and gives the shape o the size and
// place that keep it looking the same.
function fitTurn(o) {
  const t = o.turn,
    ys = t.p.map((q) => q[1]),
    r = Math.max(0.05, ...t.p.map((q) => q[0])),
    lo = Math.min(...ys),
    hi = Math.max(...ys),
    mid = (lo + hi) / 2,
    h = Math.max((hi - lo) / 2, 0.05),
    R = rotOf(o);
  t.p = t.p.map(([a, y]) => [a / r, (y - mid) / h]);
  o.p = o.p.map((v, k) => v + R[k * 3 + 1] * mid * o.s[1]);
  o.s = [o.s[0] * r, o.s[1] * h, o.s[2] * r];
}
function baseTris(o, rx, rz) {
  const B = BUILT[o.type];
  if (B) return B.tris(B.set(o), rx, rz);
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
// the outermost of the points p in 26 directions, to find the bounds quickly
function farPoints(p, dim) {
  const far = [];
  for (let d = 0; d < 27; d++) {
    const e = [((d % 3) - 1) * dim[0], (((d / 3) | 0) % 3) - 1, (((d / 9) | 0) - 1) * dim[2]];
    let best = -1e9,
      at = 0;
    for (let i = 0; i < p.length; i += 3) {
      const v = p[i] * e[0] + p[i + 1] * e[1] + p[i + 2] * e[2];
      if (v > best) {
        best = v;
        at = i;
      }
    }
    far.push([p[at], p[at + 1], p[at + 2]]);
  }
  return far;
}
const MAX_BEND = 10000; // triangles in a model that can be bent, so the sliders stay quick
const canBend = (o) =>
  o.type != "fx" && o.type != "scat" && (o.type != "mesh" || (!!MESH[o.mesh] && MESH[o.mesh].n <= MAX_BEND));
const isBent = (o) => !!(o.twist || o.curve) && canBend(o);
// ponytail: only the 200 models used last are kept. A scene with more different bent
// shapes than that makes them all again at every change, so raise it if that is slow.
const MADE = new Map();
// The model for the types in BUILT and for bent or twisted shapes, or null for all others. It is
// made from the settings each time, so only those are saved.
function made(o) {
  const bent = isBent(o),
    B = BUILT[o.type];
  if (!bent && !B) return null;
  // only the proportions matter, not the size
  const rx = +(o.s[0] / o.s[1]).toPrecision(3),
    rz = +(o.s[2] / o.s[1]).toPrecision(3),
    set = B?.set(o),
    key = [o.type, o.mesh, JSON.stringify(set), bent && o.twist, bent && o.curve, rx, rz].join();
  let D = MADE.get(key);
  if (D) MADE.delete(key);
  else if (o.type == "land" && set.k && !bent) {
    D = landModel(set, rx, rz);
    // painting makes a new one all the time, and they are large
    const old = [...MADE].filter(([, q]) => q.H).slice(0, -5);
    for (const [k] of old) MADE.delete(k);
  } else {
    let p = baseTris(o, rx, rz);
    const out = p.N; // which way each corner faces, if that is known already
    let
      skin = o.type == "mesh" ? MESH[o.mesh].skin : set?.skin || null;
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
    let k = 0;
    for (const v of p) k = Math.max(k, Math.abs(v));
    const q = new Int16Array(p.length);
    for (let i = 0; i < p.length; i++) q[i] = Math.round((p[i] / k) * 32767);
    D = meshOf(null, new Uint8Array(q.buffer), dim, k, skin);
    // plain numbers here and below, since there are many corners and a person makes new ones for each pose
    if (out && !bent) {
      const [a, b, c] = dim.map((v, i) => set.b[i] / v);
      for (let i = 0; i < p.length; i += 3) {
        const x = out[i] * a,
          y = out[i + 1] * b,
          z = out[i + 2] * c,
          l = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1);
        D.N[i] = Math.round(x * l);
        D.N[i + 1] = Math.round(y * l);
        D.N[i + 2] = Math.round(z * l);
      }
    }
    if (B?.smooth && !bent)
      for (let i = 0; i < p.length; i += 3) {
        const m = B.smooth(p.slice(i, i + 3), set, rx, rz),
          l = Math.hypot(...m) || 1;
        for (let c = 0; c < 3; c++) D.N[i + c] = Math.round((m[c] / l) * 32767);
      }
    if (set?.rest && !bent) D.rest = set.rest;
    D.far = [farPoints(p, dim)];
    let far = 0;
    for (let i = 0; i < p.length; i += 3) far = Math.max(far, (p[i] * rx) ** 2 + p[i + 1] ** 2 + (p[i + 2] * rz) ** 2);
    D.r = Math.sqrt(far); // radius compared to half the height
  }
  MADE.set(key, D);
  if (MADE.size > 200) MADE.delete(MADE.keys().next().value);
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
    s = M.skin,
    id = freeId();
  meshOf(id, new Uint8Array(q.buffer), M.dim, 1, s && { ...s, t: null, u: new Uint8Array(swap(ints(s.u), 2).buffer), uv: swap(s.uv, 2) });
  if (M.nm) MESH[id].nm = nmFlip(M.nm, M.n);
  MESH[id].flip = k;
  return (M.flip = id);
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
    if (o.limb) {
      // the left arm is the right one now
      const side = (k) => k?.replace(/[lr]$/, (d, i, t) => (t[i - 1] != "." ? d : d == "l" ? "r" : "l"));
      o.limb.k = side(o.limb.k);
      if (o.limb.up) o.limb.up = side(o.limb.up);
      o.limb.j[0] *= -1;
    }
    if (o.melt) o.melt.of = mirrored(o.melt.of, 0, 0);
    delete o.glb; // the file has it the other way around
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
  if (!findHit(...ray) || hI < 0 || hO.copy) return null;
  const { id } = hO,
    r = cl(Math.sqrt(hO.br) * 0.12, 0.04, 0.3),
    o = fxObj("hole"),
    // out of the surface, on the side that was hit
    side = hx * ray[3] + hy * ray[4] + hz * ray[5] > 0 ? -1 : 1,
    n = [hx * side, hy * side, hz * side];
  o.s = [r, r * 0.17, r];
  o.p = n.map((v, i) => ray[i] + ray[i + 3] * hT + v * o.s[1]);
  Object.assign(o, aimAngles(n, "top"));
  return { id, o };
}
