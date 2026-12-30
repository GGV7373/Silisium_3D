"use strict";
// ---------- clothes of one's own ----------
// Any model can be worn. It is an ordinary shape in the group of the person, with `worn`: how the person
// stood when it was put on, and where it was, both seen from the hips. From that every point of it is tied to
// the body near it, so it bends with the arms and legs and fits another age. Only the program has the buttons. The guide for
// those who make clothes is docs/clothes.md.
const MAX_WORN = 60000, // triangles
  BINDS = new Map(); // the clothes that were tied last
const round4 = (v) => Math.round(v * 1e4) / 1e4;
// all the triangles of the body and the suit, and where their points are
let onBody;
function bodyPoints(w, B, V = formOf(w).V) {
  const D = bodyData();
  onBody ||= { T: [...D.parts.tights, ...D.parts.skin], ids: [...new Set([...D.parts.tights, ...D.parts.skin])] };
  return bend(V.subarray(0, D.up.length * 3), D.W, B).P;
}
// evens out the numbers in a, `n` for each point, between points that share a side
function blend(T, a, n, times) {
  for (; times--; ) {
    const s = new Float32Array(a.length),
      many = new Uint16Array(a.length / n);
    for (let t = 0; t < T.length; t++) {
      const i = T[t],
        j = T[t % 3 == 2 ? t - 2 : t + 1];
      for (let k = 0; k < n; k++) {
        s[i * n + k] += a[j * n + k];
        s[j * n + k] += a[i * n + k];
      }
      many[i]++;
      many[j]++;
    }
    for (let i = 0; i < many.length; i++) if (many[i]) for (let k = 0; k < n; k++) a[i * n + k] = (a[i * n + k] + s[i * n + k] / many[i]) / 2;
  }
  return a;
}
// Takes the wrinkles out of the cloth with points X. Its edges stay where they are, and every second step goes
// back out, so it does not shrink
function ironed(T, X) {
  const sides = new Set(),
    edge = new Set(),
    n = X.length / 3;
  for (let t = 0; t < T.length; t++) sides.add(T[t] * n + T[t % 3 == 2 ? t - 2 : t + 1]);
  for (const k of sides) {
    const [a, b] = [Math.floor(k / n), k % n];
    if (!sides.has(b * n + a)) edge.add(a).add(b);
  }
  for (let k = 0; k < 60; k++) {
    const to = blend(T, Float32Array.from(X), 3, 1),
      f = k % 2 ? -1.04 : 1;
    for (let i = 0; i < X.length; i++) if (!edge.has((i / 3) | 0)) X[i] += (to[i] - X[i]) * f;
  }
}
// Ties garment o to the body: { T: its points, W: how much each piece moves them, rest: where they are on the
// model, near and far: the four closest points of the body, and how much each counts }
function tied(o) {
  const { who, f, M, p, R, s, out = 0, over = 0 } = o.worn,
    key = JSON.stringify([o.type, o.mesh, o.edge, o.turn, o.land, o.twist, o.curve, o.worn]);
  let Q = BINDS.get(key);
  if (Q) return Q;
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    tris = D ? D.P : baseTris(o),
    ids = new Map(),
    X = [],
    T = new Uint32Array(tris.length / 3);
  for (let i = 0; i < T.length; i++) {
    const q = [0, 1, 2].map((k) => tris[i * 3 + k]),
      k = q.map((v) => Math.round(v * 1e4)).join();
    if (!ids.has(k)) {
      ids.set(k, X.length / 3);
      X.push(...turn3(R, q.map((v, c) => v * s[c])).map((v, c) => v + p[c]));
    }
    T[i] = ids.get(k);
  }
  const B = bonesOf(who, M, f),
    // underwear lies on the skin as it is drawn, which is further in than the suit
    close = isUnder(o),
    P = bodyPoints(who, B, close ? tightSuit(tailor(who)).P : undefined),
    N = outOf(onBody.T, P),
    bones = bodyData().bones,
    size = formOf(who).u * f, // 1 in the model
    n = X.length / 3,
    m = BODY.pieces.length,
    W = new Float32Array(n * m),
    near = new Uint32Array(n * 4),
    far = new Float32Array(n * 4),
    // the points of the body in boxes, so only those close by are looked at
    cell = size * 0.5,
    grid = new Map(),
    box = (a, b, c) => (a + 500) * 1e6 + (b + 500) * 1e3 + c + 500;
  // the hands beside the hips do not pull at underwear
  const { arm } = bodyData();
  for (const i of onBody.ids) {
    if (close && arm[i] > 0.2) continue;
    const k = box(...[0, 1, 2].map((c) => Math.floor(P[i * 3 + c] / cell)));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  const G = outOf(T, X),
    push = new Float32Array(n * 3),
    ways = new Float32Array(n * 3),
    need = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const x = X.slice(v * 3, v * 3 + 3),
      at = x.map((q) => Math.floor(q / cell));
    let best = [];
    for (let r = 0; r < 40; r++) {
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++)
          for (let c = -r; c <= r; c += Math.abs(a) == r || Math.abs(b) == r ? 1 : 2 * r || 1)
            for (const i of grid.get(box(at[0] + a, at[1] + b, at[2] + c)) || []) {
              // what faces the other way is probably the body beside a sleeve, and not the arm in it
              const away = N[i * 3] * G[v * 3] + N[i * 3 + 1] * G[v * 3 + 1] + N[i * 3 + 2] * G[v * 3 + 2] < 0 ? 4 : 1,
                d = ((P[i * 3] - x[0]) ** 2 + (P[i * 3 + 1] - x[1]) ** 2 + (P[i * 3 + 2] - x[2]) ** 2) * away;
              if (best.length < 4 || d < best[3][0]) {
                best.push([d, i]);
                best.sort((a, b) => a[0] - b[0]);
                best.length = Math.min(best.length, 4);
              }
            }
      if (best.length == 4 && best[3][0] <= (r * cell) ** 2) break;
    }
    if (!best.length) best = [[1, onBody.ids[0]]];
    const all = best.reduce((q, [d]) => q + 1 / (d + 1e-6), 0);
    best.forEach(([d, i], k) => {
      near[v * 4 + k] = i;
      const g = (far[v * 4 + k] = 1 / (d + 1e-6) / all);
      for (let q = 0; q < 4; q++) W[v * m + bones[i * 8 + q]] += (g * bones[i * 8 + 4 + q]) / 255;
    });
    // What is inside the body comes out, and what lies deeper stays below the rest of the cloth
    const nn = [0, 0, 0];
    let deep = 0;
    // of the closest points together, or the cloth gets wrinkles
    best.forEach(([, i], k) => {
      const g = far[v * 4 + k];
      for (let c = 0; c < 3; c++) {
        nn[c] += g * N[i * 3 + c];
        deep += (g * N[i * 3 + c] * (x[c] - P[i * 3 + c])) / size;
      }
    });
    const skin = close ? 0.015 : 0.06,
      soft = close ? 0.015 : 0.05,
      to = deep < skin + soft ? skin + soft * Math.exp((deep - skin - soft) / soft) : close ? skin + soft : deep;
    for (let c = 0; c < 3; c++) push[v * 3 + c] = nn[c] * (to - deep + out + over) * size;
    ways.set(nn, v * 3);
    need[v] = (to - deep + out + over) * size;
  }
  // neighbors move alike, or the cloth gets bumps
  blend(T, push, 3, close ? 40 : 20);
  // but what must come out of the body still does. A bra has room enough, and stays smooth
  for (let times = o.worn.fit?.on == "bust" ? 0 : 4; times--; ) {
    for (let v = 0; v < n; v++) {
      const d = need[v] - dot3(push.subarray(v * 3, v * 3 + 3), ways.subarray(v * 3, v * 3 + 3));
      if (need[v] > 0 && d > 0) for (let c = 0; c < 3; c++) push[v * 3 + c] += ways[v * 3 + c] * d;
    }
    blend(T, push, 3, 2);
  }
  push.forEach((v, i) => (X[i] += v));
  if (close && !over) ironed(T, X);
  blend(T, W, m, 6);
  const rest = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const A = new Array(9).fill(0),
      d = [0, 0, 0];
    let all = 0;
    for (let k = 0; k < m; k++) all += W[v * m + k];
    for (let k = 0; k < m; k++) {
      const g = (W[v * m + k] /= all || 1);
      if (!g) continue;
      for (let c = 0; c < 9; c++) A[c] += g * B[k].A[c];
      for (let c = 0; c < 3; c++) d[c] += g * B[k].d[c];
    }
    rest.set(solve3(A, sub3(X.slice(v * 3, v * 3 + 3), d)), v * 3);
  }
  const uv = o.type == "mesh" && !isBent(o) ? MESH[o.mesh].skin : null;
  Q = { key, T, W, rest, near, far, local: Float32Array.from(tris), form: formOf(who), skin: uv && { pic: uv.pic, uv: uv.uv } };
  BINDS.set(key, Q);
  if (BINDS.size > 40) BINDS.delete(BINDS.keys().next().value);
  return Q;
}
// x where A x = b
function solve3(A, b) {
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    [r, s, t] = [A.slice(0, 3), A.slice(3, 6), A.slice(6, 9)],
    st = cross(s, t),
    tr = cross(t, r),
    rs = cross(r, s),
    det = dot3(r, st);
  // twisted so much that it is flat: leave it where it is
  if (Math.abs(det) < 1e-12) return b;
  return [0, 1, 2].map((i) => (st[i] * b[0] + tr[i] * b[1] + rs[i] * b[2]) / det);
}
// garment Q on person w, who stands as in M, seen from the hips
function wornOn(Q, w, M, f) {
  const F = formOf(w),
    P = Q.rest.slice();
  if (F != Q.form) {
    // how far this body is from the one it was tied to
    const move = new Float32Array(P.length);
    for (let i = 0; i < P.length; i++)
      for (let k = 0; k < 4; k++) {
        const v = (i / 3) | 0,
          p = Q.near[v * 4 + k] * 3 + (i % 3);
        move[i] += Q.far[v * 4 + k] * (F.V[p] - Q.form.V[p]);
      }
    blend(Q.T, move, 3, 4).forEach((v, i) => (P[i] += v));
  }
  return { T: [...Q.T], P: bend(P, Q.W, bonesOf(w, M, f)).P };
}
const canWear = (o) => !!o.worn && hasBody() && BODY.pieces.every((k) => o.worn.M[k]) && (o.type != "mesh" || !!MESH[o.mesh]);
function cleanWorn(q) {
  if (!q || typeof q != "object") return {};
  const nine = (a) => Array.from({ length: 9 }, (_, i) => num(a?.[i], -1.01, 1.01, i % 4 ? 0 : 1));
  return {
    worn: {
      n: String(q.n || "Clothes").slice(0, 30),
      set: Math.round(num(q.set, 1, 1e9, 1)),
      who: cleanWho(Object(q.who)),
      f: num(q.f, 0.01, 100, 1),
      M: Object.fromEntries(
        Object.entries(Object(q.M))
          .filter(([k]) => LIMB.test(k))
          .slice(0, 30)
          .map(([k, v]) => [k, { R: nine(v?.R), p: v3(v?.p, -200, 200, 0) }]),
      ),
      p: v3(q.p, -200, 200, 0),
      R: nine(q.R),
      s: v3(q.s, 1e-5, 200, 1),
      ...(q.out ? { out: num(q.out, 0, 2, 0) } : {}),
      ...(q.over ? { over: num(q.over, 0, 0.5, 0) } : {}),
      ...(q.raw && q.fit
        ? {
            raw: { p: v3(q.raw.p, -200, 200, 0), R: nine(q.raw.R), s: v3(q.raw.s, 1e-5, 200, 1) },
            fit: {
              on: Object.hasOwn(PLACES, q.fit.on) ? q.fit.on : "top",
              size: num(q.fit.size, 0.2, 5, 1),
              ...Object.fromEntries(["side", "up", "ahead"].map((k) => [k, num(q.fit[k], -5, 5, 0)])),
              ...Object.fromEntries(["turn", "tip"].map((k) => [k, num(q.fit[k], -360, 360, 0)])),
            },
          }
        : {}),
    },
  };
}
// ---------- putting on and taking off ----------
const wearers = () => S.o.filter((o) => o.who && o.limb && !o.limb.up),
  wornBy = (hips) => S.o.filter((o) => o.worn && o.g == hips.g);
