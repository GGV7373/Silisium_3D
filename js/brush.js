"use strict";
// ---------- painting with the mouse ----------
// While `brush` is on, dragging on a terrain raises or lowers it, or dragging where a scatter
// is paints where its copies stand. { tool, id }: a key in BRUSHES and the shape it changes.
let brush = null,
  brushAt = null, // where the pointer is: the place in the world
  stroke = null; // what is needed while the button is down
const PB = { c: "#2fa84f", size: 0.15, force: 0.6, soft: 0.5 }, // the brush for paint
  SWATCH = ["#ffffff", "#111111", "#d9302a", "#f08a24", "#f5d327", "#2fa84f", "#2f9fd9", "#2b46c4", "#8a35c4", "#e85fa8", "#7a4a26", "#8a8a8a"];
const BR = { size: 1.2, force: 0.5 }, // kept while the page is open
  BRUSHES = {
    raise: ["land", "Raise", "Hold the mouse button down on the terrain to raise it."],
    lower: ["land", "Lower", "Hold the mouse button down on the terrain to lower it."],
    smooth: ["land", "Smooth", "Drag over the terrain to make it softer."],
    level: ["land", "Level", "Drag to make the terrain as high as where you start."],
    grow: ["scat", "Let them grow", "Drag where the copies should stand."],
    clear: ["scat", "Clear away", "Drag where there should be no copies."],
    paint: ["paint", "Paint", "Drag over any shape to paint it."],
    erase: ["paint", "Erase", "Drag over paint to take it away."],
  };
