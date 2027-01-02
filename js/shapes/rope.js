"use strict";
// ---------- ropes and strings, and what hangs from them ----------
// rust/src/models/rope.rs has the physics, and tied.rs works out everything around it. This file has the buttons and the panel, and
// gathers the shapes for them. Ropes are made in the program only, but the website shows them. A shape of type "rope" has in `rope`:
//   len, r   how long it is, and its radius
//   lay      true if it is made of strands, as a rope, and not smooth as a string
//   soft     how much it stretches, 0 to 1
//   wind     how much it blows in a video, 0 to 1
//   a, b     its ends. Each has one of these:
//              { on, at }      tied to the shape with this id, where `at` is the place from -1 to 1 in its box. On another
//                              rope, at[0] is how far along it, from 0 to 1. `load` is true if that shape hangs
//              { free: true }  loose
//              {}              held in the air where it is
//   line     its points from -1 to 1 in its box, as the physics left them
//   was      how long the line is, to see if somebody made it larger
//   ok       what it was worked out from, see settled()
// What hangs has `hung` on all its shapes: { b: the number of the thing they are parts of, w: its weight in kg, p and r: where
// it hangs at rest and how it is turned }. A video starts from there.
const ROPE = { len: 2, r: 0.025, lay: true, soft: 0, wind: 0 },
  STRING = { len: 2, r: 0.006, lay: false, soft: 0, wind: 0 },
  MAX_ROPE = 60;
const isRope = (o) => o.type == "rope",
  TURNS = ["ry", "rx", "rz"],
  nodesOf = (len) => cl(Math.round(len * 10), 12, 40),
  // what can hang, and what a rope can be tied to
  canHang = (o) => !isRope(o) && !isScat(o) && o.type != "land" && !o.worn,
  canTie = (o) => o.type != "fx" && !isScat(o) && !o.worn;
// from a place in the box of shape o to the world, and back
const outOfBox = (o, q) => turn3(rotOf(o), q.map((v, k) => v * o.s[k])).map((v, k) => v + o.p[k]),
  intoBox = (o, p) => turn3(flip3(rotOf(o)), p.map((v, k) => v - o.p[k])).map((v, k) => v / o.s[k]);
const ropePoints = (o) => Array.from({ length: (o.rope.line?.length || 0) / 3 }, (_, i) => outOfBox(o, o.rope.line.slice(i * 3, i * 3 + 3))),
  longOf = (a) => a.reduce((n, p, i) => n + (i ? Math.hypot(...p.map((v, k) => v - a[i - 1][k])) : 0), 0);
