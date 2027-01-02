"use strict";
// ---------- simpler models far away, and normal maps ----------
// rust/src/models/detail.rs does the work.
// Moves all corners in the same small box to one place, and drops the triangles that disappear.
// The boxes divide each side in `g` steps. Every corner keeps its own direction and place in
// the picture. P and N have 3 numbers for each corner, and uv 2 if there is any.
function rough(P, N, uv, g) {
  const [p, n, t] = askRust("rough", [F64, Float32Array, Float32Array], [P, N, uv || []].map((a) => Float32Array.from(a)), ...g);
  return { P: p, N: n, uv: uv && t };
}
// steps along each side, so the boxes are about as long as they are wide
const stepsOf = (dim, g) => dim.map((d) => cl(Math.round((g * d) / Math.max(...dim)), 2, 1000));
const FAR_TRI = 2500, // models with fewer triangles than this stay as they are
  LESS = new WeakMap(); // for each model, the simpler ones by number of steps
// Model M with g steps, or M itself if that hardly makes it any smaller. The preview needs no
// `tree` for rays, which is what takes time to make.
function lessOf(M, g, tree) {
  if (M.n < FAR_TRI || M.nm || g > 512) return M;
  let all = LESS.get(M);
  if (!all) LESS.set(M, (all = new Map()));
  let L = all.get(g);
  if (!L) {
    const { P, N, uv } = rough(M.P, M.N, M.uv, stepsOf(M.dim, g));
    L = P.length < 36 || P.length > M.n * 9 * 0.7 ? M : { P, N: Int16Array.from(N), uv, dim: M.dim, n: P.length / 9, pic: M.pic };
    all.set(g, L);
  }
  if (!tree || L == M) return L;
  if (!L.tree) {
    const I = Int16Array.from(L.P, (v) => Math.round((v / M.k) * 32767)),
      [P, , id2, bb, nd] = askRust("build", MESH_LISTS, [I], M.k, ...M.dim);
    L.tree = { ...L, k: M.k, I, P, id2, bb, nd };
  }
  return L.tree;
}
// The scene K with simpler models where the cameras cs are far away. No corner moves more than
// a third of a pixel, so it cannot be seen, but it takes less memory in every worker. For the
// quick preview, `most` can be larger and there is no need for a tree. Those in `not`, a set of ids, stay as they are.
function lighter(K, cs, H, most = 0.33, tree = true, not = new Set()) {
  const eyes = cs.flatMap((c) => (c.to ? [c, c.to] : [c])),
    k = H / 2 / Math.min(...eyes.map((c) => c.v)),
    at = new F64(eyes.flatMap(({ e }) => e)),
    // shortcut: a painted body stays as it is, since a simpler one does not know where the paint was. If many
    // painted people get slow, let rough() keep `rest` too
    large = (o) => o.mesh && o.mesh.n >= FAR_TRI && !(o.m.paint && o.mesh.rest) && !not.has(o.id),
    size = (o) => Math.max(...o.s),
    // the shapes in `a` with simpler models, where f(those that are large) gives how many steps each needs
    less = (a, f) => {
      const big = a.filter(large);
      if (!big.length) return a;
      const steps = new Map(f(big).map((g, i) => [big[i], g]));
      return a.map((o) => (steps.has(o) ? { ...o, mesh: lessOf(o.mesh, steps.get(o), tree) } : o));
    };
  return {
    ...K,
    o: less(K.o, (a) => [...askRust("far_steps", [F64], [at, a.flatMap((o) => [...o.p, Math.sqrt(o.br), size(o)])], k, most)[0]]),
    sets: K.sets.map((Q) => {
      if (not.has(Q.id)) return Q;
      const r = Math.max(...Q.kit.o.map((o) => Math.hypot(...o.p) + Math.sqrt(o.br))),
        o = less(Q.kit.o, (a) => [...askRust("far_copies", [F64], [at, F64.from(Q.at), a.map(size)], r, k, most)[0]]);
      return o == Q.kit.o ? Q : { ...Q, kit: { ...Q.kit, o } };
    }),
  };
}
// The same for a video where shapes move. K is its first frame, and `not` has the ids of those that are known to move. Gives
// a function that puts the simpler models in the scene of any frame, for what stands where it did in the first one. The
// cameras are those of the whole video, so a model does not change on the way
function lighterFilm(K, cs, H, not) {
  const L = lighter(K, cs, H, 0.33, true, not),
    equal = (a, b) => a == b || (a.length == b.length && a.every((v, i) => v == b[i])),
    // what o in the first frame has become, by the id, which the surfaces of one model share
    now = (from, to) => {
      const by = new Map();
      from.forEach((o, i) => {
        if (to[i].mesh == o.mesh) return;
        if (!by.has(o.id)) by.set(o.id, []);
        by.get(o.id).push([o, to[i].mesh]);
      });
      return (a) =>
        a.map((o) => {
          const q = by.get(o.id)?.find(([q]) => q.mesh == o.mesh && q.br == o.br && equal(q.p, o.p) && equal(q.s, o.s));
          return q ? { ...o, mesh: q[1] } : o;
        });
    },
    one = now(K.o, L.o),
    sets = new Map(K.sets.map((Q, i) => [Q.id, L.sets[i] != Q && { at: Q.at, to: now(Q.kit.o, L.sets[i].kit.o) }]));
  return (K) => ({
    ...K,
    o: one(K.o),
    sets: K.sets.map((Q) => {
      const q = sets.get(Q.id);
      return q && equal(q.at, Q.at) ? { ...Q, kit: { ...Q.kit, o: q.to(Q.kit.o) } } : Q;
    }),
  });
}
// ---------- normal maps ----------
// A picture of which way the surface faced in a finer model. Light and reflections follow it, so
// a simple model looks as if the details were still there. `nm` of a model has:
//   px   4 whole numbers for each pixel: x, y, z from -127 to 127 and 0
//   W, H the size, and `q` the width of the squares it is divided into. Two triangles share each
//   R    how many pixels one side of a triangle gets
// A corner of a triangle is at pixel 0.5, 0.5 of its square, and the others R to the right and
// R up. The second triangle in the square is turned halfway around.
const NM_SIZE = 1024;
function nmGrid(n) {
  const cols = Math.ceil(Math.sqrt(n / 2)),
    q = Math.min(Math.floor(NM_SIZE / cols), 32);
  return { cols, q, R: q - 4, W: cols * q, H: Math.ceil(n / 2 / cols) * q };
}
// what rust/src/models/detail.rs needs to know of a normal map
const nmNumbers = ({ cols, q, W, R }) => [cols, q, W, R];
// the place in the picture for each corner, for the preview
const nmPlaces = (m, n) => askRust("nm_places", [Float32Array], [], ...nmNumbers(m), m.H, n)[0];
// Makes a picture for the simple triangles v, 9 numbers each, from the finer model M. Both have
// the size of the shape, where M is `size` large. Returns it, or null if there are too many.
function nmBake(v, M, size) {
  const g = nmGrid(v.length / 9);
  if (g.R < 3) return null;
  if (!RS) startPage();
  const model = modelToRust(M),
    [px] = askIn(RS, "normals", [Int8Array], [F64.from(v)], [model, ...size, g.cols, g.q, g.W, g.H, g.R]);
  RS = null; // its memory never shrinks, and the model can be large
  return { ...g, px };
}
// The picture for a model whose size is changed by f along each side: slopes change with it
const nmFit = (m, f) => ({ ...m, px: askRust("nm_fit", [Int8Array], [m.px], ...f)[0] });
// Saved with 2 numbers for each pixel: the directions are folded out on a square
const nmPack = ({ px }) => askRust("nm_pack", [Uint8Array], [px])[0];
// the opposite, for a model with n triangles; null if the size is wrong
function nmUnpack(u, n) {
  const g = nmGrid(n);
  return g.R < 3 || u.length != g.W * g.H * 2 ? null : { ...g, px: askRust("nm_unpack", [Int8Array], [u])[0] };
}
// the same picture for the mirror image of a model, where the last two corners change places
const nmFlip = (m, n) => ({ ...m, t: null, px: askRust("nm_flip", [Int8Array], [m.px], ...nmNumbers(m), n)[0] });
