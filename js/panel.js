"use strict";
// ---------- panel ----------
let mode = "",
  fid = 0,
  round = true,
  lock = false;
const el = (t, p, ...k) => {
  const e = Object.assign(document.createElement(t), p);
  e.append(...k);
  return e;
};
function slider(h, l, a, b, s, get, set) {
  const id = "s" + h.id + fid++,
    i = el("input", { type: "range", id, min: a, max: b, step: s }),
    n = el("input", {
      type: "number",
      id: id + "n",
      step: s == 1 ? 1 : "any",
      inputMode: "decimal",
    });
  n.setAttribute("aria-label", l + ", number");
  const sh = () => {
    i.value = get();
    if (document.activeElement != n) n.value = +(+get()).toFixed(3);
  };
  sh();
  i.oninput = () => {
    set(+i.value);
    n.value = +i.value;
    change();
    h.sync?.();
  };
  n.oninput = () => {
    const v = parseFloat(n.value);
    if (!Number.isFinite(v)) return;
    set(cl(v, Math.min(a, a * 4), b * 4));
    i.value = v;
    change();
    h.sync?.();
  };
  n.onblur = sh;
  (h.sy ||= []).push(sh);
  h.sync = () => h.sy.forEach((f) => f());
  h.append(
    el(
      "div",
      { className: "f" },
      el("label", { htmlFor: id, textContent: l }),
      i,
      n,
    ),
  );
}
function color(h, l, get, set) {
  const id = "c" + h.id + fid++,
    i = el("input", { type: "color", id, value: get() });
  i.oninput = () => {
    set(i.value);
    change();
  };
  h.append(
    el(
      "div",
      { className: "f w" },
      el("label", { htmlFor: id, textContent: l }),
      i,
    ),
  );
}
function pick(h, l, opt, get, set, keep) {
  const id = "p" + h.id + fid++,
    s = el("select", { id });
  for (const k in opt)
    s.append(el("option", { value: k, textContent: opt[k] }));
  s.value = get();
  s.onchange = () => {
    set(s.value);
    panel();
    $(id)?.focus(); // the panel was rebuilt
    if (!keep) change();
  };
  h.append(
    el(
      "div",
      { className: "f w" },
      el("label", { htmlFor: id, textContent: l }),
      s,
    ),
  );
}
function check(h, l, get, set) {
  const i = el("input", {
    type: "checkbox",
    checked: get(),
    id: "k" + h.id + fid++,
  });
  i.onchange = () => {
    set(i.checked);
    change();
  };
  h.append(el("label", { className: "ck" }, i, l));
}
// folding section; remembers what is open when the panel is rebuilt
const openS = new Set();
function sec(h, key, title = key) {
  const d = el(
    "details",
    { id: "sec" + key, open: openS.has(key) },
    el("summary", { textContent: title }),
  );
  d.ontoggle = () => (d.open ? openS.add(key) : openS.delete(key));
  h.append(d);
  return d;
}
const h2 = (t) => el("h2", { textContent: t }),
  none = () => el("p", { textContent: "Select a shape first." });
