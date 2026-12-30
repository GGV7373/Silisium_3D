"use strict";
// ---------- melting shapes together ----------
// A shape of type "melt" keeps the shapes it is made of, in `melt`:
//   of    the shapes, around the middle of it all
//   b     half the size of the box they filled at first
//   soft  how softly they flow over in each other, 0 to 1
//   fine  how many steps the longest side is divided into
//   own   true if small shapes get narrower joints. Older scenes do not have it, and look as before
// The surface is found from distances: for every shape there is a function that tells how far
// away a point is, below 0 inside. A soft minimum of them all has round joints.
const MELTS = ["sphere", "box", "cyl", "cone", "pyr", "octa", "torus", "tube", "dome", "rbox", "turn"],
  MAX_MELT = 60, // shapes in one
  FINE = 44,
  canMelt = (o) => MELTS.includes(o.type) && !o.twist && !o.curve;
// An outline without what is inside a vase or a bowl, since such thin walls would get holes
function filled(L) {
  const top = Math.max(...L.map((q) => q[1])),
    i = L.findIndex((q) => q[1] == top);
  return [...L.slice(0, i + 1), [0, top]];
}
// a function that gives the distance from x, y, z to shape o
function distOf(o) {
  const R = rotOf(o),
    [a, b, c] = o.s,
    [px, py, pz] = o.p,
    wide = (a + c) / 2;
  let f;
  if (o.type == "sphere")
    f = (x, y, z) => {
      const n = Math.hypot(x / a, y / b, z / c),
        g = Math.hypot(x / a / a, y / b / b, z / c / c);
      return g > 1e-9 ? (n * (n - 1)) / g : -Math.min(a, b, c);
    };
  else if (o.type == "box" || o.type == "rbox") {
    const r = o.type == "box" ? 0 : (o.edge ?? EDGE_W) * Math.min(a, b, c);
    f = (x, y, z) => {
      x = Math.abs(x) - a + r;
      y = Math.abs(y) - b + r;
      z = Math.abs(z) - c + r;
      return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
    };
  } else if (pl[o.type]) {
    const P = pl[o.type].map((n) => {
      const q = n.map((v, k) => v / o.s[k]),
        l = Math.hypot(...q);
      return [...q.map((v) => v / l), 1 / l];
    });
    f = (x, y, z) => {
      let d = -1e9;
      for (const [u, v, w, e] of P) d = Math.max(d, x * u + y * v + z * w - e);
      return d;
    };
  } else if (o.type == "torus") {
    const r = Math.min(0.28 * wide, b);
    f = (x, y, z) => (Math.hypot((Math.hypot(x / a, z / c) - 0.72) / 0.28, y / b) - 1) * r;
  } else {
    // spun shapes: the distance to their outline
    const L = (
        o.type == "cyl"
          ? [[0, -1], [1, -1], [1, 1], [0, 1]]
          : o.type == "cone"
            ? [[0, -1], [1, -1], [0, 1]]
            : o.type == "tube"
              ? tubeLine(Math.max(o.edge ?? EDGE_W, 0.2))
              : o.type == "dome"
                ? domeLine()
                : filled(outline(o.turn || TURN()))
      ).map(([r, y]) => [r * wide, y * b]),
      n = L.length;
    f = (x, y, z) => {
      const r = Math.hypot(x / a, z / c) * wide;
      let best = 1e18,
        odd = false;
      for (let i = 0; i < n; i++) {
        const [r0, y0] = L[i],
          [r1, y1] = L[(i + 1) % n];
        if (y0 > y != y1 > y && r < ((r1 - r0) * (y - y0)) / (y1 - y0) + r0) odd = !odd;
        // the way back along the middle is not a side
        if (r0 == 0 && r1 == 0) continue;
        const u = r1 - r0,
          v = y1 - y0,
          t = cl(((r - r0) * u + (y - y0) * v) / (u * u + v * v || 1), 0, 1),
          p = r - r0 - u * t,
          q = y - y0 - v * t;
        best = Math.min(best, p * p + q * q);
      }
      return odd ? -Math.sqrt(best) : Math.sqrt(best);
    };
  }
  const ball = Math.hypot(a, b, c);
  return {
    d(x, y, z) {
      x -= px;
      y -= py;
      z -= pz;
      return f(R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z);
    },
    // never more than the real distance, and quick
    least: (x, y, z) => Math.hypot(x - px, y - py, z - pz) - ball,
  };
}
// The distance to all the shapes of a melt together. Small shapes get narrower joints, or
// fingers would disappear into a body. The widest come first, so the smaller of two decides.
function meltDist({ of, b, soft, own, body }) {
  if (body) return bodyDist(body);
  const most = cl(soft, 0, 1) * 0.6 * Math.cbrt(b[0] * b[1] * b[2]),
    // grows above the usual softness, so the slider works all the way
    part = own ? 0.8 * Math.max(1, soft / 0.35) : Infinity,
    a = of.map((o) => ({ ...distOf(o), k: Math.max(Math.min(most, part * Math.min(...o.s)), 1e-6) })).sort((p, q) => q.k - p.k);
  return (x, y, z) => {
    let d = 1e9;
    for (const q of a) {
      const k = q.k;
      if (d < 1e8 && q.least(x, y, z) > d + k) continue;
      const e = q.d(x, y, z),
        h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - (h * h * k) / 4;
    }
    return d;
  };
}
// The surface as triangles, from -1 to 1 in the box b. Space is divided into cubes, and each
// cube that the surface goes through gets one point. `N` on the list has the way out at each corner.
function meltTris(t) {
  const { b, fine } = t,
    far = meltDist(t),
    h = (2 * Math.max(...b)) / fine,
    // room around it, for joints that bulge out
    lo = b.map((v) => -v - 2.5 * h - 0.08 * Math.max(...b)),
    n = lo.map((v) => Math.ceil((-2 * v) / h) + 1),
    [nx, ny, nz] = n,
    F = new Float32Array(nx * ny * nz),
    at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0, q = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) F[q] = far(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h) || 1e-9;
  const id = new Int32Array(F.length).fill(-1),
    pts = [],
    nor = [],
    e = h * 0.45, // wide enough to go softly around sharp edges
    slope = (p) => {
      const g = [0, 1, 2].map((k) => {
          const u = p.slice(),
            v = p.slice();
          u[k] += e;
          v[k] -= e;
          return far(...u) - far(...v);
        }),
        l = Math.hypot(...g) || 1;
      return g.map((v) => v / l);
    };
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]),
          neg = c.reduce((s, v) => s + (v < 0), 0);
        if (!neg || neg == 8) continue;
        // the middle of where the sides of the cube are crossed
        const p = [0, 0, 0];
        let m = 0;
        for (let q = 0; q < 8; q++)
          for (const s of [1, 2, 4]) {
            if (q & s || c[q] < 0 == c[q | s] < 0) continue;
            const f = c[q] / (c[q] - c[q | s]);
            m++;
            p[0] += (q & 1) + (s == 1 ? f : 0);
            p[1] += ((q >> 1) & 1) + (s == 2 ? f : 0);
            p[2] += (q >> 2) + (s == 4 ? f : 0);
          }
        let v = p.map((w, a) => lo[a] + ([i, j, k][a] + w / m) * h);
        // onto the real surface
        const g = slope(v),
          d = cl(far(...v), -h / 2, h / 2);
        v = v.map((w, a) => w - g[a] * d);
        id[at(i, j, k)] = pts.length;
        pts.push(v.map((w, a) => w / b[a]));
        nor.push(slope(v));
      }
  const out = [],
    N = [],
    put = (...q) => {
      for (const c of q) {
        out.push(...pts[c]);
        N.push(...nor[c]);
      }
    };
  // four cubes meet around every side of a cube that is crossed
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v = F[at(i, j, k)] < 0;
        [
          [at(i + 1, j, k), [at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)]],
          [at(i, j + 1, k), [at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)]],
          [at(i, j, k + 1), [at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)]],
        ].forEach(([w, c]) => {
          if (F[w] < 0 == v) return;
          const [p, q, r, s] = (v ? c : c.toReversed()).map((x) => id[x]);
          put(p, q, r, p, r, s);
        });
      }
  if (!out.length) return Array.from(TRI.octa[0], (v) => v * 0.01); // too small for the steps
  out.N = N;
  return out;
}
// the shapes inside, as lines from -1 to 1
const meltLines = ({ of, b }) => of.flatMap((q) => wpts(q, lines(q)).map((l) => l.map((p) => p.map((v, k) => v / b[k]))));
// one shape from the shapes n, or null if some of them cannot melt
function melted(n) {
  if (!n.length || n.length > MAX_MELT || !n.every(canMelt)) return null;
  const [lo, hi] = roomsOf(n),
    c = lo.map((v, k) => (v + hi[k]) / 2),
    b = lo.map((v, k) => Math.max((hi[k] - v) / 2, 0.01)),
    o = O("melt", c, b.slice(), n[0].mat);
  o.melt = { of: kitFrom(n, c), b, soft: 0.35, fine: FINE, own: true };
  return o;
}
// The shapes that melt o was made of, where they are now
function unmelt(o) {
  const { of, b } = o.melt,
    f = o.s.map((v, k) => v / b[k]),
    k = copy(of).map((q) => {
      const R = rotOf(q);
      q.p = q.p.map((v, i) => v * f[i]);
      // how much each side of a turned shape is stretched
      q.s = q.s.map((v, i) => v * Math.hypot(R[i] * f[0], R[i + 3] * f[1], R[i + 6] * f[2]));
      return q;
    });
  turnBy(k, [0, 0, 0], rotOf(o));
  for (const q of k) q.p = q.p.map((v, i) => v + o.p[i]);
  return k;
}
