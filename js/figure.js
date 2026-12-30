"use strict";
// ---------- drawing people ----------
// smoothPeople() draws a body around the pieces of each person. It is done in two steps:
//   lookOf(w)   once for each person: skin, underwear, clothes and hair are cut out of the model in body.js
//   bend()      for every pose: moves the points of that to where the pieces are
// A surface has the triangles T and, for each point: P its place in the model, N which way is out, R its place on
// the body that is the same for all ages, W how much each piece moves it, and arm, leg and up from bodyData()
const PER_POINT = { P: 3, N: 3, R: 3, W: 16, arm: 1, leg: 1, up: 1 };
// how far down clothes go: on arms for tops, and on legs below
const SLEEVE = { none: 0.24, tank: -0.12, tee: 0.62, long: 1.93 },
  LEG = { none: 0.36, long: 1.9, shorts: 0.82, skirt: 0.36, gown: 0.36 },
  COLLAR = 1.03,
  WAIST = 0.2,
  // the lowest hair, from the back of the head to the front
  HAIRLINE = [[-1, 6.4], [-0.1, 6.6], [0.02, 7], [0.1, 7.5], [0.5, 7.52], [0.58, 7.3], [0.72, 7.6], [0.95, 7.95], [1.4, 8.1]];

// ---------- moving with the pieces ----------
// how the pieces of a person stand, seen from the hips, as { M, f } for bonesOf()
function standOf(hips, by) {
  const T = flip3(rotOf(hips));
  return {
    f: round4(hips.s[1] / formOf(hips.who).at.hips.s[1]),
    M: Object.fromEntries(BODY.pieces.map((k) => [k, { R: mul3(T, rotOf(by.get(k))).map(round4), p: turn3(T, sub3(by.get(k).p, hips.p)).map(round4) }])),
  };
}
// what moves the points of each piece of the body: p in the model goes to A p + d
function bonesOf(w, M, f) {
  const { u, at } = formOf(w);
  return BODY.pieces.map((k) => {
    const q = at[k],
      A = mul3(M[k].R, q.A).map((v) => v * u * f),
      j = turn3(M[k].R, sub3(q.J, q.c)).map((v, i) => M[k].p[i] + v * f);
    return { A, d: sub3(j, turn3(A, q.j)) };
  });
}
// The points P where the pieces are, with B from bonesOf(), and the directions N turned the same way
function bend(P, W, B, N) {
  const m = B.length,
    out = { P: new Float32Array(P.length), N: N && new Float32Array(N.length) };
  for (let i = 0, w = 0; i < P.length; i += 3)
    for (let k = 0; k < m; k++, w++) {
      const g = W[w];
      if (g < 1e-4) continue;
      const { A, d } = B[k];
      for (let c = 0; c < 3; c++) {
        const [x, y, z] = [A[c * 3], A[c * 3 + 1], A[c * 3 + 2]];
        out.P[i + c] += g * (x * P[i] + y * P[i + 1] + z * P[i + 2] + d[c]);
        if (N) out.N[i + c] += g * (x * N[i] + y * N[i + 1] + z * N[i + 2]);
      }
    }
  return out;
}