function rowsL() {
  const seen = new Set(),
    out = [];
  for (const o of S.o) {
    if (o.g) {
      if (seen.has(o.g)) continue;
      seen.add(o.g);
      out.push([o, o.gn || "Group"]);
    } else out.push([o, nameOf(o)]);
  }
  const c = {};
  return out.map(([o, n]) => [
    o,
    (o.type == "mesh" && !o.g && o.n) || n + " " + (c[n] = (c[n] || 0) + 1),
  ]);
}
// a menu with everything except n; f gets the bounds, name and shapes of the choice.
// `floor` is the text for the floor, which has no bounds or shapes.
function pickShape(F, l, n, f, floor) {
  const r = rowsL().filter(
    ([o]) => !n.includes(o) && !(o.g && n.some((q) => q.g == o.g)),
  );
  if (!r.length && !floor) return;
  const opt = { "": "Choose shape …", ...(floor ? { floor } : {}) };
  for (const [o, t] of r) opt[o.id] = t;
  pick(
    F,
    l,
    opt,
    () => "",
    (v) => {
      if (v == "floor") return f(null, "the floor", null);
      const t = S.o.find((o) => o.id == v),
        a = t && (t.g ? S.o.filter((o) => o.g == t.g) : [t]);
      if (a) f(bnds(a), opt[v], a);
    },
  );
}
let aimSide = null; // the last chosen side, or null for one that suits the shape
function aimUI(F, n) {
  const side = () =>
      aimSide || FX[n[0].fx?.k]?.aim || (n[0].type == "mesh" || n[0].type == "box" ? "front" : "top"),
    mid = ([lo, hi]) => lo.map((v, i) => (v + hi[i]) / 2);
  pick(F, "Point with", SIDES, side, (v) => (aimSide = v), true);
  pickShape(F, "Aim at", n, (B, name) => {
    const s = side();
    say(
      aimAt(n, n.length > 1 ? mid(bnds(n)) : n[0].p, mid(B), s)
        ? SIDES[s] + " now points at " + name + ". Aim again if you move something."
        : "They have the same center, so there is nothing to point at.",
    );
  });
}
// how to scatter; kept while the page is open
const SCAT = { num: 20, vary: 0.5, lean: false, area: 10 };
function scatterUI(F, n) {
  const D = sec(F, "Scatter"),
    s = (l, k, a, b, st) =>
      slider(D, l, a, b, st, () => SCAT[k], (v) => (SCAT[k] = cl(v, a, k == "vary" ? b : b * 4)));
  D.append(el("p", { textContent: "Spread copies of the selection over something else." }));
  s("Copies", "num", 1, 100, 1);
  s("Smaller ones", "vary", 0, 1, 0.05);
  s("Floor area", "area", 2, 40, 0.5);
  check(D, "Lean with the slope", () => SCAT.lean, (v) => (SCAT.lean = v));
  pickShape(
    D,
    "Scatter over",
    n,
    (A, name, on) => {
      const B = bnds(n),
        room = Math.floor((MAX_SHAPES - S.o.length) / n.length),
        num = Math.min(Math.round(SCAT.num), room);
      if (!canAdd(n.length)) return;
      if (on && !on.some((o) => o.type != "fx")) return say("Choose something solid, not an effect.");
      const x = (B[0][0] + B[1][0]) / 2,
        z = (B[0][2] + B[1][2]) / 2,
        h = SCAT.area / 2,
        out = scatter(
          n,
          B,
          on,
          A || [[x - h, 0, z - h], [x + h, 0, z + h]],
          S.o.filter((o) => !on?.includes(o)),
          { ...SCAT, num },
        );
      if (!out.length) return say("Found no room on " + name + ". Try a smaller shape.");
      const g = newG();
      toLayer(out.flat());
      for (const o of out.flat()) {
        Object.assign(o, { id: nid++, g, gn: "Scattered" });
        delete o.at;
        S.o.push(o);
      }
      say(
        out.length + (out.length == 1 ? " copy" : " copies") + " on " + name +
          (out.length < SCAT.num
            ? num < SCAT.num ? ". The scene is full now." : ". There was no room for more."
            : ". Undo and scatter again for another pattern."),
      );
    },
    "The floor",
  );
}
// puts copies in the scene, one list for each, and selects them; `first` too if it is given
function addCopies(sets, first = []) {
  let g = newG();
  for (const c of sets) {
    const map = {};
    for (const q of c) {
      q.id = nid++;
      delete q.at; // or all the copies would meet
      if (solo) {
        delete q.g;
        delete q.gn;
      } else if (q.g) q.g = map[q.g] ||= g++;
    }
  }
  const all = sets.flat();
  toLayer(all);
  S.o.push(...all);
  solo = false;
  ms.clear();
  const n = [...first, ...all];
  sel = n[0].id;
  if (units(n).length > 1) for (const q of n.slice(1)) ms.add(q.id);
  commit();
  panel();
  touch();
}
const MIR = { right: [0, 1], left: [0, 0], back: [2, 1], front: [2, 0], top: [1, 1], bottom: [1, 0] };
function mirrorUI(F, n) {
  const D = sec(F, "Mirror");
  D.append(el("p", { textContent: "Build one half, and make the other as its mirror image." }));
  const add = (text, f) =>
    el("button", {
      textContent: text,
      onclick() {
        if (!canAdd(n.length)) return;
        if (n.some((o) => o.type == "land")) return say("Terrain cannot be mirrored.");
        const [k, at] = f();
        addCopies([mirrored(n, k, at)]);
        say("The mirror image is added and selected.");
      },
    });
  D.append(
    el("div", { className: "row" }, ...Object.entries(MIR).map(([t, [k, e]]) => add("To the " + t, () => [k, bnds(n)[e][k]]))),
    add("Across the middle of the world", () => [0, 0]),
  );
}
// how to line up copies; kept while the page is open
const ARR = { ring: false, num: 6, gap: 2, axis: 0, r: 4, turn: true };
function arrangeUI(F, n) {
  const D = sec(F, "Rows", "Rows and circles");
  pick(D, "Place in", { "": "A row", 1: "A circle" }, () => (ARR.ring ? "1" : ""), (v) => (ARR.ring = !!v), true);
  slider(D, "How many", 2, 40, 1, () => ARR.num, (v) => (ARR.num = Math.round(cl(v, 2, 200))));
  if (ARR.ring) {
    slider(D, "Radius", 0.5, 20, 0.05, () => ARR.r, (v) => (ARR.r = cl(v, 0.1, 80)));
    check(D, "Turn toward the middle", () => ARR.turn, (v) => (ARR.turn = v));
  } else {
    pick(D, "Direction", { 0: "Sideways", 2: "Depth", 1: "Up" }, () => ARR.axis, (v) => (ARR.axis = +v), true);
    slider(D, "Distance", -10, 10, 0.05, () => ARR.gap, (v) => (ARR.gap = v));
  }
  D.append(
    el("button", {
      textContent: ARR.ring ? "Make the circle" : "Make the row",
      onclick() {
        if (!canAdd(n.length * (ARR.num - 1))) return;
        const a = arranged(n, bnds(n), ARR);
        if (a.flat().some((o) => o.p.some((v) => Math.abs(v) > 200)))
          return say("That goes too far away. Choose fewer copies or a smaller distance.");
        addCopies(a, n);
        say(ARR.num + (ARR.ring ? " in a circle" : " in a row") + ", all selected. Press Group to keep them together.");
      },
    }),
  );
}
const EDGE = {
  "0,0": "Left sides",
  "0,0.5": "Middles, sideways",
  "0,1": "Right sides",
  "1,0": "Bottoms",
  "1,0.5": "Middles, up and down",
  "1,1": "Tops",
  "2,0": "Fronts",
  "2,0.5": "Middles, in depth",
  "2,1": "Backs",
};
// where shapes stand at each saved camera, so they move in a video
function poseUI(F, n) {
  const a = n.filter((o) => o.glb);
  if (!a.length || a.some((o) => o.glb.f != a[0].glb.f)) return;
  F.append(
    el("button", {
      textContent: "Change pose",
      onclick() {
        if (busy) return;
        // two copies of the model at once, or only some of its pieces
        if (a.length != a[0].glb.of) return say("Select one whole model, with all its pieces.");
        changePose(a);
      },
    }),
  );
}
function moveUI(F, n) {
  const D = sec(F, "Movement", "Movement in videos");
  if (S.cams.length < 2)
    return D.append(el("p", { textContent: "Save two cameras or more under World, Camera. Then you can choose where this stands at each of them." }));
  D.append(
    el("p", { textContent: "Put it where it should be when the video reaches a camera, and press that camera. It moves from one place to the next." }),
    el(
      "div",
      { className: "row" },
      ...S.cams.map((c, i) => {
        const on = n.some((o) => o.at?.[i]),
          b = el("button", {
            textContent: (on ? "✓ " : "") + c.n,
            onclick() {
              for (const o of n) o.at = { ...o.at, [i]: stance(o) };
              commit();
              panel();
              say(moves(n[0]) ? "Saved. Press Preview flight under World, Camera to see it move." : "Saved. Now move it, and press another camera.");
            },
          });
        b.setAttribute("aria-label", "Stands here at " + c.n + (on ? ", saved" : ""));
        return b;
      }),
    ),
  );
  if (n.some((o) => o.at))
    D.append(
      el("button", {
        textContent: "Stand still",
        onclick() {
          for (const o of n) delete o.at;
          commit();
          panel();
          say("It does not move any more.");
        },
      }),
    );
}
// how many of the triangles to keep, in %; kept while the page is open
let keepTri = 50;
function simpleUI(F, N) {
  const n = N.filter((o) => o.type == "mesh"),
    count = () => n.reduce((s, o) => s + MESH[o.mesh].n, 0);
  if (!n.length || count() < 50) return;
  const D = sec(F, "Simplify");
  D.append(el("p", { textContent: `${count().toLocaleString("en")} triangles now. Fewer make the file smaller and the view faster.` }));
  slider(D, "Keep, in %", 1, 95, 1, () => keepTri, (v) => (keepTri = cl(v, 1, 95)));
  D.append(
    el("button", {
      textContent: "Simplify",
      async onclick() {
        if (busy) return;
        say("Working …");
        await new Promise((r) => setTimeout(r, 30));
        const old = count(),
          now = simplify(n, keepTri / 100);
        commit();
        panel();
        touch();
        say(
          `${now.toLocaleString("en")} triangles instead of ${old.toLocaleString("en")}.` +
            (now > (old * keepTri) / 100 + 9 * n.length ? " Fewer would tear it apart." : "") +
            " Undo brings them back.",
        );
      },
    }),
  );
}
function alignUI(F, n) {
  const a = units(n);
  if (a.length < 2) return;
  F.append(
    el("button", { textContent: "Cut the first with the others", onclick: cutSelected }),
    el("p", { textContent: "Makes a hole in the shape you selected first, where the others are. They disappear." }),
  );
  pick(F, "Line up", { "": "Choose …", ...EDGE }, () => "", (v) => {
    if (!v) return;
    const [k, e] = v.split(",").map(Number),
      at = (u) => {
        const [lo, hi] = bnds(u);
        return lo[k] + (hi[k] - lo[k]) * e;
      },
      // the shape that was selected first stays
      to = at(a.find((u) => u.includes(cur())) || a[0]);
    for (const u of a) {
      const d = [0, 0, 0];
      d[k] = to - at(u);
      move(u, ...d);
    }
    say(EDGE[v] + " are lined up.");
  });
}
function bendUI(F, o) {
  if (o.type == "fx") return;
  if (!canBend(o))
    return F.append(
      el("p", {
        textContent:
          "Models with more than " + MAX_BEND.toLocaleString("en") + " triangles cannot be bent or twisted.",
      }),
    );
  slider(F, "Bend", -180, 180, 1, () => o.curve || 0, (v) => (o.curve = cl(v, -360, 360)));
  slider(F, "Twist", -360, 360, 1, () => o.twist || 0, (v) => (o.twist = cl(v, -1080, 1080)));
}
// the drawing of half an outline, which is spun around the line in the middle
function turnUI(F, o) {
  F.append(h2("Turned shape"));
  const t = (o.turn ||= TURN()),
    NS = "http://www.w3.org/2000/svg",
    put = (tag, at, to) => {
      const e = document.createElementNS(NS, tag);
      for (const k in at) e.setAttribute(k, at[k]);
      to.append(e);
      return e;
    };
  pick(F, "Start from", { "": "Choose …", ...Object.fromEntries(Object.entries(OUTLINES).map(([k, q]) => [k, q.n])) }, () => "", (k) => {
    if (!k) return;
    o.turn = TURN(k);
    const h = o.s[0] * OUTLINES[k].h;
    o.p[1] += h - o.s[1]; // the bottom stays
    o.s[1] = h;
  });
  const svg = document.createElementNS(NS, "svg"),
    draw = el("div", { className: "turn" }),
    remove = el("button", { textContent: "Remove point" });
  svg.setAttribute("viewBox", "-1.35 -1.35 2.7 2.7");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Outline. Arrow keys move a point, Delete removes it.");
  put("path", { d: "M0-1.35V1.35", class: "mid" }, svg);
  const other = put("polyline", { class: "other" }, svg),
    line = put("polyline", {}, svg),
    dots = put("g", {}, svg);
  let on = -1,
    held = false;
  const show = () => {
    const a = outline(t);
    line.setAttribute("points", a.map(([r, y]) => r + "," + -y).join(" "));
    other.setAttribute("points", a.map(([r, y]) => -r + "," + -y).join(" "));
    while (dots.children.length > t.p.length) dots.lastChild.remove();
    while (dots.children.length < t.p.length) put("circle", { r: 0.065, tabindex: 0, role: "button" }, dots);
    t.p.forEach(([r, y], i) => {
      const c = dots.children[i];
      c.setAttribute("cx", r);
      c.setAttribute("cy", -y);
      c.setAttribute("aria-label", `Point ${i + 1} of ${t.p.length}: ${r.toFixed(2)} out, ${y.toFixed(2)} up`);
      c.classList.toggle("on", i == on);
    });
    remove.disabled = on < 0 || t.p.length < 3;
  };
  // after a change: fill the box again, so the size is still right
  const done = () => {
    fitTurn(o);
    show();
    change();
    F.sync?.();
  };
  const place = (i, r, y) => (t.p[i] = [cl(r, 0, 1.3), cl(y, -1.3, 1.3)]);
  const drop = () => {
    if (on < 0 || t.p.length < 3) return;
    t.p.splice(on, 1);
    on = Math.min(on, t.p.length - 1);
    done();
    dots.children[on].focus();
  };
  const at = (e) => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [Math.max(q.x, 0), -q.y];
  };
  svg.onpointerdown = (e) => {
    if (e.button || held) return;
    const [r, y] = at(e),
      far = t.p.map((q) => Math.hypot(q[0] - r, q[1] - y)),
      near = Math.min(...far);
    if (near < 0.13) on = far.indexOf(near);
    else {
      if (t.p.length >= MAX_LINE) return say("An outline can have at most " + MAX_LINE + " points.");
      // a new point goes into the piece of the outline that is nearest
      const cost = t.p.map((b, i) => {
          const a = t.p[i - 1];
          if (!a) return 1e9;
          const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
            k = cl(((r - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l, 0, 1);
          return Math.hypot(a[0] + (b[0] - a[0]) * k - r, a[1] + (b[1] - a[1]) * k - y);
        }),
        best = Math.min(...cost);
      on = cost.indexOf(best);
      // or before the first or after the last one
      if (far[0] <= best) on = 0;
      else if (far.at(-1) <= best) on = t.p.length;
      t.p.splice(on, 0, [0, 0]);
      place(on, r, y);
    }
    held = true;
    svg.setPointerCapture(e.pointerId);
    show();
    dots.children[on].focus();
    e.preventDefault();
    touch();
  };
  svg.onpointermove = (e) => {
    if (!held) return;
    place(on, ...at(e));
    show();
    touch();
  };
  svg.onlostpointercapture = () => {
    if (!held) return;
    held = false;
    done();
  };
  dots.addEventListener("focusin", (e) => {
    on = [...dots.children].indexOf(e.target);
    show();
  });
  svg.onkeydown = (e) => {
    on = [...dots.children].indexOf(e.target);
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (on < 0 || held || (!s && e.key != "Delete" && e.key != "Backspace")) return;
    // these keys would move or delete the whole shape
    e.preventDefault();
    e.stopPropagation();
    if (!s) return drop();
    const k = e.shiftKey ? 0.1 : 0.02;
    place(on, t.p[on][0] + s[0] * k, t.p[on][1] + s[1] * k);
    done();
  };
  remove.onclick = drop;
  draw.append(svg);
  F.append(
    el("p", { textContent: "Drag the points. Press beside the line to add one." }),
    draw,
    remove,
  );
  check(F, "Soft curves", () => t.smooth, (v) => {
    t.smooth = v;
    show();
  });
  show();
}
function landUI(F, o) {
  F.append(h2("Terrain"));
  o.land ||= LAND();
  slider(F, "Hills", 0.5, 8, 0.1, () => o.land.n, (v) => (o.land.n = cl(v, 0.5, 12)));
  slider(F, "Variation", 1, 50, 1, () => o.land.v, (v) => (o.land.v = Math.round(cl(v, 1, 999))));
}
function onTop(F, n) {
  pickShape(F, "Place on", n, (A) => {
    const B = bnds(n);
    move(
      n,
      (A[0][0] + A[1][0] - B[0][0] - B[1][0]) / 2,
      A[1][1] - B[0][1],
      (A[0][2] + A[1][2] - B[0][2] - B[1][2]) / 2,
    );
  });
}
const move = (n, x, y, z) => {
  for (const o of n) {
    o.p[0] += x;
    o.p[1] += y;
    o.p[2] += z;
  }
};
function groupUI(F, n) {
  const B = () => bnds(n),
    mid = (i) => {
      const b = B();
      return (b[0][i] + b[1][i]) / 2;
    };
  F.append(h2("Position"));
  slider(
    F,
    "Sideways",
    -12,
    12,
    0.05,
    () => mid(0),
    (v) => move(n, v - mid(0), 0, 0),
  );
  slider(
    F,
    "Bottom",
    -2,
    10,
    0.05,
    () => B()[0][1],
    (v) => move(n, 0, v - B()[0][1], 0),
  );
  slider(
    F,
    "Depth",
    -8,
    20,
    0.05,
    () => mid(2),
    (v) => move(n, 0, 0, v - mid(2)),
  );
  onTop(F, n);
  poseUI(F, n);
  alignUI(F, n);
  F.append(h2("Size"));
  slider(
    F,
    "All",
    0.1,
    12,
    0.05,
    () => Math.max(...[0, 1, 2].map((i) => B()[1][i] - B()[0][i])),
    (v) => {
      const b = B(),
        f = v / Math.max(...[0, 1, 2].map((i) => b[1][i] - b[0][i])),
        c = [(b[0][0] + b[1][0]) / 2, b[0][1], (b[0][2] + b[1][2]) / 2];
      for (const o of n) {
        o.p = o.p.map((q, i) => c[i] + (q - c[i]) * f);
        o.s = o.s.map((q) => q * f);
      }
    },
  );
  slider(
    F,
    "Height",
    0.2,
    12,
    0.05,
    () => B()[1][1] - B()[0][1],
    (v) => {
      const b = B(),
        h = n.map((o) => {
          const q = bnd(o);
          return q[1][1] - q[0][1];
        }),
        m = Math.max(...h),
        T = n.filter((o, i) => h[i] > m - 1e-3 && !o.rx && !o.rz),
        d = Math.max(v - (b[1][1] - b[0][1]), 0.05 - m);
      if (!T.length || n.some((o) => o.mesh) || m < (b[1][1] - b[0][1]) * 0.4) {
        const f = v / (b[1][1] - b[0][1]);
        for (const o of n) {
          o.p[1] = b[0][1] + (o.p[1] - b[0][1]) * f;
          o.s[1] *= f;
        }
        return;
      }
      const top = T[0].p[1];
      for (const o of n) {
        if (T.includes(o)) {
          o.s[1] += d / 2;
          o.p[1] += d / 2;
        } else if (o.p[1] > top) o.p[1] += d;
      }
    },
  );
  const wid = (l, i) =>
    slider(
      F,
      l,
      0.1,
      12,
      0.05,
      () => B()[1][i] - B()[0][i],
      (v) => {
        const b = B(),
          c = (b[0][i] + b[1][i]) / 2,
          f = v / (b[1][i] - b[0][i]);
        for (const o of n) {
          o.p[i] = c + (o.p[i] - c) * f;
          const q = o.ry % 180 && !(o.ry % 90) ? 2 - i : i;
          o.s[q] = Math.max(0.01, o.s[q] * f);
        }
      },
    );
  if (
    n.every((o) => o.type != "cyl" && o.type != "cone") ||
    PARTS[n[0].gn]?.wide
  ) {
    wid("Width", 0);
    wid("Length", 2);
  } else
    slider(
      F,
      "Width",
      0.1,
      12,
      0.05,
      () => B()[1][0] - B()[0][0],
      (v) => {
        const b = B(),
          x = (b[0][0] + b[1][0]) / 2,
          z = (b[0][2] + b[1][2]) / 2,
          f = v / (b[1][0] - b[0][0]);
        for (const o of n) {
          o.p[0] = x + (o.p[0] - x) * f;
          o.p[2] = z + (o.p[2] - z) * f;
          o.s[0] *= f;
          o.s[2] *= f;
        }
      },
    );
  F.append(h2("Angle"));
  aimUI(F, n);
  // each one turns the whole group from where it is now
  [["Turn (Y)", 1], ["Tilt (X)", 0], ["Roll (Z)", 2]].forEach(([l, k]) => {
    let a0 = 0;
    slider(F, l, -180, 180, 1, () => a0, (v) => {
      spinBy(n, pivot(n), k, v - a0);
      a0 = v;
    });
  });
  scatterUI(F, n);
  mirrorUI(F, n);
  arrangeUI(F, n);
  simpleUI(F, n);
  moveUI(F, n);
  F.append(
    h2("Parts"),
    el(
      "div",
      { className: "row" },
      ...n.map((o, i) =>
        el("button", {
          textContent: i + 1 + ". " + nameOf(o),
          onclick() {
            sel = o.id;
            ms.clear();
            solo = true;
            panel();
            overlay();
            say(
              nameOf(o) +
                " selected on its own. Changes only affect this part.",
            );
          },
        }),
      ),
    ),
  );
}
function effectUI(F, f) {
  F.append(h2("Effect"));
  if (f.k == "own") {
    const names = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.n])),
      part = (l, k, a) => slider(F, l, a, 1, 0.05, () => f[k], (v) => (f[k] = cl(v, a, 1)));
    pick(F, "Movement", names(MOVES), () => f.m, (v) => (f.m = v));
    pick(F, "Dots", names(DOTS), () => f.d, (v) => (f.d = v));
    part("Spread", "w", 0);
    part("Tail", "t", 0);
    part("Fall", "g", -1);
  }
  const s = (l, k, a, b, st) =>
    slider(
      F,
      l,
      a,
      b,
      st,
      () => f[k],
      (v) => (f[k] = k == "v" ? Math.round(cl(v, 1, 999)) : cl(v, 0.1, 4)),
    );
  color(
    F,
    "Color",
    () => f.a,
    (v) => (f.a = v),
  );
  color(
    F,
    "Color 2",
    () => f.b,
    (v) => (f.b = v),
  );
  s("Amount", "n", 0.1, 3, 0.05);
  s("Dot size", "r", 0.2, 3, 0.05);
  s("Strength", "s", 0.1, 3, 0.05);
  s("Variation", "v", 1, 50, 1);
}
// a name and a button that keeps the effects N under My effects
function keepUI(F, N) {
  const n = el("input", {
    type: "text",
    id: "keepn",
    maxLength: 30,
    value: (N.length > 1 && N[0].gn) || nameOf(N[0]),
  });
  F.append(
    h2("Use it again"),
    el("div", { className: "f w" }, el("label", { htmlFor: "keepn", textContent: "Name" }), n),
    el("button", { textContent: "Save to My effects", onclick: () => keepFx(n.value.trim(), N) }),
  );
}
// The light of a group is shared by its glowing parts, or by all if none glow.
function lightUI(h, N) {
  slider(
    h,
    "Light",
    0,
    4,
    0.05,
    () => N.reduce((s, o) => s + (o.light || 0), 0),
    (v) => {
      const solid = N.filter((o) => o.type != "fx"),
        on = [solid.filter((o) => o.mat.glow), solid, N]
          .find((a) => a.length)
          .slice(0, LAMPS);
      for (const o of N) o.light = on.includes(o) ? Math.max(v, 0) / on.length : 0;
    },
  );
  slider(h, "Light reach", 2, 60, 1, () => N[0].reach || REACH, (v) => {
    for (const o of N) o.reach = cl(v, 1, 200);
  });
  check(h, "Light has its own color", () => !!N[0].lc, (v) => {
    for (const o of N)
      if (v) o.lc = "#ffffff";
      else delete o.lc;
    panel();
  });
  if (N[0].lc)
    color(h, "Light color", () => N[0].lc, (v) => {
      for (const o of N) o.lc = v;
    });
}
// saved cameras: a name, a button to go there and one to delete
function viewsUI(D) {
  const done = () => {
    commit();
    panel();
  };
  D.append(h2("Saved cameras"));
  S.cams.forEach((v, i) => {
    const n = el("input", { type: "text", value: v.n, maxLength: 30 });
    n.setAttribute("aria-label", "Name of camera " + (i + 1));
    n.oninput = () => {
      v.n = n.value;
      later();
    };
    const go = el("button", {
        textContent: "Show",
        onclick() {
          if (busy) return;
          const { n, ...c } = copy(v);
          S.cam = c;
          // shapes that move go to their place at this camera
          S.o = shapesAt(S.o, i, S.cams.length);
          done();
          touch();
          say(n + " is the camera now.");
        },
      }),
      del = el("button", {
        textContent: "Delete",
        onclick() {
          S.cams.splice(i, 1);
          for (const o of S.o)
            if (o.at) {
              o.at = Object.fromEntries(Object.entries(o.at).flatMap(([k, q]) => (+k == i ? [] : [[+k > i ? k - 1 : k, q]])));
              if (!Object.keys(o.at).length) delete o.at;
            }
          done();
          say(v.n + " deleted. Undo brings it back.");
        },
      });
    go.setAttribute("aria-label", "Show " + v.n);
    del.setAttribute("aria-label", "Delete " + v.n);
    D.append(el("div", { className: "row view" }, n, go, del));
  });
  D.append(
    el("button", {
      textContent: "Save this camera",
      disabled: S.cams.length >= MAX_CAMS,
      onclick() {
        const n = "Camera " + (S.cams.length + 1);
        S.cams.push({ n, ...copy(S.cam) });
        done();
        say(n + " saved. You can give it a name of your own.");
      },
    }),
    h2("Camera flight"),
  );
  if (S.cams.length < 2)
    return D.append(
      el("p", { textContent: "Save two cameras or more to make a video that flies from one to the next." }),
    );
  pick(
    D,
    "Time between cameras",
    OPT.leg,
    () => OUT.leg,
    (v) => {
      OUT.leg = +v;
      store();
    },
    true,
  );
  pick(
    D,
    "Motion blur",
    OPT.move,
    () => OUT.move,
    (v) => {
      OUT.move = +v;
      store();
    },
    true,
  );
  D.append(
    el(
      "div",
      { className: "row" },
      el("button", { textContent: "Preview flight", onclick: playFlight }),
      el("button", {
        textContent: "Make video",
        onclick() {
          if (!busy) askRender(true);
        },
      }),
    ),
  );
}
// `own` is true if a selected model has a texture of its own
function materialUI(T, M, al, own) {
  const { own: name, ...opt } = TX;
  pick(
    T,
    "Pattern",
    own ? { ...opt, own: name } : opt,
    () => M.tex,
    al((M, v) => (M.tex = v)),
  );
  if (M.tex == "image" && !M.src)
    T.append(
      el("p", { textContent: "Choose an image below to fill the shape." }),
    );
  color(
    T,
    "Color",
    () => M.a,
    al((M, v) => (M.a = v)),
  );
  if (!ONE_COLOR.includes(M.tex))
    color(
      T,
      "Color 2",
      () => M.b,
      al((M, v) => (M.b = v)),
    );
  if ((M.tex != "plain" && M.tex != "own") || (M.bump || "none") != "none")
    slider(
      T,
      "Density",
      0.2,
      5,
      0.05,
      () => M.k,
      al((M, v) => (M.k = v)),
    );
  slider(
    T,
    "Reflection",
    0,
    1,
    0.01,
    () => M.refl,
    al((M, v) => (M.refl = cl(v, 0, 1))),
  );
  slider(
    T,
    "Transparency",
    0,
    0.98,
    0.01,
    () => M.glass,
    al((M, v) => (M.glass = cl(v, 0, 1))),
  );
  slider(
    T,
    "Gloss",
    0,
    1.2,
    0.05,
    () => M.gloss,
    al((M, v) => (M.gloss = cl(v, 0, 2))),
  );
  slider(
    T,
    "Glow",
    0,
    1,
    0.05,
    () => M.glow || 0,
    al((M, v) => (M.glow = cl(v, 0, 1))),
  );
  // used less often
  const D = sec(T, "Surface", "More surface settings");
  slider(
    D,
    "Blurry reflection",
    0,
    1,
    0.01,
    () => M.blur || 0,
    al((M, v) => (M.blur = cl(v, 0, 1))),
  );
  pick(
    D,
    "Bump",
    BUMPS,
    () => M.bump || "none",
    al((M, v) => (M.bump = v)),
  );
  if (BUMPS[M.bump] && M.bump != "none")
    slider(
      D,
      "Bump height",
      0,
      1,
      0.01,
      () => M.rise ?? 0.5,
      al((M, v) => (M.rise = cl(v, 0, 1))),
    );
  slider(
    D,
    "Bend light",
    1,
    2.5,
    0.01,
    () => M.bend || BEND,
    al((M, v) => (M.bend = cl(v, 1, 3))),
  );
  slider(
    D,
    "Neon flicker",
    0,
    1,
    0.05,
    () => M.flick || 0,
    al((M, v) => (M.flick = cl(v, 0, 1))),
  );
}
function panel() {
  fid = 0;
  list();
  const o = cur(),
    F = $("ff"),
    T = $("ft"),
    w = S.w,
    Q = $("fw"),
    X = $("fo"),
    Y = $("fr"),
    Z = $("fs");
  for (const e of [F, T, Q, X, Y, Z]) e.replaceChildren();
  const N = selO();
  for (const e of [F, T, Q, X]) {
    e.sy = [];
    e.sync = null;
  }
  $("selh").textContent = !N.length
    ? "Nothing selected"
    : units(N).length > 1
      ? N.length + " parts selected"
      : N.length > 1
        ? N[0].gn || "Group"
        : nameOf(N[0]);
  $("flay").replaceChildren();
  layerUI($("flay"), N);
  if (N.length > 1) groupUI(F, N);
  if (N.length && N.every((q) => q.type == "fx"))
    F.append(
      el("button", {
        textContent: "Place in the picture",
        style: "margin-top:12px",
        onclick() {
          if (busy) return;
          startPlace(N, false);
          say(PLACE);
        },
      }),
    );
  if (N.length > 1 && N.every((q) => q.type == "fx")) keepUI(F, N);
  const solid = N.find((q) => q.type != "fx");
  if (o) {
    if (N.length == 1) {
      const lo = () => bnd(o)[0][1];
      if (o.g && solo)
        F.append(
          el("button", {
            textContent: "Back to the whole " + (o.gn || "group").toLowerCase(),
            style: "margin-top:12px",
            onclick() {
              solo = false;
              panel();
              overlay();
              say0();
            },
          }),
        );
      if (o.type == "fx") {
        effectUI(F, o.fx);
        lightUI(F, N);
        keepUI(F, N);
      }
      if (o.type == "land") landUI(F, o);
      if (o.type == "turn") turnUI(F, o);
      if (o.type == "tube" || o.type == "rbox") {
        F.append(h2(TY[o.type]));
        slider(F, o.type == "tube" ? "Wall" : "Rounding", 0.02, 1, 0.01, () => o.edge ?? EDGE_W, (v) => (o.edge = cl(v, 0.02, 1)));
      }
      F.append(h2("Position"));
      slider(
        F,
        "Sideways",
        -12,
        12,
        0.05,
        () => o.p[0],
        (v) => (o.p[0] = v),
      );
      slider(F, "Bottom", -2, 10, 0.05, lo, (v) => (o.p[1] += v - lo()));
      slider(
        F,
        "Depth",
        -8,
        20,
        0.05,
        () => o.p[2],
        (v) => (o.p[2] = v),
      );
      onTop(F, N);
      poseUI(F, N);
      F.append(h2("Size"));
      ["Width", "Height", "Length"].forEach((n, i) =>
        slider(
          F,
          n,
          0.05,
          12,
          0.05,
          () => o.s[i] * 2,
          (v) => {
            const b = lo(),
              rd =
                ["sphere", "cyl", "cone", "torus"].includes(o.type) &&
                Math.abs(o.s[0] - o.s[2]) < 1e-6 &&
                round;
            v = Math.max(v, 0.02) / 2;
            if (rd && (i != 1 || o.type == "sphere")) {
              o.s[0] = o.s[2] = v;
              if (o.type == "sphere") o.s[1] = v;
            } else if (lock) {
              const f = v / o.s[i];
              o.s = o.s.map((q) => q * f);
            } else o.s[i] = v;
            o.p[1] += b - lo();
          },
        ),
      );
      if (["sphere", "cyl", "cone", "torus"].includes(o.type))
        check(
          F,
          "Keep the shape round",
          () => round,
          (v) => (round = v),
        );
      check(
        F,
        "Lock proportions",
        () => lock,
        (v) => (lock = v),
      );
      F.append(h2("Angle"));
      aimUI(F, N);
      slider(
        F,
        "Turn (Y)",
        -180,
        180,
        1,
        () => o.ry,
        (v) => (o.ry = cl(v, -360, 360)),
      );
      slider(
        F,
        "Tilt (X)",
        -180,
        180,
        1,
        () => o.rx,
        (v) => (o.rx = cl(v, -360, 360)),
      );
      slider(
        F,
        "Roll (Z)",
        -180,
        180,
        1,
        () => o.rz,
        (v) => (o.rz = cl(v, -360, 360)),
      );
      bendUI(F, o);
      scatterUI(F, N);
      mirrorUI(F, N);
      arrangeUI(F, N);
      simpleUI(F, N);
      moveUI(F, N);
    }
    const M = (solid || o).mat,
      al = (f) => (v) => {
        for (const q of N) f(q.mat, v);
      };
    if (!solid)
      T.append(
        el("p", {
          textContent: "Effects have their own colors in the Shape tab.",
        }),
      );
    else materialUI(T, M, al, N.some((q) => q.mesh && MESH[q.mesh].pic));
    if (solid || N.length > 1) {
      const L = sec(T, "Light", "Light from this shape");
      L.open ||= N.some((q) => q.light > 0);
      lightUI(L, N);
      if (solid)
        check(
          L,
          "Invisible in the render",
          () => !!solid.unseen,
          (v) => {
            for (const q of N)
              if (v) q.unseen = true;
              else delete q.unseen;
            if (v && !N.some((q) => q.light > 0)) say("Raise Light too. Only shapes that shine can be invisible.");
          },
        );
    }
    if (solid) {
      check(
        T,
        "No haze on this shape",
        () => !!solid.clear,
        (v) => {
          for (const q of N)
            if (v) q.clear = true;
            else delete q.clear;
        },
      );
      pickShape(T, "Copy surface from", N, (B, name, a) => {
        const from = a.find((q) => q.type != "fx");
        if (!from) return say("Effects have no surface to copy.");
        wear(from.mat);
        say("Surface copied from " + name + ".");
      });
    }
  } else {
    F.append(
      el("p", {
        textContent: "Click a shape in the picture, or in the list under Layers, to edit it.",
      }),
    );
    T.append(none());
  }
  const names = Object.fromEntries(
    Object.entries(SKIES).map(([k, v]) => [k, v.n]),
  );
  check(
    Q,
    "Reflections",
    () => w.refl,
    (v) => (w.refl = v),
  );
  check(
    Q,
    "Shadows",
    () => w.shad,
    (v) => (w.shad = v),
  );
  slider(
    Q,
    "Soft shadows",
    0,
    1,
    0.05,
    () => w.soft,
    (v) => (w.soft = cl(v, 0, 1)),
  );
  slider(
    Q,
    "Haze",
    0,
    3,
    0.05,
    () => w.haze,
    (v) => (w.haze = cl(v, 0, 3)),
  );
  slider(Q, "Light rays", 0, 1, 0.05, () => w.rays, (v) => (w.rays = cl(v, 0, 1)));
  let D = sec(Q, "Sky", "Sky, clouds and mountains");
  pick(
    D,
    "Type",
    names,
    () => w.sky,
    (v) => {
      // starts with the colors of the sky that was there
      if (v == "own" && w.sky != "own") {
        const { r, sun } = SKIES[w.sky],
          at = (h) => r.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1],
          p = Math.max(...sun);
        Object.assign(w, { top: at(1), mid: at(0.25), low: at(0), sunp: p });
        w.sunc = "#" + sun.map((c) => Math.round((c / p) * 255).toString(16).padStart(2, "0")).join("");
      }
      w.sky = v;
    },
  );
  if (w.sky == "own") {
    for (const [k, l] of Object.entries({ top: "Top", mid: "Middle", low: "Horizon", sunc: "Sunlight" }))
      color(D, l, () => w[k], (v) => (w[k] = v));
    slider(D, "Sun strength", 0, 3, 0.05, () => w.sunp, (v) => (w.sunp = cl(v, 0, 3)));
  }
  slider(
    D,
    "Clouds",
    0,
    1,
    0.05,
    () => w.clouds,
    (v) => (w.clouds = v),
  );
  slider(
    D,
    "Mountains",
    0,
    1.5,
    0.05,
    () => w.mount,
    (v) => (w.mount = v),
  );
  check(
    D,
    "Stars",
    () => w.stars,
    (v) => (w.stars = v),
  );
  D = sec(Q, "Planet");
  slider(
    D,
    "Size",
    0,
    0.5,
    0.01,
    () => w.planet,
    (v) => (w.planet = cl(v, 0, 0.6)),
  );
  slider(
    D,
    "Direction",
    -180,
    180,
    1,
    () => w.paz,
    (v) => (w.paz = cl(v, -360, 360)),
  );
  slider(
    D,
    "Height",
    0,
    60,
    1,
    () => w.palt,
    (v) => (w.palt = v),
  );
  color(
    D,
    "Color",
    () => w.pcol,
    (v) => (w.pcol = v),
  );
  D = sec(Q, "Sun");
  slider(
    D,
    "Direction",
    -180,
    180,
    1,
    () => w.saz,
    (v) => (w.saz = cl(v, -360, 360)),
  );
  slider(
    D,
    "Height",
    3,
    88,
    1,
    () => w.salt,
    (v) => (w.salt = v),
  );
  D = sec(Q, "Floor");
  pick(
    D,
    "Type",
    FL,
    () => w.floor,
    (v) => Object.assign(w, { floor: v }, FLOOR0[v]),
  );
  if (w.floor == "clear") slider(D, "Depth of water", 0.3, 8, 0.1, () => w.deep, (v) => (w.deep = cl(v, 0.1, 20)));
  color(
    D,
    "Color",
    () => w.fa,
    (v) => (w.fa = v),
  );
  color(
    D,
    "Color 2",
    () => w.fb,
    (v) => (w.fb = v),
  );
  slider(
    D,
    "Reflection",
    0,
    1,
    0.01,
    () => w.frefl,
    (v) => (w.frefl = cl(v, 0, 1)),
  );
  slider(
    D,
    "Tile size",
    0.3,
    4,
    0.05,
    () => w.ft,
    (v) => (w.ft = v),
  );
  D = sec(Q, "Camera");
  slider(
    D,
    "Lens",
    0.4,
    2,
    0.05,
    () => S.cam.fov,
    (v) => (S.cam.fov = cl(v, 0.2, 3)),
  );
  slider(
    D,
    "Aim height",
    0,
    6,
    0.05,
    () => S.cam.t[1],
    (v) => (S.cam.t[1] = v),
  );
  slider(
    D,
    "Background blur",
    0,
    1,
    0.01,
    () => S.cam.lens || 0,
    (v) => (S.cam.lens = cl(v, 0, 1)),
  );
  slider(
    D,
    "Focus distance",
    0.5,
    50,
    0.1,
    () => S.cam.focus || S.cam.dist,
    (v) => (S.cam.focus = cl(v, 0.5, 200)),
  );
  D.append(
    el("button", {
      textContent: "Focus on selected shape",
      onclick() {
        const n = selO();
        if (busy) return;
        if (!n.length) return say("Select a shape first.");
        const B = bnds(n),
          c = cam(S.cam, 1),
          d = c.e.reduce((s, v, i) => s + ((B[0][i] + B[1][i]) / 2 - v) * c.f[i], 0);
        if (d < 0.5) return say("That shape is behind the camera or too close.");
        S.cam.focus = d;
        S.cam.lens ||= 0.5;
        panel();
        change();
        say("The camera is focused on the selected shape.");
      },
    }),
  );
  viewsUI(D);
  const n = el("input", {
    type: "text",
    id: "nm",
    value: S.name,
    maxLength: 60,
  });
  n.oninput = () => {
    S.name = n.value;
    later();
  };
  X.append(
    el(
      "div",
      { className: "f w" },
      el("label", { htmlFor: "nm", textContent: "Name" }),
      n,
    ),
  );
  // Picture settings, in the window that Render opens. Only the shape shows in the
  // preview, so changing the others keeps a finished picture on the screen.
  const out = (h, l, k, opt = OPT[k], keep = true) =>
    pick(
      h,
      l,
      opt,
      () => OUT[k],
      (v) => {
        OUT[k] = typeof OUT[k] == "number" ? +v : v;
        fit();
        store();
      },
      keep,
    );
  Y.append(h2("Picture"));
  out(Y, "Shape", "size", OPT.size, false);
  const px = {};
  for (const k in OPT.scale)
    px[k] =
      OPT.scale[k] +
      ", " +
      wh()
        .map((v) => v * k)
        .join(" × ");
  out(Y, "Size", "scale", px);
  Y.append(h2("Style"));
  out(Y, "Background", "back");
  pick(
    Y,
    "Detail",
    { 1: "Sharp", "": "Chunky pixels" },
    () => (OUT.sharp ? "1" : ""),
    (v) => {
      OUT.sharp = !!v;
      store();
    },
    true,
  );
  out(Y, "Colors", "cols");
  out(Y, "Look", "look");
  out(Y, "Bloom", "bloom");
  out(Y, "Lens flare", "flare");
  out(Y, "Star glints", "glint");
  out(Y, "Retro filter", "retro");
  out(Z, "File type", "type");
  D = sec(Y, "Quality", "More render settings");
  out(D, "Speed", "smart");
  out(D, "Smooth edges", "aa");
  out(D, "Reflections", "deep");
  out(D, "Dithering", "dither");
  ui();
}
function ui() {
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => b.setAttribute("aria-selected", b.dataset.t == tab));
  document
    .querySelectorAll("[data-p]")
    .forEach((p) => (p.hidden = p.dataset.p != tab));
  $("undo").disabled = !un.length || busy;
  $("redo").disabled = !re.length || busy;
  $("render").textContent = busy ? "Stop" : "Render";
  $("done").hidden = !shown;
  $("savepng").textContent = pic instanceof Blob ? "Save video" : "Save image";
  $("fs").hidden = pic instanceof Blob || !!pic?.bare;
  // the finished picture gets its own buttons instead of the editing ones
  for (const i of ["vb", "bar", "add"]) $(i).hidden = busy || shown || !!part;
  for (const i of ["dup", "del", "drop"]) $(i).disabled = !sel;
  const n = selO(),
    g = n.length > 1 && n[0].g && n.every((o) => o.g == n[0].g);
  $("group").textContent = g ? "Ungroup" : "Group";
  $("group").disabled = n.length < 2;
  onlyB.hidden = layout == "p";
  $("hide").disabled = !n.length;
  $("multi").setAttribute("aria-pressed", multi);
  document
    .querySelectorAll("#vb [data-l]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.l == layout));
}
function select(i, add) {
  if ((multi || add) && i != null && sel != null && !solo) {
    const o = S.o.find((q) => q.id == i),
      was = selO().includes(o),
      k = S.o.filter((q) => q.id == i || (o.g && q.g == o.g)).map((q) => q.id);
    if (was) {
      for (const q of k) ms.delete(q);
      if (k.includes(sel)) {
        sel = [...ms][0] ?? null;
        ms.delete(sel);
      }
    } else ms.add(i);
  } else {
    ms.clear();
    solo = false;
    sel = i;
  }
  panel();
  overlay();
  if (!shown && !busy) say0();
}
const ball = (mat) => [O("sphere", [0, 1, 0], [1, 1, 1], mat)];
// small ray-traced picture for the material, world and scene buttons
function thumb(W, H, w, o, c) {
  const old = K,
    om = MD,
    e = el("canvas", { width: W, height: H }),
    x = e.getContext("2d"),
    im = x.createImageData(W, H);
  K = comp({ w, o });
  MD = 3;
  rows(im, W, H, cam(c, W / H), 0, H, 2);
  x.putImageData(im, 0, 0);
  K = old;
  MD = om;
  return e;
}
// gives the selected shapes a copy of the material M
function wear(M) {
  if (!cur()) return say("Select a shape first.");
  if (selO().every((q) => q.type == "fx"))
    return say("Effects have their own colors in the Shape tab.");
  for (const q of selO()) q.mat = copy(M);
  panel();
  change();
}
function mats() {
  const w = W0({ planet: 0, stars: false, mount: 0.4, ft: 0.8 }),
    c = { yaw: 0, pitch: 8, dist: 3.2, t: [0, 1, 0], fov: 0.68 };
  $("mats").replaceChildren(
    ...Object.entries(MATS).map(([n, M]) => {
      const b = el("button", {}, thumb(56, 56, w, ball(M), c), n);
      b.onclick = () => wear(M);
      return b;
    }),
  );
  $("mymats").replaceChildren(
    ...myMats().map(({ n, m }) => {
      // a picture is not ready to be ray traced yet, so it is shown as it is
      const t = m.tex == "image" && m.src ? el("img", { src: m.src, alt: "" }) : thumb(56, 56, w, ball(m), c);
      return withX(el("button", { onclick: () => wear(m) }, t, n), n, () => {
        if (!confirm("Delete " + n + " from My materials? Your shapes keep theirs.")) return;
        if (storeMats(myMats().filter((q) => q.n != n))) say(n + " deleted from My materials.");
      });
    }),
  );
}
// ---------- my materials ----------
// Kept in the browser like My effects: a list of { n: name, m: material }
const myMats = () =>
  stored("silisium-mat")
    .filter((q) => q?.m)
    .map((q) => ({ n: String(q.n || "Material").slice(0, 30), m: cleanMat(q.m) }));
