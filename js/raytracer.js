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
// The shapes that rays can hit, as `o`, and x, y, z and squared radius of each in one
// list, `b`, which is much quicker to look through. `tree` sorts them by place.
function solids(a) {
  const o = a.filter((o) => o.type != "fx" && !isScat(o) && (o.type != "mesh" || MESH[o.mesh])).map(objC);
  return { sets: [], o, b: Float64Array.from(o.flatMap((q) => [...q.p, q.br])), tree: treeOf(o) };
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
// Fills `near` with the shapes in `tree` whose boxes a ray meets before `far`, and returns how
// many. The nearest boxes come first. meshHit() has a stack of its own.
const near = new Int32Array(1024),
  nearC = new Int32Array(4096), // the same for copies, see among()
  stack = new Int32Array(64);
function meets(tree, ox, oy, oz, dx, dy, dz, far, near) {
  const { id, bb, nd } = tree,
    ix = 1 / dx,
    iy = 1 / dy,
    iz = 1 / dz;
  let n = 0,
    sp = 1;
  stack[0] = 0;
  while (sp) {
    const k = stack[--sp],
      b = k * 6,
      x0 = (bb[b] - ox) * ix,
      x1 = (bb[b + 3] - ox) * ix,
      y0 = (bb[b + 1] - oy) * iy,
      y1 = (bb[b + 4] - oy) * iy,
      z0 = (bb[b + 2] - oz) * iz,
      z1 = (bb[b + 5] - oz) * iz;
    if (
      Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) >
      Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), far)
    )
      continue;
    const c = nd[k * 3 + 2];
    if (c < 0) {
      const two = nd[k * 3],
        first = (c == -1 ? dx : c == -2 ? dy : dz) >= 0;
      stack[sp++] = first ? two : k + 1;
      stack[sp++] = first ? k + 1 : two;
    } else for (let i = nd[k * 3 + 1], e = i + c; i < e; i++) near[n++] = id[i];
  }
  return n;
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
// The length of x, y, z. Math.hypot() differs in the last digit between browsers and Rust, and
// that is enough to move the edge of a stripe
const hyp = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
// ---------- sky ----------
let K,
  r0 = 0,
  g0 = 0,
  b0 = 0;
function sky(x, y, z) {
  let i = cl(((y + 0.05) / 1.05) * 256, 0, 256) | 0;
  i *= 3;
  let r = K.lut[i],
    g = K.lut[i + 1],
    b = K.lut[i + 2],
    pm = false;
  const cs = x * K.P[0] + y * K.P[1] + z * K.P[2];
  if (K.pr > 0.01 && cs > K.pc) {
    pm = true;
    const px = (x * K.R[0] + y * K.R[1] + z * K.R[2]) / K.ps,
      py = (x * K.U[0] + y * K.U[1] + z * K.U[2]) / K.ps,
      pz = Math.sqrt(Math.max(1 - px * px - py * py, 0)),
      L = cl(-0.75 * px + 0.45 * py + 0.45 * pz, 0, 1) * 0.95,
      n = cl(
        (fbm(px * 1.2 + 5, (py + 0.25 * px) * 7 + 20, 4) - 0.3) * 2.8,
        0,
        1,
      );
    r = r * 0.35 + (K.pcol[0] * (0.5 + 0.5 * n) + 0.35 * n * n) * L;
    g = g * 0.35 + (K.pcol[1] * (0.5 + 0.5 * n) + 0.3 * n * n) * L;
    b = b * 0.35 + (K.pcol[2] * (0.6 + 0.4 * n) + 0.2 * n * n) * L;
  } else if (K.stars && y > 0.28) {
    const u = Math.atan2(x, z) * 150,
      v = y * 190;
    if (G[(Math.floor(u) & 255) | ((Math.floor(v) & 255) << 8)] > 0.9975) {
      // a round dot in the middle of its square; the squares get narrow and tall higher up
      const h = Math.sqrt(Math.max(1 - y * y, 1e-4)),
        a = ((u - Math.floor(u) - 0.5) / 150) * h,
        c = (v - Math.floor(v) - 0.5) / 190 / h,
        q = 0.9 * cl(2 - hyp(a, c) / 0.0015, 0, 1);
      r += q;
      g += q;
      b += q;
    }
  }
  if (K.clouds > 0 && y > 0.005) {
    const q = 0.7 / Math.max(y, 0.02),
      a =
        cl((fbm(x * q + 40, z * q + 8, 4) - 0.5) * 4, 0, 1) *
        Math.min(y * 7, 1) *
        cl(1.1 - y * 1.7, 0, 1) *
        K.clouds;
    r += (K.cloud[0] - r) * a;
    g += (K.cloud[1] - g) * a;
    b += (K.cloud[2] - b) * a;
  }
  if (y > -0.03 && y < 0.2) {
    const u = ((Math.atan2(x, z) / (2 * PI) + 1) % 1) * 2048,
      i = u | 0,
      h = K.mt[i] + (K.mt[i + 1] - K.mt[i]) * (u - i);
    if (y < h) {
      const t = cl(y / 0.09, 0, 1);
      r = K.m1[0] + (K.m2[0] - K.m1[0]) * t;
      g = K.m1[1] + (K.m2[1] - K.m1[1]) * t;
      b = K.m1[2] + (K.m2[2] - K.m1[2]) * t;
    }
  }
  r0 = r;
  g0 = g;
  b0 = b;
}
// ---------- intersections ----------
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
const E = 1e-4;
let nx = 0,
  ny = 0,
  nz = 0;
const tsd = (x, y, z) =>
  hyp(Math.sqrt(x * x + z * z) - 0.72, y * 0.28) - 0.28;
let cM = null;
// `max` and `any` are for models, see meshHit()
function loc(ty, ox, oy, oz, dx, dy, dz, max, any) {
  if (ty == "mesh") return meshHit(cM, ox, oy, oz, dx, dy, dz, max, any);
  if (ty == "sphere") {
    const a = dx * dx + dy * dy + dz * dz,
      b = ox * dx + oy * dy + oz * dz,
      D = b * b - a * (ox * ox + oy * oy + oz * oz - 1);
    if (D < 0) return 1e9;
    const q = Math.sqrt(D);
    let t = (-b - q) / a;
    if (t < E) t = (-b + q) / a;
    if (t < E) return 1e9;
    nx = ox + t * dx;
    ny = oy + t * dy;
    nz = oz + t * dz;
    return t;
  }
  if (pl[ty]) {
    let a = -1e9,
      b = 1e9,
      ia,
      ib;
    for (const p of pl[ty]) {
      const dn = p[0] * dx + p[1] * dy + p[2] * dz,
        e = 1 - (p[0] * ox + p[1] * oy + p[2] * oz);
      if (Math.abs(dn) < 1e-12) {
        if (e < 0) return 1e9;
        continue;
      }
      const t = e / dn;
      if (dn < 0) {
        if (t > a) {
          a = t;
          ia = p;
        }
      } else if (t < b) {
        b = t;
        ib = p;
      }
    }
    if (a > b || b < E) return 1e9;
    const p = a > E ? ia : ib;
    nx = p[0];
    ny = p[1];
    nz = p[2];
    return a > E ? a : b;
  }
  if (ty == "torus") {
    const L = hyp(dx, dy * 0.28, dz),
      a = dx * dx + dy * dy * 0.0784 + dz * dz,
      b = ox * dx + oy * dy * 0.0784 + oz * dz,
      D = b * b - a * (ox * ox + oy * oy * 0.0784 + oz * oz - 1.002);
    if (D < 0) return 1e9;
    const q = Math.sqrt(D),
      end = (-b + q) / a;
    let t = Math.max(E * 4, (-b - q) / a);
    if (end < t) return 1e9;
    const sg = tsd(ox + t * dx, oy + t * dy, oz + t * dz) < 0 ? -1 : 1;
    for (let i = 0; i < 70 && t < end + 0.01; i++) {
      const d = sg * tsd(ox + t * dx, oy + t * dy, oz + t * dz);
      if (d < 4e-4) {
        const x = ox + t * dx,
          y = oy + t * dy,
          z = oz + t * dz,
          l = Math.sqrt(x * x + z * z),
          f = (l - 0.72) / l;
        nx = x * f;
        ny = y * 0.0784;
        nz = z * f;
        return t;
      }
      t += d / L;
    }
    return 1e9;
  }
  let best = 1e9;
  const cone = ty == "cone",
    k = cone ? (1 - oy) / 2 : 1,
    dk = cone ? -dy / 2 : 0,
    a = dx * dx + dz * dz - dk * dk,
    b = ox * dx + oz * dz - k * dk,
    D = b * b - a * (ox * ox + oz * oz - k * k);
  if (D >= 0 && Math.abs(a) > 1e-12) {
    const q = Math.sqrt(D);
    for (const t of [(-b - q) / a, (-b + q) / a]) {
      const y = oy + t * dy;
      if (t > E && t < best && y >= -1 && y <= 1) {
        best = t;
        nx = ox + t * dx;
        nz = oz + t * dz;
        ny = cone ? (1 - y) / 4 : 0;
      }
    }
  }
  for (const y of cone ? [-1] : [-1, 1]) {
    const t = (y - oy) / dy,
      x = ox + t * dx,
      z = oz + t * dz;
    if (t > E && t < best && x * x + z * z <= 1) {
      best = t;
      nx = 0;
      nz = 0;
      ny = y;
    }
  }
  return best;
}
let hT = 0,
  hI = -1,
  hx = 0,
  hy = 0,
  hz = 0,
  lx = 0,
  ly = 0,
  lz = 0,
  qx = 0,
  qy = 0,
  qz = 0,
  hU = 0,
  hV = 0;
