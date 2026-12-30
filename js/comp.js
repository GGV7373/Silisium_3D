"use strict";
// ---------- scene compilation ----------
const IMGS = new Map();
function image(src, n = TS) {
  let i = IMGS.get(src);
  if (i) return i.d;
  IMGS.set(src, (i = { d: null }));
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
function matC(M) {
  return {
    tex: M.tex,
    a: hex(M.a),
    b: hex(M.b),
    refl: M.refl,
    glass: M.glass,
    gloss: M.gloss,
    k: M.k,
    glow: M.glow || 0,
    flick: M.flick || 0,
    bend: M.bend || BEND,
    blur: M.blur || 0,
    bump: M.rise > 0 && M.bump != "none" ? M.bump : "",
    rise: M.rise,
    c: hex(M.c || "#f4f8ff"),
    rock: M.rock ?? 0.5,
    snow: M.snow ?? 0.8,
    img: M.tex == "image" && M.src ? image(M.src) : null,
  };
}
// Which way is right and up for someone who looks at each side, and which way it faces
const LOGO_SIDES = {
  front: [[1, 0, 0], [0, 1, 0], [0, 0, -1]],
  back: [[-1, 0, 0], [0, 1, 0], [0, 0, 1]],
  right: [[0, 0, 1], [0, 1, 0], [1, 0, 0]],
  left: [[0, 0, -1], [0, 1, 0], [-1, 0, 0]],
  top: [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
  bottom: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
};
// A logo that is put straight onto one side of a shape with half size h. `u` and `v` turn a
// place on the shape into a place in the picture, 0 to 1: x, y and z times three numbers,
// plus the fourth. See stamp(), and main() in webgl.js.
function logoC(q, s, h) {
  const d = q && image(q.src, LS);
  if (!d) return null;
  const [r, t, n] = LOGO_SIDES[q.on],
    half = (a) => Math.abs(a[0] * h[0] + a[1] * h[1] + a[2] * h[2]),
    w = 2 * q.size * Math.min(half(r), half(t)),
    a = (q.turn * PI) / 180,
    c = C(a) / w,
    e = Si(a) / w,
    X = q.x * half(r),
    Y = q.y * half(t);
  return {
    px: { d, w: LS, h: LS },
    n,
    u: [...s.map((k, i) => k * (r[i] * c - t[i] * e)), 0.5 - X * c + Y * e],
    v: [...s.map((k, i) => -k * (r[i] * e + t[i] * c)), 0.5 + X * e + Y * c],
  };
}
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
function objC(o) {
  const R = rotOf(o),
    s = o.s.slice(),
    D = made(o); // terrain, or a bent or twisted shape
  const mt = matC(o.mat),
    lit = o.light > 0;
  const mesh = D || (o.mesh && MESH[o.mesh]);
  mt.logo = logoC(o.mat.logo, s, mesh ? s.map((v, i) => v * mesh.dim[i]) : s);
  mt.paint = paintAt(o.paint);
  // a lamp looks lit itself
  if (lit) mt.glow = Math.max(mt.glow, Math.min(o.light, 1));
  return {
    id: o.id,
    type: D ? "mesh" : o.type,
    mesh,
    p: o.p,
    R,
    s,
    br:
      (D
        ? D.r * s[1] * 1.01
        : o.type == "sphere"
          ? Math.max(...s)
          : Math.hypot(...s) * 1.001) ** 2,
    m: mt,
    lit,
    clear: !!o.clear, // no haze
    many: o.gn == "Scattered", // a copy from before scatter was one object
  };
}
// ---------- aiming ----------
// the sides of a shape that can point at something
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
// ---------- lamps ----------
// Any shape or effect with light above 0 is a lamp that shines from its center.
// ponytail: only the 8 strongest count, since each costs a shadow ray per hit.
// webgl.js uses the same number.
const LAMPS = 8,
  REACH = 20; // units, if nothing else is chosen
// `lc` is a light color of its own, and `reach` how far the light goes.
function lampC(o) {
  const M = o.type == "fx" ? o.fx : o.mat,
    a = hex(M.a),
    b = hex(M.b),
    sum = (c) => c[0] + c[1] + c[2],
    two = !ONE_COLOR.includes(M.tex) && sum(b) > sum(a),
    c = o.lc ? hex(o.lc) : o.type == "fx" ? mixC(a, b, 0.5) : two ? b : a;
  return { p: o.p, unseen: !!o.unseen, c: c.map((v) => v * o.light * 4), k: (REACH / (o.reach || REACH)) ** 2 };
}
const dirOf = (az, al) => {
  az *= PI / 180;
  al *= PI / 180;
  return [Si(az) * C(al), Si(al), C(az) * C(al)];
};
// The shapes that rays can hit, as `o`. `tree` sorts them by place.
function solids(a) {
  const o = smoothPeople(a).filter((o) => o.type != "fx" && !isScat(o) && (o.type != "mesh" || MESH[o.mesh])).map(objC);
  return { sets: [], o, tree: treeOf(o) };
}
// Boxes inside boxes, so a ray can skip most shapes, like the tree of a model in meshOf().
// Each node has 6 numbers in `bb`, its box, and 3 in `nd`: the second child, the first place
// in `id` and the number of shapes. A node with children has -1, -2 or -3 there, for a split
// along x, y or z, and its first child comes right after it.
function treeOf(o) {
  const id = o.map((_, i) => i),
    bb = [],
    nd = [],
    // half the size of the box around each shape. Bent shapes can reach outside `s`
    half = o.map(({ type, R, s, br }) =>
      [0, 3, 6].map((k) =>
        type == "mesh"
          ? Math.sqrt(br)
          : Math.abs(R[k]) * s[0] + Math.abs(R[k + 1]) * s[1] + Math.abs(R[k + 2]) * s[2],
      ),
    );
  (function go(a, b) {
    const me = nd.length,
      n = id.slice(a, b),
      lo = [0, 1, 2].map((k) => Math.min(...n.map((i) => o[i].p[k] - half[i][k]))),
      hi = [0, 1, 2].map((k) => Math.max(...n.map((i) => o[i].p[k] + half[i][k])));
    nd.push(0, a, b - a);
    // a little larger, so rounding never hides an edge
    bb.push(...lo.map((v) => v - 1e-3), ...hi.map((v) => v + 1e-3));
    if (b - a <= 4) return;
    const e = hi.map((v, k) => v - lo[k]),
      ax = e.indexOf(Math.max(...e)),
      m = (a + b) >> 1;
    id.splice(a, b - a, ...n.sort((p, q) => o[p].p[ax] - o[q].p[ax]));
    nd[me + 2] = -1 - ax;
    go(a, m);
    nd[me] = nd.length / 3;
    go(m, b);
  })(0, o.length);
  return { id: Int32Array.from(id), bb: Float64Array.from(bb), nd: Int32Array.from(nd) };
}
// The particles of an effect, ready for K. They are kept until something they depend on
// changes, so looking around costs nothing.
const DUST = new Map();
function fxOf(o, light, lamps) {
  const key = JSON.stringify([o.id, o.fx, o.p, o.s, o.rx, o.ry, o.rz, light, lamps]);
  let a = DUST.get(key);
  DUST.delete(key); // the last used goes last
  a ||= bundles(particles(o, rotOf(o), light, lamps), o.id);
  DUST.set(key, a);
  if (DUST.size > 400) DUST.delete(DUST.keys().next().value);
  return a;
}
// the sky of world w, in the form of an entry in SKIES
function skyOf(w) {
  if (w.sky != "own") return SKIES[w.sky] || SKIES.sunset;
  const a = [w.top, w.mid, w.low].map(hex),
    [, mid, low] = a;
  return {
    r: [
      [0, w.low],
      [0.25, w.mid],
      [1, w.top],
    ],
    // a dark sky gives little light
    amb: [0, 1, 2].map((i) => 0.06 + (0.4 * (a[0][i] + a[1][i] + a[2][i])) / 3),
    sun: hex(w.sunc).map((v) => v * cl(w.sunp, 0, 3)),
    cloud: toHex(mixC(low, [1, 1, 1], 0.4 * Math.max(...low))),
    m1: toHex(low.map((v) => v * 0.7)),
    m2: toHex(mid.map((v) => v * 0.6)),
  };
}
// `final` is for finished pictures: lamps can be invisible there, but still shine
function comp(S, final) {
  const w = S.w,
    k = skyOf(w),
    lut = new Float32Array(257 * 3),
    rs = k.r.map((r) => [r[0], hex(r[1])]);
  for (let i = 0; i <= 256; i++) {
    const y = (i / 256) * 1.05 - 0.05;
    let j = 0;
    while (j < rs.length - 2 && y > rs[j + 1][0]) j++;
    const t = cl((y - rs[j][0]) / (rs[j + 1][0] - rs[j][0]), 0, 1);
    for (let c = 0; c < 3; c++)
      lut[i * 3 + c] = rs[j][1][c] * (1 - t) + rs[j + 1][1][c] * t;
  }
  const mt = new Float32Array(2049);
  for (let i = 0; i <= 2048; i++) {
    const a = (i / 2048) * 2 * PI,
      e = Math.min(1, Math.min(i, 2048 - i) / 60);
    mt[i] =
      w.mount > 0
        ? 0.012 +
          w.mount * 0.24 * Math.max(fbm(a * 4 + 30, 3.3, 6) - 0.33, 0) * e
        : -1;
  }
  const P = dirOf(w.paz, w.palt),
    l = Math.hypot(P[0], P[2]) || 1,
    R = [P[2] / l, 0, -P[0] / l],
    U = [
      P[1] * R[2] - P[2] * R[1],
      P[2] * R[0] - P[0] * R[2],
      P[0] * R[1] - P[1] * R[0],
    ];
  const light = k.amb.map((v, i) => Math.min(1, v + 0.65 * k.sun[i]));
  const all = S.all || S.o, // `o` can be without what is hidden, but copies stand as in the render
    scat = S.o.filter(isScat),
    more = [...S.o, ...scat.flatMap((o) => glowing(o, all))];
  const lamps = more
    .filter((o) => o.light > 0 && (o.type != "mesh" || MESH[o.mesh]))
    .sort((p, q) => q.light - p.light)
    .slice(0, LAMPS)
    .map(lampC);
  return {
    lamps,
    ...solids(final ? S.o.filter((o) => !(o.unseen && o.light > 0)) : S.o),
    sets: scat.map((o) => setOf(o, all, final)).filter(Boolean),
    fx: more
      .filter((o) => o.type == "fx")
      .flatMap((o) => fxOf(o, light, lamps)),
    lut,
    mt,
    P,
    R,
    U,
    pr: w.planet,
    pc: Math.cos(w.planet),
    ps: Si(w.planet),
    pcol: hex(w.pcol),
    sun: dirOf(w.saz, w.salt),
    amb: k.amb,
    sc: k.sun,
    cloud: hex(k.cloud),
    m1: hex(k.m1),
    m2: hex(k.m2),
    clouds: w.clouds,
    stars: w.stars,
    hz: [lut[36], lut[37], lut[38]],
    fl: w.floor,
    fa: hex(w.fa),
    fb: hex(w.fb),
    fr: w.frefl,
    ft: w.ft,
    deep: cl(w.deep, 0.1, 20),
    refl: w.refl,
    shad: w.shad,
    soft: cl(w.soft, 0, 1),
    haze: cl(w.haze, 0, 3),
    rays: cl(w.rays, 0, 1),
  };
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