function storeMats(a) {
  if (!keep("silisium-mat", a, "materials")) return false;
  mats();
  return true;
}
$("matsave").onclick = () => {
  const o = selO().find((q) => q.type != "fx"),
    n = $("matn").value.trim();
  if (!o) return say("Select a shape first.");
  if (!n) {
    $("matn").focus();
    return say("Give the material a name first.");
  }
  const a = myMats(),
    old = a.findIndex((q) => q.n == n);
  if (old >= 0 && !confirm("Replace " + n + " in My materials?")) return;
  a.splice(old < 0 ? a.length : old, 1, { n, m: copy(o.mat) });
  if (!storeMats(a)) return;
  $("matn").value = "";
  say(n + " is saved. Find it under My materials in every scene.");
};
function worlds() {
  const c = { yaw: 0, pitch: 4, dist: 7, t: [0.6, 1.7, 0], fov: 1 };
  $("worlds").replaceChildren(
    ...Object.entries(WORLDS).map(([n, w]) => {
      const b = el("button", {}, thumb(96, 64, W0(w), ball("Chrome"), c), n);
      b.onclick = () => {
        if (busy) return;
        // a new world keeps the reflection, shadow and haze settings
        S.w = Object.assign(W0(w), {
          refl: S.w.refl,
          shad: S.w.shad,
          soft: S.w.soft,
          haze: S.w.haze,
        });
        commit();
        panel();
        touch();
        say(n + " is the new world. Your shapes are unchanged.");
      };
      return b;
    }),
  );
}
async function demos() {
  const wait = [];
  $("demos").replaceChildren(
    ...Object.entries(DEMO).map(([n, make]) => {
      const s = make(),
        pic = el("canvas", { width: 128, height: 96 }),
        b = el("button", {}, pic, n);
      wait.push(() => pic.replaceWith(thumb(128, 96, { ...s.w, soft: 0 }, s.o, s.cam)));
      b.onclick = () => {
        if (busy) return;
        if ($("addto").checked) return addScene(make(), n);
        load(make());
        commit();
        panel();
        touch();
        say(n + " opened. Undo brings back the previous scene.");
      };
      return b;
    }),
  );
  // with a pause after each, so the page can be used while they are drawn
  for (const draw of wait) {
    await new Promise((r) => setTimeout(r, 30));
    draw();
  }
}
