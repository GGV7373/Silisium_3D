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
// A tree of planes that knows what is inside a closed shape. Each node has the plane of one
// triangle, [normal, distance], with the rest of the shape in front of it and behind it.
const NEAR = 1e-6;
function planeOf([a, b, c]) {
  const u = [0, 1, 2].map((i) => b[i] - a[i]),
    w = [0, 1, 2].map((i) => c[i] - a[i]),
    n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
    l = Math.hypot(...n);
  return l > 1e-14 ? [n[0] / l, n[1] / l, n[2] / l, (n[0] * a[0] + n[1] * a[1] + n[2] * a[2]) / l] : null;
}
// Cuts polygon f = { p: corners, n: plane } with plane n: [part in front, part behind].
// Both are null if it lies in the plane.
function split(f, n) {
  let front = 0,
    back = 0;
  const d = f.p.map((q) => {
    const v = q[0] * n[0] + q[1] * n[1] + q[2] * n[2] - n[3];
    if (v > NEAR) front++;
    else if (v < -NEAR) back++;
    return v;
  });
  if (!back) return front ? [f, null] : [null, null];
  if (!front) return [null, f];
  const a = [],
    b = [];
  f.p.forEach((q, i) => {
    const j = (i + 1) % f.p.length,
      r = f.p[j];
    if (d[i] >= -NEAR) a.push(q);
    if (d[i] <= NEAR) b.push(q);
    if ((d[i] > NEAR && d[j] < -NEAR) || (d[i] < -NEAR && d[j] > NEAR)) {
      // always from the same end, so the neighbour gets exactly the same point
      const [s, e, x, y] = d[i] > 0 ? [q, r, d[i], d[j]] : [r, q, d[j], d[i]],
        t = x / (x - y),
        m = s.map((v, k) => v + (e[k] - v) * t);
      a.push(m);
      b.push(m);
    }
  });
  return [a.length > 2 ? { p: a, n: f.n } : null, b.length > 2 ? { p: b, n: f.n } : null];
}
function planeTree(faces) {
  const root = {},
    todo = [[root, faces]];
  while (todo.length) {
    const [node, a] = todo.pop(),
      front = [],
      back = [];
    // one from the middle, since neighbours often come after each other
    node.n = a[a.length >> 1].n;
    for (const f of a) {
      const [p, q] = split(f, node.n);
      if (p) front.push(p);
      if (q) back.push(q);
    }
    if (front.length) todo.push([(node.front = {}), front]);
    if (back.length) todo.push([(node.back = {}), back]);
  }
  return root;
}
// The parts of the faces that are inside the tree, or outside it. A face that lies in the
// surface counts as inside if `flush` and it faces the same way, and else as outside.
function sift(faces, tree, inside, flush) {
  const out = [];
  for (const whole of faces) {
    const todo = [[whole, tree]],
      kept = [];
    let lost = false;
    while (todo.length) {
      const [f, node] = todo.pop();
      let [p, q] = split(f, node.n);
      if (!p && !q) {
        const same = f.n[0] * node.n[0] + f.n[1] * node.n[1] + f.n[2] * node.n[2] > 0;
        if (flush && same) q = f;
        else p = f;
      }
      if (p) {
        if (node.front) todo.push([p, node.front]);
        else if (inside) lost = true;
        else kept.push(p);
      }
      if (q) {
        if (node.back) todo.push([q, node.back]);
        else if (inside) kept.push(q);
        else lost = true;
      }
    }
    // in one piece again if the cut does not go through it
    if (lost) out.push(...kept);
    else out.push(whole);
  }
  return out;
}
const boxOf = (faces) => {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const { p } of faces)
    for (const q of p)
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], q[i]);
        hi[i] = Math.max(hi[i], q[i]);
      }
  return [lo, hi];
};
const touches = ([a, b], [c, d]) => a.every((v, i) => v < d[i] + NEAR && b[i] > c[i] - NEAR);
// the faces of a without what is inside b, or null if they do not meet
function minus(a, b) {
  const A = boxOf(a),
    B = boxOf(b);
  if (!touches(A, B)) return null;
  // what is far from the other shape needs no cutting
  const by = a.filter((f) => touches(boxOf([f]), B)),
    left = sift(by, planeTree(b), false, true),
    walls = sift(b.filter((f) => touches(boxOf([f]), A)), planeTree(a), true, false);
  if (!walls.length && left.length == by.length) return null;
  const near = new Set(by);
  return [
    ...a.filter((f) => !near.has(f)),
    ...left,
    ...walls.map(({ p, n }) => ({ p: p.toReversed(), n: n.map((v) => -v) })),
  ];
}
// Triangles for the faces. Where a corner of one lies on the side of another, that one gets
// a corner there too, so round shapes keep their smooth look and there are no cracks.
function facesToTris(faces) {
  const cell = 0.05,
    all = new Map(),
    grid = new Map(),
    name = (q) => q.slice(0, 3).map((v) => Math.round(v * 1e5)).join();
  for (const { p } of faces)
    for (const q of p) {
      const k = name(q);
      if (all.has(k)) continue;
      all.set(k, q);
      const g = q.slice(0, 3).map((v) => Math.floor(v / cell)).join();
      if (!grid.has(g)) grid.set(g, []);
      grid.get(g).push(q);
    }
  const v = [],
    uv = [];
  for (const { p, n } of faces) {
    const line = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        d = [0, 1, 2].map((k) => b[k] - a[k]),
        l = Math.hypot(...d),
        on = [];
      if (l < 1e-5) return;
      line.push(a);
      const seen = new Set();
      for (let s = 0; s <= Math.ceil(l / cell) * 2; s++) {
        const t = s / (Math.ceil(l / cell) * 2),
          c = [0, 1, 2].map((k) => Math.floor((a[k] + d[k] * t) / cell));
        for (let j = 0; j < 27; j++) {
          const g = [c[0] + (j % 3) - 1, c[1] + (((j / 3) | 0) % 3) - 1, c[2] + ((j / 9) | 0) - 1].join();
          if (seen.has(g)) continue;
          seen.add(g);
          for (const q of grid.get(g) || []) {
            const u = [0, 1, 2].map((k) => q[k] - a[k]),
              t = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l;
            if (t < 2e-5 || t > l - 2e-5) continue;
            if (Math.hypot(...u.map((w, k) => w - (d[k] * t) / l)) > 5e-6) continue;
            on.push([t, a.map((w, k) => (k < 3 ? q[k] : w + ((b[k] - w) * t) / l))]);
          }
        }
      }
      on.sort((s, t) => s[0] - t[0]);
      line.push(...on.map((q) => q[1]));
    });
    // cut off one corner after another, but never one that lies on a straight line
    while (line.length > 2) {
      let best = -1,
        top = 1e-13;
      for (let i = 0; i < line.length; i++) {
        const a = line.at(i - 1),
          b = line[i],
          c = line[(i + 1) % line.length],
          e = [0, 1, 2].map((k) => b[k] - a[k]),
          f = [0, 1, 2].map((k) => c[k] - b[k]),
          area =
            n[0] * (e[1] * f[2] - e[2] * f[1]) + n[1] * (e[2] * f[0] - e[0] * f[2]) + n[2] * (e[0] * f[1] - e[1] * f[0]),
          // the roundest corner first, and not one that leaves only a straight line
          good = area / (Math.hypot(...e) + Math.hypot(...f)) ** 2;
        if (area > 1e-13 && good > top) {
          top = good;
          best = i;
        }
      }
      if (best < 0) break;
      for (const q of [line.at(best - 1), line[best], line[(best + 1) % line.length]]) {
        v.push(q[0], q[1], q[2]);
        uv.push(q[3] || 0, q[4] || 0);
      }
      line.splice(best, 1);
    }
  }
  return { v, uv };
}
// the triangles of shape o as faces, seen from the place and turn of shape `eye`
function facesOf(o, eye) {
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    P = D ? D.P : baseTris(o),
    uv = o.type == "mesh" && D.uv,
    R = rotOf(o),
    E = rotOf(eye),
    // R, then E backwards
    M = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => [0, 1, 2].reduce((s, k) => s + E[k * 3 + i] * R[k * 3 + j], 0))),
    d = o.p.map((v, i) => v - eye.p[i]),
    at = [0, 1, 2].map((i) => [0, 1, 2].reduce((s, k) => s + E[k * 3 + i] * d[k], 0)),
    out = [];
  for (let t = 0; t < P.length; t += 9) {
    const p = [0, 1, 2].map((c) => {
        const q = [0, 1, 2].map((k) => P[t + c * 3 + k] * o.s[k]),
          w = [0, 1, 2].map((i) => at[i] + M[i * 3] * q[0] + M[i * 3 + 1] * q[1] + M[i * 3 + 2] * q[2]);
        return uv ? [...w, uv[(t / 3 + c) * 2], uv[(t / 3 + c) * 2 + 1]] : w;
      }),
      n = planeOf(p);
    if (n) out.push({ p, n });
  }
  return out;
}
// Shape o with holes where the shapes in `by` are. Gives a new shape, null if nothing is
// left, or o itself if they do not meet.
function cutShape(o, by) {
  let a = facesOf(o, o),
    done = false;
  const uv = a[0]?.p[0].length > 3;
  for (const q of by) {
    let b = facesOf(q, o);
    if (!a.length || !b.length) continue;
    if (a.length + b.length > MAX_CUT)
      throw Error("There are too many triangles to cut, " + (a.length + b.length).toLocaleString("en") + ". The limit is " + MAX_CUT.toLocaleString("en") + ", so simplify the model first.");
    // the new sides get one color of the texture
    if (uv) b = b.map(({ p, n }) => ({ p: p.map((c) => [c[0], c[1], c[2], a[0].p[0][3], a[0].p[0][4]]), n }));
    const r = minus(a, b);
    if (!r) continue;
    a = r;
    done = true;
  }
  if (!done) return o;
  const T = facesToTris(a);
  if (!T.v.length) return null;
  const k = copy(o);
  for (const s of ["twist", "curve", "edge", "turn", "melt", "land", "at", "glb"]) delete k[s];
  if (k.type != "mesh") k.n = TY[k.type];
  k.type = "mesh";
  wearTris(k, T.v, uv ? T.uv : null, uv ? MESH[o.mesh].pic.src : null);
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
// Moves the two ends of a side together, over and over, where it changes the shape least.
// P has the corners and uv may be null. Based on Garland and Heckbert's error quadrics:
// each point remembers the planes around it, and how far it has moved away from them.
function fewer(P, uv, goal) {
  const ids = new Map(),
    pts = [],
    T = []; // { v: three points, uv: three pairs, n: normal }
  for (let i = 0; i < P.length; i += 9) {
    const v = [0, 3, 6].map((k) => {
      const q = [P[i + k], P[i + k + 1], P[i + k + 2]],
        key = q.map((c) => Math.round(c * 1e5)).join();
      if (!ids.has(key)) {
        ids.set(key, pts.length);
        pts.push({ p: q, q: new Float64Array(10), t: [], edge: false, age: 0 });
      }
      return ids.get(key);
    });
    if (v[0] == v[1] || v[1] == v[2] || v[0] == v[2]) continue;
    const n = planeOf(v.map((k) => pts[k].p));
    if (!n) continue;
    const t = { v, n, uv: uv && [0, 1, 2].map((k) => [uv[(i / 3 + k) * 2], uv[(i / 3 + k) * 2 + 1]]) };
    T.push(t);
    for (const k of v) {
      const [a, b, c, d] = n,
        q = pts[k].q;
      [a * a, a * b, a * c, -a * d, b * b, b * c, -b * d, c * c, -c * d, d * d].forEach((x, j) => (q[j] += x));
      pts[k].t.push(t);
    }
  }
  // points on an open edge stay, or holes would grow
  const count = new Map(),
    side = (a, b) => (a < b ? a * pts.length + b : b * pts.length + a);
  for (const { v } of T) for (let k = 0; k < 3; k++) count.set(side(v[k], v[(k + 1) % 3]), (count.get(side(v[k], v[(k + 1) % 3])) || 0) + 1);
  for (const [k, n] of count)
    if (n != 2) {
      pts[k % pts.length].edge = true;
      pts[Math.floor(k / pts.length)].edge = true;
    }
  const cost = (a, b, p) => {
      const q = a.q.map((v, i) => v + b.q[i]),
        [x, y, z] = p;
      return (
        q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]
      );
    },
    // a heap with the cheapest side on top: [cost, a, b, place, age of a, age of b]
    heap = [],
    push = (e) => {
      let i = heap.push(e) - 1;
      while (i) {
        const j = (i - 1) >> 1;
        if (heap[j][0] <= e[0]) break;
        heap[i] = heap[j];
        i = j;
      }
      heap[i] = e;
    },
    pop = () => {
      const top = heap[0],
        e = heap.pop();
      if (!heap.length) return top;
      let i = 0;
      for (let j; (j = 2 * i + 1) < heap.length; i = j) {
        if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
        if (heap[j][0] >= e[0]) break;
        heap[i] = heap[j];
      }
      heap[i] = e;
      return top;
    },
    offer = (i, j) => {
      const a = pts[i],
        b = pts[j];
      if (a.edge && b.edge) return;
      const at = a.edge ? [a.p] : b.edge ? [b.p] : [a.p, b.p, a.p.map((v, k) => (v + b.p[k]) / 2)];
      let best = null;
      for (const p of at) {
        // short sides first where everything is flat
        const c = Math.max(cost(a, b, p), 0) + 1e-9 * Math.hypot(...a.p.map((v, k) => v - b.p[k]));
        if (!best || c < best[0]) best = [c, i, j, p, a.age, b.age];
      }
      push(best);
    };
  for (const k of count.keys()) offer(Math.floor(k / pts.length), k % pts.length);
  let left = T.length;
  while (left > goal && heap.length) {
    const [, i, j, p, x, y] = pop(),
      a = pts[i],
      b = pts[j];
    if (a.age != x || b.age != y) continue;
    const gone = a.t.filter((t) => t.v.includes(j)),
      stay = [...a.t.filter((t) => !t.v.includes(j)), ...b.t.filter((t) => !t.v.includes(i))],
      now = stay.map((t) => planeOf(t.v.map((k) => (k == i || k == j ? p : pts[k].p))));
    // no triangle may turn over or become a line
    if (now.some((n, k) => !n || n[0] * stay[k].n[0] + n[1] * stay[k].n[1] + n[2] * stay[k].n[2] < 0.3)) continue;
    // and a thin part must not close up
    const round = (q, not) => new Set(q.t.flatMap((t) => t.v).filter((k) => k != i && k != j)),
      ra = round(a);
    if ([...round(b)].filter((k) => ra.has(k)).length != gone.length) continue;
    stay.forEach((t, k) => {
      if (t.uv) {
        // the texture moves along: read it at the new place, in the triangle as it was
        const c = t.v.findIndex((q) => q == i || q == j),
          [o, u, w] = t.v.map((q) => pts[q].p),
          e = [0, 1, 2].map((m) => u[m] - o[m]),
          f = [0, 1, 2].map((m) => w[m] - o[m]),
          g = [0, 1, 2].map((m) => p[m] - o[m]),
          dot3 = (m, n) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2],
          [ee, ef, ff, ge, gf] = [dot3(e, e), dot3(e, f), dot3(f, f), dot3(g, e), dot3(g, f)],
          det = ee * ff - ef * ef || 1,
          s = (ff * ge - ef * gf) / det,
          r = (ee * gf - ef * ge) / det;
        t.uv[c] = [0, 1].map((m) => t.uv[0][m] + s * (t.uv[1][m] - t.uv[0][m]) + r * (t.uv[2][m] - t.uv[0][m]));
      }
      t.n = now[k];
    });
    for (const t of gone) {
      t.dead = true;
      left--;
      for (const k of t.v) if (k != i && k != j) pts[k].t = pts[k].t.filter((q) => q != t);
    }
    for (const t of stay) t.v = t.v.map((k) => (k == j ? i : k));
    a.p = p;
    a.t = stay;
    a.edge ||= b.edge;
    b.q.forEach((v, k) => (a.q[k] += v));
    a.age++;
    b.age++;
    for (const k of new Set(stay.flatMap((t) => t.v))) if (k != i) offer(i, k);
  }
  const live = T.filter((t) => !t.dead);
  return { v: live.flatMap((t) => t.v.flatMap((k) => pts[k].p)), uv: uv && live.flatMap((t) => t.uv.flat()) };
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
