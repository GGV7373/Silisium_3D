"use strict";
// ---------- painting with the mouse ----------
// While `brush` is on, dragging on a terrain raises or lowers it, or dragging where a scatter
// is paints where its copies stand. { tool, id }: a key in BRUSHES and the shape it changes.
let brush = null,
  brushAt = null, // where the pointer is: the place in the world
  stroke = null; // what is needed while the button is down
const BR = { size: 1.2, force: 0.5 }, // kept while the page is open
  BRUSHES = {
    raise: ["land", "Raise", "Hold the mouse button down on the terrain to raise it."],
    lower: ["land", "Lower", "Hold the mouse button down on the terrain to lower it."],
    smooth: ["land", "Smooth", "Drag over the terrain to make it softer."],
    level: ["land", "Level", "Drag to make the terrain as high as where you start."],
    grow: ["scat", "Let them grow", "Drag where the copies should stand."],
    clear: ["scat", "Clear away", "Drag where there should be no copies."],
  };
const brushOn = () => brush && S.o.find((o) => o.id == brush.id);
function setBrush(tool, id) {
  brush = tool && !(brush?.tool == tool && brush.id == id) ? { tool, id } : null;
  brushAt = null;
  view.classList.toggle("brush", !!brush);
  panel();
  overlay();
  say(brush ? BRUSHES[tool][2] + " The right mouse button still turns the view. Press Esc to stop." : "Stopped painting.");
}
// buttons for the brushes of kind `kind`, and the sliders
function brushUI(F, o, kind) {
  F.append(
    el(
      "div",
      { className: "row" },
      ...Object.entries(BRUSHES)
        .filter(([, q]) => q[0] == kind)
        .map(([k, q]) => {
          const b = el("button", { textContent: q[1], onclick: () => busy || setBrush(k, o.id) });
          b.setAttribute("aria-pressed", brush?.tool == k && brush.id == o.id);
          return b;
        }),
    ),
  );
  // these change nothing in the scene, so they need no undo step
  slider(F, "Brush size", 0.2, 8, 0.1, () => BR.size, (v) => (BR.size = cl(v, 0.05, 40)));
  if (kind == "land") slider(F, "Brush strength", 0.05, 1, 0.05, () => BR.force, (v) => (BR.force = cl(v, 0.01, 2)));
}
// The place under the pointer on what is painted, or null
function brushHit(e, v) {
  const o = brushOn();
  if (!o || (v != "p" && v != "t")) return null;
  const on = isScat(o) ? onOf(o, S.o).filter((q) => q.type != "fx") : [o],
    r = aimRay(e, v, on);
  if (on.length) K.fl = "none";
  else if (v == "t" || K.fl == "none") {
    // a scatter on the floor, also when there is no floor to see
    const t = (o.p[1] - r[1]) / r[4];
    return t > 0 && t < 400 ? { p: [0, 1, 2].map((k) => r[k] + r[k + 3] * t) } : null;
  }
  if (!findHit(...r)) return null;
  return { p: [0, 1, 2].map((k) => r[k] + r[k + 3] * hT), l: [lx, lz] };
}
function brushStart(e, v) {
  const h = brushHit(e, v),
    o = brushOn();
  if (!h) return false;
  brushAt = h;
  if (isScat(o)) {
    const M = o.scat.mask ? un64(o.scat.mask) : new Uint8Array(MASK_N ** 2).fill(255);
    stroke = { M, A: spread(o).area };
  } else {
    o.land = { ...LAND(), k: "hills", r: 0.5, ...o.land }; // older terrain becomes one of the new kinds
    const p = paintOf(o.land) || new Int16Array((FINE_N + 1) ** 2),
      B = landBase(o.land);
    stroke = { p, B, y: (landY(landHeights(o.land), ...h.l) + 1) / 2 };
  }
  stroke.t = performance.now();
  dab(0.05);
  requestAnimationFrame(function go(t) {
    if (mode != "brush" || !stroke) return;
    // it goes on while the button is down, also when the mouse stands still
    dab(cl((t - stroke.t) / 1000, 0.005, 0.1));
    stroke.t = t;
    requestAnimationFrame(go);
  });
  return true;
}
// paints for `sec` seconds where the brush is
function dab(sec) {
  const o = brushOn();
  if (!o || !brushAt) return;
  isScat(o) ? dabMask(o) : dabLand(o, sec);
  touch();
}
function dabMask(o) {
  const { M, A } = stroke,
    [a, b] = areaOn(A, brushAt.p[0], brushAt.p[2]),
    to = brush.tool == "grow" ? 255 : 0,
    N = MASK_N;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const d = Math.hypot((((i + 0.5) / N) * 2 - 1 - a) * A.h[0], (((j + 0.5) / N) * 2 - 1 - b) * A.h[2]) / BR.size,
        f = cl((1 - d) * 4, 0, 1), // a narrow soft edge
        k = j * N + i;
      if (f) M[k] = to ? Math.max(M[k], f * 255) : Math.min(M[k], (1 - f) * 255);
    }
  o.scat.mask = b64(M);
}
function dabLand(o, sec) {
  const { p, B, y } = stroke,
    { tool } = brush,
    [x, z] = brushAt.l,
    N = FINE_N,
    W = N + 1,
    rx = BR.size / o.s[0],
    rz = BR.size / o.s[2],
    // the same speed in the world for low and tall terrain
    up = ((tool == "lower" ? -1 : 1) * BR.force * sec * (1 + BR.size) * H_STEP) / o.s[1],
    // heights in whole numbers like in p
    now = (k) => B[k] * H_STEP + p[k],
    i0 = Math.max(1, Math.floor(((x - rx + 1) / 2) * N)),
    i1 = Math.min(N - 1, Math.ceil(((x + rx + 1) / 2) * N)),
    j0 = Math.max(1, Math.floor(((z - rz + 1) / 2) * N)),
    j1 = Math.min(N - 1, Math.ceil(((z + rz + 1) / 2) * N)),
    old = tool == "smooth" ? p.slice() : null;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(((i / N) * 2 - 1 - x) / rx, ((j / N) * 2 - 1 - z) / rz);
      if (d >= 1) continue;
      const f = (1 - d * d) ** 2,
        k = j * W + i;
      let h = now(k);
      if (tool == "raise" || tool == "lower") h += up * f;
      else {
        const to = old
          ? [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1].reduce((s, q) => s + B[q] * H_STEP + old[q], 0) / 8
          : y * H_STEP;
        h += (to - h) * cl(f * BR.force * sec * (old ? 30 : 12), 0, 1);
      }
      // never through the floor, or far above everything else
      p[k] = Math.round(cl(cl(h, 0, 6 * H_STEP) - B[k] * H_STEP, -32767, 32767));
    }
  o.land.h = b64(new Uint8Array(p.buffer));
}
// a ring on the ground around the pointer, as a list of points in the world
function brushRing() {
  const o = brushOn();
  if (!o || !brushAt) return null;
  const land = isScat(o) ? onOf(o, S.o).find((q) => q.type == "land") : o,
    H = land && !land.rx && !land.rz && made(land).H,
    t = land && (land.ry * PI) / 180;
  return Array.from({ length: 49 }, (_, i) => {
    const x = brushAt.p[0] + BR.size * C((i / 24) * PI),
      z = brushAt.p[2] + BR.size * Si((i / 24) * PI);
    let y = brushAt.p[1];
    if (H) {
      const u = x - land.p[0],
        w = z - land.p[2],
        a = (u * C(t) - w * Si(t)) / land.s[0],
        b = (u * Si(t) + w * C(t)) / land.s[2];
      if (Math.abs(a) < 1 && Math.abs(b) < 1) y = land.p[1] + landY(H, a, b) * land.s[1];
    }
    return [x, y + 0.02, z];
  });
}
