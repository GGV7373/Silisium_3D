"use strict";
// ---------- scatter: many copies kept as one object ----------
// A shape of type "scat" only saves its settings, in `scat`:
//   of    the shapes to copy, where 0, 0, 0 is the middle of their underside
//   on    the ids of the shapes they stand on, or an empty list for the floor
//   num, size, vary, lean   what the sliders set
//   v     the pattern: the same number always gives the same places
//   mask  where copies may stand, if that is painted, see brush.js
// spread() works out where the copies stand. The ray tracer and the preview draw the same
// few shapes again for every copy, so thousands of them take little memory.
const MAX_COPIES = 4000,
  CN = 13, // numbers per copy in `at`: x, y, z, size and 9 for the rotation
  MAX_KIT = 300, // shapes in what is copied
  MASK_N = 48; // squares along each side of the painted mask
const isScat = (o) => o.type == "scat",
  SCAT = () => ({ num: 40, size: 1, vary: 0.5, v: 1, lean: false, on: [], of: [] }),
  // the shapes that scatter o stands on
  onOf = (o, all) => all.filter((q) => o.scat.on.includes(q.id)),
  // true if it follows other shapes, so it cannot be moved by itself
  pinned = (o, all = S.o) => isScat(o) && onOf(o, all).length > 0;
// the box around shape o in the world, or around several
function roomOf(o) {
  const D = made(o),
    R = rotOf(o),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (let k = 0; k < 3; k++) {
    const r = [0, 1, 2].map((i) => R[k * 3 + i] * o.s[i]);
    if (D)
      for (const p of D.far[0]) {
        const v = r[0] * p[0] + r[1] * p[1] + r[2] * p[2];
        lo[k] = Math.min(lo[k], o.p[k] + v);
        hi[k] = Math.max(hi[k], o.p[k] + v);
      }
    else {
      const e = o.type == "sphere" ? Math.hypot(...r) : Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]);
      lo[k] = o.p[k] - e;
      hi[k] = o.p[k] + e;
    }
  }
  return [lo, hi];
}
const roomsOf = (a) => {
  const b = a.map(roomOf);
  return [
    [0, 1, 2].map((k) => Math.min(...b.map((q) => q[0][k]))),
    [0, 1, 2].map((k) => Math.max(...b.map((q) => q[1][k]))),
  ];
};
// The area that scatter o covers: its middle, half its size, and how it is turned. It turns
// with what the copies stand on, so they keep their places there.
function areaOf(o, on) {
  if (!on.length) return { c: o.p, h: o.s, ry: o.ry, top: o.p[1] };
  const ry = on[0].ry,
    back = copy(on.map(({ at, mat, ...q }) => q)),
    c0 = on[0].p;
  turnBy(back, c0, rotOf({ ry: -ry, rx: 0, rz: 0 }));
  const [lo, hi] = roomsOf(back),
    d = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2 - c0[k]),
    a = (ry * PI) / 180;
  return {
    c: [c0[0] + d[0] * C(a) + d[2] * Si(a), c0[1] + d[1], c0[2] + d[2] * C(a) - d[0] * Si(a)],
    h: [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2),
    ry,
    top: hi[1],
  };
}
// from -1 to 1 across the area to x and z in the world, and back
const areaAt = ({ c, h, ry }, a, b) => {
    const t = (ry * PI) / 180;
    return [c[0] + a * h[0] * C(t) + b * h[2] * Si(t), c[2] + b * h[2] * C(t) - a * h[0] * Si(t)];
  },
  areaOn = ({ c, h, ry }, x, z) => {
    const t = (ry * PI) / 180;
    x -= c[0];
    z -= c[2];
    return [(x * C(t) - z * Si(t)) / h[0], (x * Si(t) + z * C(t)) / h[2]];
  };
