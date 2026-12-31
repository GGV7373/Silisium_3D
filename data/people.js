"use strict";
// Makes models/people/body.js, the bodies of people, from MakeHuman (https://github.com/makehumancommunity/makehuman).
// Its models are free for everybody to use (CC0). Run with: node data/people.js <folder of makehuman>
const fs = require("fs"),
  path = require("path"),
  dir = path.join(process.argv[2], "makehuman/data"),
  read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
// ---------- the model ----------
const V = [],
  G = {};
let g = "";
for (const l of read("3dobjs/base.obj").split("\n")) {
  const q = l.trim().split(/\s+/);
  if (q[0] == "v") V.push(...q.slice(1, 4).map(Number));
  else if (q[0] == "g") G[(g = q[1])] ??= [];
  else if (q[0] == "f") G[g].push(q.slice(1).map((s) => parseInt(s) - 1));
}
// how far each shape moves the points
function target(out, f, k) {
  for (const l of read("targets/macrodetails/" + f + ".target").split("\n")) {
    if (!l || l[0] == "#") continue;
    const [i, ...d] = l.trim().split(/\s+/).map(Number);
    d.forEach((v, c) => (out[i * 3 + c] += v * k));
  }
}
const SEX = { m: "male", f: "female" },
  shape = (s, age, weight = "average") => {
    const out = Float64Array.from(V);
    for (const r of ["african", "asian", "caucasian"]) target(out, `${r}-${SEX[s]}-${age}`, 1 / 3);
    target(out, `universal-${SEX[s]}-${age}-averagemuscle-${weight}weight`, 1);
    return out;
  },
  shapes = {};
for (const s of ["m", "f"]) {
  for (const a of ["baby", "child", "young", "old"]) shapes[s + a] = shape(s, a);
  for (const a of ["child", "young"]) for (const w of ["min", "max"]) shapes[s + a + w] = shape(s, a, w);
}
const REF = shapes.myoung.map((v, i) => (v + shapes.fyoung[i]) / 2);
// ---------- which piece moves each point ----------
const PIECES = ["hips", "chest", "neck", "head", ...["l", "r"].flatMap((d) => ["arm", "fore", "hand", "thigh", "shin", "foot"].map((k) => k + "." + d))],
  W = Array.from({ length: V.length / 3 }, () => ({}));
for (const [bone, a] of Object.entries(JSON.parse(read("rigs/default_weights.mhw")).weights)) {
  const d = bone.endsWith(".L") ? ".l" : ".r",
    is = (r) => r.test(bone),
    to = is(/^spine04/)
      ? { hips: 0.4, chest: 0.6 }
      : is(/^(root|pelvis|spine05)/)
        ? { hips: 1 }
        : is(/^(spine|clavicle|shoulder|breast)/)
          ? { chest: 1 }
          : is(/^neck/)
            ? { neck: 1 }
            : { [is(/^upperarm/) ? "arm" + d : is(/^lowerarm/) ? "fore" + d : is(/^(wrist|metacarpal|finger)/) ? "hand" + d : is(/^upperleg/) ? "thigh" + d : is(/^lowerleg/) ? "shin" + d : is(/^(foot|toe)/) ? "foot" + d : "head"]: 1 };
  for (const [i, w] of a) for (const k in to) W[i][k] = (W[i][k] || 0) + w * to[k];
}
// ---------- what is kept ----------
const joint = (n) => [...new Set(G[n].flat())],
  mean = (P, a) => [0, 1, 2].map((c) => a.reduce((s, i) => s + P[i * 3 + c], 0) / a.length),
  sum = (i, r) => Object.entries(W[i]).reduce((s, [k, w]) => s + (r.test(k) ? w : 0), 0),
  hip = mean(REF, joint("joint-l-upper-leg")),
  knee = mean(REF, joint("joint-l-knee"));
// The body under the suit that everybody wears is left out, so it is not in the program at all
const skin = G.body.filter((f) =>
  f.every((i) => {
    const y = REF[i * 3 + 1];
    if (sum(i, /^(arm|fore|hand)/) > 0.1) return true;
    if (sum(i, /^(thigh|shin|foot)/) > 0.5) return (hip[1] - y) / (hip[1] - knee[1]) > 0.16;
    return y > 4.75;
  }),
);
const parts = {
    skin,
    tights: G["helper-tights"],
    skirt: G["helper-skirt"],
    hair: G["helper-hair"],
    lash: ["l", "r"].flatMap((d) => [1, 2].flatMap((n) => G[`helper-${d}-eyelashes-${n}`])),
  },
  ids = [...new Set(Object.values(parts).flat(2))].sort((a, b) => a - b),
  no = new Map(ids.map((v, i) => [v, i])),
  J = { waist: "joint-spine-4", neck: "joint-neck", head: "joint-head" };
