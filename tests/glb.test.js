"use strict";
// Checks the GLB import with a small model made here: two colors, one part
// moved and mirrored by its node. Run with: node tests/glb.test.js
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const src = ["utils", "wasm", "rust", "library", "scenes", "mesh", "comp", "glb", "pose"]
  .map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8"))
  .join("\n");
const { glbAnims, glbPose, readGLB, glbTriangles, glbGroups, glbCorners, openGLB, addMesh, MESH, readOBJ, readMTL, partsOf, newPose, rotOf, pictures } = new Function(
  src + "\nconst newG = () => 1; return { glbAnims, glbPose, readGLB, glbTriangles, glbGroups, glbCorners, openGLB, addMesh, MESH, readOBJ, readMTL, partsOf, newPose, rotOf, pictures: (f) => (pixelsOf = f) };",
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
  // two materials with the same picture, where only the first one has holes
  pictures(async (url) => ({ width: 1, height: 1, data: Uint8ClampedArray.from(url == "holes" ? [0, 0, 0, 255] : [9, 9, 9, 255]) }));
  const old = URL.createObjectURL;
  URL.createObjectURL = (f) => f.name;
  const two = await readMTL(
    [{ name: "a.mtl", text: async () => "newmtl leaf\nmap_Kd wood\nmap_d holes\nnewmtl plank\nmap_Kd wood\n" }, { name: "wood" }, { name: "holes" }],
    [],
  );
  URL.createObjectURL = old;
  assert.equal(two.get("leaf").skin.im.data[3], 0, "no holes");
  assert.equal(two.get("plank").skin.im.data[3], 255, "holes from another material");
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
  // poses: a triangle on a bone, moved by animations of every kind, and a shape key
  {
    const data = [],
      views = [],
      accessors = [],
      add = (type, count, v, more) => {
        views.push({ buffer: 0, byteOffset: data.length * 4, byteLength: v.length * 4 });
        data.push(...v);
        return accessors.push({ bufferView: views.length - 1, componentType: 5126, type, count, ...more }) - 1;
      },
      half = Math.SQRT1_2,
      place = add("VEC3", 3, tri),
      joints = add("VEC4", 3, Array(12).fill(0)),
      weights = add("VEC4", 3, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
      time = add("SCALAR", 2, [1, 3]),
      // from no turn to a quarter turn left around z, written the long way around
      turn = add("VEC4", 2, [0, 0, 0, 1, 0, 0, -half, -half]),
      step = add("VEC3", 2, [0, 0, 0, 4, 0, 0]),
      cubic = add("VEC3", 6, [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0]),
      keyed = add("SCALAR", 2, [0, 1]),
      // a shape key that only moves point 1, stored as the numbers that differ
      where = add("SCALAR", 1, [1]),
      moved = add("VEC3", 1, [0, 0, 5]);
    accessors.push({
      componentType: 5126, type: "VEC3", count: 3,
      sparse: { count: 1, indices: { bufferView: where, componentType: 5126 }, values: { bufferView: moved } },
    });
    const anim = (node, path, output, interpolation, name) => ({
        name, channels: [{ sampler: 0, target: { node, path } }], samplers: [{ input: time, output, interpolation }],
      }),
      rig = {
        nodes: [{ mesh: 0, skin: 0 }, {}],
        skins: [{ joints: [1] }],
        meshes: [{ primitives: [{ attributes: { POSITION: place, JOINTS_0: joints, WEIGHTS_0: weights }, targets: [{ POSITION: accessors.length - 1 }] }] }],
        accessors, bufferViews: views, buffers: [{ byteLength: data.length * 4 }],
        animations: [
          anim(1, "rotation", turn, "LINEAR", "Turn"), anim(1, "translation", step, "STEP"), anim(1, "translation", cubic, "CUBICSPLINE"),
          anim(0, "weights", keyed), anim(1, "rotation", 99), anim(7, "scale", step),
        ],
      },
      buf = glb(rig, data),
      G = openGLB(buf),
      anims = glbAnims(G),
      // point 1 of the triangle at time t; it starts at 1, 0, 0. z is flipped
      spot = (i, t) => {
        const [pos] = glbCorners(glbTriangles(i == null ? G : glbPose(G, anims[i], t), {}).R);
        return pos.slice(6, 9);
      },
      same = (a, b) => a.forEach((v, k) => near(Math.fround(v), Math.fround(b[k])));
    assert.deepEqual(anims.map((a) => a.name), ["Turn", "Animation 2", "Animation 3", "Animation 4"], "damaged ones are left out");
    assert.deepEqual([anims[0].from, anims[0].to], [1, 3]);
    same(spot(null), [1, 0, 0]);
    same(spot(0, 0), [1, 0, 0]);
    same(spot(0, 2), [half, half, 0]);
    same(spot(0, 1 + 2 / 3), [Math.cos(Math.PI / 6), 0.5, 0]);
    same(spot(0, 9), [0, 1, 0]);
    same(spot(1, 2.9), [1, 0, 0]);
    same(spot(1, 3), [5, 0, 0]);
    same(spot(2, 2), [2, 0.25, 0]);
    same(spot(3, 2), [1, 0, -2.5]);
    same(spot(null), [1, 0, 0]); // the model itself is not changed
    // the choice is used, cancelling adds nothing, and models that do not move do not ask
    const [o] = await readGLB(buf, "x", async (G, im, a) => glbTriangles(glbPose(G, a[3], 3), im));
    assert(o.s[2] > 1, "the pose is not used");
    assert.equal(await readGLB(buf, "x", async () => null), null);
    assert.equal((await readGLB(glb(model, tri), "x", assert.fail)).length, 2);
  }
  // another pose: a big red piece that stays, and a small blue one that has moved
  {
    const mats = new Map(Object.entries({ red: [1, 0, 0, 0, 0, 0.5, 0], blue: [0, 0, 1, 0, 0, 0.5, 0] }).map(([k, s]) => [k, { s, skin: null }])),
      points = (y) => [[0, 0, 0], [4, 0, 0], [0, 4, 1], [0, y, 0], [1, y, 0], [0, y + 1, 1]].map((p) => `v ${p.join(" ")}\n`).join(""),
      T = (y) => ({ ...readOBJ(points(y) + "usemtl red\nf 1 2 3\nusemtl blue\nf 4 5 6", mats), pose: { a: 0, at: y / 8 } }),
      old = partsOf(T(0), "x"),
      { k, from } = old[0].glb,
      blue = (a) => a.find((o) => o.glb.c[2] == 1),
      red = (a) => a.find((o) => o.glb.c[0] == 1);
    for (const o of old) o.glb.f = "n1";
    // the user has moved it, made it twice as large, turned it and painted the blue piece
    const R = rotOf({ rx: 10, ry: 90, rz: 20 }),
      put = (p) => [5, 1, 2].map((v, i) => v + 2 * (R[i * 3] * p[0] + R[i * 3 + 1] * p[1] + R[i * 3 + 2] * p[2])),
      moved = old.map((o) => ({ ...o, p: put(o.p), s: o.s.map((v) => v * 2), rx: 10, ry: 90, rz: 20, light: o == blue(old) ? 2 : 0 })),
      // the model gets larger, but not smaller on the screen
      next = partsOf(T(8), "x", { k, from }),
      now = newPose(moved, next);
    assert.equal(now.length, 2);
    for (const pick of [red, blue]) {
      const a = pick(now),
        b = pick(next);
      put(b.p).forEach((v, i) => assert(Math.abs(v - a.p[i]) < 1e-9, "place"));
      b.s.forEach((v, i) => assert(Math.abs(v * 2 - a.s[i]) < 1e-9, "size"));
      assert.deepEqual([a.rx, a.ry, a.rz, a.mesh, a.glb.f, a.g], [10, 90, 20, b.mesh, "n1", old[0].g]);
    }
    assert.deepEqual([red(now).light, blue(now).light], [0, 2]);
    assert(Math.abs(red(next).s[0] - red(old).s[0]) < 1e-9, "the size changes with the pose");
    assert.equal(blue(now).glb.at, 1);
    // and back again
    const back = newPose(now, partsOf(T(0), "x", { k, from }));
    back.forEach((o, i) => o.p.forEach((v, j) => assert(Math.abs(v - moved[i].p[j]) < 1e-9, "back")));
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
    const [pos, uv] = glbCorners(P.R);
    for (let i = 0; i < 3; i++) {
      assert.equal(uv[i * 2], pos[i * 3]);
      assert.equal(uv[i * 2 + 1], 1 - pos[i * 3 + 1]);
    }
    assert.deepEqual(glbGroups(P).map((g) => [g.skin?.key, g.v.length]), [["p", 9], [undefined, 9]], "a face without texture points");
    for (const k of [1, 255]) {
      const c = readOBJ([1, 2, 3].map((x) => `v ${x} ${x % 2} 0 0 ${k} 0\n`).join("") + "f 1 2 3");
      assert.deepEqual(glbGroups(c)[0].m.slice(0, 3), [0, 1, 0]);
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
