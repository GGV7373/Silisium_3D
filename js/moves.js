"use strict";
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
    T[q.k] = s ? rotOf(s) : T[q.up];
    if (q.up && s) rel[q.k] = mul3(flip3(mul3(T[q.up], q.bend || ONE)), T[q.k]);
  }
  return { p: get(B[0].k).p, R: T[B[0].k], f, rel };
}
// The shapes of body B in a pose
function piecesOf(B, pose) {
  const at = standAt(B, pose);
  return B.map((q) => {
    const { p, R } = at.get(q.k),
      j = q.J.map((v, i) => (v - q.c[i]) / q.s[i]);
    return {
      ...O(q.type, [...p], q.s.map((v) => v * pose.f), q.mat),
      ...anglesOf(R),
      limb: { k: q.k, ...(q.up ? { up: q.up, j } : { j: [0, 0, 0] }) },
    };
  });
}
// a new person on the middle of the floor. `pose` is a name in POSES, or a pose like those
function person(who, g, name, pose = "Stand") {
  const w = { ...WHO(), ...who },
    B = bodyOf(w),
    a = piecesOf(B, { p: B[0].c, R: ONE, f: 1, rel: relOf(POSES[pose] || pose) });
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
// The joints in words, for an AI: the piece, and for each word the axis, as in JOINTS. All are more than 0 the way the word says
const WORDED = {
  head: ["head", { down: "rx", turn: "ry", lean: "rz" }],
  chest: ["chest", { forward: "rx", turn: "ry", lean: "rz" }],
  arm: ["arm", { forward: "rx", out: "rz", twist: "ry" }],
  // the second way an elbow bends has no slider
  elbow: ["fore", { bend: "rx", twist: "ry", out: ["rz", "", 0, 130, 1] }],
  hand: ["hand", { bend: "rz", side: "rx", twist: "ry" }],
  leg: ["thigh", { forward: "rx", out: "rz", twist: "ry" }],
  knee: ["shin", { bend: "rx" }],
  foot: ["foot", { down: "rx", twist: "ry" }],
};
// A pose like those in POSES from one in words, such as { "use": "Sit", "elbow.r": 90, "arm": { "out": 40 } }. A number is
// the first word of that joint. What is wrong in it goes to tell()
function wordedPose({ use = "Stand", ...q }, tell) {
  const P = { ...POSES[use] };
  // those for both sides first, so one side can be different
  for (const [k, v] of Object.entries(q).sort(([a], [b]) => a.includes(".") - b.includes("."))) {
    const [n, d] = k.split("."),
      [piece, words] = (Object.hasOwn(WORDED, n) && WORDED[n]) || [],
      alone = /^(head|chest)$/.test(n);
    if (!piece || (d && (alone || !/^[lr]$/.test(d)))) {
      tell(`There is no joint "${k}". Use ${Object.keys(WORDED).join(", ")}, and .l or .r after all but the first two.`);
      continue;
    }
    const all = Number.isFinite(v) ? { [Object.keys(words)[0]]: v } : Object(v),
      turns = { rx: 0, ry: 0, rz: 0 };
    for (const [w, deg] of Object.entries(all)) {
      const row = Object.hasOwn(words, w) && (Array.isArray(words[w]) ? words[w] : JOINTS[piece].slice(1).find((r) => r[0] == words[w]));
      if (!row || !Number.isFinite(deg)) tell(`"${w}" in the joint "${k}" is wrong. Use ${Object.keys(words).join(", ")} with a number of degrees.`);
      else turns[row[0]] = cl(deg, row[2], row[3]) * row[4];
    }
    for (const side of alone ? [""] : d ? [d] : ["l", "r"]) {
      const e = side == "r" ? -1 : 1,
        name = piece + (side && "." + side);
      delete P[name]; // it goes last, after what is for both sides
      P[name] = [turns.rx, turns.ry * e, turns.rz * e];
    }
  }
  return P;
}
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
      by = byPiece(a),
      B = bodyOf(hips.who);
    if (!B.every((q) => by.has(q.k))) continue;
    const f = sizeOf(hips, B),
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
    f = sizeOf(hips, B),
    tall = hipsHigh(B) * f,
    round = (v, k) => Math.round(v * k) / k,
    angles = (R) => {
      const q = anglesOf(R);
      return [q.rx, q.ry, q.rz].map((v) => round(v, 10));
    },
    poses = stops.map((i) => {
      const now = placesAt(a, T[i], T),
        by = byPiece(now);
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
    tall = hipsHigh(B) * sizeOf(hips, B),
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