let wearer = 0; // the hips of the person that clothes are for
// where clothes go, as a test of a point on the body, see bodyData(), and which side decides the size
const PLACES = {
  top: ["Upper body", (D, i) => D.up[i] > 0.02 && D.up[i] < 1.02 && D.arm[i] < 0.3, 1],
  low: ["Lower body", (D, i) => D.arm[i] < 0 && D.up[i] < 0.22 && D.leg[i] < 1.9, 1],
  all: ["Whole body", (D, i) => D.up[i] < 1.02 && D.leg[i] < 1.9, 1],
  hat: ["On top of the head", (D, i) => D.up[i] > 1.25 && D.arm[i] < 0, 0],
  head: ["Around the head", (D, i) => D.up[i] > 1.25 && D.arm[i] < 0, 0],
  feet: ["Feet", (D, i) => D.leg[i] > 1.85, 2],
  // underwear, only for grown-ups. It is as wide as the body there, however high it is
  bust: ["Bra", (D, i) => D.up[i] > 0.4 && D.up[i] < 0.75 && D.arm[i] < -0.5, 0],
  hips: ["Hips", (D, i) => D.arm[i] < 0 && D.up[i] < 0.2 && D.leg[i] < 0.4, 0],
};
const isUnder = (o) => /^(bust|hips)$/.test(o.worn?.fit?.on);
// how high the front of a bra is, or the lowest point between the legs, for the points P
function levelOf(on, P) {
  const wide = Math.max(...P.map((p) => Math.abs(p[0]))),
    front = Math.min(...P.map((p) => p[2]));
  if (on == "hips") return Math.min(...P.filter((p) => Math.abs(p[0]) < wide * 0.06).map((p) => p[1]));
  const a = P.filter((p) => p[2] < front * 0.96);
  return a.reduce((s, p) => s + p[1], 0) / a.length;
}
// The place that a model is for, from its name, or else from how wide and deep it is
const WORDS = [
  ["bust", /\bbh\b|\bbra\b|bralette/i],
  ["hips", /boxer|brief|truse|underpants|trunks/i],
  ["head", /helmet|hood\b|mask|glasses|goggle|wig|scarf/i],
  ["hat", /hat\b|cap\b|beanie|crown|beret/i],
  ["feet", /shoe|boot|sneaker|sock|sandal|slipper/i],
  ["low", /pant|trouser|jean|shorts\b|skirt|legging/i],
  ["all", /dress|suit|robe|gown|coat|overall|costume|armou?r|kimono/i],
  ["top", /shirt|jacket|top\b|hoodie|sweater|jumper|vest|blouse|tee\b/i],
];
function guessPlace(n) {
  const name = n.flatMap((o) => [o.n, o.gn]).join(" "),
    known = WORDS.find(([, q]) => q.test(name));
  if (known) return known[0];
  const b = bnds(n),
    [w, h, d] = [0, 1, 2].map((k) => b[1][k] - b[0][k] || 1e-6);
  if (d / w > 0.75) return h < 0.6 * Math.max(w, d) ? "feet" : "hat";
  return h / w > 1.7 ? "low" : "top";
}
// the points of the shapes n in the world
const pointsOf = (n) =>
  n.flatMap((o) => {
    const P = made(o)?.P || (o.type == "mesh" ? MESH[o.mesh].P : baseTris(o)),
      R = rotOf(o),
      out = [],
      // enough to know the size, also of a large model
      step = 3 * Math.max(1, Math.floor(P.length / 9000));
    for (let i = 0; i < P.length; i += step) out.push(turn3(R, [0, 1, 2].map((k) => P[i + k] * o.s[k])).map((v, k) => v + o.p[k]));
    return out;
  });
