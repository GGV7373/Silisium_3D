"use strict";
// ---------- viewport ----------
const cv = $("cv"),
  cx = cv.getContext("2d"),
  ov = $("ov"),
  ox = ov.getContext("2d"),
  view = $("view");
let wire = false,
  busy = false,
  shown = false,
  layout = innerWidth < 700 ? "p" : "q",
  fast = 0,
  fine = 0,
  dense = true, // the quick preview has extra pixels, for smooth floors and shadows
  tried = null, // the scene that was last checked for that
  job = 0;
const OC = {
    t: document.querySelector(".ot"),
    f: document.querySelector(".of"),
    s: document.querySelector(".os"),
  },
  AX = { t: [0, 2], f: [0, 1], s: [2, 1] },
  OV = { c: [0, 2, 2], s: 4.6 };
// Four views are a large 3D view and a column with the other three. The column also takes
// the room that is left beside it.
function fit() {
  const [W, H] = wh(),
    a = W / H,
    ph = innerWidth < 700,
    L = busy || shown ? "p" : layout,
    q = L == "q",
    edge = 6, // both borders
    mw = $("stage").clientWidth - (ph ? 32 : 24) - edge,
    mh = ph ? innerHeight * 0.42 : Math.max(300, innerHeight - (timeOn ? 480 : 370)),
    w = Math.floor(Math.min(q ? (mw - 2) * 0.75 : mw, mh * a)), // the 3D view
    h = Math.round(w / a),
    col = q ? Math.floor(cl(mw - 2 - w, w / 3, Math.max(w / 3, h * 0.62))) : 0;
  view.style.width = w + (q ? col + 2 : 0) + edge + "px";
  view.style.height = h + edge + "px";
  view.style.setProperty("--c", col + "px");
  // the buttons for walking cover the picture only on phones, which have no room below it
  const fly = $("fly"),
    home = ph ? view : $("under");
  if (fly.parentNode != home) home.append(fly);
  fly.hidden = busy || shown || !persp();
  view.className = L + ((!busy && !shown ? SET.px == "auto" : OUT.sharp) ? " sharp" : "");
  const d = Math.min(devicePixelRatio || 1, 2);
  for (const c of [ov, $("gl"), ...Object.values(OC)]) {
    const side = q && c != ov && c != $("gl"),
      e = c != $("gl") ? d : SET.px != "auto" ? Math.min(+SET.px, 8192 / w) : dense ? 2 : d,
      cw = Math.round((side ? col : w) * e),
      ch = Math.round((side ? (h - 4) / 3 : h) * e);
    if (c.width != cw || c.height != ch) {
      c.width = cw;
      c.height = ch;
    }
  }
}
const say = (t) => ($("stat").textContent = t);
const say0 = () => {
  if (edited()) return sayEdit();
  if (studio) return say("Drag to look around, and scroll to come closer. Pull the dots to pose the person.");
  const n = selO();
  say(
    n.length
      ? (n.length > 1
          ? n.length + " parts selected. "
          : nameOf(n[0]) + " selected. ") +
          (layout == "p" || !canSize(n)
            ? "Drag to move. Change the size under Shape."
            : "Drag to move. The yellow squares in the side views change the size.")
      : "Click a shape to select it. Drag the background to look around, or use W A S D to move.",
  );
};
const glc = $("gl"),
  persp = () => layout == "p" || layout == "q";
