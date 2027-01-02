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
  PEOPLE = MODELS.people;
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
        const s = el("script", { src: "models/people/body.js" });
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
// rust/src/body/people.rs, figure.rs and clothes.rs keep the body in a memory of their own, with the people and clothes
// that were made last
let PEOPLE_RUST = null,
  bodyBox; // the lowest and the highest corner of the body, for paint
function askBody(name, kinds, lists, numbers = [], more) {
  if (!PEOPLE_RUST) {
    PEOPLE_RUST = newRust();
    [bodyBox] = askIn(PEOPLE_RUST, "body", [F64], [JSON.stringify(BODY)], []);
    BINDS.clear();
  }
  try {
    return askIn(PEOPLE_RUST, name, kinds, lists, numbers, more);
  } catch (e) {
    PEOPLE_RUST = null; // it is not used again if something goes wrong
    throw e;
  }
}
// person w for Rust: State::who() in wasm.rs has the same order
const whoLists = (w) => [[w.sex, w.hair, w.top, w.low, w.shoe, w.face].join(" "), [w.age, w.tall, w.wide, w.grip]],
  standList = (M) => BODY.pieces.flatMap((k) => [...M[k].R, ...M[k].p]);
const HANG = { chest: "hips", neck: "chest", head: "neck", arm: "chest", fore: "arm", hand: "fore", thigh: "hips", shin: "thigh", foot: "shin" },
  hangs = (k) => {
    const [n, d] = k.split("."),
      up = HANG[n];
    return up && d && !/^(hips|chest)$/.test(up) ? up + "." + d : up;
  };
// What only depends on age, sex and size: how large 1 in the model is, the eyes and the joint of the head there, and
// for every piece its joint J, its middle c and its size s when the arms and legs hang straight down
const forms = new Map();
function formOf(w) {
  const key = [w.age, w.sex, w.tall, w.wide, w.grip].join();
  let F = forms.get(key);
  if (F) return F;
  const [a] = askBody("body_form", [F64], whoLists(w)),
    p = Array.from({ length: (a.length - 1) / 3 }, (_, i) => Array.from(a.subarray(i * 3 + 1, i * 3 + 4)));
  F = { u: a[0], eyes: [p[0], p[1]], head: p[2], at: Object.fromEntries(BODY.pieces.map((k, i) => [k, { J: p[i * 3 + 3], c: p[i * 3 + 4], s: p[i * 3 + 5] }])) };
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
