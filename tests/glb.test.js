"use strict";
// Checks the GLB import with a small model made here: two colors, one part
// moved and mirrored by its node. Run with: node tests/glb.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const src = ["utils", "worlds", "objects", "scenes", "mesh", "glb"]
  .map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8"))
  .join("\n");
const { readGLB, glbTriangles, glbGroups, openGLB, addMesh, MESH, readOBJ, readMTL, partsOf } = new Function(
  src + "\nconst newG = () => 1; return { readGLB, glbTriangles, glbGroups, openGLB, addMesh, MESH, readOBJ, readMTL, partsOf };",
)();
// a stand-in for the browser's own; the pictures are never read here
global.Image = class {};

function glb(json, floats) {
  const chunk = (b, type, fill) => {
      const n = (b.length + 3) & ~3,
        out = Buffer.alloc(8 + n, fill);
      out.writeUInt32LE(n, 0);
      out.writeUInt32LE(type, 4);
      b.copy(out, 8);
      return out;
    },
    body = Buffer.concat([
      chunk(Buffer.from(JSON.stringify(json)), 0x4e4f534a, " "),
      chunk(Buffer.from(new Float32Array(floats).buffer), 0x004e4942, 0),
    ]),
    top = Buffer.alloc(12);
  top.writeUInt32LE(0x46546c67, 0);
  top.writeUInt32LE(2, 4);
  top.writeUInt32LE(12 + body.length, 8);
  return new Uint8Array(Buffer.concat([top, body])).buffer;
}
const mesh = (material) => ({
    primitives: [{ attributes: { POSITION: 0 }, material }],
  }),
  paint = (c, more) => ({
    pbrMetallicRoughness: { baseColorFactor: c, metallicFactor: 0 },
    ...more,
  }),
  model = {
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { mesh: 0 },
      { mesh: 1, translation: [3, 0, 0], scale: [-1, 1, 1] },
    ],
    meshes: [mesh(0), mesh(1)],
    materials: [
      paint([1, 0, 0, 1]),
      paint([0, 0, 1, 0.4], { alphaMode: "BLEND" }),
    ],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
  },
  tri = [0, 0, 0, 1, 0, 0, 0, 1, 0];

