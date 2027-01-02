"use strict";
// ---------- scene compilation ----------
const IMGS = new Map();
// `key` is another one for a picture that is used in another size too
function image(src, n = TS, key = src) {
  let i = IMGS.get(key);
  if (i) return i.d;
  IMGS.set(key, (i = { d: null }));
  const e = new Image();
  e.onload = () => {
    const c = document.createElement("canvas");
    c.width = c.height = n;
    const x = c.getContext("2d");
    x.drawImage(e, 0, 0, n, n);
    i.d = x.getImageData(0, 0, n, n).data;
    touch();
  };
  e.src = src;
  return null;
}
// ---------- screens ----------
// Patterns with letters or a chart, drawn by rust/src/models/screen.rs. `words` is what is on it, and `run` how many letters, or
// lines of text, it moves in a second
const SCREENS = ["text", "chart", "ticker"],
  MAX_WORDS = 1000,
  SCREEN = new Map();
let clock = 0; // the second that an animation shows now in the 3D view
function screenOf({ tex, words = "" }) {
  const key = tex + words,
    d = SCREEN.get(key) || askRust("screen", [Uint8Array], [words], placeIn("tex", tex))[0];
  SCREEN.delete(key); // the last used goes last
  SCREEN.set(key, d);
  if (SCREEN.size > 60) SCREEN.delete(SCREEN.keys().next().value);
  return d;
}
// does something in shape o have a screen that moves?
const rolls = (o) => [o.mat, ...(o.mats || [])].some((m) => m?.run && SCREENS.includes(m.tex));
// the sides of a shape that can have a logo, see logo() in comp.rs
const LOGO_SIDES = ["front", "back", "right", "left", "top", "bottom"];
// turn * tilt * roll
function rotOf(o) {
  const a = (o.ry * PI) / 180,
    b = (o.rx * PI) / 180,
    c = (o.rz * PI) / 180,
    ca = C(a),
    sa = Si(a),
    cb = C(b),
    sb = Si(b),
    cc = C(c),
    sc = Si(c);
  return [
    ca * cc + sa * sb * sc,
    sa * sb * cc - ca * sc,
    sa * cb,
    cb * sc,
    cb * cc,
    -sb,
    ca * sb * sc - sa * cc,
    sa * sc + ca * sb * cc,
    ca * cb,
  ];
}
// ---------- aiming ----------
// the sides of a shape that can point at something
// what the light of a spotlight goes through. The order is that in aimed() in scene.rs
const THROUGH = { none: "Nothing", blinds: "Blinds", window: "Window" };
// the same order as in face() in comp.rs
const SIDES = { top: "Top", front: "Front", back: "Back", right: "Right", left: "Left", bottom: "Bottom" };
// turn, tilt and roll that point a side in direction d, without leaning sideways
function aimAngles(d, side) {
  const l = Math.hypot(...d),
    flip = side == "front" || side == "left" || side == "bottom" ? -1 : 1,
    [x, y, z] = d.map((v) => (v / l) * flip),
    deg = (v) => (v * 180) / PI,
    up = Math.asin(cl(y, -1, 1));
  return side == "top" || side == "bottom"
    ? { ry: deg(Math.atan2(x, z)), rx: deg(Math.acos(cl(y, -1, 1))), rz: 0 }
    : side == "front" || side == "back"
      ? { ry: deg(Math.atan2(x, z)), rx: deg(-up), rz: 0 }
      : { ry: deg(Math.atan2(-z, x)), rx: 0, rz: deg(up) };
}
// the angles that give rotation R; the opposite of rotOf()
function anglesOf(R) {
  const deg = (v) => (v * 180) / PI,
    rx = Math.asin(cl(-R[5], -1, 1)),
    flat = Math.abs(C(rx)) < 1e-6; // straight up or down: turn and roll are the same
  return {
    ry: deg(flat ? Math.atan2(-R[6], R[0]) : Math.atan2(R[2], R[8])),
    rx: deg(rx),
    rz: flat ? 0 : deg(Math.atan2(R[3], R[4])),
  };
}
// turns the shapes n as one piece around c, by rotation D
function turnBy(n, c, D) {
  for (const o of n) {
    const R = rotOf(o),
      p = o.p.map((v, k) => v - c[k]);
    o.p = [0, 3, 6].map((r, k) => c[k] + D[r] * p[0] + D[r + 1] * p[1] + D[r + 2] * p[2]);
    Object.assign(
      o,
      anglesOf(
        [0, 3, 6].flatMap((r) =>
          [0, 1, 2].map((k) => D[r] * R[k] + D[r + 1] * R[3 + k] + D[r + 2] * R[6 + k]),
        ),
      ),
    );
  }
}
// Turns the shapes n as one piece around c: `deg` degrees around the line of the world that
// goes along axis k. That is 0 for x, 1 for y and 2 for z.
function spinBy(n, c, k, deg) {
  const a = { rx: 0, ry: 0, rz: 0 };
  a[["rx", "ry", "rz"][k]] = deg;
  turnBy(n, c, rotOf(a));
  // whole degrees stay whole, since a shape that stands straight can do more
  for (const o of n)
    for (const q in a) if (Math.abs(o[q] - Math.round(o[q])) < 1e-4) o[q] = Math.round(o[q]);
}
// Turns the shapes n as one piece around c, so that a side points at `to`. The sides
// of a group are those of its first piece. Returns false if c is already there.
function aimAt(n, c, to, side) {
  const d = to.map((v, i) => v - c[i]);
  if (Math.hypot(...d) < 1e-6) return false;
  const a = aimAngles(d, side),
    A = rotOf(n[0]),
    B = rotOf({ ...n[0], ...a }),
    // from the old rotation of the first piece to the new one
    D = [0, 3, 6].flatMap((r) =>
      [0, 3, 6].map((k) => B[r] * A[k] + B[r + 1] * A[k + 1] + B[r + 2] * A[k + 2]),
    );
  turnBy(n, c, D);
  Object.assign(n[0], a);
  return true;
}
// The particles of an effect, ready for K. They are kept until something they depend on
// changes, so looking around costs nothing.
const DUST = new Map();
function fxOf(o, light, lamps) {
  const key = JSON.stringify([o, light, lamps]);
  let a = DUST.get(key);
  DUST.delete(key); // the last used goes last
  a ||= bundles(o, o.R, light, lamps);
  DUST.set(key, a);
  if (DUST.size > 400) DUST.delete(DUST.keys().next().value);
  return a;
}
// ---------- making K ----------
// as in comp.rs: only the strongest lamps count, and how far one shines if nothing else is chosen
const LAMPS = 8,
  REACH = 20;
