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
};
$("add").append(
  ...Object.keys(TY)
    .filter((t) => t != "mesh")
    .map((t) => {
      const b = el("button", {});
      b.innerHTML =
        '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
        IC[t] +
        "</svg>" +
        TY[t];
      b.onclick = () => {
        if (busy) return;
        const s =
            t == "torus"
              ? [0.9, 0.25, 0.9]
              : t == "cyl" || t == "cone" || t == "pyr"
                ? [0.6, 0.9, 0.6]
                : [0.7, 0.7, 0.7],
          y = (S.cam.yaw * PI) / 180,
          d = S.cam.dist * 0.62,
          e = S.cam.t[0] - Si(y) * S.cam.dist,
          f = S.cam.t[2] - C(y) * S.cam.dist,
          k = ((S.o.length % 3) - 1) * 0.9;
        const [X, Z] = spot(),
          o = O(
            t,
            [X, s[1], Z],
            s,
            ["Plastic", "Gold", "Marble", "Checker", "Chrome"][S.o.length % 5],
          );
        S.o.push(o);
        ms.clear();
        solo = false;
        sel = o.id;
        focus();
        tab = "form";
        commit();
        panel();
        touch();
        say0();
      };
      return b;
    }),
);
const PART = {
  Column: (x, z) => [
    ["box", 0, 0.13, 0.62, 0.13, 0.62],
    ["cyl", 0, 0.33, 0.52, 0.07, 0.52],
    ["cyl", 0, 2.3, 0.4, 1.9, 0.4],
    ["cyl", 0, 4.27, 0.52, 0.07, 0.52],
    ["box", 0, 4.47, 0.62, 0.13, 0.62],
  ],
  Portal: () =>
    [-1.5, 1.5]
      .flatMap((x) => [
        ["box", x, 0.13, 0.5, 0.13, 0.5],
        ["cyl", x, 2.06, 0.32, 1.8, 0.32],
        ["box", x, 3.99, 0.5, 0.13, 0.5],
      ])
      .concat([["box", 0, 4.42, 2.1, 0.3, 0.55]]),
  Stairs: () =>
    [0, 1, 2, 3, 4].map((i) => [
      "box",
      0,
      0.15 + i * 0.15,
      1.2,
      0.15 + i * 0.15,
      0.25,
      i * 0.5,
    ]),
  Podium: () => [
    ["cyl", 0, 0.12, 1.6, 0.12, 1.6],
    ["cyl", 0, 0.36, 1.25, 0.12, 1.25],
    ["cyl", 0, 0.6, 0.9, 0.12, 0.9],
  ],
};
const PI2 = {
  Column: '<path d="M7 3h14v3H7zM7 22h14v3H7zM10 6v16M18 6v16M14 6v16"/>',
  Portal:
    '<path d="M3 4h22v4H3zM6 8v16M10 8v16M18 8v16M22 8v16M4 24h8M16 24h8"/>',
  Stairs: '<path d="M3 24h22V6h-5v4h-5v5h-5v4H3z"/>',
  Podium:
    '<ellipse cx="14" cy="8" rx="6" ry="2"/><path d="M8 8v5M20 8v5M5 13h18v5M5 13v5M2 18h24v6H2z"/>',
  "Own file": '<path d="M6 3h11l5 5v17H6zM14 21v-9M10 15l4-4 4 4"/>',
};
const spot = () => {
  const y = (S.cam.yaw * PI) / 180,
    d = S.cam.dist * 0.8 - S.cam.dist,
    b = S.o.map(bnd);
  for (let i = 0; i < 40; i++) {
    const k = (i % 2 ? 1 : -1) * Math.ceil((i % 8) / 2) * 1.75,
      f = d + Math.floor(i / 8) * 1.75,
      x = Math.round((S.cam.t[0] + Si(y) * f + C(y) * k) * 4) / 4,
      z = Math.round((S.cam.t[2] + C(y) * f - Si(y) * k) * 4) / 4;
    if (
      !b.some(
        (q) =>
          q[0][0] < x + 0.75 &&
          q[1][0] > x - 0.75 &&
          q[0][2] < z + 0.75 &&
          q[1][2] > z - 0.75,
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
    for (let i = 0; i < 3; i++) OV.c[i] = (B[0][i] + B[1][i]) / 2;
  }
}
const ib = (n, f) => {
  const b = el("button", { onclick: f });
  b.innerHTML =
    '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
    PI2[n] +
    "</svg>" +
    n;
  return b;
};
$("add").append(
  ...Object.keys(PART).map((n) =>
    ib(n, () => {
      if (busy) return;
      const g = newG(),
        [X, Z] = spot(),
        a = PART[n]().map(([t, x, y, a, b, c, z = 0]) =>
          Object.assign(
            O(
              t,
              [X + x, y, Z + z],
              [a, b, c],
              n == "Stairs" ? "Granite" : "Marble",
            ),
            { g, gn: n },
          ),
        );
      S.o.push(...a);
      ms.clear();
      solo = false;
      sel = a[0].id;
      focus();
      tab = "form";
      commit();
      panel();
      touch();
      say(
        n +
          " added. " +
          (n == "Column" || n == "Portal"
            ? "Drag Height to stretch the middle while the top and bottom keep their shape."
            : "All the parts are grouped."),
      );
    }),
  ),
  ib("Own file", () => $("own").click()),
);
const own = el("input", { type: "file", id: "own", hidden: true });
document.body.append(own);
own.onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) take(f, sel);
};
const VN = { q: "Four views", p: "3D", t: "Top", f: "Front", s: "Side" };
$("vb").append(
  ...Object.entries(VN).map(([k, n]) => {
    const b = el("button", { textContent: n });
    b.dataset.l = k;
    b.onclick = () => {
      if (busy) return;
      if (shown) leave();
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
const sb = el("button", { textContent: "Snap", id: "snap" });
sb.setAttribute("aria-pressed", true);
sb.onclick = () => {
  snap = !snap;
  sb.setAttribute("aria-pressed", snap);
  say(
    snap ? "Shapes snap to each other and to the grid." : "Shapes move freely.",
  );
};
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
    }
    ms.clear();
    multi = false;
    say("The parts are now grouped.");
  }
  solo = false;
  commit();
  panel();
  touch();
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
$("render").onclick = render;
$("back").onclick = () => {
  leave();
  touch();
  say0();
};
const del = () => {
    if (!cur()) return;
    const D = selO();
    S.o = S.o.filter((o) => !D.includes(o));
    sel = null;
    ms.clear();
    solo = false;
    commit();
    panel();
    touch();
    say("Deleted. Press Undo to bring it back.");
  },
  dup = () => {
    const o = cur();
    if (!o) return;
    const n = selO(),
      B = bnds(n),
      w = Math.ceil((B[1][0] - B[0][0] + 0.2) * 4) / 4,
      G2 = {};
    let ng = newG();
    const c = n.map((q) => {
      const k = copy(q);
      k.id = nid++;
      k.p[0] += w;
      if (solo) {
        delete k.g;
        delete k.gn;
      } else if (k.g) k.g = G2[k.g] || (G2[k.g] = ng++);
      return k;
    });
    S.o.push(...c);
    solo = false;
    ms.clear();
    sel = c[0].id;
    if (!c[0].g || new Set(c.map((q) => q.g)).size > 1)
      for (const q of c.slice(1)) ms.add(q.id);
    commit();
    panel();
    touch();
  };
$("del").onclick = del;
$("dup").onclick = dup;
$("drop").onclick = () => {
  const n = selO();
  if (!n.length) return;
  move(n, 0, -bnds(n)[0][1], 0);
  panel();
  change();
};
$("demos").append(
  ...Object.keys(DEMO).map((n) =>
    el("button", {
      textContent: n,
      onclick() {
        load(DEMO[n]());
        commit();
        panel();
        touch();
        say(n + " opened. Undo brings back the previous scene.");
      },
    }),
  ),
);
const wb = el("button", { textContent: "Wireframe", id: "wire" });
wb.setAttribute("aria-pressed", false);
wb.onclick = () => {
  if (busy) return;
  wire = !wire;
  wb.setAttribute("aria-pressed", wire);
  touch();
};
$("vb").append(wb, sb);