(async () => {
  const [a, b] = (await readGLB(glb(model, tri), "x")).sort(
    (p, q) => p.p[0] - q.p[0],
  );
  const near = (x, y) => assert(Math.abs(x - y) < 1e-6, `${x} is not ${y}`);
  assert.equal(a.mat.a, "#ff0000");
  assert.equal(b.mat.a, "#0000ff");
  assert.equal(b.mat.glass, 0.6);
  assert.equal(a.gn, "x");
  // 3 units wide becomes 2.4, so everything is scaled by 0.8
  near(a.p[0], -0.8);
  near(b.p[0], 0.8);
  near(a.p[1], 0.4);
  near(a.s[0], 0.4);
  assert.equal(a.mat.glow, 0);
  // a dark lamp that shines orange, and one whose glow texture cannot be read
  const glowing = (more) => ({
    ...model,
    materials: [
      paint([0, 0, 0, 1], { emissiveFactor: [1, 0.2, 0], ...more }),
      model.materials[1],
    ],
  });
  const lampOf = async (more) =>
    (await readGLB(glb(glowing(more), tri), "x")).find((o) => o.mat.a != "#0000ff").mat;
  const lamp = await lampOf();
  assert.equal(lamp.glow, 1);
  assert.equal(lamp.a, "#ff7c00");
  const strength = (v) => ({
    extensions: { KHR_materials_emissive_strength: { emissiveStrength: v } },
  });
  assert.equal((await lampOf(strength(5))).a, "#ff7c00");
  assert.equal((await lampOf(strength(0.2))).glow, 0.48);
  const lost = {
    textures: [{ source: 0 }],
    images: [{ uri: "https://example.com/x.png" }],
  };
  const dark = await readGLB(
    glb({ ...glowing({ emissiveTexture: { index: 0 } }), ...lost }, tri),
    "x",
  );
  assert(dark.every((o) => o.mat.glow == 0));
  // textures: triangles keep their places in the picture, in the order of the corners
  {
    const pic = (...alpha) => ({
        width: 2,
        height: 2,
        data: Uint8ClampedArray.from(alpha.flatMap((a) => [200, 100, 50, a])),
      }),
      textured = (more) => ({
        ...model,
        meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }, mesh(1)],
        materials: [
          { pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 }, ...more },
          model.materials[1],
        ],
        accessors: [...model.accessors, { bufferView: 1, componentType: 5126, count: 3, type: "VEC2" }],
        bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 24 }],
        buffers: [{ byteLength: 60 }],
      }),
      parts = (more, im) =>
        glbGroups(glbTriangles(openGLB(glb(textured(more), [...tri, 0, 0, 1, 0, 0, 1])), { 0: im }));
    const [p, ...rest] = parts({}, pic(255, 255, 255, 255)).filter((g) => g.skin);
    assert.equal(rest.length, 0);
    // u goes with x and v with y in this model, so each corner can be checked
    for (let i = 0; i < 3; i++) {
      near(p.uv[i * 2], p.v[i * 3]);
      near(p.uv[i * 2 + 1], p.v[i * 3 + 1]);
    }
    p.m.slice(0, 3).forEach((v) => near(v, 1)); // not tinted
    assert.equal(p.skin.limit, 0);
    const skin = (more, im) => parts(more, im).find((g) => g.skin).skin;
    assert.equal(skin({ alphaMode: "MASK", alphaCutoff: 0.3 }, pic(0, 255, 255, 255)).limit, 0.3);
    assert.equal(skin({ alphaMode: "BLEND" }, pic(0, 255, 255, 255)).limit, 0.5, "holes");
    assert.equal(skin({ alphaMode: "BLEND" }, pic(128, 128, 128, 128)).limit, 0, "tinted glass");
    // a picture that repeats: whole steps are taken away, the rest is kept
    const uv = [5.25, -3, 6.5, -2.5, 5.25, -2],
      M = MESH[addMesh(tri, uv, "data:image/png;base64,")];
    M.uv.forEach((v, i) => assert(Math.abs(v - (uv[i] - (i % 2 ? -3 : 5))) < 1e-4, "repeat"));
  }
  // OBJ: materials, colors on the points, and marble if there are none
  {
    const file = (name, text) => ({ name, text: async () => text }),
      box = "v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\n",
      lost = [],
      mats = await readMTL(
        [
          file("a.MTL", "newmtl my red\r\nKd 1 0 0\nd 0.5\nNs 250\nnewmtl lamp\nKd 0 0 0\nKe 0 2 1\n"),
          file("b.mtl", "newmtl pic\nKd 0 0 0\nmap_Kd -s 1 1 1 -bm 0.5 C:\\tex\\my wood.png\n"),
        ],
        lost,
      );
    assert.deepEqual(lost, ["my wood.png"]);
    assert.deepEqual(mats.get("my red").s.map((v) => +v.toFixed(3)), [1, 0, 0, 0.025, 0.5, 0.5, 0]);
    assert.deepEqual(mats.get("lamp").s.slice(0, 3), [0, 1, 0.5]);
    assert.equal(mats.get("lamp").s[6], 1);
    const T = readOBJ(box + "usemtl my red\nf 1 2 3\nusemtl lamp\nf -3 -2 -1\nusemtl other\nf 1 2 3\n", mats),
      o = partsOf(T, "x");
    assert.equal(T.plain, false);
    assert.deepEqual(o.map((q) => q.mat.a).sort(), ["#00ff80", "#cccccc", "#ff0000"]);
    assert.equal(readOBJ(box + "usemtl my red\nf 1 2 3\n").plain, true);
    // the picture is counted from the top, and the corners stay together
    const im = { width: 1, height: 1, data: new Uint8ClampedArray(4) },
      P = readOBJ(box + "usemtl p\nf 1/1 2/2 3/3\nf 1 2 3\n", new Map([["p", { s: [1, 1, 1, 0, 0, 0, 0], skin: { key: "p", im } }]]));
    for (let i = 0; i < 3; i++) {
      assert.equal(P.uv[i * 2], P.pos[i * 3]);
      assert.equal(P.uv[i * 2 + 1], 1 - P.pos[i * 3 + 1]);
    }
    assert.equal(P.surf[1].skin, null, "a face without texture points");
    for (const k of [1, 255]) {
      const c = readOBJ([1, 2, 3].map((x) => `v ${x} ${x % 2} 0 0 ${k} 0\n`).join("") + "f 1 2 3");
      assert.deepEqual(c.surf[0].s.slice(0, 3), [0, 1, 0]);
      assert.equal(c.plain, false);
    }
    assert.throws(() => readOBJ("v 0 0 0\nf 1 2 3"), /do not exist/);
  }
  await assert.rejects(readGLB(new ArrayBuffer(40), "x"), /not a GLB/);
  await assert.rejects(readGLB(glb(model, tri.slice(3)), "x"), /damaged/);
  const packed = {
    ...model,
    extensionsRequired: ["KHR_draco_mesh_compression"],
  };
  await assert.rejects(readGLB(glb(packed, tri), "x"), /compressed/);
  console.log("GLB import is OK.");
})();
