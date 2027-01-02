"use strict";
// ---------- GLB models with colors ----------
// rust/src/files/glb.rs reads the file, and tris.rs sorts its triangles into parts: those with the same
// texture, and those with similar colors. Each part is an ordinary "mesh" shape with its own
// material, so render, preview and saving just work.
// A file has a memory of its own there, so it can be let go with everything in it.
// Triangles are { R, n, skins }: that memory, how many there are, and the textures on them, as
// { key, im, limit }. They are gone when the same file makes new ones.

// asks R like askIn(), and throws the error if there is one
function askFile(R, name, kinds, lists, ...numbers) {
  const out = askIn(R, name, [...kinds, Uint8Array], lists, numbers),
    e = textOf(out.pop());
  if (e) throw Error(e);
  return out;
}
const textOf = (u) => new TextDecoder().decode(u);

// `sent` has the pictures that are in R already
function openGLB(buf) {
  const R = newRust();
  askFile(R, "glb", [], [new Uint8Array(buf)]);
  return { R, buf, sent: {}, a: -1, t: 0 };
}
// the animations in the file, without those that cannot be read
function glbAnims({ R }) {
  const [v, names] = askIn(R, "glb_animations", [F64, Uint8Array], [], []);
  return JSON.parse(textOf(names)).map((n, i) => ({ name: n.slice(0, 60), a: v[i * 3], from: v[i * 3 + 1], to: v[i * 3 + 2] }));
}
// model G as it is at time t of an animation
const glbPose = (G, { a }, t) => ({ ...G, a, t });

