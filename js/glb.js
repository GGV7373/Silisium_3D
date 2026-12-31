"use strict";
// ---------- GLB models with colors ----------
// rust/src/glb.rs reads the file, and tris.rs sorts its triangles into parts: those with the same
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