// rust/src/ready/comp.rs makes the scene ready, for the ray tracer and the preview. It gets the settings of the shapes, and
// what only the page knows: which pictures are loaded, how large the models are, and where copies stand.
// Shapes are sent as numbers, and the order is that of shape() and shining() in comp.rs. A missing number is NaN
const colorNo = (h) => (h ? parseInt(h.slice(1), 16) : NaN),
  placeIn = (k, name) => Math.max(RUST_LISTS[k].indexOf(name), 0);
// Writes shape o to the list v. The models, pictures and paints it uses are added to `things`, and Rust gets their places
function tell(v, o, things) {
  const D = made(o), // terrain, or a bent or twisted shape
    M = D || (o.mesh && MESH[o.mesh]),
    { p, s, mat: m } = o,
    { logo } = m,
    at = (thing) => (thing ? things.push(thing) - 1 : -1),
    d = logo && image(logo.src, LS),
    paint = paintAt(o.paint);
  v.push(placeIn("shape", D ? "mesh" : o.type), at(M), D ? 1 : 0);
  if (M) v.push(M.dim[0], M.dim[1], M.dim[2], M.r);
  else v.push(0, 0, 0, 0);
  v.push(p[0], p[1], p[2], s[0], s[1], s[2], o.ry, o.rx, o.rz, o.light, o.unseen ? 1 : 0, o.clear ? 1 : 0);
  v.push(placeIn("tex", m.tex), placeIn("bump", m.bump), colorNo(m.a), colorNo(m.b), colorNo(m.c));
  v.push(m.refl, m.glass, m.gloss, m.k, m.glow, m.flick, m.bend, m.blur, m.rise, m.rock, m.snow, m.oil, placeIn("shine", m.shine), m.much ?? 0.7, placeIn("cover", m.cover), m.lay ?? 0.6);
  v.push(at(SCREENS.includes(m.tex) ? screenOf(m) : m.tex == "image" && m.src && (m.px ? image(m.src, m.px, m.px + m.src) : image(m.src))), m.run || 0);
  if (d) v.push(at({ d, w: LS, h: LS }), LOGO_SIDES.indexOf(logo.on), logo.size, logo.x, logo.y, logo.turn);
  else v.push(-1);
  if (paint) v.push(at(paint), ...paint.n, ...paint.c, ...paint.h);
  else v.push(-1);
}
// the same for a lamp or an effect, where only the light matters
function tellLight(v, o) {
  const { p, s } = o,
    fx = o.type == "fx",
    m = fx ? o.fx : o.mat;
  v.push(fx ? 1 : 0, p[0], p[1], p[2], s[0], s[1], s[2], o.ry, o.rx, o.rz, o.light, o.reach, o.unseen ? 1 : 0);
  v.push(colorNo(o.lc), placeIn("tex", m.tex), colorNo(m.a), colorNo(m.b), o.spot?.wide, o.spot?.soft, Math.max(Object.keys(THROUGH).indexOf(o.spot?.through), 0), Object.keys(SIDES).indexOf(o.panel) + 1);
}
// is there something to draw? The model of a shape can be gone
const drawn = (o) => o.type != "mesh" || !!MESH[o.mesh],
  shines = (o) => (o.type == "fx" || (o.light > 0 && !isPart(o))) && drawn(o);