let hO = null; // what was hit
// Finds the nearest shape in Q closer than hT. Returns its place in Q.o, or -1.
function strike(Q, ox, oy, oz, dx, dy, dz) {
  const B = Q.b,
    n = meets(Q.tree, ox, oy, oz, dx, dy, dz, hT, near);
  let best = -1;
  for (let m = 0; m < n; m++) {
    const i = near[m],
      j = i * 4,
      x = ox - B[j],
      y = oy - B[j + 1],
      z = oz - B[j + 2],
      b = x * dx + y * dy + z * dz,
      c = x * x + y * y + z * z - B[j + 3];
    // misses the ball around the shape, or something nearer is hit already
    if (c > 0 && (b > 0 || b * b < c || -b - Math.sqrt(b * b - c) > hT)) continue;
    const o = Q.o[i],
      R = o.R,
      s = o.s,
      ax = (R[0] * x + R[3] * y + R[6] * z) / s[0],
      ay = (R[1] * x + R[4] * y + R[7] * z) / s[1],
      az = (R[2] * x + R[5] * y + R[8] * z) / s[2],
      ex = (R[0] * dx + R[3] * dy + R[6] * dz) / s[0],
      ey = (R[1] * dx + R[4] * dy + R[7] * dz) / s[1],
      ez = (R[2] * dx + R[5] * dy + R[8] * dz) / s[2];
    cM = o.mesh;
    const t = loc(o.type, ax, ay, az, ex, ey, ez, hT, false);
    // where two shapes touch, the first in the list shows
    if (t < hT || (t == hT && t < 1e9 && i < best)) {
      hT = t;
      best = i;
      lx = ax + t * ex;
      ly = ay + t * ey;
      lz = az + t * ez;
      qx = nx;
      qy = ny;
      qz = nz;
      hU = mU;
      hV = mV;
    }
  }
  return best;
}
// The same for copies: the ray is moved to where the shapes that are copied stand. hO gets
// the shape as it is in that copy.
function among(Q, ox, oy, oz, dx, dy, dz) {
  const A = Q.at,
    n = meets(Q.tree, ox, oy, oz, dx, dy, dz, hT, nearC);
  let at = -1,
    k = -1;
  for (let m = 0; m < n; m++) {
    const j = nearC[m] * 13,
      x = ox - A[j],
      y = oy - A[j + 1],
      z = oz - A[j + 2],
      f = A[j + 3],
      far = hT;
    hT = Math.min(far / f, 9e8); // a miss is 1e9
    const p = strike(
      Q.kit,
      (A[j + 4] * x + A[j + 7] * y + A[j + 10] * z) / f,
      (A[j + 5] * x + A[j + 8] * y + A[j + 11] * z) / f,
      (A[j + 6] * x + A[j + 9] * y + A[j + 12] * z) / f,
      A[j + 4] * dx + A[j + 7] * dy + A[j + 10] * dz,
      A[j + 5] * dx + A[j + 8] * dy + A[j + 11] * dz,
      A[j + 6] * dx + A[j + 9] * dy + A[j + 12] * dz,
    );
    if (p < 0) hT = far;
    else {
      hT *= f;
      at = j;
      k = p;
    }
  }
  if (k < 0) return;
  const o = Q.kit.o[k],
    R = o.R,
    f = A[at + 3],
    c = (r, i) => A[at + r] * R[i] + A[at + r + 1] * R[i + 3] + A[at + r + 2] * R[i + 6];
  hI = K.o.length;
  hO = {
    id: Q.id,
    copy: true,
    type: o.type,
    mesh: o.mesh,
    m: o.m,
    clear: o.clear,
    lit: o.lit,
    s: [o.s[0] * f, o.s[1] * f, o.s[2] * f],
    R: [c(4, 0), c(4, 1), c(4, 2), c(7, 0), c(7, 1), c(7, 2), c(10, 0), c(10, 1), c(10, 2)],
  };
}
function hit(ox, oy, oz, dx, dy, dz) {
  hT = 1e9;
  hI = -1;
  if (K.fl != "none" && dy < 0) {
    const t = -oy / dy;
    if (t > E) {
      hT = t;
      hI = -2;
      hx = 0;
      hy = 1;
      hz = 0;
    }
  }
  const k = strike(K, ox, oy, oz, dx, dy, dz);
  if (k >= 0) {
    hI = k;
    hO = K.o[k];
  }
  for (const Q of K.sets) among(Q, ox, oy, oz, dx, dy, dz);
  if (hI >= 0) {
    const o = hO,
      R = o.R,
      a = qx / o.s[0],
      b = qy / o.s[1],
      c = qz / o.s[2];
    hx = R[0] * a + R[1] * b + R[2] * c;
    hy = R[3] * a + R[4] * b + R[5] * c;
    hz = R[6] * a + R[7] * b + R[8] * c;
    const l = 1 / (hyp(hx, hy, hz) || 1);
    hx *= l;
    hy *= l;
    hz *= l;
  }
  return hI != -1;
}
// How much light gets past the shapes in Q
function veil(Q, ox, oy, oz, dx, dy, dz, far, lamp) {
  let L = 1;
  const B = Q.b,
    n = meets(Q.tree, ox, oy, oz, dx, dy, dz, far, near);
  for (let m = 0; m < n; m++) {
    const i = near[m],
      j = i * 4,
      x = ox - B[j],
      y = oy - B[j + 1],
      z = oz - B[j + 2],
      b = x * dx + y * dy + z * dz,
      c = x * x + y * y + z * z - B[j + 3];
    if (c > 0 && (b > 0 || b * b < c || -b - Math.sqrt(b * b - c) > far)) continue;
    const o = Q.o[i];
    if (lamp && o.lit) continue;
    const R = o.R,
      s = o.s;
    cM = o.mesh;
    if (
      loc(
        o.type,
        (R[0] * x + R[3] * y + R[6] * z) / s[0],
        (R[1] * x + R[4] * y + R[7] * z) / s[1],
        (R[2] * x + R[5] * y + R[8] * z) / s[2],
        (R[0] * dx + R[3] * dy + R[6] * dz) / s[0],
        (R[1] * dx + R[4] * dy + R[7] * dz) / s[1],
        (R[2] * dx + R[5] * dy + R[8] * dz) / s[2],
        far,
        true,
      ) < far
    ) {
      L *= o.m.glass * 0.8;
      if (L < 0.02) return 0;
    }
  }
  return L;
}
// How much light gets through in direction d, from 0 to 1. Lamps are `far` away and
// do not block lamp light, or they would shade themselves.
function shade(ox, oy, oz, d, far, lamp) {
  if (!K.shad) return 1;
  const [dx, dy, dz] = d;
  let L = veil(K, ox, oy, oz, dx, dy, dz, far, lamp);
  for (const { tree, at: A, kit } of K.sets) {
    if (!L) return 0;
    const n = meets(tree, ox, oy, oz, dx, dy, dz, far, nearC);
    for (let m = 0; m < n && L; m++) {
      const j = nearC[m] * 13,
        x = ox - A[j],
        y = oy - A[j + 1],
        z = oz - A[j + 2],
        f = A[j + 3];
      L *= veil(
        kit,
        (A[j + 4] * x + A[j + 7] * y + A[j + 10] * z) / f,
        (A[j + 5] * x + A[j + 8] * y + A[j + 11] * z) / f,
        (A[j + 6] * x + A[j + 9] * y + A[j + 12] * z) / f,
        A[j + 4] * dx + A[j + 7] * dy + A[j + 10] * dz,
        A[j + 5] * dx + A[j + 8] * dy + A[j + 11] * dz,
        A[j + 6] * dx + A[j + 9] * dy + A[j + 12] * dz,
        Math.min(far / f, 9e8),
        lamp,
      );
    }
  }
  return L;
}
// Two directions across d, and an angle to turn them by that differs at every point:
// fine grain instead of stripes. It comes from the position, so every worker gets the
// same picture.
function fan(ox, oy, oz, d) {
  const flat = Math.abs(d[1]) < 0.9,
    l = flat ? hyp(d[0], d[2]) : hyp(d[1], d[2]),
    U = flat ? [d[2] / l, 0, -d[0] / l] : [0, -d[2] / l, d[1] / l],
    V = [
      d[1] * U[2] - d[2] * U[1],
      d[2] * U[0] - d[0] * U[2],
      d[0] * U[1] - d[1] * U[0],
    ],
    h = Si(ox * 12.9898 + oy * 78.233 + oz * 37.719) * 43758.5453;
  return [U, V, (h - Math.floor(h)) * 2 * PI];
}
// shade(), but with soft edges: several rays toward a round light instead of one.
// `size` is the radius of the light seen from here, 1 = as wide as it is far away.
function shadow(ox, oy, oz, d, far, lamp, size) {
  if (!K.shad || !K.soft) return shade(ox, oy, oz, d, far, lamp);
  size *= K.soft;
  const [U, V, turn] = fan(ox, oy, oz, d);
  let sum = 0,
    first = 0,
    same = true;
  for (let i = 0; i < 16; i++) {
    // ponytail: if 4 spread out rays agree, the other 12 are skipped, so the
    // shadow of something very thin can get lost
    if (i == 4 && (same || afar)) return sum / 4;
    const j = (i * 7 + 15) % 16,
      r = Math.sqrt((j + 0.5) / 16) * size,
      a = j * 2.39996 + turn,
      u = C(a) * r,
      v = Si(a) * r,
      x = d[0] + U[0] * u + V[0] * v,
      y = d[1] + U[1] * u + V[1] * v,
      z = d[2] + U[2] * u + V[2] * v,
      n = hyp(x, y, z),
      s = shade(ox, oy, oz, [x / n, y / n, z / n], far * n, lamp);
    if (!i) first = s;
    else if (s != first) same = false;
    sum += s;
  }
  return sum / 16;
}
// ---------- textures ----------
let tr = 0,
  tg = 0,
  tb = 0;