// The settings for the model of a rope, see BUILT in build.js
const ropeSet = (o) => ({ r: +((o.rope?.r ?? ROPE.r) / o.s[1]).toPrecision(5), lay: o.rope?.lay !== false, l: o.rope?.line || [0, 1, 0, 0, -1, 0] });
// gives rope o the line that Rust made, as numbers d: see wear() in tied.rs
function wearLine(o, d) {
  Object.assign(o, { p: d.slice(0, 3), s: d.slice(3, 6), ry: 0, rx: 0, rz: 0, twist: 0, curve: 0 });
  o.rope.was = d[6];
  o.rope.line = d.slice(7);
}
// ---------- asking the physics ----------
// All the ropes in n and what hangs from them. `held` has the shapes that stay where they are, since they are being dragged
function tiedIn(n, held) {
  const ropes = n.filter(isRope),
    byId = new Map(n.map((o) => [o.id, o])),
    bodies = new Map();
  for (const o of ropes)
    for (const e of [o.rope.a, o.rope.b]) {
      const q = e.on && byId.get(e.on);
      if (!q?.hung || held?.has(q) || bodies.has(q.hung.b)) continue;
      const a = n.filter((t) => t.hung?.b == q.hung.b && !isRope(t));
      if (!a.some((t) => held?.has(t))) bodies.set(q.hung.b, a);
    }
  return { ropes, byId, bodies: [...bodies.values()] };
}
// where end k of rope o is now
function endOf(o, k) {
  const { line } = o.rope;
  return line ? outOfBox(o, k == "a" ? line.slice(0, 3) : line.slice(-3)) : outOfBox(o, [0, k == "a" ? 1 : -1, 0]);
}
// the shapes that ropes are tied to and that do not hang
const holders = ({ ropes, byId, bodies }) => {
  const hang = new Set(bodies.flat()),
    out = new Set();
  for (const o of ropes)
    for (const e of [o.rope.a, o.rope.b]) {
      const q = !e.free && e.on && byId.get(e.on);
      if (q && !isRope(q) && !hang.has(q)) out.add(q);
    }
  return [...out];
};
// everything as numbers, in the order that Knots::read() in tied.rs has
function toldRopes(Q) {
  const { ropes, byId, bodies } = Q,
    shapes = [...bodies.flat(), ...holders(Q)],
    at = new Map(shapes.map((o, i) => [o, i])),
    box = (o) => [...o.p, ...o.s, ...TURNS.map((k) => o[k] || 0)],
    v = [S?.w.floor == "none" ? -1e6 : 0, bodies.length];
  for (const a of bodies) {
    const solid = a.filter((o) => o.type != "fx"),
      [lo, hi] = roomsOf(solid.length ? solid : a);
    v.push(a[0].hung.w, ...lo, ...hi);
  }
  v.push(shapes.length);
  for (const o of shapes) v.push(bodies.findIndex((a) => a.includes(o)), ...box(o));
  v.push(ropes.length);
  for (const o of ropes) {
    const { len, r, soft, wind, a, b, line } = o.rope;
    v.push(len, r, soft || 0, wind || 0);
    for (const e of [a, b]) {
      const q = e.on && byId.get(e.on);
      if (e.free) v.push(0, 0, 0, 0, 0);
      else if (!q) v.push(1, 0, 0, 0, 0);
      else v.push(...(isRope(q) ? [3, ropes.indexOf(q)] : [2, at.get(q)]), ...e.at);
    }
    v.push(...box(o), (line?.length || 0) / 3, ...(line || []));
  }
  return v;
}
const bulk = (o) => Math.max(o.s[0] * o.s[1] * o.s[2], 1e-9);
// where the weight of some shapes is, as if all of them were equally heavy
function middleOf(a) {
  const all = a.reduce((n, o) => n + bulk(o), 0);
  return [0, 1, 2].map((k) => a.reduce((n, o) => n + o.p[k] * bulk(o), 0) / all);
}
// half as heavy as water, and not quite filling its box
const weightOf = (a) => cl(+(a.filter((o) => o.type != "fx").reduce((n, o) => n + bulk(o) * 8 * 300, 0) || 0.1).toPrecision(2), 0.05, 2000);
// how many numbers there are for one picture
const sizeOfShot = ({ ropes, bodies }) => bodies.flat().length * 6 + ropes.reduce((n, o) => n + 7 + nodesOf(o.rope.len) * 3, 0);
// Puts everything where it is in the picture `d`. to(o) gives the shape to change
function wearShot({ ropes, bodies }, d, to) {
  let i = 0;
  const next = (n) => Array.from(d.subarray(i, (i += n)));
  for (const o of bodies.flat()) {
    const p = next(3),
      [ry, rx, rz] = next(3);
    Object.assign(to(o), { p, ry, rx, rz });
  }
  for (const o of ropes) wearLine(to(o), next(7 + nodesOf(o.rope.len) * 3));
}
// How it all is in some pictures. `who` are shapes that hold ropes and move, as their numbers in toldRopes(), and `moved`
// has their places and angles in each picture
const askHang = (Q, frames, { who = [], moved = [], fps = FPS, rest = false, calm = 0.15, push = [0, 0], fresh = false } = {}) =>
  askRust("hang", [F64], [toldRopes(Q), who, moved], frames, 1 / fps, rest, calm, ...push, fresh)[0];

