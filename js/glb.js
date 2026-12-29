"use strict";
// ---------- GLB models with colors ----------
// Every triangle gets one color from its material, texture and vertex colors.
// Triangles with similar colors become one part, and each part is an ordinary
// "mesh" shape with its own material, so render, preview and saving just work.
// ponytail: one color per triangle, so photo textures get coarse. Real UV
// textures would need UVs in both the ray tracer and the WebGL shader.
const GLB_PARTS = 16;
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  toSRGB = (c) =>
    c <= 0.0031308 ? c * 12.92 : 1.055 * Math.min(c, 1) ** (1 / 2.4) - 0.055;

function openGLB(buf) {
  const d = new DataView(buf);
  if (buf.byteLength < 20 || d.getUint32(0, true) != 0x46546c67)
    throw Error("That is not a GLB file.");
  if (d.getUint32(4, true) != 2)
    throw Error("This GLB is an old version. Export it as glTF 2.0.");
  let J = null,
    bin = null;
  for (let p = 12; p + 8 <= buf.byteLength;) {
    const n = d.getUint32(p, true),
      type = d.getUint32(p + 4, true);
    if (type == 0x4e4f534a && !J)
      J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p + 8, n)));
    else if (type == 0x004e4942 && !bin) bin = new DataView(buf, p + 8, n);
    p += 8 + n;
  }
  const packed = (J.extensionsRequired || []).find((e) =>
    /draco|meshopt/i.test(e),
  );
  if (packed)
    throw Error("This GLB is compressed. Export it without compression.");
  return { J, bin };
}

// numbers of one accessor as a flat array
function glbNumbers({ J, bin }, i) {
  const a = J.accessors[i],
    N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
    [size, get, max] = {
      5120: [1, "getInt8", 127],
      5121: [1, "getUint8", 255],
      5122: [2, "getInt16", 32767],
      5123: [2, "getUint16", 65535],
      5125: [4, "getUint32", 4294967295],
      5126: [4, "getFloat32", 1],
    }[a.componentType];
  if (a.sparse || a.bufferView == null)
    throw Error("This GLB stores its shape in a way that is not supported.");
  const v = J.bufferViews[a.bufferView];
  if (J.buffers[v.buffer].uri)
    throw Error("This GLB needs extra files. Export it as one single file.");
  const start = (v.byteOffset || 0) + (a.byteOffset || 0),
    step = v.byteStride || N * size;
  if (start + (a.count - 1) * step + N * size > bin.byteLength)
    throw RangeError();
  const out = new Float64Array(a.count * N);
  for (let k = 0; k < a.count; k++)
    for (let c = 0; c < N; c++) {
      const n = bin[get](start + k * step + c * size, true);
      out[k * N + c] = a.normalized ? Math.max(n / max, -1) : n;
    }
  return out;
}

// 4 x 4 matrices, column by column like in the file
const mul4 = (a, b) =>
  Array.from({ length: 16 }, (_, i) => {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k];
    return s;
  });
function nodeMatrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1],
    s = n.scale || [1, 1, 1],
    t = n.translation || [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * s[0],
    2 * (x * y + z * w) * s[0],
    2 * (x * z - y * w) * s[0],
    0,
    2 * (x * y - z * w) * s[1],
    (1 - 2 * (x * x + z * z)) * s[1],
    2 * (y * z + x * w) * s[1],
    0,
    2 * (x * z + y * w) * s[2],
    2 * (y * z - x * w) * s[2],
    (1 - 2 * (x * x + y * y)) * s[2],
    0,
    ...t,
    1,
  ];
}

