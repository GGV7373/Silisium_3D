"use strict";
// ---------- 3D text ----------
// The letters are drawn as a picture, and the edges found in it become a model. So any
// font and any language works, and the scene file does not need the font.
const WORD_PX = 160, // height of the letters in that picture
  WORD_FONTS = { Michroma: "Wide", "IBM Plex Sans": "Plain", serif: "Classic", monospace: "Typewriter" };
// The closed edges of what is solid (over 0.5) in a picture of w x h numbers, as lists of
// [x, y]. The outermost lines must be empty.
function contours(f, w, h) {
  const next = new Map(),
    out = [];
  // each edge between two neighbours has a number: twice the first one, and 1 more if it
  // goes down instead of right
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x,
        c = [i, i + 1, i + w + 1, i + w],
        on = c.map((k) => f[k] > 0.5);
      if (on[0] == on[1] && on[1] == on[2] && on[2] == on[3]) continue;
      const side = [2 * i, 2 * (i + 1) + 1, 2 * (i + w), 2 * i + 1];
      // around the square: where it stops being solid, back to where it started
      for (let k = 0; k < 4; k++)
        if (on[k] && !on[(k + 1) % 4]) {
          let j = k;
          while (on[(j + 3) % 4]) j = (j + 3) % 4;
          next.set(side[k], side[(j + 3) % 4]);
        }
    }
  const at = (e) => {
    const i = e >> 1,
      j = i + (e & 1 ? w : 1),
      t = (0.5 - f[i]) / (f[j] - f[i]),
      x = i % w,
      y = (i - x) / w;
    return e & 1 ? [x, y + t] : [x + t, y];
  };
  while (next.size) {
    const [start] = next.keys(),
      p = [];
    for (let e = start; next.has(e); ) {
      p.push(at(e));
      const to = next.get(e);
      next.delete(e);
      e = to;
    }
    if (p.length > 3) out.push(p);
  }
  return out;
}
// leaves out points of a closed line that are nearer than d to the line without them
function simpler(p, d) {
  const far = (a) => p.reduce((b, q, i) => (Math.hypot(q[0] - p[a][0], q[1] - p[a][1]) > Math.hypot(p[b][0] - p[a][0], p[b][1] - p[a][1]) ? i : b), a),
    a = far(0),
    b = far(a),
    q = [...p.slice(a), ...p.slice(0, a)],
    keep = new Set([0, (b - a + p.length) % p.length]),
    todo = [[0, (b - a + p.length) % p.length], [(b - a + p.length) % p.length, p.length]];
  while (todo.length) {
    const [i, j] = todo.pop(),
      s = q[i],
      e = q[j % p.length],
      l = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1;
    let top = d,
      at = -1;
    for (let k = i + 1; k < j; k++) {
      const v = Math.abs((q[k][0] - s[0]) * (e[1] - s[1]) - (q[k][1] - s[1]) * (e[0] - s[0])) / l;
      if (v > top) {
        top = v;
        at = k;
      }
    }
    if (at < 0) continue;
    keep.add(at);
    todo.push([i, at], [at, j]);
  }
  return q.filter((_, i) => keep.has(i));
}
// Triangles for a picture as in contours(): flat in front and behind, `deep` thick, with
// edges cut off by `cut`. Everything is in pixels, with y up.
function letterTris(f, w, h, deep, cut) {
  const area = (p) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) / 2,
    all = contours(f, w, h)
      .map((p) => simpler(p, 0.2).map(([x, y]) => [x, h - y]).reverse())
      .filter((p) => p.length > 2 && Math.abs(area(p)) > 2),
    // the outside goes one way around and holes the other
    solid = all.filter((p) => area(p) > 0).map((p) => [p]),
    within = ([x, y], p) =>
      p.reduce((s, a, i) => {
        const b = p[(i + 1) % p.length];
        return a[1] > y != b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !s : s;
      }, false),
    out = [];
  for (const p of all)
    if (area(p) < 0) {
      const own = solid.filter(([a]) => within(p[0], a)).sort((a, b) => area(a[0]) - area(b[0]))[0];
      own?.push(p);
    }
  // the same line, moved in by `cut`
  const inner = (p) =>
    p.map((b, i) => {
      const a = p.at(i - 1),
        c = p[(i + 1) % p.length],
        n = [[a, b], [b, c]].map(([s, e]) => {
          const l = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1;
          return [(s[1] - e[1]) / l, (e[0] - s[0]) / l];
        }),
        x = n[0][0] + n[1][0],
        y = n[0][1] + n[1][1],
        k = (2 * cut) / Math.max(x * x + y * y, 0.8); // not too far out in a sharp corner
      return [b[0] + x * k, b[1] + y * k];
    });
  const z = deep / 2,
    face = (loops) => {
      // cut into bands between the heights of all points, so each piece has 4 corners
      const ys = [...new Set(loops.flat().map((p) => p[1]))].sort((a, b) => a - b),
        sides = loops.flatMap((p) => p.map((a, i) => (a[1] < p[(i + 1) % p.length][1] ? [a, p[(i + 1) % p.length]] : [p[(i + 1) % p.length], a])));
      for (let i = 1; i < ys.length; i++) {
        const [lo, hi] = [ys[i - 1], ys[i]],
          x = (y, [a, b]) => a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]),
          e = sides
            .filter(([a, b]) => a[1] <= lo && b[1] >= hi)
            .map((s) => [x(lo, s), x(hi, s)])
            .sort((a, b) => a[0] + a[1] - b[0] - b[1]);
        for (let k = 1; k < e.length; k += 2) {
          const [[a, d], [b, c]] = [e[k - 1], e[k]];
          for (const s of [-1, 1]) {
            const v = [[a, lo], [b, lo], [c, hi], [d, hi]].map((q) => [...q, s * z]),
              q = s > 0 ? v : v.reverse();
            out.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
          }
        }
      }
    },
    wall = (p, q, z0, z1) =>
      p.forEach((a, i) => {
        const j = (i + 1) % p.length,
          v = [[...a, z0], [...p[j], z0], [...q[j], z1], [...q[i], z1]];
        out.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]);
      });
  for (const loops of solid) {
    const small = cut ? loops.map(inner) : loops;
    face(small);
    loops.forEach((p, i) => {
      if (cut) wall(small[i], p, -z, cut - z);
      wall(p, p, cut - z, z - cut);
      if (cut) wall(p, small[i], z - cut, z);
    });
  }
  return dropEmpty(out);
}
// a model of a word, ready for insert()
async function wordShape(text, font, edges) {
  const css = `600 ${WORD_PX}px "${font}", sans-serif`.replace(/"(serif|monospace)", sans-serif/, "$1");
  try {
    await document.fonts.load(css, text);
  } catch {} // then it is drawn with another one
  const c = el("canvas"),
    x = c.getContext("2d", { willReadFrequently: true });
  x.font = css;
  const m = x.measureText(text),
    [l, r, up, down] = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].map((v) => Math.ceil(v) + 2),
    w = l + r,
    h = up + down;
  if (!(w > 4 && h > 4)) throw Error("There is nothing to see in that text.");
  if (w > 12000) throw Error("That text is too long. Use fewer letters.");
  c.width = w;
  c.height = h;
  x.font = css;
  x.fillText(text, l, up);
  const d = x.getImageData(0, 0, w, h).data,
    v = letterTris(Float32Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] / 255), w, h, WORD_PX * 0.25, edges ? WORD_PX * 0.02 : 0);
  if (!v.length) throw Error("There is nothing to see in that text.");
  const id = addMesh(v),
    { dim } = MESH[id],
    // one unit high, but not wider than the picture
    k = Math.min(0.5 / dim[1], 3.2 / dim[0]),
    s = dim.map((q) => q * k),
    o = O("mesh", [0, s[1], 0], s, "Chrome");
  o.mesh = id;
  o.n = text.slice(0, 40);
  return o;
}