function touch() {
  if (busy || !S) return;
  if (shown) leave();
  cancelAnimationFrame(fast);
  clearTimeout(fine);
  stopCrew();
  job++;
  fast = requestAnimationFrame(() => {
    tidyRopes();
    overlay();
    $("nogl").hidden = !noGL;
    $("nogl").textContent = "The view is coarse while you move, since the browser does not use the graphics card. " + noGL;
    if (wire || !persp()) return;
    if (GLS?.ok) {
      K = quick(inView());
      const [W, H] = wh();
      GLS.draw(K, cam(eye(), W / H));
      glc.className = "now";
    } else {
      K = comp({ w: sight(), o: inView(), all: S.o });
      const [W, H] = wh(),
        [w, h] = [W, H].map((v) => Math.max(24, Math.round(v / 3))),
        c = { ...cam(eye(), W / H), lens: 0 }; // too slow while moving
      cv.width = w;
      cv.height = h;
      cx.putImageData(new ImageData(drawHere({ K, W: w, H: h, cs: [c], MD: 1, aa: 1 }, 0, h).data, w, h), 0, 0);
      glc.className = "now off";
    }
    fine = setTimeout(refine, +SET.wait);
  });
}
function refine() {
  if (busy || shown || wire || !persp()) return;
  // wait while a mouse button or finger is down
  if (mode) return (fine = setTimeout(refine, 450));
  const me = ++job,
    [W, H] = wh();
  // ponytail: a slow graphics card gets fewer pixels until the page is loaded again
  // The first draw after a pause is slow on any card, so it must be slow three times.
  if (GLS?.ok && dense && SET.px == "auto" && tried != S && [1, 2, 3].every(() => GLS.time(quick(inView()), cam(eye(), W / H)) > 40)) {
    dense = false;
    fit();
    GLS.draw(quick(inView()), cam(eye(), W / H));
  }
  tried = S;
  if (SET.still == "off") return;
  K = comp({ w: sight(), o: inView(), all: S.o });
  if (GLS?.ok) GLS.finest(K);
  const c = { ...cam(eye(), W / H), n: 8 }, // fewer lens rays than the final picture
    k = K,
    // copying large models to every core would make the page stop for a moment
    here = noCrew || cores() < 2 || (!APP && copyBytes([], shapesIn(k)) > 2e7),
    // every pixel on the screen, or the size of the picture on one core
    im = here ? new ImageData(W, H) : SET.px == "auto" ? new ImageData(ov.width, ov.height) : new ImageData(glc.width, glc.height),
    { width: w, height: h } = im;
  let left = h;
  crewRender({ G, K: forWorker(k), W: w, H: h, cs: [c], sharp: true, ...STILL[SET.still], from: 0, to: h, here }, (y0, d) => {
    if (me != job || busy) return;
    im.data.set(d, y0 * w * 4);
    left -= d.length / w / 4;
    if (left) return;
    cv.width = w;
    cv.height = h;
    cx.putImageData(im, 0, 0);
    glc.className = "off";
  });
}
// wireframe
const ring = (y, r, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => [
    C((i / n) * 2 * PI) * r,
    y,
    Si((i / n) * 2 * PI) * r,
  ]);
const quick = (all) => {
  // the scene for the quick preview: what is seen, with simpler models far away
  const K = comp({ w: sight(), o: all, all: S.o }),
    [W, H] = wh();
  if (SET.far == "full") return K;
  return { ...lighter(K, [cam(eye(), W / H)], ov.height || H, SET.far == "low" ? 3 : 0.7, false), fx: K.fx };
};
const LN = (() => {
  const q = (y, r) => [
      [-r, y, -r],
      [r, y, -r],
      [r, y, r],
      [-r, y, r],
      [-r, y, -r],
    ],
    sp = [],
    to = [],
    oc = [
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
      [1, 0, 0],
    ];
  for (let i = 1; i < 6; i++) sp.push(ring(C((i / 6) * PI), Si((i / 6) * PI)));
  for (let k = 0; k < 6; k++)
    sp.push(
      ring(0, 1).map(([a, , b]) => [
        a * C((k * PI) / 6),
        b,
        a * Si((k * PI) / 6),
      ]),
    );
  for (let k = 0; k < 12; k++) {
    const a = (k * PI) / 6;
    to.push(
      ring(0, 1, 12).map(([u, , v]) => {
        const l = 0.72 + 0.28 * u;
        return [l * C(a), v, l * Si(a)];
      }),
    );
  }
  to.push(ring(0, 1), ring(0, 0.44), ring(1, 0.72), ring(-1, 0.72));
  return {
    sphere: sp,
    torus: to,
    box: [
      q(-1, 1),
      q(1, 1),
      ...[
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].map(([a, b]) => [
        [a, -1, b],
        [a, 1, b],
      ]),
    ],
    pyr: [
      q(-1, 1),
      ...[
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].map(([a, b]) => [
        [a, -1, b],
        [0, 1, 0],
      ]),
    ],
    octa: [
      oc,
      ...oc.slice(0, 4).flatMap((p) => [
        [p, [0, 1, 0]],
        [p, [0, -1, 0]],
      ]),
    ],
    cyl: [
      ring(-1, 1),
      ring(1, 1),
      ...ring(0, 1, 8).map((p) => [
        [p[0], -1, p[2]],
        [p[0], 1, p[2]],
      ]),
    ],
    cone: [
      ring(-1, 1),
      ...ring(0, 1, 8).map((p) => [
        [p[0], -1, p[2]],
        [0, 1, 0],
      ]),
    ],
  };
})();
LN.fx = LN.part = LN.box;
// The boxes around the copies of scatter o, in the form of lines from bounds to bounds.
// ponytail: at most `most` of them, spread evenly, since a side view with thousands is just a blur
function copyBoxes(o, most) {
  const { n, at, kit } = spread(o),
    step = Math.max(1, n / most),
    mid = kit[0].map((v, k) => (v + kit[1][k]) / 2),
    half = kit[1].map((v, k) => v - mid[k]),
    out = [];
  for (let q = 0; q < n; q += step) {
    const j = Math.floor(q) * CN,
      f = at[j + 3],
      c = [0, 1, 2].map((k) => at[j + k] + f * (at[j + 4 + k * 3] * mid[0] + at[j + 5 + k * 3] * mid[1] + at[j + 6 + k * 3] * mid[2])),
      e = [0, 1, 2].map((k) => f * (Math.abs(at[j + 4 + k * 3]) * half[0] + Math.abs(at[j + 5 + k * 3]) * half[1] + Math.abs(at[j + 6 + k * 3]) * half[2]));
    out.push([c.map((v, k) => v - e[k]), c.map((v, k) => v + e[k])]);
  }
  return out;
}
const boxLines = ([lo, hi]) => LN.box.map((l) => l.map((p) => p.map((v, i) => (v < 0 ? lo[i] : hi[i]))));
// the lines of shape o in the world, for the side views and the wireframe
const worldLines = (o) =>
  isScat(o) ? copyBoxes(o, 1000).flatMap(boxLines) : wpts(o, o.gn == "Scattered" ? LN.box : lines(o));