// pixels of every texture that is used; files on other servers are not fetched
async function glbImages({ J, bin }) {
  const need = new Set(),
    out = {};
  for (const m of J.materials || []) {
    const p = m.pbrMetallicRoughness || {},
      old = m.extensions?.KHR_materials_pbrSpecularGlossiness;
    for (const t of [
      p.baseColorTexture,
      p.metallicRoughnessTexture,
      old?.diffuseTexture,
      m.emissiveTexture,
    ])
      if (t) need.add(t.index);
  }
  for (const i of need) {
    const t = J.textures[i],
      im = J.images[t.source ?? t.extensions?.EXT_texture_webp?.source];
    if (!im) continue;
    let url = im.uri;
    if (im.bufferView != null) {
      const v = J.bufferViews[im.bufferView],
        at = bin.byteOffset + (v.byteOffset || 0);
      url = URL.createObjectURL(
        new Blob([bin.buffer.slice(at, at + v.byteLength)], {
          type: im.mimeType,
        }),
      );
    } else if (!/^data:image\//.test(url)) continue;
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
      out[i] = x.getImageData(0, 0, c.width, c.height);
    } catch {
      // unreadable texture: the plain material color is used
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return out;
}

// all triangles: corner positions, and one surface per triangle as
// [red, green, blue, reflection, transparency, gloss, glow]
function glbTriangles(G, images) {
  const { J } = G,
    pos = [],
    surf = [],
    world = [],
    walk = (i, M) => {
      if (world[i]) return;
      const n = J.nodes[i];
      world[i] = mul4(M, nodeMatrix(n));
      for (const c of n.children || []) walk(c, world[i]);
    },
    I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    scene = J.scenes?.[J.scene || 0];
  for (const i of scene?.nodes || Object.keys(J.nodes || [])) walk(+i, I);

  world.forEach((W, i) => {
    const node = J.nodes[i];
    if (node.mesh == null) return;
    const skin = node.skin == null ? null : J.skins[node.skin];
    let bones = null;
    if (skin) {
      const inv =
        skin.inverseBindMatrices == null
          ? null
          : glbNumbers(G, skin.inverseBindMatrices);
      bones = skin.joints.map((j, k) =>
        mul4(world[j] || I, inv ? inv.subarray(k * 16, k * 16 + 16) : I),
      );
    }
    for (const p of J.meshes[node.mesh].primitives) {
      const mode = p.mode ?? 4;
      if (mode < 4 || p.attributes.POSITION == null) continue;
      const at = (n) =>
          p.attributes[n] == null ? null : glbNumbers(G, p.attributes[n]),
        P = at("POSITION"),
        joints = bones && at("JOINTS_0"),
        weights = joints && at("WEIGHTS_0"),
        colors = at("COLOR_0"),
        cn = colors && colors.length / (P.length / 3),
        ids = p.indices == null ? null : glbNumbers(G, p.indices),
        count = ids ? ids.length : P.length / 3,
        id = (k) => (ids ? ids[k] : k),
        paint = glbPaint(J, p, at, images);
      // move all points to their place in the scene; z is flipped because this
      // program has z pointing away from the viewer
      const V = new Float64Array(P.length);
      for (let k = 0; k < P.length; k += 3) {
        const put = (M, w) => {
          for (let c = 0; c < 3; c++)
            V[k + c] +=
              w *
              (M[c] * P[k] +
                M[4 + c] * P[k + 1] +
                M[8 + c] * P[k + 2] +
                M[12 + c]);
        };
        if (weights)
          for (let b = 0; b < 4; b++) {
            const w = weights[(k / 3) * 4 + b];
            if (w) put(bones[joints[(k / 3) * 4 + b]], w);
          }
        else put(W, 1);
        V[k + 2] *= -1;
      }
      const flip =
        !weights &&
        W[0] * (W[5] * W[10] - W[6] * W[9]) -
          W[4] * (W[1] * W[10] - W[2] * W[9]) +
          W[8] * (W[1] * W[6] - W[2] * W[5]) <
          0;
      const tri = (a, b, c) => {
        if (a == b || b == c || a == c) return;
        const f = [a, b, c],
          s = paint(
            f,
            colors &&
              [0, 1, 2, 3].map((j) =>
                j < cn ? f.reduce((q, v) => q + colors[v * cn + j], 0) / 3 : 1,
              ),
          );
        if (!s) return;
        for (const v of flip ? [a, b, c] : [a, c, b])
          pos.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]);
        surf.push(s);
        if (surf.length > MAX_TRI)
          throw Error(
            "The model has more than " +
              TRI_TXT +
              " triangles, so simplify it first.",
          );
      };
      if (mode == 4)
        for (let k = 0; k + 2 < count; k += 3) tri(id(k), id(k + 1), id(k + 2));
      else
        for (let k = 0; k + 2 < count; k++)
          mode == 6
            ? tri(id(0), id(k + 1), id(k + 2))
            : k % 2
              ? tri(id(k + 1), id(k), id(k + 2))
              : tri(id(k), id(k + 1), id(k + 2));
    }
  });
  return { pos, surf };
}

