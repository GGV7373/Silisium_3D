"use strict";
// ---------- people ----------
// A person is a group of ordinary shapes, so the website shows and renders it like everything else.
// Only the program has the buttons that make and change one. Every piece has `limb`:
//   k    what it is, with .l or .r for the side
//   up   the piece it hangs on. The hips have none
//   j    the joint between them, where the piece itself goes from -1 to 1
// The hips also have `who`, everything that was chosen. bodyOf() makes the pieces from it.
// A person looks towards -z, where the camera is at first, so the left hand is at +x.
const SKINS = ["#f3cfb3", "#e3b08c", "#c68b62", "#a0683f", "#7a4a2b", "#4f2f1d"],
  HAIR = { short: "Short", long: "Long", bun: "In a bun", tail: "Ponytail", curly: "Curly", thin: "Thin on top", none: "None" },
  // without clothes everybody wears a plain, tight suit, since nobody can be naked here
  SUIT = "#a9a69e",
  TOPS = { none: "None", tank: "Sleeveless", tee: "T-shirt", long: "Long sleeves" },
  LOWS = { none: "None", long: "Trousers", shorts: "Shorts", skirt: "Skirt", gown: "Long skirt" },
  SHOES = { none: "None", shoes: "Shoes" },
  FACES = { none: "None", beard: "Beard", glasses: "Glasses", both: "Beard and glasses" },
  WHO = () => ({ age: 30, sex: "m", tall: 1, wide: 1, grip: 0.3, skin: SKINS[1], hair: "short", hairC: "", top: "none", topC: "#2f6fb0", low: "none", lowC: "#2e3440", shoe: "none", shoeC: "#3a2a20", eyeC: "#4a3524", face: "none" }),
  PEOPLE = {
    Boy: { age: 8 },
    Girl: { age: 8, sex: "f", hair: "tail" },
    "Young man": { age: 20, hair: "curly" },
    "Young woman": { age: 20, sex: "f", hair: "long" },
    Man: { age: 45, face: "beard" },
    Woman: { age: 45, sex: "f", hair: "bun" },
    "Old man": { age: 78, hair: "thin", face: "glasses" },
    "Old woman": { age: 78, sex: "f", hair: "bun", face: "glasses" },
  };
function cleanWho(q) {
  const w = WHO(),
    one = (k, opt) => (w[k] = Object.hasOwn(opt, q[k]) ? q[k] : w[k]);
  w.age = num(q.age, 3, 100, 30);
  w.tall = num(q.tall, 0.8, 1.2, 1);
  w.wide = num(q.wide, 0.7, 1.6, 1);
  w.grip = num(q.grip, 0, 1, 0.3);
  one("sex", { m: 1, f: 1 });
  one("hair", HAIR);
  one("top", TOPS);
  one("low", LOWS);
  one("shoe", SHOES);
  one("face", FACES);
  for (const k of ["skin", "hairC", "topC", "lowC", "shoeC", "eyeC"]) if (hx6(q[k])) w[k] = q[k];
  return w;
}
const LIMB = /^[a-z]{1,8}(\.[lr])?$/,
  cleanLimb = (o) =>
    LIMB.test(o.limb?.k)
      ? {
          limb: { k: o.limb.k, ...(LIMB.test(o.limb.up) ? { up: o.limb.up } : {}), j: v3(o.limb.j, -50, 50, 0) },
          ...(o.who && !o.limb.up ? { who: cleanWho(o.who), ...cleanAct(o.act) } : {}),
        }
      : {};
// ---------- the body ----------
// the value at x on a line through [x, y] points
function along(a, x) {
  const i = cl(a.findLastIndex((q) => q[0] <= x), 0, a.length - 2),
    [[p, u], [q, v]] = [a[i], a[i + 1]];
  return u + (v - u) * cl((x - p) / (q - p), 0, 1);
}
const sub3 = (a, b) => a.map((v, i) => v - b[i]),
  dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// the shortest turn from direction a to b
function turnTo(a, b) {
  const l = Math.hypot(...a) * Math.hypot(...b),
    c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    w = l + dot3(a, b),
    n = Math.hypot(...c, w);
  return n < 1e-9 ? [1, 0, 0, 0, -1, 0, 0, 0, -1] : matOf([...c.map((v) => v / n), w / n]);
}
// The body is a real model, see data/people.js. It is large, so the page does not wait for it
const hasBody = () => typeof BODY != "undefined";
let bodyOn; // the loading of it
const loadBody = () =>
  (bodyOn ||= hasBody()
    ? Promise.resolve()
    : new Promise((done) => {
        const s = el("script", { src: "js/body.js" });
        s.onload = () => {
          done();
          panel();
          touch();
        };
        s.onerror = () => {
          bodyOn = null;
          done();
          say("A part of the program could not be loaded. Try again.");
        };
        document.head.append(s);
      }));
let bodyNow;
function bodyData() {
  if (bodyNow) return bodyNow;
  const { n, size, pieces, joints } = BODY,
    // the model looks the other way
    points = (t) => Float32Array.from(new Int16Array(un64(t).buffer), (v, i) => ((v / 32767) * size) * (i % 3 == 2 ? -1 : 1)),
    shapes = Object.fromEntries(Object.entries(BODY.shapes).map(([k, t]) => [k, points(t)])),
    parts = Object.fromEntries(
      Object.entries(BODY.parts).map(([k, t]) => {
        const q = new Uint16Array(un64(t).buffer),
          out = new Uint32Array((q.length / 4) * 6);
        for (let i = 0, o = 0; i < q.length; i += 4) for (const c of [0, 2, 1, 0, 3, 2]) out[o++] = q[i + c];
        return [k, out];
      }),
    ),
    bones = un64(BODY.bones),
    stiff = { "": [] },
    ref = shapes.myoung.map((v, i) => (v + shapes.fyoung[i]) / 2),
    jointOf = (P, k) => Array.from(P.subarray((n + joints.indexOf(k)) * 3, (n + joints.indexOf(k)) * 3 + 3)),
    // Where each point is on the body, for hems: `arm` is 1 at the elbow and 2 at the wrist, `leg` the same
    // for the knee and the ankle, and `up` goes from 0 at the hips to 1 at the neck
    arm = new Float32Array(n),
    leg = new Float32Array(n),
    up = new Float32Array(n),
    part = (i, r) => [0, 1, 2, 3].reduce((s, q) => s + (r.test(pieces[bones[i * 8 + q]]) ? bones[i * 8 + 4 + q] / 255 : 0), 0),
    [S, E, W, H, K, A] = ["arm.l", "fore.l", "hand.l", "thigh.l", "shin.l", "foot.l"].map((k) => jointOf(ref, k)),
    neck = jointOf(ref, "neck")[1];
  for (let i = 0; i < n; i++) {
    const p = [Math.abs(ref[i * 3]), ref[i * 3 + 1], ref[i * 3 + 2]],
      on = (a, b) => dot3(sub3(p, a), sub3(b, a)) / dot3(sub3(b, a), sub3(b, a)),
      wa = part(i, /^(arm|fore|hand)/),
      low = part(i, /^(fore|hand)/) > part(i, /^arm/);
    arm[i] = Math.min(low ? 1 + Math.max(on(E, W), 0) : Math.min(on(S, E), 1), wa * 4 - 1);
    leg[i] = wa > 0.3 ? -1 : p[1] > K[1] ? (H[1] - p[1]) / (H[1] - K[1]) : 1 + (K[1] - p[1]) / (K[1] - A[1]);
    up[i] = wa > 0.5 ? 0.85 : (p[1] - 0.25 * p[2] - H[1]) / (neck - H[1]);
  }
  // the skin that only one piece moves, by its name, and all the rest
  for (let t = 0; t < parts.skin.length; t += 3) {
    const a = parts.skin.subarray(t, t + 3),
      k = bones[a[0] * 8];
    (stiff[a.every((i) => bones[i * 8] == k && bones[i * 8 + 4] > 253) ? pieces[k] : ""] ??= []).push(...a);
  }
  return (bodyNow = { stiff, hands: BODY.hands.map(points), shapes, parts, bones, ref, jointOf, arm, leg, up });
}
// Only grown-ups get the shape of a man or a woman. Everybody younger grows towards the same plain body
function bodyShape({ age, sex, wide, grip }) {
  const { shapes } = bodyData(),
    grow = sex == "f" && age < 18 ? "m" : sex,
    old = cl((age - 35) / 55, 0, 1),
    t = cl((age - 10) / 9, 0, 1),
    young = age < 10 ? cl((10 - age) / 9, 0, 1) : 0,
    out = new Float32Array(shapes.myoung.length),
    add = (k, f) => {
      if (f) shapes[k].forEach((v, i) => (out[i] += v * f));
    };
  add(sex + "baby", young);
  add(sex + "child", (1 - young) * (1 - t));
  add(grow + "young", t * (1 - old));
  add(grow + "old", t * old);
  const [w, f] = wide > 1 ? ["max", (wide - 1) / 0.6] : ["min", (1 - wide) / 0.3];
  for (const [k, q] of [[sex + "child", 1 - t], [grow + "young", t]]) {
    add(k + w, q * f);
    add(k, -q * f);
  }
  // the hands of a child are smaller
  const { hands, jointOf } = bodyData(),
    reach = (P) => Math.hypot(...sub3(jointOf(P, "hand.l"), jointOf(P, "fore.l"))),
    small = reach(out) / reach(hands[0]),
    [a, b, x] = grip < 0.4 ? [0, 1, grip / 0.4] : [1, 2, (grip - 0.4) / 0.6];
  return out.map((v, i) => v + (hands[a][i] + (hands[b][i] - hands[a][i]) * x - hands[0][i]) * small);
}
const HANG = { chest: "hips", neck: "chest", head: "neck", arm: "chest", fore: "arm", hand: "fore", thigh: "hips", shin: "thigh", foot: "shin" },
  hangs = (k) => {
    const [n, d] = k.split("."),
      up = HANG[n];
    return up && d && !/^(hips|chest)$/.test(up) ? up + "." + d : up;
  };
