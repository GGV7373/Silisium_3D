"use strict";
// ---------- cutting shapes with each other, and models with fewer triangles ----------
const MAX_CUT = 30000; // triangles in both shapes together
// The triangles v (x, y, z of each corner) replace those of shape o. They are sized, but
// not turned or moved yet. The model is placed so everything stays where it is.
function wearTris(o, v, uv, src) {
  const id = addMesh(v, uv, src),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < v.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], v[i]);
    hi[i % 3] = Math.max(hi[i % 3], v[i]);
  }
  const R = rotOf(o),
    m = Math.max(...hi.map((h, i) => h - lo[i])) / 2 || 1,
    c = lo.map((l, i) => (l + hi[i]) / 2);
  o.p = o.p.map((p, i) => p + R[i * 3] * c[0] + R[i * 3 + 1] * c[1] + R[i * 3 + 2] * c[2]);
  o.s = MESH[id].dim.map((d) => d * m);
  o.mesh = id;
}
// The corners of shape o as 5 numbers each, seen from the place and turn of shape `eye`: x, y, z and the place in its picture
function cornersOf(o, eye) {
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    P = D ? D.P : baseTris(o),
    uv = o.type == "mesh" && D.uv,
    E = flip3(rotOf(eye)),
    M = mul3(E, rotOf(o)),
    at = turn3(E, o.p.map((v, i) => v - eye.p[i])),
    out = [];
  for (let i = 0; i < P.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => P[i + k] * o.s[k]);
    for (let k = 0; k < 3; k++) out.push(at[k] + M[k * 3] * x + M[k * 3 + 1] * y + M[k * 3 + 2] * z);
    out.push(uv ? uv[(i / 3) * 2] : 0, uv ? uv[(i / 3) * 2 + 1] : 0);
  }
  return out;
}
// Shape o with holes where the shapes in `by` are. Gives a new shape, null if nothing is
// left, or o itself if they do not meet.
function cutShape(o, by) {
  const all = [o, ...by].map((q) => cornersOf(q, o)),
    uv = o.type == "mesh" && MESH[o.mesh].uv,
    lists = [all.flat(), all.map((a) => a.length / 15)].map((a) => Float64Array.from(a)),
    [v, at, [done, many]] = askRust("cut", [Float64Array, Float64Array, Float64Array], lists, MAX_CUT);
  if (many) throw Error("There are too many triangles to cut, " + many.toLocaleString("en") + ". The limit is " + MAX_CUT.toLocaleString("en") + ", so simplify the model first.");
  if (!done) return o;
  if (!v.length) return null;
  const k = copy(o);
  for (const s of ["twist", "curve", "edge", "turn", "melt", "land", "at", "glb"]) delete k[s];
  if (k.type != "mesh") k.n = TY[k.type];
  k.type = "mesh";
  wearTris(k, v, uv ? at : null, uv ? MESH[o.mesh].pic.src : null);
  return k;
}
// Cuts the first of the selected shapes or groups with the others, which disappear.
function cutSelected() {
  const [first, ...rest] = units(selO()).sort((a, b) => b.includes(cur()) - a.includes(cur())),
    by = rest.flat();
  if (busy) return;
  if ([...first, ...by].some((o) => o.type == "fx" || isScat(o))) return say("Effects and scattered copies cannot cut or be cut.");
  let n = 0;
  try {
    const to = new Map();
    for (const o of first) {
      const k = cutShape(o, by);
      if (k != o) n++;
      to.set(o, k);
    }
    if (!n) return say("The shapes do not touch, so there is nothing to cut.");
    if (![...to.values()].some(Boolean)) return say("Nothing would be left. Make the other shape smaller.");
    S.o = S.o.flatMap((o) => (by.includes(o) ? [] : to.has(o) ? to.get(o) || [] : o));
    sel = [...to.values()].find(Boolean).id;
  } catch (e) {
    return say(e.message);
  }
  plainPick();
  settle();
  say("Cut. Undo brings the other shape back.");
}
// ---------- fewer triangles ----------
// The triangles P, and uv if there is a picture, as about `goal` triangles. rust/src/cut.rs tells how
function fewer(P, uv, goal) {
  const [v, at] = askRust("fewer", [Float64Array, Float64Array], [Float64Array.from(P), Float64Array.from(uv || [])], goal);
  return { v: Array.from(v), uv: uv && Array.from(at) };
}
// The models in n with a share of their triangles, from 0 to 1. Gives the new number. With `keep`
// they get a normal map, so the light still shows the details.
function simplify(n, share, keep) {
  let sum = 0;
  for (const o of n) {
    const M = MESH[o.mesh],
      f = o.s.map((v, i) => v / M.dim[i]),
      P = M.P.map((v, i) => v * M.dim[i % 3]),
      T = fewer(P, M.uv, Math.max(4, Math.round(M.n * share)));
    // several shapes can share a model, but they may be stretched in different ways
    const map = keep && T.v.length < P.length ? nmBake(T.v, M, M.dim) : null;
    wearTris(o, T.v.map((v, i) => v * f[i % 3]), T.uv, M.pic?.src);
    if (map) MESH[o.mesh].nm = nmFit(map, f.map((v, i) => (v * MESH[o.mesh].dim[i]) / o.s[i]));
    sum += MESH[o.mesh].n;
  }
  return sum;
}