// returns a function that gives the surface of one triangle, or null if the
// texture makes the triangle invisible
function glbPaint(J, p, at, images) {
  const m = J.materials?.[p.material] || {},
    old = m.extensions?.KHR_materials_pbrSpecularGlossiness,
    pbr = m.pbrMetallicRoughness || {},
    base = (old ? old.diffuseFactor : pbr.baseColorFactor) || [1, 1, 1, 1],
    // a missing material is shown as matte instead of rough metal
    metal = old || p.material == null ? 0 : (pbr.metallicFactor ?? 1),
    rough = old ? 1 - (old.glossinessFactor ?? 1) : (pbr.roughnessFactor ?? 1),
    through = m.extensions?.KHR_materials_transmission?.transmissionFactor || 0,
    sampler = (ref) => {
      const im = ref && images[ref.index],
        tf = ref?.extensions?.KHR_texture_transform,
        uv = im && at("TEXCOORD_" + (tf?.texCoord ?? ref.texCoord ?? 0));
      if (!uv) return null;
      const [sx, sy] = tf?.scale || [1, 1],
        [ox, oy] = tf?.offset || [0, 0];
      return (f, w) => {
        let u = 0,
          v = 0;
        f.forEach((q, k) => {
          u += uv[q * 2] * w[k];
          v += uv[q * 2 + 1] * w[k];
        });
        u = u * sx + ox;
        v = v * sy + oy;
        const x = Math.min(im.width - 1, (u - Math.floor(u)) * im.width) | 0,
          y = Math.min(im.height - 1, (v - Math.floor(v)) * im.height) | 0,
          k = (y * im.width + x) * 4;
        return im.data.subarray(k, k + 4);
      };
    },
    color = sampler(old ? old.diffuseTexture : pbr.baseColorTexture),
    mr = old ? null : sampler(pbr.metallicRoughnessTexture),
    glowTex = sampler(m.emissiveTexture),
    power = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
    // without its texture there is no telling which parts should glow
    shine = (m.emissiveTexture && !glowTex ? [0, 0, 0] : m.emissiveFactor || [0, 0, 0])
      .map((v) => v * power),
    // average color of the texture over a triangle
    mean = (tex, f) => {
      const t = [0, 0, 0, 0];
      for (const w of SPOTS) {
        const q = tex(f, w);
        for (let k = 0; k < 4; k++)
          t[k] += (k < 3 ? toLin(q[k] / 255) : q[k] / 255) / SPOTS.length;
      }
      return t;
    };
  return (f, vc) => {
    const c = base.map((v, k) => v * (vc ? vc[k] : 1));
    if (color) {
      const t = mean(color, f);
      for (let k = 0; k < 4; k++) c[k] *= t[k];
    }
    if (m.alphaMode == "MASK" && c[3] < (m.alphaCutoff ?? 0.5)) return null;
    if (m.alphaMode == "BLEND" && c[3] < 0.02) return null;
    const q = mr?.(f, SPOTS[0]),
      me = metal * (q ? q[2] / 255 : 1),
      smooth = 1 - cl(rough * (q ? q[1] / 255 : 1), 0, 1),
      t = glowTex && Math.max(...shine) > 0 ? mean(glowTex, f) : [1, 1, 1],
      e = shine.map((v, k) => v * t[k]),
      top = Math.max(...e),
      // a shape has one color, so it turns into the glow color as the glow grows
      glow = top > 0 ? cl(toSRGB(top), 0, 1) : 0;
    return [
      ...c.slice(0, 3).map((v, k) => {
        const s = cl(toSRGB(Math.max(v, 0)), 0, 1);
        return glow ? s + (toSRGB(e[k] / top) - s) * glow : s;
      }),
      (0.05 + 0.8 * me) * smooth,
      Math.min(0.9, Math.max(through, m.alphaMode == "BLEND" ? 1 - c[3] : 0)),
      smooth,
      glow,
    ];
  };
}
// where in a triangle the texture is read: the middle, and toward each corner
const SPOTS = [
  [1 / 3, 1 / 3, 1 / 3],
  [2 / 3, 1 / 6, 1 / 6],
  [1 / 6, 2 / 3, 1 / 6],
  [1 / 6, 1 / 6, 2 / 3],
];