// What only depends on age, sex and size: the points V of the model, how large 1 is there, and where every
// piece is when the arms and legs hang straight down
const forms = new Map();
function formOf(w) {
  const key = [w.age, w.sex, w.tall, w.wide, w.grip].join();
  let F = forms.get(key);
  if (F) return F;
  const D = bodyData(),
    V = bodyShape(w),
    H = (w.sex == "m" ? 1.78 : 1.66) * w.tall * along([[3, 0.54], [5, 0.62], [8, 0.73], [11, 0.83], [14, 0.93], [18, 1], [60, 1], [100, 0.95]], w.age);
  let lo = 1e9,
    hi = -1e9;
  for (const i of D.parts.skin) {
    lo = Math.min(lo, V[i * 3 + 1]);
    hi = Math.max(hi, V[i * 3 + 1]);
  }
  const u = H / (hi - lo),
    J = (k) => (k == "hips" ? mix3(D.jointOf(V, "thigh.l"), D.jointOf(V, "thigh.r"), 0.5) : D.jointOf(V, k == "chest" ? "waist" : k)),
    at = {};
  for (const k of BODY.pieces) {
    const [n, d] = k.split("."),
      up = at[hangs(k)],
      j = J(k),
      before = up?.base || ONE,
      next = { arm: "fore.", fore: "hand.", thigh: "shin.", shin: "foot." }[n],
      // arms and legs hang straight down
      base = next ? mul3(turnTo(turn3(before, sub3(J(next + d), j)), [0, -1, 0]), before) : n == "hand" ? before : ONE,
      // the thumbs point ahead
      A = /^(fore|hand)$/.test(n) ? mul3(rotOf({ rx: 0, ry: (n == "hand" ? 32 : 16) * (d == "l" ? -1 : 1), rz: 0 }), base) : base;
    at[k] = { j, base, A, J: up ? turn3(up.A, sub3(j, up.j)).map((v, i) => up.J[i] + v * u) : j.map((v, i) => (v - (i == 1 ? lo : 0)) * u), lo: [9, 9, 9], hi: [-9, -9, -9] };
  }
  for (const list of [D.parts.skin, D.parts.tights])
    for (const i of list) {
      const q = at[BODY.pieces[D.bones[i * 8]]],
        p = turn3(q.A, [0, 1, 2].map((c) => V[i * 3 + c] - q.j[c])).map((v, c) => q.J[c] + v * u);
      p.forEach((v, c) => {
        q.lo[c] = Math.min(q.lo[c], v);
        q.hi[c] = Math.max(q.hi[c], v);
      });
    }
  // the feet are on the floor
  const floor = Math.min(at["foot.l"].lo[1], at["foot.r"].lo[1]);
  for (const q of Object.values(at)) {
    q.c = mix3(q.lo, q.hi, 0.5);
    q.s = q.hi.map((v, c) => Math.max((v - q.lo[c]) / 2, 0.01));
    q.J[1] -= floor;
    q.c[1] -= floor;
  }
  F = { V, u, at };
  forms.set(key, F);
  if (forms.size > 30) forms.delete(forms.keys().next().value);
  return F;
}
const hairOf = (w) => w.hairC || (w.age > 68 ? "#dcd9d2" : w.age > 52 ? "#8d8880" : "#4a2f1d");
// The pieces of person w standing with the arms down, hips first and every piece after the one it hangs on:
// { k, up, J: the joint, c: the middle, s, type, mat, bend: how it is turned for this age }.
// They are what is moved, clicked and saved. smoothPeople() draws the body around them
function bodyOf(w) {
  const { at } = formOf(w),
    skin = fullMat({ a: w.skin, gloss: 0.18 }),
    cloth = (a) => fullMat({ a, gloss: 0.05, refl: 0 }),
    top = cloth(w.top == "none" ? SUIT : w.topC),
    low = cloth(w.low == "none" ? SUIT : w.lowC),
    shoe = w.shoe == "none" ? skin : cloth(w.shoeC),
    old = cl((w.age - 60) / 30, 0, 1),
    bend = { chest: -9 * old, neck: -5 * old, head: 12 * old },
    out = BODY.pieces.map((k) => {
      const { J, c, s } = at[k],
        n = k.split(".")[0];
      return { k, up: hangs(k), J, c, s, type: n == "foot" ? "box" : "sphere", mat: { chest: top, hips: low, foot: shoe }[n] || skin, ...(bend[n] ? { bend: rotOf({ rx: bend[n], ry: 0, rz: 0 }) } : {}) };
    });
  if (w.hair != "none") {
    const { c, s } = at.head;
    out.push({ k: "hair", up: "head", J: c, c: [c[0], c[1] + s[1] * 0.25, c[2] + s[2] * 0.2], s: s.map((v) => v * 0.8), type: "sphere", mat: fullMat({ a: hairOf(w), gloss: 0.35 }) });
  }
  return out;
}
// ---------- drawing people ----------
// how far down clothes go, see bodyData(): on arms for tops, and on legs below
const SLEEVE = { none: 0.24, tank: -0.12, tee: 0.62, long: 1.93 },
  LEG = { none: 0.36, long: 1.9, shorts: 0.82, skirt: 0.36, gown: 0.36 },
  COLLAR = 1.03,
  // the lowest hair, from the back of the head to the front
  HAIRLINE = [[-1, 6.4], [-0.1, 6.6], [0.02, 7], [0.1, 7.5], [0.5, 7.52], [0.58, 7.3], [0.72, 7.6], [0.95, 7.95], [1.4, 8.1]];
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
// evens out the places P, so cloth does not show every fold of the body
function soften(T, P, times) {
  for (; times--; ) {
    const s = new Float32Array(P.length),
      n = new Uint16Array(P.length / 3);
    for (let t = 0; t < T.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = T[t + e],
          b = T[t + ((e + 1) % 3)];
        for (let k = 0; k < 3; k++) s[a * 3 + k] += P[b * 3 + k];
        n[a]++;
      }
    for (let i = 0; i < n.length; i++) if (n[i]) for (let k = 0; k < 3; k++) P[i * 3 + k] += (s[i * 3 + k] / n[i] - P[i * 3 + k]) * 0.5;
  }
  return P;
}
// The triangles T as four each. The points in the arrays A get the ones between them, with 1 or 3 numbers each
function finer(T, A) {
  const out = [],
    from = [],
    mid = new Map(),
    n = A[0].length / 3,
    half = (a, b) => {
      const k = Math.min(a, b) * 1e6 + Math.max(a, b);
      if (!mid.has(k)) mid.set(k, n + from.push([a, b]) - 1);
      return mid.get(k);
    };
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]],
      [x, y, z] = [half(a, b), half(b, c), half(c, a)];
    out.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  return [
    out,
    ...A.map((P) => {
      const s = P.length / n,
        Q = new Float32Array(P.length + from.length * s);
      Q.set(P);
      from.forEach(([a, b], i) => {
        for (let k = 0; k < s; k++) Q[(n + i) * s + k] = (P[a * s + k] + P[b * s + k]) / 2;
      });
      return Q;
    }),
  ];
}
// The triangles T with places P where f(point) is above 0, cut off exactly there: { p, n, rest } with
// 9 numbers each, where `rest` is the place in R, which is the same for every pose and age
function cutAt(T, P, N, f, R) {
  const p = [],
    n = [],
    rest = [],
    put = ([i, j, t]) => {
      for (let k = 0; k < 3; k++) {
        p.push(P[i * 3 + k] + (P[j * 3 + k] - P[i * 3 + k]) * t);
        n.push(N[i * 3 + k] + (N[j * 3 + k] - N[i * 3 + k]) * t);
        rest.push(R[i * 3 + k] + (R[j * 3 + k] - R[i * 3 + k]) * t);
      }
    };
  for (let t = 0; t < T.length; t += 3) {
    const out = [];
    for (let e = 0; e < 3; e++) {
      const a = T[t + e],
        b = T[t + ((e + 1) % 3)],
        x = f(a),
        y = f(b);
      if (x > 0) out.push([a, a, 0]);
      if (x > 0 != y > 0) out.push([a, b, x / (x - y)]);
    }
    for (let k = 2; k < out.length; k++) [out[0], out[k - 1], out[k]].forEach(put);
  }
  return { p, n, rest: Float32Array.from(rest) };
}
// The parts of person w as { k: the piece it belongs to, name, p, n }, in the numbers of the hips. `M` has the
// turn R and the place p of every piece there, and f is the size compared to bodyOf(). Most of the head,
// hands and feet never bends, so with `stiff` it gives only those parts, and else only the others
function bodyParts(w, M, f, stiff) {
  const D = bodyData(),
    { V, u } = formOf(w),
    { arm, leg, up, ref, parts } = D,
    B = bonesOf(w, M, f),
    posed = (T, P = V) => {
      const out = new Float32Array(D.up.length * 3),
        done = new Uint8Array(D.up.length);
      for (const i of T) {
        if (done[i]) continue;
        done[i] = 1;
        const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
        for (let q = 0; q < 4; q++) {
          const g = D.bones[i * 8 + 4 + q] / 255;
          if (!g) continue;
          const { A, d } = B[D.bones[i * 8 + q]];
          for (let c = 0; c < 3; c++) out[i * 3 + c] += g * (A[c * 3] * p[0] + A[c * 3 + 1] * p[1] + A[c * 3 + 2] * p[2] + d[c]);
        }
      }
      return out;
    },
    size = u * f, // 1 in the model
    out = [],
    // a layer around the places P: far(i) from them, where f(i) is above 0
    layer = (k, T, P, N, far, f, name, R = ref) => {
      const Q = P.map((v, i) => v + N[i] * far((i / 3) | 0) * size),
        q = cutAt(T, Q, outOf(T, Q), f, R);
      if (q.p.length) out.push({ k, name, ...q });
    },
    sleeve = SLEEVE[w.top],
    long = LEG[w.low];
  // skin, a little further than the hems
  const P = posed(parts.skin),
    N = outOf(parts.skin, P);
  const bare = (i) => Math.max(arm[i] - sleeve + 0.12, w.shoe == "none" ? leg[i] - long + 0.12 : Math.min(leg[i] - long + 0.12, 1.95 - leg[i]), leg[i] < 0 && arm[i] < 0 ? (up[i] - COLLAR) * 5 + 0.5 : -1);
  for (const [k, T] of Object.entries(D.stiff)) if (stiff == (k != "")) layer(k || "head", T, P, N, () => 0, bare, "skin");
  if (stiff) {
    onHead();
    return out;
  }
  // clothes
  const T = parts.tights,
    // `soft` is how even it hangs at each point
    cloth = (k, soft, far, f, name) => {
      let Q = V;
      if (soft) {
        Q = soften(T, V.slice(0, D.up.length * 3), 5);
        Q.forEach((v, i) => (Q[i] = V[i] + (v - V[i]) * soft((i / 3) | 0)));
      }
      const c = posed(T, Q);
      layer(k, T, c, outOf(T, c), far, f, name);
    },
    trousers = w.low == "long",
    waist = 0.2;
  cloth("hips", trousers || w.low == "shorts" ? (i) => cl(leg[i] * 3, 0, 1) : () => 0.9, (i) => (trousers ? 0.09 + 0.13 * cl(leg[i], 0, 1.6) : w.low == "shorts" ? 0.09 + 0.2 * cl(leg[i], 0, 1) : 0.03), (i) => Math.min(long - leg[i], (waist - up[i]) * 4), "low");
  const loose = w.top == "tee" || w.top == "long";
  cloth("chest", loose ? (i) => cl((up[i] - 0.25) * 5, 0, 1) : () => 0.5, (i) => (loose ? 0.12 + 0.06 * cl(arm[i], 0, 1) + 0.2 * cl(0.45 - up[i], 0, 0.45) : 0.045), (i) => Math.min((COLLAR - up[i]) * 4, sleeve - arm[i], (up[i] - (w.low == "skirt" || w.low == "gown" ? 0.2 : loose ? 0.02 : 0.13)) * 4), "top");
  if (w.shoe != "none") cloth("foot.l", () => 0.8, () => 0.1, (i) => leg[i] - 1.88, "shoe");
  if (w.low == "skirt" || w.low == "gown") {
    const c = posed(parts.skirt);
    layer("hips", parts.skirt, c, outOf(parts.skirt, c), () => 0.08, (i) => (w.low == "gown" ? 1.8 : 0.85) - leg[i], "skirt");
  }
  return out;
  // hair, eyebrows and a beard grow on the head
  function onHead() {
  const [bx, by, bz] = D.jointOf(ref, "eye.l"),
    inHead = (g) => parts.skin.filter((_, i, a) => [0, 1, 2].some((e) => g(a[i - (i % 3) + e]) > -0.4)),
    X = (i, R) => Math.abs(R[i * 3]),
    grow = (g, far, name, times) => {
      let list = inHead((i) => (ref[i * 3 + 1] > 5.9 && arm[i] < 0 ? g(i, ref) : -9)),
        Q = P,
        n = N,
        R = ref.subarray(0, P.length);
      for (; times--; ) [list, Q, n, R] = finer(list, [Q, n, R]);
      layer("head", list, Q, n, (i) => far(cl(g(i, R), 0, 1), i, R), (i) => g(i, R), name, R);
    };
  grow((i, R) => (R[i * 3 + 2] < -0.5 ? 1 - ((X(i, R) - bx - 0.03) / 0.25) ** 2 - ((R[i * 3 + 1] - by - 0.27 + 0.6 * (X(i, R) - bx) ** 2) / 0.03) ** 2 : -9), () => 0.012, "hair", 2);
  grow((i, R) => (R[i * 3 + 2] < -1.1 ? 1 - (X(i, R) / 0.27) ** 2 - ((R[i * 3 + 1] - 6.725) / 0.075) ** 2 : -9), () => 0.004, "lips", 2);
  const line = (i, R) => R[i * 3 + 1] - along(HAIRLINE, -R[i * 3 + 2]);
  if (w.hair != "none") {
    const thick = { curly: 0.3, long: 0.2, short: 0.16, thin: 0.07 }[w.hair] || 0.12;
    grow(
      w.hair == "thin" ? (i, R) => Math.min(line(i, R), 7.75 - R[i * 3 + 1]) : line,
      (g, i, R) => 0.02 + thick * Math.min(1, g * 3) * (w.hair == "curly" ? 1 + 0.35 * Si(R[i * 3] * 17) * Si(R[i * 3 + 1] * 17) * Si(R[i * 3 + 2] * 17) : 1 + 0.12 * Si(Math.atan2(R[i * 3], R[i * 3 + 2] + 0.2) * 40)),
      "hair",
      2,
    );
  }
  if (w.face == "beard" || w.face == "both") grow((i, R) => (R[i * 3 + 2] < -0.35 ? Math.min(6.85 - R[i * 3 + 1] + 0.5 * cl(X(i, R) - 0.35, 0, 0.6), R[i * 3 + 1] - 6.25, 9) : -9), (g) => 0.02 + 0.1 * Math.min(1, g * 4), "hair", 1);
  const lash = posed(parts.lash);
  layer("head", parts.lash, lash, outOf(parts.lash, lash), () => 0, () => 1, "lash");
  if (w.hair == "long") {
    const c = posed(parts.hair);
    layer("head", parts.hair, c, outOf(parts.hair, c), () => 0.1, (i) => Math.min(ref[i * 3 + 1] - 4.9, 0.35 + ref[i * 3 + 2]), "hair");
  }
  }
}
const BODIES = new Map(); // the parts that were made last
// The shapes n as they are drawn: a person gets a body instead of the pieces
function smoothPeople(n) {
  if (!n.some((o) => o.limb)) return n;
  if (!hasBody()) {
    // shown as soon as it is there
    loadBody();
    return n;
  }
  const out = new Map(n.map((o) => [o, o]));
  for (const a of Object.values(Object.groupBy(n.filter((o) => o.limb && o.g), (o) => o.g))) {
    const by = new Map(a.map((o) => [o.limb.k, o])),
      hips = by.get("hips");
    // not two people in one group, or someone with a piece gone
    if (by.size < a.length || !hips?.who || !BODY.pieces.every((k) => by.has(k))) continue;
    const w = hips.who,
      { M, f } = standOf(hips, by),
      look = JSON.stringify([w.age, w.sex, w.tall, w.wide, w.grip, w.hair, w.top, w.low, w.shoe, w.face]),
      key = look + JSON.stringify([f, M]);
    const boxed = (key, make) => {
      let list = BODIES.get(key);
      if (list) return list;
      list = make().map((q, i) => {
        const lo = [1e9, 1e9, 1e9],
          hi = [-1e9, -1e9, -1e9];
        q.p.forEach((v, i) => {
          lo[i % 3] = Math.min(lo[i % 3], v);
          hi[i % 3] = Math.max(hi[i % 3], v);
        });
        const c = mix3(lo, hi, 0.5),
          b = sub3(hi, c).map((v) => Math.max(v, 1e-3)),
          tris = q.p.map((v, i) => (v - c[i % 3]) / b[i % 3]);
        tris.N = q.n;
        return { k: q.k, name: q.name, c, flesh: { key: key + i, b, tris, skin: q.skin, rest: q.rest } };
      });
      BODIES.set(key, list);
      if (BODIES.size > 60) BODIES.delete(BODIES.keys().next().value);
      return list;
    };
    for (const o of a) out.delete(o);
    const head = by.get("head"),
      { at, u, V } = formOf(w),
      RH = rotOf(head),
      size = u * f,
      add = (o, more) => {
        const q = { ...o, ...more };
        delete q.twist;
        delete q.curve;
        out.set(q, q);
      },
      // something on the head, at p in the model
      on = (p, s, type, mat, more) => add(head, { type, mat, s: s.map((v) => v * size), p: turn3(RH, sub3(p, at.head.j).map((v, i) => at.head.J[i] + v * u - at.head.c[i])).map((v, i) => head.p[i] + v * f), ...more }),
      hair = by.get("hair")?.mat || fullMat({ a: hairOf(w), gloss: 0.35 });
    const lips = fullMat({ a: "#" + w.skin.slice(1).match(/../g).map((v, i) => Math.round(parseInt(v, 16) * [0.9, 0.74, 0.74][i]).toString(16).padStart(2, "0")).join(""), gloss: 0.35 });
    const rest = formOf(w).at,
      still = boxed(look, () =>
        bodyParts(w, Object.fromEntries(BODY.pieces.map((k) => [k, { R: ONE, p: sub3(rest[k].c, rest.hips.c) }])), 1, true).map((q) => {
          // in the numbers of its own piece
          const d = sub3(rest[q.k].c, rest.hips.c);
          return { ...q, p: q.p.map((v, i) => v - d[i % 3]) };
        }),
      ).map((q) => [q, by.get(q.k), f]),
      soft = boxed(key, () => bodyParts(w, M, f, false)).map((q) => [q, hips, 1]);
    for (const [{ k, name, c, flesh }, on, g] of [...still, ...soft])
      add(by.get(k), {
        type: "flesh",
        flesh,
        paint: hips.paint,
        p: turn3(rotOf(on), c).map((v, i) => on.p[i] + v * g),
        s: flesh.b.map((v) => v * g),
        rx: on.rx,
        ry: on.ry,
        rz: on.rz,
        ...(name == "hair" ? { mat: hair } : name == "skirt" ? { mat: hips.mat } : name == "lips" ? { mat: lips } : name == "lash" ? { mat: fullMat({ a: "#1c1614", gloss: 0.1 }) } : {}),
      });
    for (const o of n)
      if (o.g == hips.g && canWear(o)) {
        out.delete(o);
        const Q = tied(o),
          [{ c, flesh }] = boxed(Q.key + key, () => [{ p: wornOn(Q, w, M, f), skin: Q.skin, rest: Q.local }]);
        add(o, { type: "flesh", flesh, p: turn3(rotOf(hips), c).map((v, i) => hips.p[i] + v), s: flesh.b.slice(), rx: hips.rx, ry: hips.ry, rz: hips.rz });
      }
    const D = bodyData(),
      r = BODY.eye;
    for (const d of ["l", "r"]) {
      const e = D.jointOf(V, "eye." + d),
        ahead = (z) => [e[0], e[1], e[2] - z * r];
      on(e, [r, r, r], "sphere", fullMat({ a: "#efe9e2", gloss: 0.8 }));
      on(ahead(0.9), [r * 0.47, r * 0.47, r * 0.13], "sphere", fullMat({ a: w.eyeC, gloss: 1 }));
      on(ahead(0.985), [r * 0.2, r * 0.2, r * 0.07], "sphere", fullMat({ a: "#0a0808", gloss: 1 }));
    }
    const back = (y, z) => [0, at.head.j[1] + y, at.head.j[2] + z];
    if (w.hair == "bun") on(back(1.15, 1.15), [0.42, 0.4, 0.38], "sphere", hair);
    if (w.hair == "tail") {
      on(back(1, 1.12), [0.2, 0.2, 0.2], "sphere", hair);
      on(back(0.2, 1.3), [0.24, 0.85, 0.22], "sphere", hair);
    }
    if (w.face == "glasses" || w.face == "both") {
      const metal = fullMat({ a: "#2a2a2e", gloss: 0.8 });
      for (const d of ["l", "r"]) {
        const e = D.jointOf(V, "eye." + d),
          x = Math.sign(e[0]);
        on([e[0] * 1.05, e[1] - 0.03, e[2] - 0.33], [0.27, 0.02, 0.22], "tube", metal, { edge: 0.1, ...anglesOf(mul3(RH, rotOf({ rx: 90, ry: 0, rz: 0 }))) });
        on([x * 0.78, e[1] + 0.03, e[2] + 0.25], [0.015, 0.02, 0.58], "box", metal);
        on([x * 0.69, e[1] + 0.03, e[2] - 0.33], [0.1, 0.02, 0.02], "box", metal);
      }
      on([0, D.jointOf(V, "eye.l")[1], D.jointOf(V, "eye.l")[2] - 0.35], [0.07, 0.02, 0.02], "box", metal);
    }
  }
  return [...out.values()];
}
// the piece of a person that was hit at point p, since the body is drawn as one
function limbAt(o, p) {
  if (!o?.limb || !o.g) return o;
  const far = (q) => Math.hypot(...turn3(flip3(rotOf(q)), sub3(p, q.p)).map((v, i) => v / q.s[i]));
  return S.o.filter((q) => q.g == o.g && q.limb).reduce((x, q) => (far(q) < far(x) ? q : x), o);
}
// ---------- poses ----------
// A pose is { p, R: place and turn of the hips, f: the size compared to bodyOf(), rel: turns of the other pieces }
const ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// where all the pieces of body B are in a pose: a Map of { p, R } by name
function standAt(B, { p, R, f, rel }) {
  const at = new Map();
  for (const q of B) {
    const up = at.get(q.up);
    if (!up) {
      at.set(q.k, { p, R, q });
      continue;
    }
    const T = mul3(mul3(up.R, q.bend || ONE), rel[q.k] || ONE),
      j = turn3(up.R, q.J.map((v, i) => (v - up.q.c[i]) * f)),
      d = turn3(T, q.c.map((v, i) => (v - q.J[i]) * f));
    at.set(q.k, { p: up.p.map((v, i) => v + j[i] + d[i]), R: T, q });
  }
  return at;
}
// the pose of pieces that stand like get(k), a stance
function poseOf(B, f, get) {
  const T = {},
    rel = {};
  for (const q of B) {
    const s = get(q.k);
    T[q.k] = s ? mul3(rotOf(s), flip3(q.R || ONE)) : T[q.up];
    if (q.up && s) rel[q.k] = mul3(flip3(mul3(T[q.up], q.bend || ONE)), T[q.k]);
  }
  return { p: get(B[0].k).p, R: T[B[0].k], f, rel };
}
// The shapes of body B in a pose
function piecesOf(B, pose) {
  const at = standAt(B, pose);
  return B.map((q) => {
    const { p, R } = at.get(q.k),
      own = q.R || ONE,
      j = turn3(flip3(own), q.J.map((v, i) => v - q.c[i])).map((v, i) => v / q.s[i]);
    return {
      ...O(q.type, [...p], q.s.map((v) => v * pose.f), q.mat),
      ...anglesOf(mul3(R, own)),
      limb: { k: q.k, ...(q.up ? { up: q.up, j } : { j: [0, 0, 0] }) },
    };
  });
}
// a new person on the middle of the floor
function person(who, g, name) {
  const w = { ...WHO(), ...who },
    B = bodyOf(w),
    a = piecesOf(B, { p: B[0].c, R: ONE, f: 1, rel: relOf(POSES.Stand) });
  for (const o of a) Object.assign(o, { g, gn: name });
  a[0].who = w;
  return a;
}
// Ready poses: turns in degrees, [forward, turn, to the side]. A name without a side is for both, and is
// for the left one, so the right one is turned the other way
const POSES = {
  Stand: { arm: [2, 0, 7], fore: [12] },
  "Walk, left foot": { "thigh.l": [28], "shin.l": [-8], "thigh.r": [-20], "shin.r": [-22], "foot.r": [-15], "arm.l": [-24, 0, 6], "arm.r": [26, 0, -6], fore: [22] },
  "Walk, right foot": { "thigh.r": [28], "shin.r": [-8], "thigh.l": [-20], "shin.l": [-22], "foot.l": [-15], "arm.r": [-24, 0, -6], "arm.l": [26, 0, 6], fore: [22] },
  Run: { chest: [-14], head: [8], "thigh.l": [65], "shin.l": [-75], "thigh.r": [-28], "shin.r": [-50], "foot.r": [-25], "arm.l": [-50, 0, 8], "arm.r": [48, 0, -8], fore: [95] },
  Sit: { thigh: [88, 0, 6], shin: [-86], arm: [32, 0, 6], fore: [40] },
  Kneel: { "thigh.l": [88], "shin.l": [-88], "thigh.r": [-4], "shin.r": [-92], "foot.r": [-40], arm: [24, 0, 8], fore: [40] },
  Wave: { "arm.l": [2, 0, 7], "fore.l": [12], "arm.r": [0, 0, -120], "fore.r": [0, 0, -45], head: [0, 0, -5] },
  "Point ahead": { "arm.l": [2, 0, 7], "fore.l": [12], "arm.r": [88, 0, 0], "fore.r": [4] },
  Cheer: { arm: [0, 0, 150], fore: [0, 0, 20], head: [10] },
  "Arms out": { arm: [0, 0, 88] },
};
function relOf(P) {
  const rel = {};
  for (const [k, [rx, ry = 0, rz = 0]] of Object.entries(P)) {
    const alone = /\.|^(chest|head)$/.test(k);
    for (const [n, e] of alone ? [[k, 1]] : [[k + ".l", 1], [k + ".r", -1]]) rel[n] = rotOf({ rx, ry: ry * e, rz: rz * e });
  }
  return rel;
}
// ---------- movements ----------
// Ready movements. `keys` are poses that follow each other again and again, one round in `t` seconds. `go` is how
// far a grown-up walks each second, and `h` how high the feet are in each pose
const ACTS = {
  walk: { n: "Walk", t: 1.1, go: 1.3, keys: [
    { "thigh.l": [26], "shin.l": [-4], "foot.l": [10], "thigh.r": [-20], "shin.r": [-18], "foot.r": [-14], "arm.l": [-24, 0, 6], "arm.r": [24, 0, -6], fore: [18], chest: [-2, 5, 0] },
    { "thigh.l": [4], "shin.l": [-6], "thigh.r": [16], "shin.r": [-58], "foot.r": [-6], arm: [0, 0, 6], fore: [16], chest: [-2] },
    { "thigh.r": [26], "shin.r": [-4], "foot.r": [10], "thigh.l": [-20], "shin.l": [-18], "foot.l": [-14], "arm.r": [-24, 0, -6], "arm.l": [24, 0, 6], fore: [18], chest: [-2, -5, 0] },
    { "thigh.r": [4], "shin.r": [-6], "thigh.l": [16], "shin.l": [-58], "foot.l": [-6], arm: [0, 0, 6], fore: [16], chest: [-2] },
  ] },
  run: { n: "Run", t: 0.72, go: 3.4, h: [0.07, 0, 0.07, 0], keys: [
    { "thigh.l": [58], "shin.l": [-60], "thigh.r": [-28], "shin.r": [-45], "foot.r": [-25], "arm.l": [-50, 0, 8], "arm.r": [45, 0, -8], fore: [90], chest: [-12, 8, 0], head: [8] },
    { "thigh.l": [12], "shin.l": [-22], "thigh.r": [18], "shin.r": [-105], arm: [0, 0, 8], fore: [90], chest: [-12], head: [8] },
    { "thigh.r": [58], "shin.r": [-60], "thigh.l": [-28], "shin.l": [-45], "foot.l": [-25], "arm.r": [-50, 0, -8], "arm.l": [45, 0, 8], fore: [90], chest: [-12, -8, 0], head: [8] },
    { "thigh.r": [12], "shin.r": [-22], "thigh.l": [18], "shin.l": [-105], arm: [0, 0, 8], fore: [90], chest: [-12], head: [8] },
  ] },
  wave: { n: "Wave", t: 0.9, keys: [
    { "arm.l": [2, 0, 7], "fore.l": [12], "arm.r": [0, 0, -120], "fore.r": [0, 0, -20], head: [0, 0, -5] },
    { "arm.l": [2, 0, 7], "fore.l": [12], "arm.r": [0, 0, -120], "fore.r": [0, 0, -65], head: [0, 0, 3] },
  ] },
  dance: { n: "Dance", t: 1.9, keys: [
    { "thigh.l": [18, 0, 8], "shin.l": [-30], "thigh.r": [2, 0, -8], arm: [30, 0, 45], fore: [95], chest: [0, 12, 8], head: [0, 0, -8] },
    { thigh: [14, 0, 8], shin: [-26], arm: [20, 0, 60], fore: [70], chest: [-6] },
    { "thigh.r": [18, 0, -8], "shin.r": [-30], "thigh.l": [2, 0, 8], arm: [30, 0, 45], fore: [95], chest: [0, -12, -8], head: [0, 0, 8] },
    { thigh: [6, 0, 6], shin: [-10], arm: [10, 0, 150], fore: [20], chest: [4], head: [8] },
  ] },
  jump: { n: "Jump", t: 1.3, h: [0, 0, 0.42, 0], keys: [
    { arm: [2, 0, 7], fore: [12] },
    { thigh: [70], shin: [-105], foot: [32], chest: [-30], arm: [-45, 0, 8], fore: [15] },
    { thigh: [6], shin: [-12], foot: [-35], arm: [150, 0, 12], fore: [10], head: [6] },
    { thigh: [45], shin: [-70], foot: [22], chest: [-18], arm: [40, 0, 15], fore: [20] },
  ] },
  talk: { n: "Talk with the hands", t: 2.6, keys: [
    { arm: [18, 0, 10], fore: [75], head: [3, 8, 0] },
    { "arm.l": [35, 0, 25], "fore.l": [60], "arm.r": [12, 0, -8], "fore.r": [80], head: [-4, -6, 3] },
    { arm: [30, 0, 22], fore: [70], head: [2, 0, -3] },
    { "arm.r": [35, 0, -25], "fore.r": [60], "arm.l": [12, 0, 8], "fore.l": [80], head: [-4, 8, 0] },
  ] },
};
// A movement that someone made has `keys` too, but each pose has its own second `s`, the way `p` to it, the
// height `h` of the feet and the turn `R` of the hips. The way is seen from the first pose, in hip heights,
// so it fits a child as well as a grown-up. This gives where it is after u seconds
function ownAt({ keys }, loop, u) {
  const T = keys.at(-1).s,
    round = loop ? Math.floor(u / T) : 0,
    s = Math.min(u - round * T, T),
    i = cl(keys.findLastIndex((k) => k.s <= s), 0, keys.length - 2),
    [P, Q] = [keys[i], keys[i + 1]],
    x = cl((s - P.s) / (Q.s - P.s), 0, 1),
    // as on the timeline, see placesAt()
    t = x * x * (3 - 2 * x) + (i ? x * (1 - x) * (1 - x) : 0) - (i + 2 < keys.length ? x * x * (1 - x) : 0),
    mid = (a, b) => a + (b - a) * t,
    [RP, RQ] = [P, Q].map(({ R: [rx, ry, rz] }) => rotOf({ rx, ry, rz }));
  return { P, Q, t, h: mid(P.h, Q.h), p: [0, 1].map((k) => mid(P.p[k], Q.p[k]) + round * keys.at(-1).p[k]), R: mul3(RP, partTurn(mul3(flip3(RP), RQ), t)) };
}
// which way someone turned by R looks, standing straight
function headOf(R) {
  const l = Math.hypot(R[2], R[8]) || 1,
    [s, c] = [R[2] / l, R[8] / l];
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}
// The shapes n at second s, where everyone with `act` is in the middle of that movement. `act.t` is the
// second they are at in the scene, `act.h` how high their feet are there and `act.u` how far into a movement
// of their own, so it can start anywhere. `act.from` is the second it starts
function actedAt(n, s) {
  const to = new Map();
  for (const hips of n) {
    const own = hips.act?.k == "own" && hips.act.own,
      act = hips.act && hasBody() && hips.who && (own || ACTS[hips.act.k]);
    if (!act) continue;
    const a = n.filter((o) => o.limb && o.g == hips.g),
      by = new Map(a.map((o) => [o.limb.k, o])),
      B = bodyOf(hips.who);
    if (!B.every((q) => by.has(q.k))) continue;
    const f = hips.s[1] / B[0].s[1],
      { fast, t: at, h: was, go, from = 0, loop } = hips.act,
      tall = hipsHigh(B) * f,
      // someone with places on the timeline is moved by those
      free = !moves(hips);
    let R = rotOf(hips),
      p = hips.p,
      u = 0,
      P, Q, t, h;
    if (own) {
      u = Math.max(0, (s - from) * fast);
      const A = ownAt(own, loop, hips.act.u),
        Z = ownAt(own, loop, u),
        Y = mul3(R, flip3(A.R));
      ({ P, Q, t } = Z);
      h = Z.h * tall;
      if (free) {
        R = mul3(Y, Z.R);
        if (go) p = turn3(Y, [Z.p[0] - A.p[0], 0, Z.p[1] - A.p[1]]).map((v, k) => p[k] + v * tall);
      }
      [P, Q] = [P.rel, Q.rel];
    } else {
      const len = act.keys.length,
        x = (((((s - from) * fast) / act.t) % 1) + 1) % 1 * len,
        i = Math.floor(x) % len,
        l = Math.hypot(R[2], R[8]) || 1,
        far = act.go && go && free ? act.go * tall * fast * (s - at) : 0;
      // walking and running never stop, and the others are soft at each pose
      t = act.go ? x - Math.floor(x) : along([[0, 0], [0.25, 0.156], [0.5, 0.5], [0.75, 0.844], [1, 1]], x - Math.floor(x));
      h = act.h ? (act.h[i] + (act.h[(i + 1) % len] - act.h[i]) * Si((t * PI) / 2) ** 2) * tall : 0;
      p = p.map((v, k) => v - (R[k * 3 + 2] / l) * far * (k != 1));
      [P, Q] = [act.keys[i], act.keys[(i + 1) % len]];
    }
    [P, Q] = [relOf(P), relOf(Q)];
    const rel = Object.fromEntries(
        [...new Set([...Object.keys(P), ...Object.keys(Q)])].map((k) => {
          const p = P[k] || ONE;
          return [k, mul3(p, partTurn(mul3(flip3(p), Q[k] || ONE), t))];
        }),
      ),
      now = piecesOf(B, { p, R, f, rel }),
      up = lowest(a) - (free ? was : 0) + h - lowest(now);
    for (const q of now) to.set(by.get(q.limb.k), { p: [q.p[0], q.p[1] + up, q.p[2]], rx: q.rx, ry: q.ry, rz: q.rz });
    to.get(hips).act = { ...hips.act, t: s, h, ...(own ? { u } : {}) };
  }
  return to.size ? n.map((o) => (to.has(o) ? { ...o, ...to.get(o) } : o)) : n;
}
const hipsHigh = (B) => B[0].J[1] / 0.93; // compared to a grown-up
function cleanAct(q) {
  const own = q?.k == "own" && cleanMove(q.own);
  if (!own && !Object.hasOwn(ACTS, q?.k)) return {};
  return {
    act: {
      k: q.k,
      fast: num(q.fast, 0.2, 3, 1),
      t: num(q.t, 0, 1e5, 0),
      h: num(q.h, -50, 50, 0),
      go: q.go !== false,
      ...(q.from ? { from: num(q.from, 0, 1e4, 0) } : {}),
      ...(own ? { own, u: num(q.u, 0, 1e5, 0), loop: q.loop === true } : {}),
    },
  };
}
// a movement from a file or the browser, or undefined if it is broken
function cleanMove(q) {
  const keys = (Array.isArray(q?.keys) ? q.keys : []).slice(0, MAX_CAMS).map((k) => ({
    s: num(k?.s, 0, 6000, 0),
    p: [0, 1].map((i) => num(k?.p?.[i], -500, 500, 0)),
    h: num(k?.h, -50, 50, 0),
    R: v3(k?.R, -360, 360, 0),
    rel: Object.fromEntries(
      Object.entries(Object(k?.rel))
        .filter(([j]) => LIMB.test(j) && Object.hasOwn(JOINTS, j.split(".")[0]))
        .map(([j, v]) => [j, v3(v, -360, 360, 0)]),
    ),
  }));
  if (keys.length > 1 && !keys[0].s && keys.every((k, i) => !i || k.s > keys[i - 1].s)) return { n: String(q.n || "Movement").slice(0, 30), keys };
}
// the movement a person has on the timeline, or undefined
function moveOf(hips, n) {
  const a = limbsOf(hips),
    T = filmTimes(),
    stops = [...new Set(a.flatMap((o) => Object.keys(o.at || {}).map(Number)))].filter((i) => i < T.length).sort((p, q) => p - q);
  if (stops.length < 2) return;
  const B = bodyOf(hips.who),
    f = hips.s[1] / B[0].s[1],
    tall = hipsHigh(B) * f,
    round = (v, k) => Math.round(v * k) / k,
    angles = (R) => {
      const q = anglesOf(R);
      return [q.rx, q.ry, q.rz].map((v) => round(v, 10));
    },
    poses = stops.map((i) => {
      const now = placesAt(a, T[i], T),
        by = new Map(now.map((o) => [o.limb.k, o]));
      return { s: T[i], low: lowest(now), ...poseOf(B, f, (k) => by.get(k)) };
    }),
    first = poses[0],
    back = flip3(headOf(first.R));
  return cleanMove({
    n,
    keys: poses.map(({ s, p, R, low, rel }) => {
      const d = turn3(back, sub3(p, first.p));
      return {
        s: round(s - first.s, 1000),
        p: [d[0], d[2]].map((v) => round(v / tall, 1000)),
        h: round((low - first.low) / tall, 1000),
        R: angles(mul3(back, R)),
        rel: Object.fromEntries(Object.entries(rel).map(([k, R]) => [k, angles(R)])),
      };
    }),
  });
}
// does it end the way it starts? Then it can go round and round
function goesRound({ keys }) {
  const [a, b] = [keys[0], keys.at(-1)],
    near = (p, q) => p.every((v, i) => Math.abs((((v - q[i] + 180) % 360) + 360) % 360 - 180) < 12);
  return near(a.R, b.R) && Object.keys(a.rel).every((k) => near(a.rel[k], b.rel[k] || [0, 0, 0]));
}
// ---------- my movements ----------
// kept in the browser for every scene, like My effects
const myMoves = () => stored("silisium-moves").map(cleanMove).filter(Boolean),
  storeMoves = (a) => keep("silisium-moves", a, "movements");
