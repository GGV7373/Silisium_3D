"use strict";
// ---------- GLB models with colors ----------
// Triangles with the same texture become one part, and so do triangles without one
// that have similar colors. Each part is an ordinary "mesh" shape with its own
// material, so render, preview and saving just work.
// ponytail: only the color and glow textures are drawn. Shine is one value per
// part, and textures that should not repeat, or are turned, do not follow that.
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
  return { J, bin, kept: new Map() };
}

// `count` times N numbers from one place in the file, as a flat array
function glbRead({ J, bin }, view, offset, kind, count, N, normalized) {
  const [size, get, max] = {
      5120: [1, "getInt8", 127],
      5121: [1, "getUint8", 255],
      5122: [2, "getInt16", 32767],
      5123: [2, "getUint16", 65535],
      5125: [4, "getUint32", 4294967295],
      5126: [4, "getFloat32", 1],
    }[kind],
    v = J.bufferViews[view];
  if (J.buffers[v.buffer].uri)
    throw Error("This GLB needs extra files. Export it as one single file.");
  const start = (v.byteOffset || 0) + (offset || 0),
    step = v.byteStride || N * size;
  if (start + (count - 1) * step + N * size > bin.byteLength)
    throw RangeError();
  const out = new Float64Array(count * N);
  for (let k = 0; k < count; k++)
    for (let c = 0; c < N; c++) {
      const n = bin[get](start + k * step + c * size, true);
      out[k * N + c] = normalized ? Math.max(n / max, -1) : n;
    }
  return out;
}
// Numbers of one accessor as a flat array. They are kept for the next pose, so do not
// change them.
function glbNumbers(G, i) {
  if (G.kept.has(i)) return G.kept.get(i);
  const a = G.J.accessors[i],
    N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
    out =
      a.bufferView == null
        ? new Float64Array(a.count * N)
        : glbRead(G, a.bufferView, a.byteOffset, a.componentType, a.count, N, a.normalized);
  // a few numbers that differ from the rest, common in shape keys
  if (a.sparse) {
    const { count, indices: q, values: v } = a.sparse,
      at = glbRead(G, q.bufferView, q.byteOffset, q.componentType, count, 1),
      to = glbRead(G, v.bufferView, v.byteOffset, a.componentType, count, N, a.normalized);
    at.forEach((p, k) => out.set(to.subarray(k * N, k * N + N), p * N));
  } else if (a.bufferView == null)
    throw Error("This GLB stores its shape in a way that is not supported.");
  G.kept.set(i, out);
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

// ---------- poses ----------
// The value of an animated setting at time t
function glbMoment(G, { input, output, interpolation }, t, turn) {
  const T = glbNumbers(G, input),
    V = glbNumbers(G, output),
    cubic = interpolation == "CUBICSPLINE",
    per = cubic ? 3 : 1, // cubic ones have a speed before and after each value
    N = V.length / T.length / per,
    get = (k, part) => Array.from(V.subarray((k * per + part) * N, (k * per + part + 1) * N)),
    val = (k) => get(k, cubic ? 1 : 0),
    end = T.length - 1;
  if (!(N >= 1) || N % 1) throw RangeError();
  if (t <= T[0]) return val(0);
  if (t >= T[end]) return val(end);
  let i = 0;
  while (t >= T[i + 1]) i++;
  if (interpolation == "STEP") return val(i);
  const d = T[i + 1] - T[i],
    u = (t - T[i]) / d,
    a = val(i),
    b = val(i + 1);
  let out;
  if (cubic) {
    const v = get(i, 2),
      w = get(i + 1, 0),
      m = u * u * (3 - 2 * u);
    out = a.map(
      (p, k) =>
        p * (1 - m) + b[k] * m + d * u * (1 - u) * (v[k] * (1 - u) - w[k] * u),
    );
  } else {
    let p = 1 - u,
      q = u;
    if (turn) {
      // along the shortest way around, at an even speed
      const dot = a.reduce((s, v, k) => s + v * b[k], 0),
        g = Math.acos(Math.min(Math.abs(dot), 1));
      if (g > 1e-4) {
        p = Si(g * (1 - u)) / Si(g);
        q = Si(g * u) / Si(g);
      }
      if (dot < 0) q = -q;
    }
    out = a.map((v, k) => v * p + b[k] * q);
  }
  const l = turn ? Math.hypot(...out) || 1 : 1;
  return out.map((v) => v / l);
}
const GLB_MOVES = ["translation", "rotation", "scale", "weights"];
// model G as it is at time t of an animation
function glbPose(G, { channels }, t) {
  const nodes = G.J.nodes.map((n) => ({ ...n }));
  for (const { s, node, path } of channels)
    nodes[node][path] = glbMoment(G, s, t, path == "rotation");
  return { ...G, J: { ...G.J, nodes } };
}
// the animations in the file, without those that cannot be read
function glbAnims(G) {
  return (G.J.animations || []).flatMap((a, i) => {
    try {
      const channels = a.channels
          .filter((c) => G.J.nodes[c.target.node] && GLB_MOVES.includes(c.target.path))
          .map((c) => ({ s: a.samplers[c.sampler], node: c.target.node, path: c.target.path })),
        times = channels.map((c) => glbNumbers(G, c.s.input)),
        q = {
          name: String(a.name || "Animation " + (i + 1)).slice(0, 60),
          channels,
          from: Math.min(...times.map((T) => T[0])),
          to: Math.max(...times.map((T) => T.at(-1))),
        };
      if (!channels.length || !Number.isFinite(q.to - q.from)) return [];
      glbPose(G, q, q.from);
      return [q];
    } catch {
      return [];
    }
  });
}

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
    const px = await pixelsOf(url);
    if (px) out[i] = px;
  }
  return out;
}