// Reads the picture of a model at u, v into tr, tg and tb, mixed from the 4 nearest
// pixels. Clear pixels do not count, so cut out leaves get no dark edges. Returns how
// solid it is, 0 to 1.
// ponytail: no smaller versions for far away, so fine patterns there can flicker
// between pixels. Smooth edges hides most of it.
function texel({ d, w, h }, u, v) {
  const x = (u - Math.floor(u)) * w - 0.5,
    y = (v - Math.floor(v)) * h - 0.5,
    X = Math.floor(x),
    Y = Math.floor(y);
  let sum = 0;
  tr = tg = tb = 0;
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const k = (((Y + j + h) % h) * w + ((X + i + w) % w)) * 4,
        a = (i ? x - X : 1 - x + X) * (j ? y - Y : 1 - y + Y) * d[k + 3];
      tr += d[k] * a;
      tg += d[k + 1] * a;
      tb += d[k + 2] * a;
      sum += a;
    }
  const f = 1 / (sum * 255 || 1);
  tr *= f;
  tg *= f;
  tb *= f;
  return sum / 255;
}
// Where x, y, z is on the surface, for patterns that are flat: around round shapes and
// straight onto the others. A whole number of steps goes around, so there is no seam.
function across(M, o, x, y, z) {
  const X = Math.abs(qx),
    Y = Math.abs(qy),
    Z = Math.abs(qz),
    ball = o.type == "sphere" || o.type == "torus";
  if (ball || ((o.type == "cyl" || o.type == "cone") && Y < 0.9))
    return [
      (Math.atan2(lx, lz) / PI) * Math.max(1, Math.floor((o.s[0] + o.s[2]) * M.k * 1.5708 + 0.5)),
      ball ? Math.asin(cl(ly / (hyp(lx, ly, lz) || 1), -1, 1)) * o.s[1] * M.k : y,
    ];
  return Y > X && Y > Z ? [x, z] : X > Z ? [z, y] : [x, y];
}
// a fixed random number for square i, j
const dice = (i, j) => G[(i & 255) | ((j & 255) << 8)];
// How much of color 2 there is in cloth. Mostly that is the shadow between the threads.
function thread(M, o, x, y, z) {
  const [a, c] = across(M, o, x, y, z),
    // how far from the edges of a thread, 0 to 1
    round = (v) => Math.sqrt(Math.max(Si((v - Math.floor(v)) * PI), 0));
  if (M.tex == "knit") {
    // two slanted loops in each stitch
    const u = Math.abs(a * 6 - Math.floor(a * 6) - 0.5);
    return 1 - round(c * 6 - u * 1.6) * round(u * 2);
  }
  const n = M.tex == "denim" ? 28 : 20,
    u = a * n,
    v = c * n,
    i = Math.floor(u),
    j = Math.floor(v);
  // the light threads go over one and under three, a step to the side in each row
  if (n == 28) return ((i + j) & 3 ? 0.22 * (1 - round(u)) : 0.6 * round(v)) + 0.15 * dice(i, j >> 2);
  // over one and under one, and no two threads are quite the same
  const over = (i + j) & 1;
  return 1 - round(over ? v : u) * (0.7 + 0.3 * round(over ? u : v)) * (0.8 + 0.2 * dice(over ? j : i, over));
}
// Puts the logo on top of the color in tr, tg and tb. Returns how solid it is there, 0 to 1.
function stamp(M, o) {
  const { px, n, u: a, v: b } = M.logo,
    u = a[0] * lx + a[1] * ly + a[2] * lz + a[3],
    v = b[0] * lx + b[1] * ly + b[2] * lz + b[3];
  if (u < 0 || u > 1 || v < 0 || v > 1 || n[0] * qx + n[1] * qy + n[2] * qz < 0.05 * hyp(qx, qy, qz)) return 0;
  const r = tr,
    g = tg,
    c = tb,
    s = texel(px, u, v),
    // printed on cloth, the threads still show
    f = CLOTH.includes(M.tex) ? s * (1 - 0.45 * thread(M, o, lx * o.s[0] * M.k, ly * o.s[1] * M.k, lz * o.s[2] * M.k)) : s;
  tr = r * (1 - s) + tr * f;
  tg = g * (1 - s) + tg * f;
  tb = c * (1 - s) + tb * f;
  return s;
}
function tex(M, o) {
  let t = 0;
  const k = M.k,
    x = lx * o.s[0] * k,
    y = ly * o.s[1] * k,
    z = lz * o.s[2] * k;
  switch (M.tex) {
    case "marble":
      t =
        1 -
        cl(
          Math.abs(
            Si(
              (x + z) * 3 +
                y * 2.2 +
                9 * fbm(x * 1.5 + z + 20, y * 1.5 + 20, 5),
            ),
          ) * 2.4,
          0,
          1,
        );
      t *= 0.75;
      break;
    case "wood": {
      const r =
        hyp(x, z + 0.35) * 7 + 2.2 * fbm(x + 9, y * 0.7 + z + 9, 3);
      t = r - Math.floor(r);
      t = t < 0.8 ? t / 0.8 : (1 - t) * 5;
      t = t * 0.8 + 0.2 * noise(x * 28, y * 2.5 + z * 3);
      break;
    }
    case "check":
      if (o.type == "sphere" || o.type == "torus") {
        const l = hyp(lx, ly, lz) || 1;
        t =
          (Math.floor((Math.atan2(lx, lz) / PI + 1) * 6 * k) +
            Math.floor((Math.acos(cl(ly / l, -1, 1)) / PI) * 6 * k)) &
          1;
      } else
        t =
          (Math.floor(x * 2 + 1e-3 + 50) +
            Math.floor(y * 2 + 1e-3 + 50) +
            Math.floor(z * 2 + 1e-3 + 50)) &
          1;
      break;
    case "stripes":
      t = Math.floor(y * 4 + 100.001) & 1;
      break;
    case "fade":
      t = cl(0.5 - ly * 0.5 * k, 0, 1);
      break;
    case "brick":
    case "tiles": {
      const brick = M.tex == "brick",
        [a, c] = across(M, o, x, y, z),
        v = c * (brick ? 4 : 2),
        j = Math.floor(v),
        u = a * 2 + (brick ? 0.5 * (j & 1) : 0),
        i = Math.floor(u);
      // color 2 between them, and no two are quite the same
      t = u - i < (brick ? 0.05 : 0.04) || v - j < (brick ? 0.1 : 0.04) ? 1 : dice(i, j) * (brick ? 0.35 : 0.12);
      break;
    }
    case "rust":
      t =
        cl((fbm(x * 2 + z + 30, y * 2 + z * 0.7 + 30, 5) - 0.42) * 6, 0, 1) *
        (0.7 + 0.3 * noise(x * 17 + z * 9 + 60, y * 17 - z * 5 + 60));
      break;
    case "carbon": {
      // threads that go over two and under two
      const [a, c] = across(M, o, x, y, z),
        u = a * 12,
        v = c * 12,
        over = ((Math.floor(u) + Math.floor(v)) & 3) < 2;
      t = 1 - (over ? 1 : 0.5) * Si((over ? v - Math.floor(v) : u - Math.floor(u)) * PI);
      break;
    }
    case "circuit": {
      const [a, c] = across(M, o, x, y, z),
        i = Math.floor(a * 4),
        j = Math.floor(c * 4),
        u = a * 4 - i - 0.5,
        v = c * 4 - j - 0.5,
        // the squares that share a side agree on whether a line crosses it
        R = dice(i, j) > 0.5,
        L = dice(i - 1, j) > 0.5,
        U = dice(i + 91, j + 37) > 0.5,
        B = dice(i + 91, j + 36) > 0.5,
        d = hyp(u, v);
      t = +((Math.abs(v) < 0.07 && (u > 0 ? R : L)) || (Math.abs(u) < 0.07 && (v > 0 ? U : B)));
      // a line that ends gets a ring to solder in
      if (R + L + U + B == 1 && d < 0.22) t = +(d > 0.09);
      break;
    }
    case "weave":
    case "denim":
    case "knit":
      t = thread(M, o, x, y, z);
      break;
    case "granite":
      t = cl(
        (noise(x * 13 + z * 7, y * 13 + z * 5) * 0.6 +
          noise(x * 29 + z * 11, y * 29 - z * 17) * 0.6 -
          0.25) *
          1.5,
        0,
        1,
      );
      break;
    case "clouds":
      t = cl((fbm(x * 2 + z + 9, y * 2.4 + z * 0.6 + 4, 5) - 0.4) * 4, 0, 1);
      break;
    case "water":
      t = cl(
        1 -
          Math.abs(
            noise(x * 4 + z * 2 + 9, y * 5 + 7) +
              noise(x * 7 - z * 3 + 40, y * 3 + z * 6 + 30) -
              1,
          ) *
            4,
        0,
        1,
      );
      t *= t * 0.8;
      break;
    case "fire":
      t = cl(
        ly * 0.55 +
          0.5 +
          (fbm(x * 5 + z * 3 + 20, y * 2.2 - z + 20, 4) - 0.47) * 2.2,
        0,
        1,
      );
      break;
    case "lava":
      t = cl(
        1.15 -
          Math.abs(fbm(x * 1.8 + z + 20, y * 1.8 - z * 1.3 + 20, 4) - 0.47) *
            14,
        0,
        1,
      );
      break;
    case "ground": {
      // low ground, rock on slopes and high up, and snow at the top where it can lie
      const w = fbm(x * 1.3 + z * 0.3 + 20, z * 1.3 - y * 0.7 + 20, 4) - 0.47,
        h = ly * 0.5 + 0.5 + w * 0.3,
        p = Math.max(cl((0.74 - hy + w * 0.4) * 5, 0, 1), cl((h - M.rock) * 7, 0, 1)),
        q = M.snow < 1 ? cl((h - M.snow) * 9, 0, 1) * cl((hy - 0.5) * 6, 0, 1) : 0,
        // not quite the same color everywhere
        l = 0.8 + 0.25 * noise(x * 9 + y * 5 + 40, z * 9 - y * 4 + 40) + 0.5 * w;
      tr = (M.a[0] + (M.b[0] - M.a[0]) * p) * (1 - q) * l + M.c[0] * q;
      tg = (M.a[1] + (M.b[1] - M.a[1]) * p) * (1 - q) * l + M.c[1] * q;
      tb = (M.a[2] + (M.b[2] - M.a[2]) * p) * (1 - q) * l + M.c[2] * q;
      return;
    }
    case "own":
      if (o.mesh?.pic?.px) {
        texel(o.mesh.pic.px, hU, hV);
        tr *= M.a[0];
        tg *= M.a[1];
        tb *= M.a[2];
        return;
      }
      break;
    case "image":
      if (M.img) {
        let u, v;
        if (o.type == "sphere" || o.type == "torus") {
          const l = hyp(lx, ly, lz) || 1;
          u = (Math.atan2(-lx, lz) / PI) * 1 + 0.5;
          v = Math.acos(cl(ly / l, -1, 1)) / PI;
        } else if (
          (o.type == "cyl" || o.type == "cone") &&
          Math.abs(qy) < 0.9
        ) {
          u = -Math.atan2(lx, -lz) / PI + 0.5;
          v = 0.5 - ly / 2;
        } else {
          const X = Math.abs(qx),
            Y = Math.abs(qy),
            Z = Math.abs(qz);
          if (Y > X && Y > Z) {
            u = lx / 2 + 0.5;
            v = 0.5 - lz / 2;
          } else if (X > Z) {
            u = (qx > 0 ? lz : -lz) / 2 + 0.5;
            v = 0.5 - ly / 2;
          } else {
            u = (qz > 0 ? -lx : lx) / 2 + 0.5;
            v = 0.5 - ly / 2;
          }
        }
        u = (u - 0.5) * k + 0.5;
        v = (v - 0.5) * k + 0.5;
        u -= Math.floor(u);
        v -= Math.floor(v);
        const i = (((v * TS) & (TS - 1)) * TS + ((u * TS) & (TS - 1))) * 4;
        tr = M.img[i] / 255;
        tg = M.img[i + 1] / 255;
        tb = M.img[i + 2] / 255;
        return;
      }
  }
  tr = M.a[0] + (M.b[0] - M.a[0]) * t;
  tg = M.a[1] + (M.b[1] - M.a[1]) * t;
  tb = M.a[2] + (M.b[2] - M.a[2]) * t;
}
// ---------- bumps ----------
// The height of a bump pattern at x, y, z: the place on the shape in units, times the
// density. webgl.js has the same patterns.
function height(M, o, x, y, z) {
  let h = 0;
  if (M.bump == "scratches") {
    // thin broken lines in three directions
    for (let i = 0; i < 3; i++) {
      const c = C(i * 1.1 + 0.3),
        s = Si(i * 1.1 + 0.3),
        p = x * c + y * s + z * 0.7,
        q = y * c - x * s + z * 0.5;
      h -=
        cl(1 - Math.abs(noise(p * 9 + i * 31, q * 0.7 + i * 17) - 0.5) * 8, 0, 1) *
        cl((noise(q * 1.3 + i * 13, p * 2 + 50) - 0.45) * 6, 0, 1);
    }
    return h * 0.008;
  }
  // ridges that run up and down
  if (M.bump == "bark")
    return (
      (0.5 - Math.abs(noise(x * 6 + y * 0.4 + 20, z * 6 + y * 0.9 + 20) - 0.5) +
        0.35 * noise(x * 15 + y * 2 + 5, z * 15 - y * 3 + 40)) *
      0.16
    );
  // wide and soft, mostly hanging down
  if (M.bump == "folds")
    return (
      (noise(x * 1.7 + z * 1.3 + y * 0.4 + 20, y * 0.5 - z * 0.4 + 20) +
        0.4 * noise(x * 3.1 - z * 2.3 - y * 0.9 + 50, y * 1.1 + z * 0.8 + 50)) *
      0.3
    );
  // scales: rows that overlap like roof tiles, around round shapes or flat on the others
  let u, v;
  const X = Math.abs(qx),
    Y = Math.abs(qy),
    Z = Math.abs(qz),
    ball = o.type == "sphere" || o.type == "torus";
  if (ball || ((o.type == "cyl" || o.type == "cone") && Y < 0.9)) {
    const a = x / o.s[0],
      b = y / o.s[1],
      c = z / o.s[2];
    // a whole number around, so there is no seam
    u = (Math.atan2(a, c) / PI) * Math.max(2, Math.round((o.s[0] + o.s[2]) * M.k * 4));
    v = ball ? Math.asin(cl(b / (hyp(a, b, c) || 1), -1, 1)) * o.s[1] * 5 : y * 5;
  } else {
    u = (Y > X && Y > Z ? x : X > Z ? z : x) * 5;
    v = (Y > X && Y > Z ? z : y) * 5;
  }
  const j = Math.floor(v);
  u += 0.5 * (j & 1);
  u -= Math.floor(u) + 0.5;
  v -= j + 2 * u * u;
  if (v < 0) {
    // below the round edge the row underneath shows
    u = 0.5 - Math.abs(u);
    v = 1 + v + 2 * (0.5 - u) * (0.5 - u) - 2 * u * u;
  }
  return (1 - v / 1.5 - u * u) * 0.1;
}
// how the bumps tilt the surface at the last hit, as a direction to take from the normal
let ux = 0,
  uy = 0,
  uz = 0;
