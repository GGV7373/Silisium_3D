"use strict";
// ---------- history ----------
let un = [],
  re = [],
  last = "",
  lastKey = "",
  loads = 0,
  ht = 0;
// Moving the camera is saved, but is not an undo step.
const ORBIT = ["yaw", "pitch", "dist", "t"];
const editKey = () =>
  JSON.stringify(S, (k, v) => (ORBIT.includes(k) ? undefined : v));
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
  const { cam, id } = S;
  S = JSON.parse(a.pop());
  // Keep the current view, unless this step switches to another scene.
  if (S.id == id) for (const k of ORBIT) S.cam[k] = cam[k];
  mark();
  if (!cur()) {
    sel = null;
    solo = false;
  }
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
const newG = () => Math.max(0, ...S.o.map((o) => o.g || 0)) + 1;
function load(s) {
  S = s;
  S.cams ||= [];
  S.id = ++loads;
  ms.clear();
  solo = false;
  // never lower, since undo can bring back a scene with higher ids
  nid = Math.max(nid - 1, ...S.o.map((o) => o.id)) + 1;
  sel = S.o[0]?.id ?? null;
}
const change = () => {
  touch();
  later();
};
