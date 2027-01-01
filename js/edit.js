"use strict";
// ---------- changing points, edges and faces ----------
// While `edit` is on, the mouse selects parts of one shape and moves them. rust/src/edit.rs finds what is under the
// pointer and moves the points. The shape is not changed before something moves, and then it becomes a model.
// { id, scene, kind: a place in ELEMENTS, on: what is selected, pts: the points of that, q: the faces, key: what they were made
// from, look: what to draw, seen: what is not hidden, through, boxing: the next drag is a box, rect: that box,
// marks: what was selected in the models so far, by their key, pushed: the last Extrude }
let edit = null;
const ELEMENTS = ["Points", "Edges", "Faces"],
  SAME3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const canEdit = (o) => FULL && !!o && o.type != "fx" && !isScat(o) && !o.limb && !o.worn;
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
    const [e, n, i] = askRust("face_look", [Int32Array, Int32Array, Int32Array], [edit.q]);
    edit.look = { N: edit.q[0], e, n, i }; // the first number in the faces is how many points there are
    // another number of points or faces is another model. After Undo it has the selection it had then
    if (was && (was.N != edit.q[0] || was.n.length != n.length)) {
      const old = edit.marks.get(key);
      if (old) edit.kind = old.kind;
      choose(old ? old.on : []);
    } else keepMark();
  }
  return o;
}
function setEdit(on = !edit) {
  if (busy) return;
  edit = null;
  if (on) {
    if (shown) leave();
    const o = cur();
    if (timeOn) return say("Press Animate to close the timeline first.");
    if (selO().length > 1) return say("Select one shape first. In a group, press a piece under Parts.");
    if (!canEdit(o)) return say("Select a shape first. Effects, people, clothes and scattered copies cannot be edited.");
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
      ? `${edit.on.size} ${(edit.on.size > 1 ? ELEMENTS[edit.kind] : ELEMENTS[edit.kind].slice(0, -1)).toLowerCase()} selected. Drag an arrow or the selection to move it. Press Esc when you are done.`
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
}
function chosen(a) {
  choose(a);
  panel();
  overlay();
  sayEdit();
}
function setKind(k) {
  const [a] = askRust("face_swap", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, k);
  edit.kind = k;
  chosen(a);
}
const kindCount = () => [edit.look.N, edit.look.e.length / 2, edit.look.n.length][edit.kind];
const pickAll = () => chosen(Array(kindCount()).keys()),
  pickOther = () => chosen([...Array(kindCount()).keys()].filter((i) => !edit.on.has(i)));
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
// What is there before something moves, so that every step of a drag starts from it
const editStart = () => ({ o: edited(), was: copy(cur()), q: edit.q, pts: edit.pts });
// Turns or resizes the points with the rows in `by`, where m in the world stays, and then moves them by d. Without `by`
// everything goes back
function editBy(start, by, m = [0, 0, 0], d = [0, 0, 0]) {
  const { q, pts } = start;
  editWith(start, by && ((place) => askRust("face_move", [Uint32Array], [q, pts, place, [...by, ...m, ...d]])[0]));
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
// ---------- extrude ----------
const PUSH = { far: 0.5, each: false }; // kept while the page is open
// Pulls the selected faces out. How far can be changed until something else is done, and then it starts over from `start`
function extrude() {
  const o = edited(),
    faces = edit.kind == 2 ? Int32Array.from(edit.on) : askRust("face_swap", [Int32Array], [edit.q, Int32Array.from(edit.on)], edit.kind, 2)[0];
  if (!faces.length) return say("Select one or more faces first. Press Faces, and click one in the picture.");
  commit();
  if (!PUSH.far) PUSH.far = 0.5;
  edit.pushed = { start: { ...editStart(), o }, faces };
  pushOut();
  commit();
  panel();
  touch();
  say("Extruded. Change how far under Shape, or drag the arrows.");
}
function pushOut() {
  const { start, faces } = edit.pushed,
    { far, each } = PUSH;
  editWith(start, far && ((place) => askRust("face_extrude", [Uint32Array], [start.q, faces, place], far, each)[0]));
  edited();
  edit.kind = 2;
  choose(faces);
  edit.pushed.key = edit.key;
}
// is that still the last thing that was done?
const isPushed = () => !!edited() && edit.pushed?.key == edit.key && edit.pushed.start.o == cur();
function extrudeUI(F) {
  F.append(h2("Extrude"));
  const again = (k) => (v) => {
    if (!isPushed()) return panel();
    PUSH[k] = v;
    pushOut();
  };
  if (isPushed()) {
    slider(F, "How far", -2, 4, 0.05, () => PUSH.far, again("far"));
    if (edit.pushed.faces.length > 1) check(F, "Each face by itself", () => PUSH.each, again("each"));
  }
  const b = el("button", { textContent: isPushed() ? "Extrude again" : "Extrude", title: "Pull the faces out (X)", onclick: () => busy || extrude() });
  F.append(b);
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
  if (kind == 2 && on.size)
    both((ok) => {
      x.fillStyle = "#ffe45c77";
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
  const marked = new Set(edit.pts);
  both((ok) => {
    for (const bright of [false, true]) {
      x.beginPath();
      for (let i = 0; i < E; i++) {
        const a = e[i * 2],
          b = e[i * 2 + 1],
          lit = kind == 1 ? on.has(i) : marked.has(a) && marked.has(b);
        if (lit != bright || !ok(N + i) || isNaN(X(a) + X(b))) continue;
        x.moveTo(X(a), Y(a));
        x.lineTo(X(b), Y(b));
      }
      for (const [c, w] of bright ? [[dark, 4.5], ["#ffe45c", 2.5]] : [[dark, 2.5], ["#6fe0d2", 1]]) {
        x.strokeStyle = c;
        x.lineWidth = w;
        x.stroke();
      }
    }
  });
  if (kind == 0)
    both((ok) => {
      for (const bright of [false, true]) {
        const r = bright ? 4 : N > 2000 ? 1.5 : 3;
        for (const [c, more] of [[dark, 1], [bright ? "#ffe45c" : "#d8fff9", 0]]) {
          x.fillStyle = c;
          for (let i = 0; i < N; i++) if (on.has(i) == bright && ok(i) && !isNaN(X(i))) x.fillRect(X(i) - r - more, Y(i) - r - more, (r + more) * 2, (r + more) * 2);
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
  check(F, "Select through the shape", () => edit.through, (v) => (edit.through = v));
  if (edit.kind == 2 && edit.on.size) extrudeUI(F);
  if (edit.pts.length) {
    const box = editBox,
      mid = (i) => midB(box())[i],
      size = (i) => box()[1][i] - box()[0][i],
      wide = [0, 1, 2].filter((i) => size(i) > 1e-4),
      resize = (f) => editBy(editStart(), wider(f), midB(box()));
    F.append(h2("Position"));
    [["Sideways", -12, 12], ["Height", -2, 12], ["Depth", -8, 20]].forEach(([n, a, b], i) =>
      slider(F, n, a, b, 0.05, () => mid(i), (v) => editShift(editStart(), [0, 0, 0].with(i, v - mid(i)), box())),
    );
    if (wide.length) {
      F.append(h2("Size"));
      const most = () => Math.max(...wide.map(size));
      slider(F, "All", 0.05, 12, 0.05, most, (v) => resize(Array(3).fill(cl(v, 0.01, 100) / most())));
      for (const i of wide) slider(F, ["Width", "Height", "Length"][i], 0.05, 12, 0.05, () => size(i), (v) => resize([1, 1, 1].with(i, cl(v, 0.01, 100) / size(i))));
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
  else if (k == "delete" || k == "backspace") say(WHOLE);
  else return false;
  e.preventDefault();
  return true;
}
const WHOLE = "Press Done first to delete the whole shape.";