function bump(M, o) {
  const x = lx * o.s[0] * M.k,
    y = ly * o.s[1] * M.k,
    z = lz * o.s[2] * M.k,
    e = 0.005,
    h = height(M, o, x, y, z),
    f = (2 * M.rise) / e,
    a = (height(M, o, x + e, y, z) - h) * f,
    b = (height(M, o, x, y + e, z) - h) * f,
    c = (height(M, o, x, y, z + e) - h) * f,
    R = o.R,
    l = Math.min(1, 1.2 / (hyp(a, b, c) || 1)); // edges of scales are steep
  ux = (R[0] * a + R[1] * b + R[2] * c) * l;
  uy = (R[3] * a + R[4] * b + R[5] * c) * l;
  uz = (R[6] * a + R[7] * b + R[8] * c) * l;
}
// ---------- particles ----------
// adds the particles between the eye and distance T to the color in r0, g0, b0
function haze(ox, oy, oz, dx, dy, dz, T) {
  const s = K.sun;
  let r = 0,
    g = 0,
    b = 0,
    see = 1,
    ar = 0,
    ag = 0,
    ab = 0;
  for (const B of K.fx) {
    const X = B.x - ox,
      Y = B.y - oy,
      Z = B.z - oz,
      m = X * dx + Y * dy + Z * dz;
    if (
      m + B.r < 0 ||
      m - B.r > T ||
      X * X + Y * Y + Z * Z - m * m > B.r * B.r
    )
      continue;
    const d = B.d;
    for (let i = 0; i < d.length; i += PN) {
      const x = d[i] - ox,
        y = d[i + 1] - oy,
        z = d[i + 2] - oz,
        R = d[i + 3],
        t = x * dx + y * dy + z * dz,
        q = (x * x + y * y + z * z - t * t) / (R * R);
      if (q >= 1) continue;
      // fade where the particle meets a surface or the eye
      let a =
        d[i + 7] * cl(((T - t) / R) * 0.5 + 0.5, 0, 1) * cl(t / R, 0, 1);
      if (a <= 0) continue;
      const kind = d[i + 8];
      if (kind == GLOW) {
        a *= (1 - q) * (1 - q);
        ar += d[i + 4] * a;
        ag += d[i + 5] * a;
        ab += d[i + 6] * a;
        continue;
      }
      // from the middle of the particle to the ray, in radii
      const u = (t * dx - x) / R,
        v = (t * dy - y) / R,
        w = (t * dz - z) / R;
      let l = 1,
        hi = 0;
      if (kind == SOFT) {
        a *= (1 - q) * (1 - q);
        l = 0.85 + 0.15 * v + 0.15 * (u * s[0] + v * s[1] + w * s[2]);
      } else if (kind == HARD) a *= cl((1 - q) * 6, 0, 1);
      else {
        hi = cl((v * 0.8 - u * 0.6 - 0.45) * 8, 0, 1) * cl((0.7 - q) * 8, 0, 1);
        a *= Math.max(
          0.08 + 0.75 * cl((q - 0.5) * 2.2, 0, 1) * cl((1 - q) * 12, 0, 1),
          hi,
        );
      }
      const k = see * a;
      r += k * (d[i + 4] * l + hi);
      g += k * (d[i + 5] * l + hi);
      b += k * (d[i + 6] * l + hi);
      see *= 1 - a;
    }
  }
  r0 = r0 * see + r + ar;
  g0 = g0 * see + g + ag;
  b0 = b0 * see + b + ab;
  al = 1 - (1 - al) * see * (1 - Math.min(Math.max(ar, ag, ab), 1));
}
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
// ---------- ray tracing ----------
let MD = 5,
  al = 1, // how solid the last ray is, below 1 only with a transparent background
  gw = 0, // glow of the surface the last ray hit
  farOff = 1e9, // from here on, shadows and blurry reflections get fewer rays
  afar = false; // the last ray from the camera hit something beyond that
