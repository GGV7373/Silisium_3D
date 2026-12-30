"use strict";
// ---------- melting shapes together ----------
// A shape of type "melt" keeps the shapes it is made of, in `melt`:
//   of    the shapes, around the middle of it all
//   b     half the size of the box they filled at first
//   soft  how softly they flow over in each other, 0 to 1
//   fine  how many steps the longest side is divided into
//   own   true if small shapes get narrower joints. Older scenes do not have it, and look as before
// rust/src/melt.rs finds the surface.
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
// What rust/src/melt.rs needs to know about shape o: the number of its kind, and the numbers for that
function meltKind(o) {
  const [a, b, c] = o.s,
    wide = (a + c) / 2;
  if (o.type == "sphere") return [0, []];
  if (o.type == "box" || o.type == "rbox") return [1, [o.type == "box" ? 0 : (o.edge ?? EDGE_W) * Math.min(a, b, c)]];
  if (pl[o.type])
    return [
      2,
      pl[o.type].flatMap((n) => {
        const q = n.map((v, k) => v / o.s[k]),
          l = Math.hypot(...q);
        return [...q.map((v) => v / l), 1 / l];
      }),
    ];
  if (o.type == "torus") return [3, [Math.min(0.28 * wide, b)]];
  // spun shapes: their outline
  const line = {
    cyl: () => [[0, -1], [1, -1], [1, 1], [0, 1]],
    cone: () => [[0, -1], [1, -1], [0, 1]],
    tube: () => tubeLine(Math.max(o.edge ?? EDGE_W, 0.2)),
    dome: domeLine,
    turn: () => filled(outline(o.turn || TURN())),
  }[o.type]();
  return [4, line.flatMap(([r, y]) => [r * wide, y * b])];
}
// The surface as triangles, from -1 to 1 in the box b. `N` on the list has the way out at each corner.
// Small shapes get narrower joints, or fingers would disappear into a body
function meltTris({ of, b, soft, own, fine }) {
  const most = cl(soft, 0, 1) * 0.6 * Math.cbrt(b[0] * b[1] * b[2]),
    // grows above the usual softness, so the slider works all the way
    part = own ? 0.8 * Math.max(1, soft / 0.35) : Infinity,
    v = of.flatMap((o) => {
      const [kind, more] = meltKind(o);
      return [...o.p, ...o.s, ...rotOf(o), Math.max(Math.min(most, part * Math.min(...o.s)), 1e-6), kind, more.length, ...more];
    }),
    [P, N] = askRust("melt", [Float64Array, Float64Array], [Float64Array.from(v)], ...b, fine);
  if (!P.length) return Array.from(TRI.octa[0], (v) => v * 0.01); // too small for the steps
  return Object.assign(Array.from(P), { N });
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
