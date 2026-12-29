"use strict";
// ---------- history ----------
let un = [],
  re = [],
  last = "",
  ht = 0;
const pack = () => JSON.stringify(S);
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
  const n = pack();
  if (n != last) {
    un.push(last);
    if (un.length > 60) un.shift();
    re = [];
    last = n;
    store();
  }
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
  last = a.pop();
  S = JSON.parse(last);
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
  ms.clear();
  solo = false;
  nid = Math.max(0, ...S.o.map((o) => o.id)) + 1;
  sel = S.o[0]?.id ?? null;
}
const change = () => {
  touch();
  later();
};
