"use strict";
// Checks ropes and what hangs from them: tying, settling, dragging, undo, files and videos. The physics itself is tested
// in rust/src/rope.rs. Run with: node tests/rope.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
global.Image = class {};
const read = (f) => fs.readFileSync(path.join(__dirname, f == "body" ? "../models/people" : "../js", f + ".js"), "utf8"),
  cut = (f, a, b) => {
    const t = read(f);
    assert(t.includes(a) && t.includes(b), `${f}.js: "${a}" or "${b}" is gone`);
    return t.slice(t.indexOf(a), t.indexOf(b));
  },
  files = ["utils", "wasm", "rust", "library", "effects", "scenes", "mesh", "paint", "comp", "land", "melt", "build", "scatter", "text", "body", "people", "figure", "moves", "rig", "clothes", "cut", "detail", "workers", "program", "render", "film", "rope", "history"];
// the parts of the page that are needed, with the rest of it left out
const P = new Function(
  files.map(read).join("\n") +
    cut("files", "const num =", "// Puts the shapes of scene q") +
    cut("viewport", "const ring = ", "const quick = ") +
    cut("viewport", "const LN = ", "// The boxes around the copies") +
    cut("viewport", "function lines(o)", "const no = (v)") +
    cut("viewport", "const midB = ", "// where the arrows start") +
    cut("toolbar", "// put new objects in the scene", "const partB = ") +
    cut("toolbar", "const del = ()", '$("del").onclick') +
    `
let dr = null, mode = "", timeOn = false, busy = false, said = "";
const FULL = true, recording = false, ui = () => {}, panel = ui, touch = ui, focus = ui, overlay = ui, edited = ui, spot = () => [0, 0], localStorage = { setItem() {} }, say = (t) => ((said = t), true);
const unpick = () => (sel = null), move = (n, x, y, z) => n.forEach((o) => (o.p = [o.p[0] + x, o.p[1] + y, o.p[2] + z]));
return { addRope, ROPE, STRING, tidyRopes, commit, step, load, clean, made, comp, cam, drawHere, shapesAt, ropePoints, del, turn3, rotOf, mirrored, remapOn, hungWith, tieEnd, O, W0, CAM, MATS, copy, FPS, S: () => S, un: () => un, re: () => re, said: () => said,
  select: (...a) => ((sel = a[0].id), ms.clear(), a.slice(1).forEach((o) => ms.add(o.id))),
  drag: (n) => ((mode = n ? "move" : ""), (dr = n ? { n } : null)), time: (v) => (timeOn = v) };`,
)();
const scene = (o, more) => (P.load({ name: "test", w: P.W0({ floor: "plain" }), cam: P.CAM(), o, ...more }), P.commit(), P.S().o),
  near = (a, b, d, text) => assert(a.every((v, i) => Math.abs(v - b[i]) < d), `${text}: ${a} is not ${b}`),
  rope = () => P.S().o.find((o) => o.type == "rope"),
  ends = (o) => [0, -1].map((i) => P.ropePoints(o).at(i));
const beam = () => P.O("box", [0, 4, 0], [2, 0.1, 0.2], "Wood"),
  ball = (p = [0.5, 1, 0]) => P.O("sphere", p, [0.3, 0.3, 0.3], "Gold");

