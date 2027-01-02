"use strict";
// ---------- buttons ----------
const IC = {
  sphere: '<circle cx="14" cy="14" r="11"/><path d="M3 14q11 8 22 0"/>',
  box: '<path d="M4 9l10-5 10 5v11l-10 5-10-5zM4 9l10 5 10-5M14 14v11"/>',
  cyl: '<ellipse cx="14" cy="6" rx="8" ry="3"/><path d="M6 6v16q8 6 16 0V6"/>',
  cone: '<path d="M14 3L5 22q9 6 18 0z"/>',
  pyr: '<path d="M14 4L3 21l9 4 13-5zM14 4l-2 21"/>',
  octa: '<path d="M14 2l9 12-9 12L5 14zM5 14l8 3 10-3M14 2l-1 15 1 9"/>',
  torus:
    '<ellipse cx="14" cy="14" rx="12" ry="8"/><ellipse cx="14" cy="13" rx="5" ry="2.5"/>',
  tube: '<ellipse cx="14" cy="7" rx="9" ry="4"/><ellipse cx="14" cy="7" rx="5" ry="2"/><path d="M5 7v14q9 7 18 0V7"/>',
  dome: '<path d="M3 19a11 11 0 0 1 22 0q-11 7-22 0zM3 19q11-6 22 0"/>',
  rbox: '<rect x="4" y="6" width="20" height="17" rx="6"/><path d="M5 10q9 4 18 0"/>',
  turn: '<path d="M10 3h8q-3 5 1 8 5 5-1 14h-8q-6-9-1-14 4-3 1-8zM7 15q7 3 14 0"/>',
  land: '<path d="M2 22L9 9l5 7 4-5 8 11zM2 22l8-3 4-3 5 3 7 3"/>',
};
const ib = (n, icon, f) => {
  const b = el("button", { onclick: f });
  b.innerHTML =
    '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
    icon +
    "</svg>";
  b.append(n);
  return b;
};
// A button that is on or off. flip() changes the setting and gives the new value.
const toggle = (props, on, flip) => {
  const b = el("button", props);
  b.setAttribute("aria-pressed", on);
  b.onclick = () => {
    if (busy) return;
    b.setAttribute("aria-pressed", flip());
  };
  return b;
};
// put new objects in the scene and select them
function insert(a) {
  if (!canAdd(a.length)) return false;
  toLayer(a);
  S.o.push(...a);
  plainPick();
  sel = a[0].id;
  focus();
  tab = "form";
  settle();
  return true;
}
const partB = (n) =>
  ib(n, PARTS[n].icon, () => {
    if (busy) return;
    if (PARTS[n].saved) return placeModel(n, readSaved(PARTS[n].saved).o);
    const a = build(n, newG()),
      [X, Z] = PARTS[n].air ? [S.cam.t[0], S.cam.t[2]] : spot(bnds(a));
    move(a, X, 0, Z);
    if (!insert(a)) return;
    say(
      n +
        " added. " +
        (PARTS[n].say
          ? PARTS[n].say
          : PARTS[n].stretch
          ? "Drag Height to stretch the middle while the top and bottom keep their shape."
          : "All the parts are grouped."),
    );
  });
