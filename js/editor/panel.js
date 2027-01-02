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
// A slider for setting k of all the objects in a, which shows the first one. `lim` has the
// limits for numbers that are typed, and d is shown if there is no value.
const prop = (h, l, a, k, [min, max, step], lim, d = 0) =>
  slider(h, l, min, max, step, () => a[0][k] ?? d, (v) => {
    for (const o of a) o[k] = lim ? cl(v, ...lim) : v;
  });
// a row with a label in front of e, which must have an id
const field = (h, l, e) => h.append(el("div", { className: "f w" }, el("label", { htmlFor: e.id, textContent: l }), e));
function color(h, l, get, set) {
  const id = "c" + h.id + fid++,
    i = el("input", { type: "color", id, value: get() });
  i.oninput = () => {
    set(i.value);
    change();
  };
  field(h, l, i);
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
  field(h, l, s);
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
      aimSide || FX[n[0].fx?.k]?.aim || n[0].panel || (n[0].spot && "bottom") || (n[0].type == "mesh" || n[0].type == "box" ? "front" : "top");
  pick(F, "Point with", SIDES, side, (v) => (aimSide = v), true);
  pickShape(F, "Aim at", n, (B, name) => {
    const s = side();
    say(
      aimAt(n, n.length > 1 ? midB(bnds(n)) : n[0].p, midB(B), s)
        ? SIDES[s] + " now points at " + name + ". Aim again if you move something."
        : "They have the same center, so there is nothing to point at.",
    );
  });
}
function scatterUI(F, n) {
  if (!FULL) return;
  const D = sec(F, "Scatter");
  D.append(el("p", { textContent: "Spread copies of the selection over something else. They become one object, and you can change the number, size and pattern whenever you like." }));
  pickShape(
    D,
    "Scatter over",
    n,
    (A, name, on) => {
      if (n.some(isScat)) return say("These are copies already. Select what they are copied from instead.");
      if (allIn(n).length > MAX_KIT) return say("That is too much to copy. The limit is " + MAX_KIT + " shapes.");
      const ground = on && solidOn(on);
      if (on && !ground.length) return say("Choose something solid, not an effect.");
      if (!canAdd(1)) return;
      const o = newScat(n, ground);
      toLayer([o]);
      S.o.push(o);
      plainPick();
      sel = o.id;
      say(countOf(o) + " on " + name + ". Change them under Shape. The first one is still where it was.");
      later();
    },
    "The floor",
  );
}
// what copies can stand on among the shapes a
const solidOn = (a) => a.filter((q) => q.type != "fx" && !isScat(q)),
  countOf = (o) => {
    const { n, full } = spread(o);
    return n.toLocaleString("en") + (n == 1 ? " copy" : " copies") + (full ? ", and no room for more" : "");
  };
