"use strict";
// ---------- history ----------
let un = [],
  re = [],
  last = "",
  lastKey = "",
  loads = 0,
  ht = 0;
// Moving the camera or choosing a layer is saved, but is not an undo step.
const ORBIT = ["yaw", "pitch", "dist", "t"];
const editKey = () =>
  JSON.stringify(S, (k, v) => (k == "lay" || ORBIT.includes(k) ? undefined : v));
function mark() {
  last = JSON.stringify(S);
  lastKey = editKey();
}
let big = false;
function store() {
  try {
    localStorage.setItem(
      "silisium",
      JSON.stringify({ S, OUT, mesh: usedMesh() }),
    );
    big = false;
  } catch {
    if (!big)
      say(
        "The scene is too large for the browser to remember. Save it as a file in the File tab.",
      );
    big = true;
  }
}
function commit() {
  clearTimeout(ht);
  if (editKey() != lastKey) {
    un.push(last);
    if (un.length > 60) un.shift();
    re.length = 0; // step() may be holding this list
  }
  mark();
  store();
  ui();
}
const later = () => {
  clearTimeout(ht);
  ht = setTimeout(commit, 400);
};
function step(a, b) {
  commit();
  if (!a.length) return;
  b.push(last);
  const { cam, id, lay } = S;
  S = JSON.parse(a.pop());
  // Keep the current view, unless this step switches to another scene.
  if (S.id == id) {
    for (const k of ORBIT) S.cam[k] = cam[k];
    S.lay = lay;
  }
  mark();
  if (!cur() || !pickable(cur())) sel = null;
  if (sel == null) solo = false;
  ms.clear();
  store();
  panel();
  touch();
}
const cur = () => S.o.find((o) => o.id == sel);
let solo = false,
  multi = false;
const ms = new Set(),
  selO = () => {
    if (!S || sel == null) return [];
    const c = cur();
    if (!c) return [];
    if (solo) return [c];
    const g = new Set(),
      i = new Set([sel, ...ms]);
    for (const o of S.o) if (i.has(o.id) && o.g) g.add(o.g);
    return S.o.filter((o) => i.has(o.id) || (o.g && g.has(o.g)));
  };
// ---------- layers ----------
// Shapes belong to a layer with `l`, its id. `off` on a shape or a layer hides it while
// editing. Only the editing views use inView(); a render always has everything.
// `lock` on a layer keeps its shapes from being selected, and so from being changed.
const layerOf = (o) => S.layers.find((l) => l.id == o.l) || S.layers[0],
  // the layer that new shapes go in
  layNow = () => S.layers.find((l) => l.id == S.lay) || S.layers.at(-1),
  seen = (o) => !o.off && !layerOf(o).off,
  inView = () => S.o.filter(seen),
  locked = (o) => !!layerOf(o).lock,
  // only what is seen and not locked can be selected
  pickable = (o) => seen(o) && !locked(o),
  canPick = () => S.o.filter(pickable);
// puts new shapes in the chosen layer, where they can be seen
function toLayer(a) {
  const l = layNow();
  delete l.off;
  for (const o of a) {
    o.l = l.id;
    delete o.off;
  }
}
const newG = () => Math.max(0, ...S.o.map((o) => o.g || 0)) + 1;
function load(s) {
  S = s;
  S.cams ||= [];
  if (!S.layers?.length) S.layers = [{ id: 1, n: "Layer 1" }];
  // or a shape without a layer would follow whichever is first when they are reordered
  for (const o of S.o) o.l = layerOf(o).id;
  S.id = ++loads;
  ms.clear();
  solo = false;
  // never lower, since undo can bring back a scene with higher ids
  nid = Math.max(nid - 1, ...S.o.map((o) => o.id)) + 1;
  sel = canPick()[0]?.id ?? null;
}
const change = () => {
  touch();
  later();
};