// ---------- work on surfaces ----------
// which way each point of the triangles T is out, for places P
function outOf(T, P) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3],
      ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      vx = P[c] - P[a],
      vy = P[c + 1] - P[a + 1],
      vz = P[c + 2] - P[a + 2],
      n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    for (let k = 0; k < 3; k++) N[i + k] /= l;
  }
  return N;
}
// Collects new points between others, for pointsBetween(). point(a, b, t) is the number of the one that is t of the
// way from a to b, and the same one for triangles that share the side
function newPoints() {
  const ends = [],
    known = new Map();
  return {
    ends,
    point(a, b, t) {
      const k = Math.min(a, b) * 1e6 + Math.max(a, b);
      if (!known.has(k)) known.set(k, ends.push([a, b, t]) - 1);
      return known.get(k);
    },
  };
}
// Four triangles for each one, with new points in the middle of the sides
function finer(s) {
  const T = [],
    { ends, point } = newPoints(),
    middle = (a, b) => s.P.length / 3 + point(a, b, 0.5);
  for (let t = 0; t < s.T.length; t += 3) {
    const [a, b, c] = [s.T[t], s.T[t + 1], s.T[t + 2]],
      [x, y, z] = [middle(a, b), middle(b, c), middle(c, a)];
    T.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  const more = pointsBetween(s, ends),
    out = { T };
  for (const k in PER_POINT) {
    out[k] = new Float32Array(s[k].length + more[k].length);
    out[k].set(s[k]);
    out[k].set(more[k], s[k].length);
  }
  return out;
}
// new points: for each [a, b, t] the one that is t of the way from point a to b
function pointsBetween(s, ends) {
  const out = {};
  for (const [k, n] of Object.entries(PER_POINT)) {
    const from = s[k],
      to = (out[k] = new Float32Array(ends.length * n));
    ends.forEach(([a, b, t], i) => {
      for (let c = 0; c < n; c++) to[i * n + c] = from[a * n + c] + (from[b * n + c] - from[a * n + c]) * t;
    });
  }
  return out;
}
// The surface where where(i) is above 0, cut off exactly there, and only with the points it uses
function cutOut(s, where) {
  const T = [],
    { ends, point } = newPoints(),
    high = s.up.map((_, i) => where(i));
  for (let t = 0; t < s.T.length; t += 3) {
    const side = [];
    for (let e = 0; e < 3; e++) {
      const a = s.T[t + e],
        b = s.T[t + ((e + 1) % 3)],
        [x, y] = [high[a], high[b]];
      if (x > 0) side.push(point(a, a, 0));
      if (x > 0 != y > 0) side.push(point(a, b, x / (x - y)));
    }
    for (let k = 2; k < side.length; k++) T.push(side[0], side[k - 1], side[k]);
  }
  return { ...pointsBetween(s, ends), T };
}
// three numbers for each corner, from three for each point
function eachCorner(T, P) {
  const out = new Array(T.length * 3);
  for (let i = 0; i < T.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = P[T[i] * 3 + c];
  return out;
}

// ---------- what a person looks like ----------
const LOOKS = new Map(); // those that were made last
// { key, stiff, soft }: the parts of person w as { k: the piece it belongs to, name, T, P, N, W, rest }. Most of the
// head, hands and feet never bends. Those parts are in `stiff`, so they need not be made again for each pose
// `small` has the places in PLACES where underwear of one's own is worn, see drawUnderwear()
function lookOf(w, small = "") {
  const key = JSON.stringify([small, w.age, w.sex, w.tall, w.wide, w.grip, w.hair, w.top, w.low, w.shoe, w.face]);
  let L = LOOKS.get(key);
  if (L) return L;
  const b = tailor(w);
  b.small = small;
  L = { key, stiff: b.stiff, soft: b.soft };
  drawSkin(b);
  drawHead(b);
  drawUnderwear(b);
  drawClothes(b);
  LOOKS.set(key, L);
  if (LOOKS.size > 30) LOOKS.delete(LOOKS.keys().next().value);
  return L;
}
// What the functions below need to draw person w
function tailor(w) {
  const D = bodyData(),
    { V } = formOf(w),
    { arm, leg, up, W } = D,
    n = up.length * 3,
    R = D.ref.subarray(0, n),
    surface = (T, places = V) => {
      const P = places.subarray(0, n);
      return { T, P, N: outOf(T, P), R, W, arm, leg, up };
    },
    b = { w, D, V, surface, stiff: [], soft: [] };
  // Adds the part of a surface where where(i) is above 0, far(i) outside it. The light follows the new shape. With
  // `sameLight` it follows N, for a T that is only some of the triangles, or else it would show where they end
  b.layer = (to, k, name, s, where, far = () => 0, sameLight = false) => {
    const P = s.P.slice();
    for (let i = 0; i < P.length; i += 3) {
      const d = far(i / 3);
      for (let c = 0; c < 3; c++) P[i + c] += s.N[i + c] * d;
    }
    const q = cutOut({ ...s, P, N: sameLight ? s.N : outOf(s.T, P) }, where);
    if (q.T.length) to.push({ k, name, T: q.T, P: q.P, N: q.N, W: q.W, rest: Float32Array.from(eachCorner(q.T, q.R)) });
  };
  b.skin = surface(D.parts.skin);
  // the body of a grown-up without a top is skin and underwear
  b.bareTop = grown(w) && w.top == "none";
  // Where the skin of the arms and neck meets that of the body: -1 on the body, 1 past it. They slide in under
  // each other there, so no edge shows
  b.seam = (i) => cl(Math.max((arm[i] - 0.05) * 4, (up[i] - 0.97) * 14), -1, 1);
  return b;
}
// arms, legs, neck and head, a little further in than the hems
function drawSkin({ w, D, skin, layer, bareTop, seam, stiff, soft }) {
  const { arm, leg, up } = D,
    under = 0.12,
    sleeve = SLEEVE[w.top],
    long = LEG[w.low],
    arms = bareTop ? (i) => (leg[i] < 0.1 ? seam(i) + 0.9 : -1) : (i) => arm[i] - sleeve + under,
    legs = w.shoe == "none" ? (i) => leg[i] - long + under : (i) => Math.min(leg[i] - long + under, 1.95 - leg[i]),
    neck = bareTop ? () => -1 : (i) => (leg[i] < 0 && arm[i] < 0 ? (up[i] - COLLAR) * 5 + 0.5 : -1),
    shown = (i) => Math.max(arms(i), legs(i), neck(i)),
    far = bareTop ? (i) => (leg[i] < 0.1 ? 0.03 * Math.min(seam(i), 0) : 0) : undefined;
  for (const [k, T] of Object.entries(D.stiff)) layer(k ? stiff : soft, k || "head", "skin", { ...skin, T }, shown, far, true);
}
// The suit, moved in to where the skin is. In the middle of the body, where there is no skin, it moves as much as
// it usually does
function tightSuit({ D, skin, surface }) {
  const suit = surface(D.parts.tights),
    P = suit.P.slice(),
    usual = -0.08;
  for (const [i, [j, near]] of D.under) {
    let gap = 0;
    for (let c = 0; c < 3; c++) gap += (skin.P[j * 3 + c] - suit.P[i * 3 + c]) * skin.N[j * 3 + c];
    const far = usual + near * (cl(gap, -0.25, 0.05) - usual);
    for (let c = 0; c < 3; c++) P[i * 3 + c] += suit.N[i * 3 + c] * far;
  }
  return surface(suit.T, P);
}
// Above 0 where the sports top is on surface s: a round neck and wide straps
// or with `small` only a band that a bra covers
const inTop = (s, small) => (i) =>
  small
    ? Math.min((s.up[i] - 0.55) * 4, (s.R[i * 3 + 2] < 0 ? 0.68 : 0.57) * 4 - s.up[i] * 4, -0.3 - s.arm[i])
    : Math.min((s.up[i] - 0.42) * 4, (0.8 + 0.55 * s.R[i * 3] ** 2 - s.up[i]) * 4, -0.3 - s.arm[i]);
// Above 0 where small briefs are on surface s, which those of one's own cover
const inBriefs = (s, low) => (i) => Math.min(s.R[i * 3 + 1] - low - 0.6 * Math.max(Math.abs(s.R[i * 3]) - 0.3, 0), low + 0.55 - s.R[i * 3 + 1]);
// What a grown-up has on where no clothes are chosen. There is no body under it, so under underwear of one's own
// it stays, but small and in the same color
function drawUnderwear(b) {
  const { w, layer, bareTop, soft } = b,
    bareLegs = grown(w) && w.low == "none";
  if (!bareTop && !bareLegs) return;
  const suit = tightSuit(b),
    small = bareLegs && b.small.includes("hips");
  if (bareTop) {
    drawTorso(b, suit);
    if (w.sex == "f") drawSportsTop(b, suit);
  }
  if (small) {
    const middle = suit.T.filter((i) => Math.abs(suit.R[i * 3]) < 0.15),
      inside = inBriefs(suit, Math.min(...middle.map((i) => suit.R[i * 3 + 1])));
    layer(soft, "hips", "low", suit, inside, undefined, true);
    layer(soft, "head", "skin", suit, (i) => Math.min(0.1 - inside(i), LEG.none + 0.04 - suit.leg[i], (WAIST - suit.up[i]) * 4), undefined, true);
  } else if (bareLegs) layer(soft, "hips", "low", suit, (i) => Math.min(LEG.none - suit.leg[i], (WAIST - suit.up[i]) * 4), () => 0.04, true);
}
// the skin between the neck, the arms and the waist. There is none under the underwear
function drawTorso({ w, D, skin, layer, seam, soft, small }, suit) {
  const top = inTop(suit, small.includes("bust")),
    besideTop = w.sex == "f" ? (i) => 0.1 - top(i) : () => 9,
    shown = (i) => Math.min(0.9 - seam(i), (suit.up[i] - 0.14) * 4, besideTop(i)),
    // the same light as on the arms and neck where they meet
    N = suit.N.map((v, n) => {
      const i = (n / 3) | 0,
        [j, near] = D.under.get(i) || [0, 0];
      return v + (skin.N[j * 3 + (n % 3)] - v) * near * cl(seam(i) + 1, 0, 1);
    });
  layer(soft, "head", "skin", { ...suit, N }, shown, (i) => -0.03 * Math.max(seam(i), 0), true);
}
function drawSportsTop({ layer, soft, small }, suit) {
  const { T } = suit,
    little = small.includes("bust"),
    inside = (i) => inTop(suit, little)(i) > 0,
    whole = [],
    edge = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = [T[t], T[t + 1], T[t + 2]],
      n = a.filter(inside).length;
    if (n) (n == 3 ? whole : edge).push(...a);
  }
  // smaller triangles along the edge make a rounder neck
  const s = finer(finer({ ...suit, T: edge }));
  layer(soft, "chest", "top", { ...s, T: whole.concat(s.T) }, inTop(s, little), () => (little ? 0.02 : 0.05), true);
}
// the clothes that are chosen, and the suit of those who are not grown up
function drawClothes({ w, D, V, surface, layer, bareTop, soft }) {
  const { arm, leg, up, parts } = D,
    T = parts.tights,
    long = LEG[w.low],
    sleeve = SLEEVE[w.top],
    skirt = w.low == "skirt" || w.low == "gown",
    hanging = blend(T, V.slice(0, up.length * 3), 3, 5),
    // `even` is how evenly it hangs at each point, from 0 for tight to 1
    cloth = (k, name, even, far, where) => {
      const P = hanging.map((v, i) => V[i] + (v - V[i]) * even((i / 3) | 0));
      layer(soft, k, name, surface(T, P), where, far);
    };
  if (!grown(w) || w.low != "none") {
    const wide = { long: (i) => 0.09 + 0.13 * cl(leg[i], 0, 1.6), shorts: (i) => 0.09 + 0.2 * cl(leg[i], 0, 1) }[w.low];
    cloth("hips", "low", wide ? (i) => cl(leg[i] * 3, 0, 1) : () => 0.9, wide || (() => 0.03), (i) => Math.min(long - leg[i], (WAIST - up[i]) * 4));
  }
  if (!bareTop) {
    const loose = w.top == "tee" || w.top == "long",
      from = skirt ? 0.2 : loose ? 0.02 : 0.13;
    cloth(
      "chest",
      "top",
      loose ? (i) => cl((up[i] - 0.25) * 5, 0, 1) : () => 0.5,
      loose ? (i) => 0.12 + 0.06 * cl(arm[i], 0, 1) + 0.2 * cl(0.45 - up[i], 0, 0.45) : () => 0.045,
      (i) => Math.min((COLLAR - up[i]) * 4, sleeve - arm[i], (up[i] - from) * 4),
    );
  }
  if (w.shoe != "none") cloth("foot.l", "shoe", () => 0.8, () => 0.1, (i) => leg[i] - 1.88);
  if (skirt) layer(soft, "hips", "skirt", surface(parts.skirt), (i) => (w.low == "gown" ? 1.8 : 0.85) - leg[i], () => 0.08);
}
// Eyebrows, lips, hair and beard. Each grows out of the skin of the head where a function of x, y and z in the
// model is above 0. `x` is how far from the middle, and the face is where z is below 0
function drawHead({ w, D, skin, surface, layer, stiff }) {
  const { arm, ref, parts } = D,
    [eyeX, eyeY] = D.jointOf(ref, "eye.l"),
    // 1 in the middle of an oval, and 0 at its edge
    oval = (x, y, wide, high) => 1 - (x / wide) ** 2 - (y / high) ** 2,
    grow = (name, where, far, times) => {
      const at = (i, R) => where(Math.abs(R[i * 3]), R[i * 3 + 1], R[i * 3 + 2]),
        near = (i) => ref[i * 3 + 1] > 5.9 && arm[i] < 0 && at(i, ref) > -0.4,
        T = [];
      for (let t = 0; t < parts.skin.length; t += 3) {
        const a = parts.skin.subarray(t, t + 3);
        if (a.some(near)) T.push(...a);
      }
      // smaller triangles, for a rounder edge
      let s = { ...skin, T };
      for (; times--; ) s = finer(s);
      const { R } = s;
      layer(stiff, "head", name, s, (i) => at(i, R), (i) => far(cl(at(i, R), 0, 1), R[i * 3], R[i * 3 + 1], R[i * 3 + 2]));
    };
  // eyebrows
  grow("hair", (x, y, z) => (z < -0.5 ? oval(x - eyeX - 0.03, y - eyeY - 0.27 + 0.6 * (x - eyeX) ** 2, 0.25, 0.03) : -9), () => 0.012, 2);
  grow("lips", (x, y, z) => (z < -1.1 ? oval(x, y - 6.725, 0.27, 0.075) : -9), () => 0.004, 2);
  if (w.hair != "none") {
    const above = (x, y, z) => y - along(HAIRLINE, -z),
      thick = { curly: 0.3, long: 0.2, short: 0.16, thin: 0.07 }[w.hair] || 0.12,
      curls = (x, y, z) => 1 + 0.35 * Si(x * 17) * Si(y * 17) * Si(z * 17),
      strands = (x, y, z) => 1 + 0.12 * Si(Math.atan2(x, z + 0.2) * 40),
      waves = w.hair == "curly" ? curls : strands;
    grow("hair", w.hair == "thin" ? (x, y, z) => Math.min(above(x, y, z), 7.75 - y) : above, (g, x, y, z) => 0.02 + thick * Math.min(1, g * 3) * waves(x, y, z), 2);
  }
  if (w.face == "beard" || w.face == "both") {
    const beard = (x, y, z) => (z < -0.35 ? Math.min(6.85 - y + 0.5 * cl(x - 0.35, 0, 0.6), y - 6.25, 9) : -9);
    grow("hair", beard, (g) => 0.02 + 0.1 * Math.min(1, g * 4), 1);
  }
  layer(stiff, "head", "lash", surface(parts.lash), () => 1);
  if (w.hair == "long") layer(stiff, "head", "hair", surface(parts.hair), (i) => Math.min(ref[i * 3 + 1] - 4.9, 0.35 + ref[i * 3 + 2]), () => 0.1);
}
const BODIES = new Map(); // the parts that were bent last
// The parts from make() as shapes from -1 to 1 around their middle c. They are kept under `key`
function boxed(key, make) {
  let list = BODIES.get(key);
  if (list) return list;
  list = make().map(({ k, name, T, P, N, skin, rest }, n) => {
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    P.forEach((v, i) => {
      lo[i % 3] = Math.min(lo[i % 3], v);
      hi[i % 3] = Math.max(hi[i % 3], v);
    });
    const c = mix3(lo, hi, 0.5),
      b = sub3(hi, c).map((v) => Math.max(v, 1e-3)),
      tris = eachCorner(T, P.map((v, i) => (v - c[i % 3]) / b[i % 3]));
    if (N) tris.N = eachCorner(T, N);
    return { k, name, c, flesh: { key: key + n, b, tris, skin, rest } };
  });
  BODIES.set(key, list);
  if (BODIES.size > 60) BODIES.delete(BODIES.keys().next().value);
  return list;
}
// darker and redder than the skin
const lipsOf = (skin) => {
  const [r, g, b] = skin.slice(1).match(/../g).map((v) => parseInt(v, 16)),
    hex = (v) => Math.round(v).toString(16).padStart(2, "0");
  return "#" + hex(r * 0.9) + hex(g * 0.74) + hex(b * 0.74);
};
// The shapes n as they are drawn: a person gets a body instead of the pieces
function smoothPeople(n) {
  if (!n.some((o) => o.limb)) return n;
  if (!hasBody()) {
    // shown as soon as it is there
    loadBody();
    return n;
  }
  const out = new Set(n);
  for (const a of Object.values(Object.groupBy(n.filter((o) => o.limb && o.g), (o) => o.g))) {
    const by = byPiece(a),
      hips = by.get("hips");
    // not two people in one group, or someone with a piece gone
    if (by.size < a.length || !hips?.who || !BODY.pieces.every((k) => by.has(k))) continue;
    for (const o of a) out.delete(o);
    const garments = n.filter((o) => o.g == hips.g && canWear(o));
    for (const o of garments) out.delete(o);
    // underwear is only shown on grown-ups
    for (const o of onePerson(by, garments.filter((o) => grown(hips.who) || !isUnder(o)))) out.add(o);
  }
  return [...out];
}
// The shapes that draw one person, from the pieces in `by` and the models that are worn
function onePerson(by, garments) {
  const hips = by.get("hips"),
    w = hips.who,
    { at } = formOf(w),
    { M, f } = standOf(hips, by),
    worn = Object.fromEntries(garments.filter(isUnder).map((o) => [o.worn.fit.on, o])),
    look = lookOf(w, Object.keys(worn).sort().join()),
    key = look.key + JSON.stringify([f, M]),
    hair = by.get("hair")?.mat || fullMat({ a: hairOf(w), gloss: 0.35 }),
    // the other parts look like the piece they belong to
    mats = { hair, skirt: hips.mat, lips: fullMat({ a: lipsOf(w.skin), gloss: 0.35 }), lash: fullMat({ a: "#1c1614", gloss: 0.1 }), ...(worn.bust && w.top == "none" && { top: worn.bust.mat }), ...(worn.hips && w.low == "none" && { low: worn.hips.mat }) },
    out = [],
    add = (o, more) => {
      const q = { ...o, ...more };
      delete q.twist;
      delete q.curve;
      out.push(q);
    },
    // a part that was made in the numbers of the piece `on`, which is g times as large
    place = (o, { name, c, flesh }, on, g, more) =>
      add(o, {
        type: "flesh",
        flesh,
        ...more,
        p: turn3(rotOf(on), c).map((v, i) => on.p[i] + v * g),
        s: flesh.b.map((v) => v * g),
        rx: on.rx,
        ry: on.ry,
        rz: on.rz,
        ...(mats[name] && { mat: mats[name] }),
      });
  // what never bends is made once, and follows its own piece
  const still = boxed(look.key, () => {
      const away = (k) => sub3(at[k].c, at.hips.c),
        standing = bonesOf(w, Object.fromEntries(BODY.pieces.map((k) => [k, { R: ONE, p: away(k) }])), 1);
      return look.stiff.map((q) => {
        const { P, N } = bend(q.P, q.W, standing, q.N),
          d = away(q.k);
        return { ...q, N, P: P.map((v, i) => v - d[i % 3]) };
      });
    }),
    moving = boxed(key, () => {
      const B = bonesOf(w, M, f);
      return look.soft.map((q) => ({ ...q, ...bend(q.P, q.W, B, q.N) }));
    });
  for (const q of still) place(by.get(q.k), q, by.get(q.k), f, { paint: hips.paint });
  for (const q of moving) place(by.get(q.k), q, hips, 1, { paint: hips.paint });
  for (const o of garments) {
    const Q = tied(o);
    place(o, boxed(Q.key + key, () => [{ ...wornOn(Q, w, M, f), skin: Q.skin, rest: Q.local }])[0], hips, 1);
  }
  addToHead(w, by.get("head"), f, hair, add);
  return out;
}
// the eyes, and hair and glasses that are ordinary shapes
function addToHead(w, head, f, hair, add) {
  const { at, u, V } = formOf(w),
    D = bodyData(),
    turn = rotOf(head),
    size = u * f,
    r = BODY.eye,
    // something at p in the model
    on = (p, s, type, mat, more) => {
      const q = sub3(p, at.head.j).map((v, i) => at.head.J[i] + v * u - at.head.c[i]);
      add(head, { type, mat, s: s.map((v) => v * size), p: turn3(turn, q).map((v, i) => head.p[i] + v * f), ...more });
    },
    eyes = ["l", "r"].map((d) => D.jointOf(V, "eye." + d)),
    behind = (y, z) => [0, at.head.j[1] + y, at.head.j[2] + z];
  for (const [x, y, z] of eyes) {
    on([x, y, z], [r, r, r], "sphere", fullMat({ a: "#efe9e2", gloss: 0.8 }));
    on([x, y, z - 0.9 * r], [r * 0.47, r * 0.47, r * 0.13], "sphere", fullMat({ a: w.eyeC, gloss: 1 }));
    on([x, y, z - 0.985 * r], [r * 0.2, r * 0.2, r * 0.07], "sphere", fullMat({ a: "#0a0808", gloss: 1 }));
  }
  if (w.hair == "bun") on(behind(1.15, 1.15), [0.42, 0.4, 0.38], "sphere", hair);
  if (w.hair == "tail") {
    on(behind(1, 1.12), [0.2, 0.2, 0.2], "sphere", hair);
    on(behind(0.2, 1.3), [0.24, 0.85, 0.22], "sphere", hair);
  }
  if (w.face == "glasses" || w.face == "both") {
    const metal = fullMat({ a: "#2a2a2e", gloss: 0.8 }),
      ahead = anglesOf(mul3(turn, rotOf({ rx: 90, ry: 0, rz: 0 })));
    for (const [x, y, z] of eyes) {
      const side = Math.sign(x);
      on([x * 1.05, y - 0.03, z - 0.33], [0.27, 0.02, 0.22], "tube", metal, { edge: 0.1, ...ahead });
      on([side * 0.78, y + 0.03, z + 0.25], [0.015, 0.02, 0.58], "box", metal);
      on([side * 0.69, y + 0.03, z - 0.33], [0.1, 0.02, 0.02], "box", metal);
    }
    const [, y, z] = eyes[0];
    on([0, y, z - 0.35], [0.07, 0.02, 0.02], "box", metal);
  }
}
// the piece of a person that was hit at point p, since the body is drawn as one
function limbAt(o, p) {
  if (!o?.limb || !o.g) return o;
  const far = (q) => Math.hypot(...turn3(flip3(rotOf(q)), sub3(p, q.p)).map((v, i) => v / q.s[i]));
  return S.o.filter((q) => q.g == o.g && q.limb).reduce((x, q) => (far(q) < far(x) ? q : x), o);
}
