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
function pick(h, l, opt, get, set) {
  const id = "p" + h.id + fid++,
    s = el("select", { id });
  for (const k in opt)
    s.append(el("option", { value: k, textContent: opt[k] }));
  s.value = get();
  s.onchange = () => {
    set(s.value);
    panel();
    change();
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
    } else out.push([o, TY[o.type]]);
  }
  const c = {};
  return out.map(([o, n]) => [
    o,
    (o.type == "mesh" && !o.g && o.n) || n + " " + (c[n] = (c[n] || 0) + 1),
  ]);
}
function list() {
  const n = new Set(selO());
  $("list").replaceChildren(
    ...rowsL().map(([o, t]) => {
      const b = el("button", { textContent: t });
      b.setAttribute(
        "aria-pressed",
        n.has(o) || (!!o.g && [...n].some((q) => q.g == o.g)),
      );
      b.onclick = () => {
        select(o.id);
        if (!multi) {
          focus();
          overlay();
        }
      };
      return b;
    }),
  );
}
function onTop(F, n) {
  const r = rowsL().filter(
    ([o]) => !n.includes(o) && !(o.g && n.some((q) => q.g == o.g)),
  );
  if (!r.length) return;
  const opt = { "": "Choose shape …" };
  for (const [o, t] of r) opt[o.id] = t;
  pick(
    F,
    "Place on",
    opt,
    () => "",
    (v) => {
      const t = S.o.find((o) => o.id == v);
      if (!t) return;
      const A = bnds(t.g ? S.o.filter((o) => o.g == t.g) : [t]),
        B = bnds(n);
      move(
        n,
        (A[0][0] + A[1][0] - B[0][0] - B[1][0]) / 2,
        A[1][1] - B[0][1],
        (A[0][2] + A[1][2] - B[0][2] - B[1][2]) / 2,
      );
    },
  );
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
  F.append(h2("Size"));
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
      if (!T.length || m < (b[1][1] - b[0][1]) * 0.4) {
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
    n[0].gn == "Portal"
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
  let a0 = 0;
  slider(
    F,
    "Turn",
    -180,
    180,
    1,
    () => a0,
    (v) => {
      const x = mid(0),
        z = mid(2),
        d = ((v - a0) * PI) / 180;
      a0 = v;
      for (const o of n) {
        const p = o.p[0] - x,
          q = o.p[2] - z;
        o.p[0] = x + p * C(d) + q * Si(d);
        o.p[2] = z - p * Si(d) + q * C(d);
        o.ry = ((((o.ry + (d * 180) / PI + 540) % 360) + 360) % 360) - 180;
        if (Math.abs(o.ry - Math.round(o.ry)) < 1e-6) o.ry = Math.round(o.ry);
      }
    },
  );
  F.append(
    h2("Parts"),
    el(
      "div",
      { className: "row" },
      ...n.map((o, i) =>
        el("button", {
          textContent: i + 1 + ". " + TY[o.type],
          onclick() {
            sel = o.id;
            ms.clear();
            solo = true;
            panel();
            overlay();
            say(
              TY[o.type] +
                " selected on its own. Changes only affect this part.",
            );
          },
        }),
      ),
    ),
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
    X = $("fo");
  for (const e of [F, T, Q, X]) e.replaceChildren();
  const N = selO();
  for (const e of [F, T, Q, X]) {
    e.sy = [];
    e.sync = null;
  }
  if (N.length > 1) groupUI(F, N);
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
      slider(
        F,
        "Turn",
        -180,
        180,
        1,
        () => o.ry,
        (v) => (o.ry = v),
      );
      slider(
        F,
        "Tilt",
        -180,
        180,
        1,
        () => o.rx,
        (v) => (o.rx = v),
      );
      slider(
        F,
        "Roll",
        -180,
        180,
        1,
        () => o.rz,
        (v) => (o.rz = v),
      );
    }
    const M = o.mat,
      al = (f) => (v) => {
        for (const q of N) f(q.mat, v);
      };
    pick(
      T,
      "Pattern",
      TX,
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
    if (M.tex != "plain" && M.tex != "image")
      color(
        T,
        "Color 2",
        () => M.b,
        al((M, v) => (M.b = v)),
      );
    if (M.tex != "plain")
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
      al((M, v) => (M.refl = v)),
    );
    slider(
      T,
      "Transparency",
      0,
      0.98,
      0.01,
      () => M.glass,
      al((M, v) => (M.glass = v)),
    );
    slider(
      T,
      "Gloss",
      0,
      1.2,
      0.05,
      () => M.gloss,
      al((M, v) => (M.gloss = v)),
    );
  } else {
    F.append(
      el("p", {
        textContent: "Click a shape in the image or the list to edit it.",
      }),
    );
    T.append(none());
  }
  const names = Object.fromEntries(
    Object.entries(SKIES).map(([k, v]) => [k, v.n]),
  );
  pick(
    Q,
    "Type",
    names,
    () => w.sky,
    (v) => (w.sky = v),
  );
  slider(
    Q,
    "Clouds",
    0,
    1,
    0.05,
    () => w.clouds,
    (v) => (w.clouds = v),
  );
  slider(
    Q,
    "Mountains",
    0,
    1.5,
    0.05,
    () => w.mount,
    (v) => (w.mount = v),
  );
  check(
    Q,
    "Stars",
    () => w.stars,
    (v) => (w.stars = v),
  );
  Q.append(h2("Planet"));
  slider(
    Q,
    "Size",
    0,
    0.5,
    0.01,
    () => w.planet,
    (v) => (w.planet = v),
  );
  slider(
    Q,
    "Direction",
    -180,
    180,
    1,
    () => w.paz,
    (v) => (w.paz = v),
  );
  slider(
    Q,
    "Height",
    0,
    60,
    1,
    () => w.palt,
    (v) => (w.palt = v),
  );
  color(
    Q,
    "Color",
    () => w.pcol,
    (v) => (w.pcol = v),
  );
  Q.append(h2("Sun"));
  slider(
    Q,
    "Direction",
    -180,
    180,
    1,
    () => w.saz,
    (v) => (w.saz = v),
  );
  slider(
    Q,
    "Height",
    3,
    88,
    1,
    () => w.salt,
    (v) => (w.salt = v),
  );
  Q.append(h2("Floor"));
  pick(
    Q,
    "Type",
    FL,
    () => w.floor,
    (v) => (w.floor = v),
  );
  color(
    Q,
    "Color",
    () => w.fa,
    (v) => (w.fa = v),
  );
  color(
    Q,
    "Color 2",
    () => w.fb,
    (v) => (w.fb = v),
  );
  slider(
    Q,
    "Reflection",
    0,
    1,
    0.01,
    () => w.frefl,
    (v) => (w.frefl = v),
  );
  slider(
    Q,
    "Tile size",
    0.3,
    4,
    0.05,
    () => w.ft,
    (v) => (w.ft = v),
  );
  Q.append(h2("Camera"));
  slider(
    Q,
    "Lens",
    0.4,
    2,
    0.05,
    () => S.cam.fov,
    (v) => (S.cam.fov = v),
  );
  slider(
    Q,
    "Aim height",
    0,
    6,
    0.05,
    () => S.cam.t[1],
    (v) => (S.cam.t[1] = v),
  );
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
  pick(
    X,
    "Size",
    SIZES,
    () => OUT.size,
    (v) => {
      OUT.size = v;
      fit();
      store();
    },
  );
  pick(
    X,
    "Colors",
    { 256: "256, like in 1990", 64: "64", 16: "16", 0: "All" },
    () => OUT.cols,
    (v) => {
      OUT.cols = +v;
      store();
    },
  );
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
  for (const i of ["dup", "del", "drop"]) $(i).disabled = !sel;
  const n = selO(),
    g = n.length > 1 && n[0].g && n.every((o) => o.g == n[0].g);
  $("group").textContent = g ? "Ungroup" : "Group";
  $("group").disabled = n.length < 2;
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
function mats() {
  const old = K,
    om = MD;
  $("mats").replaceChildren(
    ...Object.entries(MATS).map(([n, M]) => {
      const c = el("canvas", { width: 56, height: 56 }),
        x = c.getContext("2d"),
        im = x.createImageData(56, 56);
      K = comp({
        w: W0({ planet: 0, stars: false, mount: 0.4, floor: "check", ft: 0.8 }),
        o: [
          {
            id: 1,
            type: "sphere",
            p: [0, 1, 0],
            s: [1, 1, 1],
            ry: 0,
            rx: 0,
            rz: 0,
            mat: M,
          },
        ],
      });
      MD = 3;
      rows(
        im,
        56,
        56,
        cam({ yaw: 0, pitch: 8, dist: 3.2, t: [0, 1, 0], fov: 0.68 }, 1),
        0,
        56,
        1,
      );
      x.putImageData(im, 0, 0);
      const b = el("button", {}, c, n);
      b.onclick = () => {
        const o = cur();
        if (!o) return say("Select a shape first.");
        for (const q of selO()) q.mat = Object.assign({}, M);
        panel();
        change();
      };
      return b;
    }),
  );
  K = old;
  MD = om;
}