// the settings of a scatter
function scatUI(F, o) {
  const q = o.scat,
    on = pinned(o),
    p = el("p", { textContent: countOf(o) + "." });
  F.append(h2(nameOf(o)), p);
  F.sy.push(() => (p.textContent = countOf(o) + "."));
  slider(F, "Copies", 1, 1000, 1, () => q.num, (v) => (q.num = Math.round(cl(v, 1, MAX_COPIES))));
  prop(F, "Size", [q], "size", [0.1, 4, 0.05], [0.05, 20]);
  prop(F, "Smaller ones", [q], "vary", [0, 1, 0.05], [0, 1]);
  slider(F, "Pattern", 1, 100, 1, () => q.v, (v) => (q.v = Math.round(cl(v, 1, 999))));
  check(F, "Lean with the slope", () => q.lean, (v) => (q.lean = v));
  F.append(h2("Paint where they stand"));
  brushUI(F, o, "scat");
  F.append(
    el(
      "div",
      { className: "row" },
      el("button", {
        textContent: "Clear all",
        onclick() {
          q.mask = b64(new Uint8Array(MASK_N ** 2));
          settle();
          say("Everything is cleared. Press Let them grow, and paint where they should stand.");
        },
      }),
      el("button", {
        textContent: "Fill all",
        disabled: !q.mask,
        onclick() {
          delete q.mask;
          settle();
          say("They stand everywhere again.");
        },
      }),
    ),
  );
  F.append(h2("Place"));
  if (on) F.append(el("p", { textContent: "They follow what they stand on, also when you change it." }));
  else {
    slider(F, "Sideways", -12, 12, 0.05, () => o.p[0], (v) => (o.p[0] = v));
    slider(F, "Bottom", -2, 10, 0.05, () => o.p[1], (v) => (o.p[1] = v));
    slider(F, "Depth", -8, 20, 0.05, () => o.p[2], (v) => (o.p[2] = v));
    slider(F, "Area width", 1, 60, 0.5, () => o.s[0] * 2, (v) => (o.s[0] = cl(v, 0.5, 100) / 2));
    slider(F, "Area length", 1, 60, 0.5, () => o.s[2] * 2, (v) => (o.s[2] = cl(v, 0.5, 100) / 2));
    prop(F, "Turn (Y)", [o], "ry", [-180, 180, 1], [-360, 360]);
  }
  pickShape(
    F,
    "Move them to",
    [o, ...onOf(o, S.o)],
    (A, name, to) => {
      const g = to && solidOn(to);
      if (to && !g.length) return say("Choose something solid, not an effect.");
      if (!to) {
        const { c, h, ry } = spread(o).area;
        Object.assign(o, { p: [c[0], 0, c[2]], s: h.map((v) => Math.max(v, 0.5)), ry });
      }
      q.on = g ? g.map((t) => t.id) : [];
      say(countOf(o) + " on " + name + ".");
    },
    on && "The floor",
  );
  pickShape(F, "Copy this instead", [o, ...onOf(o, S.o)], (B, name, a) => {
    if (a.some(isScat)) return say("Those are copies already.");
    q.of = kitFrom(a, footOf(B));
    say("They are copies of " + name + " now.");
  });
  F.append(
    el("button", {
      textContent: "Make separate shapes",
      onclick() {
        const L = spread(o);
        if (!FULL && !hasRoom(L.n * q.of.length - 1)) return;
        if (S.o.length - 1 + L.n * q.of.length > MAX_SHAPES)
          return say("That would be " + (L.n * q.of.length).toLocaleString("en") + " shapes, and a scene can hold 1,000. Choose fewer copies first.");
        let g = newG();
        const a = Array.from({ length: L.n }, (_, i) => {
          const k = g++;
          return q.of.map((t) => ({ ...copy(copyAt(L, i, t)), id: nid++, l: o.l, ...(q.of.length > 1 ? { g: k, gn: t.gn || "Copy" } : {}) }));
        }).flat();
        S.o = S.o.flatMap((t) => (t == o ? a : t));
        unpick();
        if (a.length) sel = a[0].id;
        settle();
        say("Now every copy can be moved by itself. Undo makes them one object again.");
      },
    }),
  );
}
// several shapes that flow over in each other as one
function meltButton(F, n) {
  F.append(
    el("button", {
      textContent: "Melt together",
      onclick() {
        if (busy) return;
        const wrong = n.find((o) => !canMelt(o));
        if (wrong) return say((wrong.twist || wrong.curve ? "Bent or twisted shapes" : wrong.type == "mesh" ? "Models" : nameOf(wrong)) + " cannot melt. Choose round and simple shapes, such as balls and cylinders.");
        if (n.length > MAX_MELT) return say("At most " + MAX_MELT + " shapes can melt together.");
        const o = melted([cur(), ...n.filter((q) => q != cur())]),
          at = S.o.indexOf(n[0]),
          { g, gn } = n[0],
          // still in a group if only some of its shapes melt
          rest = g && S.o.some((q) => q.g == g && !n.includes(q));
        o.l = n[0].l;
        if (rest) Object.assign(o, { g, gn });
        S.o.splice(at, 0, o);
        S.o = S.o.filter((q) => !n.includes(q));
        plainPick();
        sel = o.id;
        solo = !!rest;
        settle();
        say("Melted. Change how soft the joints are under Shape. It has the surface of the shape you selected first.");
      },
    }),
    el("p", { textContent: "Balls, cylinders and other simple shapes flow softly over in each other, such as an arm in a shoulder." }),
  );
}
function meltUI(F, o) {
  F.append(h2("Melted shape"));
  slider(F, "Softness", 0, 1, 0.01, () => o.melt.soft, (v) => Object.assign(o.melt, { soft: cl(v, 0, 1), own: true }));
  slider(F, "Detail", 20, 80, 2, () => o.melt.fine, (v) => (o.melt.fine = Math.round(cl(v, 16, 96))));
  F.append(
    el("button", {
      textContent: "Take apart",
      onclick() {
        const a = unmelt(o),
          g = newG();
        if (!hasRoom(a.length - 1)) return;
        for (const q of a) Object.assign(q, { id: nid++, l: o.l, g: o.g || g, gn: o.gn || "Group" });
        S.o = S.o.flatMap((q) => (q == o ? a : q));
        plainPick();
        sel = a[0].id;
        settle();
        say("The shapes are separate again, as a group.");
      },
    }),
  );
}
// puts copies in the scene, one list for each, and selects them; `first` too if it is given
function addCopies(sets, first = []) {
  let g = newG();
  for (const c of sets) {
    const map = {},
      ids = new Map();
    for (const q of c) {
      ids.set(q.id, nid);
      q.id = nid++;
      delete q.at; // or all the copies would meet
      // colors may change, since they do not depend on the place
      if (solo) {
        delete q.g;
        delete q.gn;
      } else if (q.g) q.g = map[q.g] ||= g++;
    }
    remapOn(c, ids);
  }
  const all = sets.flat();
  toLayer(all);
  S.o.push(...all);
  plainPick();
  const n = [...first, ...all];
  sel = n[0].id;
  if (units(n).length > 1) for (const q of n.slice(1)) ms.add(q.id);
  settle();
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
        if (n.some((o) => o.type == "land" || isCopy(o))) return say("Terrain, parts and scattered copies cannot be mirrored.");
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
  if (!FULL) return;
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
  if (!FULL || !n.some((o) => o.at || o.hue)) return;
  F.append(
    el("button", {
      textContent: "Stand still in the animation",
      onclick() {
        for (const o of n) {
          delete o.at;
          delete o.hue;
        }
        commit();
        panel();
        say("It does not move any more.");
      },
    }),
  );
}
// how many of the triangles to keep, in %; kept while the page is open
let keepTri = 50,
  keepLight = true; // and if they get a normal map
