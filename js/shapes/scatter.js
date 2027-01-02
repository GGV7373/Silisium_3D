"use strict";
// ---------- scatter: many copies kept as one object ----------
// A shape of type "scat" only saves its settings, in `scat`:
//   of    the shapes to copy, where 0, 0, 0 is the middle of their underside
//   on    the ids of the shapes they stand on, or an empty list for the floor
//   num, size, vary, lean   what the sliders set
//   v     the pattern: the same number always gives the same places
//   along the points of a path they stand along, -1 to 1 across p and s of the scatter, and `wide` how many meters it is
//   not   the ids of shapes they stay away from, such as a road
//   mask  where copies may stand, if that is painted, see brush.js
// spread() works out where the copies stand. The ray tracer and the preview draw the same
// few shapes again for every copy, so thousands of them take little memory.
const MAX_COPIES = 4000,
  CN = 13, // numbers per copy in `at`: x, y, z, size and 9 for the rotation
  MAX_KIT = 300, // shapes in what is copied
  MAX_PATH = 100, // points in a path they stand along
  MASK_N = 48; // squares along each side of the painted mask
const isScat = (o) => o.type == "scat",
  SCAT = () => ({ num: 40, size: 1, vary: 0.5, v: 1, lean: false, on: [], of: [] }),
  // the shapes that scatter o stands on
  onOf = (o, all) => all.filter((q) => o.scat.on.includes(q.id)),
  isPart = (o) => o.type == "part",
  // has no surface of its own, only that of what is copied
  isCopy = (o) => isScat(o) || isPart(o),
  // the shapes inside o, and those in the list a with what is inside them
  insideOf = (o) => (isScat(o) ? o.scat.of : isPart(o) ? OWN[o.part].of : []),
  allIn = (a) => a.flatMap((o) => [o, ...insideOf(o)]),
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
// x and z in the world to -1 to 1 across the area
const areaOn = ({ c, h, ry }, x, z) => {
  const t = (ry * PI) / 180;
  x -= c[0];
  z -= c[2];
  return [(x * C(t) - z * Si(t)) / h[0], (x * Si(t) + z * C(t)) / h[2]];
};
const SPREAD = new Map(); // the layouts used last, by everything they depend on
let spreadN = 0;
const shapeKey = (q) =>
  q.type + (q.mesh || q.part || "") + q.p + "," + q.s + "," + [q.ry, q.rx, q.rz, q.twist, q.curve, q.edge] + (q.land || q.turn ? JSON.stringify(q.land || q.turn) : "");