// How much the last ray should shine in the bloom, from 0 to 1: glowing surfaces,
// and everything brighter than white, such as sparks and highlights.
const shine = () => cl(Math.max(gw, (Math.max(r0, g0, b0) - 1) * 6), 0, 1);
// trace(), but the average of n rays spread around direction d, for blurry reflections.
// N is the surface normal: rays that would go into the surface are turned back out.
function smear(ox, oy, oz, d, N, blur, n, dep) {
  const [U, V, turn] = fan(ox, oy, oz, d);
  let r = 0,
    g = 0,
    b = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.sqrt((i + 0.5) / n) * blur * 0.5,
      a = i * 2.39996 + turn,
      u = C(a) * s,
      v = Si(a) * s;
    let x = d[0] + U[0] * u + V[0] * v,
      y = d[1] + U[1] * u + V[1] * v,
      z = d[2] + U[2] * u + V[2] * v;
    const q = 2 * Math.min(x * N[0] + y * N[1] + z * N[2], 0);
    x -= q * N[0];
    y -= q * N[1];
    z -= q * N[2];
    const l = hyp(x, y, z);
    trace(ox, oy, oz, x / l, y / l, z / l, dep);
    r += r0;
    g += g0;
    b += b0;
  }
  r0 = r / n;
  g0 = g / n;
  b0 = b / n;
}
// Clear water: what is seen under the point x, z of its surface, which has normal n, by a ray
// in direction d. Leaves the color in r0, g0 and b0.
function under(x, z, dx, dy, dz, n1, n2, n3, dep) {
  const eta = 1 / 1.33,
    c = -(dx * n1 + dy * n2 + dz * n3),
    k = eta * c - Math.sqrt(Math.max(1 - eta * eta * (1 - c * c), 0)),
    X = eta * dx + k * n1,
    Y = Math.min(eta * dy + k * n2, -0.1),
    Z = eta * dz + k * n3,
    l = 1 / hyp(X, Y, Z),
    a = X * l,
    b = Y * l,
    d = Z * l,
    s = K.sun;
  let far = K.deep / -b;
  if (dep < MD && hit(x, -1e-3, z, a, b, d) && hT < far) {
    far = hT;
    trace(x, -1e-3, z, a, b, d, dep + 1);
  } else {
    // the bottom, with the bright net that waves make on it
    const u = x + a * far,
      v = z + d * far,
      t = 1 - 0.5 * cl((fbm(u * 0.9 + 20, v * 0.9 + 20, 4) - 0.3) * 2, 0, 1),
      net = Math.pow(cl(1 - Math.abs(noise(u * 1.9 + 9, v * 1.9) + noise(u * 2.7 + 40, v * 2.3 + 30) - 1) * 2.2, 0, 1), 3),
      sun = Math.max(s[1], 0) * (0.75 + 0.8 * net) * (s[1] > 0 ? shade(u, 1e-3 - K.deep, v, s, 1e8, false) : 0);
    r0 = K.fa[0] * t * (K.amb[0] + K.sc[0] * sun);
    g0 = K.fa[1] * t * (K.amb[1] + K.sc[1] * sun);
    b0 = K.fa[2] * t * (K.amb[2] + K.sc[2] * sun);
  }
  // the water takes away the colors it does not have, and hides what is far away
  const clear = Math.exp(-far * 0.22),
    f = (v, i) =>
      v * Math.exp(-far * (1 - K.fb[i]) * 0.5) * clear + K.fb[i] * (K.amb[i] + K.sc[i] * 0.5 * Math.max(s[1], 0)) * (1 - clear);
  r0 = f(r0, 0);
  g0 = f(g0, 1);
  b0 = f(b0, 2);
}
// How much foam there is at x, z, 0 to 1: around everything that stands in the water.
function foam(x, z, u, v) {
  let near = 0.35;
  for (let i = 0; i < 6; i++) if (hit(x, 0.01, z, C(i * 1.0472 + 0.3), 0, Si(i * 1.0472 + 0.3))) near = Math.min(near, hT);
  return near < 0.35 ? cl((1 - near / 0.35) * 1.6 + (noise(u * 8 + 9, v * 8) + noise(u * 19, v * 19 + 7) - 1) * 1.5 - 0.3, 0, 1) : 0;
}
// Light rays: mist that the sun shines on, seen along a ray that ends at distance T. What
// stands in front of the sun leaves dark parts in it.
function beams(ox, oy, oz, dx, dy, dz, T) {
  const s = K.sun,
    far = Math.min(T, 25),
    n = 32,
    step = far / n,
    // starts at another place for each ray, or there would be stripes
    h = Si(dx * 1289.898 + dy * 7823.3 + dz * 3771.9) * 43758.5453,
    any = h - Math.floor(h),
    // brighter when looking toward the sun
    look = 0.6 + 0.6 * Math.pow(Math.max(dx * s[0] + dy * s[1] + dz * s[2], 0), 6);
  let lit = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + any) * step;
    lit += shade(ox + dx * t, oy + dy * t, oz + dz * t, s, 1e8, false);
  }
  // much light in the way soon fills the picture, so more of it adds less and less
  const a = 0.7 * (1 - Math.exp(-K.rays * 0.5 * lit * step)),
    see = 1 - a * 0.75;
  r0 = r0 * see + K.sc[0] * a * look;
  g0 = g0 * see + K.sc[1] * a * look;
  b0 = b0 * see + K.sc[2] * a * look;
}
// how much of a wet street is under water at u, v: 0 to 1
const puddle = (u, v) => cl((fbm(u * 0.45 + 20, v * 0.45 + 20, 4) - 0.44) * 9, 0, 1);
function trace(ox, oy, oz, dx, dy, dz, dep) {
  const some = hit(ox, oy, oz, dx, dy, dz);
  if (!dep) afar = hT > farOff;
  const    // the camera sees neither sky nor floor, but mirrors and glass do
    bare = K.bare && !dep;
  if (!some || (bare && hI == -2)) {
    if (bare) r0 = g0 = b0 = 0;
    else sky(dx, dy, dz);
    al = bare ? 0 : 1;
    gw = 0;
    const T = hT;
    if (K.fx.length) haze(ox, oy, oz, dx, dy, dz, T);
    if (K.rays && !dep && !bare) beams(ox, oy, oz, dx, dy, dz, T);
    return;
  }
  const T = hT,
    I = hI,
    x = ox + dx * T,
    y = oy + dy * T,
    z = oz + dz * T;
  let n1 = hx,
    n2 = hy,
    n3 = hz,
    refl,
    gl = 0,
    glow = 0,
    bend = 1,
    blur = 0,
    rough = false,
    fades = true, // in the haze
    wet = false, // clear water, which has its light already
    gs,
    r,
    g,
    b;
  if (I == -2) {
    const f = K.fl,
      u = x / K.ft,
      v = z / K.ft;
    let t = 0;
    gs = 0.3;
    refl = K.fr;
    if (f == "check") t = (Math.floor(u) + Math.floor(v)) & 1;
    else if (f == "marble")
      t =
        (1 -
          cl(
            Math.abs(
              Si((u + v) * 1.4 + 9 * fbm(u * 0.7 + 20, v * 0.7 + 20, 5)),
            ) * 2.4,
            0,
            1,
          )) *
        0.75;
    else if (f == "grid") {
      const w = 0.03 + T * 0.0022,
        a = u - Math.floor(u),
        c = v - Math.floor(v);
      t = Math.min(a, 1 - a) < w || Math.min(c, 1 - c) < w ? 0 : 1;
    } else if (f == "water") {
      const e = 0.35 / (1 + T * 0.05);
      n1 =
        (noise(u * 1.6 + 3, v * 3.2) - 0.5) * e +
        (noise(u * 4, v * 8 + 7) - 0.5) * e * 0.5;
      n3 = (noise(u * 1.6 + 60, v * 3.2 + 30) - 0.5) * e;
      n2 = 1;
      const l = 1 / hyp(n1, 1, n3);
      n1 *= l;
      n2 *= l;
      n3 *= l;
      t = 0.6;
      gs = 0.9;
      refl = K.fr + (1 - K.fr) * Math.pow(1 - Math.abs(dy), 4) * 0.7;
    }
    else if (f == "clear") {
      const e = 0.25 / (1 + T * 0.05);
      n1 = (noise(u * 1.1 + 3, v * 2) - 0.5) * e + (noise(u * 4.3, v * 5.1 + 7) - 0.5) * e * 0.5;
      n3 = (noise(u * 1.1 + 60, v * 2 + 30) - 0.5) * e + (noise(u * 4.3 + 50, v * 5.1) - 0.5) * e * 0.5;
      let l = 1 / hyp(n1, 1, n3);
      n1 *= l;
      n2 = l;
      n3 *= l;
      const over = Math.max(dx * n1 + dy * n2 + dz * n3 + 0.02, 0);
      n1 -= dx * over;
      n2 -= dy * over;
      n3 -= dz * over;
      l = 1 / hyp(n1, n2, n3);
      n1 *= l;
      n2 *= l;
      n3 *= l;
      gs = 0.9;
      refl = (0.04 + 0.96 * Math.pow(1 - Math.abs(dx * n1 + dy * n2 + dz * n3), 5)) * (0.5 + 0.5 * K.fr);
      wet = true;
      under(x, z, dx, dy, dz, n1, n2, n3, dep);
    }
    else if (f != "check" && f != "marble" && f != "grid" && f != "plain") {
      // small things fade away with distance, or they would flicker
      const near = Math.exp(-T / 8),
        e = 0.35 / (1 + T * 0.05);
      if (f == "sand") {
        // ripples from the wind
        const a = 2 * PI * (v * 1.2 + 1.5 * noise(u * 0.6 + 20, v * 0.6 + 20));
        n1 = (noise(u * 1.3 + 9, v * 1.3) - 0.5) * e;
        n3 = C(a) * e * 0.6;
        t = 0.3 + 0.2 * Si(a) * near + (fbm(u * 0.7 + 30, v * 0.7 + 30, 3) - 0.44) * 0.8 + (noise(u * 40, v * 40) - 0.5) * 0.5 * near;
      } else if (f == "grass") {
        const a = noise(u * 26 + v * 3, v * 9),
          c = noise(u * 31 - v * 6, v * 11 + 40);
        n1 = (a - 0.5) * e * 2.2;
        n3 = (c - 0.5) * e * 2.2;
        t = 0.5 + (a * c * 2.4 - 0.6) * near + (fbm(u * 0.8 + 20, v * 0.8 + 20, 3) - 0.44) * 1.2;
        gs = 0.05;
      } else if (f == "snow") {
        n1 = (noise(u * 0.9 + 3, v * 0.9) - 0.5) * e * 1.6 + (noise(u * 5, v * 5 + 7) - 0.5) * e * 0.35;
        n3 = (noise(u * 0.9 + 60, v * 0.9 + 30) - 0.5) * e * 1.6 + (noise(u * 5 + 50, v * 5) - 0.5) * e * 0.35;
        t = (fbm(u * 0.6 + 20, v * 0.6 + 20, 3) - 0.2) * 2;
      } else {
        // wet asphalt, with puddles that are mirrors
        const p = puddle(u, v),
          a = noise(u * 45, v * 45) - 0.5,
          c = noise(u * 45 + 60, v * 45 + 30) - 0.5;
        n1 = a * e * 0.7 * (1 - p) * near;
        n3 = c * e * 0.7 * (1 - p) * near;
        t = 0.25 + 0.6 * p + a * (1 - p) * near;
        gs = 0.2 + 0.7 * p;
        refl = K.fr * (0.25 + 0.75 * p);
        refl += (1 - refl) * Math.pow(1 - Math.abs(dy), 4) * 0.5 * p * K.fr;
      }
      t = cl(t, 0, 1);
      let l = 1 / hyp(n1, 1, n3);
      n1 *= l;
      n2 = l;
      n3 *= l;
      // far away a slope could face away from the eye, and would be black
      const over = Math.max(dx * n1 + dy * n2 + dz * n3 + 0.02, 0);
      n1 -= dx * over;
      n2 -= dy * over;
      n3 -= dz * over;
      l = 1 / hyp(n1, n2, n3);
      n1 *= l;
      n2 *= l;
      n3 *= l;
    }
    if (f != "water") {
      const q = Math.exp(-T / 28);
      t = t * q + 0.5 * (1 - q);
    }
    r = K.fa[0] + (K.fb[0] - K.fa[0]) * t;
    g = K.fa[1] + (K.fb[1] - K.fa[1]) * t;
    b = K.fa[2] + (K.fb[2] - K.fa[2]) * t;
    if (wet) {
      r = r0;
      g = g0;
      b = b0;
      const w = !dep && K.o.length ? foam(x, z, u, v) * 0.9 : 0;
      if (w) {
        const s = Math.max(K.sun[1], 0) * 0.8;
        r += (K.amb[0] + K.sc[0] * s - r) * w;
        g += (K.amb[1] + K.sc[1] * s - g) * w;
        b += (K.amb[2] + K.sc[2] * s - b) * w;
        refl *= 1 - w;
        gs *= 1 - w;
      }
    }
  } else {
    const o = hO,
      M = o.m;
    fades = !o.clear;
    tex(M, o);
    const print = M.logo ? stamp(M, o) : 0;
    r = tr;
    g = tg;
    b = tb;
    // paint hides glass and most of a mirror
    refl = M.refl * (1 - 0.7 * print);
    gl = M.glass * (1 - print);
    gs = M.gloss;
    glow = M.glow;
    // a broken sign: some places along it are dark
    if (M.flick)
      glow *= cl((noise(x * 2.3 + z * 1.7 + 40, y * 2.3 + z * 0.9 + 40) - M.flick) * 8 + 0.5, 0, 1);
    bend = M.bend;
    blur = M.blur;
    gs *= 1 - 0.6 * blur;
    if (M.bump) {
      rough = true;
      bump(M, o);
    }
  }
  const cr = r,
    cg = g,
    cb = b;
  let dn = dx * n1 + dy * n2 + dz * n3;
  const ins = dn > 0;
  if (ins) {
    n1 = -n1;
    n2 = -n2;
    n3 = -n3;
    dn = -dn;
  }
  // the real surface, before the bumps
  const N = [n1, n2, n3];
  if (rough) {
    // only the part along the surface, and never facing away from the eye
    const q = ux * n1 + uy * n2 + uz * n3,
      t = ins ? 1 : -1;
    n1 += t * (ux - q * N[0]);
    n2 += t * (uy - q * N[1]);
    n3 += t * (uz - q * N[2]);
    let l = 1 / hyp(n1, n2, n3);
    const over = Math.max((dx * n1 + dy * n2 + dz * n3) * l + 0.02, 0);
    n1 = n1 * l - dx * over;
    n2 = n2 * l - dy * over;
    n3 = n3 * l - dz * over;
    l = 1 / hyp(n1, n2, n3);
    n1 *= l;
    n2 *= l;
    n3 *= l;
    dn = dx * n1 + dy * n2 + dz * n3;
  }
  const e = 1e-3,
    sharp = 90 / (1 + 8 * blur), // a blurry surface has wide, weak highlights
    s = K.sun,
    ndl = n1 * s[0] + n2 * s[1] + n3 * s[2],
    L = ndl > 0 ? shadow(x + n1 * e, y + n2 * e, z + n3 * e, s, 1e8, false, 0.3) : 0,
    am = 0.75 + 0.25 * n2,
    df = ndl > 0 ? ndl * L : 0;
  // light and highlights from lamps
  let ar = 0,
    ag = 0,
    ab = 0,
    hr = 0,
    hg = 0,
    hb = 0;
  for (const { p, c, k: near } of K.lamps) {
    let a = p[0] - x,
      u = p[1] - y,
      v = p[2] - z;
    const q = a * a + u * u + v * v,
      far = Math.sqrt(q) || 1;
    a /= far;
    u /= far;
    v /= far;
    const nl = n1 * a + n2 * u + n3 * v,
      f = 1 / (1 + q * near) - 0.0025; // 0 where the reach ends
    if (nl <= 0 || f <= 0) continue;
    const w =
      f *
      shadow(
        x + n1 * e,
        y + n2 * e,
        z + n3 * e,
        [a, u, v],
        far,
        true,
        Math.min(0.4 / far, 0.5),
      );
    if (!w) continue;
    ar += c[0] * nl * w;
    ag += c[1] * nl * w;
    ab += c[2] * nl * w;
    const h =
      (n1 * (a - dx) + n2 * (u - dy) + n3 * (v - dz)) /
      (hyp(a - dx, u - dy, v - dz) || 1);
    if (h > 0) {
      const k = Math.pow(h, sharp) * gs * w;
      hr += c[0] * k;
      hg += c[1] * k;
      hb += c[2] * k;
    }
  }
  if (!wet) {
    r *= K.amb[0] * am + K.sc[0] * df + ar;
    g *= K.amb[1] * am + K.sc[1] * df + ag;
    b *= K.amb[2] * am + K.sc[2] * df + ab;
  }
  if (glow) {
    r += (cr * 1.15 - r) * glow;
    g += (cg * 1.15 - g) * glow;
    b += (cb * 1.15 - b) * glow;
  }
  if (dep < MD) {
    if (gl > 0.02) {
      const eta = ins ? bend : 1 / bend,
        k = 1 - eta * eta * (1 - dn * dn);
      if (k > 0) {
        const q = -eta * dn - Math.sqrt(k);
        trace(
          x - n1 * e,
          y - n2 * e,
          z - n3 * e,
          eta * dx + q * n1,
          eta * dy + q * n2,
          eta * dz + q * n3,
          dep + 1,
        );
      } else
        trace(
          x + n1 * e,
          y + n2 * e,
          z + n3 * e,
          dx - 2 * dn * n1,
          dy - 2 * dn * n2,
          dz - 2 * dn * n3,
          dep + 1,
        );
      r = r * (1 - gl) + r0 * cr * gl;
      g = g * (1 - gl) + g0 * cg * gl;
      b = b * (1 - gl) + b0 * cb * gl;
      refl += (1 - refl) * Math.pow(1 + dn, 4) * 0.6;
      if (ins) refl = 0;
    }
    if (K.refl && refl > 0.02) {
      const X = x + n1 * e,
        Y = y + n2 * e,
        Z = z + n3 * e;
      let a = dx - 2 * dn * n1,
        c = dy - 2 * dn * n2,
        d = dz - 2 * dn * n3;
      if (wet) c = Math.abs(c); // a wave does not send it into the water
      if (rough) {
        // a bump must not send the reflection into the shape
        const q = 2 * Math.min(a * N[0] + c * N[1] + d * N[2], 0);
        a -= q * N[0];
        c -= q * N[1];
        d -= q * N[2];
      }
      // fewer rays where they are hard to see: weak reflections, and inside others
      if (blur)
        smear(X, Y, Z, [a, c, d], N, blur, dep > 1 ? 1 : dep || afar || refl < 0.15 ? 4 : 16, dep + 1);
      else trace(X, Y, Z, a, c, d, dep + 1);
      const t = I >= 0 && refl > 0.3 && gl < 0.02;
      r = r * (1 - refl) + r0 * refl * (t ? cr : 1);
      g = g * (1 - refl) + g0 * refl * (t ? cg : 1);
      b = b * (1 - refl) + b0 * refl * (t ? cb : 1);
    }
  }
  r += hr;
  g += hg;
  b += hb;
  if (L > 0 && gs > 0) {
    let a = s[0] - dx,
      c = s[1] - dy,
      d = s[2] - dz;
    const l = 1 / hyp(a, c, d),
      h = (n1 * a + n2 * c + n3 * d) * l;
    if (h > 0) {
      const q = Math.pow(h, sharp) * gs * L;
      r += q;
      g += q;
      b += q;
    }
  }
  const far = I == -2 ? Math.max(K.haze, 1) : fades ? K.haze : 0;
  if (far) {
    const f = 1 - Math.exp(-Math.pow((T * far) / 60, 1.5));
    r += (K.hz[0] - r) * f;
    g += (K.hz[1] - g) * f;
    b += (K.hz[2] - b) * f;
    glow *= 1 - f;
  }
  r0 = r;
  g0 = g;
  b0 = b;
  gw = glow;
  al = 1;
  if (K.fx.length) haze(ox, oy, oz, dx, dy, dz, T);
  if (K.rays && !dep && !K.bare) beams(ox, oy, oz, dx, dy, dz, T);
}
const toB = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (Math.pow(v, 0.92) * 255) | 0);
// Puts a color in the picture. If it is not solid, a is below 1 and the color is already
// multiplied by it; render() divides again when everything else is done.
function dot(d, k, r, g, b, a) {
  const solid = a > 0.999,
    f = solid ? 1 : a;
  d[k] = solid ? toB(r) : a && toB(r / a) * f;
  d[k + 1] = solid ? toB(g) : a && toB(g / a) * f;
  d[k + 2] = solid ? toB(b) : a && toB(b / a) * f;
  d[k + 3] = f * 255;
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
  const l = 1 / hyp(x, y, z);
  return [x * l, y * l, z * l];
};
// camera c on its way to c.to, where t goes from 0 to 1
function between(c, t) {
  const mid = (a, b) => (typeof a == "number" ? a + (b - a) * t : a.map((v, i) => mid(v, b[i]))),
    o = {};
  for (const k in c.to) o[k] = mid(c[k], c.to[k]);
  return o;
}
// Traces what camera c sees at u, v. With a lens it is the average of rays from a small
// disc that meet where the picture is in focus, so everything else gets blurry. If the
// camera moves to c.to while the picture is taken, the rays are spread over that time.
function eye(c, u0, v0, n = c.n || (c.lens ? 24 : 12)) {
  let k = c,
    q = ray(c, u0, v0);
  farOff = c.smart || 1e9;
  // made once for each frame, since making one for every ray is slow
  if (c.to) c.way ||= Array.from({ length: 64 }, (_, i) => between(c, (i + 0.5) / 64));
  if (!c.lens && !c.to) return trace(...c.e, ...q, 0);
  const h = Si(q[0] * 1289.898 + q[1] * 7823.3 + q[2] * 3771.9) * 43758.5453,
    any = h - Math.floor(h),
    turn = any * 2 * PI;
  let r = 0,
    g = 0,
    b = 0,
    w = 0,
    a0 = 0,
    i = 0,
    lo = 9,
    hi = -9;
  for (; i < n; i++) {
    // ponytail: if the middle and 7 rays around the rim are about as bright, the rest
    // are skipped, so something very thin and blurry can get lost
    if (i == 8 && hi - lo < 0.04) break;
    if (c.to) {
      // steps of 17 put the first 8 rays evenly over the time, for 12 and 24 rays
      k = c.way[Math.floor(((((i * 17) % n) + any) / n) * 64)];
      q = ray(k, u0, v0);
    }
    const [x, y, z] = k.e,
      far = k.focus / (q[0] * k.f[0] + q[1] * k.f[1] + q[2] * k.f[2]),
      j = i && n - i,
      s = Math.sqrt((j + 0.5) / n) * k.lens * 0.3,
      a = j * 2.39996 + turn,
      u = C(a) * s,
      v = Si(a) * s,
      X = x + k.R[0] * u + k.U[0] * v,
      Y = Math.max(y + k.U[1] * v, 0.02), // stay above the floor
      Z = z + k.R[2] * u + k.U[2] * v,
      A = x + q[0] * far - X,
      B = y + q[1] * far - Y,
      D = z + q[2] * far - Z,
      l = hyp(A, B, D);
    trace(X, Y, Z, A / l, B / l, D / l, 0);
    w += shine();
    r += r0 = cl(r0, 0, 1);
    g += g0 = cl(g0, 0, 1);
    b += b0 = cl(b0, 0, 1);
    a0 += al;
    lo = Math.min(lo, r0 + g0 + b0 + al);
    hi = Math.max(hi, r0 + g0 + b0 + al);
  }
  r0 = r / i;
  g0 = g / i;
  b0 = b / i;
  gw = w / i;
  al = a0 / i;
}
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
// `top` is the first line that im holds, when it is only a strip of the picture.
// `hot`, if there, gets how much each pixel shines in the bloom.
// `c.xs`, if there, is the first pixel of each line to draw and the one after the last.
function rows(im, W, H, c, y0, y1, aa) {
  const d = im.data,
    top = im.top || 0,
    [x0, x1] = c.xs || [0, W];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      let r = 0,
        g = 0,
        b = 0,
        w = 0,
        a = 0;
      for (let j = 0; j < aa; j++)
        for (let i = 0; i < aa; i++) {
          eye(
            c,
            ((x + (i + 0.5) / aa) / W) * 2 - 1,
            1 - ((y + (j + 0.5) / aa) / H) * 2,
          );
          w += shine();
          a += al;
          r += cl(r0, 0, 1);
          g += cl(g0, 0, 1);
          b += cl(b0, 0, 1);
        }
      const n = 1 / (aa * aa),
        k = ((y - top) * W + x) * 4;
      dot(d, k, r * n, g * n, b * n, a * n);
      if (im.hot) im.hot[k / 4] = w * n * 255;
    }
}
// Sharp final image: one ray per pixel, then more (see SUB) only where neighbors
// differ (edges, tiles, reflections). `cen` keeps the first rays between lines.
// With `c.smart` only every other pixel on every other line gets a ray at first. The ones
// between them get one too only if those around them differ.
function crisp(im, W, H, c, y, cen, aa) {
  let w0 = 0;
  const sub = SUB[aa],
    [x0, x1] = c.xs || [0, W],
    shoot = (x, y, n) => {
      eye(c, (x / W) * 2 - 1, 1 - (y / H) * 2, n);
      w0 = shine();
      r0 = cl(r0, 0, 1);
      g0 = cl(g0, 0, 1);
      b0 = cl(b0, 0, 1);
    },
    line = (y) => {
      y = cl(y, 0, H - 1);
      let l = cen.get(y);
      if (!l) {
        cen.set(y, (l = new Float32Array(W * 5)));
        // also the pixels beside the ones to draw, to find the edges
        const from = Math.max((x0 - 1) & ~1, 0),
          to = Math.min(x1 + 2, W),
          odd = y & 1,
          // the last line and pixel have nothing after them to compare with, and the thin
          // lines of a grid would get gaps
          skip = c.smart && K.fl != "grid" && (!odd || y < H - 1),
          p = skip && odd ? line(y - 1) : l,
          q = skip && odd ? line(y + 1) : l,
          // puts the average of the rays around x in l. False if they differ
          same = (x) => {
            const a = (x & ~1) * 5,
              b = a + (x & 1) * 10;
            if (b >= W * 5) return false;
            for (let k = 0; k < 5; k++) {
              const s = p[a + k],
                t = p[b + k],
                u = q[a + k],
                v = q[b + k];
              if (Math.max(s, t, u, v) - Math.min(s, t, u, v) > 0.02) return false;
              l[x * 5 + k] = (s + t + u + v) / 4;
            }
            return true;
          },
          put = (x) => {
            shoot(x + 0.5, y + 0.5);
            l[x * 5] = r0;
            l[x * 5 + 1] = g0;
            l[x * 5 + 2] = b0;
            l[x * 5 + 3] = al;
            l[x * 5 + 4] = w0;
          };
        // on even lines every other pixel first, since the rest are compared with them
        if (!skip || !odd) for (let x = from; x < to; x += skip ? 2 : 1) put(x);
        if (skip) for (let x = from + 1 - odd; x < to; x += 2 - odd) if (!same(x)) put(x);
      }
      return l;
    },
    up = line(y - 1),
    me = line(y),
    dn = line(y + 1),
    d = im.data,
    top = im.top || 0;
  cen.delete(y - 1);
  for (let x = x0; x < x1; x++) {
    const i = x * 5,
      a = x ? i - 5 : i,
      b = x < W - 1 ? i + 5 : i;
    let edge = false;
    for (let k = 0; k < 4 && sub && !edge; k++) {
      const v = me[i + k];
      edge =
        Math.abs(v - me[a + k]) > 0.05 ||
        Math.abs(v - me[b + k]) > 0.05 ||
        Math.abs(v - up[i + k]) > 0.05 ||
        Math.abs(v - dn[i + k]) > 0.05;
    }
    let r = me[i],
      g = me[i + 1],
      l = me[i + 2],
      s = me[i + 3],
      w = me[i + 4];
    if (edge) {
      for (const [u, v] of sub) {
        // blur has smoothed the edge already, so fewer rays will do
        shoot(x + u, y + v, c.to ? 4 : c.smart && c.lens ? 8 : undefined);
        r += r0;
        g += g0;
        l += b0;
        s += al;
        w += w0;
      }
      const n = sub.length + 1;
      r /= n;
      g /= n;
      l /= n;
      s /= n;
      w /= n;
    }
    const k = ((y - top) * W + x) * 4;
    dot(d, k, r, g, l, s);
    if (im.hot) im.hot[k / 4] = w * 255;
  }
}
// extra rays inside a pixel for each edge smoothing setting
const SUB = {
  2: [
    [0.375, 0.125],
    [0.875, 0.375],
    [0.625, 0.875],
    [0.125, 0.625],
  ],
  4: Array.from({ length: 16 }, (_, i) => [
    ((i % 4) + 0.5) / 4,
    ((i >> 2) + 0.5) / 4,
  ]),
  8: Array.from({ length: 64 }, (_, i) => [
    ((i % 8) + 0.5) / 8,
    ((i >> 3) + 0.5) / 8,
  ]),
};
