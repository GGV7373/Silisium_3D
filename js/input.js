"use strict";
// ---------- pointer and keyboard ----------
const pt = new Map();
let sx = 0,
  sy = 0,
  mv = false,
  pd = 0,
  pane = null,
  dr = null;
const paneOf = (e) => {
  const r = view.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    return null;
  if (layout != "q" || shown) return shown ? null : layout;
  const R = e.clientX > r.left + r.width / 2,
    B = e.clientY > r.top + r.height / 2;
  return B ? (R ? "p" : "f") : R ? "s" : "t";
};
const elOf = (v) => (v == "p" ? ov : OC[v]),
  uv = (e, v) => {
    const r = elOf(v).getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2,
    ];
  };
const cc = () => {
  const [W, H] = wh();
  return cam(S.cam, W / H);
};
const w2 = (e, v) => {
  const [x, y] = uv(e, v),
    c = OC[v],
    [a, b] = AX[v];
  return [OV.c[a] + (x * OV.s * c.width) / c.height, OV.c[b] + y * OV.s];
};
function at(e, v) {
  K = comp(S);
  if (v == "p") {
    const c = cc();
    hit(...c.e, ...ray(c, ...uv(e, v)));
  } else {
    const [x, y] = w2(e, v);
    K.fl = "none";
    v == "t"
      ? hit(x, 200, y, 0, -1, 0)
      : v == "f"
        ? hit(x, y, -200, 0, 0, 1)
        : hit(200, y, x, -1, 0, 0);
  }
  return hI >= 0 ? K.o[hI].id : null;
}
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
  return Math.round((f + d) * 4) / 4 - f;
}
function begin() {
  const n = selO(),
    k = new Set(n),
    T = [[], [[0, false]], []],
    sn = new Set();
  for (const o of S.o)
    if (!k.has(o) && !(o.g && !solo && sn.has(o.g))) {
      sn.add(o.g);
      const b = o.g && !solo ? bnds(S.o.filter((q) => q.g == o.g)) : bnd(o);
      for (let i = 0; i < 3; i++)
        T[i].push(
          [b[0][i], false],
          [(b[0][i] + b[1][i]) / 2, true],
          [b[1][i], false],
        );
    }
  dr = {
    n,
    b: bnds(n),
    p: n.map((o) => o.p.slice()),
    s: n.map((o) => o.s.slice()),
    tg: T,
    d: [0, 0, 0],
  };
}
const put = (d) =>
  dr.n.forEach((o, i) => {
    for (let j = 0; j < 3; j++) o.p[j] = cl(dr.p[i][j] + d[j], -60, 60);
  });
view.addEventListener("pointerdown", (e) => {
  if (busy || shown) return;
  const v = paneOf(e);
  if (!v) return;
  view.setPointerCapture(e.pointerId);
  pt.set(e.pointerId, e);
  sx = e.clientX;
  sy = e.clientY;
  mv = false;
  if (pt.size == 2) {
    if (dr && mode != "orbit" && mode != "pan") {
      put([0, 0, 0]);
      dr.n.forEach((o, i) => (o.s = dr.s[i].slice()));
    }
    const [a, b] = [...pt.values()];
    pd = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    mode = "zoom";
    return;
  }
  if (pt.size > 2) return;
  pane = v;
  const n = selO(),
    h = at(e, v);
  mode = v == "p" ? "orbit" : "pan";
  if (n.length && !multi && !e.ctrlKey) {
    begin();
    if (v != "p") {
      const [a, b] = AX[v],
        p = w2(e, v),
        B = dr.b,
        k = ppu(v),
        tol = (e.pointerType == "touch" ? 16 : 8) / k;
      dr.w = p;
      if (canSize(n)) {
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
        (h == null || n.some((o) => o.id == h))
      )
        mode = "move";
    } else if (n.some((o) => o.id == h)) mode = "move";
  }
});
view.addEventListener("pointermove", (e) => {
  if (!pt.has(e.pointerId)) return;
  pt.set(e.pointerId, e);
  if (mode == "zoom") {
    if (pt.size < 2) return;
    const [a, b] = [...pt.values()],
      d = Math.max(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), 1);
    if (pane == "p") S.cam.dist = cl((S.cam.dist * pd) / d, 2, 40);
    else OV.s = cl((OV.s * pd) / d, 0.5, 30);
    pd = d;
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
  if (mode == "orbit") {
    S.cam.yaw = ((S.cam.yaw + dx * 0.35 + 540) % 360) - 180;
    S.cam.pitch = cl(S.cam.pitch + dy * 0.3, -8, 85);
    touch();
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
      o = dr.n[0];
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
      let z = Math.max((ed + v - op) * h, 0.05);
      const l = ax != 1 && o.ry % 180 ? 2 - ax : ax;
      o.s[l] = z / 2;
      if (o.type == "sphere" && round) o.s = [z / 2, z / 2, z / 2];
      else if (round && ax != 1 && ["cyl", "cone", "torus"].includes(o.type))
        o.s[0] = o.s[2] = z / 2;
      o.p[ax] = op + (h * z) / 2;
      if (o.type == "sphere" && round && ax != 1) o.p[1] = dr.b[0][1] + z / 2;
    });
    touch();
    $("ff").sync?.();
  }
});
const up = (e) => {
  if (!pt.delete(e.pointerId)) return;
  guide = [];
  if (!mv && mode != "zoom" && e.type == "pointerup")
    select(at(e, pane), e.ctrlKey || e.metaKey);
  const m = mode;
  if (!pt.size) {
    mode = "";
    dr = null;
  } else mode = "zoom";
  if (mv) {
    commit();
    if (m == "move" || m == "size") {
      panel();
    }
    touch();
  }
};
view.addEventListener("pointerup", up);
view.addEventListener("pointercancel", up);
view.addEventListener(
  "wheel",
  (e) => {
    if (busy || shown) return;
    e.preventDefault();
    const v = paneOf(e);
    if (v == "p") {
      S.cam.dist = cl(S.cam.dist * Math.exp(e.deltaY * 0.001), 2, 40);
      change();
    } else if (v) {
      OV.s = cl(OV.s * Math.exp(e.deltaY * 0.001), 0.5, 30);
      overlay();
    }
  },
  { passive: false },
);
addEventListener("keydown", (e) => {
  if ($("help").open) return;
  const k = e.key.toLowerCase(),
    plain = !(e.ctrlKey || e.metaKey || e.altKey);
  if (k == "escape" && busy) return render();
  if (k == "escape" && shown) return $("back").click();
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || busy) return;
  if (plain && k == "r") return render();
  if (plain && k == "f") return center();
  if (plain && k == "?") return $("help").showModal();
  if (plain && k >= "1" && k <= "5")
    return document.querySelectorAll("#vb [data-l]")[k - 1].click();
  if ((e.ctrlKey || e.metaKey) && k == "z") {
    e.preventDefault();
    e.shiftKey ? step(re, un) : step(un, re);
  } else if ((e.ctrlKey || e.metaKey) && k == "y") {
    e.preventDefault();
    step(re, un);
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
    const q = e.altKey ? 0.05 : 0.25,
      n = selO();
    k == "arrowleft"
      ? move(n, -q, 0, 0)
      : k == "arrowright"
        ? move(n, q, 0, 0)
        : e.shiftKey
          ? move(n, 0, k == "arrowup" ? q : -q, 0)
          : move(n, 0, 0, k == "arrowup" ? q : -q);
    change();
    $("ff").sync?.();
  }
});