// the middles of the shapes or groups in n, if there are exactly two
function between2(n) {
  const a = units(n).map((u) => midB(bnds(u)));
  return a.length == 2 && a;
}
// Adds the effects a, which stand around the middle of the floor. Then they follow the
// pointer to their place, unless they cover the scene or join two shapes.
function insertFx(a) {
  const n = selO().filter((q) => q.type != "fx");
  let free = true;
  if (a.every((o) => FX[o.fx.k].wide)) {
    move(a, S.cam.t[0], 0, S.cam.t[2]);
    free = false;
  } else if (a.length == 1 && FX[a[0].fx.k].span && between2(n)) {
    // from the middle of one selected shape to the middle of the other
    const [p, q] = between2(n),
      [o] = a;
    o.p = p.map((v, i) => (v + q[i]) / 2);
    o.s[0] = Math.max(Math.hypot(...p.map((v, i) => v - q[i])) / 2, 0.05);
    aimAt(a, o.p, q, "right");
    free = false;
  } else if (n.length) {
    // on top of the selected shape
    const [lo, hi] = bnds(n);
    move(a, (lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2);
  } else {
    const [X, Z] = spot(bnds(a));
    move(a, X, 0, Z);
  }
  if (!insert(a)) return false;
  if (free) startPlace(a, true);
  return true;
}
const fxB = (k) =>
  ib(FX[k].n, FX[k].icon, () => {
    if (busy) return;
    if (!insertFx([fxObj(k)])) return;
    const how = placing ? PLACE : "Change the color, amount and more under Shape.";
    if (FX[k].span && placing) return say(FX[k].n + " added. " + how + " Select two shapes first to make it jump between them.");
    say(FX[k].n + " added. " + how);
  });
// turns making bullet holes on and off; see shootAt() in input.js
let shoot = false;
const holeB = ib("Bullet holes", FX.hole.icon, () => {
  if (busy) return;
  shoot = !shoot;
  holeB.setAttribute("aria-pressed", shoot);
  say(
    shoot
      ? "Click a shape to make a hole in it. Press Bullet holes again or Esc to stop."
      : "No more bullet holes.",
  );
});
holeB.setAttribute("aria-pressed", false);
const isSmall = (n) => !!PARTS[n].small;
const basic = [
  ...Object.keys(IC).map((t) =>
    ib(TY[t], IC[t], () => {
      if (busy) return;
      if (t == "land") {
        const s = [3, 0.7, 3],
          [X, Z] = spot([s.map((v) => -v), s]),
          o = O(t, [X, s[1], Z], s, groundMat("hills"));
        // new hills every time
        o.land = { ...LAND(), k: "hills", r: 0.5, v: 1 + Math.floor(Math.random() * 50) };
        if (!insert([o])) return;
        return say("Terrain added. Under Shape you can choose mountains, dunes and more, or paint with the mouse.");
      }
      const s =
          t == "torus"
            ? [0.9, 0.25, 0.9]
            : ["cyl", "cone", "pyr", "tube", "turn"].includes(t)
              ? [0.6, 0.9, 0.6]
              : t == "dome"
                ? [0.8, 0.4, 0.8]
                : [0.7, 0.7, 0.7],
        [X, Z] = spot(),
        mat = ["Plastic", "Gold", "Marble", "Checker", "Chrome"][
          S.o.length % 5
        ];
      if (insert([O(t, [X, s[1], Z], s, mat)])) say0();
    }),
  ),
  ...Object.keys(PARTS)
    .filter((n) => !isSmall(n) && !PARTS[n].page && !PARTS[n].air && onWeb("parts", n))
    .map(partB),
  // they are made in the program only
  ...(FULL
    ? [
      ib("Rope", '<path d="M9 3c6 3 6 6 0 9s-6 6 0 9M13 3c6 3 6 6 0 9s-6 6 0 9M10 21v4h4v-4"/>', () => addRope(ROPE)),
      ib("String", '<path d="M3 5q11 16 22 0M14 13v5"/><circle cx="14" cy="21" r="3"/>', () => addRope(STRING)),
      ]
    : []),
  ib("Text", '<path d="M5 9V4h18v5M14 4v19M10 23h8"/>', () => {
    if (busy) return;
    $("word").showModal();
    $("wordt").select();
  }),
  ib("Own file", '<path d="M6 3h11l5 5v17H6zM14 21v-9M10 15l4-4 4 4"/>', () =>
    $("own").click(),
  ),
];
basic.at(-1).id = "ownb";
// ---------- things kept in the browser ----------
function stored(key) {
  try {
    const a = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(a)) return a;
  } catch {}
  return [];
}
function keep(key, a, what) {
  try {
    localStorage.setItem(key, JSON.stringify(a));
    return true;
  } catch {
    say("The browser has no room for more " + what + ".");
    return false;
  }
}
// button b with a small × in the corner that deletes n
function withX(b, n, onclick) {
  const x = el("button", { textContent: "×", title: "Delete " + n, onclick });
  x.setAttribute("aria-label", "Delete " + n);
  return el("div", { className: "mine" }, b, x);
}
// ---------- my effects ----------
// Kept in the browser, for every scene: a list of { n: name, o: effects }. It is read again
// each time, since another tab may have changed it.
function myFx() {
  return stored("silisium-fx")
    .filter((q) => Array.isArray(q?.o))
    .map((q) => ({
      n: String(q.n || "Effect").slice(0, 30),
      o: clean({ o: q.o.filter((o) => o?.type == "fx") }).o,
    }))
    .filter((q) => q.o.length);
}
function storeFx(a) {
  if (!keep("silisium-fx", a, "effects")) return false;
  showSet("My effects");
  return true;
}
function keepFx(name, N) {
  if (!name) return say("Give the effect a name first.");
  const a = myFx(),
    old = a.findIndex((q) => q.n == name);
  if (old >= 0 && !confirm("Replace " + name + " in My effects?")) return;
  // stored around the middle of the floor, without its place in this scene
  const o = N.map((q) => {
      const { id, l, off, g, gn, ...k } = copy(q);
      return k;
    }),
    [lo, hi] = bnds(o);
  move(o, -(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2);
  a.splice(old < 0 ? a.length : old, 1, { n: name, o });
  if (storeFx(a)) say(name + " is saved. Find it under My effects in every scene.");
}
const mineB = ({ n, o }) =>
  withX(
    ib(n, FX[o[0].fx.k].icon, () => {
      if (busy) return;
      const g = newG(),
        a = o.map((q) => Object.assign(copy(q), { id: nid++ }, o.length > 1 ? { g, gn: n } : {}));
      if (insertFx(a)) say(n + " added." + (placing ? " " + PLACE : ""));
    }),
    n,
    () => {
      if (!confirm("Delete " + n + " from My effects? Your scenes keep theirs.")) return;
      if (storeFx(myFx().filter((q) => q.n != n))) say(n + " deleted from My effects.");
    },
  );
function mineSet() {
  const a = myFx().map(mineB);
  return a.length
    ? a
    : [el("p", { textContent: "Nothing here yet. Add an effect, change it, and press Save to My effects under Shape." })];
}
// ---------- my models ----------
// People, imported models and anything else, kept in IndexedDB since they can be large. Each one is a scene
// file with only that in it, under "model " and its name
let models = [], // their names
  closet = []; // and those of clothes, see clothes.js
const ready = new Map(); // those that were used, so that ten copies share the triangles
async function findModels() {
  const a = await shelf("readonly", (s) => s.getAllKeys()).catch(() => []);
  [models, closet] = ["model ", "cloth "].map((t) => a.filter((k) => String(k).startsWith(t)).map((k) => k.slice(6)));
  if ([...$("sets").children].some((b) => b.textContent == "My models" && b.getAttribute("aria-pressed") == "true")) showSet("My models");
}
// the shapes N as the text of a scene, without their place in this one
function modelText(name, N) {
  const o = copy(N),
    [lo, hi] = bnds(o);
  for (const q of o) {
    for (const k of ["at", "hue", "l", "off"]) delete q[k];
    // what a scatter stands on may not be with it
    if (isScat(q)) for (const k of ["on", "not"]) if (q.scat[k]) q.scat[k] = q.scat[k].filter((i) => o.some((t) => t.id == i));
  }
  move(o, -(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2);
  return aloneText(name, o);
}
function aloneText(name, o) {
  const all = S.o;
  try {
    S.o = o; // usedMesh() looks there
    return JSON.stringify({ silisium: 1, S: { name, o }, mesh: usedMesh(), paint: usedPaint(), own: usedOwn() });
  } finally {
    S.o = all;
  }
}
// Puts text on the shelf, where `kind` is "model " or "cloth ". Shapes are made to text first
async function shelve(kind, name, a) {
  try {
    await shelf("readwrite", (s) => s.put(typeof a == "string" ? a : aloneText(name, a), kind + name));
  } catch {
    say(name + " was not saved. There may be no more room on the disk.");
    return false;
  }
  ready.delete(kind + name);
  await findModels();
  return true;
}
// a copy of the shapes that are on the shelf, or undefined
async function unshelve(kind, name) {
  let a = ready.get(kind + name);
  try {
    if (!a) {
      a = readSaved(JSON.parse(await shelf("readonly", (s) => s.get(kind + name)))).o;
      if (!a.length) throw Error();
      ready.set(kind + name, a);
    }
    return copy(a);
  } catch {
    say("Could not read " + name + ".");
  }
}
async function keepModel(name, N) {
  if (!name) return say("Give the model a name first.");
  if (models.includes(name) && !confirm("Replace " + name + " in My models?")) return;
  if (!(await shelve("model ", name, modelText(name, N)))) return;
  say(name + " is saved. Find it under My models in every scene.");
  return true;
}
// the scene in a file that was saved in the program
function readSaved({ S, mesh, paint, own }) {
  const q = copy(S); // it gets new names for its models
  meshes(mesh, q, paint, own);
  return clean(q);
}
async function addModel(name) {
  if (busy) return;
  const a = await unshelve("model ", name);
  if (a && !busy) placeModel(name, a);
}
function placeModel(name, a) {
  const G = newG(),
    ids = new Map(),
    [X, Z] = spot(bnds(a));
  for (const o of a) {
    ids.set(o.id, nid);
    o.id = nid++;
    if (o.g) o.g += G;
    if (o.act) o.act.t = when;
  }
  remapOn(a, ids);
  move(a, X, 0, Z);
  if (!insert(a)) return;
  for (const o of a.slice(1)) ms.add(o.id);
  panel();
  overlay();
  say(name + " added.");
}
const upload = el("input", { type: "file", id: "upload", hidden: true, multiple: true, accept: ".glb,.obj,.mtl,.stl,.json,image/*" });
document.body.append(upload);
upload.onchange = async () => {
  const all = [...upload.files],
    main = all.filter((f) => /\.(glb|obj|stl|json)$/i.test(f.name)),
    add = $("addto").checked;
  upload.value = "";
  if (!main.length) return say("Choose a GLB, OBJ or STL model, or a scene from Silisium.");
  // a scene must not replace the one that is open
  $("addto").checked = true;
  try {
    for (const f of main) {
      const old = new Set(S.o.map((o) => o.id)),
        { id } = S;
      await take(f, null, all);
      const a = S.o.filter((o) => !old.has(o.id));
      if (a.length && S.id == id) await keepModel(f.name.replace(/(\.silisium)?\.\w+$/i, "").slice(0, 30) || "Model", a);
    }
  } finally {
    $("addto").checked = add;
  }
};
// clothes that are uploaded for a person, see clothes.js
const wardrobe = el("input", { type: "file", hidden: true, multiple: true, accept: ".glb,.obj,.mtl,.stl,image/*" });
document.body.append(wardrobe);
wardrobe.onchange = async () => {
  const all = [...wardrobe.files],
    main = all.find((f) => /\.(glb|obj|stl)$/i.test(f.name));
  wardrobe.value = "";
  if (!main) return say("Choose a GLB, OBJ or STL model.");
  const hips = S.o.find((o) => o.id == wearer);
  if (hips) await addWorn(hips, () => take(main, null, all));
};
const CUBE = '<path d="M14 3l10 5v12l-10 5-10-5V8zM4 8l10 5 10-5M14 13v12"/>',
  modelSet = () => [
    ib("Upload", '<path d="M14 19V5M8 11l6-6 6 6M5 19v5h18v-5"/>', () => busy || upload.click()),
    ...models.map((n) =>
      withX(ib(n, CUBE, () => addModel(n)), n, async () => {
        if (!confirm("Delete " + n + " from My models? Your scenes keep theirs.")) return;
        await shelf("readwrite", (s) => s.delete("model " + n)).catch(() => {});
        ready.delete("model " + n);
        await findModels();
        say(n + " deleted from My models.");
      }),
    ),
    ...(models.length ? [] : [el("p", { textContent: "Upload a GLB, OBJ or STL file. Or select a person or anything else you made, and press Save to My models under Shape." })]),
  ];
// the buttons of effects know their kind, for the menu beside the search
const ofKind = (k, b) => ((b.dataset.kind = k), b);
// the pages of buttons under the picture
const SETS = {
  Basic: basic,
  "Small world": [...Object.keys(PARTS).filter((n) => isSmall(n) && onWeb("parts", n)).map(partB), ...moreB("parts", PARTS, "objects")],
  ...(FULL ? Object.fromEntries(["Office", "Deco", "Machines"].map((k) => [k, Object.keys(PARTS).filter((n) => PARTS[n].page == k).map(partB)])) : {}),
  Effects: [
    ...["own", ...Object.keys(FX).filter((k) => k != "own" && k != "hole")].filter((k) => onWeb("fx", k)).map((k) => ofKind(FX[k].kind, fxB(k))),
    ...Object.keys(PARTS).filter((n) => PARTS[n].air && onWeb("parts", n)).map((n) => ofKind("Show", partB(n))),
    ...(FULL ? [ofKind(FX.hole.kind, holeB)] : []),
    ...moreB("fx", FX, "effects"),
  ],
  // on the website only for those who made some there before
  ...(FULL || myFx().length ? { "My effects": mineSet } : {}),
  ...(FULL ? { "My models": modelSet } : {}),
  ...(APP ? { Project: () => projectSet() } : {}),
};
function showSet(k) {
  const a = SETS[k].call ? SETS[k]() : SETS[k],
    fx = k == "Effects",
    kind = fx && $("kind").value;
  $("add").replaceChildren(...a.filter((b) => !kind || !b.dataset.kind || b.dataset.kind == kind));
  $("look").value = "";
  $("kind").hidden = !fx || !FULL;
  $("bar").classList.toggle("long", fx && FULL);
  $("add").scrollLeft = 0;
  for (const b of $("sets").children)
    b.setAttribute("aria-pressed", b.textContent == k);
}
$("sets").append(
  ...Object.keys(SETS).map((k) =>
    el("button", { textContent: k, onclick: () => showSet(k) }),
  ),
);
$("kind").append(...["", ...KINDS].map((k) => el("option", { value: k, textContent: k || "All kinds" })));
$("kind").onchange = () => showSet("Effects");
// the search looks through all the pages
$("look").oninput = () => {
  const t = $("look").value.trim().toLowerCase(),
    now = [...$("sets").children].find((b) => b.getAttribute("aria-pressed") == "true")?.textContent;
  if (!t) return showSet(now || "Basic");
  const a = Object.values(SETS)
    .flatMap((q) => (q.call ? q().filter((b) => b.className == "mine") : q))
    // they have a tab of their own. The website shows people that are in a scene, but only the program can make them
    .concat(IN_APP ? Object.keys(PEOPLE).map(personB) : [])
    .filter((b) => b.textContent.toLowerCase().includes(t));
  $("add").replaceChildren(...(a.length ? a : [el("p", { textContent: "Nothing is called that. Try a shorter word." })]));
};
showSet("Basic");
if (FULL) findModels();
// free place on the floor for something with these bounds
const spot = (
  [lo, hi] = [
    [-0.75, 0, -0.75],
    [0.75, 0, 0.75],
  ],
) => {
  const y = (S.cam.yaw * PI) / 180,
    d = S.cam.dist * 0.8 - S.cam.dist,
    b = S.o.filter((o) => o.type != "fx" && !isScat(o)).map(bnd);
  for (let i = 0; i < 40; i++) {
    const k = (i % 2 ? 1 : -1) * Math.ceil((i % 8) / 2) * 1.75,
      f = d + Math.floor(i / 8) * 1.75,
      x = Math.round((S.cam.t[0] + Si(y) * f + C(y) * k) * 4) / 4,
      z = Math.round((S.cam.t[2] + C(y) * f - Si(y) * k) * 4) / 4;
    if (
      !b.some(
        (q) =>
          q[0][0] < x + hi[0] &&
          q[1][0] > x + lo[0] &&
          q[0][2] < z + hi[2] &&
          q[1][2] > z + lo[2],
      )
    )
      return [x, z];
  }
  return [0, 0];
};
function focus() {
  const n = selO();
  if (!n.length) return;
  const B = bnds(n),
    h = Math.max(...[0, 1, 2].map((i) => B[1][i] - B[0][i])) / 2;
  if (
    [0, 1, 2].some(
      (i) => B[0][i] < OV.c[i] - OV.s * 0.9 || B[1][i] > OV.c[i] + OV.s * 0.9,
    )
  ) {
    OV.s = Math.max(OV.s, h * 1.3);
    OV.c = midB(B);
  }
}
// aim every view at the selection, or at the whole scene
function center() {
  const n = selO(),
    all = inView(),
    solid = all.filter((o) => o.type != "fx");
  if (busy || !(n.length || all.length)) return;
  if (shown) leave();
  const B = bnds(n.length ? n : solid.length ? solid : all),
    h = Math.max(...[0, 1, 2].map((i) => B[1][i] - B[0][i]));
  OV.c = midB(B);
  OV.s = cl(h * 0.75, 0.5, 30);
  eye().t = OV.c.slice();
  eye().dist = cl((h * 1.1) / eye().fov + h / 2, 2, 40);
  panel();
  change();
}
const own = el("input", { type: "file", id: "own", hidden: true, multiple: true });
document.body.append(own);
own.onchange = (e) => {
  const a = [...e.target.files];
  e.target.value = "";
  if (a.length) take(mainFile(a), sel, a);
};
const VN = { q: "Four views", p: "3D", t: "Top", f: "Front", s: "Side" };
const views = el("div", { id: "views" });
views.append(
  ...Object.entries(VN).map(([k, n]) => {
    const b = el("button", { textContent: n });
    b.dataset.l = k;
    b.onclick = () => {
      if (busy) return;
      if (shown) leave();
      endPart();
      layout = k;
      try {
        localStorage.setItem("silisium-v", k);
      } catch {}
      fit();
      ui();
      touch();
    };
    return b;
  }),
);
let snap = true;
const sb = toggle({ textContent: "Snap", id: "snap" }, true, () => {
  snap = !snap;
  say(snap ? "Shapes snap to each other and to the grid." : "Shapes move freely.");
  return snap;
});
// rings for turning in place of the arrows; see rings() in viewport.js
const turnB = toggle({ textContent: "Turn", title: "Turn with rings (T)" }, false, () => {
  turning = !turning;
  touch();
  say(
    turning
      ? "Drag a ring in the 3D view to turn the selection: red is X, green is Y and blue is Z."
      : "The arrows for moving are back.",
  );
  return turning;
});
$("multi").onclick = () => {
  multi = !multi;
  ui();
  say(
    multi
      ? "Click several shapes to select them together."
      : "One selection at a time.",
  );
};
$("group").onclick = () => {
  const n = selO();
  if (n.length < 2) return;
  if (n[0].g && n.every((o) => o.g == n[0].g)) {
    for (const o of n) {
      delete o.g;
      delete o.gn;
    }
    ms.clear();
    say("The group has been split up.");
  } else {
    const g = newG();
    for (const o of n) {
      o.g = g;
      o.gn = "Group";
      // a group is always in one layer, and hidden or shown as one
      o.l = layerOf(n[0]).id;
      delete o.off;
    }
    ms.clear();
    multi = false;
    say("The parts are now grouped.");
  }
  solo = false;
  settle();
};
document.querySelectorAll("#tabs button").forEach(
  (b) =>
    (b.onclick = () => {
      tab = b.dataset.t;
      ui();
    }),
);
$("undo").onclick = () => step(un, re);
$("redo").onclick = () => step(re, un);
// the button opens the picture settings, or stops a render that is running
let film = null; // from which second to which, if the window is for a video
function filmText() {
  if (!film) return;
  const n = Math.floor((film[1] - film[0]) * OUT.fps + 1e-6) + 1;
  $("rendp").textContent = `${n} pictures, ${+(film[1] - film[0]).toFixed(1)} seconds. Try Tiny size or a short part first.`;
}
const askRender = (video) => {
  if (busy) return render();
  showPeople(false);
  endPart();
  film = video ? [0, filmLong()] : null;
  $("partb").hidden = film || !FULL;
  $("sheetb").hidden = !film;
  panel(); // a video has more settings
  $("rendh").textContent = film ? "Make the video" : "Make the picture";
  $("rendp").textContent = "Choose how it should look, or just press Start render.";
  filmText();
  $("rend").showModal();
  showCost();
};
$("render").onclick = () => askRender();
$("cancel").onclick = () => $("rend").close();
for (const k in WORD_FONTS) $("wordk").append(el("option", { value: k, textContent: WORD_FONTS[k] }));
$("wordno").onclick = () => $("word").close();
$("wordf").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("wordt").value.trim();
  $("word").close();
  if (!text) return;
  try {
    const o = await wordShape(text, $("wordk").value, $("worde").checked);
    if (busy) throw Error("Wait until the render is finished.");
    const [X, Z] = spot(bnds([o]));
    o.p[0] = X;
    o.p[2] = Z;
    if (insert([o])) say("Text added. Length under Shape makes the letters thicker.");
  } catch (e) {
    say(e.message);
  }
};
$("poseno").onclick = () => $("pose").close();
$("poseok").onclick = () => $("pose").close("ok");
$("go").onclick = () => {
  $("rend").close();
  render(film);
};
$("draft").onclick = () => {
  $("rend").close();
  render(film, null, false, false, true);
};
$("goon").onclick = () => {
  $("rend").close();
  render(film, null, false, true);
};
$("sheetb").onclick = () => {
  $("rend").close();
  render(film, null, true);
};
$("partb").onclick = () => {
  $("rend").close();
  askPart();
};
$("back").onclick = () => {
  leave();
  touch();
  say0();
};
const del = () => {
    if (!cur()) return;
    if (edited()) return deletePart();
    const D = selO();
    // copies that stood on it stay in the same area, but on the floor
    for (const o of S.o) {
      if (D.includes(o) || !pinned(o) || onOf(o, S.o).some((q) => !D.includes(q))) continue;
      const { c, h, ry } = spread(o).area;
      Object.assign(o, { p: [c[0], 0, c[2]], s: h.map((v) => Math.max(v, 0.1)), ry });
      o.scat.on = [];
    }
    S.o = S.o.filter((o) => !D.includes(o));
    unpick();
    settle();
    say("Deleted. Press Undo to bring it back.");
  },
  dup = () => {
    const o = cur();
    if (!o) return;
    const n = selO();
    if (!canAdd(n.length)) return;
    const B = bnds(n),
      c = copy(n);
    move(c, Math.ceil((B[1][0] - B[0][0] + 0.2) * 4) / 4, 0, 0);
    addCopies([c]);
  };
$("del").onclick = del;
$("dup").onclick = dup;
$("drop").onclick = () => {
  const n = selO();
  if (!n.length || n.every((o) => pinned(o))) return;
  move(n, 0, -bnds(n)[0][1], 0);
  panel();
  change();
};
const wb = toggle({ textContent: "Wireframe", id: "wire" }, false, () => {
  wire = !wire;
  touch();
  return wire;
});
const onlyB = toggle({ textContent: "Only selected", title: "Show only the selection in the top, front and side views" }, false, () => {
  onlySel = !onlySel;
  overlay();
  say(onlySel ? "The side views show only what is selected." : "The side views show everything.");
  return onlySel;
});
const tools = el("div", { id: "tools" });
tools.append(
  onlyB,
  wb,
  turnB,
  sb,
  el("button", { textContent: "Center", id: "center", onclick: center }),
);
$("vb").append(views, tools);
// the website shows and renders movement, but the tools for making it are in the program
$("paint").hidden = !FULL;
$("paint").onclick = () => {
  if (busy) return;
  if (shown) leave();
  showPeople(false);
  tab = "tex";
  openS.add("Paint");
  setBrush(painting() ? brush.tool : "paint");
  ui();
};
$("animate").hidden = !IN_APP;
$("animate").onclick = () => {
  showPeople(false);
  showTime(!timeOn);
};
$("setb").onclick = openSettings;
$("setstd").onclick = () => {
  useSettings();
  settingsUI();
};
$("helpb").onclick = () => $("help").showModal();
