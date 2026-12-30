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
  WHO = () => ({ age: 30, sex: "m", tall: 1, wide: 1, skin: SKINS[1], hair: "short", hairC: "", top: "none", topC: "#2f6fb0", low: "none", lowC: "#2e3440", shoe: "none", shoeC: "#3a2a20", eyeC: "#4a3524", face: "none" }),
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
          limb: { k: o.limb.k, ...(Object.hasOwn(LOFT, o.limb.m) && Array.isArray(o.limb.t) ? { m: o.limb.m, t: [num(o.limb.t[0], 0.1, 3, 1), num(o.limb.t[1], -3, -0.1, -1)] } : {}), ...(LIMB.test(o.limb.up) ? { up: o.limb.up } : {}), j: v3(o.limb.j, -50, 50, 0) },
          ...(o.who && !o.limb.up ? { who: cleanWho(o.who) } : {}),
        }
      : {};
// ---------- the body ----------
// the value at x on a line through [x, y] points
function along(a, x) {
  const i = cl(a.findLastIndex((q) => q[0] <= x), 0, a.length - 2),
    [[p, u], [q, v]] = [a[i], a[i + 1]];
  return u + (v - u) * cl((x - p) / (q - p), 0, 1);
}
// A hand that hangs loose: every finger has three parts, each a little smaller and more bent towards the palm
function handBalls(e) {
  const out = [[0, 0.95, 0, 0.5, 0.4, 0.5], [0, 0.55, 0.02, 0.42, 0.36, 0.7], [0.02, 0.22, 0.02, 0.38, 0.3, 0.8], [-0.14, 0.45, -0.5, 0.36, 0.34, 0.34], [-0.1, 0.45, 0.45, 0.3, 0.4, 0.3]];
  const finger = (p, long, wide, side, bent, more) => {
    let a = bent;
    [0.42, 0.32, 0.26].forEach((part, i) => {
      const l = long * part,
        d = [-Si(a) * 1.25, -C(a), side],
        m = p.map((v, k) => v + (d[k] * l) / 2);
      out.push([...m, wide * 1.12 * (1 - i * 0.1), l * 0.68, wide * (1 - i * 0.1)]);
      // the knuckle
      if (i) out.push([...p, wide * 1.15 * (1 - i * 0.08), wide * 0.62, wide * 1.04 * (1 - i * 0.08)]);
      p = p.map((v, k) => v + d[k] * l);
      a += more;
    });
  };
  finger([0.02, 0.08, -0.58], 0.98, 0.17, -0.05, 0.12, 0.2);
  finger([0.05, 0.06, -0.19], 1.1, 0.175, 0, 0.16, 0.24);
  finger([0.03, 0.08, 0.2], 1, 0.165, 0.04, 0.22, 0.27);
  finger([-0.02, 0.14, 0.57], 0.8, 0.145, 0.1, 0.28, 0.3);
  finger([-0.12, 0.56, -0.62], 0.95, 0.2, -0.55, 0.25, 0.12);
  return out.map(([x, ...q]) => [x * e, ...q]);
}
// A bare foot with an arch on the inside, a heel, an ankle and five toes
function footBalls(e) {
  const out = [
    [0, 0.95, 0.42, 0.62, 0.7, 0.32], [0, -0.1, 0.62, 0.52, 0.85, 0.32], // ankle and heel
    [-0.56, 0.75, 0.42, 0.14, 0.24, 0.1], [0.56, 0.6, 0.46, 0.14, 0.24, 0.1], // the bones beside the ankle
    [0.02, 0.25, 0.12, 0.5, 0.7, 0.4], [0.1, -0.2, -0.15, 0.56, 0.52, 0.42], [0.22, -0.62, 0.1, 0.42, 0.34, 0.7], // the back of the foot
    [-0.02, -0.5, -0.48, 0.72, 0.42, 0.26], [-0.4, -0.55, -0.55, 0.3, 0.38, 0.2], // the ball
  ];
  for (const [x, z, w, l] of [[-0.46, -0.84, 0.21, 0.17], [-0.12, -0.86, 0.135, 0.15], [0.14, -0.81, 0.125, 0.14], [0.38, -0.74, 0.12, 0.13], [0.6, -0.65, 0.115, 0.12]])
    out.push([x, -0.62, z + 0.1, w * 0.85, 0.26, l], [x, -0.7, z - 0.03, w, 0.24, l * 0.6]);
  return out.map(([x, ...q]) => [x * e, ...q]);
}
// Melted pieces, always made with the same numbers and then stretched, so each is only worked out
// once. A ball is [x, y, z, half the width, height and depth]
const MOLDS = {};
function mold(k) {
  if (MOLDS[k]) return MOLDS[k];
  const e = k.endsWith("r") ? -1 : 1, // the left hand is made, and the right one is its mirror image
    two = (x, ...q) => [[x, ...q], [-x, ...q]],
    scalp = [[0, 0.32, 0.2, 0.84, 0.76, 0.92], [0, -0.05, 0.5, 0.72, 0.6, 0.5]],
    balls = {
      chestm: [[0, 0.24, 0, 0.8, 0.62, 0.9], [0, -0.5, 0, 0.66, 0.62, 0.82], ...two(0.32, 0.78, 0.12, 0.42, 0.16, 0.42), ...two(0.34, 0.36, -0.48, 0.36, 0.24, 0.38), [0, 0.88, 0.08, 0.3, 0.14, 0.42], ...two(0.72, 0.6, 0.05, 0.33, 0.25, 0.48)],
      chestf: [[0, 0.22, 0, 0.78, 0.62, 0.86], [0, -0.55, 0, 0.66, 0.6, 0.8], ...two(0.32, 0.78, 0.12, 0.4, 0.15, 0.4), [0, 0.88, 0.08, 0.28, 0.14, 0.38], ...two(0.72, 0.6, 0.05, 0.32, 0.23, 0.48)],
      chestc: [[0, 0.22, 0, 0.8, 0.62, 0.88], [0, -0.5, 0, 0.74, 0.62, 0.9], ...two(0.32, 0.78, 0.12, 0.42, 0.16, 0.4), [0, 0.88, 0.08, 0.3, 0.14, 0.4], ...two(0.72, 0.6, 0.05, 0.32, 0.24, 0.45)],
      round: [[0, 0.28, 0, 0.82, 0.6, 0.8], [0, -0.42, -0.14, 0.86, 0.62, 0.98], ...two(0.32, 0.78, 0.12, 0.42, 0.16, 0.4), [0, 0.88, 0.08, 0.32, 0.14, 0.4], ...two(0.72, 0.6, 0.05, 0.33, 0.25, 0.48)],
      hips: [[0, 0.3, 0, 0.92, 0.7, 0.92], ...two(0.46, -0.25, 0.08, 0.52, 0.62, 0.86)],
      hipsf: [[0, 0.3, 0, 0.92, 0.7, 0.92], ...two(0.46, -0.25, 0.08, 0.52, 0.62, 0.86)],
      arm: [[0, 0.72, 0, 1.04, 0.28, 1.06], [0, 0.2, 0, 0.94, 0.7, 1.02], [0, -0.55, 0, 0.78, 0.45, 0.8]],
      fore: [[0, 0.45, 0, 1, 0.55, 1.02], [0, -0.4, 0, 0.66, 0.6, 0.78]],
      thigh: [[0, 0.5, 0, 1.04, 0.55, 1.1], [0, -0.35, -0.02, 0.76, 0.65, 0.82]],
      shin: [[0, 0.84, -0.12, 0.78, 0.16, 0.8], [0, 0.32, 0.18, 0.95, 0.55, 1.02], [0, -0.45, 0.04, 0.6, 0.55, 0.68]],
      // cloth hangs straighter, and is cut off by HEM
      sleeve: [[0, 0.45, 0, 1, 0.55, 1.02], [0, -0.5, 0, 0.98, 0.9, 1]],
      shorts: [[0, 0.3, 0, 1, 0.95, 1.06], [0, -0.45, 0, 1.02, 1, 1.05]],
      cloth: [[0, 0.4, 0, 1, 0.6, 1.04], [0, -0.5, 0.02, 0.86, 0.9, 0.92]],
      head: [
        [0, 0.25, 0.1, 0.76, 0.73, 0.87], [0, -0.06, -0.2, 0.62, 0.55, 0.62], ...two(0.34, -0.3, -0.36, 0.28, 0.28, 0.32), [0, -0.55, -0.2, 0.47, 0.36, 0.5],
        [0, -0.8, -0.5, 0.2, 0.14, 0.2], [0, 0.13, -0.7, 0.42, 0.07, 0.13], [0, -0.06, -0.84, 0.06, 0.2, 0.1], [0, -0.25, -0.94, 0.1, 0.085, 0.13], ...two(0.085, -0.28, -0.86, 0.07, 0.06, 0.09), ...two(0.77, -0.1, 0.12, 0.07, 0.2, 0.13),
      ],
      shoe: [[0, -0.25, -0.45, 0.8, 0.6, 0.55], [0, 0.15, 0.4, 0.68, 0.9, 0.5], [0, -0.6, 0, 0.8, 0.35, 0.98]],
      ...Object.fromEntries(["l", "r"].flatMap((d) => [["hand" + d, handBalls(e)], ["bare" + d, footBalls(e)]])),
      short: scalp,
      long: [...scalp, [0, -0.75, 0.55, 0.74, 0.95, 0.4], ...two(0.76, -0.4, 0.22, 0.2, 0.75, 0.42)],
      bun: [...scalp, [0, 0.75, 0.95, 0.36, 0.36, 0.36]],
      tail: [...scalp, [0, 0.4, 1.12, 0.2, 0.2, 0.2], [0, -0.3, 1.3, 0.22, 0.75, 0.24]],
      curly: [...scalp, ...Array.from({ length: 22 }, (_, i) => {
        // spread evenly over the back and the top
        const y = 1 - (i + 0.5) / 15,
          r = Math.sqrt(Math.max(0, 1 - y * y)),
          a = i * 2.4;
        return [0.8 * r * C(a), 0.35 + 0.75 * y, 0.25 + 0.85 * r * Si(a), 0.27, 0.25, 0.27];
      }).filter((q) => q[2] > -0.35 || q[1] > 0.75)],
      thin: [...two(0.7, -0.02, 0.35, 0.16, 0.32, 0.45), [0, -0.05, 0.82, 0.6, 0.36, 0.22]],
      beard: [[0, -0.86, -0.42, 0.42, 0.3, 0.38], ...two(0.42, -0.55, -0.3, 0.16, 0.4, 0.3)],
    }[k],
    o = melted(balls.map(([x, y, z, ...s]) => O("sphere", [x, y, z], s, "Marble")));
  if (/^(hand|bare)/.test(k)) o.melt.soft = 0.3;
  return (MOLDS[k] = { c: o.p, s: o.s, melt: { ...o.melt, fine: /^(head|hand|bare)/.test(k) ? 64 : 40 } });
}
// where the front of the head is at x, y, in the numbers of its mold
function faceAt(x, y) {
  const { c, melt } = mold("head"),
    f = meltDist(melt);
  let z = -1.2;
  while (z < 0.5 && f(x - c[0], y - c[1], z - c[2]) > 0) z += 0.005;
  return z;
}
const NECK = { p: [[1, -1], [0.82, -0.7], [0.72, -0.2], [0.7, 0.6], [0.6, 0.9], [0.05, 1]], smooth: true },
  SKIRT = { p: [[0.96, -1], [1, -0.97], [0.8, -0.2], [0.58, 0.8], [0.52, 1]], smooth: true };
