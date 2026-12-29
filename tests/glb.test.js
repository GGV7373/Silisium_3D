"use strict";
// Checks the GLB import with a small model made here: two colors, one part
// moved and mirrored by its node. Run with: node tests/glb.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const src = ["utils", "worlds", "objects", "scenes", "mesh", "glb"]
  .map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8"))
  .join("\n");
const readGLB = new Function(src + "\nconst newG = () => 1; return readGLB;")();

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
  await assert.rejects(readGLB(new ArrayBuffer(40), "x"), /not a GLB/);
  await assert.rejects(readGLB(glb(model, tri.slice(3)), "x"), /damaged/);
  const packed = {
    ...model,
    extensionsRequired: ["KHR_draco_mesh_compression"],
  };
  await assert.rejects(readGLB(glb(packed, tri), "x"), /compressed/);
  console.log("GLB import is OK.");
})();