// How much larger the points X, with the box own, must be to go around the body P: at the waist for what is worn
// below, and else at the chest, from front to back, where sleeves do not count. For other places it is not known
function girthOf(on, D, P, X, own) {
  if (!/^(top|low|all)$/.test(on)) return 1 / 0;
  const low = on == "low",
    c = low ? 0 : 2,
    from = own[1][1] - (own[1][1] - own[0][1]) * (low ? 0.15 : 0.5),
    wide = (a) => a.reduce((m, v) => Math.max(m, v), -1e9) - a.reduce((m, v) => Math.min(m, v), 1e9),
    body = onBody.ids.filter((i) => D.arm[i] < 0 && (low ? D.up[i] > 0.1 && D.up[i] < 0.22 : D.up[i] > 0.3 && D.up[i] < 0.9));
  return wide(body.map((i) => P[i * 3 + c])) / (wide(X.filter((p) => p[1] > from).map((p) => p[c])) || 1);
}
// Puts the garment a in its place on the person, from `raw`, how it was, and `fit`, the choices. The person can
// stand in any pose: the garment is tied to a body that stands straight, with the arms where its sleeves are
function refit(a, hips) {
  const { fit } = a[0].worn,
    who = copy(hips.who),
    [, on, side] = PLACES[fit.on],
    way = rotOf({ rx: fit.tip, ry: fit.turn, rz: 0 }),
    n = a.map((o) => {
      const { p, R, s } = o.worn.raw,
        q = { ...o, p: turn3(way, p), s: [...s], ...anglesOf(mul3(way, R)) };
      delete q.worn;
      return q;
    }),
    stand = (deg) => {
      const b = piecesOf(bodyOf(who), { p: bodyOf(who)[0].c, R: ONE, f: 1, rel: relOf({ arm: [0, 0, deg] }) });
      b[0].who = who;
      return standOf(b[0], byPiece(b));
    },
    box = (P) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const p of P)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], p[c]);
          hi[c] = Math.max(hi[c], p[c]);
        }
      return [lo, hi];
    };
  let { M, f } = stand(8);
  const P = bodyPoints(who, bonesOf(who, M, f)),
    D = bodyData(),
    there = onBody.ids.filter((i) => on(D, i)).map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]),
    body = box(there),
    X = pointsOf(n),
    own = box(X),
    high = (body[1][side] - body[0][side]) / (own[1][side] - own[0][side] || 1),
    girth = girthOf(fit.on, D, P, X, own),
    // shorts, a crop top or a short dress are not made longer: they are as wide as the body
    short = high > girth * 1.5,
    big = (short ? girth : high) * 1.04 * fit.size,
    from = midB(own),
    to = midB(body).map((v, i) => v + [fit.side, fit.up, -fit.ahead][i]),
    put = (p) => p.map((v, i) => to[i] + (v - from[i]) * big);
  // a hat stands on the head, a little down on it
  if (fit.on == "hat") to[1] = body[0][1] + (body[1][1] - body[0][1]) * 0.7 + ((own[1][1] - own[0][1]) * big) / 2 + fit.up;
  if (short) to[1] = body[1][1] + 0.02 * (body[1][1] - body[0][1]) - ((own[1][1] - own[0][1]) * big) / 2 + fit.up;
  if (isUnder(a[0])) {
    const mid = (Q, [lo, hi]) => Q.map((p) => p.map((v, c) => v - (c == 1 ? 0 : (lo[c] + hi[c]) / 2)));
    to[1] = levelOf(fit.on, mid(there, body)) + (from[1] - levelOf(fit.on, mid(X, own))) * big + fit.up;
  }
  if (fit.on == "top" || fit.on == "all") {
    // the ends of the sleeves tell how the arms were when it was made
    const { at } = formOf(who),
      s = sub3(at["arm.l"].J, at.hips.c),
      Y = X.map(put),
      wide = Math.max(...box(Y).map((v) => Math.abs(v[0])));
    if (wide > Math.abs(s[0]) * 1.35) {
      // from the shoulder to the middle of the end of the sleeve, a little closer each time
      const S = Y.map((p) => [Math.abs(p[0]) - Math.abs(s[0]), p[1] - s[1]]).filter((p) => p[0] > Math.abs(s[0]) * 0.1);
      let deg = 45;
      for (let k = 0; k < 6; k++) {
        const a = (deg * PI) / 180,
          along = S.map(([x, y]) => x * Math.sin(a) - y * Math.cos(a)),
          far = along.reduce((m, v) => Math.max(m, v), 0) * 0.9,
          ends = S.filter((_, i) => along[i] > far),
          [x, y] = [0, 1].map((c) => ends.reduce((q, p) => q + p[c], 0) / (ends.length || 1));
        if (ends.length) deg = cl((Math.atan2(x, -y) * 180) / PI, 6, 120);
      }
      ({ M, f } = stand(deg));
    }
  }
  a.forEach((o, i) => {
    Object.assign(o.worn, { who, M, f, p: put(n[i].p).map(round4), R: rotOf(n[i]).map(round4), s: n[i].s.map((v) => v * big) });
  });
}
const trisIn = (o) => (made(o)?.P || (o.type == "mesh" ? MESH[o.mesh].P : baseTris(o))).length / 9;
// Puts the shapes n on a person. `on` is a key in PLACES, or null to tie them just as they stand now
function putOn(n, hips, on = guessPlace(n)) {
  if (n.reduce((s, o) => s + trisIn(o), 0) > MAX_WORN) return say(`Clothes can have at most ${MAX_WORN.toLocaleString("en")} triangles. Use Simplify under Shape first.`);
  const by = byPiece(limbsOf(hips));
  if (!BODY.pieces.every((k) => by.has(k))) return say("Something is missing on this person, so they cannot wear it.");
  if (/^(bust|hips)$/.test(on) && !grown(hips.who)) return say("Underwear is only for grown-ups. Everybody younger wears the suit.");
  const { M, f } = standOf(hips, by),
    T = flip3(rotOf(hips)),
    c = midB(bnds(n)),
    name = ((n.length > 1 && n[0].gn) || n[0].n || nameOf(n[0])).slice(0, 30),
    set = Math.max(0, ...S.o.map((o) => o.worn?.set || 0)) + 1,
    layers = /^(top|low|all)$/.test(on) ? Math.min(3, new Set(wornBy(hips).map((o) => o.worn.set)).size) : 0;
  n.forEach((o, i) => {
    delete o.at;
    o.worn = {
      n: name,
      set,
      who: copy(hips.who),
      f,
      M: copy(M),
      p: turn3(T, sub3(o.p, hips.p)).map(round4),
      R: mul3(T, rotOf(o)).map(round4),
      s: [...o.s],
      // so what is worn below does not show through
      ...({ bust: { out: 0.08 }, hips: { out: 0.01 } }[on] || {}),
      // edges and waistbands come after the cloth in the file, and lie on top of it. So do clothes on those below
      ...(i || layers ? { over: Math.min(i, 4) * 0.012 + layers * 0.1 } : {}),
      ...(on ? { raw: { p: sub3(o.p, c), R: rotOf(o), s: [...o.s] }, fit: { on, size: 1, side: 0, up: 0, ahead: 0, turn: 0, tip: 0 } } : {}),
    };
    Object.assign(o, { g: hips.g, gn: hips.gn, l: hips.l });
  });
  if (on) refit(n, hips);
  plainPick();
  sel = hips.id;
  openS.add("Clothes");
  openS.add("cloth" + set);
  settle();
  say(name + (on ? " is on: " + PLACES[on][0].toLowerCase() + ". Change where and how large under Clothes." : " is on, just as it stood."));
  return true;
}
function takeOff(a, hips) {
  const g = newG(),
    R = rotOf(hips);
  for (const o of a) {
    const { p, R: Q, s, n } = o.worn;
    Object.assign(o, anglesOf(mul3(R, Q)), { p: turn3(R, p).map((v, i) => v + hips.p[i]), s: [...s] });
    delete o.worn;
    delete o.g;
    delete o.gn;
    if (a.length > 1) Object.assign(o, { g, gn: n });
  }
  // beside the person, and not inside
  move(a, bnds(limbsOf(hips))[1][0] - bnds(a)[0][0] + 0.2, 0, 0);
  plainPick();
  sel = a[0].id;
  settle();
  say("It is beside the person now. Undo puts it back on.");
}
// for a model that somebody could wear
function wearUI(F, n) {
  if (!FULL || !hasBody() || n.some((o) => o.limb || o.worn || o.type == "fx" || isScat(o) || o.land)) return;
  const who = wearers();
  if (!who.length) return;
  if (!who.some((o) => o.id == wearer)) wearer = who.at(-1).id;
  const D = sec(F, "Wear", "Wear as clothes"),
    hips = () => who.find((o) => o.id == wearer);
  if (who.length > 1) pick(D, "Person", Object.fromEntries(who.map((o, i) => [o.id, i + 1 + ". " + (o.gn || "Person")])), () => wearer, (v) => (wearer = +v), true);
  D.append(
    el("button", { textContent: "Put on", className: "hot", onclick: () => busy || putOn(n, hips()) }),
    el("p", { textContent: "It finds its place by itself. If you have placed it on the body already, it can also stay just there:" }),
    el("button", { textContent: "Put on as it stands", onclick: () => busy || putOn(n, hips(), null) }),
  );
}
// Adds a model with add(), which puts it in the scene, and lets the person wear it
async function addWorn(hips, add) {
  const there = new Set(S.o),
    scene = S.id;
  await add();
  const n = S.o.filter((o) => !there.has(o) && o.type != "fx" && !isScat(o));
  // something else may have been opened, or it was not a model
  if (S.id != scene || !n.length || !S.o.includes(hips)) return;
  putOn(n, hips);
}
// The body of a person as a model, to make clothes around in another program
async function saveBody(hips) {
  const b = piecesOf(bodyOf(hips.who), { p: bodyOf(hips.who)[0].c, R: ONE, f: 1, rel: relOf({ arm: [0, 0, 45] }) });
  b[0].who = hips.who;
  const { M, f } = standOf(b[0], byPiece(b)),
    P = bodyPoints(hips.who, bonesOf(hips.who, M, f)),
    { parts } = bodyData(),
    ids = new Map(),
    out = ["# A body from Silisium 3D, in meters. Make clothes around it, and save only the clothes"],
    faces = [];
  for (const T of [parts.skin, parts.tights])
    for (let t = 0; t < T.length; t += 3)
      faces.push(
        "f " +
          [0, 1, 2]
            .map((k) => {
              const i = T[t + k];
              if (!ids.has(i)) {
                ids.set(i, ids.size + 1);
                out.push("v " + [0, 1, 2].map((c) => (P[i * 3 + c] + b[0].p[c]).toFixed(4)).join(" "));
              }
              return ids.get(i);
            })
            .join(" "),
      );
  await saveAs("body.obj", [...out, ...faces].join("\n") + "\n");
}
// what a person wears, in the panel
function closetUI(D, hips) {
  D.append(h2("Your own clothes"));
  for (const a of Object.values(Object.groupBy(wornBy(hips), (o) => o.worn.set))) {
    const { n, set, fit } = a[0].worn,
      C = sec(D, "cloth" + set, n),
      all = (k) => (v) => {
        for (const o of a) o.worn.fit[k] = v;
        refit(a, hips);
      };
    if (fit) {
      pick(C, "Place", Object.fromEntries(Object.entries(PLACES).map(([k, [t]]) => [k, t])), () => fit.on, all("on"));
      slider(C, "Size, in %", 50, 200, 1, () => Math.round(a[0].worn.fit.size * 100), (v) => all("size")(cl(v / 100, 0.2, 5)));
      slider(C, "Up", -0.5, 0.5, 0.005, () => a[0].worn.fit.up, all("up"));
      slider(C, "Ahead", -0.5, 0.5, 0.005, () => a[0].worn.fit.ahead, all("ahead"));
      slider(C, "Sideways", -0.5, 0.5, 0.005, () => a[0].worn.fit.side, all("side"));
      const turn = (k, d) => () => {
        if (busy) return;
        all(k)((a[0].worn.fit[k] + d) % 360);
        settle();
      };
      C.append(el("div", { className: "two" }, el("button", { textContent: "Turn it around", onclick: turn("turn", 90) }), el("button", { textContent: "Tip it over", onclick: turn("tip", 90) })));
    }
    slider(C, "Looser", 0, 1, 0.02, () => a[0].worn.out || 0, (v) => a.forEach((o) => (o.worn.out = cl(v, 0, 2))));
    C.append(
      el(
        "div",
        { className: "two" },
        el("button", { textContent: "Take off", onclick: () => busy || takeOff(a, hips) }),
        el("button", { textContent: "Save to My clothes", onclick: () => busy || keepCloth(n, a) }),
      ),
    );
  }
  D.append(
    el("button", {
      textContent: "Upload clothes",
      className: "hot",
      onclick() {
        if (busy) return;
        wearer = hips.id;
        wardrobe.click();
      },
    }),
  );
  const list = (a) => ({ "": "Choose …", ...Object.fromEntries(a.map((n) => ["c " + n, plainName(n)])) }),
    files = project ? project.models.filter((p) => /\.(glb|obj|stl)$/i.test(p)) : [];
  if (files.length) pick(D, "From the project", list(files), () => "", (k) => k && addWorn(hips, () => openPath(k.slice(2), project.models)));
  if (closet.length) {
    const own = { "": "Choose …", ...Object.fromEntries(closet.map((n) => ["c " + n, n])) };
    pick(D, "My clothes", own, () => "", (k) => k && wearSaved(k.slice(2), hips));
    pick(D, "Delete", own, () => "", (k) => k && dropCloth(k.slice(2)), true);
  }
  const G = sec(D, "Sew", "Make your own clothes");
  G.append(
    el("p", { textContent: "Any model can be clothes. Make them around this body in a program such as Blender, save them as GLB, and press Upload clothes. You can also paint them here, see Paint with a brush under Texture." }),
    el("button", { textContent: "Save this body as a model", onclick: () => busy || saveBody(hips) }),
    el("p", {}, el("a", { href: "https://github.com/GGV7373/Silisium_3D/blob/main/docs/clothes.md", textContent: "Read how to make clothes" })),
  );
}
async function keepCloth(name, a) {
  if (closet.includes(name) && !confirm("Replace " + name + " in My clothes?")) return;
  if (!(await shelve("cloth ", name, copy(a)))) return;
  panel();
  say(name + " is saved. Anybody can wear it, in every scene.");
}
async function wearSaved(name, hips) {
  const a = await unshelve("cloth ", name);
  if (!a || busy || !S.o.includes(hips) || !canAdd(a.length)) return;
  const set = Math.max(0, ...S.o.map((o) => o.worn?.set || 0)) + 1;
  for (const o of a) {
    if (!o.worn) continue;
    o.id = nid++;
    o.worn.set = set;
    S.o.push(Object.assign(o, { g: hips.g, gn: hips.gn, l: hips.l, p: [...hips.p] }));
  }
  settle();
  say(name + " is on.");
}
async function dropCloth(name) {
  if (!confirm("Delete " + name + " from My clothes? People who wear it keep it.")) return;
  await shelf("readwrite", (s) => s.delete("cloth " + name)).catch(() => {});
  await findModels();
  panel();
  say(name + " deleted from My clothes.");
}