// ---------- while the scene is changed ----------
// a short text for everything that decides how the ropes hang, and where they are
const stampOf = (Q) => Array.from(askRust("rope_stamp", [Uint32Array], [toldRopes(Q)])[0], (v) => v.toString(36)).join("");
let flying = false; // a flight or a swing is being shown, so nothing may be moved back to rest
// Lets the ropes in n hang as they should, if something is changed. commit() and touch() call it
function tidyRopes(n = S.o) {
  if (!n.some((o) => isRope(o) || o.hung)) return;
  const held = mode && dr?.n?.length ? new Set(dr.n) : null;
  // a rope that is dragged moves as it is, until it is let go
  if (flying || [...(held || [])].some(isRope)) return;
  const byId = new Map(n.map((o) => [o.id, o])),
    used = new Set();
  for (const o of n.filter(isRope)) {
    for (const k of ["a", "b"]) {
      const e = o.rope[k],
        q = e.on && byId.get(e.on);
      if (q && q != o) {
        if (q.hung) used.add(q.hung.b);
        e.load = !!q.hung;
      } else if (e.on) o.rope[k] = e.load ? { free: true } : {}; // what it was tied to is gone
    }
    const now = o.rope.line && longOf(ropePoints(o));
    if (now && Math.abs(now / o.rope.was - 1) > 1e-3) o.rope.len = cl((o.rope.len * now) / o.rope.was, 0.05, MAX_ROPE);
  }
  for (const o of n) if (o.hung && !used.has(o.hung.b)) delete o.hung;
  const Q = tiedIn(n, held);
  if (!Q.ropes.length) return;
  const stamp = stampOf(Q),
    fine = (ok) => ok == stamp || (timeOn && ok == "t" + stamp);
  if (Q.ropes.every((o) => fine(o.rope.ok))) return;
  const d = askHang(Q, 1, { rest: true });
  if (!d.every(Number.isFinite)) return;
  wearShot(Q, d, (o) => o);
  for (const a of Q.bodies) for (const o of a) Object.assign(o.hung, { p: [...o.p], r: TURNS.map((k) => o[k]) });
  const now = held ? "" : stampOf(Q);
  for (const o of Q.ropes) o.rope.ok = now;
}