// all triangles: corner positions, places in the texture, and one surface each, as
// { s: [red, green, blue, reflection, transparency, gloss, glow], skin }
function glbTriangles(G, images) {
  const { J } = G,
    pos = [],
    uv = [],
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
    // how much of each shape key, such as a smile
    const keys = node.weights || J.meshes[node.mesh].weights || [];
    for (const p of J.meshes[node.mesh].primitives) {
      const mode = p.mode ?? 4;
      if (mode < 4 || p.attributes.POSITION == null) continue;
      const at = (n) =>
          p.attributes[n] == null ? null : glbNumbers(G, p.attributes[n]),
        P = at("POSITION").slice(),
        joints = bones && at("JOINTS_0"),
        weights = joints && at("WEIGHTS_0"),
        colors = at("COLOR_0"),
        cn = colors && colors.length / (P.length / 3),
        ids = p.indices == null ? null : glbNumbers(G, p.indices),
        count = ids ? ids.length : P.length / 3,
        id = (k) => (ids ? ids[k] : k),
        paint = glbPaint(J, p, at, images);
      (p.targets || []).forEach((q, k) => {
        if (keys[k] && q.POSITION != null)
          glbNumbers(G, q.POSITION).forEach((v, i) => (P[i] += v * keys[k]));
      });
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
        for (const v of flip ? [a, b, c] : [a, c, b]) {
          pos.push(V[v * 3], V[v * 3 + 1], V[v * 3 + 2]);
          uv.push(...(s.skin ? s.skin.at(v) : [0, 0]));
        }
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
  return { pos, uv, surf };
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
        [ox, oy] = tf?.offset || [0, 0],
        place = (q) => [uv[q * 2] * sx + ox, uv[q * 2 + 1] * sy + oy];
      // the color of triangle f at the spot w
      const read = (f, w) => {
        let u = 0,
          v = 0;
        f.forEach((q, k) => {
          const [a, b] = place(q);
          u += a * w[k];
          v += b * w[k];
        });
        const x = Math.min(im.width - 1, (u - Math.floor(u)) * im.width) | 0,
          y = Math.min(im.height - 1, (v - Math.floor(v)) * im.height) | 0,
          k = (y * im.width + x) * 4;
        return im.data.subarray(k, k + 4);
      };
      return Object.assign(read, { at: place, im, key: ref.index });
    },
    color = sampler(old ? old.diffuseTexture : pbr.baseColorTexture),
    mr = old ? null : sampler(pbr.metallicRoughnessTexture),
    glowTex = sampler(m.emissiveTexture),
    power = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
    // without its texture there is no telling which parts should glow
    shine = (m.emissiveTexture && !glowTex ? [0, 0, 0] : m.emissiveFactor || [0, 0, 0])
      .map((v) => v * power),
    // Leaves and fences have holes in their texture. Many programs call that see-through,
    // so then it only counts as holes if there is little in between clear and solid.
    limit = m.alphaMode == "MASK" ? (m.alphaCutoff ?? 0.5) : 0.5,
    holes =
      !!color && (m.alphaMode == "MASK" || (m.alphaMode == "BLEND" && hasHoles(color.im.data))),
    skin = (t, cut) =>
      t && { key: t.key + (cut ? " cut " + limit : ""), at: t.at, im: t.im, limit: cut ? limit : 0 },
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
    if (color && !holes) c[3] *= mean(color, f)[3];
    if (m.alphaMode == "MASK" && c[3] < (m.alphaCutoff ?? 0.5)) return null;
    if (m.alphaMode == "BLEND" && c[3] < 0.02) return null;
    const q = mr?.(f, SPOTS[0]),
      me = metal * (q ? q[2] / 255 : 1),
      smooth = 1 - cl(rough * (q ? q[1] / 255 : 1), 0, 1),
      t = glowTex && Math.max(...shine) > 0 ? mean(glowTex, f) : [1, 1, 1],
      e = shine.map((v, k) => v * t[k]),
      top = Math.max(...e),
      // a shape has one color, so it turns into the glow color as the glow grows
      glow = top > 0 ? cl(toSRGB(top), 0, 1) : 0,
      // things that glow strongly show the texture of the glow instead
      lit = glow >= 0.5 && !holes,
      use = lit ? skin(glowTex) : skin(color, holes),
      most = Math.max(...shine);
    // a glow without a texture on top of a color texture
    if (color && !use) {
      const t = mean(color, f);
      for (let k = 0; k < 3; k++) c[k] *= t[k];
    }
    const s = [
      ...c.slice(0, 3).map((v, k) => {
        if (lit && use) return toSRGB(shine[k] / most);
        const s = cl(toSRGB(Math.max(v, 0)), 0, 1);
        // a texture already has its color
        return glow && !use ? s + (toSRGB(e[k] / top) - s) * glow : s;
      }),
      (0.05 + 0.8 * me) * smooth,
      Math.min(0.9, Math.max(through, m.alphaMode == "BLEND" ? 1 - c[3] : 0)),
      smooth,
      glow,
    ];
    return { s, skin: use };
  };
}
// true if a texture is nearly everywhere either clear or solid, and somewhere clear
function hasHoles(d) {
  let clear = 0,
    half = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 26) clear++;
    else if (d[i] < 230) half++;
  }
  return clear > 0 && half < d.length / 4 / 10;
}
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
// where in a triangle the texture is read: the middle, and toward each corner
const SPOTS = [
  [1 / 3, 1 / 3, 1 / 3],
  [2 / 3, 1 / 6, 1 / 6],
  [1 / 6, 2 / 3, 1 / 6],
  [1 / 6, 1 / 6, 2 / 3],
];

