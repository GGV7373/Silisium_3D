"use strict";
// ---------- changing points, edges and faces ----------
// While `edit` is on, the mouse selects parts of one shape and moves them. rust/src/editing/edit.rs finds what is under the
// pointer and moves the points. The shape is not changed before something moves, and then it becomes a model.
// { id, scene, hand: what the mouse does instead of selecting, a key in HANDS, line: where the knife goes, tip: where the brush
// is, kind: a place in ELEMENTS, on: what is selected, pts: the points of that, q: the faces, key: what they were made
// from, look: what to draw, seen: what is not hidden, through, boxing: the next drag is a box, rect: that box,
// marks: what was selected in the models so far, by their key, pushed: the last tool that was used }
let edit = null;
const ELEMENTS = ["Points", "Edges", "Faces"],
  SAME3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const canEdit = (o) => FULL && !!o && o.type != "fx" && !isRope(o) && !isCopy(o) && !o.limb && !o.worn;
// The shape that is being changed, or null. Also finds out if it has changed since the last time, such as by Undo
function edited() {
  if (!edit) return null;
  const o = cur();
  if (!o || o.id != edit.id || S.id != edit.scene || studio || timeOn || !pickable(o) || selO().length > 1) return (edit = null);
  const key = JSON.stringify([o.type, o.mesh, o.s, o.twist, o.curve, o.edge, o.turn, o.melt, o.land]);
  if (key != edit.key) {
    const was = edit.look;
    edit.q = facesOf(o);
    edit.key = key;
    edit.seen = null;
    const [e, n, i, open, marks] = askRust("face_look", [Int32Array, Int32Array, Int32Array, Int32Array, Int32Array], [edit.q]);
    edit.look = { N: edit.q[0], e, n, i, open, marks, own: surfacesIn(edit.q) }; // the first number in the faces is how many points there are
    // another number of points or faces is another model. After Undo it has the selection it had then
    if (was && (was.N != edit.q[0] || was.n.length != n.length)) {
      const old = edit.marks.get(key);
      if (old) edit.kind = old.kind;
      choose(old ? old.on : []);
    } else {
      keepMark();
      findTwins();
    }
  }
  return o;
}
function setEdit(on = !edit) {
  if (busy) return;
  edit = null;
  view.classList.remove("brush");
  if (on) {
    if (shown) leave();
    const o = cur();
    if (timeOn) return say("Press Animate to close the timeline first.");
    if (selO().length > 1) return say("Select one shape first. In a group, press a piece under Parts.");
    if (!canEdit(o)) return say("Select a shape first. Effects, people, clothes, parts and scattered copies cannot be edited.");
    if (brush) setBrush();
    edit = { id: o.id, scene: S.id, kind: 0, on: new Set(), pts: new Int32Array(0), through: false, marks: new Map() };
    try {
      edited();
    } catch (e) {
      edit = null;
      return say(e.message);
    }
    tab = "form";
  }
  panel();
  touch();
  on ? sayEdit() : say0();
}
const sayEdit = () =>
  say(
    edit.on.size
      ? `${edit.on.size} ${(edit.on.size > 1 ? ELEMENTS[edit.kind] : ELEMENTS[edit.kind].slice(0, -1)).toLowerCase()} selected. Drag an arrow or the selection to move it. Press Esc when you are done.` +
        (hasTwins() ? "" : " Some of it has nothing like it on the other side, so only this side changes there.")
      : "Click a point, edge or face. Hold Ctrl and click for more, or hold Ctrl and drag a box around them.",
  );
function keepMark() {
  const { marks, key, kind, on } = edit;
  marks.set(key, { kind, on });
  // a drag makes many
  if (marks.size > 500) marks.delete(marks.keys().next().value);
}
// selects these, by their numbers
function choose(a) {
  edit.on = new Set(a);
  [edit.pts] = askRust("face_swap", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, 0);
  keepMark();
  findTwins();
}
function chosen(a) {
  choose(a);
  panel();
  overlay();
  sayEdit();
}
function setKind(k) {
  edit.hand = null;
  view.classList.remove("brush");
  const [a] = askRust("face_swap", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, k);
  edit.kind = k;
  chosen(a);
}
const kindCount = () => [edit.look.N, edit.look.e.length / 2, edit.look.n.length][edit.kind];
const pickAll = () => chosen(Array(kindCount()).keys()),
  pickOther = () => chosen([...Array(kindCount()).keys()].filter((i) => !edit.on.has(i)));