// ---------- in a video ----------
const HUNG_FILMS = new Map(); // the last ones, by everything they depend on
// The shapes n at second s, where a has them without the physics. The animation is `long`
function ropesAt(n, a, s, long) {
  if (!n.some(isRope) || !(long > 0)) return a;
  const Q = tiedIn(n),
    fps = OUT.fps;
  // how it all hung at rest, since n can be from the middle of a swing
  Q.bodies = Q.bodies.map((b) => b.map((o) => (o.hung.p ? { ...o, p: o.hung.p, ...Object.fromEntries(TURNS.map((k, i) => [k, o.hung.r[i]])) } : o)));
  for (const b of Q.bodies) for (const o of b) Q.byId.set(o.id, o);
  // what the ropes are tied to, with all that moves together with it
  const hold = holders(Q),
    first = Q.bodies.flat().length,
    groups = new Set(hold.map((o) => o.g).filter(Boolean)),
    some = n.filter((o) => !isRope(o) && !o.hung && (hold.includes(o) || groups.has(o.g))),
    placesOf = (t) => {
      const now = new Map(movedAt(some, t).map((o) => [o.id, o]));
      return hold.flatMap((o) => [...now.get(o.id).p, ...TURNS.map((k) => now.get(o.id)[k] || 0)]);
    },
    frames = Math.floor(long * fps + 1e-6) + 1,
    key = JSON.stringify([
      S?.w.floor == "none", long, fps, hold.map((o) => [o.id, o.s]),
      [0, 0.13, 0.31, 0.5, 0.77, 1].map((t) => placesOf(t * long).map((v) => +v.toFixed(3))),
      Q.ropes.map((o) => [o.id, o.rope.len, o.rope.r, o.rope.soft, o.rope.wind, [o.rope.a, o.rope.b].map(({ on, at, free }) => [on, at, free])]),
      Q.bodies.map((b) => b.map((o) => [o.id, o.hung.w, o.p, o.s, o.ry, o.rx, o.rz])),
    ]);
  let d = HUNG_FILMS.get(key);
  if (!d) {
    const moved = Array.from({ length: frames }, (_, f) => placesOf(f / fps)).flat();
    d = askHang(Q, frames, { who: hold.map((_, i) => first + i), moved, fps, rest: true, fresh: true });
    HUNG_FILMS.set(key, d);
    if (HUNG_FILMS.size > 3) HUNG_FILMS.delete(HUNG_FILMS.keys().next().value);
  }
  if (!d.every(Number.isFinite)) return a;
  const size = sizeOfShot(Q),
    f = cl(Math.round(s * fps), 0, frames - 1),
    now = new Map(a.map((o) => [o.id, isRope(o) ? { ...o, rope: { ...o.rope } } : o.hung ? { ...o } : o]));
  wearShot(Q, d.subarray(f * size, (f + 1) * size), (o) => now.get(o.id));
  const out = a.map((o) => now.get(o.id)),
    stamp = "t" + stampOf(tiedIn(out));
  for (const o of out) if (isRope(o)) o.rope.ok = stamp;
  return out;
}
// ---------- swinging in the editor ----------
// Shows some seconds of how it swings. `from` has the shapes as they were let go, or it starts from rest with a push
function showSwing(from, push) {
  if (busy || !S.o.some(isRope)) return;
  stopFlight();
  const start = from || S.o,
    Q = tiedIn(start),
    frames = FPS * 6;
  if (!Q.bodies.length && !push) return;
  const d = askHang(Q, frames, { calm: push ? 0.35 : 0.9, push }),
    size = sizeOfShot(Q),
    shapes = S.o,
    t0 = performance.now();
  if (!d.every(Number.isFinite)) return;
  commit(); // nothing may be saved while it swings
  let id = 0;
  flying = true;
  stopFlight = () => {
    cancelAnimationFrame(id);
    stopFlight = () => {};
    flying = false;
    S.o = shapes;
    touch();
  };
  (function go() {
    const f = Math.floor(((performance.now() - t0) / 1000) * FPS);
    if (f >= frames) return stopFlight();
    const now = new Map(start.map((o) => [o.id, isRope(o) ? { ...o, rope: { ...o.rope } } : { ...o }]));
    wearShot(Q, d.subarray(f * size, (f + 1) * size), (o) => now.get(o.id));
    S.o = shapes.map((o) => now.get(o.id) || o);
    touch();
    id = requestAnimationFrame(go);
  })();
}
// the scene as it was when something that hangs was let go, or null. It is asked before the mouse is done with it
function droppedNow(n) {
  return n?.some((o) => o.hung) && !n.some(isRope) ? copy(S.o) : null;
}