function lines(o) {
  const D = made(o);
  if (!D) return o.type == "mesh" ? MESH[o.mesh]?.L || [] : LN[o.type];
  if (o.type == "mesh") return D.L;
  return (D.W ||= shapeLines(o, o.type == "melt" ? meltLines(o.melt) : LN[o.type] || []));
}
function wpts(o, ls) {
  const R = rotOf(o);
  return ls.map((l) =>
    l.map((q) => {
      const x = q[0] * o.s[0],
        y = q[1] * o.s[1],
        z = q[2] * o.s[2];
      return [
        o.p[0] + R[0] * x + R[1] * y + R[2] * z,
        o.p[1] + R[3] * x + R[4] * y + R[5] * z,
        o.p[2] + R[6] * x + R[7] * y + R[8] * z,
      ];
    }),
  );
}
function bnd(o) {
  if (isScat(o)) {
    const { lo, hi } = spread(o);
    return [lo.slice(), hi.slice()];
  }
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  const D = made(o);
  if (!D && o.type == "sphere") {
    const R = rotOf(o);
    for (let i = 0; i < 3; i++) {
      const e = Math.hypot(
        R[i * 3] * o.s[0],
        R[i * 3 + 1] * o.s[1],
        R[i * 3 + 2] * o.s[2],
      );
      lo[i] = o.p[i] - e;
      hi[i] = o.p[i] + e;
    }
  } else
    for (const l of wpts(
      o,
      D
        ? D.far
        : o.rx || o.rz || o.ry % 90
          ? o.type == "mesh"
            ? lines(o)
            : LN[o.type]
          : LN.box,
    ))
      for (const p of l)
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], p[i]);
          hi[i] = Math.max(hi[i], p[i]);
        }
  return [lo, hi];
}
const bnds = (a) => {
  // clothes are where the person is, see clothes.js
  const n = a.filter((o) => !o.worn),
    b = (n.length ? n : a).map(bnd);
  return [
    [0, 1, 2].map((i) => Math.min(...b.map((q) => q[0][i]))),
    [0, 1, 2].map((i) => Math.max(...b.map((q) => q[1][i]))),
  ];
};
const no = (v) => String(+v.toFixed(2));
let guide = [],
  onlySel = false; // the side views show only what is selected
const o2 = (v, p) => {
  const c = OC[v],
    k = c.height / 2 / OV.s,
    [a, b] = AX[v];
  return [
    c.width / 2 + (p[a] - OV.c[a]) * k,
    c.height / 2 - (p[b] - OV.c[b]) * k,
  ];
};
const canSize = (n) =>
    n.length == 1 && !isBent(n[0]) && !isRope(n[0]) && !isCopy(n[0]) && !n[0].land?.h && !n[0].rx && !n[0].rz && n[0].ry % 90 == 0,
  HN = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];