const hairOf = (w) => w.hairC || (w.age > 68 ? "#dcd9d2" : w.age > 52 ? "#8d8880" : "#4a2f1d");
// The pieces of person w standing with the arms down, hips first and every piece after the one it hangs on:
// { k, up, J: the joint, c: the middle, s, type, mat, bend: how it is turned for this age, R: its own turn }
function bodyOf(w) {
  const { age, wide } = w,
    m = w.sex == "m",
    grown = cl((age - 10) / 8, 0, 1),
    // only grown-ups have the body shape of a man or a woman, always under the suit or clothes
    adult = age >= 18,
    H = (m ? 1.78 : 1.66) * w.tall * along([[3, 0.54], [5, 0.62], [8, 0.73], [11, 0.83], [14, 0.93], [18, 1], [60, 1], [100, 0.95]], age),
    hh = H / along([[3, 4.9], [5, 5.4], [8, 6], [11, 6.5], [14, 7], [18, 7.5]], age),
    hip = H * along([[3, 0.42], [8, 0.47], [14, 0.505], [18, 0.52]], age),
    sh = H - hh * 1.14, // the shoulders
    sw = H * (0.098 + grown * (m ? 0.02 : 0.004)) * (0.75 + 0.25 * wide),
    hw = H * (0.074 + (adult && !m ? 0.01 : 0)) * (0.6 + 0.4 * wide),
    deep = H * 0.062 * (0.35 + 0.65 * wide),
    r = H * (0.028 - 0.002 * grown) * (0.5 + 0.5 * wide) * (m || grown < 1 ? 1 : 0.9),
    old = cl((age - 60) / 30, 0, 1),
    skin = fullMat({ a: w.skin, gloss: 0.15 }),
    cloth = (a) => fullMat({ a, gloss: 0.05, refl: 0 }),
    hairM = fullMat({ a: hairOf(w), gloss: 0.35 }),
    suit = cloth(SUIT),
    top = w.top == "none" ? suit : cloth(w.topC),
    low = w.low == "none" ? suit : cloth(w.lowC),
    out = [],
    add = (k, up, J, c, s, type, mat, more) => out.push({ k, up, J, c, s, type, mat, ...more }),
    // a melted piece with the middle c, where 1 in the mold is u
    form = (k, up, J, n, c, u, mat, more) => {
      const q = mold(n);
      add(k, up, J, c.map((v, i) => v + q.c[i] * u[i]), q.s.map((v, i) => v * u[i]), "melt", mat, {
        melt: q.melt,
        // which outline, and where it starts and ends on the piece
        ...(LOFT[n] ? { m: n, t: [1, -1].map((e) => (e * (more?.half || u[1]) - q.c[1] * u[1]) / (q.s[1] * u[1])) } : {}),
        ...more,
      });
    },
    // a piece that hangs from height a to b, a little longer so the joints are round
    rod = (k, up, n, x, a, b, rad, mat) => {
      const h = (a - b) / 2 + rad * 0.55;
      form(k, up, [x, a, 0], n, [x, (a + b) / 2, 0], [rad, h, rad], mat, { half: (a - b) / 2 });
    };
  form("hips", undefined, [0, hip, 0], adult && !m ? "hipsf" : "hips", [0, hip + H * 0.025, 0], [hw * 1.15, H * 0.062, deep * 1.02], low);
  const waist = [0, hip + H * 0.06, 0],
    tall = (sh + H * 0.012 - hip - H * 0.035) / 2,
    turnX = (a) => rotOf({ rx: a, ry: 0, rz: 0 });
  form("chest", "hips", waist, adult && wide > 1.2 ? "round" : !adult ? "chestc" : m ? "chestm" : "chestf", [0, hip + H * 0.035 + tall, 0], [sw * 1.02, tall, deep * 1.06], top, { bend: turnX(-16 * old) });
  const neck = [0, H - hh * 0.95, deep * 0.1];
  add("neck", "chest", [0, sh, 0], [0, (sh + H - hh * 0.68) / 2, deep * 0.12], [r * 1.75, (H - hh * 0.68 - sh) / 2 + H * 0.008, r * 1.75], "turn", skin, { turn: NECK, bend: turnX(-6 * old) });
  // the head, and what sits on it, in the numbers of its mold
  const u = [hh * (0.43 - 0.03 * grown), hh / 2, hh * 0.44],
    hc = [0, H - hh / 2, -deep * 0.08],
    on = (x, y, z) => [hc[0] + x * u[0], hc[1] + y * u[1], hc[2] + z * u[2]],
    size = (...s) => s.map((v, i) => v * u[i]);
  form("head", "neck", neck, "head", hc, u, skin, { bend: turnX(14 * old) });
  if (w.hair != "none") form("hair", "head", hc, w.hair, hc, u, hairM);
  const big = 1.2 - 0.2 * grown, // children have large eyes
    ey = -0.02 - 0.08 * (1 - grown);
  for (const [d, x] of [["l", 0.3], ["r", -0.3]]) {
    const z = faceAt(x, ey);
    add("eye." + d, "head", hc, on(x, ey, z + 0.07), size(0.15 * big, 0.105 * big, 0.12), "sphere", fullMat({ a: "#f6f3ee", gloss: 0.8 }));
    add("iris." + d, "head", hc, on(x * 0.98, ey, z - 0.025), size(0.07 * big, 0.08 * big, 0.04), "sphere", fullMat({ a: w.eyeC, gloss: 1 }));
    add("lid." + d, "head", hc, on(x, ey + 0.065 * big, z + 0.085), size(0.175 * big, 0.085 * big, 0.15), "sphere", skin);
    add("brow." + d, "head", hc, on(x, ey + 0.23 * big, faceAt(x, ey + 0.23 * big) + 0.02), size(0.17, 0.028, 0.06), "sphere", hairM);
  }
  const lips = fullMat({ a: "#" + w.skin.slice(1).match(/../g).map((v, i) => Math.round(parseInt(v, 16) * [0.86, 0.6, 0.6][i]).toString(16).padStart(2, "0")).join(""), gloss: 0.3 });
  for (const [k, y, h] of [["mouth", -0.47, 0.03], ["lip", -0.525, 0.04]]) add(k, "head", hc, on(0, y, faceAt(0, y) + 0.05), size(0.19, h, 0.085), "sphere", lips);
  if (w.face == "beard" || w.face == "both") form("beard", "head", hc, "beard", hc, u, hairM);
  if (w.face == "glasses" || w.face == "both") {
    const metal = fullMat({ a: "#2a2a2e", gloss: 0.8 }),
      z = faceAt(0.1, ey) - 0.12;
    for (const [d, x] of [["l", 0.31], ["r", -0.31]]) {
      add("lens." + d, "head", hc, on(x, ey, z), [0.32 * u[0], 0.025 * u[2], 0.26 * u[1]], "tube", metal, { R: turnX(90), edge: 0.12 });
      add("temple." + d, "head", hc, on(x * 2.05, ey + 0.05, z / 2 + 0.05), size(0.02, 0.025, 0.46), "box", metal);
    }
    add("bridge", "head", hc, on(0, ey + 0.04, z), size(0.09, 0.025, 0.03), "box", metal);
  }
  const arm = H * (0.155 + 0.015 * grown),
    fore = H * (0.13 + 0.015 * grown),
    leg = 0.045 * H * (0.45 + 0.55 * wide),
    knee = hip * 0.53,
    ankle = H * 0.045;
  for (const [d, e] of [["l", 1], ["r", -1]]) {
    const x = e * (sw - r * 0.75),
      y = sh - r * 1.15;
    const sleeves = w.top == "long",
      wrist = y - arm - fore,
      t = e * hw * 0.52,
      legs = w.low == "long";
    rod("arm." + d, "chest", "arm", x, y, y - arm, sleeves ? r * 1.12 : r, sleeves ? top : skin);
    if (w.top == "tee") rod("sleeve." + d, "arm." + d, "sleeve", x, y, y - arm * 0.55, r * 1.3, top);
    rod("fore." + d, "arm." + d, sleeves ? "cloth" : "fore", x, y - arm, wrist, r * (sleeves ? 1 : 0.84), sleeves ? top : skin);
    form("hand." + d, "fore." + d, [x, wrist, 0], "hand" + d, [x, wrist - H * 0.038, 0], [H * 0.02, H * 0.05, H * 0.026], skin);
    rod("thigh." + d, "hips", legs ? "cloth" : "thigh", t, hip, knee, legs ? leg * 1.08 : leg, legs ? low : skin);
    if (w.low == "shorts" || w.low == "none") rod("short." + d, "thigh." + d, "shorts", t, hip, w.low == "none" ? hip * 0.8 : hip * 0.64, leg * (w.low == "none" ? 1.2 : 1.3), low);
    rod("shin." + d, "thigh." + d, legs ? "cloth" : "shin", t, knee, ankle, leg * (legs ? 0.96 : 0.78), legs ? low : skin);
    if (w.shoe == "none") form("foot." + d, "shin." + d, [t, ankle, 0], "bare" + d, [t, H * 0.026, -H * 0.028], [H * 0.027, H * 0.027, H * 0.066], skin);
    else form("foot." + d, "shin." + d, [t, ankle, 0], "shoe", [t, H * 0.03, -H * 0.03], [H * 0.031, H * 0.031, H * 0.074], cloth(w.shoeC));
  }
  if (w.low == "skirt" || w.low == "gown") {
    const a = hip + H * 0.06,
      b = w.low == "gown" ? H * 0.07 : hip * 0.48;
    add("skirt", "hips", waist, [0, (a + b) / 2, 0], [hw * 1.9, (a - b) / 2, Math.max(deep * 2, hw * 1.45)], "turn", low, { turn: SKIRT });
  }
  return out;
}
// ---------- smooth bodies ----------
// The pieces are drawn as one skin where they have the same surface: a shirt with its arms, trousers with
// both legs. They only flow together around a joint, or an arm would grow into the side of the body.
const FUSED = /^(hips|chest|arm|sleeve|fore|thigh|short|shin)\b/,
  HEM = { sleeve: -0.62, short: -0.62, fore: -0.9, shin: -0.88, chest: -0.9 }; // where cloth ends