// ---------- tying ----------
// where a ray first hits some of the shapes a: the shape and the place in the world, or null
function firstHit(a, from, way) {
  const l = Math.hypot(...way),
    old = K,
    d = way.map((v) => v / l);
  if (!l || !a.length) return null;
  K = comp({ w: W0({ floor: "none", mount: 0 }), o: a });
  const hit = findHit(...from, ...d) && hI >= 0,
    id = hit && hO.id,
    t = hT;
  K = old;
  const o = hit && a.find((q) => q.id == id);
  return o ? { o, p: from.map((v, k) => v + d[k] * t) } : null;
}
// the place on the unit a that is straight above its weight, or the middle of its top
function topOf(a) {
  const c = middleOf(a),
    [lo, hi] = bnds(a);
  return firstHit(a, [c[0], hi[1] + 1, c[2]], [0, -1, 0]) || { o: a[0], p: [(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2] };
}
// the place on the unit a that faces the point p. On something tall it is near the top
function sideOf(a, p) {
  const [lo, hi] = bnds(a),
    c = midB([lo, hi]);
  if (hi[1] - lo[1] > 2 * Math.max(hi[0] - lo[0], hi[2] - lo[2])) c[1] = hi[1] - 0.06 * (hi[1] - lo[1]);
  const from = [p[0], c[1], p[2]];
  return firstHit(a, from, sub3(c, from)) || { o: a[0], p: c };
}
const tieTo = ({ o, p }) => (o ? { on: o.id, at: intoBox(o, p) } : {});
function hangUnit(a) {
  if (a[0].hung) return;
  const b = newHung(),
    w = weightOf(a);
  for (const o of a) o.hung = { b, w };
}
function ropeFrom(p, q, a, b, len, kind) {
  const o = O("rope", [0, 0, 0], [1, 1, 1], kind.lay ? { ...MATS.Plastic, a: "#b08a56", refl: 0, gloss: 0.15 } : { ...MATS.Plastic, a: "#e8e2d4", refl: 0, gloss: 0.3 });
  o.rope = { ...kind, len: cl(len, 0.05, MAX_ROPE), a, b };
  wearLine(o, Array.from(askRust("rope_first", [F64], [[...p, ...q]], o.rope.len, o.rope.r)[0]));
  return o;
}
// A rope for what is selected: nothing, one thing that will hang, or two things
function addRope(kind) {
  if (busy || !canAdd(1)) return;
  const n = selO(),
    parts = units(n.filter((o) => !isRope(o))),
    ropes = n.filter(isRope),
    name = kind.lay ? "Rope" : "String",
    add = (o, text) => insert([o]) && say(name + " added. " + text);
  if (!parts.length) {
    const [X, Z] = spot();
    return add(ropeFrom([X, 3, Z], [X, 1, Z], {}, { free: true }, 2, kind), "Select one thing first to hang it up, or two things to tie them together.");
  }
  if (parts.length > 2 || (ropes.length && (parts.length > 1 || ropes.length > 1))) return say("Select one thing that will hang, two things to tie together, or a rope and what will hang from it.");
  const wrong = parts.flat().find((o) => o.type != "fx" && !canTie(o));
  if (wrong || parts.some((a) => !a.some(canTie))) return say("A rope cannot be tied to effects, clothes or scattered copies.");
  const solid = parts.map((a) => a.filter(canTie)),
    [A, B] = solid;
  if (solid.length == 2) {
    let [a, b] = [bnds(A), bnds(B)],
      [up, low] = a[0][1] >= b[1][1] ? [A, B] : b[0][1] >= a[1][1] ? [B, A] : [];
    const under = [0, 2].every((k) => a[0][k] < b[1][k] && b[0][k] < a[1][k]);
    if (up && under && low.every(canHang)) {
      const q = topOf(low),
        p = firstHit(up, q.p, [0, 1, 0]) || sideOf(up, q.p);
      hangUnit(parts[solid.indexOf(low)]);
      return add(ropeFrom(p.p, q.p, tieTo(p), tieTo(q), Math.hypot(...sub3(p.p, q.p)), kind), "The lower one hangs from the upper one. Drag it and let go, and it swings.");
    }
    const p = sideOf(A, midB(b)),
      q = sideOf(B, midB(a));
    return add(ropeFrom(p.p, q.p, tieTo(p), tieTo(q), Math.hypot(...sub3(p.p, q.p)) * 1.08, kind), "It hangs between them. Select it together with something else, and press the button again, to hang that on it.");
  }
  if (!A.every(canHang)) return say("That cannot hang from a rope. Select something above it too, or something smaller.");
  const q = topOf(A);
  let p, a;
  if (ropes.length) {
    // the point of the rope that is closest from the side
    const pts = ropePoints(ropes[0]),
      far = (v) => Math.hypot(v[0] - q.p[0], v[2] - q.p[2]),
      i = pts.reduce((m, v, k) => (k && k < pts.length - 1 && (!m || far(v) < far(pts[m])) ? k : m), 0);
    p = pts[i];
    a = { on: ropes[0].id, at: [i / (pts.length - 1), 0, 0] };
  } else {
    // a ceiling or a branch above, or the air
    const over = S.o.filter((o) => canTie(o) && !isRope(o) && !parts[0].includes(o)),
      hit = firstHit(over, q.p.with(1, q.p[1] + 1e-3), [0, 1, 0]);
    if (!hit && bnds(A)[0][1] < 0.05) {
      move(parts[0], 0, 1, 0);
      q.p[1] += 1;
    }
    p = hit ? hit.p : q.p.with(1, q.p[1] + 1.5);
    a = hit ? tieTo(hit) : {};
  }
  hangUnit(parts[0]);
  add(ropeFrom(p, q.p, a, tieTo(q), ropes.length ? cl(Math.hypot(...sub3(p, q.p)), 0.1, 1) : Math.hypot(...sub3(p, q.p)), kind), (a.on ? "It hangs from what is above it." : "It hangs in the air.") + " Drag it and let go, and it swings.");
}
// The rope under the pointer, or null. A string is too thin to hit, so it is enough to be close. `far` is what is hit
function ropeNear(e, v, far) {
  const most = e.pointerType == "touch" ? 14 : 6,
    c = v == "p" && cc(),
    [x, y] = v == "p" ? uv(e, v) : w2(e, v),
    w = elOf(v).clientWidth / 2,
    h = elOf(v).clientHeight / 2;
  const ropes = canPick().filter(isRope),
    // where the points are from the pointer, in pixels. Rust finds the closest line
    lines = ropes.flatMap((o) => [
      ...ropePoints(o).flatMap((p) => {
        if (!c) return [(p[AX[v][0]] - x) * ppu(v), (p[AX[v][1]] - y) * ppu(v)];
        const q = proj(c, p);
        return q && Math.hypot(...sub3(p, c.e)) < far + 0.1 ? [(q[0] - x) * w, (q[1] - y) * h] : [NaN, 0];
      }),
      ...[NaN, 1],
    ]);
  return ropes.length ? (ropes[askRust("rope_near", [Int32Array], [lines], most)[0][0]]?.id ?? null) : null;
}
// Choosing with the mouse where an end is tied: the rope and the end, or null
let tying = null;
function tieAt(e, v) {
  const o = S.o.find((q) => q.id == tying.id),
    { k } = tying;
  tying = null;
  if (!o) return;
  const r = aimRay(e, v, canPick().filter((q) => canTie(q) && !isRope(q)));
  if (!findHit(...r) || hI < 0) return say("There was nothing there, so the rope is as before.");
  const q = S.o.find((t) => t.id == hO.id);
  if (!q) return;
  tieEnd(o, k, { o: q, p: [0, 1, 2].map((i) => r[i] + r[i + 3] * hT) });
}
function tieEnd(o, k, to) {
  o.rope[k] = tieTo(to);
  // both ends on things that stand still: long enough to reach
  const other = o.rope[k == "a" ? "b" : "a"],
    far = Math.hypot(...sub3(to.p, endOf(o, k == "a" ? "b" : "a")));
  if (!to.o.hung && !other.free && !other.load) o.rope.len = Math.max(o.rope.len, far * 1.03);
  settle();
  say("Tied to " + ((to.o.g && to.o.gn) || nameOf(to.o)).toLowerCase() + ".");
}

// ---------- the panel ----------
const swingB = () => el("button", { textContent: "Show it swing", onclick: () => showSwing(null, [1.6 * C((S.cam.yaw * PI) / 180), -1.6 * Si((S.cam.yaw * PI) / 180)]) });
const weightUI = (F, a) =>
  slider(F, "Weight, in kg", 0.1, 100, 0.1, () => a[0].hung.w, (v) => {
    for (const o of a) o.hung = { ...o.hung, w: cl(v, 0.01, 5000) };
  });
const hungWith = (o) => S.o.filter((q) => o.hung && q.hung?.b == o.hung.b);
function ropeUI(F, o) {
  if (!FULL) return F.append(el("p", { className: "more", textContent: "Ropes and strings are in the app" }));
  const q = o.rope;
  F.append(h2(q.lay ? "Rope" : "String"));
  prop(F, "Length", [q], "len", [0.1, 12, 0.05], [0.05, MAX_ROPE]);
  slider(F, "Thickness", 0.004, 0.2, 0.002, () => q.r * 2, (v) => (q.r = cl(v, 0.002, 1) / 2));
  prop(F, "Stretch", [q], "soft", [0, 1, 0.01], [0, 1]);
  prop(F, "Wind in videos", [q], "wind", [0, 1, 0.01], [0, 1]);
  check(F, "Made of strands", () => q.lay, (v) => (q.lay = v));
  F.append(swingB());
  for (const [k, title] of [["a", "First end"], ["b", "Second end"]]) {
    const e = q[k],
      on = e.on && S.o.find((t) => t.id == e.on),
      name = on && ((on.g && on.gn) || nameOf(on)),
      unit = on && (on.hung ? hungWith(on) : units(S.o.filter((t) => t == on || (on.g && t.g == on.g && !isRope(t))))[0]);
    F.append(h2(title), el("p", { textContent: e.free ? "Loose." : on ? (on.hung ? name + " hangs here." : "Tied to " + name + ".") : "Held in the air." }));
    if (on?.hung) weightUI(F, unit);
    if (on && !isRope(on) && unit.every(canHang))
      check(F, name + " hangs from the rope", () => !!on.hung, (v) => {
        if (v) hangUnit(unit);
        else for (const t of unit) delete t.hung;
        settle();
      });
    const row = el("div", { className: "row" });
    row.append(
      el("button", {
        textContent: "Tie it in the picture",
        ariaLabel: "Tie the " + title.toLowerCase() + " in the picture",
        onclick() {
          if (busy) return;
          tying = { id: o.id, k };
          say("Click the place where the rope should be tied, or press Esc.");
        },
      }),
    );
    if (!e.free) row.append(el("button", { textContent: "Let it loose", onclick: () => ((q[k] = { free: true }), settle()) }));
    if (e.free || on) row.append(el("button", { textContent: "Hold it here", onclick: () => ((q[k] = {}), settle()) }));
    F.append(row);
  }
}
// for something that hangs
function hungUI(F, N) {
  const a = N.filter((o) => o.hung);
  if (!FULL || !a.length || a.some((o) => o.hung.b != a[0].hung.b)) return;
  F.append(h2("Hangs from a rope"), el("p", { textContent: "Drag it and let go to see it swing. Its weight pulls the rope, and a light thing blows more in the wind." }));
  weightUI(F, hungWith(a[0]));
  F.append(
    swingB(),
    el("button", {
      textContent: "Hold it still",
      onclick() {
        for (const o of hungWith(a[0])) delete o.hung;
        settle();
        say("It stays where it is now, and the rope is tied to it.");
      },
    }),
  );
}
// new numbers for what hangs, in copies a that got new ids
let hungN = 0; // the last one that was given
const newHung = () => (hungN = Math.max(hungN, ...S.o.map((o) => o.hung?.b || 0)) + 1);
function remapHung(a) {
  const to = new Map();
  for (const o of a) {
    if (!o.hung) continue;
    if (!to.has(o.hung.b)) to.set(o.hung.b, newHung());
    o.hung.b = to.get(o.hung.b);
  }
}
// ---------- from a file ----------
function cleanRope(q) {
  const line = Array.isArray(q?.line) && q.line.length >= 6 && q.line.length <= 300 && q.line.length % 3 == 0 && q.line.every((v) => Math.abs(v) <= 10) ? q.line : null,
    end = (e) =>
      e?.free === true ? { free: true } : Number.isInteger(e?.on) ? { on: e.on, at: v3(e.at, -5, 5, 0), ...(e.load === true ? { load: true } : {}) } : {};
  return {
    len: num(q?.len, 0.05, MAX_ROPE, ROPE.len),
    r: num(q?.r, 0.001, 0.5, ROPE.r),
    lay: q?.lay !== false,
    soft: num(q?.soft, 0, 1, 0),
    wind: num(q?.wind, 0, 1, 0),
    a: end(q?.a),
    b: q?.b ? end(q.b) : { free: true },
    ...(line ? { line, was: num(q.was, 1e-3, 1e3, 1) } : {}),
    ...(line && typeof q.ok == "string" ? { ok: q.ok.slice(0, 20) } : {}),
  };
}
const cleanHung = (q) =>
  Number.isInteger(q?.b) && q.b > 0
    ? { hung: { b: q.b, w: num(q.w, 0.01, 5000, 1), ...(Array.isArray(q.p) && Array.isArray(q.r) ? { p: v3(q.p, -200, 200, 0), r: v3(q.r, -360, 360, 0) } : {}) } }
    : {};