for (const d of ["l", "r"]) for (const [k, n] of Object.entries({ arm: "shoulder", fore: "elbow", hand: "hand", thigh: "upper-leg", shin: "knee", foot: "ankle" })) J[k + "." + d] = `joint-${d}-${n}`;
for (const d of ["l", "r"]) J["eye." + d] = `helper-${d}-eye`;
// ---------- hands that close ----------
// REF with every finger bent, from 0 for the straight hands of the model to 1 for a fist
function closed(t) {
  const out = Float64Array.from(REF),
    minus = (a, b) => a.map((v, i) => v - b[i]),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
    unit = (a) => a.map((v) => v / Math.hypot(...a)),
    // p turned by angle a around the line through o along k
    spin = (p, o, k, a) => {
      const v = minus(p, o),
        c = cross(k, v);
      return v.map((x, i) => o[i] + x * Math.cos(a) + c[i] * Math.sin(a) + k[i] * dot(k, v) * (1 - Math.cos(a)));
    };
  const weights = JSON.parse(read("rigs/default_weights.mhw")).weights;
  for (const d of ["l", "r"]) {
    const at = (f, n) => mean(REF, joint(`joint-${d}-finger-${f}-${n}`)),
      along = unit(minus(at(3, 2), at(3, 1)));
    let palm = unit(cross(along, minus(at(5, 1), at(2, 1))));
    // the thumb is on the side of the palm
    if (dot(palm, minus(at(1, 4), at(2, 1))) < 0) palm = palm.map((v) => -v);
    for (let f = 1; f < 6; f++) {
      const turns = []; // each joint turns with the ones before it
      [1, 2, 3].forEach((n) => {
        let o = at(f, n),
          dir = unit(minus(at(f, n + 1), o));
        const k = unit(cross(dir, palm)),
          a = ((f == 1 ? [15, 30, 45] : [75, 95, 60])[n - 1] * t * Math.PI) / 180;
        turns.push([o, k, a]);
        for (const [i, w] of weights[`finger${f}-${n}.${d.toUpperCase()}`]) {
          let p = [0, 1, 2].map((c) => REF[i * 3 + c]);
          for (const q of turns.slice().reverse()) p = spin(p, ...q);
          p.forEach((v, c) => (out[i * 3 + c] += (v - REF[i * 3 + c]) * w));
        }
      });
    }
  }
  return out;
}
const HALF = closed(0.28),
  FIST = closed(1);
const SIZE = 10, // what 32767 is in the numbers of the model, which are 10 cm
  b64 = (a) => Buffer.from(a.buffer).toString("base64"),
  pack = (P) => b64(Int16Array.from([...ids.flatMap((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), ...Object.values(J).flatMap((n) => mean(P, joint(n)))], (v) => Math.round((v / SIZE) * 32767))),
  // the 4 pieces that move each point most: their numbers and their parts of 255
  bones = new Uint8Array(ids.length * 8);
ids.forEach((v, i) => {
  const a = Object.entries(W[v]).sort((p, q) => q[1] - p[1]).slice(0, 4),
    all = a.reduce((s, q) => s + q[1], 0);
  a.forEach(([k, w], n) => {
    bones[i * 8 + n] = PIECES.indexOf(k);
    bones[i * 8 + 4 + n] = Math.round((w / all) * 255);
  });
});
const out = {
  size: SIZE,
  n: ids.length,
  pieces: PIECES,
  joints: Object.keys(J),
  eye: +((REF[14598 * 3 + 1], Math.max(...joint("helper-l-eye").map((i) => REF[i * 3 + 1])) - Math.min(...joint("helper-l-eye").map((i) => REF[i * 3 + 1]))) / 2).toFixed(4),
  parts: Object.fromEntries(Object.entries(parts).map(([k, f]) => [k, b64(Uint16Array.from(f.flat(), (i) => no.get(i)))])),
  bones: b64(bones),
  // the same body with half closed and closed hands
  hands: [REF, HALF, FIST].map(pack),
  shapes: Object.fromEntries(Object.entries(shapes).map(([k, P]) => [k, pack(P)])),
};
fs.writeFileSync(
  path.join(__dirname, "../models/people/body.js"),
  '"use strict";\n// Made by data/people.js from MakeHuman, which is free to use (CC0). Do not change it by hand\nconst BODY = ' + JSON.stringify(out) + ";\n",
);
console.log(ids.length, "points", Object.entries(parts).map(([k, f]) => k + " " + f.length).join(", "));
