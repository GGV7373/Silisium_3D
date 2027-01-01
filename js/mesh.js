"use strict";
// ---------- custom models ----------
// Every worker gets a copy, about 100 MB each at 1,000,000, so more could use up the memory.
const WEB_TRI = 1000000, // every worker on the website has its own copy
  // shortcut: the page itself still keeps the models, so the program has a limit too
  MAX_TRI = APP ? 5000000 : WEB_TRI,
  MAX_FILE = APP ? 1000e6 : 200e6,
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
const uvOf = (u, k) => ({ u, k, uv: Float32Array.from(new Int16Array(u.buffer, 0, u.byteLength >> 1), (v) => (v / 32767) * k) }),
  skinOf = (u, k, src) => ({ ...uvOf(u, k), pic: picOf(src) });
// What Rust gives for a model: the corners as ordinary numbers, the way each one faces, where 32767 is 1, the tree and the
// edges. See Built in rust/src/build.rs
const MESH_LISTS = [Float32Array, Int16Array, Int32Array, Float32Array, Int32Array, Int32Array];
// the lines to draw: some of the edges, or some triangles if there are few
function edgeLines(P, edges) {
  const v3 = (k) => [P[k], P[k + 1], P[k + 2]],
    n = P.length / 9,
    st = Math.max(1, Math.ceil(edges.length / 2 / 2500)),
    L = [];
  for (let i = 0; i < edges.length; i += 2 * st) L.push([v3(edges[i]), v3(edges[i + 1])]);
  if (L.length < 12) {
    const s2 = Math.max(1, Math.ceil(n / 500));
    for (let t = 0; t < n; t += s2) L.push([v3(t * 9), v3(t * 9 + 3), v3(t * 9 + 6)]);
  }
  return L;
}
// A model from those lists. I has the corners as whole numbers, where 32767 is 1. Kept in MESH as `name`.
// `skin` comes from skinOf(), for models with a texture.
function keepMesh(name, [P, N, id2, bb, nd, edges], I, dim, skin) {
  const q = new Uint8Array(I.buffer, 0, I.byteLength);
  return (MESH[name] = { q, dim, n: (I.length / 9) | 0, k: 1, I, P, N, L: edgeLines(P, edges), id2, bb, nd, skin, uv: skin?.uv, pic: skin?.pic });
}
// the same from what is saved: q holds the corners
function meshOf(name, q, dim, skin) {
  const I = new Int16Array(q.buffer, 0, q.byteLength >> 1);
  return keepMesh(name, askRust("build", MESH_LISTS, [I], 1, ...dim), I, dim, skin);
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
  const lists = askRust("pack", [...MESH_LISTS, Int16Array, F64, Int16Array], [v, uv || []].map((a) => (a instanceof F64 ? a : F64.from(a)))),
    [I, size, u] = lists.slice(6);
  if (!I.length) throw Error("The file contains invalid numbers.");
  const id = freeId();
  keepMesh(id, lists, I, Array.from(size.subarray(0, 3)), uv ? skinOf(new Uint8Array(u.buffer), size[3], src) : null);
  return id;
}
// an id that no model has yet
// and that none has had, since bent shapes are kept by the id of their model
function freeId() {
  do meshNo++;
  while (MESH["m" + meshNo]);
  return "m" + meshNo;
}
let meshNo = 0;
// Every change by hand makes a new model, so those that are not in the scene or in an undo step can go
function dropMeshes() {
  const own = Object.keys(MESH).filter((k) => MESH[k].faces);
  if (own.length < 150 && own.reduce((n, k) => n + MESH[k].n, 0) < 1e6) return;
  const text = [...un, ...re, last, JSON.stringify(S), JSON.stringify([...ready.values()])].join();
  for (const k of own) if (!text.includes('"' + k + '"')) delete MESH[k];
}
// The materials in the .mtl files among `files`, by name, as { s, skin }: the 7 numbers of a surface
// and the texture, as in glb.js. Their pictures must be among `files` too; the names of the missing go in `lost`.
async function readMTL(files, lost) {
  const texts = await Promise.all(files.filter((f) => /\.mtl$/i.test(f.name)).map((f) => f.text())),
    [json, looks] = askRust("mtl", [Uint8Array, F64], [texts.join("\n")]),
    names = JSON.parse(textOf(json)),
    out = new Map(),
    pics = new Map(),
    pic = async (n) => {
      if (!n) return null;
      if (!pics.has(n)) {
        const f = files.find((f) => f.name.toLowerCase() == n.toLowerCase()),
          px = f ? await pixelsOf(URL.createObjectURL(f)) : null;
        if (!px) lost.push(n);
        pics.set(n, px);
      }
      return pics.get(n);
    };
  for (let i = 0; i < names.length / 3; i++) {
    const [name, color, holes] = names.slice(i * 3),
      clear = (await pic(color)) && holes != color ? await pic(holes) : null;
    let im = await pic(color);
    if (clear) {
      // a copy, since another material may use the same picture without holes
      const [data] = askRust("cut_out", [Uint8ClampedArray], [im.data, clear.data], im.width, im.height, clear.width, clear.height);
      im = { data, width: im.width, height: im.height };
    }
    out.set(name, {
      s: Array.from(looks.subarray(i * 14 + (im ? 7 : 0)).subarray(0, 7)),
      skin: im && { key: name, im, limit: clear || hasHoles(im.data) ? 0.5 : 0 },
    });
  }
  return out;
}
// true if a texture is nearly everywhere either clear or solid, and somewhere clear
const hasHoles = (d) => !!askRust("holes", [Uint8Array], [d])[0][0];
// Triangles of an OBJ file like glbTriangles() gives them, with colors from the
// materials `mats` and from the points. `plain` is true if there are no colors at all.
function readOBJ(t, mats = new Map()) {
  const R = newRust(),
    all = [...mats.values()],
    looks = all.flatMap(({ s, skin }) => [...s, skin ? 1 : 0]),
    [[n, plain]] = askFile(R, "obj", [F64], [t, [...mats.keys()].join("\n"), looks], MAX_TRI);
  return { R, n, plain: !!plain, skins: all.map((m) => m.skin) };
}
// the corners in an STL file. If there are too many, only their number
function readSTL(b) {
  const [v, [n]] = askRust("stl", [F64, F64], [new Uint8Array(b)], MAX_TRI);
  return n > MAX_TRI ? { length: n * 9 } : v;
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
    if (M.faces) out[k].f = M.ft ||= b64(new Uint8Array(M.faces.buffer));
    if (!s) continue;
    Object.assign(out[k], { u: (s.t ||= b64(s.u)), k: s.k, t: first.get(s.pic) || s.pic.src });
    if (!first.has(s.pic)) first.set(s.pic, k);
  }
  return out;
}