const painting = () => BRUSHES[brush?.tool]?.[0] == "paint";
const brushOn = () => brush && S.o.find((o) => o.id == brush.id);
function setBrush(tool, id) {
  brush = tool && !(brush?.tool == tool && brush.id == id) ? { tool, id } : null;
  brushAt = null;
  $("paint").setAttribute("aria-pressed", painting());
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
  if (kind == "paint") return;
  // these change nothing in the scene, so they need no undo step
  slider(F, "Brush size", 0.2, 8, 0.1, () => BR.size, (v) => (BR.size = cl(v, 0.05, 40)));
  if (kind == "land") slider(F, "Brush strength", 0.05, 1, 0.05, () => BR.force, (v) => (BR.force = cl(v, 0.01, 2)));
}
// The place under the pointer on what is painted, or null
function brushHit(e, v) {
  if (painting()) return paintHit(e, v);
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
  if (painting()) return paintStart();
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
  if (painting()) return paintRing();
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
// ---------- paint on any surface ----------
// The shape that has the paint for o: a person has it for all the pieces
const canvasOf = (o) => (o?.limb && !o.worn ? limbsOf(o).find((q) => q.who) : o);
// how large 1 is in the numbers of the paint, along each axis
const paintSize = (o) => (o.limb && !o.worn ? Array(3).fill((formOf(o.who).u * o.s[1]) / formOf(o.who).at.hips.s[1]) : o.worn?.s || o.s);
function paintHit(e, v) {
  const r = aimRay(e, v, canPick().filter((o) => o.type != "fx" && !isScat(o)));
  if (!findHit(...r) || hI < 0) return null;
  const hit = S.o.find((o) => o.id == hO.id),
    o = canvasOf(hit);
  // eyes and glasses are not a part of the body
  if (!o || (hit.limb && !hO.mesh?.rest)) return null;
  return { o, on: hP, p: [0, 1, 2].map((k) => r[k] + r[k + 3] * hT), n: [hx, hy, hz], to: r.slice(3) };
}
// an empty box of cells around shape o
function blankPaint(o) {
  let lo = [-1, -1, -1],
    hi = [1, 1, 1];
  if (o.limb && !o.worn) {
    const { ref, parts } = bodyData();
    lo = [1e9, 1e9, 1e9];
    hi = [-1e9, -1e9, -1e9];
    for (const T of [parts.skin, parts.tights, parts.skirt, parts.hair])
      for (const i of T)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], ref[i * 3 + c]);
          hi[c] = Math.max(hi[c], ref[i * 3 + c]);
        }
  } else {
    const M = made(o) || (o.type == "mesh" && MESH[o.mesh]);
    if (M) [lo, hi] = [Array.from(M.bb.slice(0, 3)), Array.from(M.bb.slice(3, 6))];
  }
  const size = paintSize(o),
    h = lo.map((v, i) => Math.max((hi[i] - v) / 2, 1e-3) * 1.04),
    real = h.map((v, i) => 2 * v * size[i]),
    // a person has more to paint than a ball
    cell = Math.cbrt(real.reduce((s, v) => s * Math.max(v, Math.max(...real) / 40), 1) / (o.limb && !o.worn ? 1.1e6 : 4.5e5)),
    n = real.map((v) => cl(Math.ceil(v / cell), 4, 250));
  return { n, c: lo.map((v, i) => (v + hi[i]) / 2), h, px: new Uint8Array(cellsIn(n) * 4) };
}
function paintStart() {
  commit();
  stroke = { paint: new Map(), was: null };
  paintDab();
  requestAnimationFrame(function go() {
    if (mode != "brush" || !stroke?.paint) return;
    paintDab();
    requestAnimationFrame(go);
  });
  return true;
}
// Paints from where the brush was to where it is
function paintDab() {
  const h = brushAt;
  if (!h?.o || !S.o.includes(h.o)) return;
  const { was } = stroke,
    size = paintSize(h.o),
    far = was?.o == h.o ? Math.hypot(...h.on.map((v, i) => (v - was.on[i]) * size[i])) : 0,
    // a jump is the pointer going behind something
    steps = far && far < PB.size * 8 ? Math.min(Math.ceil(far / (PB.size * 0.3)), 30) : 1;
  for (let i = 1; i <= steps; i++) blot(h.o, steps > 1 ? mix3(was.on, h.on, i / steps) : h.on);
  // the other pieces of a group that the brush reaches
  if (h.o.g && !h.o.limb && !h.o.worn)
    for (const o of S.o)
      if (o != h.o && o.g == h.o.g && !o.limb && !o.worn && o.type != "fx" && !isScat(o) && pickable(o)) {
        const p = turn3(flip3(rotOf(o)), sub3(h.p, o.p));
        if (p.every((v, i) => Math.abs(v) < o.s[i] * 1.5 + PB.size)) blot(o, p.map((v, i) => v / o.s[i]));
      }
  stroke.was = h;
  touch();
}
// one round spot of paint on o
function blot(o, on) {
  let q = stroke.paint.get(o);
  if (!q) {
    const P = paintAt(o.paint);
    if (!P && brush.tool == "erase") return;
    q = P ? { n: P.n, c: P.c, h: P.h, px: P.px.slice() } : blankPaint(o);
    q.key = "live" + o.id;
    LIVE.set(q.key, q);
    stroke.paint.set(o, q);
    o.paint = q.key;
  }
  const { n, c, h, px } = q,
    size = paintSize(o),
    cell = h.map((v, i) => (2 * v * size[i]) / n[i]),
    // never smaller than a cell, or nothing would show
    R = Math.max(PB.size, Math.max(...cell) * 0.75),
    at = on.map((v, i) => ((v - c[i]) / h[i] / 2 + 0.5) * n[i] - 0.5),
    [a, b] = at.map((v, i) => [Math.max(0, Math.ceil(v - R / cell[i])), Math.min(n[i] - 1, Math.floor(v + R / cell[i]))]).reduce(([a, b], [x, y]) => [[...a, x], [...b, y]], [[], []]),
    erase = brush.tool == "erase",
    col = hex(PB.c).map((v) => v * 255),
    force = PB.force >= 1 ? 1 : cl(PB.force ** 2, 0.02, 1);
  for (let z = a[2]; z <= b[2]; z++)
    for (let y = a[1]; y <= b[1]; y++)
      for (let x = a[0]; x <= b[0]; x++) {
        const d = Math.hypot((x - at[0]) * cell[0], (y - at[1]) * cell[1], (z - at[2]) * cell[2]) / R;
        if (d >= 1) continue;
        const e = cl((1 - d) / Math.max(PB.soft, 0.05), 0, 1),
          f = force * e * e * (3 - 2 * e),
          k = ((z * n[1] + y) * n[0] + x) * 4;
        for (let i = 0; i < 4; i++) {
          const v = px[k + i],
            to = erase ? 0 : i < 3 ? col[i] : 255,
            w = (to - v) * f;
          // always a step on the way, or it would never get there
          px[k + i] = v + (w > 0 ? Math.ceil(w) : Math.floor(w));
        }
      }
  // another view of the same cells tells the preview that they are new
  q.px = new Uint8Array(px.buffer);
}
// the paint gets a name of its own when the button is let go
function paintEnd() {
  if (!stroke?.paint) return;
  for (const [o, q] of stroke.paint) {
    LIVE.delete(q.key);
    if (q.px.some((v) => v)) {
      const { n, c, h, px } = q;
      o.paint = newPaint({ n, c, h, z: packCells(px) });
      keepCells(o.paint, { key: o.paint, px, n, c, h });
    } else delete o.paint;
  }
}
function paintRing() {
  if (!brushAt?.n) return null;
  const { p, n } = brushAt,
    a = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    unit = (v) => v.map((q) => q / (Math.hypot(...v) || 1)),
    cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    u = unit(cross(n, a)),
    w = cross(n, u);
  return Array.from({ length: 33 }, (_, i) => [0, 1, 2].map((k) => p[k] + n[k] * 0.01 + PB.size * (u[k] * C((i / 16) * PI) + w[k] * Si((i / 16) * PI))));
}
// the settings for paint, in the Texture tab
function paintUI(T, n) {
  if (!FULL) return;
  const D = sec(T, "Paint", "Paint with a brush"),
    c = el("input", { type: "color", id: "paintc", value: PB.c });
  c.oninput = () => (PB.c = c.value);
  D.append(el("p", { textContent: "Drag over anything in the picture: shapes, models, skin or cloth. Paint follows a body that moves." }));
  brushUI(D, {}, "paint");
  field(D, "Paint color", c);
  D.append(
    el(
      "div",
      { className: "row swatches" },
      ...SWATCH.map((v) => {
        const b = el("button", { title: v, onclick: () => (c.value = PB.c = v) });
        b.setAttribute("aria-label", "Paint with " + v);
        b.style.background = v;
        return b;
      }),
    ),
  );
  slider(D, "Brush size", 0.02, 1.5, 0.01, () => PB.size, (v) => (PB.size = cl(v, 0.01, 20)));
  slider(D, "Strength", 0.05, 1, 0.05, () => PB.force, (v) => (PB.force = cl(v, 0.05, 1)));
  slider(D, "Soft edge", 0, 1, 0.05, () => PB.soft, (v) => (PB.soft = cl(v, 0, 1)));
  const solid = n.filter((o) => o.type != "fx" && !isScat(o));
  if (solid.some((o) => o.paint))
    D.append(
      el("button", {
        textContent: "Remove all paint",
        onclick() {
          if (busy) return;
          for (const o of solid) delete o.paint;
          settle();
        },
      }),
    );
  if (solid.some(hasHue))
    D.append(
      el("p", { textContent: "The colors change in the video. What you change now is kept at the time that is shown." }),
      el("button", {
        textContent: "Stop changing color",
        onclick() {
          if (busy) return;
          commit();
          for (const o of solid) delete o.hue;
          settle();
          say("It keeps the colors it has now.");
        },
      }),
    );
  else D.append(el("p", { textContent: "To change colors or paint in a video: press Animate and Add moment, turn on Record changes, go to another time and paint or choose a color there." }));
}