function keepMove(m) {
  const a = myMoves(),
    old = a.findIndex((q) => q.n == m.n);
  if (old >= 0 && !confirm("Replace " + m.n + " in My movements?")) return;
  a.splice(old < 0 ? a.length : old, 1, m);
  if (storeMoves(a)) say(m.n + " is saved. Find it under Movement for every person, in every scene.");
}
// puts everyone where their movements have them at the second that is shown. The shapes stay the same ones
function actNow() {
  const now = shapesAt(S.o, when, filmTimes());
  S.o.forEach((o, i) => now[i] != o && Object.assign(o, now[i]));
}
// Starts movement k for a person, or `own`, and makes a video if there is none
function startAct(hips, k, own) {
  if (!k) {
    delete hips.act;
    return;
  }
  if (own) k = "own";
  const B = bodyOf(hips.who),
    tall = hipsHigh(B) * (hips.s[1] / B[0].s[1]),
    R = headOf(rotOf(hips)),
    { fast = 1, go = true } = hips.act || {},
    video = S.cams.length > 1;
  hips.act = { k, fast, go, t: S.cams.length ? when : 0, h: 0, ...(own ? { own: copy(own), u: 0, loop: goesRound(own), ...(video && when ? { from: when } : {}) } : {}) };
  // it may start with the body leaning
  if (own && !moves(hips)) Object.assign(hips, anglesOf(mul3(R, ownAt(own, false, 0).R)));
  if (!video) {
    if (!S.cams.length) {
      when = 0;
      addMoment(0, S.cam);
    }
    const long = own ? cl(own.keys.at(-1).s / fast, 1, 60) : 4,
      end = S.cams.length,
      c = copy(S.cam),
      [x, z] = !go || moves(hips) ? [0, 0] : own ? own.keys.at(-1).p : [0, -(ACTS[k].go || 0) * long],
      way = turn3(R, [x * tall, 0, z * tall]);
    S.cams[0].gap = long;
    // the camera goes along
    c.t = c.t.map((v, i) => v + way[i]);
    addMoment(long, c);
    when = 0;
    S.cams[end].n = "Camera 2";
  }
  actNow();
}
// What can be moved: [setting, name, from, to, which way], where the side is for the left one
const JOINTS = {
  head: ["Head", ["rx", "Nod down", -50, 60, -1], ["ry", "Turn", -80, 80, 1], ["rz", "Lean", -40, 40, 1]],
  chest: ["Upper body", ["rx", "Lean forward", -30, 90, -1], ["ry", "Turn", -60, 60, 1], ["rz", "Lean", -40, 40, 1]],
  arm: ["arm", ["rx", "Forward", -60, 180, 1], ["rz", "Out to the side", -20, 175, 1, true], ["ry", "Twist", -90, 90, 1, true]],
  fore: ["elbow", ["rx", "Bend", 0, 150, 1], ["ry", "Twist", -90, 90, 1, true]],
  hand: ["hand", ["rz", "Bend", -80, 80, -1, true], ["rx", "Sideways", -30, 30, 1], ["ry", "Twist", -90, 90, 1, true]],
  thigh: ["leg", ["rx", "Forward", -45, 130, 1], ["rz", "Out to the side", -20, 85, 1, true], ["ry", "Twist", -60, 60, 1, true]],
  shin: ["knee", ["rx", "Bend", 0, 150, -1]],
  foot: ["foot", ["rx", "Toes down", -30, 60, -1], ["ry", "Twist", -40, 40, 1, true]],
};
// angles for a turn, without half turns that cancel out: more than 90 degrees forward stays that
function easyAngles(R) {
  const a = anglesOf(R),
    turn = (v) => ((((v + 180) % 360) + 360) % 360) - 180,
    b = { ry: turn(a.ry + 180), rx: turn(180 - a.rx), rz: turn(a.rz + 180) },
    far = (q) => Math.abs(q.ry) + Math.abs(q.rz);
  return far(b) < far(a) - 1e-6 ? b : a;
}
// ---------- changing a person ----------
// the hips of the only person in n, or undefined
function personIn(n) {
  const a = n.filter((o) => o.who && o.limb && !o.limb.up);
  return a.length == 1 ? a[0] : undefined;
}
const limbsOf = (hips) => S.o.filter((o) => o.limb && o.g == hips.g),
  // the height of the lowest point of the pieces a
  lowest = (a) =>
    Math.min(
      ...a.map((o) => {
        const q = [3, 4, 5].map((k) => rotOf(o)[k] * o.s[k - 3]);
        return o.p[1] - (o.type == "box" ? q.reduce((s, v) => s + Math.abs(v), 0) : Math.hypot(...q));
      }),
    );
