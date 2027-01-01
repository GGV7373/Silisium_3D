"use strict";
// ---------- history ----------
let temp = null, // the last model, if it is from the middle of a drag in edit.js
  un = [],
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
// The scene is kept in localStorage. One that is too large for that goes in IndexedDB, which
// has much more room but is slower, and localStorage gets BIG to say so.
const BIG = '{"big":1}';
function shelf(mode, f) {
  return new Promise((ok, no) => {
    const q = indexedDB.open("silisium", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("s");
    q.onerror = () => no(q.error);
    q.onsuccess = () => {
      const db = q.result,
        t = db.transaction("s", mode),
        r = f(t.objectStore("s"));
      t.oncomplete = () => {
        db.close();
        ok(r.result);
      };
      t.onabort = () => {
        db.close();
        no(t.error);
      };
    };
  });
}
let saves = 0, // counts them, so an old one that is slow cannot replace a new one
  next = null, // a large scene that waits for the one before it
  saving = false,
  shelved = false, // there is a scene in IndexedDB
  full = false; // the user knows that there is no room
function store() {
  const text = JSON.stringify({ S, OUT, mesh: usedMesh(), paint: usedPaint(), own: usedOwn() });
  if (APP)
    try {
      localStorage.setItem("silisium-at", PATHS.get(S.id) || "");
      localStorage.setItem("silisium-kept", KEPT.get(S.id) == editKey() ? "1" : "");
    } catch {}
  saves++;
  next = null;
  try {
    localStorage.setItem("silisium", text);
    full = false;
  } catch {
    next = text;
    if (!saving) storeBig();
    return;
  }
  if (shelved && !saving) {
    shelved = false;
    shelf("readwrite", (s) => s.delete("scene")).catch(() => {});
  }
}
async function storeBig() {
  saving = true;
  try {
    while (next != null) {
      const text = next,
        n = saves;
      next = null;
      await shelf("readwrite", (s) => s.put(text, "scene"));
      shelved = true;
      if (n == saves) localStorage.setItem("silisium", BIG);
    }
    full = false;
  } catch {
    if (!full) say("The scene is too large for the browser to remember. Save it as a file in the File tab.");
    full = true;
  }
  saving = false;
}
// what store() kept, or null
async function stowed() {
  let text = localStorage.getItem("silisium");
  if (text == BIG) {
    text = await shelf("readonly", (s) => s.get("scene"));
    shelved = !!text;
  }
  return JSON.parse(text ?? null);
}
function commit() {
  clearTimeout(ht);
  tidyRopes();
  if (editKey() != lastKey) {
    if (timeOn || S.o.some(hasHue)) record();
    un.push(last);
    if (un.length > 60) un.shift();
    re.length = 0; // step() may be holding this list
  }
  mark();
  temp = null;
  dropPaint();
  dropMeshes();
  store();
  ui();
}
// after a finished change: an undo step, and everything drawn again
const settle = () => {
  commit();
  panel();
  touch();
};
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
  if (timeOn) S.o = shapesAt(S.o, when);
  mark();
  if (!cur() || !pickable(cur())) sel = null;
  if (sel == null) solo = false;
  ms.clear();
  store();
  panel();
  touch();
}
const cur = () => S.o.find((o) => o.id == sel);
let studio = null, // the person in the People tab: { g: their group, key, cam, w: the world, was: the layout of the scene }
  solo = false,
  multi = false,
  placing = null; // the effects that follow the pointer; see startPlace() in input.js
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
  // the People tab shows one person, also one that is hidden in the scene
  seen = (o) => (studio ? o.g == studio.g : !o.off && !layerOf(o).off),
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
// forgets that several shapes, or one part of a group, are selected
const plainPick = () => {
  ms.clear();
  solo = false;
};
const newG = () => Math.max(0, ...S.o.map((o) => o.g || 0)) + 1;
function load(s) {
  S = s;
  S.cams ||= [];
  if (!S.layers?.length) S.layers = [{ id: 1, n: "Layer 1" }];
  // or a shape without a layer would follow whichever is first when they are reordered
  for (const o of S.o) o.l = layerOf(o).id;
  S.id = ++loads;
  placing = null;
  plainPick();
  // never lower, since undo can bring back a scene with higher ids
  nid = Math.max(nid - 1, ...S.o.map((o) => o.id)) + 1;
  sel = canPick()[0]?.id ?? null;
}
const change = () => {
  touch();
  later();
};