// sort triangles into at most GLB_PARTS parts with similar surfaces
function glbGroups({ pos, surf }) {
  const cells = new Map();
  surf.forEach((s, t) => {
    const k = s.map((v) => Math.round(v * 24)).join(),
      p = pos.slice(t * 9, t * 9 + 9),
      [ax, ay, az, bx, by, bz] = [3, 4, 5, 6, 7, 8].map((i) => p[i] - p[i % 3]),
      area = Math.hypot(
        ay * bz - az * by,
        az * bx - ax * bz,
        ax * by - ay * bx,
      );
    let c = cells.get(k);
    if (!c)
      cells.set(k, (c = { area: 1e-12, sum: s.map((v) => v * 1e-12), t: [] }));
    c.area += area;
    s.forEach((v, i) => (c.sum[i] += v * area));
    c.t.push(t);
  });
  const all = [...cells.values()].sort((a, b) => b.area - a.area);
  for (const c of all) c.m = c.sum.map((v) => v / c.area);
  const far = (a, b) =>
    Math.hypot(...a.map((v, i) => (v - b[i]) * (i == 5 ? 0.3 : 1)));
  let mid;
  for (let min = 0.05; ; min *= 1.3) {
    mid = [];
    for (const c of all) {
      if (mid.every((q) => far(q.m, c.m) > min)) mid.push(c);
      if (mid.length > GLB_PARTS) break;
    }
    if (mid.length <= GLB_PARTS) break;
  }
  const out = mid.map((c) => ({
    m: c.m,
    area: 0,
    sum: c.m.map(() => 0),
    v: [],
  }));
  for (const c of all) {
    const g = out.reduce((a, b) => (far(b.m, c.m) < far(a.m, c.m) ? b : a));
    g.area += c.area;
    c.sum.forEach((v, i) => (g.sum[i] += v));
    for (const t of c.t) for (let i = 0; i < 9; i++) g.v.push(pos[t * 9 + i]);
  }
  return out.map((g) => ({ v: g.v, m: g.sum.map((v) => v / g.area) }));
}

// the whole model as shapes, 2.4 units across and standing on the floor
async function readGLB(buf, name) {
  try {
    const G = openGLB(buf),
      T = glbTriangles(G, await glbImages(G));
    if (!T.surf.length) throw Error("No faces found in the file.");
    const box = (v) => {
        const lo = [1 / 0, 1 / 0, 1 / 0],
          hi = [-1 / 0, -1 / 0, -1 / 0];
        v.forEach((q, i) => {
          lo[i % 3] = Math.min(lo[i % 3], q);
          hi[i % 3] = Math.max(hi[i % 3], q);
        });
        return [lo, hi];
      },
      [lo, hi] = box(T.pos),
      k = 2.4 / (Math.max(...hi.map((h, i) => h - lo[i])) || 1),
      from = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2],
      h2x = (c) =>
        "#" +
        c
          .map((v) =>
            Math.round(v * 255)
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
      parts = glbGroups(T),
      g = newG();
    return parts.map(({ v, m }) => {
      const [a, b] = box(v),
        id = addMesh(v),
        r = Math.max(...b.map((q, i) => q - a[i])) / 2 || 1,
        o = O(
          "mesh",
          a.map((q, i) => ((q + b[i]) / 2 - from[i]) * k),
          MESH[id].dim.map((d) => d * r * k),
          {
            tex: "plain",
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
      return parts.length > 1 ? Object.assign(o, { g, gn: name }) : o;
    });
  } catch (e) {
    throw e instanceof TypeError ||
      e instanceof RangeError ||
      e instanceof SyntaxError
      ? Error("The GLB file is damaged or not complete.")
      : e;
  }
}