// Changes how a person looks. The pose, the places in videos and surfaces of its own stay
function changePerson(hips, change) {
  const old = limbsOf(hips),
    by = new Map(old.map((o) => [o.limb.k, o])),
    was = { ...hips.who },
    A = bodyOf(was),
    w = { ...was, ...change },
    B = bodyOf(w),
    f = hips.s[1] / A[0].s[1],
    matA = new Map(A.map((q) => [q.k, JSON.stringify(q.mat)])),
    // the same pose, with the feet at the same height
    again = (get) => {
      const pose = poseOf(A, f, get),
        a = piecesOf(B, pose),
        up = lowest(old.map((o) => ({ ...o, ...get(o.limb.k) }))) - lowest(a);
      for (const o of a) o.p[1] += up;
      return a;
    },
    now = again((k) => by.get(k)),
    times = [...new Set(old.flatMap((o) => Object.keys(o.at || {})))],
    later = times.map((i) => again((k) => by.has(k) && { ...stance(by.get(k)), ...by.get(k).at?.[i] })),
    { g, gn, l, off, act } = hips;
  now.forEach((o, n) => {
    const q = by.get(o.limb.k);
    if (q && matA.get(o.limb.k) == JSON.stringify(o.mat)) o.mat = q.mat;
    Object.assign(o, { g, gn, l }, off && { off });
    for (const k of ["light", "lc", "reach", "unseen", "clear", "paint", "hue"]) if (q?.[k]) o[k] = q[k];
    if (times.length) o.at = Object.fromEntries(times.map((i, t) => [i, stance(later[t][n])]));
  });
  now[0].who = w;
  if (act) now[0].act = act;
  // the panel holds on to the shapes that are there, so they change in place
  const done = now.map((o) => {
    const q = by.get(o.limb.k);
    if (!q) return o;
    const { id } = q;
    for (const k in q) delete q[k];
    return Object.assign(q, o, { id });
  });
  S.o = S.o.filter((o) => o == hips || !old.includes(o));
  S.o.splice(S.o.indexOf(hips), 1, ...done);
  if (!cur()) sel = hips.id;
}
// Puts the joints in `rel` in another turn. With `floor` the lowest point stays at its height
function posePerson(hips, rel, floor) {
  const a = limbsOf(hips),
    by = new Map(a.map((o) => [o.limb.k, o])),
    B = bodyOf(hips.who),
    pose = poseOf(B, hips.s[1] / B[0].s[1], (k) => by.get(k)),
    y = lowest(a);
  pose.rel = floor ? rel : { ...pose.rel, ...rel };
  for (const o of piecesOf(B, pose)) {
    const q = by.get(o.limb.k);
    if (q) Object.assign(q, { p: o.p, rx: o.rx, ry: o.ry, rz: o.rz });
  }
  if (floor) move(a, 0, y - lowest(a), 0);
}
// ---------- the rig: pulling hands, feet and joints in the picture ----------
let rigOn = true;
const RIG = ["hips", "chest", "head", "arm.l", "arm.r", "fore.l", "fore.r", "hand.l", "hand.r", "thigh.l", "thigh.r", "shin.l", "shin.r", "foot.l", "foot.r"].filter((k) => !/^(arm|thigh)/.test(k)),
  RIG_N = { hips: "Hips", chest: "Upper body", head: "Head", fore: "Elbow", hand: "Hand", shin: "Knee", foot: "Foot" },
  jointAt = (o) => turn3(rotOf(o), o.limb.j.map((v, i) => v * o.s[i])).map((v, i) => o.p[i] + v),
  // where the dot for piece o is: on its joint, but the upper body and the head are pulled at the top
  dotAt = (o) => (/^(chest|head)$/.test(o.limb.k) ? turn3(rotOf(o), [0, o.s[1] * (o.limb.k == "head" ? 1.1 : 0.75), 0]).map((v, i) => o.p[i] + v) : jointAt(o));