// The outline of each piece from the joint at the top to the one at the bottom, as on a real body:
// [how far down, half the width, half the depth, how far out, how far back], compared to the size of the piece
const LOFT = {
    chestm: [[0, 0.3, 0.42, 0, 0.1], [0.05, 0.4, 0.5, 0, 0.12], [0.11, 0.66, 0.64, 0, 0.1], [0.17, 0.87, 0.76, 0, 0.06], [0.24, 0.92, 0.86, 0, 0.02], [0.36, 0.88, 0.97, 0, -0.02], [0.52, 0.82, 0.95], [0.7, 0.74, 0.87], [0.86, 0.69, 0.82], [1, 0.69, 0.84]],
    chestf: [[0, 0.29, 0.42, 0, 0.1], [0.05, 0.38, 0.5, 0, 0.12], [0.11, 0.65, 0.62, 0, 0.1], [0.17, 0.85, 0.74, 0, 0.06], [0.24, 0.89, 0.84, 0, 0.02], [0.38, 0.84, 0.96, 0, -0.03], [0.54, 0.76, 0.9], [0.72, 0.66, 0.8], [0.86, 0.63, 0.78], [1, 0.67, 0.84]],
    chestc: [[0, 0.32, 0.42, 0, 0.1], [0.05, 0.42, 0.5, 0, 0.1], [0.11, 0.62, 0.62, 0, 0.08], [0.17, 0.8, 0.74, 0, 0.05], [0.25, 0.85, 0.86, 0, 0.02], [0.4, 0.83, 0.94], [0.6, 0.79, 0.93, 0, -0.03], [0.8, 0.76, 0.94, 0, -0.05], [1, 0.76, 0.94, 0, -0.02]],
    round: [[0, 0.3, 0.4, 0, 0.12], [0.05, 0.4, 0.46, 0, 0.14], [0.11, 0.62, 0.56, 0, 0.12], [0.17, 0.82, 0.68, 0, 0.08], [0.25, 0.9, 0.8, 0, 0.02], [0.4, 0.9, 0.92, 0, -0.04], [0.6, 0.92, 1.02, 0, -0.1], [0.8, 0.93, 1.04, 0, -0.12], [1, 0.9, 0.98, 0, -0.06]],
    hips: [[0, 0.88, 0.84], [0.25, 0.97, 0.94, 0, 0.05], [0.55, 1.06, 1.06, 0, 0.12], [0.8, 1.04, 1.03, 0, 0.13], [1, 0.95, 0.9, 0, 0.08]],
    hipsf: [[0, 0.77, 0.82], [0.2, 0.88, 0.92, 0, 0.05], [0.45, 1.02, 1.06, 0, 0.13], [0.72, 1.07, 1.1, 0, 0.17], [1, 0.95, 0.92, 0, 0.09]],
    arm: [[0, 0.6, 0.72, -0.1], [0.06, 0.86, 0.98, 0], [0.14, 1.02, 1.1, 0.06], [0.25, 1.02, 1.1, 0.08], [0.42, 0.93, 1.03, 0.02, -0.02], [0.6, 0.87, 1, 0, -0.05], [0.78, 0.8, 0.88, 0, -0.02], [0.93, 0.77, 0.8], [1, 0.78, 0.78]],
    fore: [[0, 0.95, 0.94], [0.12, 1.03, 1, 0.03], [0.28, 1.04, 0.98, 0.04, -0.02], [0.5, 0.9, 0.84], [0.75, 0.66, 0.69], [0.92, 0.5, 0.62], [1, 0.48, 0.62]],
    thigh: [[0, 1.02, 1.1], [0.15, 1.06, 1.14, 0.02, -0.02], [0.35, 1, 1.08, 0.03, -0.07], [0.6, 0.85, 0.94, 0.01, -0.08], [0.82, 0.72, 0.8, 0, -0.04], [0.94, 0.67, 0.74, 0, -0.04], [1, 0.65, 0.72, 0, -0.04]],
    shin: [[0, 0.95, 1, 0, -0.08], [0.09, 0.88, 0.94, 0, -0.02], [0.2, 0.94, 1.02, 0, 0.1], [0.33, 0.98, 1.06, 0.01, 0.18], [0.5, 0.84, 0.94, 0, 0.16], [0.7, 0.62, 0.72, 0, 0.1], [0.88, 0.5, 0.6, 0, 0.05], [1, 0.52, 0.66, 0, 0.06]],
    sleeve: [[0, 0.85, 0.95], [0.2, 1, 1.05], [0.5, 1, 1.06], [1, 0.98, 1.04]],
    shorts: [[0, 0.95, 1.02], [0.2, 1, 1.05], [0.6, 1, 1.05], [1, 0.98, 1.03]],
    cloth: [[0, 0.93, 1, 0, -0.03], [0.15, 0.97, 1.02], [0.5, 0.93, 0.98], [1, 0.9, 0.95]],
  },
  // muscles and bones on top of that: [side, down, back, half the width, height and depth]
  MUSCLE = {
    arm: [[0, 0.42, -0.62, 0.55, 0.2, 0.42], [0, 0.4, 0.6, 0.55, 0.24, 0.42]], // biceps and triceps
    fore: [[0, 0.02, 0.66, 0.42, 0.09, 0.32], [0.35, 0.22, 0.1, 0.62, 0.17, 0.62]], // elbow
    thigh: [[-0.3, 0.8, -0.42, 0.36, 0.09, 0.4], [0.3, 0.72, -0.42, 0.36, 0.13, 0.42]],
    shin: [[0, 0, -0.68, 0.48, 0.08, 0.36], [0.4, 0.3, 0.72, 0.42, 0.16, 0.42], [-0.4, 0.33, 0.72, 0.44, 0.17, 0.44]], // kneecap and calf
    chestf: [[0.37, 0.42, -0.62, 0.36, 0.13, 0.46], [-0.37, 0.42, -0.62, 0.36, 0.13, 0.46], [0.38, 0.3, 0.6, 0.3, 0.14, 0.24], [-0.38, 0.3, 0.6, 0.3, 0.14, 0.24]],
    chestm: [[0.36, 0.33, -0.62, 0.38, 0.13, 0.3], [-0.36, 0.33, -0.62, 0.38, 0.13, 0.3], [0.4, 0.3, 0.62, 0.32, 0.14, 0.26], [-0.4, 0.3, 0.62, 0.32, 0.14, 0.26]],
  };