// how much of the mask is painted at a, b: 0 to 1
function maskAt(M, a, b) {
  const x = cl(((a + 1) / 2) * MASK_N - 0.5, 0, MASK_N - 1.001),
    y = cl(((b + 1) / 2) * MASK_N - 0.5, 0, MASK_N - 1.001),
    i = x | 0,
    j = y | 0,
    u = x - i,
    v = y - j,
    k = j * MASK_N + i;
  return ((M[k] * (1 - u) + M[k + 1] * u) * (1 - v) + (M[k + MASK_N] * (1 - u) + M[k + MASK_N + 1] * u) * v) / 255;
}
// four random numbers for try i of pattern v, the same every time
function lots(v, i) {
  let s = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(v + 1, 0x85ebca6b);
  return [0, 1, 2, 3, 4].map(() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}
const SPREAD = new Map(); // the layouts used last, by everything they depend on
let spreadN = 0,
  EMPTY; // a scene with nothing in it
const shapeKey = (q) =>
  q.type + (q.mesh || "") + q.p + "," + q.s + "," + [q.ry, q.rx, q.rz, q.twist, q.curve, q.edge] + (q.land || q.turn ? JSON.stringify(q.land || q.turn) : "");
// Where the copies of scatter o stand among the shapes in `all`:
//   n, at       how many, and CN numbers for each
//   tree        boxes around them, see treeOf()
//   lo, hi      the box around them all, and `kit` the one around a single copy
//   area, spots the area, and x, z and radius of each copy
//   full        true if there was no room for more
function spread(o, all = S.o) {
  const q = o.scat,
    on = onOf(o, all).filter((t) => t.type != "fx"),
    A = areaOf(o, on),
    reach = Math.hypot(A.h[0], A.h[2]),
    close = (t, r) => Math.hypot(t.p[0] - A.c[0], t.p[2] - A.c[2]) < reach + r,
    // nothing grows inside other shapes. Those that move in a video would make trees come and go
    others = all.filter(
      (t) =>
        t.type != "fx" &&
        !isScat(t) &&
        !on.includes(t) &&
        (t.type != "mesh" || MESH[t.mesh]) &&
        !(t.at && Object.keys(t.at).length > 1) &&
        close(t, Math.hypot(...t.s) * (t.twist || t.curve || t.land ? 3 : 1)),
    ),
    // copies stay away from those of the scatters before this one
    before = all.slice(0, Math.max(all.indexOf(o), 0)).filter((t) => isScat(t) && !t.off).map((t) => spread(t, all)),
    key = [JSON.stringify(q), on.length ? "" : [o.p, o.s, o.ry], on.map(shapeKey), others.map(shapeKey), before.map((b) => b.id)].join("|");
  let L = SPREAD.get(key);
  if (L) SPREAD.delete(key);
  else L = placeAll(q, A, on, others, before);
  SPREAD.set(key, L);
  if (SPREAD.size > 24) SPREAD.delete(SPREAD.keys().next().value);
  return L;
}
function placeAll(q, A, on, others, before) {
  const solid = q.of.filter((t) => t.type != "fx"),
    kit = roomsOf(solid.length ? solid : q.of),
    wide = Math.max((kit[1][0] - kit[0][0] + kit[1][2] - kit[0][2]) / 4, 0.01) * q.size,
    tall = (kit[1][1] - kit[0][1]) * q.size,
    num = Math.min(Math.round(q.num), MAX_COPIES),
    mask = q.mask && un64(q.mask),
    old = K,
    // a scene with only the shapes a
    only = (a) => (a.length ? { ...(EMPTY ||= comp({ w: W0({ floor: "none" }), o: [] })), ...solids(a) } : null),
    ground = only(on),
    rest = only(others),
    out = [],
    spots = [],
    // the places taken, in squares as wide as the largest copy
    cell = Math.max(wide, ...before.flatMap((b) => b.spots.map((s) => s[2]))) * 2,
    taken = new Map(),
    take = (s) => {
      const k = Math.floor(s[0] / cell) + "," + Math.floor(s[1] / cell);
      taken.has(k) ? taken.get(k).push(s) : taken.set(k, [s]);
    },
    free = (x, z, r) => {
      const X = Math.floor(x / cell),
        Z = Math.floor(z / cell);
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const s of taken.get(X + i + "," + (Z + j)) || []) if (Math.hypot(s[0] - x, s[1] - z) < (s[2] + r) * 0.9) return false;
      return true;
    },
    // the way out of a closed shape goes through its back
    inside = (x, y, z) => findHit(x, y, z, 0, 1, 0) && hy > 0;
  for (const b of before) b.spots.forEach(take);
  let n = 0,
    miss = 0;
  try {
    for (let i = 0; i < num * 40 && n < num && miss < 1500; i++) {
      miss++;
      const [a, b, c, turn, luck] = lots(q.v, i),
        [x, z] = areaAt(A, a * 2 - 1, b * 2 - 1),
        f = (1 - q.vary * 0.8 * c) * q.size,
        r = (wide / q.size) * f;
      if (!free(x, z, r)) continue;
      let y = A.top,
        up = [0, 1, 0];
      if (ground) {
        K = ground;
        if (!findHit(x, y + 1, z, 0, -1, 0)) continue;
        y += 1 - hT;
        up = hy < 0 ? [-hx, -hy, -hz] : [hx, hy, hz];
        if (up[1] < 0.4) continue; // too steep to stand on
      }
      if (rest) {
        K = rest;
        const h = (tall / q.size) * f;
        if ([[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([u, v]) => [0.1, 0.5].some((k) => inside(x + u * r, y + k * h, z + v * r)))) continue;
      }
      miss = 0;
      n++;
      take([x, z, r]);
      // a copy outside the mask still takes its place, so painting never moves the others
      if (mask && maskAt(mask, a * 2 - 1, b * 2 - 1) <= luck * 0.98 + 0.01) continue;
      spots.push([x, z, r]);
      const spin = rotOf({ ry: turn * 360, rx: 0, rz: 0 }),
        // standing straight on a slope: sink a bit, so no side hangs in the air
        sink = q.lean ? 0 : (r * 0.5 * Math.hypot(up[0], up[2])) / up[1];
      out.push(x, y - sink, z, f, ...(q.lean ? mulR(leanTo(up), spin) : spin));
    }
  } finally {
    K = old;
  }
  const at = Float64Array.from(out),
    box = kit[0].map((v, k) => (v + kit[1][k]) / 2),
    half = kit[1].map((v, k) => v - box[k]),
    tree = spots.length
      ? treeOf(
          spots.map((_, i) => {
            const j = i * CN,
              f = at[j + 3],
              R = at.slice(j + 4, j + CN);
            return {
              type: "box",
              R,
              s: half.map((v) => v * f),
              p: [0, 1, 2].map((k) => at[j + k] + f * (R[k * 3] * box[0] + R[k * 3 + 1] * box[1] + R[k * 3 + 2] * box[2])),
            };
          }),
        )
      : null,
    // nothing stands there: a flat box, so it can still be selected in the list
    bb = tree ? [...tree.bb.slice(0, 6)] : [...A.c.map((v, k) => v - A.h[k]), ...A.c.map((v, k) => v + A.h[k])];
  return { id: ++spreadN, n: spots.length, at, tree, lo: bb.slice(0, 3), hi: bb.slice(3), kit, area: A, spots, full: n < num };
}
// rotation A times rotation B
const mulR = (A, B) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((k) => A[r] * B[k] + A[r + 1] * B[3 + k] + A[r + 2] * B[6 + k]));
// the shortest turn from straight up to direction u
function leanTo(u) {
  const a = aimAngles(u, "top");
  return mulR(rotOf(a), rotOf({ ry: -a.ry, rx: 0, rz: 0 }));
}
// shape q of what is copied, as copy i of layout L has it in the world
function copyAt(L, i, q) {
  const j = i * CN,
    f = L.at[j + 3],
    R = Array.from(L.at.slice(j + 4, j + CN)),
    p = q.p.map((v) => v * f);
  return {
    ...q,
    p: [0, 1, 2].map((k) => L.at[j + k] + R[k * 3] * p[0] + R[k * 3 + 1] * p[1] + R[k * 3 + 2] * p[2]),
    s: q.s.map((v) => v * f),
    ...anglesOf(mulR(R, rotOf(q))),
  };
}
// Effects and lamps among the copies, as ordinary shapes.
// ponytail: only in the first 100 copies, since particles are slow to draw
function glowing(o, all) {
  const a = o.scat.of.filter((q) => q.type == "fx" || q.light > 0);
  if (!a.length) return [];
  const L = spread(o, all);
  return Array.from({ length: Math.min(L.n, 100) }, (_, i) => a.map((q) => ({ ...copyAt(L, i, q), id: o.id }))).flat();
}
// what the ray tracer and the preview need to draw scatter o
function setOf(o, all, final) {
  const L = spread(o, all),
    kit = solids(final ? o.scat.of.filter((q) => !(q.unseen && q.light > 0)) : o.scat.of);
  return L.n && kit.o.length ? { id: o.id, n: L.n, at: L.at, tree: L.tree, kit } : null;
}
// a new scatter with copies of the shapes n on the shapes `on`, or on the floor if it is null
function newScat(n, on) {
  const B = bnds(n),
    c = [(B[0][0] + B[1][0]) / 2, B[0][1], (B[0][2] + B[1][2]) / 2],
    A = on && bnds(on),
    r = Math.max(4, (B[1][0] - B[0][0]) * 3),
    o = O("scat", A ? [(A[0][0] + A[1][0]) / 2, 0, (A[0][2] + A[1][2]) / 2] : [c[0], 0, c[2]], A ? A[0].map((v, k) => Math.max((A[1][k] - v) / 2, 0.1)) : [r, 1, r], "Plastic");
  o.scat = { ...SCAT(), of: kitFrom(n, c), on: on ? on.map((q) => q.id) : [] };
  return o;
}
// copies of the shapes n, moved so that c is in the middle, without what belongs to the scene
const kitFrom = (n, c) =>
  copy(n).map(({ id, l, off, g, at, glb, ...q }) => ({ ...q, id: 0, p: q.p.map((v, k) => v - c[k]) }));
// new ids for the shapes that scatters in `a` stand on, where `ids` is a Map from old to new
function remapOn(a, ids) {
  for (const o of a) if (isScat(o)) o.scat.on = o.scat.on.map((i) => ids.get(i) ?? i);
}
