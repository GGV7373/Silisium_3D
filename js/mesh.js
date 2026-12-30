"use strict";
// ---------- custom models ----------
// Every worker gets a copy, about 100 MB each at 1,000,000, so more could use up the memory.
const MAX_TRI = 1000000,
  TRI_TXT = MAX_TRI.toLocaleString("en");
const MESH = {};
const b64 = (u) => {
    let t = "";
    for (let i = 0; i < u.length; i += 32768)
      t += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(t);
  },
  un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
// ---------- textures that come with a model ----------
// Each picture is read once. px is null until the browser has done that.
const PICS = new Map();
function picOf(src) {
  let p = PICS.get(src);
  if (p) return p;
  PICS.set(src, (p = { src, px: null }));
  const e = new Image();
  e.onload = () => {
    // a scene file could hold any size
    const k = Math.min(1, 1024 / Math.max(e.width, e.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(e.width * k));
    c.height = Math.max(1, Math.round(e.height * k));
    const x = c.getContext("2d");
    x.drawImage(e, 0, 0, c.width, c.height);
    const { data: d, width: w, height: h } = x.getImageData(0, 0, c.width, c.height);
    // cut: some of it is see-through
    p.px = { d, w, h, cut: d.some((v, i) => i % 4 == 3 && v < 128) };
    touch();
  };
  e.src = src;
  return p;
}
// u holds 2 whole numbers per corner, the place in the picture, where 32767 is k
const skinOf = (u, k, src) => ({
  u,
  k,
  uv: Float32Array.from(new Int16Array(u.buffer, 0, u.byteLength >> 1), (v) => (v / 32767) * k),
  pic: picOf(src),
});
// q holds the corners as whole numbers, where 32767 is k. Kept in MESH if it has a name.
// `skin` comes from skinOf(), for models with a texture.
function meshOf(name, q, dim, k = 1, skin = null) {
  const I = new Int16Array(q.buffer, 0, q.byteLength >> 1),
    n = (I.length / 9) | 0,
    P = new Float32Array(n * 9);
  for (let i = 0; i < P.length; i++) P[i] = (I[i] / 32767) * k;
  const N = new Int16Array(n * 9), // the way each corner faces, where 32767 is 1
    F = new Float32Array(n * 3),
    ids = new Map(), // a number for each point, from its place
    id = new Int32Array(n * 3),
    at = []; // the triangles at each point
  for (let t = 0; t < n; t++) {
    const k = t * 9,
      g = (i) => P[k + i] * dim[i % 3],
      ax = g(3) - g(0),
      ay = g(4) - g(1),
      az = g(5) - g(2),
      bx = g(6) - g(0),
      by = g(7) - g(1),
      bz = g(8) - g(2),
      x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx,
      l = Math.hypot(x, y, z) || 1;
    F[t * 3] = x / l;
    F[t * 3 + 1] = y / l;
    F[t * 3 + 2] = z / l;
    for (let v = 0; v < 3; v++) {
      const c = k + v * 3,
        key = ((I[c] + 32768) * 65536 + I[c + 1] + 32768) * 65536 + I[c + 2] + 32768;
      let p = ids.get(key);
      if (p === undefined) {
        ids.set(key, (p = at.length));
        at.push([]);
      }
      id[t * 3 + v] = p;
      at[p].push(t);
    }
  }
  const ed = [],
    seen = new Map();
  for (let t = 0; t < n; t++)
    for (let v = 0; v < 3; v++) {
      const k = t * 9 + v * 3,
        key = id[t * 3 + v],
        a = at[key];
      let x = 0,
        y = 0,
        z = 0;
      for (let j = 0; j < a.length && j < 40; j++) {
        const f = a[j] * 3;
        if (
          F[f] * F[t * 3] + F[f + 1] * F[t * 3 + 1] + F[f + 2] * F[t * 3 + 2] >
          0.75
        ) {
          x += F[f];
          y += F[f + 1];
          z += F[f + 2];
        }
      }
      if (!(x || y || z)) {
        x = F[t * 3];
        y = F[t * 3 + 1];
        z = F[t * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      N[k] = Math.round((x / l) * 32767);
      N[k + 1] = Math.round((y / l) * 32767);
      N[k + 2] = Math.round((z / l) * 32767);
      const w = t * 9 + ((v + 1) % 3) * 3,
        k2 = id[w / 3],
        e = Math.min(key, k2) * at.length + Math.max(key, k2),
        o = seen.get(e);
      if (o === undefined) seen.set(e, [t, k, w]);
      else if (o) {
        if (
          F[o[0] * 3] * F[t * 3] +
            F[o[0] * 3 + 1] * F[t * 3 + 1] +
            F[o[0] * 3 + 2] * F[t * 3 + 2] <
          0.8
        )
          ed.push([k, w]);
        seen.set(e, null);
      }
    }
  for (const o of seen.values()) if (o) ed.push([o[1], o[2]]);
  const st = Math.max(1, Math.ceil(ed.length / 2500)),
    v3 = (k) => [P[k], P[k + 1], P[k + 2]];
  let L = ed.filter((_, i) => i % st == 0).map(([a, b]) => [v3(a), v3(b)]);
  if (L.length < 12) {
    const s2 = Math.max(1, Math.ceil(n / 500));
    for (let t = 0; t < n; t += s2)
      L.push([v3(t * 9), v3(t * 9 + 3), v3(t * 9 + 6)]);
  }
  const id2 = new Int32Array(n).map((_, i) => i),
    cen = new Float32Array(n * 3);
  for (let t = 0; t < n; t++)
    for (let c = 0; c < 3; c++)
      cen[t * 3 + c] = (P[t * 9 + c] + P[t * 9 + 3 + c] + P[t * 9 + 6 + c]) / 3;
  // the tree: for each node the second child, first triangle and number of triangles.
  // Nodes with children have -1, -2 or -3 there, for a split along x, y or z.
  const bb = [],
    nd = [];
  (function go(a, b) {
    const me = nd.length / 3;
    nd.push(0, a, b - a);
    const lo = [9, 9, 9],
      hi = [-9, -9, -9];
    for (let i = a; i < b; i++)
      for (let j = 0; j < 9; j++) {
        const v = P[id2[i] * 9 + j],
          c = j % 3;
        if (v < lo[c]) lo[c] = v;
        if (v > hi[c]) hi[c] = v;
      }
    bb.push(...lo.map((v) => v - 1e-5), ...hi.map((v) => v + 1e-5));
    if (b - a <= 5) return;
    const e = hi.map((v, i) => v - lo[i]),
      ax = e.indexOf(Math.max(...e));
    id2.subarray(a, b).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]);
    const m = (a + b) >> 1;
    nd[me * 3 + 2] = -1 - ax;
    go(a, m);
    nd[me * 3] = nd.length / 3;
    go(m, b);
  })(0, n);
  const M = {
    q,
    dim,
    n,
    k,
    I, // the corners as in q
    P, // and as ordinary numbers
    N,
    L,
    id2,
    bb: new Float32Array(bb),
    nd: new Int32Array(nd),
    skin,
    uv: skin?.uv,
    pic: skin?.pic,
  };
  if (name) MESH[name] = M;
  return M;
}
const stk = new Int32Array(128);
let mU = 0, // where in its picture the model was hit
  mV = 0;
// Finds the nearest triangle closer than `max`, or with `any` the first one it comes across
function meshHit(M, ox, oy, oz, dx, dy, dz, max, any) {
  const { bb, nd, id2, I, N, uv, dim } = M,
    pic = uv && M.pic.px,
    // the ray in the whole numbers of I, which is quicker than changing every corner
    z = 32767 / M.k,
    Ox = ox * z,
    Oy = oy * z,
    Oz = oz * z,
    Dx = dx * z,
    Dy = dy * z,
    Dz = dz * z,
    flat = 1e-14 * z * z * z,
    ix = 1 / dx,
    iy = 1 / dy,
    iz = 1 / dz;
  let sp = 1,
    best = max,
    bt = -1,
    bu = 0,
    bv = 0;
  stk[0] = 0;
  while (sp) {
    const k = stk[--sp],
      b = k * 6,
      x0 = (bb[b] - ox) * ix,
      x1 = (bb[b + 3] - ox) * ix,
      y0 = (bb[b + 1] - oy) * iy,
      y1 = (bb[b + 4] - oy) * iy,
      z0 = (bb[b + 2] - oz) * iz,
      z1 = (bb[b + 5] - oz) * iz;
    if (
      Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) >
      Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best)
    )
      continue;
    const c = nd[k * 3 + 2];
    if (c < 0) {
      // the side the ray comes from goes last, so it is looked at first
      const b = nd[k * 3],
        near = (c == -1 ? dx : c == -2 ? dy : dz) >= 0;
      stk[sp++] = near ? b : k + 1;
      stk[sp++] = near ? k + 1 : b;
      continue;
    }
    for (let i = nd[k * 3 + 1], e = i + c; i < e; i++) {
      const t = id2[i] * 9,
        ax = I[t],
        ay = I[t + 1],
        az = I[t + 2],
        ex = I[t + 3] - ax,
        ey = I[t + 4] - ay,
        ez = I[t + 5] - az,
        fx = I[t + 6] - ax,
        fy = I[t + 7] - ay,
        fz = I[t + 8] - az,
        px = Dy * fz - Dz * fy,
        py = Dz * fx - Dx * fz,
        pz = Dx * fy - Dy * fx,
        D = ex * px + ey * py + ez * pz;
      if (D > -flat && D < flat) continue;
      const q = 1 / D,
        tx = Ox - ax,
        ty = Oy - ay,
        tz = Oz - az,
        u = (tx * px + ty * py + tz * pz) * q;
      if (u < 0 || u > 1) continue;
      const rx = ty * ez - tz * ey,
        ry = tz * ex - tx * ez,
        rz = tx * ey - ty * ex,
        v = (Dx * rx + Dy * ry + Dz * rz) * q;
      if (v < 0 || u + v > 1) continue;
      const T = (fx * rx + fy * ry + fz * rz) * q;
      if (T > E && T < best) {
        if (pic?.cut) {
          // go on through the clear parts of the picture
          const j = id2[i] * 6,
            w = 1 - u - v,
            a = uv[j] * w + uv[j + 2] * u + uv[j + 4] * v,
            b = uv[j + 1] * w + uv[j + 3] * u + uv[j + 5] * v,
            X = ((a - Math.floor(a)) * pic.w) | 0,
            Y = ((b - Math.floor(b)) * pic.h) | 0;
          if (pic.d[(Y * pic.w + X) * 4 + 3] < 128) continue;
        }
        if (any) return T;
        best = T;
        bt = t;
        bu = u;
        bv = v;
      }
    }
  }
  if (bt < 0) return 1e9;
  const w = 1 - bu - bv;
  if (uv) {
    const j = (bt / 9) * 6;
    mU = uv[j] * w + uv[j + 2] * bu + uv[j + 4] * bv;
    mV = uv[j + 1] * w + uv[j + 3] * bu + uv[j + 5] * bv;
  }
  if (M.nm) {
    // from the picture of a finer model
    nmRead(M.nm, bt / 9, bu, bv);
    // but never facing away where the simple model faces the eye, or it would look like the inside
    const s = [0, 1, 2].map((c) => (N[bt + c] * w + N[bt + 3 + c] * bu + N[bt + 6 + c] * bv) / 258),
      a = (nx * dim[0] * dx + ny * dim[1] * dy + nz * dim[2] * dz),
      b = s[0] * dim[0] * dx + s[1] * dim[1] * dy + s[2] * dim[2] * dz;
    if (b && a / b < 0.05) {
      const f = 0.05 - a / b;
      nx += s[0] * f;
      ny += s[1] * f;
      nz += s[2] * f;
    }
    nx *= dim[0];
    ny *= dim[1];
    nz *= dim[2];
    return best;
  }
  // hit() makes it 1 long
  nx = (N[bt] * w + N[bt + 3] * bu + N[bt + 6] * bv) * dim[0];
  ny = (N[bt + 1] * w + N[bt + 4] * bu + N[bt + 7] * bv) * dim[1];
  nz = (N[bt + 2] * w + N[bt + 5] * bu + N[bt + 8] * bv) * dim[2];
  return best;
}
// v: 9 numbers per triangle. uv: 6 per triangle, and src the picture they belong to.
function addMesh(v, uv, src) {
  const n = (v.length / 9) | 0;
  if (!n) throw Error("No faces found in the file.");
  if (n > MAX_TRI)
    throw Error(
      "The model has " +
        n +
        " triangles. The limit is " +
        TRI_TXT +
        ", so simplify it first.",
    );
  const lo = [1 / 0, 1 / 0, 1 / 0],
    hi = [-1 / 0, -1 / 0, -1 / 0];
  for (let i = 0; i < v.length; i++) {
    if (!Number.isFinite(v[i]))
      throw Error("The file contains invalid numbers.");
    const c = i % 3;
    lo[c] = Math.min(lo[c], v[i]);
    hi[c] = Math.max(hi[c], v[i]);
  }
  const m = Math.max(...hi.map((h, i) => h - lo[i])) / 2 || 1,
    dim = lo.map((l, i) => Math.max((hi[i] - l) / 2 / m, 0.004)),
    q = new Int16Array(v.length);
  for (let i = 0; i < v.length; i++) {
    const c = i % 3;
    q[i] = Math.round(
      cl((v[i] - (lo[c] + hi[c]) / 2) / m / dim[c], -1, 1) * 32767,
    );
  }
  let skin = null;
  if (uv) {
    // pictures repeat, so whole steps can be taken away to keep the numbers small
    const a = Float64Array.from(uv, (_, i) => {
      const c = i - (i % 6) + (i % 2);
      return uv[i] - Math.floor(Math.min(uv[c], uv[c + 2], uv[c + 4]));
    });
    if (!a.every(Number.isFinite)) throw Error("The file contains invalid numbers.");
    const k = a.reduce((s, n) => Math.max(s, n), 1);
    skin = skinOf(
      new Uint8Array(Int16Array.from(a, (n) => Math.round((n / k) * 32767)).buffer),
      k,
      src,
    );
  }
  const id = freeId();
  meshOf(id, new Uint8Array(q.buffer), dim, 1, skin);
  return id;
}
// an id that no model has yet
function freeId() {
  let i = 1;
  while (MESH["m" + i]) i++;
  return "m" + i;
}
// The materials in the .mtl files among `files`, by name, as { s, skin } like in glb.js.
// Their pictures must be among `files` too; the names of the missing go in `lost`.
async function readMTL(files, lost) {
  const raw = new Map(),
    out = new Map(),
    pics = new Map(),
    find = (n) => files.find((f) => f.name.toLowerCase() == n.toLowerCase()),
    pic = async (n) => {
      if (!n) return null;
      if (!pics.has(n)) {
        const f = find(n),
          px = f ? await pixelsOf(URL.createObjectURL(f)) : null;
        if (!px) lost.push(n);
        pics.set(n, px);
      }
      return pics.get(n);
    };
  let M;
  for (const f of files.filter((f) => /\.mtl$/i.test(f.name)))
    for (const l of (await f.text()).split("\n")) {
      const [, k, v] = l.trim().match(/^(\S+)\s+(.*)$/) || [];
      if (k == "newmtl") raw.set(v, (M = {}));
      else if (M && /^map_(kd|d)$/i.test(k))
        // options such as "-s 1 1 1" come before the name, and folders do not matter
        M[k.toLowerCase()] = v
          .replace(/^(-[a-z]+(\s+(-?[\d.]+(e-?\d+)?|on|off))*\s+)+/i, "")
          .split(/[\\/]/)
          .pop();
      else if (M && k) M[k] = v.split(/\s+/).map(Number);
    }
  for (const [name, M] of raw) {
    let im = await pic(M.map_kd);
    const one = (k, d) => (Number.isFinite(M[k]?.[0]) ? M[k][0] : d),
      rgb = (k, d) =>
        [0, 1, 2].map((i) => (Number.isFinite(M[k]?.[i]) ? Math.max(M[k][i], 0) : one(k, d))),
      clear = im && M.map_d && M.map_d != M.map_kd ? await pic(M.map_d) : null,
      glow = rgb("Ke", 0),
      top = Math.max(...glow),
      g = Math.min(top, 1),
      // many programs write a color that is not meant to change the picture
      color = im ? [1, 1, 1] : rgb("Kd", 0.8).map((v) => Math.min(v, 1)),
      metal = cl(one("Pm", [3, 5, 8].includes(one("illum")) ? Math.max(...rgb("Ks", 0)) : 0), 0, 1),
      smooth = cl(M.Pr ? 1 - one("Pr", 1) : Math.sqrt(Math.max(one("Ns", 0), 0) / 1000), 0, 1);
    let skin = null;
    if (im) {
      // a separate picture of the holes becomes the see-through part of the first one
      if (clear) {
        // another material may use the same picture without holes
        im = { data: im.data.slice(), width: im.width, height: im.height };
        for (let i = 0; i < im.data.length; i += 4) {
          const p = i / 4,
            x = (((p % im.width) * clear.width) / im.width) | 0,
            y = ((((p / im.width) | 0) * clear.height) / im.height) | 0;
          im.data[i + 3] = clear.data[(y * clear.width + x) * 4];
        }
      }
      skin = { key: name, im, limit: clear || hasHoles(im.data) ? 0.5 : 0 };
    }
    out.set(name, {
      s: [
        ...color.map((v, i) => (g && !im ? v + (glow[i] / top - v) * g : v)),
        (0.05 + 0.8 * metal) * smooth,
        cl(1 - one("d", 1 - one("Tr", 0)), 0, 0.9),
        smooth,
        g,
      ],
      skin,
    });
  }
  return out;
}
// Triangles of an OBJ file like glbTriangles() gives them, with colors from the
// materials `mats` and from the points. `plain` is true if there are no colors at all.
function readOBJ(t, mats = new Map()) {
  const V = [],
    T = [],
    col = [],
    pos = [],
    uv = [],
    surf = [],
    none = { s: [0.8, 0.8, 0.8, 0, 0, 0.2, 0], skin: null },
    at = (a, q, what) => {
      const i = parseInt(q),
        p = a[i < 0 ? a.length + i : i - 1];
      if (!p) throw Error("The OBJ file refers to " + what + " that do not exist.");
      return p;
    };
  let mat = null,
    plain = true,
    most = 1; // some programs write colors from 0 to 255
  for (const l of t.split("\n")) {
    const w = l.trim().split(/\s+/);
    if (w[0] == "v") {
      const p = [+w[1], +w[2], -w[3]],
        c = w.slice(4, 7).map(Number);
      V.push(p);
      if (c.length == 3 && c.every(Number.isFinite)) {
        p.c = c;
        most = Math.max(most, ...c);
      }
    } else if (w[0] == "vt") T.push([+w[1], 1 - (+w[2] || 0)]);
    else if (w[0] == "usemtl") mat = mats.get(l.trim().slice(6).trim()) || null;
    else if (w[0] == "f") {
      const f = w.slice(1).map((q) => {
        const [a, b] = q.split("/");
        return { p: at(V, a, "points"), t: b && mat?.skin ? at(T, b, "texture points") : null };
      });
      for (let i = 2; i < f.length; i++) {
        const k = [f[0], f[i], f[i - 1]],
          m = mat || none,
          skin = m.skin && k.every((q) => q.t) ? m.skin : null,
          tint = k.every((q) => q.p.c);
        for (const q of k) {
          pos.push(...q.p);
          uv.push(...(skin ? q.t : [0, 0]));
        }
        if (mat || tint) plain = false;
        // the colors of the points replace the gray of a missing material
        col.push(tint ? [0, 1, 2].map((c) => k.reduce((s, q) => s + q.p.c[c], 0) / 3) : null);
        surf.push({ s: !mat && tint ? [1, 1, 1, ...none.s.slice(3)] : m.s, skin });
      }
      if (surf.length > MAX_TRI)
        throw Error("The model has more than " + TRI_TXT + " triangles, so simplify it first.");
    }
  }
  surf.forEach((q, i) => {
    if (col[i]) q.s = q.s.map((v, c) => (c < 3 ? v * cl(col[i][c] / (most > 1.001 ? 255 : 1), 0, 1) : v));
  });
  return { pos, uv, surf, plain };
}
function readSTL(b) {
  const d = new DataView(b),
    o = [],
    n = b.byteLength > 84 ? d.getUint32(80, true) : 0,
    put = (x, y, z) => o.push(x, z, y);
  if (
    n &&
    84 + n * 50 <= b.byteLength &&
    (84 + n * 50 == b.byteLength ||
      !/^\s*solid/.test(new TextDecoder().decode(b.slice(0, 80))))
  ) {
    if (n > MAX_TRI) return { length: n * 9 };
    for (let i = 0; i < n; i++)
      for (let v = 0; v < 3; v++) {
        const p = 84 + i * 50 + 12 + v * 12;
        put(
          d.getFloat32(p, true),
          d.getFloat32(p + 4, true),
          d.getFloat32(p + 8, true),
        );
      }
    return o;
  }
  for (const m of new TextDecoder()
    .decode(b)
    .matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g))
    put(+m[1], +m[2], +m[3]);
  return o;
}
// The models in the scene, ready to be saved. Parts with the same picture store it once:
// the others have the id of the first one instead.
function usedMesh() {
  const out = {},
    first = new Map();
  for (const { mesh: k } of S.o.flatMap((o) => (o.scat ? o.scat.of : o))) {
    if (!k || out[k]) continue;
    const M = MESH[k],
      s = M.skin;
    // the text is kept, since the scene is saved after every change
    out[k] = { d: M.dim, q: (M.t ||= b64(M.q)) };
    if (M.nm) out[k].n = M.nm.t ||= b64(nmPack(M.nm));
    if (!s) continue;
    Object.assign(out[k], { u: (s.t ||= b64(s.u)), k: s.k, t: first.get(s.pic) || s.pic.src });
    if (!first.has(s.pic)) first.set(s.pic, k);
  }
  return out;
}