const STEPS = 48,
  lofts = {};
// the outline in many small steps, along a soft curve
function loftOf(k) {
  if (lofts[k]) return lofts[k];
  const L = LOFT[k],
    out = new Float64Array((STEPS + 1) * 4);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS,
      n = cl(L.findLastIndex((q) => q[0] <= t), 0, L.length - 2),
      [p, q] = [L[n], L[n + 1]],
      u = (t - p[0]) / (q[0] - p[0]);
    for (let c = 1; c < 5; c++) {
      const v = (j) => L[cl(j, 0, L.length - 1)],
        // the slope at a row, so the curve has no corners there
        m = (j) => ((v(j + 1)[c] || 0) - (v(j - 1)[c] || 0)) / (v(j + 1)[0] - v(j - 1)[0] || 1),
        far = q[0] - p[0],
        [a, b] = [p[c] || 0, q[c] || 0];
      out[i * 4 + c - 1] = a + (b - a) * u * u * (3 - 2 * u) + m(n) * far * u * (1 - u) ** 2 - m(n + 1) * far * u * u * (1 - u);
    }
  }
  return (lofts[k] = out);
}
// The distance to an outline: m its name, p the joint at the top, R its turn, s [half the width, length, half
// the depth] and e the side, 1 or -1
function loftDist({ m, p, s, e, ...turn }) {
  const R = rotOf(turn),
    T = loftOf(m),
    [w, len, d] = s,
    most = Math.max(w, d) * 1.4,
    c = [0, 1, 2].map((k) => p[k] - (R[k * 3 + 1] * len) / 2),
    ball = Math.hypot(len / 2, most);
  return {
    least: (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - ball,
    d(x, y, z) {
      x -= p[0];
      y -= p[1];
      z -= p[2];
      const X = R[0] * x + R[3] * y + R[6] * z,
        Y = -(R[1] * x + R[4] * y + R[7] * z) / len,
        Z = R[2] * x + R[5] * y + R[8] * z,
        t = cl(Y, 0, 1) * STEPS,
        i = Math.min(t | 0, STEPS - 1),
        u = t - i,
        at = (k) => T[i * 4 + k] + (T[i * 4 + 4 + k] - T[i * 4 + k]) * u,
        a = at(0) * w,
        b = at(1) * d,
        q = (X - at(2) * w * e) / a,
        r = (Z - at(3) * d) / b,
        n = Math.hypot(q, r),
        g = Math.hypot(q / a, r / b),
        flat = n > 1e-6 && g > 1e-6 ? (n * (n - 1)) / g : -Math.min(a, b),
        // where the outline gets wider quickly, the nearest point is not straight to the side
        steep = ((T[i * 4 + 4] - T[i * 4]) * w * STEPS) / len,
        side = flat / Math.sqrt(1 + steep * steep),
        // round ends
        over = Math.abs(Y - cl(Y, 0, 1)) * len;
      return over > 0 ? Math.hypot(Math.max(side + Math.min(a, b) * 0.6, 0), over) - Math.min(a, b) * 0.6 : side;
    },
  };
}
// The distance to the pieces in `body`, each { loft, balls: [middle, half sizes, turn], up, j, k, cut }, see meltDist()
function bodyDist(body) {
  const a = body.map(({ loft, balls, up, j, k, cut }) => ({
      r: Math.min(loft.s[0], loft.s[2]),
      loft: loftDist(loft),
      up,
      j,
      k,
      cut,
      balls: balls.map(([p, s, R]) => ({ d: distOf({ type: "sphere", p, s, ...R }), k: Math.min(...s) * 0.8 })),
    })),
    at = new Float64Array(a.length),
    join = (d, e, k) => {
      const h = Math.max(k - Math.abs(d - e), 0) / (k || 1);
      return Math.min(d, e) - (h * h * k) / 4;
    };
  return (x, y, z) => {
    a.forEach((q, i) => {
      const l = q.loft.least(x, y, z);
      let d = l > 0.06 ? l : q.loft.d(x, y, z);
      for (const b of q.balls) {
        const least = b.d.least(x, y, z);
        // far away only the sign matters
        d = least > 0.06 ? Math.min(d, least) : join(d, b.d.d(x, y, z), b.k);
      }
      if (q.cut) d = Math.max(d, q.cut[0] * x + q.cut[1] * y + q.cut[2] * z - q.cut[3]);
      at[i] = d;
    });
    for (let i = a.length - 1; i > 0; i--) {
      const { up, j, k, r } = a[i],
        near = Math.max(0, 1 - Math.hypot(x - j[0], y - j[1], z - j[2]) / (r * 3));
      at[up] = join(at[up], at[i], k * near);
    }
    return at[0];
  };
}
// The shapes n as they are drawn, where people are smooth. `final` is for finished pictures
function smoothPeople(n, final) {
  if (!n.some((o) => o.limb)) return n;
  const out = new Map(n.map((o) => [o, o]));
  for (const a of Object.values(Object.groupBy(n.filter((o) => o.limb && o.g), (o) => o.g))) {
    const by = new Map(a.map((o) => [o.limb.k, o]));
    if (by.size < a.length) continue; // two people in one group
    const can = (o) => FUSED.test(o.limb.k) && o.limb.m && o.type == "melt" && !o.light && !o.twist && !o.curve,
      look = new Map(a.map((o) => [o, JSON.stringify([o.mat, o.clear, o.unseen])])),
      sets = new Map(), // the first piece of each, and all its pieces with the one they hang on
      home = new Map();
    for (const o of a) {
      if (!can(o)) continue;
      let up = by.get(o.limb.up),
        steps = 0;
      while (up && !(can(up) && look.get(up) == look.get(o)) && steps++ < 9) up = by.get(up.limb.up);
      const first = home.get(up) || o;
      home.set(o, first);
      if (first == o) sets.set(o, []);
      sets.get(first).push([o, up]);
    }
    for (const [first, set] of sets) {
      const T = flip3(rotOf(first)),
        no = new Map(set.map(([o], i) => [o, i])),
        round = (v) => Math.round(v * 1e4) / 1e4,
        here = (p) => turn3(T, p.map((v, i) => v - first.p[i])),
        body = set.map(([o, up]) => {
          const R = rotOf(o),
            name = o.limb.k.split(".")[0],
            // a hem, unless more of the same comes after it
            hem = look.get(o) == look.get(by.get("hips") || o) || name != "chest" ? HEM[name] : HEM.chest,
            more = set.some(([, q]) => q == o),
            cloth = /^(sleeve|short)$/.test(name) || (/^(fore|shin)$/.test(name) && look.get(o) == look.get(by.get(name == "fore" ? "chest" : "hips") || o)),
            down = turn3(T, [-R[1], -R[4], -R[7]]),
            { m, t } = o.limb,
            // the top of the outline, and its size
            top = o.p.map((v, i) => v + R[i * 3 + 1] * t[0] * o.s[1]),
            size = [o.s[0], (t[0] - t[1]) * o.s[1], o.s[2]],
            { rx, ry, rz } = anglesOf(mul3(T, R)),
            own = { rx: round(rx), ry: round(ry), rz: round(rz) };
          return {
            loft: { m, p: here(top).map(round), s: size.map(round), e: o.limb.k.endsWith(".r") ? -1 : 1, ...own },
            balls: (MUSCLE[m] || []).map(([x, y, z, ...q]) => [
              here(top.map((v, i) => v + turn3(R, [x * size[0] * (o.limb.k.endsWith(".r") ? -1 : 1), -y * size[1], z * size[2]])[i])).map(round),
              q.map((v, i) => round(v * size[i])),
              own,
            ]),
            ...(up ? { up: no.get(up), // an elbow or a knee goes straight on, and would swell with a wide joint
              k: round(Math.min(o.s[0], o.s[2]) * (name == "arm" ? 0.7 : name == "thigh" ? 0.65 : /^(sleeve|short)$/.test(name) ? 0.5 : 0.25)) } : {}),
            // the joint is at the top of a sleeve too
            j: here(o.p.map((v, i) => v + turn3(R, o.limb.j.map((q, k) => q * o.s[k]))[i])).map(round),
            ...((name == "chest" || (cloth && !more)) && hem ? { cut: [...down.map(round), round(down.reduce((s, v, i) => s + v * here(o.p)[i], 0) - hem * o.s[1])] } : {}),
          };
        }),
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      const grow = (p, s, q) => {
        const R = rotOf(q);
        for (let k = 0; k < 3; k++) {
          const e = Math.hypot(R[k * 3] * s[0], R[k * 3 + 1] * s[1], R[k * 3 + 2] * s[2]);
          lo[k] = Math.min(lo[k], p[k] - e);
          hi[k] = Math.max(hi[k], p[k] + e);
        }
      };
      for (const { loft, balls } of body) {
        const [w, len, d] = loft.s,
          R = rotOf(loft);
        // an outline may be wider than its piece
        grow(loft.p.map((v, k) => v - (R[k * 3 + 1] * len) / 2), [w * 1.15, len * 0.6 + d * 0.3, d * 1.25], loft);
        for (const q of balls) grow(...q);
      }
      const c = lo.map((v, k) => round((v + hi[k]) / 2)),
        b = lo.map((v, k) => round((hi[k] - v) / 2)),
        mid = turn3(flip3(T), c);
      for (const q of body) {
        q.loft.p = q.loft.p.map((v, k) => round(v - c[k]));
        for (const l of q.balls) l[0] = l[0].map((v, k) => round(v - c[k]));
        if (q.cut) q.cut[3] = round(q.cut[3] - c.reduce((s, v, k) => s + v * q.cut[k], 0));
        q.j = q.j.map((v, k) => round(v - c[k]));
      }
      for (const [o] of set) out.delete(o);
      out.set(first, { ...first, p: first.p.map((v, i) => v + mid[i]), s: b, melt: { body, b, fine: final ? 96 : 56 } });
    }
  }
  return [...out.values()];
}
// the piece of a person that was hit at point p, since many are drawn as one
function limbAt(o, p) {
  if (!o?.limb || !o.g) return o;
  const a = S.o.filter((q) => q.g == o.g && q.limb && FUSED.test(q.limb.k) && JSON.stringify(q.mat) == JSON.stringify(o.mat)),
    far = (q) => Math.min(...unmelt(q).map((b) => distOf(b).d(...p)));
  return FUSED.test(o.limb.k) && a.length ? a.reduce((x, q) => (far(q) < far(x) ? q : x)) : o;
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
      ...(q.melt ? { melt: copy(q.melt) } : {}),
      ...(q.edge ? { edge: q.edge } : {}),
      ...(q.turn ? { turn: copy(q.turn) } : {}),
      limb: { k: q.k, ...(q.m ? { m: q.m, t: q.t } : {}), ...(q.up ? { up: q.up, j } : { j: [0, 0, 0] }) },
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
  lowest = (a) => bnds(a)[0][1];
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
    { g, gn, l, off } = hips;
  now.forEach((o, n) => {
    const q = by.get(o.limb.k);
    if (q && matA.get(o.limb.k) == JSON.stringify(o.mat)) o.mat = q.mat;
    Object.assign(o, { g, gn, l }, off && { off });
    for (const k of ["light", "lc", "reach", "unseen", "clear"]) if (q?.[k]) o[k] = q[k];
    if (times.length) o.at = Object.fromEntries(times.map((i, t) => [i, stance(later[t][n])]));
  });
  now[0].who = w;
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
// ---------- the editor, only in the program ----------
let jointNow = "arm.l";
function personUI(F, n) {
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
  const L = sec(F, "Face", "Face and hair");
  color(L, "Skin", () => w().skin, set("skin"));
  color(L, "Eyes", () => w().eyeC, set("eyeC"));
  menu(L, "Hair", "hair", HAIR);
  color(L, "Hair color", () => hairOf(w()), set("hairC"));
  menu(L, "Beard and glasses", "face", FACES);
  const D = sec(F, "Clothes");
  D.append(el("p", { textContent: "People start in a plain suit, without clothes. Choose what they wear here." }));
  menu(D, "Top", "top", TOPS);
  color(D, "Top color", () => w().topC, set("topC"));
  menu(D, "Below", "low", LOWS);
  color(D, "Color below", () => w().lowC, set("lowC"));
  menu(D, "Shoes", "shoe", SHOES);
  color(D, "Shoe color", () => w().shoeC, set("shoeC"));
  const P = sec(F, "Pose", "Pose, arms and legs");
  pick(P, "Ready pose", { "": "Choose …", ...Object.fromEntries(Object.keys(POSES).map((k) => [k, k])) }, () => "", (k) => k && posePerson(hips, relOf(POSES[k]), true));
  const opt = {};
  for (const [k, [name]] of Object.entries(JOINTS))
    if (/^(head|chest)$/.test(k)) opt[k] = name;
    else for (const [d, side] of [["l", "Left "], ["r", "Right "]]) opt[k + "." + d] = side + name;
  // the piece that was clicked, if it can be moved
  const hit = cur()?.limb?.k;
  if (hit != personUI.hit && opt[hit]) jointNow = hit;
  personUI.hit = hit;
  pick(P, "Move", opt, () => jointNow, (v) => (jointNow = v), true);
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
    // another skin for each one, which can be changed
    const a = person({ ...PEOPLE[n], skin: SKINS[S.o.filter((o) => o.who).length % SKINS.length] }, newG(), n),
      [X, Z] = spot(bnds(a));
    move(a, X, -lowest(a), Z);
    if (!insert(a)) return;
    openS.add("Clothes");
    openS.add("Pose");
    panel();
    say(n + " added. Give them clothes, hair and a pose under Shape.");
  });