// `pts` has the lines of every shape to draw, from wpts()
function ortho(v, pts) {
  const c = OC[v],
    x = c.getContext("2d"),
    w = c.width,
    h = c.height,
    [a, b] = AX[v],
    k = h / 2 / OV.s,
    d = c.clientWidth ? w / c.clientWidth : 1;
  x.fillStyle = "#06191e";
  x.fillRect(0, 0, w, h);
  x.lineWidth = 1;
  const st = k < 14 * d ? 5 : 1,
    x0 = OV.c[a] - w / 2 / k,
    x1 = OV.c[a] + w / 2 / k,
    y0 = OV.c[b] - OV.s,
    y1 = OV.c[b] + OV.s;
  const L = (p, q, s, r) => {
    x.strokeStyle = s;
    x.beginPath();
    x.moveTo(p, q);
    x.lineTo(...r);
    x.stroke();
  };
  for (let i = Math.ceil(x0 / st) * st; i <= x1; i += st) {
    const p = w / 2 + (i - OV.c[a]) * k;
    L(p, 0, i % 5 ? "#0f3038" : "#1a4a54", [p, h]);
  }
  for (let i = Math.ceil(y0 / st) * st; i <= y1; i += st) {
    const p = h / 2 - (i - OV.c[b]) * k;
    L(0, p, i % 5 ? "#0f3038" : "#1a4a54", [w, p]);
  }
  if (b == 1) {
    const p = h / 2 + OV.c[1] * k;
    x.lineWidth = 2 * d;
    L(0, p, "#d9452b", [w, p]);
  }
  const n = new Set(selO()),
    ed = edited();
  for (const on of [0, 1])
    for (const o of pts.keys()) {
      if (n.has(o) != !!on || o == ed) continue;
      x.lineWidth = on ? 1.6 * d : d;
      x.strokeStyle = on ? "#ffe45c" : "#5fc4b8";
      x.beginPath();
      if (isScat(o))
        for (const [lo, hi] of pts.get(o)) x.rect(w / 2 + (lo[a] - OV.c[a]) * k, h / 2 - (hi[b] - OV.c[b]) * k, (hi[a] - lo[a]) * k, (hi[b] - lo[b]) * k);
      else for (const l of pts.get(o))
        l.forEach((p, i) => {
          const X = w / 2 + (p[a] - OV.c[a]) * k,
            Y = h / 2 - (p[b] - OV.c[b]) * k;
          i ? x.lineTo(X, Y) : x.moveTo(X, Y);
        });
      x.stroke();
    }
  x.lineWidth = d;
  for (const q of guide) {
    x.setLineDash([6 * d, 4 * d]);
    if (q[0] == a) {
      const p = w / 2 + (q[1] - OV.c[a]) * k;
      L(p, 0, "#ff7a66", [p, h]);
    }
    if (q[0] == b) {
      const p = h / 2 - (q[1] - OV.c[b]) * k;
      L(0, p, "#ff7a66", [w, p]);
    }
    x.setLineDash([]);
  }
  const spot = (v == "t" || painting()) && brushRing();
  if (spot) {
    x.lineWidth = 2 * d;
    x.strokeStyle = "#ffe45c";
    x.beginPath();
    for (const p of spot) x.lineTo(...o2(v, p));
    x.stroke();
  }
  if (ed) drawEdit(x, v, ed);
  const m = [...n],
    B = ed ? editBox() : m.length && bnds(m);
  if (B) {
    const p = o2(v, B[0]),
      q = o2(v, B[1]);
    x.font = `600 ${13 * d}px "IBM Plex Sans",sans-serif`;
    const t = no(B[1][a] - B[0][a]) + " × " + no(B[1][b] - B[0][b]),
      tw = x.measureText(t).width,
      tx = cl((p[0] + q[0] - tw) / 2, 4, w - tw - 4),
      ty = cl(p[1] + 20 * d, 34 * d, h - 6 * d);
    x.fillStyle = "#06191ecc";
    x.fillRect(tx - 4, ty - 14 * d, tw + 8, 18 * d);
    x.fillStyle = "#ffe45c";
    x.fillText(t, tx, ty);
    if (ed ? edit.pts.length > 1 : canSize(m)) {
      x.fillStyle = "#ffe45c";
      for (const [i, j] of HN) {
        const X = (p[0] + q[0]) / 2 + (i * (q[0] - p[0])) / 2,
          Y = (p[1] + q[1]) / 2 + (j * (q[1] - p[1])) / 2;
        x.fillRect(X - 3.5 * d, Y - 3.5 * d, 7 * d, 7 * d);
      }
    }
  }
}
// ---------- move arrows in the 3D view ----------
const ARROWS = ["#ff5a4a", "#7be05a", "#5ab4ff"];
// what is needed to draw handles around m: a function from a point to pixels on the page,
// and the length L of an arrow, which is `len` pixels
function handles(m) {
  const [W, H] = wh(),
    c = cam(eye(), W / H),
    D = m.reduce((s, v, i) => s + (v - c.e[i]) * c.f[i], 0),
    w = ov.clientWidth,
    h = ov.clientHeight,
    len = cl(h * 0.2, 55, 90),
    px = (p) => {
      const q = proj(c, p);
      return q && [((q[0] + 1) / 2) * w, ((1 - q[1]) / 2) * h];
    };
  return px(m) && D >= 0.5 && { e: c.e, px, len, L: (len / h) * 2 * c.v * D };
}
const midB = ([lo, hi]) => lo.map((v, i) => (v + hi[i]) / 2),
  // the middle of the underside
  footOf = (B) => midB(B).with(1, B[0][1]);