// ---------- one thing hangs from what is above it ----------
{
  const [b, q] = scene([beam(), ball()]);
  P.select(q);
  P.addRope(P.ROPE);
  const o = rope();
  assert(o.rope.a.on == b.id && o.rope.b.on == q.id && q.hung && !b.hung, "it is not tied to what is above: " + P.said());
  near(ends(o)[0], [0.5, 3.9, 0], 0.01, "the rope starts under the beam");
  near(ends(o)[1], [0.5, 1.3, 0], 0.01, "the rope ends on top of the ball");
  near(q.p, [0.5, 1, 0], 0.01, "what hangs straight already stays");
  // nothing happens when nothing is changed
  const was = JSON.stringify(P.S()),
    steps = P.un().length;
  P.tidyRopes();
  P.commit();
  assert(JSON.stringify(P.S()) == was && P.un().length == steps, "it moves by itself");
  // the same after saving and opening
  const again = P.clean(JSON.parse(was));
  P.tidyRopes(again.o);
  assert.deepEqual(again.o.map((t) => [t.p, t.s, t.rope?.line]), P.S().o.map((t) => [t.p, t.s, t.rope?.line]), "it is not the same after opening it");
  // it comes along, and is pulled up when the rope gets shorter
  b.p[0] = 1;
  P.commit();
  near(q.p, [1.5, 1, 0], 0.02, "it does not follow the beam");
  o.rope.len = 1.6;
  P.commit();
  near(q.p, [1.5, 2, 0], 0.02, "a shorter rope does not lift it");
  // dragged to the side it stays with the mouse, and falls back when it is let go
  P.drag([q]);
  q.p = [3, 2.5, 0];
  P.tidyRopes();
  near(q.p, [3, 2.5, 0], 1e-9, "it cannot be dragged");
  near(ends(o)[1], [3, 2.8, 0], 0.01, "the rope does not follow the mouse");
  P.drag(null);
  P.commit();
  near(q.p, [1.5, 2, 0], 0.03, "it does not fall back");
  // undo and redo bring back the same, without steps of their own
  const now = JSON.stringify(P.S().o);
  P.step(P.un(), P.re());
  P.tidyRopes();
  P.step(P.re(), P.un());
  P.tidyRopes();
  assert(JSON.stringify(P.S().o) == now && !P.re().length, "undo and redo change it");
  // without what it hung, the rope is loose, and without the beam it stays in the air
  const S = P.S().o;
  P.select(S[1]);
  P.del();
  assert(rope().rope.b.free, "the rope is held by nothing");
  near(ends(rope())[1], [1.5, 2.3, 0], 0.05, "a loose rope hangs straight down");
  P.select(P.S().o[0]);
  P.del();
  near(ends(rope())[0], [1.5, 3.9, 0], 0.02, "the rope fell down");
}
// ---------- a swing, and things on a line ----------
{
  const seat = P.O("box", [0, 1, 0], [0.5, 0.05, 0.2], "Wood"),
    [b, q] = scene([beam(), seat]);
  P.select(q);
  P.addRope(P.ROPE);
  P.addRope(P.ROPE); // from the rope, which is selected now
  assert(P.S().o.length == 4, P.said());
  const [, , r1, r2] = P.S().o;
  P.S().o.forEach((o) => o.type == "rope" && (o.rope.len = 2.85));
  r1.rope.a = { on: b.id, at: [-0.25, -1, 0] };
  r1.rope.b = { on: q.id, at: [-1, 1, 0] };
  r2.rope.a = { on: b.id, at: [0.25, -1, 0] };
  r2.rope.b = { on: q.id, at: [1, 1, 0] };
  P.commit();
  near(q.p, [0, 1, 0], 0.02, "the seat is in the wrong place");
  near([q.rx, q.rz], [0, 0], 0.5, "the seat is not level");
}
{
  const posts = [-2, 2].map((x) => P.O("cyl", [x, 1.5, 0], [0.08, 1.5, 0.08], "Wood")),
    [a, b, q] = scene([...posts, ball([0.2, 0.5, 0])]);
  P.select(a, b);
  P.addRope(P.STRING);
  const line = rope(),
    low = () => Math.min(...P.ropePoints(line).map((p) => p[1]));
  assert(!a.hung && !b.hung && low() < 2.8 && low() > 1.5, "the line between the posts is wrong " + low());
  near(ends(line).map((p) => p[1]), [2.82, 2.82], 0.02, "it is not tied near the tops");
  const before = low();
  P.select(line, q);
  P.addRope(P.STRING);
  const o = P.S().o.at(-1);
  assert(o.rope.a.on == line.id && q.hung, P.said());
  assert(low() < before - 0.02, "the line does not bend under the weight");
  const at = o.rope.a.at[0] * (P.ropePoints(line).length - 1);
  near(ends(o)[0], P.ropePoints(line)[Math.round(at)], 1e-4, "the string is not on the line");
  // copies hang by themselves
  const c = P.copy(P.S().o),
    ids = new Map(c.map((t) => [t.id, t.id + 100]));
  c.forEach((t) => (t.id += 100));
  P.remapOn(c, ids);
  assert(c.at(-1).rope.a.on == line.id + 100 && c[2].hung.b != q.hung.b, "a copy is tied to the first one");
}
// ---------- a mirror image, and bad files ----------
{
  scene([beam(), ball()]);
  P.select(P.S().o[1]);
  P.addRope(P.ROPE);
  rope().rope.b.at = [0.9, 0.3, 0];
  P.commit();
  const [m] = P.mirrored([rope()], 0, 0);
  near(P.ropePoints(m).flat(), P.ropePoints(rope()).flatMap(([x, y, z]) => [-x, y, z]), 1e-4, "the mirror image is wrong");
  const bad = [undefined, 5, { len: "x", a: 3, b: { on: 77, at: "no" }, line: [1, 2], r: -4 }, { line: Array(9).fill(NaN), a: { on: 1 }, b: { on: 1, load: true } }];
  P.load(P.clean({ o: bad.map((rope) => ({ type: "rope", rope, p: [0, 2, 0], hung: { b: "x" } })).concat({ type: "box", hung: { b: 2, w: -5 } }) }));
  P.commit();
  assert(P.S().o.every((o) => [...o.p, ...o.s].every(Number.isFinite)) && P.comp(P.S()).o.length == 5, "a bad rope breaks the scene");
}
// ---------- in a video ----------
{
  const [b, q] = scene([beam(), ball()], { film: { long: 4, cam: {} } });
  P.select(q);
  P.addRope(P.ROPE);
  const at = (s) => P.shapesAt(P.S().o, s, 4),
    of = (a, id) => a.find((o) => o.id == id);
  near(of(at(2), q.id).p, q.p, 0.01, "it moves without a reason");
  const spot = (x) => ({ p: [x, 4, 0], rx: 0, ry: 0, rz: 0, twist: 0, curve: 0 });
  b.at = { 0: spot(0), 1: spot(1.5), 4: spot(1.5) };
  P.commit();
  const x = (s) => of(at(s), q.id).p[0];
  assert(x(0.5) < of(at(0.5), b.id).p[0] + 0.45, "it is not left behind when the beam starts");
  const all = Array.from({ length: 73 }, (_, i) => x(1 + i / 24));
  assert(Math.max(...all) > 2.1 && Math.min(...all.slice(20)) < 1.9, "it does not swing when the beam stops");
  for (let i = 0; i <= 96; i++) {
    const a = at(i / 24),
      [p, e] = ends(a.find((o) => o.type == "rope"));
    assert(Math.abs(p[0] - (of(a, b.id).p[0] + 0.5)) < 0.01, "the rope lets go of the beam");
    assert(Math.hypot(...e.map((v, k) => v - p[k])) < 2.63, "the rope is pulled out");
  }
  // the same from any place on the timeline
  P.time(true);
  const want = at(3).map((o) => o.p);
  P.S().o = at(1.7);
  P.tidyRopes();
  near(P.S().o.flatMap((o) => o.p), at(1.7).flatMap((o) => o.p), 1e-3, "the slider lets it fall");
  near(at(3).flatMap((o) => o.p), want.flat(), 1e-3, "it depends on where the slider was");
  // and it comes to rest when the timeline is closed
  P.time(false);
  P.tidyRopes();
  near([of(P.S().o, q.id).p[0]], [of(P.S().o, b.id).p[0] + 0.5], 0.02, "it is still in the middle of a swing");
}
console.log("Ropes are OK.");
module.exports = P;