// the person whose dots are shown, if any
function rigged() {
  if (!APP || !rigOn || !hasBody() || brush || turning || placing || busy || shown || multi) return;
  const g = cur()?.limb && cur().g,
    hips = g && S.o.find((o) => o.g == g && o.who);
  return hips && !pinned(hips) && BODY.pieces.every((k) => S.o.some((o) => o.g == g && o.limb?.k == k)) ? hips : undefined;
}
// Moves the dot of piece k to `to`, from where the pieces `was` were when the pulling began
function pull(hips, was, k, to) {
  const by = new Map(was.map((o) => [o.limb.k, o])),
    B = bodyOf(hips.who),
    bend = Object.fromEntries(B.map((q) => [q.k, q.bend || ONE])),
    pose = poseOf(B, by.get("hips").s[1] / B[0].s[1], (n) => by.get(n)),
    J = (n) => jointAt(by.get(n)),
    turnOf = (n) => rotOf(by.get(n)),
    unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1)),
    plus = (a, d, x) => a.map((v, i) => v + d[i] * x),
    rel = (n, up, T) => (pose.rel[n] = mul3(flip3(mul3(up, bend[n])), T)),
    // an arm or a leg that reaches for p: the two long pieces turn, and the elbow or knee bends the way it did
    reach = (d, arm, p, start, up) => {
      const [a, b, c] = (arm ? ["arm.", "fore.", "hand."] : ["thigh.", "shin.", "foot."]).map((n) => n + d),
        [X, Y, Z] = [J(a), J(b), J(c)],
        [l1, l2] = [Math.hypot(...sub3(Y, X)), Math.hypot(...sub3(Z, Y))],
        v = sub3(p, start),
        far = cl(Math.hypot(...v), Math.abs(l1 - l2) + 0.05 * l1, (l1 + l2) * 0.999),
        dir = unit(v),
        old = unit(sub3(Z, X)),
        body = turnOf("hips"),
        front = turn3(body, [0, 0, arm ? 1 : -1]),
        side = sub3(sub3(Y, X), old.map((q) => q * dot3(sub3(Y, X), old))),
        // almost straight: elbows bend back and knees ahead
        mix = Math.hypot(...side) > 0.08 * l1 ? turn3(turnTo(old, dir), side) : front,
        pole = unit(sub3(mix, dir.map((q) => q * dot3(mix, dir)))),
        x = (l1 * l1 - l2 * l2 + far * far) / (2 * far),
        y = Math.sqrt(Math.max(l1 * l1 - x * x, 0)),
        E = plus(plus(start, dir, x), pole, y),
        W = plus(start, dir, far),
        Ta = mul3(turnTo(sub3(Y, X), sub3(E, start)), turnOf(a)),
        Tb = mul3(turnTo(sub3(Z, Y), sub3(W, E)), turnOf(b));
      rel(a, up, Ta);
      rel(b, Ta, Tb);
      // a foot stays flat
      if (!arm) rel(c, Tb, turnOf(c));
    },
    [n, d] = k.split(".");
  if (n == "hips") {
    // the feet stay where they are
    const move = sub3(to, dotAt(by.get("hips")));
    pose.p = pose.p.map((v, i) => v + move[i]);
    for (const d of ["l", "r"]) reach(d, false, J("foot." + d), plus(J("thigh." + d), move, 1), turnOf("hips"));
  } else if (n == "hand" || n == "foot") reach(d, n == "hand", to, J((n == "hand" ? "arm." : "thigh.") + d), turnOf(n == "hand" ? "chest" : "hips"));
  else {
    // the piece above an elbow or knee points there; the upper body and the head turn around their own joint
    const q = { fore: "arm." + d, shin: "thigh." + d }[n] || k,
      up = by.get(q).limb.up;
    rel(q, turnOf(up), mul3(turnTo(sub3(dotAt(by.get(k)), J(q)), sub3(to, J(q))), turnOf(q)));
  }
  const now = new Map(limbsOf(hips).map((o) => [o.limb.k, o]));
  for (const o of piecesOf(B, pose)) Object.assign(now.get(o.limb.k) || {}, { p: o.p, rx: o.rx, ry: o.ry, rz: o.rz });
}
// the dots in pixels: { k, p, at }
function rigDots() {
  const hips = persp() && rigged();
  if (!hips) return [];
  const g = handles(hips.p);
  if (!g) return [];
  return limbsOf(hips)
    .filter((o) => RIG.includes(o.limb.k))
    .map((o) => ({ k: o.limb.k, p: dotAt(o) }))
    .map((q) => ({ ...q, at: g.px(q.p) }))
    .filter((q) => q.at);
}
function dotUnder(e) {
  const r = ov.getBoundingClientRect(),
    far = (q) => Math.hypot(q.at[0] - e.clientX + r.left, q.at[1] - e.clientY + r.top);
  return rigDots()
    .filter((q) => far(q) < (e.pointerType == "touch" ? 22 : 11))
    .sort((a, b) => far(a) - far(b))[0];
}
// shortcut: the dots are only in the 3D view, add them to the side views if people miss them there
function drawRig() {
  const k = ov.width / (ov.clientWidth || ov.width);
  for (const { at, k: name } of rigDots()) {
    ox.beginPath();
    ox.arc(at[0] * k, at[1] * k, (/^(hand|foot|hips)/.test(name) ? 7 : 5) * k, 0, 7);
    ox.fillStyle = /^(hand|foot|hips)/.test(name) ? "#ff7ad9" : "#ffffff";
    ox.fill();
    ox.lineWidth = 2 * k;
    ox.strokeStyle = "#1b0f2e";
    ox.stroke();
  }
}
// ---------- the editor, only in the program ----------
let jointNow = "arm.l";
let apart = 0.3; // seconds between those who start one after another
// the movement of one person, or of everyone in `who`
function actUI(F, who) {
  const A = sec(F, "Act", "Movement"),
    [hips] = who,
    mine = myMoves(),
    act = hips.act,
    own = act?.k == "own" && act.own,
    now = own ? "my " + own.n : act?.k || "",
    all = (f) => {
      who.forEach((o, i) => o.act && f(o.act, i));
      actNow();
    };
  pick(
    A,
    who.length > 1 ? "For all " + who.length : "Movement",
    {
      "": "None",
      ...Object.fromEntries(Object.entries(ACTS).map(([k, q]) => [k, q.n])),
      ...Object.fromEntries([...mine, ...(own ? [own] : [])].map((q) => ["my " + q.n, q.n + " (mine)"])),
    },
    () => now,
    (k) => {
      const m = k.startsWith("my ") && (mine.find((q) => "my " + q.n == k) || own);
      for (const o of who) startAct(o, k, m);
      all((q, i) => i && (q.from = (q.from || 0) + i * apart));
      showTime(true);
    },
  );
  if (act) {
    slider(A, "Speed, in %", 20, 300, 5, () => Math.round((hips.act?.fast || 1) * 100), (v) => all((q) => (q.fast = cl(v / 100, 0.2, 3))));
    slider(A, "Starts at, in s", 0, 60, 0.1, () => hips.act?.from || 0, (v) => all((q, i) => (q.from = cl(v, 0, 1e4) + (who.length > 1 ? i * apart : 0))));
    if (who.length > 1)
      slider(A, "Between each, in s", 0, 3, 0.1, () => apart, (v) => {
        apart = cl(v, 0, 60);
        const first = hips.act?.from || 0;
        all((q, i) => (q.from = first + i * apart));
      });
    if (own) check(A, "Again and again", () => hips.act?.loop, (v) => all((q) => q.own && (q.loop = v)));
    if (own ? own.keys.some((k) => Math.hypot(...k.p) > 0.05) : ACTS[act.k].go) check(A, "Move ahead", () => hips.act?.go, (v) => all((q) => (q.go = v)));
    A.append(el("button", { textContent: "Play", onclick: () => playFlight(0) }));
    if (own)
      A.append(
        mine.some((q) => q.n == own.n)
          ? el("button", {
              textContent: "Delete from My movements",
              onclick() {
                if (!confirm("Delete " + own.n + " from My movements? People who use it keep it.")) return;
                if (storeMoves(mine.filter((q) => q.n != own.n))) say(own.n + " deleted from My movements.");
                panel();
              },
            })
          : el("button", {
              textContent: "Save to My movements",
              onclick() {
                keepMove(own);
                panel();
              },
            }),
      );
  } else if (who.length == 1) {
    if (!limbsOf(hips).some(moves))
      return A.append(el("p", { textContent: "To make your own, press Animate and record some poses. Then you can save the movement here, and use it for others." }));
    const n = el("input", { type: "text", maxLength: 30, value: "My movement", id: "moven" });
    field(A, "Name", n);
    A.append(
      el("button", {
        textContent: "Save to My movements",
        onclick() {
          const name = n.value.trim();
          if (!name) return say("Give the movement a name first.");
          commit();
          const m = moveOf(hips, name);
          if (!m) return say("Record this person at two moments or more first.");
          keepMove(m);
          panel();
        },
      }),
    );
  }
}
function personUI(F, n) {
  if (!hasBody()) return;
  const all = n.filter((o) => o.who && !o.limb?.up);
  if (all.length > 1) return actUI(F, all);
  const hips = personIn(n);
  if (!hips) return;
  const w = () => hips.who,
    set = (k) => (v) => changePerson(hips, { [k]: v }),
    menu = (h, l, k, opt) => pick(h, l, opt, () => w()[k], set(k));
  F.append(h2("Person"));
  slider(F, "Age", 3, 95, 1, () => w().age, (v) => set("age")(cl(v, 3, 100)));
  menu(F, "Body", "sex", { m: "Boy or man", f: "Girl or woman" });
  slider(F, "Height, in %", 80, 120, 1, () => w().tall * 100, (v) => set("tall")(cl(v / 100, 0.8, 1.2)));
  slider(F, "Width, in %", 70, 160, 1, () => w().wide * 100, (v) => set("wide")(cl(v / 100, 0.7, 1.6)));
  actUI(F, [hips]);
  const L = sec(F, "Face", "Face and hair");
  color(L, "Skin", () => w().skin, set("skin"));
  color(L, "Eyes", () => w().eyeC, set("eyeC"));
  menu(L, "Hair", "hair", HAIR);
  color(L, "Hair color", () => hairOf(w()), set("hairC"));
  menu(L, "Beard and glasses", "face", FACES);
  const D = sec(F, "Clothes");
  D.append(el("p", { textContent: "Everybody wears a plain suit under their clothes. Choose the clothes here." }));
  menu(D, "Top", "top", TOPS);
  color(D, "Top color", () => w().topC, set("topC"));
  menu(D, "Below", "low", LOWS);
  color(D, "Color below", () => w().lowC, set("lowC"));
  menu(D, "Shoes", "shoe", SHOES);
  color(D, "Shoe color", () => w().shoeC, set("shoeC"));
  closetUI(D, hips);
  const P = sec(F, "Pose", "Pose, arms and legs");
  pick(P, "Ready pose", { "": "Choose …", ...Object.fromEntries(Object.keys(POSES).map((k) => [k, k])) }, () => "", (k) => k && posePerson(hips, relOf(POSES[k]), true));
  check(P, "Dots for pulling arms and legs", () => rigOn, (v) => {
    rigOn = v;
    overlay();
  });
  slider(P, "Close the hands, in %", 0, 100, 1, () => Math.round(w().grip * 100), (v) => set("grip")(cl(v / 100, 0, 1)));
  const opt = {};
  for (const [k, [name]] of Object.entries(JOINTS))
    if (/^(head|chest)$/.test(k)) opt[k] = name;
    else for (const [d, side] of [["l", "Left "], ["r", "Right "]]) opt[k + "." + d] = side + name;
  // the piece that was clicked, if it can be moved
  const hit = cur()?.limb?.k;
  if (hit != personUI.hit && opt[hit]) jointNow = hit;
  personUI.hit = hit;
  pick(P, "Joint", opt, () => jointNow, (v) => (jointNow = v), true);
  const angles = () => {
    const by = new Map(limbsOf(hips).map((o) => [o.limb.k, o])),
      B = bodyOf(w());
    return easyAngles(poseOf(B, 1, (k) => by.get(k)).rel[jointNow] || ONE);
  };
  for (const [k, name, from, to, way, side] of JOINTS[jointNow.split(".")[0]].slice(1)) {
    const e = way * (side && jointNow.endsWith(".r") ? -1 : 1);
    slider(P, name, from, to, 1, () => Math.round(angles()[k] * e) + 0, (v) => posePerson(hips, { [jointNow]: rotOf({ ...angles(), [k]: v * e }) }));
  }
}
const personB = (n) =>
  ib(n, '<circle cx="14" cy="6" r="4"/><path d="M8 26l2-9-3 1 2-7h10l2 7-3-1 2 9M14 18v8"/>', () => {
    if (busy) return;
    if (!hasBody()) return say("The people are still loading. Try again in a moment.");
    // another skin for each one, which can be changed
    const a = person({ ...PEOPLE[n], skin: SKINS[S.o.filter((o) => o.who).length % SKINS.length] }, newG(), n),
      [X, Z] = spot(bnds(a));
    move(a, X, -lowest(a), Z);
    if (!insert(a)) return;
    openS.add("Act");
    openS.add("Clothes");
    openS.add("Pose");
    panel();
    say(n + " added. Pull the dots to pose them, and choose clothes and a movement under Shape.");
  });
