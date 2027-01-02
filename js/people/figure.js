"use strict";
// ---------- drawing people ----------
// How a person is drawn. smoothPeople() puts a body around the pieces of each one. rust/src/body/figure.rs makes it.
// how the pieces of a person stand, seen from the hips
function standOf(hips, by) {
  const T = flip3(rotOf(hips));
  return {
    f: round4(hips.s[1] / formOf(hips.who).at.hips.s[1]),
    M: Object.fromEntries(BODY.pieces.map((k) => [k, { R: mul3(T, rotOf(by.get(k))).map(round4), p: turn3(T, sub3(by.get(k).p, hips.p)).map(round4) }])),
  };
}
// the names of the parts, as in figure.rs
const PERSON_PARTS = ["skin", "top", "low", "shoe", "skirt", "hair", "lips", "lash"],
  BODIES = new Map(); // the parts that were made last
// Parts of a person as { k: the piece, name, c: the middle, b: half the size, flesh: the model }. They are kept under `key`
function partsFrom(key, name, lists, numbers, skin) {
  let list = BODIES.get(key);
  if (list) return list;
  const kinds = [...SHAPE_LISTS, Float32Array],
    [head, ...all] = askBody(name, [F64], lists, numbers, kinds);
  list = Array.from({ length: head[0] }, (_, i) => {
    const [k, n, ...v] = head.subarray(i * 10 + 1, i * 10 + 11),
      own = all.slice(i * kinds.length, (i + 1) * kinds.length),
      flesh = shapeFrom(own, [v[6], 1, v[7]], skin);
    flesh.rest = own.at(-1);
    return { k: BODY.pieces[k], name: PERSON_PARTS[n], c: v.slice(0, 3), b: v.slice(3, 6), flesh };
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
    { M, f } = standOf(hips, by),
    worn = Object.fromEntries(garments.filter(isUnder).map((o) => [o.worn.fit.on, o])),
    under = [!!worn.bust, !!worn.hips],
    who = whoLists(w),
    stand = standList(M),
    look = JSON.stringify([under, who]),
    key = look + JSON.stringify([f, stand]),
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
    place = (o, { name, c, b, flesh }, on, g, more) =>
      add(o, {
        type: "flesh",
        flesh,
        ...more,
        p: turn3(rotOf(on), c).map((v, i) => on.p[i] + v * g),
        s: b.map((v) => v * g),
        rx: on.rx,
        ry: on.ry,
        rz: on.rz,
        ...(mats[name] && { mat: mats[name] }),
      });
  // what never bends is made once, and follows its own piece
  const still = partsFrom(look, "body_still", who, under),
    moving = partsFrom(key, "body_moving", [...who, stand], [...under, f]);
  for (const q of still) place(by.get(q.k), q, by.get(q.k), f, { paint: hips.paint });
  for (const q of moving) place(by.get(q.k), q, hips, 1, { paint: hips.paint });
  for (const o of garments) {
    const Q = tied(o);
    // none for underwear on somebody who is not grown up
    for (const q of partsFrom(Q.key + key, "body_worn", [...who, stand], [Q.id, f], Q.skin)) place(o, q, hips, 1);
  }
  addToHead(w, by.get("head"), f, hair, add);
  return out;
}
// the eyes, and hair and glasses that are ordinary shapes
function addToHead(w, head, f, hair, add) {
  const { at, u, eyes, head: joint } = formOf(w),
    turn = rotOf(head),
    size = u * f,
    r = BODY.eye,
    // something at p in the model
    on = (p, s, type, mat, more) => {
      const q = sub3(p, joint).map((v, i) => at.head.J[i] + v * u - at.head.c[i]);
      add(head, { type, mat, s: s.map((v) => v * size), p: turn3(turn, q).map((v, i) => head.p[i] + v * f), ...more });
    },
    behind = (y, z) => [0, joint[1] + y, joint[2] + z];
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
