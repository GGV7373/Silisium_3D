"use strict";
const fn = () =>
  (S.name || "silisium").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() ||
  "silisium";
function save(name, data) {
  if (APP) return saveAs(name, data);
  const u = URL.createObjectURL(
      data instanceof Blob
        ? data
        : new Blob([data], { type: "application/json" }),
    ),
    a = el("a", { href: u, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  say(name + " downloaded.");
}
$("savepng").onclick = () =>
  pic instanceof Blob
    ? saveVideo(pic)
    : pic?.toBlob(
        (b) => save(fn() + (b.type == "image/jpeg" ? ".jpg" : ".png"), b),
        pic.bare ? "image/png" : OUT.type,
        0.95,
      );
async function saveVideo(b) {
  const p = await save(fn() + ".webm", b);
  // in the program nothing is saved if the user cancels
  if (b == keptPic && (p || !APP)) forgetFilm();
}
const sceneText = () => JSON.stringify({ silisium: 1, S, OUT, mesh: usedMesh(), paint: usedPaint(), own: usedOwn() });
$("savejson").onclick = () => save(fn() + ".json", sceneText());
const num = (v, a, b, d) => (Number.isFinite(v) ? cl(v, a, b) : d),
  hx6 = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
// group names in scenes saved by the old Norwegian version
const OLD_GN = { "S\u00f8yle": "Column", Trapp: "Stairs", Gruppe: "Group" };
function cleanFx(q) {
  const f = fx0(q.k);
  return {
    k: q.k,
    a: hx6(q.a, f.a),
    b: hx6(q.b, f.b),
    n: num(q.n, 0.1, 4, 1),
    r: num(q.r, 0.1, 4, 1),
    s: num(q.s, 0, 4, 1),
    v: Math.round(num(q.v, 1, 999, 1)),
    ...(q.k == "own"
      ? {
          m: Object.hasOwn(MOVES, q.m) ? q.m : f.m,
          d: Object.hasOwn(DOTS, q.d) ? q.d : f.d,
          t: num(q.t, 0, 1, 0),
          g: num(q.g, -1, 1, 0),
          w: num(q.w, 0, 1, f.w),
        }
      : {}),
  };
}
// a logo on top of the pattern, see logo() in comp.rs
const cleanLogo = (q) =>
  typeof q?.src == "string" && /^data:image\//.test(q.src)
    ? {
        logo: {
          src: q.src,
          on: LOGO_SIDES.includes(q.on) ? q.on : "front",
          size: num(q.size, 0.05, 3, 0.6),
          x: num(q.x, -1, 1, 0),
          y: num(q.y, -1, 1, 0),
          turn: num(q.turn, -360, 360, 0),
        },
      }
    : {};
const cleanMat = (M) => ({
  tex: Object.hasOwn(TX, M.tex) ? M.tex : "plain",
  a: hx6(M.a, "#cccccc"),
  b: hx6(M.b, "#444444"),
  refl: num(M.refl, 0, 1, 0),
  glass: num(M.glass, 0, 1, 0),
  gloss: num(M.gloss, 0, 2, 0.5),
  k: num(M.k, 0.05, 20, 1),
  glow: num(M.glow, 0, 1, 0),
  flick: num(M.flick, 0, 1, 0),
  ...(M.oil > 0 ? { oil: num(M.oil, 0, 1, 0) } : {}),
  ...(Object.hasOwn(SHINES, M.shine) && M.shine != "none" ? { shine: M.shine, much: num(M.much, 0, 1, 0.7) } : {}),
  ...(Object.hasOwn(COVERS, M.cover) && M.cover != "none" ? { cover: M.cover, lay: num(M.lay, 0, 1, 0.6) } : {}),
  bend: num(M.bend, 1, 3, BEND),
  blur: num(M.blur, 0, 1, 0),
  bump: Object.hasOwn(BUMPS, M.bump) ? M.bump : "none",
  rise: num(M.rise, 0, 1, 0.5),
  ...(M.tex == "ground" ? { c: hx6(M.c, "#f4f8ff"), rock: num(M.rock, 0, 1, 0.5), snow: num(M.snow, 0, 1, 0.8) } : {}),
  ...(/^data:image\//.test(M.src) ? { src: M.src } : {}),
  ...(SCREENS.includes(M.tex) && typeof M.words == "string" && M.words.trim() ? { words: M.words.slice(0, MAX_WORDS) } : {}),
  ...(SCREENS.includes(M.tex) && num(M.run, -50, 50, 0) ? { run: num(M.run, -50, 50, 0) } : {}),
  ...(FINER_PX.includes(M.px) ? { px: M.px } : {}),
  ...cleanLogo(M.logo),
});
// a lamp that shines down in its own rotation, `wide` degrees. It can be just the number in a file that is written by hand
const cleanSpot = (q) => {
  const wide = typeof q == "object" ? q?.wide : q;
  if (!(wide > 0)) return {};
  const through = q.through != "none" && Object.hasOwn(THROUGH, q.through) ? { through: q.through } : {};
  return { spot: { wide: num(wide, 2, 170, 50), soft: num(q.soft, 0, 1, through.through ? 0.1 : 0.3), ...through } };
};
const MAX_CAMS = 100, // saved cameras in a scene
  MAX_KEYS = 1000, // of one shape in an animation
  MAX_LONG = 3600, // seconds in an animation
  MAX_LAYERS = 50,
  MAX_SHAPES = 1000;
// false, with a message, if n more shapes would be lost the next time the scene is opened
const hasRoom = (n) => {
  const most = FULL ? MAX_SHAPES : WEB.shapes;
  if (S.o.length + n <= most) return true;
  say(FULL ? "A scene can hold 1,000 shapes, so nothing was added." : `The website has room for ${most} shapes, and the app for 1,000. Nothing was added. See Get the app.`);
  return false;
};
// the same for new shapes, which also need an open layer to go in
const canAdd = (n) => {
  if (!layNow().lock) return hasRoom(n);
  say(layNow().n + " is locked, so nothing was added. Unlock it or press another one under Layers.");
  return false;
};
// layers with a name and an id of their own
function cleanLayers(a) {
  const ids = new Set();
  return (Array.isArray(a) ? a : [])
    .slice(0, MAX_LAYERS)
    .filter((l) => l?.id > 0 && Number.isInteger(l.id) && !ids.has(l.id) && ids.add(l.id))
    .map((l) => ({
      id: l.id,
      n: String(l.n || "Layer").slice(0, 30),
      ...(l.off === true ? { off: true } : {}),
      ...(l.lock === true ? { lock: true } : {}),
    }));
}
const v3 = (a, l, h, d) => [0, 1, 2].map((i) => num(a?.[i], l, h, d));
function cleanCam(q) {
  const c = CAM();
  for (const k of ["yaw", "pitch", "dist", "fov", "lens", "focus"])
    c[k] = num(q?.[k], -1e4, 1e4, c[k]);
  c.dist = cl(c.dist, 1.5, 50);
  c.fov = cl(c.fov, 0.2, 3);
  c.lens = cl(c.lens, 0, 1);
  c.focus = cl(c.focus, 0, 200);
  c.t = v3(q?.t, -100, 100, 1);
  return c;
}
function clean(q) {
  const w = W0();
  for (const k in w) {
    let v = q.w?.[k];
    // haze was only on or off in older scenes
    if (k == "haze" && typeof v == "boolean") v = +v;
    if (typeof v != typeof w[k]) continue;
    w[k] =
      typeof v == "number"
        ? num(v, -360, 360, w[k])
        : k == "sky"
          ? Object.hasOwn(SKIES, v)
            ? v
            : w[k]
          : k == "floor"
            ? Object.hasOwn(FL, v)
              ? v
              : w[k]
            : typeof v == "string"
              ? hx6(v, w[k])
              : v;
  }
  w.planet = cl(w.planet, 0, 0.6);
  w.bars = Math.round(cl(w.bars, 0, 20));
  w.city = cl(w.city, 0, 1.5);
  w.ft = Math.max(w.ft, 0.1);
  w.haze = cl(w.haze, 0, 3);
  w.halo = cl(w.halo, 0, 1);
  return {
    name: String(q.name || "scene").slice(0, 60),
    w,
    cam: cleanCam(q.cam),
    cams: (Array.isArray(q.cams) ? q.cams : []).slice(0, MAX_CAMS).map((v) => ({
      n: String(v?.n ?? "Camera").slice(0, 30),
      ...cleanCam(v),
    })),
    ...(q.film?.long > 0 ? { film: { long: secOf(num(q.film.long, 0.1, MAX_LONG, LONG)), cam: cleanKeys(q.film.cam, (c) => c && typeof c == "object" && cleanCam(c)) } } : {}),
    layers: cleanLayers(q.layers),
    ...(Number.isInteger(q.lay) ? { lay: q.lay } : {}),
    o: cleanShapes(q.o, MAX_SHAPES),
  };
}
const usable = (o) =>
  Object.hasOwn(TY, o?.type) &&
  (o.type != "mesh" || MESH[o.mesh]) &&
  (o.type != "fx" || Object.hasOwn(FX, o.fx?.k)) &&
  (o.type != "scat" || partsIn(o.scat).some(usable)) &&
  (o.type != "part" || Object.hasOwn(OWN, o.part)) &&
  (o.type != "melt" || partsIn(o.melt).some((q) => usable(q) && MELTS.includes(q.type)));
// the shapes inside a scatter, a part or a melted shape, which cannot have such shapes inside again
const partsIn = (t) => (Array.isArray(t?.of) ? t.of : []).filter((q) => q?.type != "scat" && q?.type != "part");
function cleanShapes(a, most) {
  const n = a.slice(0, most).filter(usable),
    ids = new Map(n.map((o, i) => [o.id, i + 1])),
    out = n.map(cleanShape);
  // what scatters stand on has new ids now
  for (const o of out) {
    if (isScat(o)) for (const k of ["on", "not"]) if (o.scat[k]) o.scat[k] = o.scat[k].map((i) => ids.get(i)).filter(Boolean);
    if (isRope(o)) for (const k of ["a", "b"]) if (o.rope[k].on && !(o.rope[k].on = ids.get(o.rope[k].on))) o.rope[k] = o.rope[k].load ? { free: true } : {};
  }
  return out;
}
const cleanScat = (t) => ({
  num: Math.round(num(t.num, 1, MAX_COPIES, 40)),
  size: num(t.size, 0.05, 20, 1),
  vary: num(t.vary, 0, 1, 0.5),
  v: Math.round(num(t.v, 1, 999, 1)),
  lean: t.lean === true,
  on: (Array.isArray(t.on) ? t.on : []).slice(0, MAX_SHAPES),
  of: cleanShapes(partsIn(t), MAX_KIT).map((q) => ({ ...q, id: 0 })),
  ...(Array.isArray(t.along) && t.along.length > 1 ? { along: t.along.slice(0, MAX_PATH).map((p) => v3(p, -1, 1, 0)), wide: num(t.wide, 0, 200, 2) } : {}),
  ...(Array.isArray(t.not) && t.not.length ? { not: t.not.slice(0, MAX_SHAPES) } : {}),
  ...(goodText(t.mask, MASK_N ** 2) ? { mask: t.mask } : {}),
});
const cleanPart = (of) => cleanShapes(partsIn({ of }), MAX_KIT).map((q) => ({ ...q, id: 0 }));
const cleanMelt = (t) => ({
  of: cleanShapes(partsIn(t).filter((q) => MELTS.includes(q?.type)), MAX_MELT).map((q) => ({ ...q, id: 0 })),
  b: v3(t.b, 0.01, 200, 1),
  soft: num(t.soft, 0, 1, 0.35),
  fine: Math.round(num(t.fine, 16, 96, FINE)),
  ...(t.own === true ? { own: true } : {}),
});
const cleanLand = (t) => ({
  v: num(t?.v, 1, 999, 1),
  n: num(t?.n, 0.5, 12, 3),
  ...(num(t?.slope, 0, 1, 0) ? { slope: num(t.slope, 0, 1, 0) } : {}),
  ...(Object.hasOwn(LANDS, t?.k)
    ? { k: t.k, r: num(t.r, 0, 1, 0.5), ...(goodText(t.h, (FINE_N + 1) ** 2 * 2) ? { h: t.h } : {}) }
    : {}),
});
// true if t is base64 text with n bytes
function goodText(t, n) {
  try {
    return typeof t == "string" && un64(t).length == n;
  } catch {
    return false;
  }
}
function cleanShape(o, i) {
  return {
    id: i + 1,
    type: o.type,
    ...(o.type == "mesh"
      ? { mesh: o.mesh, n: String(o.n || "Model").slice(0, 40) }
      : {}),
    ...(o.type == "fx" ? { fx: cleanFx(o.fx) } : {}),
    ...(o.type == "land"
      ? { land: cleanLand(o.land) }
      : {}),
    ...(o.type == "tube" || o.type == "rbox" ? { edge: num(o.edge, 0.02, 1, EDGE_W) } : {}),
    ...(o.type == "scat" ? { scat: cleanScat(o.scat) } : {}),
    ...(o.type == "part" ? { part: o.part } : {}),
    ...(o.type == "melt" ? { melt: cleanMelt(o.melt) } : {}),
    ...(o.type == "turn" ? { turn: cleanTurn(o.turn) } : {}),
    ...(o.type == "rope" ? { rope: cleanRope(o.rope) } : cleanHung(o.hung)),
    ...(Number.isInteger(o.g) && o.g > 0
      ? {
          g: o.g,
          gn: String(OLD_GN[o.gn] || o.gn || "Group").slice(0, 30),
        }
      : {}),
    ...(Number.isInteger(o.l) ? { l: o.l } : {}),
    ...(o.off === true ? { off: true } : {}),
    ...(o.clear === true ? { clear: true } : {}),
    ...(o.unseen === true ? { unseen: true } : {}),
    p: v3(o.p, -200, 200, 0),
    s: o.type == "part" ? OWN[o.part].h.map((v) => v * num(partSize({ ...o, s: v3(o.s, 1e-5, 200, 1) }), 1e-3, 1e3, 1)) : v3(o.s, 1e-5, 50, 1),
    ry: num(o.ry, -360, 360, 0),
    rx: num(o.rx, -360, 360, 0),
    rz: num(o.rz, -360, 360, 0),
    twist: num(o.twist, -1080, 1080, 0),
    curve: num(o.curve, -360, 360, 0),
    light: num(o.light, 0, 16, 0),
    ...(hx6(o.lc) ? { lc: o.lc } : {}),
    ...(o.reach ? { reach: num(o.reach, 1, 200, REACH) } : {}),
    // a flat lamp shines from one side, and is no spotlight
    ...(Object.hasOwn(SIDES, o.panel) ? { panel: o.panel } : cleanSpot(o.spot)),
    ...cleanAt(o.at),
    ...cleanPaint(o.paint),
    ...cleanHue(o.hue),
    ...cleanBlink(o.blink),
    ...cleanLimb(o),
    ...cleanWorn(o.worn),
    ...(o.type == "mesh" ? cleanGlb(o.glb) : {}),
    mat: cleanMat(o.mat || {}),
    // for faces that have a surface of their own
    ...(o.type == "mesh" && Array.isArray(o.mats) && o.mats.length ? { mats: o.mats.slice(0, 255).map((m) => cleanMat(m || {})) } : {}),
  };
}
// where a model came from, so its pose can be changed
function cleanGlb(q) {
  if (!/^[0-9a-f]{40}$|^n\d{1,9}$/.test(q?.f) || !(q.k > 0) || !Array.isArray(q.c)) return {};
  return {
    glb: {
      f: q.f,
      k: num(q.k, 1e-9, 1e9, 1),
      from: v3(q.from, -1e9, 1e9, 0),
      p: v3(q.p, -1e4, 1e4, 0),
      s: v3(q.s, 1e-5, 1e4, 1),
      c: Array.from({ length: 7 }, (_, i) => num(q.c[i], 0, 1e3, 0)),
      t: String(q.t ?? "").slice(0, 60),
      a: Math.round(num(q.a, -1, 1e4, -1)),
      at: num(q.at, 0, 1, 0),
      of: num(q.of, 1, 1e4, 1),
    },
  };
}
// what something is like at some seconds of an animation. f gives it without mistakes, or nothing if it cannot be used
function cleanKeys(keys, f) {
  const out = {};
  for (const [s, q] of Object.entries(Object(keys)).slice(0, MAX_KEYS)) {
    const good = s !== "" && +s >= 0 && +s <= MAX_LONG && f(q);
    if (good) out[secOf(+s)] = good;
  }
  return out;
}
// where a shape is
function cleanAt(at) {
  const out = cleanKeys(at, (q) => {
    if (!Array.isArray(q?.p)) return;
    const r = { p: v3(q.p, -200, 200, 0) };
    for (const k of ["rx", "ry", "rz", "curve"]) r[k] = num(q[k], -360, 360, 0);
    r.twist = num(q.twist, -1080, 1080, 0);
    return r;
  });
  return Object.keys(out).length ? { at: out } : {};
}
// the names are already those in PAINT, see paints()
function cleanPaint(q) {
  const one = (k) => (typeof k == "string" && Object.hasOwn(PAINT, k) ? k : undefined);
  if (q && typeof q == "object") {
    const [a, b] = [one(q.a), one(q.b)];
    return a || b ? { paint: { a, b, t: num(q.t, 0, 1, 0) } } : {};
  }
  return one(q) ? { paint: q } : {};
}
// its colors
function cleanHue(h) {
  const out = cleanKeys(
    h,
    (q) =>
      q && typeof q == "object" && { a: hx6(q.a, "#cccccc"), b: hx6(q.b, "#444444"), ...(q.c ? { c: hx6(q.c, "#f4f8ff") } : {}), refl: num(q.refl, 0, 1, 0), glass: num(q.glass, 0, 1, 0), gloss: num(q.gloss, 0, 2, 0.5), glow: num(q.glow, 0, 1, 0), ...cleanPaint(q.paint) },
  );
  return Object.keys(out).length ? { hue: out } : {};
}
function cleanTurn(t) {
  const p = (Array.isArray(t?.p) ? t.p : [])
    .slice(0, MAX_LINE)
    .filter(Array.isArray)
    .map(([r, y]) => [num(r, 0, 1.5, 0), num(y, -1.5, 1.5, 0)]);
  return p.length > 1 ? { p, smooth: t.smooth !== false } : TURN();
}
function meshes(m, S, paint, own) {
  const map = {};
  for (const k in m || {}) {
    const d = m[k].d,
      q = un64(m[k].q);
    if (
      !Array.isArray(d) ||
      d.length != 3 ||
      !d.every((v) => v > 0) ||
      q.length % 18 ||
      q.length > 18 * MAX_TRI
    )
      continue;
    const id = MESH[k] ? freeId() : k;
    // the texture, or the id of another model that has the same one
    const { u, k: size, t } = m[k],
      src = Object.hasOwn(m, t) ? m[t].t : t,
      uv = u && /^data:image\//.test(src) && size > 0 && size < 1e6 ? un64(u) : null;
    // 6 numbers for each 9 in q
    meshOf(id, q, d, uv && uv.length * 3 == q.length * 2 ? skinOf(uv, size, src) : null);
    if (typeof m[k].n == "string") MESH[id].nm = nmUnpack(un64(m[k].n), q.length / 18);
    if (m[k].f) MESH[id].faces = readFaces(m[k].f, MESH[id]);
    lightFaces(MESH[id]);
    map[k] = id;
  }
  // an AI can put them in groups too, see ai.js
  const all = (a) => (Array.isArray(a) ? a : []).flatMap((o) => [o, ...all(o?.of), ...all(o?.scat?.of)]),
    parts = Object.entries(Object(copy(own ?? {}))).filter(([, q]) => q && typeof q == "object"),
    shapes = all(S?.o),
    list = [...shapes, ...all(Object.values(Object(S?.parts)).flat()), ...parts.flatMap(([, q]) => all(q.of))];
  for (const o of list)
    if (o?.type == "mesh")
      o.mesh = Object.hasOwn(map, o.mesh) ? map[o.mesh] : null;
  paints(paint, list);
  const ids = new Map(
    parts.flatMap(([k, q]) => {
      const of = cleanPart(q.of);
      return of.length ? [[k, newPart({ n: String(q.n || "Part").slice(0, 30), h: v3(q.h, 1e-3, 200, 1), of })]] : [];
    }),
  );
  for (const o of shapes) if (o?.type == "part") o.part = ids.get(o.part);
}
// Puts the shapes of scene q to the right of the ones that are here, or in the place they had, and selects
// them. The world, camera and name of the open scene stay.
function addScene(q, name) {
  const a = q.o;
  if (!a.length) return say(name + " has no shapes to add.");
  if (!canAdd(a.length)) return;
  const G = newG(),
    // smoke and weather may overlap, so they do not count
    box = (n) => {
      const solid = n.filter((o) => o.type != "fx");
      return bnds(solid.length ? solid : n);
    };
  const ids = new Map();
  for (const o of a) {
    ids.set(o.id, nid);
    o.id = nid++;
    delete o.at; // that scene had an animation of its own
    delete o.hue;
    if (o.g) o.g += G;
  }
  remapOn(a, ids);
  const stay = $("stay").checked;
  if (S.o.length && !stay) {
    const x = box(S.o)[1][0] - box(a)[0][0] + 1;
    // clean() keeps shapes within 200 units, so stay in place if there is no room
    if (bnds(a)[1][0] + x < 200) move(a, x, 0, 0);
  }
  insert(a);
  for (const o of a.slice(1)) ms.add(o.id);
  panel();
  overlay();
  say(name + (stay ? " added in its original place and selected." : " added beside your shapes and selected. Drag to move it, or press Center to see it."));
}
function picture(f, o) {
  if (!o && !canAdd(1)) return;
  const u = URL.createObjectURL(f),
    i = new Image();
  i.onload = () => {
    const c = el("canvas", { width: TS, height: TS }),
      x = c.getContext("2d");
    let n;
    if (o) {
      n = S.o.filter((q) => q.id == o.id || (!solo && o.g && q.g == o.g));
      const s = Math.min(i.width, i.height);
      x.drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, TS, TS);
    } else {
      x.drawImage(i, 0, 0, TS, TS);
      const [X, Z] = spot(),
        a = i.width / i.height,
        h = a > 1 ? 1.2 / a : 1.2,
        p = O("box", [X, h, Z], [h * a, h, 0.06], "Plastic");
      toLayer([p]);
      S.o.push(p);
      n = [p];
    }
    URL.revokeObjectURL(u);
    for (const q of n)
      Object.assign(q.mat, {
        tex: "image",
        src: c.toDataURL("image/jpeg", 0.88),
        px: TS,
        k: 1,
        refl: Math.min(q.mat.refl, 0.15),
        glass: 0,
      });
    sel = n[0].id;
    ms.clear();
    panel();
    commit();
    touch();
    say(
      o
        ? "The image is now on the shape."
        : "The image stands as a panel in the scene.",
    );
  };
  i.onerror = () => {
    URL.revokeObjectURL(u);
    say("Could not read that image.");
  };
  i.src = u;
}
// puts the picture f on top of the surface of shape o, with its clear parts and its proportions
function putLogo(f, o) {
  const u = URL.createObjectURL(f),
    i = new Image();
  i.onload = () => {
    const c = el("canvas", { width: LS, height: LS }),
      // an SVG does not always have a size. The edge stays clear
      w = i.width || LS,
      h = i.height || LS,
      s = (LS - 4) / Math.max(w, h);
    c.getContext("2d").drawImage(i, (LS - w * s) / 2, (LS - h * s) / 2, w * s, h * s);
    URL.revokeObjectURL(u);
    // it was deleted while the picture was read
    if (!S.o.includes(o)) return;
    const src = c.toDataURL("image/webp", 0.9);
    // a new picture stays where the old one was
    for (const M of matsOf(o)) Object.assign(M, cleanLogo({ ...M.logo, src }));
    openS.add("Logo");
    settle();
    say("The logo is on the shape. Move it with the sliders under Logo or mark.");
  };
  i.onerror = () => {
    URL.revokeObjectURL(u);
    say("Could not read that image.");
  };
  i.src = u;
}
let camWritten; // the camera in the file that was opened last, as it was written there
// Opens the scene in j, or adds it to the one that is there. Gives what was wrong in it, see ai.js
async function openScene(j, name) {
  if (!Array.isArray(j?.S?.o)) throw Error("That file is not a Silisium scene.");
  camWritten = JSON.stringify(j.S.cam);
  if (j.S.parts || j.S.o.some((o) => o?.add != null)) await loadBody();
  // before easy(), which makes models that are not in the file
  meshes(j.mesh, j.S, j.paint, j.own);
  newFilm(j.S, j.OUT?.leg);
  const wrong = await easy(j.S, j.OUT),
    aimed = !!j.S.cam;
  if (busy) throw Error("Wait until the render is finished.");
  if ($("addto").checked) {
    addScene(clean(j.S), name);
    return wrong;
  }
  load(clean(j.S));
  // files from older versions have no render settings, so yours stay
  if (j.OUT) OUT = cleanOut(j.OUT);
  fit();
  if (!aimed) {
    sel = null;
    center();
  }
  settle();
  say("Opened " + name + (j.OUT ? " with its render settings." : "."));
  return wrong;
}
// an OBJ model comes with other files, so it goes first
const mainFile = (a) => a.find((f) => /\.obj$/i.test(f.name)) || a[0];
// `all` has every file that came with f, such as the colors of an OBJ model
async function take(f, on, all = [f]) {
  if (busy) return say("Wait until the render is finished.");
  if ($("pose").open) return;
  if (shown) leave();
  const x = f.name.split(".").pop().toLowerCase();
  try {
    if (x == "json") {
      const wrong = await openScene(JSON.parse(await f.text()), f.name);
      if (wrong.length) say($("stat").textContent + " But some of it is missing. Tell the AI: " + wrong.slice(0, 3).join(" "));
      return;
    }
    if (x == "obj" || x == "stl" || x == "glb") {
      if (f.size > MAX_FILE)
        throw Error("The file is too large. The limit is " + MAX_FILE / 1e6 + " MB.");
      say("Reading " + f.name + " …");
      await new Promise((r) => setTimeout(r, 30));
      const name = f.name.replace(/\.\w+$/, "").slice(0, 30);
      let a,
        note = "",
        T = null;
      if (x == "obj") {
        const text = await f.text(),
          lost = [];
        T = readOBJ(text, await readMTL(all, lost));
        if (!T.n) throw Error("No faces found in the file.");
        if (lost.length)
          note = " Could not read " + lost.slice(0, 3).join(", ") + (lost.length > 3 ? " and more" : "") + ".";
        else if (/^\s*mtllib\s/m.test(text) && !all.some((q) => /\.mtl$/i.test(q.name)))
          note = " For its colors, choose the .obj, .mtl and image files together.";
      }
      if (T && !T.plain) a = partsOf(T, name);
      else if (x == "glb") {
        const buf = await f.arrayBuffer();
        a = await readGLB(buf, name, choosePose);
        if (!a) return say(f.name + " was not added.");
        if (a[0].glb) {
          const id = await keepGLB(buf);
          for (const o of a) o.glb.f = id;
        }
      } else {
        const id = addMesh(T ? glbCorners(T.R)[0] : readSTL(await f.arrayBuffer())),
          s = MESH[id].dim.map((q) => q * 1.2),
          o = O("mesh", [0, s[1], 0], s, "Marble");
        o.mesh = id;
        o.n = name;
        a = [o];
      }
      if (busy) throw Error("Wait until the render is finished.");
      const [X, Z] = spot(bnds(a));
      move(a, X, 0, Z);
      if (!insert(a)) return;
      return say(
        f.name +
          " added, " +
          a.reduce((n, o) => n + MESH[o.mesh].n, 0).toLocaleString("en") +
          " triangles" +
          (a.length > 1 ? " in " + a.length + " parts." : ".") +
          note,
      );
    }
    if (x == "mtl") throw Error("Choose the .obj file together with the .mtl file.");
    if (x == "gltf")
      throw Error(
        "Export the model as .glb instead, so it is one single file.",
      );
    if (f.type.startsWith("image/"))
      return picture(
        f,
        S.o.find((o) => o.id == on && o.type != "fx" && !isPart(o)),
      );
    throw Error(
      "Can open images, GLB, OBJ, STL and Silisium scenes, but not ." + x + ".",
    );
  } catch (e) {
    say(
      e instanceof SyntaxError
        ? "That file is not a Silisium scene."
        : e.message || "Could not read the file.",
    );
  }
}
$("open").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) take(f);
};
// Back to factory settings with nothing in the world. Undo brings back the scene only.
$("addto").onchange = (e) => ($("stay").disabled = !e.target.checked);
$("blank").onclick = () => {
  if (busy) return;
  OUT = cleanOut();
  OV.c = [0, 2, 2];
  OV.s = 4.6;
  if (wire) wb.click();
  if (!snap) sb.click();
  multi = false;
  $("addto").checked = $("stay").checked = false;
  $("stay").disabled = true;
  load({
    name: "my scene",
    w: W0({ sky: "day", floor: "none", clouds: 0, stars: false, mount: 0, planet: 0 }),
    cam: CAM({ t: [0, 1, 0] }),
    o: [],
  });
  commit();
  panel();
  // also leaves a finished picture, and fits the view to the standard shape
  document.querySelector(`[data-l="${innerWidth < 700 ? "p" : "q"}"]`).click();
  say("Everything is back to factory settings. Undo brings back your scene, but not the render settings.");
};
$("img").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!cur()) return say("Select a shape first.");
  if (selO().every((q) => q.type == "fx"))
    return say("Effects have their own colors in the Shape tab.");
  if (selO().every(isPart)) return say(PART_LOOK);
  picture(f, cur());
};
$("logo").onchange = (e) => {
  const f = e.target.files[0],
    o = selO().find((q) => q.type != "fx" && !isPart(q));
  e.target.value = "";
  if (!f || busy) return;
  if (!o) return say("Select a shape first. Effects and parts cannot have a logo.");
  putLogo(f, o);
};
addEventListener("dragover", (e) => {
  if (![...e.dataTransfer.types].includes("Files")) return;
  e.preventDefault();
  view.classList.add("drop");
});
addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) view.classList.remove("drop");
});
addEventListener("drop", (e) => {
  e.preventDefault();
  view.classList.remove("drop");
  const a = [...e.dataTransfer.files];
  if (!a.length) return;
  const v = paneOf(e);
  take(mainFile(a), v ? at(e, v) : null, a);
});
