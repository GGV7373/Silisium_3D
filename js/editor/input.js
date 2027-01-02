"use strict";
// ---------- pointer and keyboard ----------
// ---------- camera ----------
// move the camera and what it looks at, but never below the floor
function shift(d) {
  const c = eye(),
    low = Math.min(c.t[1], 0.1 - Si((c.pitch * PI) / 180) * c.dist);
  c.t = c.t.map((v, i) => cl(v + d[i], i == 1 ? low : -90, 90));
}
// slide so the scene follows the pointer
function slide(dx, dy) {
  const c = cc(),
    r = ov.getBoundingClientRect(),
    X = (-dx / r.width) * 2 * c.h * eye().dist,
    Y = (dy / r.height) * 2 * c.v * eye().dist;
  shift([0, 1, 2].map((i) => X * c.R[i] + Y * c.U[i]));
}
// turn on the spot, instead of around the scene
function look(dx, dy) {
  const e = cc().e,
    c = eye();
  c.yaw = ((c.yaw + dx * 0.25 * SET.turn + 540) % 360) - 180;
  c.pitch = cl(c.pitch + dy * 0.25 * SET.turn * SET.flip, -60, 85);
  const f = cc().f;
  c.t = e.map((v, i) => v + f[i] * c.dist);
}
// key: [right, up, forward]
const FLY = {
    w: [0, 0, 1],
    s: [0, 0, -1],
    a: [-1, 0, 0],
    d: [1, 0, 0],
    e: [0, 1, 0],
    q: [0, -1, 0],
  },
  held = new Set();
let flyT = 0,
  flyFast = false;
function walk(sec) {
  const y = (eye().yaw * PI) / 180,
    q = cl(eye().dist * 0.45, 1.5, 9) * (flyFast ? 3 : 1) * SET.walk * sec,
    m = [0, 0, 0];
  for (const k of held) FLY[k].forEach((v, i) => (m[i] += v * q));
  shift([m[0] * C(y) + m[2] * Si(y), m[1], m[2] * C(y) - m[0] * Si(y)]);
  change();
}
function hold(k) {
  if (busy || shown || !persp()) return;
  held.add(k);
  if (flyT) return;
  flyT = performance.now();
  requestAnimationFrame(function go(t) {
    if (!held.size || busy || shown) {
      held.clear();
      flyT = 0;
      $("secCamera")?.sync?.();
      return;
    }
    walk(cl((t - flyT) / 1000, 0, 0.1));
    flyT = t;
    requestAnimationFrame(go);
  });
}
for (const b of $("fly").children) {
  const k = b.dataset.k;
  b.onpointerdown = (e) => {
    e.stopPropagation();
    b.setPointerCapture(e.pointerId);
    hold(k);
  };
  b.onpointerup = b.onpointercancel = () => held.delete(k);
  // Enter or Space on a focused button takes one step
  b.onclick = (e) => {
    if (e.detail) return;
    held.add(k);
    walk(0.2);
    held.delete(k);
  };
}
addEventListener("keyup", (e) => {
  held.delete(e.key.toLowerCase());
  flyFast = e.shiftKey;
});
addEventListener("blur", () => held.clear());
// taking over the camera stops a flight that is being shown
for (const e of ["pointerdown", "keydown", "wheel"])
  addEventListener(e, () => stopFlight(), { capture: true, passive: true });
// ---------- pointers ----------
let inPicture = false; // the last press was in the picture, and not on a button
addEventListener("pointerdown", (e) => (inPicture = view.contains(e.target) && !e.target.closest("button")), true);
const pt = new Map();
let sx = 0,
  sy = 0,
  mv = false,
  pd = 0,
  pane = null,
  grab = null, // unselected shape under the pointer
  mid = [0, 0],
  dr = null;
