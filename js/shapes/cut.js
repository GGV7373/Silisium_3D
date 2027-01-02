"use strict";
// ---------- cutting shapes with each other, and models with fewer triangles ----------
const MAX_CUT = 30000, // triangles in both shapes together
  // the settings a shape loses when it becomes a model of its own
  MADE_BY = ["twist", "curve", "edge", "turn", "melt", "land", "at", "glb"];
// The triangles v (x, y, z of each corner) replace those of shape o. They are sized, but
// not turned or moved yet. The model is placed so everything stays where it is.
function wearTris(o, v, uv, src) {
  const id = addMesh(v, uv, src),
    was = o.s,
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
  delete o.mats; // other triangles do not know whose face they are
  fitPaint(o, was, c);
}
// The corners of shape o as 5 numbers each, seen from the place and turn of shape `eye`: x, y, z and the place in its picture
function cornersOf(o, eye) {
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    P = D ? D.P : baseTris(o),
    uv = o.type == "mesh" && D.uv,
    E = flip3(rotOf(eye)),
    M = mul3(E, rotOf(o)),
    at = turn3(E, o.p.map((v, i) => v - eye.p[i]));
  return askRust("corners", [F64], [F64.from(P), Float32Array.from(uv || []), [...M, ...at, ...o.s]])[0];
}
// Shape o with holes where the shapes in `by` are. Gives a new shape, null if nothing is
// left, or o itself if they do not meet.
function cutShape(o, by) {
  const all = [o, ...by].map((q) => cornersOf(q, o)),
    uv = o.type == "mesh" && MESH[o.mesh].uv,
    sum = new F64(all.reduce((n, a) => n + a.length, 0));
  all.reduce((n, a) => (sum.set(a, n), n + a.length), 0);
  const lists = [sum, all.map((a) => a.length / 15)],
    [v, at, [done, many]] = askRust("cut", [Float64Array, Float64Array, Float64Array], lists, MAX_CUT);
  if (many) throw Error("There are too many triangles to cut, " + many.toLocaleString("en") + ". The limit is " + MAX_CUT.toLocaleString("en") + ", so simplify the model first.");
  if (!done) return o;
  if (!v.length) return null;
  const k = copy(o);
  for (const s of MADE_BY) delete k[s];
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
  if ([...first, ...by].some((o) => o.type == "fx" || isCopy(o))) return say("Effects, parts and scattered copies cannot cut or be cut.");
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
// ---------- faces with shared points ----------
// rust/src/editing/faces.rs does the work, and only it knows what is in a list of faces
const MAX_FACED = 50000; // triangles in a model that can be changed by hand
// the faces of shape o. Times o.s, they have its size
function facesOf(o) {
  const M = o.type == "mesh" && MESH[o.mesh],
    many = trisIn(o);
  if (M?.faces && !made(o)) return M.faces;
  if (many > MAX_FACED) throw Error("The model has " + many.toLocaleString("en") + " triangles. The limit here is " + MAX_FACED.toLocaleString("en") + ", so simplify it first.");
  return askRust("faces", [Uint32Array], [cornersOf(o, o)], !!M?.uv, ...o.s)[0];
}
// Shape o becomes a model with the faces q, and stays where it is
function wearFaces(o, q) {
  const [v, uv, faces] = askRust("face_tris", [F64, F64, Uint32Array], [q], ...o.s),
    src = uv.length ? MESH[o.mesh].pic.src : null;
  // it still moves in a video, unless it bends there
  const at = Object.values(o.at || {}).some((a) => a.twist || a.curve) ? null : o.at,
    { p } = o,
    back = flip3(rotOf(o));
  for (const s of MADE_BY) delete o[s];
  if (o.type != "mesh") o.n = TY[o.type];
  o.type = "mesh";
  const { mats } = o;
  wearTris(o, v, src && uv, src);
  // 4 is for faces with surfaces of their own, see Faces::pack()
  if (mats && faces[2] & 4) o.mats = mats;
  MESH[o.mesh].faces = faces;
  lightFaces(MESH[o.mesh]);
  if (!at) return;
  const d = turn3(back, sub3(o.p, p));
  o.at = Object.fromEntries(Object.entries(at).map(([i, a]) => [i, { ...a, p: turn3(rotOf({ ...o, ...a }), d).map((v, k) => v + a.p[k]) }]));
}
// Edges that are chosen to be sharp or soft are only in the faces, so the corners of a new model M must hear about them
function lightFaces(M) {
  if (M.faces) [M.N] = askRust("face_light", [Int16Array], [M.N, M.faces], ...M.dim);
}
// the faces of model M in a file, or nothing if they do not fit it
function readFaces(text, M) {
  try {
    const q = new Uint32Array(un64(text).buffer),
      R = newRust();
    putIn(R, q);
    return R.face_good(M.n, !!M.uv) ? q : undefined;
  } catch {}
}
// ---------- fewer triangles ----------
// The triangles P, and uv if there is a picture, as about `goal` triangles. rust/src/models/cut.rs tells how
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