// Sort triangles into parts with similar surfaces: at most GLB_PARTS, or one for each
// texture if there are more of those.
function glbGroups({ pos, uv, surf }) {
  const cells = new Map(),
    limit = Math.max(GLB_PARTS, new Set(surf.map((q) => q.skin?.key)).size);
  surf.forEach(({ s, skin }, t) => {
    const k = s.map((v) => Math.round(v * 24)).join() + "|" + skin?.key,
      p = pos.slice(t * 9, t * 9 + 9),
      [ax, ay, az, bx, by, bz] = [3, 4, 5, 6, 7, 8].map((i) => p[i] - p[i % 3]),
      area = Math.hypot(
        ay * bz - az * by,
        az * bx - ax * bz,
        ax * by - ay * bx,
      );
    let c = cells.get(k);
    if (!c)
      cells.set(k, (c = { skin, area: 1e-12, sum: s.map((v) => v * 1e-12), t: [] }));
    c.area += area;
    s.forEach((v, i) => (c.sum[i] += v * area));
    c.t.push(t);
  });
  const all = [...cells.values()].sort((a, b) => b.area - a.area);
  for (const c of all) c.m = c.sum.map((v) => v / c.area);
  const far = (a, b) =>
    a.skin?.key != b.skin?.key
      ? 1e9
      : Math.hypot(...a.m.map((v, i) => (v - b.m[i]) * (i == 5 ? 0.3 : 1)));
  let mid;
  for (let min = 0.05; ; min *= 1.3) {
    mid = [];
    for (const c of all) {
      if (mid.every((q) => far(q, c) > min)) mid.push(c);
      if (mid.length > limit) break;
    }
    if (mid.length <= limit) break;
  }
  const out = mid.map((c) => ({
    m: c.m,
    skin: c.skin,
    area: 0,
    sum: c.m.map(() => 0),
    v: [],
    uv: [],
  }));
  for (const c of all) {
    const g = out.reduce((a, b) => (far(b, c) < far(a, c) ? b : a));
    g.area += c.area;
    c.sum.forEach((v, i) => (g.sum[i] += v));
    for (const t of c.t) {
      for (let i = 0; i < 9; i++) g.v.push(pos[t * 9 + i]);
      if (g.skin) for (let i = 0; i < 6; i++) g.uv.push(uv[t * 6 + i]);
    }
  }
  return out.map((g) => ({ ...g, m: g.sum.map((v) => v / g.area) }));
}

// The triangles as shapes, one for each part, 2.4 units across and standing on the floor
function partsOf(T, name, fit) {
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
    parts = glbGroups(T),
    g = newG(),
    urls = {};
  for (const { skin: s } of parts) if (s) urls[s.key] = s;
  // every worker gets a copy of the pixels, so many textures must be smaller
  const size = Object.keys(urls).length > 3 ? 512 : 1024;
  for (const k in urls) urls[k] = skinURL(urls[k], size);
  return parts.map(({ v, uv, m, skin }) => {
    const [a, b] = box(v),
      id = skin ? addMesh(v, uv, urls[skin.key]) : addMesh(v),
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
    if (!T.surf.length) throw Error("No faces found in the file.");
    return partsOf(T, name, fit);
  } catch (e) {
    throw e instanceof TypeError ||
      e instanceof RangeError ||
      e instanceof SyntaxError
      ? Error("The GLB file is damaged or not complete.")
      : e;
  }
}
