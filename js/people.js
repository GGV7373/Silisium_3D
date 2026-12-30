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
  // Nobody can be naked here. Without clothes grown-ups wear plain underwear, and everybody younger a tight suit
  SUIT = "#a9a69e",
  UNDER = "#dedbd4",
  grown = (w) => w.age >= 18,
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
  const w = WHO();
  for (const [k, lo, hi] of [["age", 3, 100], ["tall", 0.8, 1.2], ["wide", 0.7, 1.6], ["grip", 0, 1]]) w[k] = num(q[k], lo, hi, w[k]);
  for (const [k, opt] of Object.entries({ sex: { m: 1, f: 1 }, hair: HAIR, top: TOPS, low: LOWS, shoe: SHOES, face: FACES })) if (Object.hasOwn(opt, q[k])) w[k] = q[k];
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
// the pieces a by their names, and how large a person is compared to body B
const byPiece = (a) => new Map(a.map((o) => [o.limb.k, o])),
  sizeOf = (hips, B) => hips.s[1] / B[0].s[1];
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
    // how much each of the 16 pieces moves each point
    W = new Float32Array(n * pieces.length),
    stiff = { "": [] },
    ref = shapes.myoung.map((v, i) => (v + shapes.fyoung[i]) / 2),
    jointOf = (P, k) => Array.from(P.subarray((n + joints.indexOf(k)) * 3, (n + joints.indexOf(k)) * 3 + 3)),
    // Where each point is on the body, for hems: `arm` is 1 at the elbow and 2 at the wrist, `leg` the same
    // for the knee and the ankle, and `up` goes from 0 at the hips to 1 at the neck
    arm = new Float32Array(n),
    leg = new Float32Array(n),
    up = new Float32Array(n),
    part = (i, r) => [0, 1, 2, 3].reduce((s, q) => s + (r.test(pieces[bones[i * 8 + q]]) ? bones[i * 8 + 4 + q] / 255 : 0), 0),
    [S, E, Wr, H, K, A] = ["arm.l", "fore.l", "hand.l", "thigh.l", "shin.l", "foot.l"].map((k) => jointOf(ref, k)),
    neck = jointOf(ref, "neck")[1];
  for (let i = 0; i < n; i++) {
    for (let q = 0; q < 4; q++) W[i * pieces.length + bones[i * 8 + q]] += bones[i * 8 + 4 + q] / 255;
    const p = [Math.abs(ref[i * 3]), ref[i * 3 + 1], ref[i * 3 + 2]],
      on = (a, b) => dot3(sub3(p, a), sub3(b, a)) / dot3(sub3(b, a), sub3(b, a)),
      wa = part(i, /^(arm|fore|hand)/),
      low = part(i, /^(fore|hand)/) > part(i, /^arm/);
    arm[i] = Math.min(low ? 1 + Math.max(on(E, Wr), 0) : Math.min(on(S, E), 1), wa * 4 - 1);
    leg[i] = wa > 0.3 ? -1 : p[1] > K[1] ? (H[1] - p[1]) / (H[1] - K[1]) : 1 + (K[1] - p[1]) / (K[1] - A[1]);
    up[i] = wa > 0.5 ? 0.85 : (p[1] - 0.25 * p[2] - H[1]) / (neck - H[1]);
  }
  // The suit is a little outside the skin. For each of its points: the closest one of the skin, and how much
  // that counts, since there is no skin in the middle of the body
  const under = new Map(),
    own = [...new Set(parts.skin)];
  for (const i of new Set(parts.tights)) {
    let j = 0,
      far = 1e9;
    for (const q of own) {
      const d = (ref[i * 3] - ref[q * 3]) ** 2 + (ref[i * 3 + 1] - ref[q * 3 + 1]) ** 2 + (ref[i * 3 + 2] - ref[q * 3 + 2]) ** 2;
      if (d < far) [j, far] = [q, d];
    }
    under.set(i, [j, cl((0.35 - Math.sqrt(far)) / 0.15, 0, 1)]);
  }
  // the skin that only one piece moves, by its name, and all the rest
  for (let t = 0; t < parts.skin.length; t += 3) {
    const a = parts.skin.subarray(t, t + 3),
      k = bones[a[0] * 8];
    (stiff[a.every((i) => bones[i * 8] == k && bones[i * 8 + 4] > 253) ? pieces[k] : ""] ??= []).push(...a);
  }
  return (bodyNow = { stiff, hands: BODY.hands.map(points), shapes, parts, bones, ref, jointOf, arm, leg, up, under, W });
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
    plain = grown(w) ? UNDER : SUIT,
    top = cloth(w.top == "none" ? plain : w.topC),
    low = cloth(w.low == "none" ? plain : w.lowC),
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