// Everything there is to draw in scene S. `final` is for finished pictures: lamps can be invisible there, but still shine
function comp(S, final) {
  const w = S.w,
    all = S.all || S.o, // `o` can be without what is hidden, but copies stand as in the render
    things = [],
    solids = (a) => smoothPeople(a).filter((o) => o.type != "fx" && !isCopy(o) && drawn(o)).flatMap(surfacesOf),
    shapes = [solids(S.o)],
    more = [S.o.filter(shines)],
    sets = [],
    at = [];
  // `ids` has the shape that each of the copies is, if they are not all the same one
  const copies = (L, of, id, ids) => {
    const a = of.filter(shines),
      // effects and lamps shine in the first of the copies only, see SHINING in comp.rs
      n = a.length ? Math.min(L.n, 100) * CN : 0;
    sets.push({ id, ids, n: L.n, at: L.at, tree: L.tree });
    shapes.push(solids(of));
    more.push(a);
    at.push(L.at.subarray(0, n));
  };
  for (const o of S.o) {
    const L = isScat(o) && spread(o, all);
    if (L?.n) copies(L, o.scat.of, o.id);
  }
  for (const a of Object.values(Object.groupBy(S.o.filter(isPart), (o) => o.part))) copies(layParts(a), OWN[a[0].part].of, a[0].id, a.map((o) => o.id));
  const spots = new F64(at.reduce((n, a) => n + a.length, 0));
  at.reduce((n, a) => (spots.set(a, n), n + a.length), 0);
  const v = [],
    list = (a, f) => {
      v.push(a.length);
      for (const o of a) f(v, o, things);
    },
    both = (i) => {
      list(shapes[i], tell);
      list(more[i], tellLight);
    };
  both(0);
  v.push(sets.length);
  at.forEach((a, i) => {
    v.push(a.length);
    both(i + 1);
  });
  const told = { w, sky: OWN_SKY.includes(w.sky) ? null : SKIES[w.sky] || SKIES.sunset, final: !!final, now: S.now ?? clock, bend: BEND, one: ONE_COLOR },
    [k, from, [lr, lg, lb, ...hidden], fx] = askRust("comp", [F64, Int32Array, F64, F64], [JSON.stringify(told), v, spots]);
  // the shapes that Rust kept, one list for the scene and one for each scatter
  let i = 0;
  const nth = {}; // how many copies of each effect there have been
  const kept = shapes.map((a) => Array.from({ length: from[i++] }, () => a[from[i++]])),
    K = sceneFromRust(k, kept, things);
  K.fl = w.floor;
  K.lamps.forEach((l, k) => (l.unseen = !!hidden[k]));
  K.sets = K.sets.map(({ kit }, k) => ({ ...sets[k], kit })).filter((q) => q.kit.o.length);
  K.fx = Array.from({ length: fx.length / 17 }, (_, k) => {
    const [list, j, ...q] = fx.subarray(k * 17, k * 17 + 17),
      o = more[list][j],
      { id, ids } = list ? sets[list - 1] : o,
      c = (nth[[list, j]] = (nth[[list, j]] ?? -1) + 1);
    return fxOf({ id: ids ? ids[c] : id, fx: o.fx, p: q.slice(0, 3), s: q.slice(3, 6), R: q.slice(6) }, [lr, lg, lb], K.lamps);
  }).flat();
  return K;
}
// the flat sides of shapes, for melting and bending
const pl = {
  box: [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ],
  pyr: [
    [0, -1, 0],
    [2, 1, 0],
    [-2, 1, 0],
    [0, 1, 2],
    [0, 1, -2],
  ],
  octa: [],
};
for (const a of [1, -1])
  for (const b of [1, -1]) for (const c of [1, -1]) pl.octa.push([a, b, c]);