// the pixels of a picture, at most 1024 wide, or null if it cannot be read
async function pixelsOf(url) {
  const e = new Image();
  e.src = url;
  try {
    await e.decode();
    const k = Math.min(1, 1024 / Math.max(e.width, e.height)),
      c = el("canvas", {
        width: Math.max(1, Math.round(e.width * k)),
        height: Math.max(1, Math.round(e.height * k)),
      }),
      x = c.getContext("2d");
    x.drawImage(e, 0, 0, c.width, c.height);
    return x.getImageData(0, 0, c.width, c.height);
  } catch {
    return null; // the plain material color is used
  } finally {
    URL.revokeObjectURL(url);
  }
}
// pixels of every texture that is used; files on other servers are not fetched
async function glbImages({ R, buf }) {
  const [v, texts] = askFile(R, "glb_pictures", [F64, Uint8Array], []),
    out = {};
  for (const [k, text] of JSON.parse(textOf(texts)).entries()) {
    const [i, at, length] = v.subarray(k * 3);
    if (at < 0 && !/^data:image\//.test(text)) continue;
    const px = await pixelsOf(at < 0 ? text : URL.createObjectURL(new Blob([buf.slice(at, at + length)], { type: text })));
    if (px) out[i] = px;
  }
  return out;
}

// all triangles, as above
function glbTriangles({ R, sent, a, t }, images) {
  for (const i in images)
    if (!sent[i]) {
      sent[i] = images[i];
      putIn(R, images[i].data);
      R.glb_picture(i, images[i].width, images[i].height);
    }
  const [[n], v] = askFile(R, "glb_triangles", [F64, F64], [], a, t, MAX_TRI),
    skins = [];
  for (let i = 0; i < v.length; i += 2) {
    const cut = v[i + 1] >= 0;
    // the key is saved with the scene, to find the piece again in another pose
    skins.push({ key: v[i] + (cut ? " cut " + v[i + 1] : ""), im: images[v[i]], limit: cut ? v[i + 1] : 0 });
  }
  return { R, n, skins };
}
// Sorted into parts with similar surfaces: { m: [red, green, blue, reflection, transparency, gloss, glow],
// skin, lo, hi, v, uv }, with the box around it, the corners and their places in the texture
function glbGroups({ R, skins }) {
  const [v] = askIn(R, "tris_parts", [F64], [], []);
  return Array.from({ length: v.length / 14 }, (_, i) => {
    const [k, ...q] = v.subarray(i * 14, i * 14 + 14),
      [corners, uv] = glbCorners(R, i);
    return { m: q.slice(0, 7), skin: skins[k] || null, lo: q.slice(7, 10), hi: q.slice(10), v: corners, uv };
  });
}
// the corners in part i and their places in the texture, or of everything
const glbCorners = (R, i = -1) => askIn(R, "tris_part", [F64, F64], [], [i]);
// The texture as text that can be saved, at most `size` pixels wide. Pixels less solid
// than `limit` become clear; without a limit all of it is solid.
function skinURL({ im, limit }, size) {
  const { width, height } = im,
    d = new ImageData(new Uint8ClampedArray(im.data), width, height),
    k = Math.min(1, size / Math.max(width, height)),
    a = el("canvas", { width, height }),
    b = el("canvas", {
      width: Math.max(1, Math.round(width * k)),
      height: Math.max(1, Math.round(height * k)),
    });
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= limit * 255 ? 255 : 0;
  a.getContext("2d").putImageData(d, 0, 0);
  b.getContext("2d").drawImage(a, 0, 0, b.width, b.height);
  // JPEG cannot be see-through
  return b.toDataURL(limit ? "image/webp" : "image/jpeg", 0.88);
}
// The triangles as shapes, one for each part, 2.4 units across and standing on the floor
function partsOf(T, name, fit) {
  const parts = glbGroups(T),
    lo = [0, 1, 2].map((k) => Math.min(...parts.map((q) => q.lo[k]))),
    hi = [0, 1, 2].map((k) => Math.max(...parts.map((q) => q.hi[k]))),
    // another pose of the same model has the size and place of the first one
    k = fit?.k || 2.4 / (Math.max(...hi.map((h, i) => h - lo[i])) || 1),
    from = fit?.from || [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2],
    h2x = (c) =>
      "#" +
      c
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
    g = newG(),
    urls = {};
  for (const { skin: s } of parts) if (s) urls[s.key] = s;
  // every worker gets a copy of the pixels, so many textures must be smaller
  const size = Object.keys(urls).length > 3 ? 512 : 1024;
  for (const k in urls) urls[k] = skinURL(urls[k], size);
  return parts.map(({ v, uv, m, skin, lo: a, hi: b }) => {
    const id = skin ? addMesh(v, uv, urls[skin.key]) : addMesh(v),
      r = Math.max(...b.map((q, i) => q - a[i])) / 2 || 1,
      o = O(
        "mesh",
        a.map((q, i) => ((q + b[i]) / 2 - from[i]) * k),
        MESH[id].dim.map((d) => d * r * k),
        {
          tex: skin ? "own" : "plain",
          a: h2x(m.slice(0, 3)),
          b: "#808080",
          refl: +m[3].toFixed(2),
          glass: +m[4].toFixed(2),
          gloss: +m[5].toFixed(2),
          k: 1,
          glow: +m[6].toFixed(2),
        },
      );
    o.mesh = id;
    o.n = name;
    if (T.pose) o.glb = { ...T.pose, k, from, p: o.p.slice(), s: o.s.slice(), c: m.map((v) => +v.toFixed(3)), t: String(skin?.key ?? ""), of: parts.length };
    return parts.length > 1 ? Object.assign(o, { g, gn: name }) : o;
  });
}
// `choose` gets the model, its pictures and its animations, and gives back the triangles
// of the pose to use. Without a choice the model is as it was saved. Null means cancelled.
async function readGLB(buf, name, choose, fit) {
  try {
    const G = openGLB(buf),
      images = await glbImages(G),
      anims = choose ? glbAnims(G) : [],
      T = anims.length ? await choose(G, images, anims) : glbTriangles(G, images);
    if (!T) return null;
    if (!T.n) throw Error("No faces found in the file.");
    return partsOf(T, name, fit);
  } catch (e) {
    // Rust stopped
    throw e instanceof WebAssembly.RuntimeError
      ? Error("The GLB file is damaged or not complete.")
      : e;
  }
}
// ---------- saving shapes for other programs ----------
// rust/src/files/save.rs writes the file. Patterns, bumps, paint and logos are worked out while the picture is drawn, so
// they are not in it.
// the picture at `src` as { type, bytes } that every program can read
async function plainPicture(src) {
  const [, type, text] = /^data:(image\/(?:jpeg|png));base64,(.*)$/s.exec(src) || [];
  if (type) return { type, bytes: un64(text) };
  const px = await pixelsOf(src);
  if (!px) throw Error("A picture on the model could not be read.");
  const c = el("canvas", { width: px.width, height: px.height });
  c.getContext("2d").putImageData(px, 0, 0);
  return { type: "image/png", bytes: un64(c.toDataURL("image/png").split(",")[1]) };
}
// The shapes n as they are drawn, each with all the places it has: { o, at }. A scatter has many
function standing(n) {
  return smoothPeople(n.filter((o) => o.type != "fx")).flatMap((o) => {
    if (!isCopy(o)) return [{ o, at: [placeOf(o)] }];
    const L = isPart(o) ? { n: 1, at: partPlace(o) } : spread(o);
    return smoothPeople(insideOf(o).filter((q) => q.type != "fx")).map((q) => ({ o: q, at: Array.from({ length: L.n }, (_, i) => placeOf(copyAt(L, i, q))) }));
  });
}
// The same once for each of its surfaces. Rust finds the faces by the number m. A bent model has no faces, so its parts
// are shapes of their own
const surfacesApart = (q) => {
  const a = surfacesOn(q.o);
  if (!a) return [q];
  return made(q.o) ? surfacesOf(q.o).map((o) => ({ o: { ...o, n: o.n || TY.mesh }, at: q.at })) : a.map((m) => ({ ...q, m }));
};
// The shapes n as the bytes of a file, where `kind` is "glb" or "obj"
async function modelFile(name, n, kind) {
  if (allIn(n).some((o) => o.limb) && !hasBody()) await loadBody();
  const all = standing(n).filter(({ at }) => at.length),
    many = all.reduce((s, { o, at }) => s + trisIn(o) * at.length, 0),
    R = newRust(),
    pics = new Map();
  if (!many) throw Error("There is nothing to save there.");
  if (many > WEB_TRI) throw Error("That is " + many.toLocaleString("en") + " triangles. The limit for a file is " + WEB_TRI.toLocaleString("en") + ", so use Simplify or fewer copies.");
  for (const { o, at, m } of all.flatMap(surfacesApart)) {
    const bent = made(o),
      D = bent || (o.type == "mesh" && MESH[o.mesh]),
      M = matAt(o, m),
      own = M.tex == "own" && D?.uv && D.pic,
      src = own ? own.src : M.tex == "image" && M.src,
      look = { n: o.n || TY[o.type] || "Part", a: M.a, refl: M.refl, glass: M.glass, gloss: M.gloss, glow: M.glow, bend: M.bend || BEND, k: M.k };
    if (src && kind == "glb") {
      if (!pics.has(src)) pics.set(src, pics.size);
      look.pic = pics.get(src);
      look.holes = !!own && !!own.px?.cut;
      // an image has no places of its own on the shape
      if (!own) look.around = bent ? "model" : o.type;
    }
    const lists =
      kind == "glb"
        ? [F64.from(D ? D.P : baseTris(o)), own ? Float32Array.from(D.uv) : new Float32Array(0), (!bent && D?.faces) || new Uint32Array(0)]
        : [(!bent && D?.faces) || askRust("faces", [Uint32Array], [cornersOf(o, o)], false, ...o.s)[0]];
    for (const a of [...lists, at.flat(), JSON.stringify(look)]) putIn(R, a);
    if (!R[kind == "glb" ? "save_part" : "save_faces"](m != null, m || 0)) throw Error("One of the shapes contains invalid numbers.");
  }
  if (kind == "obj") return askIn(R, "save_obj", [Uint8Array], [], [])[0];
  const files = await Promise.all([...pics.keys()].map(plainPicture));
  return askIn(R, "save_glb", [Uint8Array], [...files.map((f) => f.bytes), JSON.stringify({ n: name, pics: files.map((f) => f.type) })], [])[0];
}
async function saveModel(name, n, kind) {
  name = name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "model";
  say("Making " + name + "." + kind + " …");
  await new Promise((r) => setTimeout(r, 30));
  try {
    const mats = n.flatMap(allMats),
      lost = n.some((o) => o.paint) || mats.some((M) => M.logo || (M.bump || "none") != "none" || (M.shine || "none") != "none" || (M.cover || "none") != "none" || !["plain", "own", "image"].includes(M.tex)),
      b = await modelFile(name, n, kind);
    // the program asks where to put it, and then it can be cancelled
    if ((await save(name + "." + kind, new Blob([b]))) === null) return;
    const note = [kind == "obj" ? "It has the shape and one color for each part. Use GLB for textures and shine." : lost && "Patterns, bumps, paint and logos are not in the file, only the color of the shape."].filter(Boolean);
    if (note.length) say($("stat").textContent + " " + note);
  } catch (e) {
    say(e instanceof WebAssembly.RuntimeError ? "The model is too large to save." : e.message);
  }
}