const paneOf = (e) => {
  if (busy || shown) return null; // the views are hidden
  const r = view.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    return null;
  if (layout != "q") return layout;
  return (
    ["p", "t", "f", "s"].find((v) => {
      const q = elOf(v).getBoundingClientRect();
      return e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom;
    }) || null
  );
};
const elOf = (v) => (v == "p" ? ov : OC[v]),
  uv = (e, v) => {
    const r = elOf(v).getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2,
    ];
  };
const midOf = ([a, b]) => [
  (a.clientX + b.clientX) / 2,
  (a.clientY + b.clientY) / 2,
];
const cc = () => {
  const [W, H] = wh();
  return cam(eye(), W / H);
};
const w2 = (e, v) => {
  const [x, y] = uv(e, v),
    c = OC[v],
    [a, b] = AX[v];
  return [OV.c[a] + (x * OV.s * c.width) / c.height, OV.c[b] + y * OV.s];
};
// makes K ready and returns the ray under the pointer
function aimRay(e, v, on = canPick()) {
  K = comp({ w: sight(), o: on, all: S.o });
  // only what is hit matters here
  for (const o of K.o) o.m.paint = null;
  if (v == "p") {
    const c = cc();
    if (K.fl == "clear") K.fl = "none"; // what is under clear water can be picked too
    return [...c.e, ...ray(c, ...uv(e, v))];
  }
  const [x, y] = w2(e, v);
  K.fl = "none";
  return v == "t"
    ? [x, 200, y, 0, -1, 0]
    : v == "f"
      ? [x, y, -200, 0, 0, 1]
      : [200, y, x, -1, 0, 0];
}
// the pointer in the 3D view, as far away as the dot that is pulled
function rigPoint(e) {
  const c = cc(),
    d = ray(c, ...uv(e, "p")),
    t = dot3(sub3(dr.rig.p, c.e), c.f) / dot3(d, c.f);
  return c.e.map((v, i) => v + d[i] * t);
}
function at(e, v) {
  const n = selO(),
    // what the side views do not show cannot be pressed either
    r = aimRay(e, v, v != "p" && onlySel && n.length ? canPick().filter((o) => n.includes(o)) : canPick());
  const near = findHit(...r) ? hT : Infinity,
    rope = ropeNear(e, v, near);
  if (rope != null) return rope;
  if (hI < 0) return hitFx(...r, hT);
  return limbAt(S.o.find((o) => o.id == hO.id), [0, 1, 2].map((i) => r[i] + r[i + 3] * hT))?.id ?? hO.id;
}
// Bullet holes: while `shoot` is on, a click on a shape makes one. The hole joins the
// group of the shape, so they move together. False if the click missed.
function shootAt(e, v) {
  const h = holeAt(aimRay(e, v));
  if (!h) return false;
  if (!hasRoom(1)) return true;
  const t = S.o.find((o) => o.id == h.id);
  if (!t.g) {
    t.g = newG();
    t.gn = t.n || nameOf(t);
  }
  h.o.fx.v = 1 + (S.o.length % 50);
  S.o.push(Object.assign(h.o, { g: t.g, gn: t.gn, l: t.l }));
  settle();
  return true;
}
// Placing: the effects a follow the pointer over the picture until a click puts them there.
// `added` means they are new, so that undo takes them away in one step.
function startPlace(a, added) {
  commit();
  placing = { a, p: a.map((o) => o.p.slice()), b: bnds(a), n: un.length, was: added ? null : last };
  touch(); // a finished image makes room for the scene
}
const PLACE = "Point in the picture and click to place it, or press Esc to leave it here.";
// moves them so the middle of their bottom is at q, or back to where they were
function placeTo(q) {
  const { a, p, b } = placing,
    from = footOf(b);
  a.forEach((o, i) => (o.p = p[i].map((v, k) => (q ? cl(v + q[k] - from[k], -200, 200) : v))));
  touch();
}
function placeAt(e, v) {
  if (v == "f" || v == "s") {
    // these views do not show the depth, so it stays the same
    const q = footOf(placing.b);
    w2(e, v).forEach((x, i) => (q[AX[v][i]] = x));
    return placeTo(q);
  }
  const r = aimRay(e, v, inView().filter((o) => o.type != "fx"));
  if (v == "p" && S.w.floor == "clear") K.fl = "clear"; // on the water, not under it
  const on = findHit(...r);
  // above the horizon there is nothing to stand on: as far away as what the camera looks at
  const t = v == "t" ? (on ? hT : r[1]) : on && hT < 60 ? hT : eye().dist;
  placeTo([0, 1, 2].map((i) => r[i] + r[i + 3] * t));
}
function endPlace(ok) {
  const { n, was } = placing;
  if (!ok) placeTo(null);
  placing = null;
  // moving the camera on the way may have made undo steps of places it only passed
  un.length = Math.min(un.length, n);
  if (ok && was) {
    un.push(was);
    re.length = 0;
  }
  mark();
  commit();
  $("ff").sync?.();
  say(ok ? "Placed. Change the color, amount and more under Shape." : "Left where it was.");
}
view.addEventListener("pointerleave", () => {
  if (placing && !pt.size) placeTo(null);
  if (brush && !pt.size) {
    brushAt = null;
    overlay();
  }
});
// using anything outside the picture stops it
addEventListener("pointerdown", (e) => placing && !view.contains(e.target) && !$("fly").contains(e.target) && endPlace(false), true);
const ppu = (v) => OC[v].clientHeight / 2 / OV.s;
function snapTo(ax, v, refs, thr) {
  let best = thr,
    out = null;
  refs.forEach((r, i) => {
    const mid = refs.length > 1 && i == 1;
    for (const [t, m] of dr.tg[ax]) {
      if (m != mid) continue;
      const d = t - (r + v),
        q = Math.abs(d) * (mid ? 0.25 : 1);
      if (Math.abs(d) < thr && q < best) {
        best = q;
        out = [d, t];
      }
    }
  });
  return out;
}
function snapMove(ax, d, thr, free) {
  if (!snap || free) return d;
  const lo = dr.b[0][ax],
    hi = dr.b[1][ax],
    q = snapTo(ax, d, [lo, (lo + hi) / 2, hi], thr);
  if (q) {
    guide.push([ax, q[1]]);
    return d + q[0];
  }
  const f = ax == 1 ? lo : (lo + hi) / 2;
  return Math.round((f + d) / SET.grid) * SET.grid - f;
}
function begin() {
  const ed = edited();
  // or the model it starts from could go away
  if (ed) commit();
  const n = selO(),
    k = new Set(n),
    T = [[], [[0, false]], []],
    sn = new Set();
  for (const o of inView())
    if (o.type != "fx" && !isScat(o) && !k.has(o) && !(o.g && !solo && sn.has(o.g))) {
      sn.add(o.g);
      const b = o.g && !solo ? bnds(S.o.filter((q) => q.g == o.g)) : bnd(o);
      for (let i = 0; i < 3; i++)
        T[i].push(
          [b[0][i], false],
          [(b[0][i] + b[1][i]) / 2, true],
          [b[1][i], false],
        );
    }
  // points snap to the other points too
  if (ed && edit.look.N < 1000) {
    const on = new Set([...edit.pts, ...edit.twins]);
    editPlaces(Int32Array.from(Array(edit.look.N).keys()).filter((i) => !on.has(i)))[0].forEach((v, i) => T[i % 3].push([v, false]));
  }
  if (ed) return (dr = { n: [], ed: editStart(), b: editBox(), tg: T, d: [0, 0, 0] });
  dr = {
    n,
    b: bnds(n),
    p: n.map((o) => o.p.slice()),
    r: n.map(({ rx, ry, rz }) => ({ rx, ry, rz })),
    s: n.map((o) => o.s.slice()),
    tg: T,
    d: [0, 0, 0],
  };
}
// all shapes move the same way, so a group keeps its form at the edge of the world
const put = (d) => {
  if (dr.ed) return editShift(dr.ed, d, dr.b);
  d = d.map((v, j) => {
    const a = dr.p.map((p) => p[j]);
    return cl(v, -200 - Math.min(...a), 200 - Math.max(...a));
  });
  dr.n.forEach((o, i) => (o.p = dr.p[i].map((v, j) => v + d[j])));
};
view.addEventListener("pointerdown", (e) => {
  if (busy || shown) return;
  const v = paneOf(e);
  if (v && tying && !e.button && !pt.size) return tieAt(e, v);
  if (!v || (shoot && !placing && !e.button && !pt.size && shootAt(e, v))) return;
  view.setPointerCapture(e.pointerId);
  pt.set(e.pointerId, e);
  sx = e.clientX;
  sy = e.clientY;
  mv = false;
  const ed = edited();
  if (pt.size == 2) {
    if (ed) edit.rect = null;
    if (dr && mode != "orbit" && mode != "pan") {
      put([0, 0, 0]);
      dr.n.forEach((o, i) => Object.assign(o, dr.r[i], { s: dr.s[i].slice() }));
      if (dr.rig) for (const q of dr.rig.was) Object.assign(S.o.find((o) => o.id == q.id) || {}, { p: q.p, rx: q.rx, ry: q.ry, rz: q.rz });
    }
    const [a, b] = [...pt.values()];
    pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    mid = midOf([a, b]);
    mode = "zoom";
    return;
  }
  if (pt.size > 2) return;
  pane = v;
  if (brush && !e.button && brushStart(e, v)) {
    mode = "brush";
    grab = null;
    mv = true; // so letting go makes an undo step
    return;
  }
  const n = selO(),
    h = ed ? null : at(e, v);
  mode = v == "p" ? "orbit" : "pan";
  grab = null;
  if (e.button) {
    if (v == "p") mode = e.button == 2 ? "look" : "slide";
    return;
  }
  if (ed && edit.hand) {
    const m = handStart(ed, e, v);
    if (m) {
      mode = m;
      mv = m == "sculpt"; // so letting go makes an undo step
      return;
    }
  }
  if (placing) return; // a click places, and a drag moves the view
  if (ed && (edit.boxing || e.ctrlKey || e.metaKey)) {
    mode = "box";
    const p = pixelOf(e, v);
    edit.rect = [...p, ...p];
    return;
  }
  const dot = v == "p" && !e.ctrlKey && dotUnder(e);
  if (dot) {
    const hips = rigged();
    begin();
    // where the pointer is on the plane through the dot, compared to the dot itself
    dr.rig = { ...dot, hips, was: copy(limbsOf(hips)) };
    dr.rig.off = sub3(dot.p, rigPoint(e));
    mode = "rig";
    return;
  }
  const ar = v == "p" && !e.ctrlKey && arrowAt(e);
  if (ar) {
    begin();
    dr.ar = { ...ar, x: e.clientX, y: e.clientY };
    mode = "axis";
    return;
  }
  const ring = v == "p" && !e.ctrlKey && ringUnder(e);
  if (ring) {
    begin();
    dr.ring = { ...ring, m: pivot(n), deg: 0 };
    mode = "spin";
    return;
  }
  const mine = ed && onChosen(ed, e, v);
  if (ed ? edit.on.size : n.length && !multi && !e.ctrlKey && !n.every((o) => pinned(o))) {
    begin();
    if (v != "p") {
      const [a, b] = AX[v],
        p = w2(e, v),
        B = dr.b,
        k = ppu(v),
        tol = (e.pointerType == "touch" ? 16 : 8) / k;
      dr.w = p;
      if (ed ? edit.pts.length > 1 : canSize(n)) {
        let bd = tol;
        for (const q of HN) {
          const d = Math.hypot(
            p[0] - (B[0][a] + B[1][a] + q[0] * (B[1][a] - B[0][a])) / 2,
            p[1] - (B[0][b] + B[1][b] - q[1] * (B[0][b] - B[1][b]) * 1) / 2,
          );
          if (d < bd) {
            bd = d;
            mode = "size";
            dr.h = q;
          }
        }
      }
      if (
        mode != "size" &&
        p[0] > B[0][a] - tol / 2 &&
        p[0] < B[1][a] + tol / 2 &&
        p[1] > B[0][b] - tol / 2 &&
        p[1] < B[1][b] + tol / 2 &&
        (ed ? mine : h == null || n.some((o) => o.id == h))
      )
        mode = "move";
    } else if (ed ? mine : !studio && n.some((o) => o.id == h)) mode = "move";
  }
  if (mode == "orbit") {
    if (e.shiftKey) mode = "slide";
    else if (!ed && !studio && !multi && !e.ctrlKey) grab = h;
  }
});
view.addEventListener("pointermove", (e) => {
  if (placing && !pt.size) {
    const v = paneOf(e);
    if (v) placeAt(e, v);
    return;
  }
  if (brush && !pt.size) {
    const v = paneOf(e);
    brushAt = v && brushHit(e, v);
    return overlay();
  }
  if (sculpting() && (!pt.size || mode == "sculpt")) {
    const ed = edited(),
      v = pt.size ? pane : paneOf(e);
    if (ed) {
      const was = edit.tip;
      if (v) handAt(ed, e, v);
      else edit.tip = null;
      // beside the shape a stroke waits where it was
      if (pt.size && !edit.tip) edit.tip = was;
    }
    if (!pt.size) return overlay();
  }
  if (!pt.has(e.pointerId)) return;
  pt.set(e.pointerId, e);
  if (mode == "sculpt") return;
  if (mode == "brush") {
    brushAt = brushHit(e, pane) || brushAt;
    return;
  }
  if (mode == "zoom") {
    if (pt.size < 2) return;
    const [a, b] = [...pt.values()],
      d = Math.max(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), 1);
    if (pane == "p") eye().dist = cl((eye().dist * pd) / d, 2, 40);
    else OV.s = cl((OV.s * pd) / d, 0.5, 30);
    pd = d;
    // two fingers also slide the view
    const q = midOf([a, b]),
      mx = q[0] - mid[0],
      my = q[1] - mid[1];
    mid = q;
    if (pane == "p") slide(mx, my);
    else {
      OV.c[AX[pane][0]] -= mx / ppu(pane);
      OV.c[AX[pane][1]] += my / ppu(pane);
    }
    mv = true;
    touch();
    return;
  }
  if (!mv && Math.hypot(e.clientX - sx, e.clientY - sy) < 5) return;
  const dx = e.clientX - sx,
    dy = e.clientY - sy;
  mv = true;
  sx = e.clientX;
  sy = e.clientY;
  guide = [];
  const free = e.altKey;
  if (mode == "knife") {
    edit?.line?.splice(2, 2, ...pixelOf(e, pane));
    return overlay();
  }
  if (mode == "box") {
    edit?.rect?.splice(2, 2, ...pixelOf(e, pane));
    return overlay();
  }
  if (grab != null) {
    // dragging a shape that is not selected selects and moves it
    select(grab);
    grab = null;
    if (selO().every((o) => pinned(o))) {
      // it stands where its ground is, so the view turns instead
      say("These copies follow what they stand on. Move that to move them.");
      mode = "orbit";
    } else {
      begin();
      mode = "move";
    }
  }
  if (mode == "orbit") {
    eye().yaw = ((eye().yaw + dx * 0.35 * SET.turn + 540) % 360) - 180;
    eye().pitch = cl(
      eye().pitch + dy * 0.3 * SET.turn * SET.flip,
      Math.min(-8, eye().pitch),
      85,
    );
    touch();
  } else if (mode == "look") {
    look(dx, dy);
    touch();
  } else if (mode == "slide") {
    slide(dx, dy);
    touch();
  } else if (mode == "rig") {
    const { hips, was, k, off } = dr.rig;
    if (hips.act) {
      delete hips.act;
      say("The movement is off now, so the pose can stay.");
    }
    pull(hips, was, k, rigPoint(e).map((v, i) => v + off[i]));
    touch();
  } else if (mode == "axis") {
    const { i, u, x, y } = dr.ar,
      d = [0, 0, 0];
    d[i] = snapMove(
      i,
      ((e.clientX - x) * u[0] + (e.clientY - y) * u[1]) /
        (u[0] ** 2 + u[1] ** 2),
      0.12,
      free,
    );
    put(d);
    touch();
    $("ff").sync?.();
  } else if (mode == "spin") {
    // follows the ring: how many pixels one radian is where the pointer is now
    const q = dr.ring,
      g = handles(q.m),
      [a, b] = [0, 0.01].map((d) => ringAt(g, q.m, q.i, q.a + d).p);
    if (!a || !b) return;
    const ux = (b[0] - a[0]) / 0.01,
      uy = (b[1] - a[1]) / 0.01,
      // the ends of a ring seen from its side hardly move on the screen
      t = (dx * ux + dy * uy) / Math.max(ux * ux + uy * uy, (g.len * 0.4) ** 2);
    q.a += t;
    q.deg += (t * 180) / PI;
    const deg = snap && !free ? Math.round(q.deg / SET.deg) * SET.deg : Math.round(q.deg);
    if (dr.ed) editBy(dr.ed, deg % 360 && rotOf({ rx: 0, ry: 0, rz: 0, [["rx", "ry", "rz"][q.i]]: deg }), q.m);
    else {
      put([0, 0, 0]);
      dr.n.forEach((o, i) => Object.assign(o, dr.r[i]));
      spinBy(dr.n, q.m, q.i, deg);
    }
    say("Turned " + deg + "° around " + "XYZ"[q.i] + "." + (snap ? " Hold Alt for single degrees." : ""));
    touch();
    $("ff").sync?.();
  } else if (mode == "pan") {
    const k = ppu(pane),
      [a, b] = AX[pane];
    OV.c[a] -= dx / k;
    OV.c[b] += dy / k;
    overlay();
  } else if (mode == "move" && pane == "p") {
    const c = cc(),
      m = [0, 1, 2].map((i) => (dr.b[0][i] + dr.b[1][i]) / 2 + dr.d[i]),
      D = Math.max(
        1,
        (m[0] - c.e[0]) * c.f[0] +
          (m[1] - c.e[1]) * c.f[1] +
          (m[2] - c.e[2]) * c.f[2],
      ),
      r = ov.getBoundingClientRect(),
      X = (dx / r.width) * 2 * c.h * D,
      Y = (dy / r.height) * 2 * c.v * D,
      d = dr.d;
    if (e.shiftKey) d[1] -= Y;
    else {
      const l = Math.hypot(c.f[0], c.f[2]) || 1,
        q = Y / Math.max(Math.abs(c.f[1]), 0.4);
      d[0] += X * c.R[0] - (q * c.f[0]) / l;
      d[2] += X * c.R[2] - (q * c.f[2]) / l;
    }
    put(
      e.shiftKey
        ? [d[0], snapMove(1, d[1], 0.12, free), d[2]].map((v, i) =>
            i == 1 ? v : snapMove(i, v, 0.12, free),
          )
        : [
            snapMove(0, d[0], 0.12, free),
            dr.d[1] ? snapMove(1, d[1], 0.12, free) : 0,
            snapMove(2, d[2], 0.12, free),
          ],
    );
    touch();
    $("ff").sync?.();
  } else if (mode == "move") {
    const p = w2(e, pane),
      [a, b] = AX[pane],
      t = 10 / ppu(pane),
      d = [0, 0, 0];
    d[a] = snapMove(a, p[0] - dr.w[0], t, free);
    d[b] = snapMove(b, p[1] - dr.w[1], t, free);
    put(d);
    touch();
    $("ff").sync?.();
  } else if (mode == "size") {
    const p = w2(e, pane),
      t = 10 / ppu(pane),
      o = dr.n[0],
      // for points: how much wider, and the place that stays
      f = [1, 1, 1],
      stay = [0, 0, 0];
    [0, 1].forEach((i) => {
      const h = i ? dr.h[1] : dr.h[0];
      if (!h) return;
      const ax = AX[pane][i],
        ed = dr.b[h > 0 ? 1 : 0][ax],
        op = dr.b[h > 0 ? 0 : 1][ax];
      let v = p[i] - dr.w[i];
      if (snap && !free) {
        const q = snapTo(ax, v, [ed], t);
        if (q) {
          v += q[0];
          guide.push([ax, q[1]]);
        } else v = Math.round((ed + v) * 20) / 20 - ed;
      }
      if (dr.ed) {
        // flat along this way, so there is nothing to make wider
        if (Math.abs(ed - op) < 1e-4) return;
        f[ax] = Math.max((ed + v - op) / (ed - op), 0);
        stay[ax] = op;
        return;
      }
      let z = Math.max((ed + v - op) * h, 0.05);
      const l = ax != 1 && o.ry % 180 ? 2 - ax : ax;
      o.s[l] = z / 2;
      if (o.type == "sphere" && round) o.s = [z / 2, z / 2, z / 2];
      else if (round && ax != 1 && ["cyl", "cone", "torus", "tube", "dome", "turn"].includes(o.type))
        o.s[0] = o.s[2] = z / 2;
      o.p[ax] = op + (h * z) / 2;
      if (o.type == "sphere" && round && ax != 1) o.p[1] = dr.b[0][1] + z / 2;
    });
    if (dr.ed) editBy(dr.ed, wider(f), stay);
    touch();
    $("ff").sync?.();
  }
});
const up = (e) => {
  if (!pt.delete(e.pointerId)) return;
  guide = [];
  if (!busy && !mv && !e.button && !["zoom", "axis", "brush", "rig", "knife", "sculpt"].includes(mode) && e.type == "pointerup") {
    if (placing) {
      placeAt(e, pane);
      endPlace(true);
    } else if (edited()) ["size", "spin"].includes(mode) || editClick(edited(), e, pane, mode == "box" ? e.ctrlKey || e.metaKey || multi : multi);
    else select(at(e, pane), e.ctrlKey || e.metaKey);
  }
  const m = mode;
  if (m == "knife" && edited() && edit.line) {
    if (mv && e.type == "pointerup") knifeCut(pane);
    edit.line = null;
    overlay();
  }
  if (m == "box" && edited() && edit.rect) {
    if (mv && e.type == "pointerup") editRect(edited(), pane, e.ctrlKey || e.metaKey || multi);
    edit.rect = null;
    overlay();
  }
  paintEnd();
  stroke = null;
  const dropped = mv && ["move", "axis", "spin"].includes(m) && pt.size == 0 ? droppedNow(dr?.n) : null;
  if (!pt.size) {
    mode = "";
    dr = null;
  } else mode = "zoom";
  if (mv) {
    commit();
    if (["move", "size", "axis", "spin", "brush", "rig", "sculpt"].includes(m)) panel();
    else $("secCamera")?.sync?.();
    touch();
    if (dropped) showSwing(dropped, [0, 0]);
  }
};
view.addEventListener("pointerup", up);
view.addEventListener("pointercancel", up);
// the right and middle buttons steer the camera; a finished image keeps its menu
view.addEventListener("contextmenu", (e) => {
  if (!shown) e.preventDefault();
});
view.addEventListener("mousedown", (e) => {
  if (e.button == 1) e.preventDefault();
});
view.addEventListener("dblclick", (e) => {
  if (!shoot && !brush && !edited() && !busy && !shown && paneOf(e) == "p" && at(e, "p") != null) center();
});
view.addEventListener(
  "wheel",
  (e) => {
    if (busy || shown) return;
    e.preventDefault();
    const v = paneOf(e);
    if (v == "p") {
      eye().dist = cl(eye().dist * Math.exp(e.deltaY * 0.001 * SET.zoom), 2, 40);
      change();
    } else if (v) {
      OV.s = cl(OV.s * Math.exp(e.deltaY * 0.001 * SET.zoom), 0.5, 30);
      overlay();
    }
  },
  { passive: false },
);
addEventListener("keydown", (e) => {
  if ($("help").open || $("prefs").open || $("rend").open || $("pose").open || $("projects").open || $("ask").open || $("word").open) return;
  const k = e.key.toLowerCase(),
    plain = !(e.ctrlKey || e.metaKey || e.altKey);
  if (part) {
    if (k == "escape") {
      endPart();
      say("Nothing was rendered.");
    }
    return;
  }
  // only the keys that move the camera can be used while placing
  if (placing && !["shift", "control", "alt", "meta"].includes(k) && !(plain && Object.hasOwn(FLY, k))) {
    endPlace(false);
    if (k == "escape") return;
  }
  if (k == "escape" && busy) return render();
  if (k == "escape" && shown) return $("back").click();
  if (k == "escape" && tying) return (tying = null), say("The rope is as before.");
  if (k == "escape" && shoot) return holeB.click();
  if (k == "escape" && brush) return setBrush();
  const ed = edited();
  if (k == "escape" && ed && edit.hand) return setHand();
  if (k == "escape" && ed) return setEdit(false);
  // elsewhere Tab goes to the next button, as on every page
  if (k == "tab" && plain && !e.shiftKey && FULL && inPicture && !busy && !studio && sel != null) {
    e.preventDefault();
    return setEdit();
  }
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || busy) return;
  if (ed && editKeys(e, k)) return;
  flyFast = e.shiftKey;
  if (plain && Object.hasOwn(FLY, k)) return hold(k);
  // the other keys change the scene, which is not shown
  if (studio && !/^[fyzsr?]$/.test(k)) return;
  if (plain && k == "r") {
    // or the same key press could reach the window that opens
    e.preventDefault();
    return askRender();
  }
  if (plain && k == "f") return center();
  if (plain && k == "t") return turnB.click();
  if (plain && k == "h") return $("hide").click();
  if (plain && k == "?") return $("help").showModal();
  if (plain && k >= "1" && k <= "5")
    return document.querySelectorAll("#vb [data-l]")[k - 1].click();
  if ((e.ctrlKey || e.metaKey) && k == "z") {
    e.preventDefault();
    e.shiftKey ? step(re, un) : step(un, re);
  } else if ((e.ctrlKey || e.metaKey) && k == "y") {
    e.preventDefault();
    step(re, un);
  } else if (APP && (e.ctrlKey || e.metaKey) && k == "s") {
    e.preventDefault();
    saveScene(e.shiftKey);
  } else if ((e.ctrlKey || e.metaKey) && k == "d") {
    e.preventDefault();
    dup();
  } else if (k == "delete" || k == "backspace") {
    e.preventDefault();
    del();
  } else if (
    k.startsWith("arrow") &&
    selO().length &&
    !e.target.closest("[role=tablist]")
  ) {
    e.preventDefault();
    const q = e.altKey ? 0.05 : +SET.grid,
      n = selO(),
      s = k == "arrowup" || k == "arrowright" ? q : -q,
      // in the 3D view, arrows follow the way the camera looks
      a = layout == "p" ? (Math.round(eye().yaw / 90) * PI) / 2 : 0,
      c = Math.round(C(a)) * s,
      f = Math.round(Si(a)) * s,
      go = (x, y, z) => (ed ? editNudge(ed, [x, y, z]) : move(n, x, y, z));
    k == "arrowleft" || k == "arrowright"
      ? go(c, 0, -f)
      : e.shiftKey
        ? go(0, s, 0)
        : go(f, 0, c);
    change();
    $("ff").sync?.();
  }
});