// the nearest effect with a particle close to this ray
function hitFx(ox, oy, oz, dx, dy, dz, T) {
  let id = null;
  for (const { id: n, d } of K.fx)
    for (let i = 0; i < d.length; i += PN) {
      const x = d[i] - ox,
        y = d[i + 1] - oy,
        z = d[i + 2] - oz,
        t = x * dx + y * dy + z * dz,
        R = Math.max(d[i + 3], 0.08);
      if (t > 0 && t < T && x * x + y * y + z * z - t * t < R * R) {
        T = t;
        id = n;
      }
    }
  return id;
}
// ---------- camera ----------
function cam(c, a) {
  const y = (c.yaw * PI) / 180,
    p = (c.pitch * PI) / 180,
    f = [Si(y) * C(p), -Si(p), C(y) * C(p)],
    R = [C(y), 0, -Si(y)],
    U = [
      f[1] * R[2] - f[2] * R[1],
      f[2] * R[0] - f[0] * R[2],
      f[0] * R[1] - f[1] * R[0],
    ],
    e = [0, 1, 2].map((i) => c.t[i] - f[i] * c.dist);
  e[1] = Math.max(e[1], 0.08);
  const v = 0.54 * c.fov * (a < 1 ? Math.min(1 / a, 1.5) : 1);
  return { e, f, R, U, h: v * a, v, lens: c.lens || 0, focus: c.focus || c.dist };
}
const ray = (c, u, v) => {
  let x = c.f[0] + u * c.h * c.R[0] + v * c.v * c.U[0],
    y = c.f[1] + v * c.v * c.U[1],
    z = c.f[2] + u * c.h * c.R[2] + v * c.v * c.U[2];
  const l = 1 / Math.hypot(x, y, z);
  return [x * l, y * l, z * l];
};
const proj = (c, p) => {
  const x = p[0] - c.e[0],
    y = p[1] - c.e[1],
    z = p[2] - c.e[2],
    d = x * c.f[0] + y * c.f[1] + z * c.f[2];
  return d < 0.1
    ? null
    : [
        (x * c.R[0] + z * c.R[2]) / d / c.h,
        (x * c.U[0] + y * c.U[1] + z * c.U[2]) / d / c.v,
      ];
};