// selects more or less than now: `how` is a place in WIDEN
const WIDEN = [
  ["Loop", "Everything in a row with the selection, all the way around (L)"],
  ["Connected", "Everything that hangs together with the selection"],
  ["More", "What is beside the selection too"],
  ["Less", "Not the outermost part of the selection"],
];
function widen(how) {
  if (!edit.on.size) return say("Select something first.");
  const [a] = askRust("face_reach", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, how);
  if (a.length != edit.on.size) return chosen(a);
  say(
    how
      ? "There is nothing more to select."
      : [
          "Select two points beside each other, and the loop goes on from them. It stops where the edges do not go straight on, such as at the corners of a box.",
          "No edge goes straight on from this one. For the edges around a face, select the face and press Edges.",
          "Select two faces with four corners beside each other, and the loop goes on from them.",
        ][edit.kind],
  );
}
const placeOf = (o) => [...o.p, ...rotOf(o), ...o.s];
// where points are in the world, as one list, and the two ends of the box around them
function editPlaces(pts = edit.pts) {
  const o = edited(); // it may have moved since the last picture
  return askRust("face_places", [F64, F64], [edit.q, pts, placeOf(o)]);
}
// that box for what is selected, or null
function editBox() {
  const a = Array.from(editPlaces()[1]);
  return a.length ? [a.slice(0, 3), a.slice(3)] : null;
}
// ---------- with the mouse ----------
// How view v shows the shape, as the two lists for View::read() in edit.rs. Pixels are those on the page
function sightOf(v, o) {
  const { clientWidth: w, clientHeight: h } = elOf(v),
    c = cc();
  return [v == "p" ? [w, h, 0, ...c.e, ...c.f, ...c.R, ...c.U, c.h, c.v] : [w, h, "tfs".indexOf(v) + 1, ...OV.c, OV.s], placeOf(o)];
}
// the side views are drawn as lines, so nothing is hidden there
const seeThrough = (v) => v != "p" || wire || edit.through;
const pixelOf = (e, v) => {
  const r = elOf(v).getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
// the number of what is under the pointer, or -1. With `only`, one of those
function editAt(o, e, v, only = []) {
  const near = e.pointerType == "touch" ? 22 : 12;
  return askRust("face_pick", [Int32Array], [edit.q, ...sightOf(v, o), Int32Array.from(only)], edit.kind, ...pixelOf(e, v), near, seeThrough(v))[0][0];
}
// Is a selected one under the pointer? In the side views it can be behind another
const onChosen = (o, e, v) => edit.on.size > 0 && (v == "p" ? edit.on.has(editAt(o, e, v)) : editAt(o, e, v, edit.on) >= 0);
function editClick(o, e, v, add) {
  const i = editAt(o, e, v);
  if (!add) return chosen(i < 0 ? [] : [i]);
  if (i < 0) return;
  const on = new Set(edit.on);
  if (!on.delete(i)) on.add(i);
  chosen(on);
}
function editRect(o, v, add) {
  const [a] = askRust("face_box", [Int32Array], [edit.q, ...sightOf(v, o)], edit.kind, ...edit.rect, seeThrough(v));
  edit.boxing = false;
  chosen(add ? [...edit.on, ...a] : a);
}
// ---------- moving ----------
// Soft move: points closer than `far` to the selection come along. It is kept while the page is open
const SOFT = { on: false, far: 1 },
  // what is done on one side of the shape is done on the other side too. Also kept while the page is open
  MIRROR = { way: "off" },
  mirrorAxis = () => "xyz".indexOf(MIRROR.way); // -1 is off
// `on` and the same on the other side
const withTwins = (q, kind, on) =>
  mirrorAxis() < 0 || !on.length ? on : Int32Array.from(new Set([...on, ...askRust("face_twins", [Int32Array], [q, on], kind, mirrorAxis())[0]]));
// finds what to show on the other side: the points there, and the faces
function findTwins() {
  const ask = (kind, on) => (mirrorAxis() < 0 || !on.length ? [] : askRust("face_twins", [Int32Array], [edit.q, on], kind, mirrorAxis())[0]);
  edit.twins = new Set(ask(0, edit.pts));
  edit.twinFaces = new Set(edit.kind == 2 ? ask(2, Int32Array.from(edit.on)) : []);
}
// do all the selected points have one on the other side?
const hasTwins = () => mirrorAxis() < 0 || !edit.pts.length || askRust("face_twins", [Int32Array], [edit.q, edit.pts], 0, mirrorAxis())[0].length == edit.pts.length;
// What is there before something moves, so that every step of a drag starts from it
const editStart = () => ({ o: edited(), was: copy(cur()), q: edit.q, pts: edit.pts });
// Turns or resizes the points with the rows in `by`, where m in the world stays, and then moves them by d. Without `by`
// everything goes back
function editBy(start, by, m = [0, 0, 0], d = [0, 0, 0]) {
  const { q, pts } = start;
  editWith(start, by && ((place) => askRust("face_move", [Uint32Array], [q, pts, place, [...by, ...m, ...d, SOFT.on ? SOFT.far : 0]], mirrorAxis())[0]));
}
// gives the shape the faces that `make` gives for its place in the world, or puts everything back
function editWith({ o, was }, make) {
  const old = temp;
  for (const k in o) delete o[k];
  Object.assign(o, copy(was));
  temp = null;
  if (make) {
    wearFaces(o, make(placeOf(o)));
    temp = o.mesh;
  }
  // or there would be a model for every step
  if (old && old != o.mesh) delete MESH[old];
}
const wider = (f) => [f[0], 0, 0, 0, f[1], 0, 0, 0, f[2]];
// moves the selection by d, and not further than shapes can go
function editShift(start, d, [lo, hi]) {
  d = d.map((v, i) => cl(v, -200 - lo[i], 200 - hi[i]));
  editBy(start, d.some(Boolean) && SAME3, undefined, d);
}
function editNudge(o, d) {
  if (!edit.pts.length) return say("Select something first.");
  commit();
  editShift(editStart(), d, editBox());
  change();
}
// For the sliders. As long as nothing else is done they all start from the same place, or the points that come along with
// a soft move would not find the way back
function slideStart(kind) {
  const o = edited(),
    was = edit.slid,
    way = [kind, SOFT.on && SOFT.far, MIRROR.way].join();
  if (was && was.way == way && was.key == edit.key && was.start.o == o && was.start.pts == edit.pts) return was;
  commit();
  return (edit.slid = { way, start: editStart(), box: editBox(), d: [0, 0, 0] });
}
function slideDone() {
  edited();
  edit.slid.key = edit.key;
}
// moves the middle of the selection to v along axis i
function slideTo(i, v) {
  const { start, box, d } = slideStart("move");
  // with a mirror the middle of both sides stays where it is, so how far is kept here
  edit.slid.d = d.with(i, v - midB(box)[i]);
  editShift(start, edit.slid.d, box);
  slideDone();
}
// makes the selection f times as large as now
function slideSize(f) {
  const now = editBox(),
    { start, box } = slideStart("size"),
    size = ([a, b], i) => b[i] - a[i];
  editBy(start, wider(f.map((v, i) => (size(box, i) > 1e-4 ? (v * size(now, i)) / size(box, i) : 1))), midB(box));
  slideDone();
}
// ---------- tools that make new faces ----------
// The settings are kept while the page is open. For each tool: the kind it gives a selection of, if that is always the
// same, and `make`, which gets
// what was selected, the faces and their place, and gives the new faces and what is selected then. Without `make`
// everything goes back
const PUSH = { far: 0.5, each: false },
  CUT = { many: 1, slide: 0 },
  RIM = { wide: 0.25, each: false },
  MEET = { near: 0.1 },
  GRID = { times: 1 },
  SLANT = { wide: 0.1, many: 1 },
  ROUND = { times: 1 },
  EXTRUDE = {
    kind: 2,
    make: (on) => PUSH.far && ((q, place) => [...askRust("face_extrude", [Uint32Array], [q, withTwins(q, 2, on), place], PUSH.far, PUSH.each), on]),
  },
  INSET = {
    kind: 2,
    make: (on) => RIM.wide && ((q, place) => [...askRust("face_inset", [Uint32Array], [q, withTwins(q, 2, on), place], RIM.wide, RIM.each), on]),
  },
  BEVEL = {
    kind: 2,
    make: (on) => SLANT.wide && ((q, place) => askRust("face_bevel", [Uint32Array, Int32Array], [q, withTwins(q, 1, on), place], SLANT.wide, SLANT.many, MAX_FACED)),
  },
  DELETE = { make: (on) => (q) => [...askRust("face_delete", [Uint32Array], [q, withTwins(q, edit.kind, on)], edit.kind), []] },
  FILL = { kind: 2, make: (on) => (q) => askRust("face_fill", [Uint32Array, Int32Array], [q, withTwins(q, 0, on)]) },
  // 0 is all of them, however far apart they are
  JOIN = { kind: 0, make: (on) => (q, place) => askRust("face_join", [Uint32Array, Int32Array], [q, on, place], 0, mirrorAxis()) },
  JOIN_NEAR = { kind: 0, make: (on) => (q, place) => askRust("face_join", [Uint32Array, Int32Array], [q, withTwins(q, 0, on), place], MEET.near, -1) },
  AROUND = { kind: 2, make: (on) => (q) => [...askRust("face_turn", [Uint32Array], [q, withTwins(q, 2, on)]), on] },
  DIVIDE = { kind: 2, make: (on) => (q) => askRust("face_divide", [Uint32Array, Int32Array], [q, withTwins(q, 2, on)], GRID.times, false, MAX_FACED) },
  // for each place in SHARP
  MARKS = [0, 1, 2].map((how) => ({ kind: 1, make: (on) => (q) => [...askRust("face_mark", [Uint32Array], [q, withTwins(q, 1, on)], how), on] })),
  // all of it is new, so nothing is selected
  SMOOTH = { make: () => (q) => [askRust("face_divide", [Uint32Array, Int32Array], [q, new Int32Array(0)], ROUND.times, true, MAX_FACED)[0], []] },
  // between edges or faces
  [BRIDGE_EDGES, BRIDGE_FACES] = [1, 2].map((kind) => ({
    kind: 2,
    make: (on) => (q, place) => askRust("face_bridge", [Uint32Array, Int32Array], [q, on, place], kind, mirrorAxis()),
  })),
  LOOP = { kind: 1, make: (on) => (q) => askRust("face_loop", [Uint32Array, Int32Array], [q], on[0], CUT.many, CUT.slide, mirrorAxis()) };
// Uses a tool on `on`. Its settings can be changed until something else is done, and each time it starts over from `start`
function useTool(tool, on, text) {
  const o = edited();
  commit();
  edit.pushed = { start: { ...editStart(), o }, tool, on };
  again();
  commit();
  panel();
  touch();
  say(text);
}
function again() {
  const { start, tool, on } = edit.pushed,
    make = tool.make(on);
  let now = on;
  editWith(
    start,
    make &&
      ((place) => {
        const [q, a] = make(start.q, place);
        now = a;
        return q;
      }),
  );
  tool.after?.(start.o);
  edited();
  edit.kind = tool.kind ?? edit.kind;
  choose(now);
  edit.pushed.key = edit.key;
}
// is that still the last thing that was done?
const isPushed = (tool) => !!edited() && edit.pushed?.tool == tool && edit.pushed.key == edit.key && edit.pushed.start.o == cur();
// for a slider or a box: sets k in the settings q of the tool, and does it again
const setting = (tool, q, k) => (v) => {
  if (!isPushed(tool)) return panel();
  q[k] = v;
  again();
};
const asKind = (k) => (edit.kind == k ? Int32Array.from(edit.on) : askRust("face_swap", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, k)[0]);
// pulls the selected faces out
function extrude() {
  const on = asKind(2);
  if (!on.length) return say(NO_FACE);
  PUSH.far ||= 0.5;
  useTool(EXTRUDE, on, "Extruded. Change how far under Shape, or drag the arrows.");
}
const NO_FACE = "Select one or more faces first. Press Faces, and click one in the picture.";
// makes the selected faces smaller, with a rim around them
function inset() {
  const on = asKind(2);
  if (!on.length) return say(NO_FACE);
  RIM.wide ||= 0.25;
  // they have no border if they are the whole of a closed shape
  if (INSET.make(on)(edit.q, placeOf(edited()))[0][1] == edit.q[1]) return say("All of the shape is selected, so there is nothing to make a rim beside. Select fewer faces.");
  useTool(INSET, on, "The faces are smaller now, with a rim around them. Change how wide it is under Shape, or press Extrude.");
}
// cuts the selected edges off
function bevel() {
  const on = asKind(1);
  if (!on.length) return say("Select one or more edges first. Press Edges, and click one in the picture.");
  SLANT.wide ||= 0.1;
  if (!BEVEL.make(on)(edit.q, placeOf(edited()))[1].length) return say(edit.look.n.length * 2 > MAX_FACED ? TOO_MANY : "An edge needs a face on both sides. Fill the holes first, or select other edges.");
  useTool(BEVEL, on, "The edges are cut off. Change how wide and how round under Shape.");
}
// ---------- surfaces of faces ----------
// are there selected faces that can have a surface?
const chosenFaces = () => !!edited() && edit.kind == 2 && edit.on.size > 0,
  chosenSurfaces = () => [...new Set(Array.from(edit.on, (i) => edit.look.own[i]))];
// gives the selected faces the material M, or what they have now, and no other faces get it too
function ownSurface(M) {
  const o = edited(),
    on = Int32Array.from(edit.on),
    used = new Set(edit.look.own),
    // a number that no face has
    m = Array.from({ length: 255 }, (_, i) => i + 1).find((i) => !used.has(i)),
    was = matAt(o, chosenSurfaces()[0]);
  if (!m) return say("This shape has 255 surfaces already, which is the limit.");
  const mat = copy(M || was);
  useTool(
    {
      kind: 2,
      make: (on) => (q) => [...askRust("face_surface", [Uint32Array], [q, withTwins(q, 2, on)], m), on],
      after: (o) => (o.mats = Array.from({ length: Math.max(m, o.mats?.length || 0) }, (_, i) => (i == m - 1 ? copy(mat) : o.mats?.[i] || copy(o.mat)))),
    },
    on,
    M ? "The selected faces have that surface now." : "The selected faces have a surface of their own. Change it here, or press a ready-made one.",
  );
}
const SAME_SURFACE = { kind: 2, make: (on) => (q) => [...askRust("face_surface", [Uint32Array], [q, withTwins(q, 2, on)], 0), on] };
// What the Texture tab shows for the selected faces. False if it shows the whole shape
function faceSurfaceUI(T, o) {
  if (!chosenFaces()) return false;
  const on = chosenSurfaces(),
    many = edit.on.size > 1,
    own = !on.includes(0);
  T.append(h2(many ? "The selected faces" : "The selected face"));
  const others = own && edit.look.own.some((m, i) => on.includes(m) && !edit.on.has(i));
  if (!own || others) toolButton(T, "Give " + (many ? "them their" : "it its") + " own surface", "Then you can change it, and the rest stays as it is", () => ownSurface());
  if (on.some(Boolean))
    toolButton(T, "Same as the rest", "Use the surface of the whole shape again", () => useTool(SAME_SURFACE, Int32Array.from(edit.on), "They look like the rest of the shape again."));
  T.append(
    el("p", {
      textContent: !own
        ? "You can also press a ready-made surface, and only what you selected gets it. The settings below are for the whole shape."
        : others
          ? "Other faces have this surface too, and change along with it."
          : "These settings are only for what you selected.",
    }),
  );
  if (own) materialUI(T, on.map((m) => matAt(o, m)), !!MESH[o.mesh]?.pic);
  return own;
}
// ---------- the knife and the brush ----------
// What the mouse can do instead of selecting: the button, and what to say
const HANDS = {
    knife: ["Knife", "Drag a line across the faces you want to cut. It must go all the way across them. Press Esc to stop."],
    raise: ["Raise", "Hold the mouse button down on the shape to pull it out. Press Esc to stop."],
    lower: ["Lower", "Hold the mouse button down on the shape to push it in. Press Esc to stop."],
    smooth: ["Even out", "Drag over the shape to make it softer. Press Esc to stop."],
  },
  CLAY = { size: 0.6, force: 0.5 }; // kept while the page is open
const sculpting = () => !!edit?.hand && edit.hand != "knife";
function setHand(k) {
  edit.hand = k && edit.hand != k ? k : null;
  edit.boxing = false;
  edit.tip = null;
  view.classList.toggle("brush", !!edit.hand);
  panel();
  overlay();
  edit.hand ? say(HANDS[k][1]) : sayEdit();
}
// The mouse button went down at e in view v. Gives the mode for input.js, or nothing if the mouse should do what it does else
function handStart(o, e, v) {
  if (edit.hand == "knife") {
    const p = pixelOf(e, v);
    edit.line = [...p, ...p];
    return "knife";
  }
  handAt(o, e, v);
  if (!edit.tip) return;
  commit();
  let was = performance.now();
  if (!sculptDab(0.03)) {
    say("There are no points under the brush. Press Divide or Smooth first, or make the brush larger.");
    return "knife"; // the drag does nothing
  }
  requestAnimationFrame(function go(t) {
    if (mode != "sculpt" || !sculpting()) return;
    // it goes on while the button is down, also when the mouse stands still
    sculptDab(cl((t - was) / 1000, 0.005, 0.1));
    was = t;
    requestAnimationFrame(go);
  });
  return "sculpt";
}
// the brush is over pixel e of view v now
function handAt(o, e, v) {
  const at = pixelOf(e, v),
    [p] = askRust("face_touch", [F64], [edit.q, ...sightOf(v, o)], ...at);
  edit.tip = p.length ? { v, at, p } : null;
}
// Works for `sec` seconds where the brush is. Gives how many points it reached
function sculptDab(sec) {
  const o = edited();
  if (!o || !edit.tip) return 0;
  const { v, at } = edit.tip,
    // the shape has changed since the last time
    [p] = askRust("face_touch", [F64], [edit.q, ...sightOf(v, o)], ...at);
  if (!p.length) return 0;
  edit.tip.p = p;
  const soft = edit.hand == "smooth",
    force = soft ? Math.min(CLAY.force * sec * 20, 1) : (edit.hand == "lower" ? -1 : 1) * CLAY.force * sec * (0.3 + CLAY.size) * 1.5,
    [q, [near]] = askRust("face_sculpt", [Uint32Array, Int32Array], [edit.q, placeOf(o)], ...p, CLAY.size, force, soft, mirrorAxis());
  if (near) {
    editWith({ o, was: copy(o) }, () => q);
    edited();
    touch();
  }
  return near;
}
// cuts along the line that was drawn
function knifeCut(v) {
  const o = edited(),
    sight = sightOf(v, o),
    line = edit.line,
    tool = { kind: 1, make: () => (q) => askRust("face_knife", [Uint32Array, Int32Array], [q, ...sight], ...line, edit.through, mirrorAxis()) };
  if (!tool.make()(edit.q)[1].length) return say("No face was cut. The line must go all the way across a face, from one edge to another.");
  useTool(tool, Int32Array.from(edit.on), "Cut. Draw another line, or press Esc to stop.");
}
function handUI(F, row, button) {
  F.append(h2("Knife"));
  row(button(HANDS.knife[0], () => setHand("knife"), edit.hand == "knife"));
  F.append(h2("Sculpt"));
  row(...["raise", "lower", "smooth"].map((k) => button(HANDS[k][0], () => setHand(k), edit.hand == k)));
  if (!sculpting()) return;
  slider(F, "Brush size", 0.1, 4, 0.05, () => CLAY.size, (v) => (CLAY.size = cl(v, 0.02, 40)));
  slider(F, "Brush strength", 0.05, 1, 0.05, () => CLAY.force, (v) => (CLAY.force = cl(v, 0.01, 2)));
}
// takes away what is selected, and the faces around it
function deletePart() {
  const on = Int32Array.from(edit.on);
  if (!on.length) return say("Select something to delete. To delete the whole shape, press Done first.");
  // the second number is how many faces are left
  if (!DELETE.make(on)(edit.q)[0][1]) return say("Nothing would be left. To delete the whole shape, press Done first.");
  useTool(DELETE, on, "Deleted. Press Fill holes to close the shape, or Undo to bring it back.");
}
// the selected points that are beside a hole
const atHoles = () => {
  const on = new Set(edit.pts);
  return Int32Array.from(new Set(edit.look.open.filter((i) => on.has(i))));
};
function fillHoles() {
  if (!edit.look.open.length) return say("This shape has no holes.");
  const on = atHoles();
  useTool(FILL, on, on.length ? "The holes beside the selection are filled." : "All the holes are filled.");
}
// makes one point of the selected ones, or of those that are close to each other
function joinPoints(tool = JOIN) {
  const on = Int32Array.from(edit.pts);
  if (on.length < 2) return say("Select two or more points first.");
  const left = tool.make(on)(edit.q, placeOf(edited()))[0][0],
    gone = edit.q[0] - left;
  if (!gone)
    return say(tool == JOIN ? "Nothing would be left of the shape. Select fewer points." : "No selected points are that close, or nothing would be left of the shape. Change How close under Shape.");
  useTool(tool, on, tool == JOIN ? "The points are one now." : `${gone} ${gone > 1 ? "points" : "point"} fewer. Change how close they must be under Shape.`);
}
// makes the selected faces look the other way
function turnFaces() {
  const on = asKind(2);
  if (!on.length) return say(NO_FACE);
  useTool(AROUND, on, "Turned around. Press it again to turn back.");
}
const SHARP = [
  ["Automatic", "Sharp where the faces meet at a clear angle", "The edges are sharp where the faces meet at a clear angle."],
  ["Sharp", "The light always breaks at these edges", "The edges are sharp."],
  ["Soft", "The light goes evenly over these edges", "The edges are soft."],
];
function markEdges(how) {
  const on = asKind(1);
  if (!on.length) return say("Select one or more edges first. Press Edges, and click one in the picture.");
  if (on.every((i) => edit.look.marks[i] == how)) return say("They are like that already.");
  useTool(MARKS[how], on, SHARP[how][2]);
}
const TOO_MANY = "There would be more than " + MAX_FACED.toLocaleString("en") + " triangles, which is the limit.";
// makes smaller faces of the selected ones
function divideFaces() {
  const on = asKind(2);
  if (!on.length) return say(NO_FACE);
  GRID.times = 1;
  if (DIVIDE.make(on)(edit.q)[0][1] == edit.q[1]) return say(TOO_MANY);
  useTool(DIVIDE, on, "Divided. Change how many times under Shape.");
}
// rounds the whole model
function smoothModel() {
  ROUND.times = 1;
  if (SMOOTH.make()(edit.q)[0][1] == edit.q[1]) return say(TOO_MANY);
  useTool(SMOOTH, Int32Array.from(edit.on), "Smooth. Change how many times under Shape.");
}
// new faces between two holes, two faces or two rows of edges
function bridge() {
  const faces = edit.kind == 2,
    on = asKind(faces ? 2 : 1),
    tool = faces ? BRIDGE_FACES : BRIDGE_EDGES;
  if (!tool.make(on)(edit.q, placeOf(edited()))[1].length)
    return say(
      faces
        ? "Select two faces that do not touch each other, and the bridge goes between them."
        : "Select edges around two holes, or one edge or row beside each of two holes. Edges with a face on both sides do not count.",
    );
  useTool(tool, on, "There is a bridge between them now.");
}
// cuts all the way around, across the selected edge
function loopCut() {
  const on = asKind(1);
  if (on.length != 1) return say("Select one edge first. Press Edges, and click one that the cut should go across.");
  CUT.slide = 0;
  // the same faces come back if there is nothing to follow
  if (!LOOP.make(on)(edit.q)[1].length) return say("The cut can only go through faces with four corners, and there are none beside this edge.");
  useTool(LOOP, on, "Cut. Change how many and slide them under Shape.");
}
function toolButton(F, textContent, title, f) {
  F.append(el("button", { textContent, title, onclick: () => busy || f() }));
}
function extrudeUI(F) {
  const was = isPushed(EXTRUDE);
  F.append(h2("Extrude"));
  if (was) {
    slider(F, "How far", -2, 4, 0.05, () => PUSH.far, setting(EXTRUDE, PUSH, "far"));
    if (edit.pushed.on.length > 1) check(F, "Each face by itself", () => PUSH.each, setting(EXTRUDE, PUSH, "each"));
  }
  toolButton(F, was ? "Extrude again" : "Extrude", "Pull the faces out (X)", extrude);
}
function insetUI(F) {
  const was = isPushed(INSET);
  F.append(h2("Inset"));
  if (was) {
    slider(F, "How wide", 0, 2, 0.01, () => RIM.wide, (v) => setting(INSET, RIM, "wide")(Math.max(v, 0)));
    if (edit.pushed.on.length > 1) check(F, "Each face by itself", () => RIM.each, setting(INSET, RIM, "each"));
  }
  toolButton(F, was ? "Inset again" : "Inset", "Make the faces smaller, with a rim around them (I)", inset);
}
function bevelUI(F) {
  const was = isPushed(BEVEL);
  F.append(h2("Bevel"));
  if (was) {
    slider(F, "How wide", 0, 1, 0.01, () => SLANT.wide, (v) => setting(BEVEL, SLANT, "wide")(Math.max(v, 0)));
    slider(F, "How round", 1, 8, 1, () => SLANT.many, (v) => setting(BEVEL, SLANT, "many")(Math.round(cl(v, 1, 16))));
  }
  toolButton(F, was ? "Bevel again" : "Bevel", "Cut the edges off, so they catch the light (V)", bevel);
}
function divideUI(F) {
  const times = (tool, q) => isPushed(tool) && slider(F, "How many times", 1, 4, 1, () => q.times, (v) => setting(tool, q, "times")(Math.round(cl(v, 1, 6))));
  F.append(h2("More faces"));
  if (edit.kind == 2 && edit.on.size) toolButton(F, "Divide", "Divide the selected faces into smaller ones", divideFaces);
  times(DIVIDE, GRID);
  toolButton(F, "Smooth", "Round the whole model, with more faces", smoothModel);
  times(SMOOTH, ROUND);
}
function joinUI(F) {
  F.append(h2("Join points"));
  toolButton(F, "Join in one point", "All the selected points meet in the middle (J)", () => joinPoints());
  slider(F, "How close", 0.01, 2, 0.01, () => MEET.near, (v) => {
    MEET.near = Math.max(v, 0.001);
    if (isPushed(JOIN_NEAR)) again();
  });
  toolButton(F, "Join close points", "Only the selected points that are this close to each other", () => joinPoints(JOIN_NEAR));
}
function loopUI(F) {
  F.append(h2("Loop cut"));
  if (!isPushed(LOOP)) return toolButton(F, "Loop cut", "Cut all the way around, across the edge (C)", loopCut);
  slider(F, "How many", 1, 12, 1, () => CUT.many, (v) => setting(LOOP, CUT, "many")(Math.round(cl(v, 1, 30))));
  slider(F, "Slide", -0.95, 0.95, 0.05, () => CUT.slide, (v) => setting(LOOP, CUT, "slide")(cl(v, -0.98, 0.98)));
}
// ---------- what it looks like ----------
// draws the points, edges and faces of o on the canvas x of view v
function drawEdit(x, v, o) {
  const at = elOf(v),
    { N, e, n, i: ids } = edit.look,
    { kind, on } = edit,
    E = e.length / 2,
    sight = sightOf(v, o),
    through = seeThrough(v),
    key = sight.join() + through,
    // Rust works out where everything is in the picture. It stays there until the view changes
    { xy, a: seen } = ((edit.seen ||= {})[v] =
      edit.seen[v]?.key == key ? edit.seen[v] : (([xy, a]) => ({ key, xy, a: a.length ? a : null }))(askRust("face_seen", [F64, Uint8Array], [edit.q, ...sight], through))),
    X = (i) => xy[i * 2],
    Y = (i) => xy[i * 2 + 1];
  const k = at.width / (at.clientWidth || at.width),
    dark = "#04141a",
    both = (f) => {
      // what is hidden is drawn faintly, and first
      if (seen) {
        x.globalAlpha = 0.25;
        f((i) => !seen[i]);
      }
      x.globalAlpha = 1;
      f((i) => !seen || seen[i]);
    };
  x.save();
  x.scale(k, k);
  for (const [on, c] of kind == 2 ? [[edit.twinFaces, "#ff9a5c55"], [edit.on, "#ffe45c77"]] : [])
    both((ok) => {
      x.fillStyle = c;
      x.beginPath();
      let from = 0;
      for (let f = 0; f < n.length; from += n[f++]) {
        if (!on.has(f) || !ok(N + E + f)) continue;
        const c = ids.subarray(from, from + n[f]);
        if (c.some((i) => isNaN(X(i)))) continue;
        c.forEach((i, j) => (j ? x.lineTo(X(i), Y(i)) : x.moveTo(X(i), Y(i))));
        x.closePath();
      }
      x.fill("evenodd");
    });
  const marked = new Set(edit.pts),
    { twins } = edit,
    // 2 if it is selected, 1 if the same on the other side is, and 0 for the rest
    level = (i) => (marked.has(i) ? 2 : twins.has(i) ? 1 : 0),
    LIT = ["#6fe0d2", "#ff9a5c", "#ffe45c"];
  both((ok) => {
    for (const bright of [0, 1, 2]) {
      x.beginPath();
      for (let i = 0; i < E; i++) {
        const a = e[i * 2],
          b = e[i * 2 + 1],
          lit = kind == 1 && on.has(i) ? 2 : Math.min(level(a), level(b), kind == 1 ? 1 : 2);
        if (lit != bright || !ok(N + i) || isNaN(X(a) + X(b))) continue;
        x.moveTo(X(a), Y(a));
        x.lineTo(X(b), Y(b));
      }
      for (const [c, w] of bright ? [[dark, 4.5], [LIT[bright], 2.5]] : [[dark, 2.5], [LIT[0], 1]]) {
        x.strokeStyle = c;
        x.lineWidth = w;
        x.stroke();
      }
    }
  });
  // many of them would hide the shape
  if (kind == 0 && !sculpting())
    both((ok) => {
      for (const bright of [0, 1, 2]) {
        const r = bright ? 4 : N > 2000 ? 1.5 : 3;
        for (const [c, more] of [[dark, 1], [bright ? LIT[bright] : "#d8fff9", 0]]) {
          x.fillStyle = c;
          for (let i = 0; i < N; i++) if (level(i) == bright && ok(i) && !isNaN(X(i))) x.fillRect(X(i) - r - more, Y(i) - r - more, (r + more) * 2, (r + more) * 2);
        }
      }
    });
  if (edit.rect && pane == v) {
    const [a, b, c, d] = edit.rect;
    x.strokeStyle = "#ffe45c";
    x.lineWidth = 1.5;
    x.setLineDash([6, 4]);
    x.strokeRect(a, b, c - a, d - b);
  }
  if (edit.hand == "knife" && edit.line && pane == v) {
    const [a, b, c, d] = edit.line;
    for (const [s, w] of [[dark, 4], ["#ff5c7a", 2]]) {
      x.strokeStyle = s;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(c, d);
      x.stroke();
    }
  }
  if (sculpting() && edit.tip?.v == v) {
    const c = cc(),
      r = CLAY.size * (v == "p" ? at.clientHeight / 2 / c.v / Math.max(dot3(sub3(Array.from(edit.tip.p), c.e), c.f), 0.1) : ppu(v));
    for (const [s, w] of [[dark, 3.5], ["#ffe45c", 1.5]]) {
      x.strokeStyle = s;
      x.lineWidth = w;
      x.beginPath();
      x.arc(...edit.tip.at, r, 0, PI * 2);
      x.stroke();
    }
  }
  x.restore();
}
// ---------- in the panel ----------
function editUI(F, o) {
  const row = (...b) => F.append(el("div", { className: "row" }, ...b)),
    button = (textContent, onclick, on) => {
      const b = el("button", { textContent, onclick: () => busy || onclick() });
      if (on != null) b.setAttribute("aria-pressed", on);
      return b;
    };
  F.append(
    h2("Edit"),
    el("p", { textContent: "Select parts of the shape in the picture and move them. Ctrl and click selects more, and Ctrl and drag makes a box around them. The right mouse button turns the view." }),
  );
  row(...ELEMENTS.map((n, k) => button(n, () => setKind(k), edit.kind == k)));
  row(
    button("All", pickAll),
    button("None", () => chosen([])),
    button("Opposite", pickOther),
    button("Drag a box", boxNext, !!edit.boxing),
  );
  if (edit.on.size)
    row(
      ...WIDEN.map(([n, title], how) => {
        const b = button(n, () => widen(how));
        b.title = title;
        return b;
      }),
    );
  check(F, "Select through the shape", () => edit.through, (v) => (edit.through = v));
  pick(F, "Mirror", { off: "Off", x: "Left and right", y: "Up and down", z: "Front and back" }, () => MIRROR.way, (v) => {
    MIRROR.way = v;
    edit.pushed = null; // its settings would do it over again in another way
    findTwins();
    sayEdit();
  });
  row(
    ...(edit.on.size ? [button("Delete " + ELEMENTS[edit.kind].toLowerCase(), deletePart)] : []),
    ...(edit.look.open.length ? [button("Fill holes", fillHoles)] : []),
    ...(edit.kind && edit.on.size > 1 ? [button("Bridge", bridge)] : []),
    ...(edit.kind == 2 && edit.on.size ? [button("Turn around", turnFaces)] : []),
  );
  if (edit.kind == 2 && edit.on.size) {
    extrudeUI(F);
    insetUI(F);
    F.append(h2("Surface"));
    toolButton(F, "Surface for these faces", "Give them another color or material than the rest", () => {
      tab = "tex";
      panel();
    });
  }
  if ((edit.kind && edit.on.size) || isPushed(BEVEL)) bevelUI(F);
  handUI(F, row, button);
  divideUI(F);
  if (edit.kind == 1 && edit.on.size) {
    loopUI(F);
    F.append(h2("Light on the edges"));
    row(
      ...SHARP.map(([n, title], how) => {
        const b = button(n, () => markEdges(how), [...edit.on].every((i) => edit.look.marks[i] == how));
        b.title = title;
        return b;
      }),
    );
  }
  if (edit.pts.length > 1 || isPushed(JOIN_NEAR)) joinUI(F);
  if (edit.pts.length) {
    const box = editBox,
      mid = (i) => midB(box())[i],
      size = (i) => box()[1][i] - box()[0][i],
      wide = [0, 1, 2].filter((i) => size(i) > 1e-4);
    F.append(h2("Soft move"));
    check(F, "Points nearby come along", () => SOFT.on, (v) => {
      SOFT.on = v;
      panel();
    });
    if (SOFT.on) slider(F, "How far away", 0.1, 6, 0.05, () => SOFT.far, (v) => (SOFT.far = Math.max(v, 0.01)));
    F.append(h2("Position"));
    [["Sideways", -12, 12], ["Height", -2, 12], ["Depth", -8, 20]].forEach(([n, a, b], i) =>
      slider(F, n, a, b, 0.05, () => mid(i), (v) => slideTo(i, v)),
    );
    if (wide.length) {
      F.append(h2("Size"));
      const most = () => Math.max(...wide.map(size));
      slider(F, "All", 0.05, 12, 0.05, most, (v) => slideSize(Array(3).fill(cl(v, 0.01, 100) / most())));
      for (const i of wide) slider(F, ["Width", "Height", "Length"][i], 0.05, 12, 0.05, () => size(i), (v) => slideSize([1, 1, 1].with(i, cl(v, 0.01, 100) / size(i))));
    }
  }
  const M = o.type == "mesh" && MESH[o.mesh];
  if (!M) F.append(el("p", { textContent: "The shape becomes a model when you move something, and its own settings, such as rounding and bending, go away. Undo brings them back." }));
  else if (M.nm) F.append(el("p", { textContent: "This model was simplified. Its details in the light go away when you move something." }));
  F.append(button("Done", () => setEdit(false)));
  F.lastChild.className = "hot";
}
function boxNext() {
  edit.boxing = !edit.boxing;
  edit.hand = null;
  view.classList.remove("brush");
  panel();
  say(edit.boxing ? "Drag a box in the picture around what you want to select." : "No box.");
}
// true if the key was for this
function editKeys(e, k) {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k == "a") pickAll();
  else if (ctrl && k == "i") pickOther();
  else if (!ctrl && !e.altKey && k == "b") boxNext();
  else if (!ctrl && !e.altKey && k == "x") extrude();
  else if (!ctrl && !e.altKey && k == "c") loopCut();
  else if (!ctrl && !e.altKey && k == "v") bevel();
  else if (!ctrl && !e.altKey && k == "k") setHand("knife");
  else if (!ctrl && !e.altKey && k == "l") widen(0);
  else if (!ctrl && !e.altKey && k == "j") joinPoints();
  else if (k == "delete" || k == "backspace") deletePart();
  else if (!ctrl && !e.altKey && k == "i") inset();
  else return false;
  e.preventDefault();
  return true;
}