// Where the copies of scatter o stand among the shapes in `all`:
//   n, at       how many, and CN numbers for each
//   tree        boxes around them, see tree() in prepare.rs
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
    // and those they may not be over or under
    keep = q.not ? all.filter((t) => q.not.includes(t.id) && t.type != "fx" && !isScat(t) && !(t.at && Object.keys(t.at).length > 1)) : [],
    key = [JSON.stringify(q), on.length && !q.along ? "" : [o.p, o.s, o.ry], on.map(shapeKey), others.map(shapeKey), before.map((b) => b.id), keep.map(shapeKey)].join("|");
  let L = SPREAD.get(key);
  if (L) SPREAD.delete(key);
  else L = placeAll(q, A, on, others, before, keep, pathOf(o));
  SPREAD.set(key, L);
  if (SPREAD.size > 24) SPREAD.delete(SPREAD.keys().next().value);
  return L;
}
// the path that the copies of scatter o stand along, in the world
function pathOf(o) {
  const R = rotOf({ ry: o.ry, rx: 0, rz: 0 });
  return (o.scat.along || []).map((p) => turn3(R, p.map((v, k) => v * o.s[k])).map((v, k) => v + o.p[k]));
}
// rust/src/models/scatter.rs finds the places
function placeAll(q, A, on, others, before, keep, path) {
  const solid = q.of.filter((t) => t.type != "fx"),
    kit = roomsOf(solid.length ? solid : q.of),
    num = Math.min(Math.round(q.num), MAX_COPIES),
    // a scene with only the shapes a
    only = (a) => (a.length ? comp({ w: W0({ floor: "none", mount: 0 }), o: a.filter((t) => !isScat(t)) }) : null),
    ground = only(on),
    rest = only(others),
    away = only(keep),
    slot = (k) => (k ? sceneOf(k) : -1),
    v = [q.v, num, q.size, q.vary, q.lean ? 1 : 0, ...A.c, ...A.h, A.ry, A.top, ...kit.flat(), q.wide || 0],
    lists = [v, before.flatMap((b) => b.spots.flat()), q.mask ? un64(q.mask) : new Uint8Array(0), path.flat()],
    [at, s, [n], id, bb, nd] = onPage(() => {
      slot(ground);
      slot(rest);
      const far = slot(away);
      // the first ones may have been forgotten to make room for the last
      return askIn(RS, "scatter", [F64, F64, F64, Int32Array, F64, Int32Array], lists, [slot(ground), slot(rest), far]);
    }),
    spots = Array.from({ length: s.length / 3 }, (_, i) => Array.from(s.subarray(i * 3, i * 3 + 3))),
    // nothing stands there: a flat box, so it can still be selected in the list
    [lo, hi] = spots.length ? [[...bb.slice(0, 3)], [...bb.slice(3, 6)]] : [A.c.map((v, k) => v - A.h[k]), A.c.map((v, k) => v + A.h[k])];
  return { id: ++spreadN, n: spots.length, at, tree: spots.length ? { id, bb, nd } : null, lo, hi, kit, area: A, spots, full: n < num };
}
// rotation A times rotation B
const mulR = (A, B) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((k) => A[r] * B[k] + A[r + 1] * B[3 + k] + A[r + 2] * B[6 + k]));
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
// ---------- own parts: made once, and placed many times ----------
// A shape of type "part" has in `part` the name of one in OWN. That one never changes, so undo only needs the name. `p` is
// the middle of the box around it and `s` half its size, and it always keeps its proportions. All with the same part are
// drawn together, as the copies of a scatter.
// shortcut: one that is no longer used stays until the page is closed. Let it go as in dropMeshes() if that takes much memory
const OWN = {}, // { n: what it is called, h: half its size, of: the shapes, with 0, 0, 0 in the middle }
  LAID = new Map(); // where those of each part were the last time, and the tree around them
function newPart(q) {
  let i = Object.keys(OWN).length;
  while (OWN["w" + i]) i++;
  OWN["w" + i] = q;
  return "w" + i;
}
// how large part o is, where 1 is as it was made, and its place as the CN numbers of a copy
const partSize = (o) => Math.max(...o.s.map((v, k) => v / OWN[o.part].h[k])),
  partPlace = (o) => [...o.p, partSize(o), ...rotOf(o)];
// the copies for the shapes a, which all have the same part, in the same form as spread() gives
function layParts(a) {
  const { part } = a[0],
    at = a.flatMap(partPlace),
    had = LAID.get(part);
  if (had?.at.length == at.length && at.every((v, i) => v == had.at[i])) return had;
  const [id, bb, nd] = askRust("copies", [Int32Array, F64, Int32Array], [at], ...OWN[part].h),
    L = { n: a.length, at: F64.from(at), tree: { id, bb, nd } };
  LAID.set(part, L);
  return L;
}
// the shapes that part o is made of, where they are in the world. People in it stay apart from those in other parts
const partShapes = (o) => OWN[o.part].of.map((q) => ({ ...copy(copyAt({ at: partPlace(o) }, 0, q)), id: o.id, l: o.l, ...(q.g ? { g: o.id * 1e4 + q.g } : {}) }));
// those in the scene, ready to be saved
const usedOwn = () => Object.fromEntries(S.o.filter(isPart).map((o) => [o.part, OWN[o.part]]));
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
  copy(n.flatMap((o) => (isPart(o) ? partShapes(o) : [o]))).map(({ id, l, off, g, at, glb, ...q }) => ({ ...q, id: 0, p: q.p.map((v, k) => v - c[k]) }));
// new ids for the shapes that scatters in `a` stand on and ropes are tied to, where `ids` is a Map from old to new
function remapOn(a, ids) {
  for (const o of a) {
    if (isScat(o)) for (const k of ["on", "not"]) if (o.scat[k]) o.scat[k] = o.scat[k].map((i) => ids.get(i) ?? i);
    if (isRope(o)) for (const e of [o.rope.a, o.rope.b]) if (e.on) e.on = ids.get(e.on) ?? e.on;
  }
  remapHung(a);
}
