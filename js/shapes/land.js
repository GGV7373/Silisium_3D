"use strict";
// ---------- terrain ----------
// A shape of type "land" saves its settings in `land`:
//   k     the kind, a key in LANDS. Terrain from older scenes has none and stays as it was
//   v, n  variation and number of hills
//   r     roughness, 0 to 1
//   slope how far in from the edges it slopes gently, 0 to 1. Without it the edges are steep
//   h     what is raised and lowered by painting, see brush.js
const LAND = () => ({ v: 1, n: 3 }),
  FINE_N = 96, // and of the kinds in LANDS
  H_STEP = 4000; // whole numbers in `h` for the full height of the terrain
// ADD A KIND OF TERRAIN: add one entry to LANDS, and a function that gives its heights in rust/src/models/land.rs. Then run
// node rust/build.js
// n:    name in the menu
// tall: height compared to the width, when it is chosen
// mat:  the colors for low ground, slopes and tops, and how high up the last two start
const LANDS = {
  hills: {
    n: "Hills",
    tall: 0.16,
    mat: ["#5f9444", "#7d7464", "#eef2f6", 0.85, 1],
  },
  mountains: {
    n: "Mountains",
    tall: 0.42,
    mat: ["#55803f", "#77706c", "#f7faff", 0.32, 0.6],
  },
  dunes: {
    n: "Dunes",
    tall: 0.12,
    mat: ["#e4bd80", "#c99a5c", "#f6ddb0", 0.95, 0.9],
  },
  island: {
    n: "Island",
    tall: 0.2,
    mat: ["#ead3a0", "#5d9447", "#8a8378", 0.1, 0.68],
    say: "Choose Clear water or Water under World, Floor, to put it in the sea.",
  },
  canyon: {
    n: "Canyon",
    tall: 0.24,
    mat: ["#c89a66", "#a9502e", "#d98f5c", 0.12, 0.9],
  },
  flat: {
    n: "Flat with hills",
    tall: 0.14,
    mat: ["#6b9c48", "#7d7464", "#eef2f6", 0.9, 1],
  },
  plain: {
    n: "Flat, to paint on",
    tall: 0.2,
    mat: ["#6b9c48", "#7d7464", "#f4f8ff", 0.55, 0.9],
  },
};
// the surface with grass, rock and snow for kind k
const groundMat = (k) => {
  const [a, b, c, rock, snow] = LANDS[k].mat;
  return { ...fullMat({ tex: "ground", a, b, refl: 0.01, gloss: 0.12 }), c, rock, snow };
};
const paintOf = (land) => (land.h ? new Int16Array(un64(land.h).buffer) : null);
const askLand = (name, kinds, land, ...numbers) =>
  askRust(name, kinds, [land.k, paintOf(land) || new Int16Array(0)], land.v, land.n, land.r ?? 0.5, land.slope || 0, ...numbers);
// The heights of all the points before painting, where 1 is the top, and after it. The last number of those is the
// underside
const landBase = (land) => askLand("heights", [F64], land)[0],
  landHeights = (land) => askLand("heights", [F64, F64], land)[1];
// the height at x, z, from -1 to 1 like the points of the model
function landY(H, x, z) {
  const N = FINE_N,
    u = cl(((x + 1) / 2) * N, 0, N - 1e-6),
    v = cl(((z + 1) / 2) * N, 0, N - 1e-6),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * (N + 1) + i;
  return ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N + 1] * (1 - a) + H[k + N + 2] * a) * b) * 2 - 1;
}
// The terrain as a model like the ones from meshOf(), but much quicker to make. It has its heights too
function landModel(land, rx, rz) {
  const [H, ...lists] = askLand("land", [F64, ...SHAPE_LISTS], land, rx, rz);
  return { ...shapeFrom(lists, [rx, 1, rz]), H };
}
