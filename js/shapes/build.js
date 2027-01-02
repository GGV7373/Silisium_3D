"use strict";
// ---------- building tools: triangles, bend and twist, shapes that are made ----------
// rust/src/models/shapes.rs works out the triangles.
// Every simple shape: its corners, which way they face, and the corners again with every triangle facing out
const SIMPLE = ["sphere", "torus", "cyl", "cone", "box", "pyr", "octa"],
  READY = {},
  simple = (type) => (READY[type] ||= askRust("simple", [F64, F64, F64], [type])),
  baseTris = (o) => simple(o.type)[2];
// ---------- shapes that are made from their settings ----------
const EDGE_W = 0.25; // how thick a tube is, or how round the edges of a box are
const MAX_LINE = 24, // points in an outline
  TURN = (k = "vase") => ({ p: copy(OUTLINES[k].p), smooth: true });
// The outline of a shape that is spun around the middle: a turned one, a tube or a half ball
function outlineOf(type, set) {
  const [a] = askRust("outline", [F64], [type, BUILT[type].numbers(set)]);
  return Array.from({ length: a.length / 2 }, (_, i) => [a[i * 2], a[i * 2 + 1]]);
}
const outline = (turn) => outlineOf("turn", turn);
// For each type: its settings, and those as numbers for Asked in shapes.rs. `tris` gives the triangles and which way
// the corners face, if Rust cannot make them from the settings.
const BUILT = {
  land: { set: (o) => o.land || LAND(), numbers: (t) => [t.v, t.n, t.r ?? 0.5, t.slope || 0] },
  melt: { set: (o) => o.melt, numbers: (t) => t.b, tris: meltTris },
  tube: { set: (o) => o.edge ?? EDGE_W, numbers: (e) => [e] },
  dome: { set: () => 0, numbers: () => [] },
  rbox: { set: (o) => o.edge ?? EDGE_W, numbers: (e) => [e] },
  turn: { set: (o) => o.turn || TURN(), numbers: (t) => [t.smooth ? 1 : 0, ...t.p.flat()] },
  rope: { set: (o) => ropeSet(o), numbers: (t) => [t.r, t.lay ? 1 : 0, ...t.l] },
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
// Asks rust/src/models/shapes.rs about shape o. rx and rz are its width and length compared to its height
function askShape(name, kinds, o, rx, rz, tris, out, uv, ...more) {
  const B = BUILT[o.type],
    set = B?.set(o),
    bent = isBent(o),
    paint = o.type == "land" && set.k ? paintOf(set) : null;
  return askRust(
    name,
    kinds,
    [o.type == "land" ? "land " + (set.k || "") : o.type, B ? B.numbers(set) : [], tris || [], out || [], uv || [], paint || new Int16Array(0), ...more],
    rx,
    rz,
    (bent && o.twist) || 0,
    (bent && o.curve) || 0,
  );
}
// What it gives for a shape as a model: the lists in MESH_LISTS, the corners as whole numbers, their places in a
// picture, the outermost corners, what 32767 is and the radius compared to half the height
const SHAPE_LISTS = [...MESH_LISTS, Int16Array, Float32Array, F64, F64];
function shapeFrom([P, N, id2, bb, nd, edges, I, uv, far, [k, r]], dim, skin = null) {
  if (uv.length) skin = { pic: skin.pic, uv };
  const at = Array.from({ length: far.length / 3 }, (_, i) => Array.from(far.subarray(i * 3, i * 3 + 3)));
  return { dim, n: I.length / 9, k, I, P, N, L: [], id2, bb, nd, edges, skin, uv: skin?.uv, pic: skin?.pic, far: [at], r };
}
// The lines of shape o, from `own` if Rust cannot make them from the settings
function shapeLines(o, own) {
  const [many, p] = askShape("lines", [F64, F64], o, o.s[0] / o.s[1], o.s[2] / o.s[1], own.flat(2), null, null, own.map((l) => l.length));
  let at = 0;
  return Array.from(many, (n) => Array.from({ length: n }, () => [p[at++], p[at++], p[at++]]));
}
const MAX_BEND = 10000; // triangles in a model that can be bent, so the sliders stay quick
const canBend = (o) =>
  o.type != "fx" && !isCopy(o) && o.type != "rope" && (o.type != "mesh" || (!!MESH[o.mesh] && MESH[o.mesh].n <= MAX_BEND));
const isBent = (o) => !!(o.twist || o.curve) && canBend(o);
// ponytail: only the 200 models used last are kept. A scene with more different bent
// shapes than that makes them all again at every change, so raise it if that is slow.
const MADE = new Map();
// The model for the types in BUILT and for bent or twisted shapes, or null for all others. It is
// made from the settings each time, so only those are saved.
function made(o) {
  // the parts of a person are models already, see figure.js
  if (o.flesh) return o.flesh;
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
    const M = o.type == "mesh" ? MESH[o.mesh] : null,
      skin = M ? M.skin : null,
      [tris, out] = M ? [F64.from(M.P)] : B?.tris?.(set) || [];
    const lists = askShape("shape", [...SHAPE_LISTS, Int32Array], o, rx, rz, tris, out, bent && skin ? F64.from(skin.uv) : null);
    D = shapeFrom(lists, [rx, 1, rz], skin);
    D.from = lists.at(-1);
    if (M) D.L = edgeLines(D.P, D.edges);
  }
  MADE.set(key, D);
  if (MADE.size > 200) MADE.delete(MADE.keys().next().value);
  return D;
}
// ---------- surfaces ----------
// A model can have faces with surfaces of their own. The faces know their number: 0 is `mat`, and 1 is the first in `mats`
const SURFACES = new WeakMap(); // the numbers of each face, by the list of faces
function surfacesIn(faces) {
  let a = SURFACES.get(faces);
  if (!a) SURFACES.set(faces, (a = askRust("face_surfaces", [Int32Array], [faces])[0]));
  return a;
}
const matAt = (o, m) => (m && o.mats?.[m - 1]) || o.mat;
// the numbers that shape o uses, or null if all of it is the same
function surfacesOn(o) {
  const q = o.type == "mesh" && o.mats && MESH[o.mesh]?.faces,
    a = q && new Set(surfacesIn(q));
  return a && (a.size > 1 || !a.has(0)) ? [...a].sort((a, b) => a - b) : null;
}
// the parts of a model, by number. They go away with the model
const SPLIT = new WeakMap();
// Shape o as the shapes that draw it, one for each surface
function surfacesOf(o) {
  const all = surfacesOn(o),
    M = all && MESH[o.mesh],
    D = all && (made(o) || M);
  if (!all) return [o];
  if (!SPLIT.has(D)) SPLIT.set(D, new Map());
  const parts = SPLIT.get(D);
  return all.map((m) => {
    let flesh = parts.get(m);
    if (!flesh) {
      const lists = askRust("face_part", [...MESH_LISTS, Int16Array, Float32Array], [D.I, D.N, D.uv || new Float32Array(0), M.faces, D.from || new Int32Array(0)], m, D.k, ...D.dim),
        [P, N, id2, bb, nd, edges, I, uv] = lists;
      flesh = { dim: D.dim, n: I.length / 9, k: D.k, I, P, N, L: [], id2, bb, nd, edges, skin: null, uv: D.uv && uv, pic: D.pic, r: D.r };
      parts.set(m, flesh);
    }
    // how far it reaches, as comp.rs counts it
    const r = flesh.r || Math.hypot(...o.s) / o.s[1];
    return { ...o, type: "flesh", flesh: r == flesh.r ? flesh : Object.assign(flesh, { r }), mat: matAt(o, m) };
  });
}
// ---------- copies ----------
// the shapes n as a list of groups and single shapes
const units = (n) => Object.values(Object.groupBy(n, (o) => (o.g ? "g" + o.g : "o" + o.id)));
// the id of a model that is the mirror image of model k, left to right
function flipMesh(k) {
  const M = MESH[k];
  if (MESH[M.flip]) return M.flip;
  const s = M.skin,
    id = freeId(),
    ints = (u) => new Int16Array(u.buffer, 0, u.byteLength >> 1),
    lists = askRust("flip", [...MESH_LISTS, Int16Array, Int16Array], [M.I, s ? ints(s.u) : new Int16Array(0)], ...M.dim),
    [I, u] = lists.slice(6);
  keepMesh(id, lists, I, M.dim, s && { ...s, t: null, ...uvOf(new Uint8Array(u.buffer), s.k) });
  if (M.nm) MESH[id].nm = nmFlip(M.nm, M.n);
  if (M.faces) [MESH[id].faces] = askRust("face_flip", [Uint32Array], [M.faces]);
  lightFaces(MESH[id]);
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
    if (o.rope) {
      if (o.rope.line) o.rope.line = o.rope.line.map((v, i) => (i % 3 ? v : -v));
      for (const e of [o.rope.a, o.rope.b]) if (e.on && !n.some((q) => q.id == e.on && q.type == "rope")) e.at[0] *= -1;
    }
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