function simpleUI(F, N) {
  if (!FULL) return;
  const n = N.filter((o) => o.type == "mesh"),
    count = () => n.reduce((s, o) => s + MESH[o.mesh].n, 0);
  if (!n.length || count() < 50) return;
  const D = sec(F, "Simplify");
  D.append(el("p", { textContent: `${count().toLocaleString("en")} triangles now. Fewer make the file smaller and the view faster.` }));
  slider(D, "Keep, in %", 1, 95, 1, () => keepTri, (v) => (keepTri = cl(v, 1, 95)));
  check(D, "Keep the details in the light", () => keepLight, (v) => (keepLight = v));
  D.append(
    el("p", { textContent: "With this on, a model with 5,000 triangles can look like one with 100,000. The outline still gets simpler." }),
    el("button", {
      textContent: "Simplify",
      async onclick() {
        if (busy) return;
        say("Working …");
        await new Promise((r) => setTimeout(r, 30));
        const old = count(),
          now = simplify(n, keepTri / 100, keepLight);
        settle();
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
  if (FULL) {
    F.append(
      el("button", { textContent: "Cut the first with the others", onclick: cutSelected }),
      el("p", { textContent: "Makes a hole in the shape you selected first, where the others are. They disappear." }),
    );
    meltButton(F, n);
  }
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
  prop(F, "Bend", [o], "curve", [-180, 180, 1], [-360, 360]);
  prop(F, "Twist", [o], "twist", [-360, 360, 1], [-1080, 1080]);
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
  const L = (o.land ||= LAND()),
    renew = () => ({ k: "hills", r: 0.5, ...L }); // terrain from older scenes becomes a new one
  pick(F, "Kind", Object.fromEntries(Object.entries(LANDS).map(([k, q]) => [k, q.n])), () => L.k || "hills", (k) => {
    const low = bnd(o)[0][1],
      auto = o.mat.tex == "ground" || !L.k;
    Object.assign(L, renew(), { k });
    // as tall as this kind is, with the floor where it was
    const h = Math.max((o.s[0] + o.s[2]) / 2, 0.5) * LANDS[k].tall;
    o.p[1] = Math.max(low, o.p[1] - o.s[1]) + h;
    o.s[1] = h;
    if (auto) o.mat = groundMat(k);
    say(LANDS[k].say || LANDS[k].n + ". Change Variation to get another one.");
  });
  prop(F, "Hills", [L], "n", [0.5, 8, 0.1], [0.5, 12]);
  slider(F, "Roughness", 0, 1, 0.01, () => L.r ?? 0.5, (v) => Object.assign(L, renew(), { r: cl(v, 0, 1) }));
  slider(F, "Soft edges", 0, 1, 0.01, () => L.slope || 0, (v) => (L.slope = cl(v, 0, 1)));
  slider(F, "Variation", 1, 50, 1, () => L.v, (v) => (L.v = Math.round(cl(v, 1, 999))));
  check(F, "Automatic grass, rock and snow", () => o.mat.tex == "ground", (v) => {
    o.mat = v ? groundMat(L.k || "hills") : copy(MATS.Leaves);
    panel();
  });
  if (FULL) {
    F.append(h2("Paint the terrain"));
    brushUI(F, o, "land");
  }
  if (L.h)
    F.append(
      el("button", {
        textContent: "Remove the painting",
        onclick() {
          delete L.h;
          settle();
          say("The terrain is as it was before you painted.");
        },
      }),
    );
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
// what can be done with one shape as well as with several
function toolsUI(F, n) {
  scatterUI(F, n);
  mirrorUI(F, n);
  arrangeUI(F, n);
  simpleUI(F, n);
  moveUI(F, n);
  if (!FULL || n.every((o) => o.type == "fx")) return;
  wearUI(F, n);
  const E = sec(F, "Export", "Save for other programs"),
    file = el("input", { type: "text", id: "filen", maxLength: 60, value: (n.length > 1 && n[0].gn) || n[0].n || nameOf(n[0]) });
  field(E, "File name", file);
  for (const k of ["glb", "obj"]) E.append(el("button", { textContent: "Save as " + k.toUpperCase(), onclick: () => busy || saveModel(file.value, n, k) }));
  const D = sec(F, "Keep", "Save to My models"),
    name = el("input", { type: "text", id: "modeln", maxLength: 30, value: (n.length > 1 && n[0].gn) || nameOf(n[0]) });
  field(D, "Name", name);
  D.append(el("button", { textContent: "Save to My models", onclick: () => busy || keepModel(name.value.trim(), n) }));
  if (project) D.append(el("button", { textContent: "Save to the project", onclick: () => busy || (name.value.trim() && addToProject([new File([modelText(name.value.trim(), n)], name.value.trim().replace(/[^\p{L}\p{N} _-]/gu, "") + ".silisium.json")])) }));
}
function groupUI(F, n) {
  const B = () => bnds(n),
    mid = (i) => midB(B())[i],
    size = (i) => {
      const b = B();
      return b[1][i] - b[0][i];
    },
    largest = () => Math.max(...[0, 1, 2].map(size));
  if (IN_APP) whoUI(F, n);
  F.append(h2("Position"));
  slider(F, "Sideways", -12, 12, 0.05, () => mid(0), (v) => move(n, v - mid(0), 0, 0));
  slider(F, "Bottom", -2, 10, 0.05, () => B()[0][1], (v) => move(n, 0, v - B()[0][1], 0));
  slider(F, "Depth", -8, 20, 0.05, () => mid(2), (v) => move(n, 0, 0, v - mid(2)));
  onTop(F, n);
  poseUI(F, n);
  alignUI(F, n);
  F.append(h2("Size"));
  slider(F, "All", 0.1, 12, 0.05, largest, (v) => {
    const c = [mid(0), B()[0][1], mid(2)],
      f = v / largest();
    for (const o of n) {
      o.p = o.p.map((q, i) => c[i] + (q - c[i]) * f);
      o.s = o.s.map((q) => q * f);
    }
  });
  // parts keep their proportions
  if (!n.some(isPart)) {
    slider(F, "Height", 0.2, 12, 0.05, () => size(1), (v) => {
      const low = B()[0][1],
        tall = size(1),
        h = n.map((o) => {
          const q = bnd(o);
          return q[1][1] - q[0][1];
        }),
        m = Math.max(...h),
        T = n.filter((o, i) => h[i] > m - 1e-3 && !o.rx && !o.rz),
        d = Math.max(v - tall, 0.05 - m);
      if (!T.length || n.some((o) => o.mesh) || m < tall * 0.4) {
        const f = v / tall;
        for (const o of n) {
          o.p[1] = low + (o.p[1] - low) * f;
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
    });
    const wid = (l, i) =>
      slider(F, l, 0.1, 12, 0.05, () => size(i), (v) => {
        const c = mid(i),
          f = v / size(i);
        for (const o of n) {
          o.p[i] = c + (o.p[i] - c) * f;
          const q = o.ry % 180 && !(o.ry % 90) ? 2 - i : i;
          o.s[q] = Math.max(0.01, o.s[q] * f);
        }
      });
    if (n.every((o) => o.type != "cyl" && o.type != "cone") || PARTS[n[0].gn]?.wide) {
      wid("Width", 0);
      wid("Length", 2);
    } else
      slider(F, "Width", 0.1, 12, 0.05, () => size(0), (v) => {
        const x = mid(0),
          z = mid(2),
          f = v / size(0);
        for (const o of n) {
          o.p[0] = x + (o.p[0] - x) * f;
          o.p[2] = z + (o.p[2] - z) * f;
          o.s[0] *= f;
          o.s[2] *= f;
        }
      });
  }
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
  toolsUI(F, n);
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
      part = (l, k, a) => prop(F, l, [f], k, [a, 1, 0.05], [a, 1]);
    pick(F, "Movement", names(MOVES), () => f.m, (v) => (f.m = v));
    pick(F, "Dots", names(DOTS), () => f.d, (v) => (f.d = v));
    part("Spread", "w", 0);
    part("Tail", "t", 0);
    part("Fall", "g", -1);
  }
  color(F, "Color", () => f.a, (v) => (f.a = v));
  color(F, "Color 2", () => f.b, (v) => (f.b = v));
  prop(F, "Amount", [f], "n", [0.1, 3, 0.05], [0.1, 4]);
  prop(F, "Dot size", [f], "r", [0.2, 3, 0.05], [0.1, 4]);
  prop(F, "Strength", [f], "s", [0.1, 3, 0.05], [0.1, 4]);
  slider(F, "Variation", 1, 50, 1, () => f.v, (v) => (f.v = Math.round(cl(v, 1, 999))));
}
// a name and a button that keeps the effects N under My effects
function keepUI(F, N) {
  if (!FULL) return;
  const n = el("input", {
    type: "text",
    id: "keepn",
    maxLength: 30,
    value: (N.length > 1 && N[0].gn) || nameOf(N[0]),
  });
  F.append(h2("Use it again"));
  field(F, "Name", n);
  F.append(el("button", { textContent: "Save to My effects", onclick: () => keepFx(n.value.trim(), N) }));
}
// The light of a group is shared by its glowing parts, or by all if none glow.
function lightUI(h, N) {
  slider(h, "Light", 0, 4, 0.05, () => N.reduce((s, o) => s + (o.light || 0), 0), (v) => {
    const solid = N.filter((o) => o.type != "fx"),
      on = [solid.filter((o) => o.mat.glow), solid, N].find((a) => a.length).slice(0, LAMPS);
    for (const o of N) o.light = on.includes(o) ? Math.max(v, 0) / on.length : 0;
  });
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
// a lamp that shines from a whole side. The website shows it only for one that does already
function panelUI(h, N) {
  const on = N.filter((o) => o.type != "fx");
  if (!on.length || (!IN_APP && !on.some((o) => o.panel))) return;
  pick(h, "Flat lamp", { "": "No", ...SIDES }, () => on[0].panel || "", (v) => {
    for (const o of on) {
      if (!v) delete o.panel;
      else {
        o.panel = v;
        delete o.spot;
      }
    }
    panel();
    if (v && !N.some((o) => o.light > 0)) say("Raise Light too, or there is nothing to see.");
  });
  if (on[0].panel) h.append(el("p", { textContent: "It shines softly from all of that side. It is best on a flat box." }));
}
// a lamp that shines only one way. The website shows it only for one that does already
function spotUI(h, N) {
  const on = N.filter((o) => o.spot);
  if (!on.length && !IN_APP) return;
  check(h, "Spotlight", () => on.length > 0, (v) => {
    for (const o of N)
      if (v) {
        Object.assign(o, cleanSpot(50));
        delete o.panel;
      }
      else delete o.spot;
    panel();
    if (v && !N.some((o) => o.light > 0)) say("Raise Light too, or there is nothing to see.");
  });
  if (!on.length) return;
  const q = on.map((o) => o.spot);
  prop(h, "Width, in degrees", q, "wide", [5, 150, 1], [2, 170]);
  pick(h, "Shines through", THROUGH, () => q[0].through || "none", (v) => {
    for (const s of q)
      if (v == "none") delete s.through;
      else s.through = v;
  });
  prop(h, "Soft edge", q, "soft", [0, 1, 0.05], [0, 1]);
  h.append(el("p", { textContent: "It shines from its underside. Turn it, or press Aim at in the Shape tab." }));
}
// lamps that go on and off in a video. The website shows it only for one that does already
function blinkUI(h, N) {
  const on = N.filter((o) => o.blink);
  if (!on.length && !(IN_APP && N.some((o) => o.light || o.mat?.glow))) return;
  pick(h, "Blinking", { "": "No", ...BLINKS }, () => on[0]?.blink.k || "", (k) => {
    for (const o of N)
      if (k) o.blink = { k, fast: o.blink?.fast || 1 };
      else delete o.blink;
    if (k) filmNow(); // it only shows in an animation
  });
  if (!on.length) return;
  slider(h, "Blinking speed, in %", 20, 400, 10, () => Math.round(on[0].blink.fast * 100), (v) => {
    for (const o of on) o.blink.fast = cl(v / 100, 0.1, 10);
  });
  h.append(el("p", { textContent: "You see it when you press Play under Animate, and in videos." }));
}
// a menu for image setting k
const outUI = (h, l, k, opt = OPT[k], keep = true) =>
  pick(h, l, choices(k, opt), () => OUT[k], (v) => {
    OUT[k] = typeof OUT[k] == "number" ? +v : v;
    fit();
    store();
    filmText();
    showCost();
  }, keep);
// saved cameras: a name, a button to go there and one to delete
function viewsUI(D) {
  const done = () => {
    commit();
    panel();
  };
  D.append(h2("Saved cameras"));
  // the camera of the animation has a button of its own there
  if (timeOn) return D.append(el("p", { textContent: "They are views to come back to. Press Animate to close the timeline and see them." }));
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
          done();
          touch();
          say(n + " is the camera now.");
        },
      }),
      del = el("button", {
        textContent: "Delete",
        onclick() {
          S.cams.splice(i, 1);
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
  );
  const many = S.cams.length > 1;
  if (IN_APP) {
    D.append(el("p", { textContent: "These are views to come back to. To make a video, press Animate at the top." }));
    if (many)
      D.append(
        el("button", {
          textContent: "Fly through these cameras",
          onclick() {
            if (busy) return;
            const { long, cam } = flyOver(S.cams);
            S.film = { long: Math.max(long, filmLong()), cam };
            commit();
            when = 0;
            showTime(true);
            say("The camera flies from one to the next. Drag the keys in its row to change when it gets there.");
          },
        }),
      );
    return;
  }
  // the website has no timeline
  D.append(h2("Animation"));
  if (!S.film && !many) return D.append(el("p", { textContent: "Save two cameras or more to fly from one to the next." }));
  D.append(el("button", { textContent: S.film ? "Play animation" : "Preview flight", onclick: () => playFlight(0, S.film || flyOver(S.cams)) }), el("p", { className: "more", textContent: "Videos are in the app" }));
}
// `a` has the materials to change, and shows the first one. `own` is true if a selected
// model has a texture of its own
function materialUI(T, a, own) {
  const { own: name, ...every } = TX,
    // the website only has the screens that came with a scene
    opt = Object.fromEntries(Object.entries(every).filter(([k]) => FULL || !SCREENS.includes(k) || a.some((M) => M.tex == k))),
    [M] = a,
    all = (k) => (v) => {
      for (const q of a) q[k] = v;
    };
  pick(T, "Pattern", own ? { ...opt, own: name } : opt, () => M.tex, (v) => {
    for (const q of a) {
      // the colors of the ground come with it
      if (v == "ground" && q.tex != v) Object.assign(q, groundMat("mountains"));
      q.tex = v;
    }
  });
  const ground = M.tex == "ground";
  if (SCREENS.includes(M.tex)) screenUI(T, a);
  if (M.tex == "image" && !M.src) T.append(el("p", { textContent: "Choose an image below to fill the shape." }));
  color(T, ground ? "Low ground" : "Color", () => M.a, all("a"));
  if (!ONE_COLOR.includes(M.tex)) color(T, ground ? "Slopes and rock" : "Color 2", () => M.b, all("b"));
  if (ground) {
    color(T, "Tops and snow", () => M.c || "#f4f8ff", all("c"));
    prop(T, "Rock from", a, "rock", [0, 1, 0.01], [0, 1], 0.5);
    prop(T, "Snow from", a, "snow", [0, 1, 0.01], [0, 1], 0.8);
  }
  if ((M.tex != "plain" && M.tex != "own") || (M.bump || "none") != "none" || (M.shine || "none") != "none" || (M.cover || "none") != "none") prop(T, "Density", a, "k", [0.2, 5, 0.05]);
  prop(T, "Reflection", a, "refl", [0, 1, 0.01], [0, 1]);
  prop(T, "Transparency", a, "glass", [0, 0.98, 0.01], [0, 1]);
  prop(T, "Gloss", a, "gloss", [0, 1.2, 0.05], [0, 2]);
  prop(T, "Glow", a, "glow", [0, 1, 0.05], [0, 1]);
  // used less often
  const D = sec(T, "Surface", "More surface settings");
  prop(D, "Blurry reflection", a, "blur", [0, 1, 0.01], [0, 1]);
  pick(D, "Bump", BUMPS, () => M.bump || "none", all("bump"));
  if (BUMPS[M.bump] && M.bump != "none") prop(D, "Bump height", a, "rise", [0, 1, 0.01], [0, 1], 0.5);
  slider(D, "Bend light", 1, 2.5, 0.01, () => M.bend || BEND, (v) => all("bend")(cl(v, 1, 3)));
  pick(D, "Shine", SHINES, () => M.shine || "none", all("shine"));
  if (SHINES[M.shine] && M.shine != "none") prop(D, "How much of it", a, "much", [0, 1, 0.05], [0, 1], 0.7);
  pick(D, "On top", COVERS, () => M.cover || "none", all("cover"));
  if (COVERS[M.cover] && M.cover != "none") prop(D, "How much on top", a, "lay", [0, 1, 0.05], [0, 1], 0.6);
  prop(D, "Oil and soap colors", a, "oil", [0, 1, 0.05], [0, 1]);
  prop(D, "Neon flicker", a, "flick", [0, 1, 0.05], [0, 1]);
  logoUI(T, a);
}
// what is on a screen, and how fast it moves
function screenUI(T, a) {
  const [M] = a,
    n = el("textarea", { id: "screenw", rows: 3, maxLength: MAX_WORDS, value: M.words || "" });
  n.onchange = () => {
    for (const q of a)
      if (n.value.trim()) q.words = n.value;
      else delete q.words;
    change();
    commit();
  };
  field(T, M.tex == "chart" ? "Words that choose the curve" : "Text on the screen", n);
  slider(T, M.tex == "text" ? "Lines a second" : "Movement", -20, 20, 0.5, () => M.run || 0, (v) => {
    for (const q of a) q.run = cl(v, -50, 50);
    if (v) filmNow(); // it only moves in an animation
  });
  T.append(el("p", { textContent: "It moves when you press Play under Animate, and in videos." }));
}
// the logo on the materials a
function logoUI(T, a) {
  const n = a.filter((M) => M.logo),
    q = n.map((M) => M.logo);
  if (!n.length) return;
  const D = sec(T, "Logo", "Logo or mark");
  pick(D, "Side", Object.fromEntries(LOGO_SIDES.map((k) => [k, SIDES[k]])), () => q[0].on, (v) => {
    for (const l of q) l.on = v;
  });
  prop(D, "Logo size", q, "size", [0.05, 2, 0.01], [0.05, 3]);
  prop(D, "Sideways", q, "x", [-1, 1, 0.01], [-1, 1]);
  prop(D, "Up", q, "y", [-1, 1, 0.01], [-1, 1]);
  prop(D, "Turn", q, "turn", [-180, 180, 1], [-360, 360]);
  D.append(
    el("button", {
      textContent: "Remove logo",
      onclick() {
        if (busy) return;
        for (const M of n) delete M.logo;
        settle();
      },
    }),
  );
}
// the materials of shape o, which are those of what is copied for a scatter
// those of its own faces are not among them, so they stay when the rest of the shape changes
const matsOf = (o) => (isPart(o) ? [] : isScat(o) ? o.scat.of.filter((q) => q.type != "fx").map((q) => q.mat) : [o.mat]);
// a part of its own, see OWN in scatter.js
const PART_LOOK = "A part has the surface it was made with. Press Make separate shapes under Shape to change this one.";
function partUI(F, o, N) {
  const { n, h, of } = OWN[o.part],
    lo = () => bnd(o)[0][1];
  F.append(h2(n), el("p", { textContent: "A part that is stored once, however many there are of it. It counts as one shape." }), h2("Position"));
  slider(F, "Sideways", -12, 12, 0.05, () => o.p[0], (v) => (o.p[0] = v));
  slider(F, "Bottom", -2, 10, 0.05, lo, (v) => (o.p[1] += v - lo()));
  slider(F, "Depth", -8, 20, 0.05, () => o.p[2], (v) => (o.p[2] = v));
  onTop(F, N);
  slider(F, "Size", 0.1, 4, 0.05, () => partSize(o), (v) => {
    const b = lo();
    o.s = h.map((q) => q * cl(v, 0.01, 100));
    o.p[1] += b - lo();
  });
  F.append(h2("Angle"));
  aimUI(F, N);
  for (const [l, k] of [["Turn (Y)", "ry"], ["Tilt (X)", "rx"], ["Roll (Z)", "rz"]]) prop(F, l, [o], k, [-180, 180, 1], [-360, 360]);
  toolsUI(F, N);
  F.append(
    el("button", {
      textContent: "Make separate shapes",
      onclick() {
        if (busy || !hasRoom(of.length - 1)) return;
        const g = o.g || newG(),
          a = partShapes(o),
          ways = Object.entries(o.at || {}).map(([s, q]) => [s, partShapes({ ...o, ...q })]);
        a.forEach((q, i) => {
          q.id = nid++;
          // people stay groups of their own, or nobody knows whose arm it is
          if (!q.limb && !q.worn && (of.length > 1 || o.g)) Object.assign(q, { g, gn: o.gn || n });
          if (ways.length) q.at = Object.fromEntries(ways.map(([s, b]) => [s, stance(b[i])]));
        });
        S.o = S.o.flatMap((t) => (t == o ? a : t));
        unpick();
        sel = a[0].id;
        settle();
        say("Now it is ordinary shapes. The others are as before.");
      },
    }),
  );
}
// one shape
function shapeUI(F, o, N) {
  if (edited()) return editUI(F, o);
  const lo = () => bnd(o)[0][1],
    canRound = ["sphere", "cyl", "cone", "torus"].includes(o.type);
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
  if (canEdit(o)) F.append(el("button", { textContent: "Edit points, edges and faces", style: "margin-top:12px", onclick: () => setEdit(true) }));
  if (o.type == "fx") {
    effectUI(F, o.fx);
    lightUI(F, N);
    spotUI(F, N);
    blinkUI(F, N);
    keepUI(F, N);
  }
  if (o.type == "scat") return scatUI(F, o);
  if (o.type == "rope") return ropeUI(F, o);
  hungUI(F, N);
  if (o.type == "part") return partUI(F, o, N);
  if (o.type == "land") landUI(F, o);
  if (o.type == "melt") meltUI(F, o);
  if (o.type == "turn") turnUI(F, o);
  if (o.type == "tube" || o.type == "rbox") {
    F.append(h2(TY[o.type]));
    prop(F, o.type == "tube" ? "Wall" : "Rounding", [o], "edge", [0.02, 1, 0.01], [0.02, 1], EDGE_W);
  }
  F.append(h2("Position"));
  // not prop(), since dragging gives the shape a new list
  slider(F, "Sideways", -12, 12, 0.05, () => o.p[0], (v) => (o.p[0] = v));
  slider(F, "Bottom", -2, 10, 0.05, lo, (v) => (o.p[1] += v - lo()));
  slider(F, "Depth", -8, 20, 0.05, () => o.p[2], (v) => (o.p[2] = v));
  onTop(F, N);
  poseUI(F, N);
  F.append(h2("Size"));
  ["Width", "Height", "Length"].forEach((n, i) =>
    slider(F, n, 0.05, 12, 0.05, () => o.s[i] * 2, (v) => {
      const b = lo(),
        rd = canRound && Math.abs(o.s[0] - o.s[2]) < 1e-6 && round;
      v = Math.max(v, 0.02) / 2;
      if (rd && (i != 1 || o.type == "sphere")) {
        o.s[0] = o.s[2] = v;
        if (o.type == "sphere") o.s[1] = v;
      } else if (lock) {
        const f = v / o.s[i];
        o.s = o.s.map((q) => q * f);
      } else o.s[i] = v;
      o.p[1] += b - lo();
    }),
  );
  if (canRound) check(F, "Keep the shape round", () => round, (v) => (round = v));
  check(F, "Lock proportions", () => lock, (v) => (lock = v));
  F.append(h2("Angle"));
  aimUI(F, N);
  for (const [l, k] of [["Turn (Y)", "ry"], ["Tilt (X)", "rx"], ["Roll (Z)", "rz"]]) prop(F, l, [o], k, [-180, 180, 1], [-360, 360]);
  bendUI(F, o);
  toolsUI(F, N);
}
// sky, planet, sun, floor and camera
function worldUI(Q) {
  const w = S.w,
    s = (h, l, k, range, lim) => prop(h, l, [w], k, range, lim),
    c = (h, l, k) => color(h, l, () => w[k], (v) => (w[k] = v)),
    tick = (h, l, k) => check(h, l, () => w[k], (v) => (w[k] = v));
  tick(Q, "Reflections", "refl");
  tick(Q, "Shadows", "shad");
  s(Q, "Soft shadows", "soft", [0, 1, 0.05], [0, 1]);
  s(Q, "Haze", "haze", [0, 3, 0.05], [0, 3]);
  s(Q, "Light rays", "rays", [0, 1, 0.05], [0, 1]);
  s(Q, "Glow around lamps", "halo", [0, 1, 0.05], [0, 1]);
  let D = sec(Q, "Sky", "Sky, clouds, mountains and city");
  const names = Object.fromEntries(Object.entries(SKIES).map(([k, v]) => [k, v.n]));
  pick(D, "Type", names, () => w.sky, (v) => {
    // starts with the colors of the sky that was there
    if (OWN_SKY.includes(v) && !OWN_SKY.includes(w.sky)) {
      const { r, sun } = SKIES[w.sky],
        at = (h) => r.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1],
        p = Math.max(...sun);
      Object.assign(w, { top: at(1), mid: at(0.25), low: at(0), sunp: p });
      w.sunc = toHex(sun.map((c) => c / p));
    }
    w.sky = v;
  });
  if (OWN_SKY.includes(w.sky)) {
    for (const [k, l] of Object.entries({ top: "Top", mid: "Middle", low: w.sky == "fade" ? "Bottom" : "Horizon", sunc: "Sunlight" })) c(D, l, k);
    s(D, "Sun strength", "sunp", [0, 3, 0.05], [0, 3]);
  }
  s(D, "Clouds", "clouds", [0, 1, 0.05]);
  s(D, "Mountains", "mount", [0, 1.5, 0.05]);
  s(D, "City", "city", [0, 1.5, 0.05]);
  tick(D, "Stars", "stars");
  D = sec(Q, "Planet");
  s(D, "Size", "planet", [0, 0.5, 0.01], [0, 0.6]);
  s(D, "Direction", "paz", [-180, 180, 1], [-360, 360]);
  s(D, "Height", "palt", [0, 60, 1]);
  c(D, w.bars ? "Lower color" : "Color", "pcol");
  s(D, "Stripes, as a sun", "bars", [0, 12, 1], [0, 20]);
  if (w.bars) c(D, "Upper color", "ptop");
  D = sec(Q, "Sun");
  s(D, "Direction", "saz", [-180, 180, 1], [-360, 360]);
  s(D, "Height", "salt", [3, 88, 1]);
  D = sec(Q, "Floor");
  pick(D, "Type", FL, () => w.floor, (v) => Object.assign(w, { floor: v }, FLOOR0[v]));
  if (w.floor == "clear") s(D, "Depth of water", "deep", [0.3, 8, 0.1], [0.1, 20]);
  c(D, "Color", "fa");
  c(D, "Color 2", "fb");
  s(D, "Reflection", "frefl", [0, 1, 0.01], [0, 1]);
  s(D, "Tile size", "ft", [0.3, 4, 0.05]);
  D = sec(Q, "Camera");
  // not prop(), since a flight gives the scene a new camera
  slider(D, "Lens", 0.4, 2, 0.05, () => S.cam.fov, (v) => (S.cam.fov = cl(v, 0.2, 3)));
  slider(D, "Aim height", 0, 6, 0.05, () => S.cam.t[1], (v) => (S.cam.t[1] = v));
  slider(D, "Background blur", 0, 1, 0.01, () => S.cam.lens || 0, (v) => (S.cam.lens = cl(v, 0, 1)));
  slider(D, "Focus distance", 0.5, 50, 0.1, () => S.cam.focus || S.cam.dist, (v) => (S.cam.focus = cl(v, 0.5, 200)));
  D.append(
    el("button", {
      textContent: "Focus on selected shape",
      onclick() {
        const n = selO();
        if (busy) return;
        if (!n.length) return say("Select a shape first.");
        const B = bnds(n),
          c = cam(S.cam, 1),
          d = c.e.reduce((s, v, i) => s + (midB(B)[i] - v) * c.f[i], 0);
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
}
function panel() {
  fid = 0;
  if (brush && !painting() && !selO().some((q) => q.id == brush.id)) {
    brush = brushAt = null;
    view.classList.remove("brush");
  }
  if (studio) studioUI();
  list();
  const o = cur(),
    [F, T, Q, X, Y, Z] = ["ff", "ft", "fw", "fo", "fr", "fs"].map($);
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
  if (N.length > 1) {
    hungUI(F, N);
    groupUI(F, N);
  }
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
  const solid = N.find((q) => q.type != "fx" && !isPart(q)),
    // a setting that is only there when it is on
    flag = (k, v) => {
      for (const q of N)
        if (v) q[k] = true;
        else delete q[k];
    };
  $("fp").replaceChildren();
  paintUI($("fp"), N);
  if (o) {
    if (N.length == 1) shapeUI(F, o, N);
    if (!solid) T.append(el("p", { textContent: N.some(isPart) ? PART_LOOK : "Effects have their own colors in the Shape tab." }));
    else if (!faceSurfaceUI(T, o)) materialUI(T, [...matsOf(solid), ...N.flatMap(matsOf)], N.some((q) => q.mesh && MESH[q.mesh].pic));
    if ((solid || N.length > 1) && !N.some(isCopy)) {
      const L = sec(T, "Light", "Light from this shape");
      L.open ||= N.some((q) => q.light > 0);
      lightUI(L, N);
      panelUI(L, N);
      spotUI(L, N);
      blinkUI(L, N);
      if (solid)
        check(L, "Invisible in the render", () => !!solid.unseen, (v) => {
          flag("unseen", v);
          if (v && !N.some((q) => q.light > 0)) say("Raise Light too. Only shapes that shine can be invisible.");
        });
    }
    if (solid) {
      if (!N.some(isCopy)) check(T, "No haze on this shape", () => !!solid.clear, (v) => flag("clear", v));
      pickShape(T, "Copy surface from", N, (B, name, a) => {
        const from = a.find((q) => q.type != "fx" && !isPart(q));
        if (!from) return say("There is no surface to copy there.");
        wear(matsOf(from)[0] || from.mat);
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
  worldUI(Q);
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
  field(X, "Name", n);
  // Picture settings, in the window that Render opens. Only the shape shows in the
  // preview, so changing the others keeps a finished picture on the screen.
  Y.append(h2("Picture"));
  outUI(Y, "Shape", "size", OPT.size, false);
  const px = Object.fromEntries(Object.entries(OPT.scale).map(([k, t]) => [k, t + ", " + wh().map((v) => v * k).join(" × ")]));
  outUI(Y, "Size", "scale", px);
  if (film) {
    // which part of the animation it is
    const long = filmLong();
    slider(Y, "From second", 0, long, 0.1, () => film[0], (v) => ((film[0] = cl(v, 0, film[1])), filmText(), showCost()));
    slider(Y, "To second", 0, long, 0.1, () => film[1], (v) => ((film[1] = cl(v, film[0], long)), filmText(), showCost()));
    outUI(Y, "Pictures each second", "fps");
    outUI(Y, "Motion blur", "move");
  }
  Y.append(h2("Style"));
  if (FULL) {
    const now = lookNow();
    // "My own" is only there when the settings are not those of a look
    pick(Y, "Ready look", { ...(now ? {} : { "": "My own" }), ...Object.fromEntries(Object.keys(STYLES).map((k) => [k, k == "None" ? "Normal" : k])) }, () => now || "", (v) => {
      if (!v) return;
      wearLook(v);
      store();
      say(v == "None" ? "The picture is normal again." : "The look is " + v + ". Choose Normal to take it away.");
    });
  }
  const some = (h, l, k) => hasChoice(k) && outUI(h, l, k);
  some(Y, "Background", "back");
  pick(Y, "Detail", { 1: "Sharp", "": "Chunky pixels" }, () => (OUT.sharp ? "1" : ""), (v) => {
    OUT.sharp = !!v;
    store();
    showCost();
  }, true);
  outUI(Y, "Colors", "cols");
  some(Y, "Look", "look");
  // the website shows it only for a scene that came with one
  if (FULL || OUT.tinted) {
    const set = (k) => (v) => {
      OUT[k] = v;
      store();
    };
    slider(Y, "Color tint", 0, 1, 0.05, () => OUT.tinted, set("tinted"));
    color(Y, "Tint color", () => OUT.tint, set("tint"));
  }
  some(Y, "Bloom", "bloom");
  some(Y, "Lens flare", "flare");
  some(Y, "Star glints", "glint");
  some(Y, "Dark corners", "corners");
  some(Y, "Color edges", "edges");
  some(Y, "Retro filter", "retro");
  outUI(Z, "File type", "type");
  const D = sec(Y, "Quality", "More render settings");
  some(D, "Speed", "smart");
  some(D, "Soft shadows", "shade");
  some(D, "Models far away", "far");
  outUI(D, "Smooth edges", "aa");
  some(D, "Reflections", "deep");
  some(D, "Dithering", "dither");
  ui();
}
function ui() {
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => b.setAttribute("aria-selected", b.dataset.t == tab));
  document
    .querySelectorAll("[data-p]")
    .forEach((p) => (p.hidden = p.dataset.p != (studio ? "people" : tab)));
  $("tabs").hidden = !!studio;
  $("toscene").setAttribute("aria-pressed", !studio);
  $("topeople").setAttribute("aria-pressed", !!studio);
  $("toscene").disabled = $("topeople").disabled = busy;
  $("undo").disabled = !un.length || busy;
  $("redo").disabled = !re.length || busy;
  $("setb").disabled = busy;
  $("render").textContent = busy ? "Stop" : "Render";
  $("done").hidden = !shown;
  $("savepng").textContent = pic instanceof Blob ? "Save video" : "Save image";
  $("fs").hidden = pic instanceof Blob || !!pic?.bare;
  // the finished picture gets its own buttons instead of the editing ones
  for (const i of ["vb", "bar", "add"]) $(i).hidden = busy || shown || !!part || (!!studio && i != "add");
  timeUI();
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
  if (edit && i != edit.id) edit = null;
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
    plainPick();
    sel = i;
  }
  panel();
  overlay();
  if (!shown && !busy) say0();
}
// all of them
const allMats = (o) => (isCopy(o) ? insideOf(o) : [o]).filter((q) => q.type != "fx").flatMap((q) => [q.mat, ...(q.mats || [])]);
const ball = (mat) => [O("sphere", [0, 1, 0], [1, 1, 1], mat)];
// small ray-traced picture for the material, world and scene buttons
function thumb(W, H, w, o, c) {
  const e = el("canvas", { width: W, height: H });
  e.getContext("2d").putImageData(new ImageData(drawHere({ K: comp({ w, o }), W, H, cs: [cam(c, W / H)], MD: 3, aa: 2 }, 0, H).data, W, H), 0, 0);
  return e;
}
// gives the selected shapes a copy of the material M
function wear(M) {
  if (!cur()) return say("Select a shape first.");
  if (selO().every((q) => q.type == "fx"))
    return say("Effects have their own colors in the Shape tab.");
  if (selO().every(isPart)) return say(PART_LOOK);
  if (chosenFaces()) return ownSurface(M);
  // a logo stays when the cloth under it changes
  for (const q of selO())
    for (const t of isScat(q) ? q.scat.of : isPart(q) ? [] : [q]) t.mat = { ...(t.mat.logo && { logo: t.mat.logo }), ...copy(M) };
  panel();
  change();
}
function mats() {
  const w = W0({ planet: 0, stars: false, mount: 0.4, ft: 0.8 }),
    c = { yaw: 0, pitch: 8, dist: 3.2, t: [0, 1, 0], fov: 0.68 };
  $("mats").replaceChildren(
    ...only("mats", MATS).map(([n, M]) => {
      const b = el("button", {}, thumb(56, 56, w, ball(M), c), n);
      b.onclick = () => wear(M);
      return b;
    }),
    ...moreB("mats", MATS, "materials"),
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
  a.splice(old < 0 ? a.length : old, 1, { n, m: copy(chosenFaces() ? matAt(o, chosenSurfaces()[0]) : o.mat) });
  if (!storeMats(a)) return;
  $("matn").value = "";
  say(n + " is saved. Find it under My materials in every scene.");
};
function worlds() {
  const c = { yaw: 0, pitch: 4, dist: 7, t: [0.6, 1.7, 0], fov: 1 };
  $("worlds").replaceChildren(
    ...only("worlds", WORLDS).map(([n, w]) => {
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
        settle();
        say(n + " is the new world. Your shapes are unchanged.");
      };
      return b;
    }),
    ...moreB("worlds", WORLDS, "worlds"),
  );
}
async function demos() {
  const wait = [];
  $("demos").replaceChildren(
    ...only("demos", DEMO).map(([n, make]) => {
      const s = make(),
        pic = el("canvas", { width: 128, height: 96 }),
        b = el("button", {}, pic, n);
      wait.push(() => pic.replaceWith(thumb(128, 96, { ...s.w, soft: 0 }, s.o, s.cam)));
      b.onclick = () => {
        if (busy) return;
        if ($("addto").checked) return addScene(make(), n);
        load(make());
        settle();
        say(n + " opened. Undo brings back the previous scene.");
      };
      return b;
    }),
    ...moreB("demos", DEMO, "scenes"),
  );
  // with a pause after each, so the page can be used while they are drawn
  for (const draw of wait) {
    await new Promise((r) => setTimeout(r, 30));
    draw();
  }
}