// where the arrows start: the middle of the shapes n, or of what is selected in the one that is edited. Null if nothing is
const gripOf = (n) => {
  const o = edited(),
    B = o ? editBox() : bnds(n);
  return B && midB(B);
};
// the arrows of the selection, in pixels on the page: start, tip and pixels per unit
function arrows() {
  const n = selO();
  if (studio || brush || turning || !n.length || n.every((o) => pinned(o)) || !persp()) return [];
  const m = gripOf(n);
  if (!m) return [];
  const g = handles(m);
  if (!g) return [];
  const { px, L } = g,
    a = px(m),
    out = [];
  for (let i = 0; i < 3; i++) {
    const p = m.slice();
    p[i] += L;
    const b = px(p);
    // an arrow that points almost straight at the camera cannot be dragged
    if (b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 14)
      out.push({ i, a, b, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] });
  }
  return out;
}
function arrowAt(e) {
  const r = ov.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  let best = e.pointerType == "touch" ? 20 : 10,
    out = null;
  for (const q of arrows()) {
    // the inner part is left free for dragging the shape itself
    const vx = q.b[0] - q.a[0],
      vy = q.b[1] - q.a[1],
      t = cl(
        ((x - q.a[0]) * vx + (y - q.a[1]) * vy) / (vx * vx + vy * vy),
        0.45,
        1.1,
      ),
      d = Math.hypot(x - q.a[0] - t * vx, y - q.a[1] - t * vy);
    if (d < best) {
      best = d;
      out = q;
    }
  }
  return out;
}
// ---------- rings in the 3D view ----------
// While `turning` is on, there are rings instead of arrows: red turns around x, green
// around y and blue around z.
let turning = false;
// what the selection turns around
const pivot = (n) => (edited() || n.length > 1 ? gripOf(n) : n[0].p.slice());
// where ring i around m is at angle a, in pixels, and if that is on the near side
function ringAt(g, m, i, a) {
  const p = m.slice(),
    r = g.L * 1.2;
  p[(i + 1) % 3] += C(a) * r;
  p[(i + 2) % 3] += Si(a) * r;
  const e = g.e.map((v, k) => v - m[k]),
    near = p.reduce((s, v, k) => s + (v - m[k]) * e[k], 0) > -0.2 * r * Math.hypot(...e);
  return { i, a, p: g.px(p), near };
}
// the rings of the selection, as lists of points
function rings() {
  const n = selO();
  if (brush || !turning || !n.length || n.every((o) => pinned(o)) || !persp()) return [];
  const m = pivot(n),
    g = m && handles(m);
  if (!g) return [];
  return [0, 1, 2].map((i) =>
    Array.from({ length: 97 }, (_, k) => ringAt(g, m, i, (k / 48) * PI)),
  );
}
// the point of a ring under the pointer
function ringUnder(e) {
  const r = ov.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  let best = e.pointerType == "touch" ? 20 : 10,
    out = null;
  for (const q of rings().flat()) {
    const d = q.near && q.p ? Math.hypot(x - q.p[0], y - q.p[1]) : best;
    if (d < best) {
      best = d;
      out = q;
    }
  }
  return out;
}
function drawRings() {
  const k = ov.width / (ov.clientWidth || ov.width);
  ox.save();
  ox.scale(k, k);
  for (const l of rings())
    for (const [col, w] of [
      ["#000a", 6],
      [ARROWS[l[0].i], 3],
    ]) {
      ox.strokeStyle = col;
      ox.lineWidth = w;
      ox.beginPath();
      let pen = false;
      for (const { p, near } of l) {
        if (near && p) pen ? ox.lineTo(...p) : ox.moveTo(...p);
        pen = near && !!p;
      }
      ox.stroke();
    }
  ox.restore();
}
function drawArrows() {
  const k = ov.width / (ov.clientWidth || ov.width);
  ox.save();
  ox.scale(k, k);
  ox.lineCap = "round";
  for (const { i, a, b } of arrows()) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      x = (b[0] - a[0]) / l,
      y = (b[1] - a[1]) / l,
      s = 7;
    for (const [col, w] of [
      ["#000a", 6],
      [ARROWS[i], 3],
    ]) {
      ox.strokeStyle = ox.fillStyle = col;
      ox.lineWidth = w;
      ox.beginPath();
      ox.moveTo(...a);
      ox.lineTo(...b);
      ox.stroke();
      ox.beginPath();
      ox.moveTo(b[0] + x * s * 1.6, b[1] + y * s * 1.6);
      ox.lineTo(b[0] - y * s, b[1] + x * s);
      ox.lineTo(b[0] + y * s, b[1] - x * s);
      ox.closePath();
      if (w == 6) {
        ox.lineWidth = 3;
        ox.stroke();
      }
      ox.fill();
    }
  }
  ox.restore();
}
function overlay() {
  const w = ov.width,
    h = ov.height,
    [W, H] = wh(),
    c = cam(eye(), W / H);
  ox.clearRect(0, 0, w, h);
  if (shown || busy) return;
  const n = new Set(studio ? [] : selO()),
    all = inView().filter((o) => !o.worn),
    ed = edited();
  if (layout != "p") {
    const some = onlySel && n.size ? all.filter((o) => n.has(o)) : all,
      pts = new Map(some.map((o) => [o, isScat(o) ? copyBoxes(o, 1500) : worldLines(o)]));
    for (const v of layout == "q" ? ["t", "f", "s"] : [layout]) ortho(v, pts);
  }
  if (!persp()) return;
  if (wire) {
    ox.fillStyle = "#04141a";
    ox.fillRect(0, 0, w, h);
  }
  const line = (ps) => {
    ox.beginPath();
    let pen = false;
    for (const p of ps) {
      const s = proj(c, p);
      if (!s) {
        pen = false;
        continue;
      }
      const x = ((s[0] + 1) / 2) * w,
        y = ((1 - s[1]) / 2) * h;
      pen ? ox.lineTo(x, y) : ox.moveTo(x, y);
      pen = true;
    }
    ox.stroke();
  };
  if (wire) {
    ox.lineWidth = 1;
    ox.strokeStyle = "#1f5f68";
    for (let i = -10; i <= 10; i++) {
      const a = [],
        b = [];
      for (let j = -10; j <= 10; j++) {
        a.push([i, 0, j]);
        b.push([j, 0, i]);
      }
      line(a);
      line(b);
    }
  }
  // one box around each group, or a model with many parts would be covered by yellow lines
  const boxed = new Set();
  if (!wire && !solo)
    for (const u of units([...n].filter((o) => n.size > 1 && all.includes(o)))) {
      const [lo, hi] = bnds(u),
        at = boxLines([lo, hi]);
      ox.lineWidth = (w / (ov.clientWidth || w)) * 1.5;
      ox.strokeStyle = "#ffe45c";
      at.forEach(line);
      u.forEach((o) => boxed.add(o));
    }
  for (const o of all) {
    const on = n.has(o);
    if ((!wire && !on) || boxed.has(o) || o == ed) continue;
    ox.lineWidth = on ? (w / (ov.clientWidth || w)) * 1.5 : 1;
    ox.strokeStyle = on ? "#ffe45c" : "#6fe0d2";
    for (const l of isScat(o) && !wire ? boxLines(bnd(o)) : wire ? worldLines(o) : wpts(o, !isBent(o) && !LN[o.type] ? LN.box : lines(o)))
      line(l);
  }
  const round = brushRing();
  if (round) {
    const k = w / (ov.clientWidth || w);
    for (const [col, t] of [["#000a", 4], ["#ffe45c", 2]]) {
      ox.lineWidth = t * k;
      ox.strokeStyle = col;
      line(round);
    }
  }
  if (ed) drawEdit(ox, "p", ed);
  drawArrows();
  drawRings();
  drawRig();
}
