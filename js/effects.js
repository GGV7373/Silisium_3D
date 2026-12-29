"use strict";
// ---------- particle effects ----------
// An effect is an object in the scene with type "fx". Its particles are worked
// out from the settings in o.fx, so the same settings always give the same picture.
// ADD AN EFFECT: add one entry to FX. It gets its own button.
// Check your changes with: node tests/data.test.js

// particle kinds
const SOFT = 0, // cloudy, lit by the sun
  GLOW = 1, // adds light
  HARD = 2, // small solid disc
  BUBBLE = 3;
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// n:    name in the menu
// icon: SVG drawn on a 28 x 28 grid
// size: [width, height, length] when it is added
// a, b: colors
// wide: true for weather that covers the scene
// num:  number of steps at normal amount
// make: called with add, num, random and both colors. Coordinates go from -1 to 1
//       inside the box. add(x, y, z, radius, color, strength, kind)
const FX = {
  smoke: {
    n: "Smoke",
    icon: '<path d="M12 25q-5-4 0-8t0-8q-3-4 2-6M18 25q-4-4 0-7t1-8q-1-3 2-5"/>',
    size: [1.4, 3, 1.4],
    a: "#6f6a78",
    b: "#d8d2dc",
    num: 80,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const t = (i + q()) / n,
          w = 0.1 + 0.6 * t,
          x = (q() + q() - 1) * w + 0.35 * t * t,
          z = (q() + q() - 1) * w;
        add(x, t * 2 - 1, z, 0.16 + 0.34 * t, mixC(A, B, cl(t + q() * 0.4 - 0.2, 0, 1)), 0.42 * (1 - t) ** 0.7, SOFT);
      }
    },
  },
  fog: {
    n: "Fog",
    icon: '<path d="M3 9h16M8 14h17M3 19h14M10 24h13"/>',
    size: [9, 1.1, 7],
    a: "#d9d3e6",
    b: "#ffffff",
    wide: true,
    num: 90,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++)
        add(q() * 2 - 1, q() * 1.2 - 1, q() * 2 - 1, 0.35 + 0.35 * q(), mixC(A, B, q()), 0.16, SOFT);
    },
  },
  dust: {
    n: "Dust",
    icon: '<path d="M3 23h22M5 20q-3-4 2-6 1-5 6-4 4-4 7 1 6 0 4 6 1 2-1 3M10 6h1M16 3h1M22 7h1"/>',
    size: [3.4, 1.1, 2.8],
    a: "#8f7452",
    b: "#d9c29a",
    num: 110,
    make(add, n, q, A, B) {
      // a cloud kicked up from the ground: a low ring of puffs, and grains above it
      for (let i = 0; i < n; i++) {
        const a = q() * 2 * PI,
          d = q() ** 0.6,
          c = mixC(A, B, q());
        if (i % 3) add(C(a) * d * 0.8, -0.9 + q() * (0.4 + 0.7 * d), Si(a) * d * 0.8, 0.14 + 0.2 * d, c, 0.3 * (1.1 - 0.6 * d), SOFT);
        else add(C(a) * d, q() ** 1.5 * 1.9 - 0.95, Si(a) * d, 0.008 + 0.012 * q(), c, 0.9, HARD);
      }
    },
  },
  flames: {
    n: "Flames",
    icon: '<path d="M14 2q8 8 7 15t-7 8-7-8q0-4 3-7l2 4q3-5 2-12z"/>',
    size: [1, 1.7, 1],
    a: "#ffd23c",
    b: "#ff3808",
    num: 110,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const t = q() ** 1.3,
          w = 0.6 * (1 - t) + 0.06;
        add((q() + q() - 1) * w, t * 2 - 1, (q() + q() - 1) * w, 0.3 * (1 - t) + 0.05, mixC(A, B, cl(t * 1.3, 0, 1)), 0.3, GLOW);
      }
    },
  },
  sparks: {
    n: "Sparks",
    icon: '<path d="M14 25V14M14 14L5 6M14 14l9-8M14 10V3M9 15l-6 1M19 15l6 1M9 20l-4 4M19 20l4 4"/>',
    size: [2.4, 2.2, 2.4],
    a: "#fff3b0",
    b: "#ff8a1e",
    num: 45,
    make(add, n, q, A, B) {
      add(0, -0.95, 0, 0.35, B, 0.5, GLOW);
      for (let i = 0; i < n; i++) {
        const a = q() * 2 * PI,
          v = 0.25 + 0.75 * q(),
          up = 1.9 + 1.7 * q(),
          s = 0.15 + 0.85 * q();
        for (let k = 0; k < 9; k++) {
          const t = s - k * 0.018;
          if (t < 0) break;
          add(C(a) * v * t, -1 + up * t - 1.9 * t * t, Si(a) * v * t, 0.034 * (1 - k * 0.08), mixC(A, B, cl(k / 5, 0, 1)), 0.42 * (1 - k / 10), GLOW);
        }
      }
    },
  },
  flash: {
    n: "Flash",
    icon: '<path d="M14 2l2 10 10 2-10 2-2 10-2-10-10-2 10-2zM7 7l3 3M21 7l-3 3M7 21l3-3M21 21l-3-3"/>',
    size: [2.6, 2.6, 2.6],
    a: "#ffffff",
    b: "#7fb8ff",
    num: 8,
    make(add, n, q, A, B) {
      add(0, 0, 0, 1, B, 0.35, GLOW);
      add(0, 0, 0, 0.42, A, 1, GLOW);
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n,
          l = i % 2 ? 0.55 : 1;
        for (let k = 0; k < 34; k++) {
          const t = k / 34;
          add(Si(a) * l * t, C(a) * l * t, 0, 0.075 * (1 - t) + 0.012, mixC(A, B, t), 0.45, GLOW);
        }
      }
    },
  },
  explosion: {
    n: "Explosion",
    icon: '<path d="M14 3l3 6 6-3-2 7 5 3-6 2 1 7-6-4-5 4v-6l-7-1 5-5-4-6 7 2z"/>',
    size: [3, 3, 3],
    a: "#ffe08a",
    b: "#ff4a10",
    num: 130,
    make(add, n, q, A, B) {
      add(0, 0, 0, 0.6, A, 0.7, GLOW);
      for (let i = 0; i < n; i++) {
        const y = q() * 2 - 1,
          a = q() * 2 * PI,
          l = Math.sqrt(1 - y * y),
          d = Math.cbrt(q()),
          s = q(),
          p = [C(a) * l, y, Si(a) * l],
          at = (k) => p.map((v) => v * k);
        if (s < 0.4) add(...at(0.35 + 0.4 * d), 0.24, mixC([0.16, 0.12, 0.13], B, 0.25 * q()), 0.4, SOFT);
        else if (s < 0.82) add(...at(0.62 * d), 0.2, mixC(A, B, d), 0.42, GLOW);
        else
          for (let k = 0; k < 10; k++)
            add(...at(0.72 + 0.27 * d - k * 0.022), 0.03 * (1 - k * 0.07), mixC(A, B, k / 10), 0.8, GLOW);
      }
    },
  },
  lightning: {
    n: "Lightning",
    icon: '<path d="M16 2L6 16h7l-3 10 12-15h-7z"/>',
    size: [1.8, 5, 1.8],
    a: "#ffffff",
    b: "#8a7bff",
    num: 4,
    make(add, n, q, A, B) {
      // from p towards the floor in crooked steps; w is the thickness
      const bolt = (p, dir, steps, w) => {
        const path = [p];
        for (let i = 0; i < steps; i++) {
          const o = path.at(-1),
            e = [
              cl(o[0] + dir + (q() - 0.5) * 0.36, -1, 1),
              o[1] - 0.1,
              cl(o[2] + (q() - 0.5) * 0.3, -1, 1),
            ];
          path.push(e);
          for (let k = 0; k < 12; k++) {
            const m = mixC(o, e, k / 12);
            add(...m, 0.036 * w, A, 0.4, GLOW);
            if (k % 6 == 0) add(...m, 0.24 * w, B, 0.2, GLOW);
          }
        }
        return path;
      };
      const main = bolt([0, 1, 0], 0, 20, 1);
      for (let i = 0; i < n; i++)
        bolt(main[2 + Math.floor(q() * 12)], q() < 0.5 ? -0.09 : 0.09, 4 + Math.floor(q() * 5), 0.6);
    },
  },
  laser: {
    n: "Laser show",
    icon: '<path d="M14 25L3 4M14 25L9 3M14 25V3M14 25l5-22M14 25L25 4M10 25h8"/>',
    size: [5, 4, 0.8],
    a: "#ff2fd0",
    b: "#22e6ff",
    num: 5,
    make(add, n, q, A, B) {
      add(0, -1, 0, 0.3, [1, 1, 1], 0.6, GLOW);
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) : 0.5,
          c = mixC(A, B, u),
          z = q() * 1.6 - 0.8;
        for (let k = 0; k < 130; k++) {
          const t = k / 130,
            p = [(u * 2 - 1) * t, t * 2 - 1, z * t],
            f = 1 - t * 0.6;
          add(...p, 0.03, mixC(c, [1, 1, 1], 0.5), 0.6 * f, GLOW);
          if (k % 4 == 0) add(...p, 0.13, c, 0.2 * f, GLOW);
        }
      }
    },
  },
  magic: {
    n: "Magic",
    icon: '<path d="M4 24L17 11M20 3l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM8 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM23 17l1 3 2 1-2 1-1 3-1-3-3-1 3-1z"/>',
    size: [2.2, 2.8, 2.2],
    a: "#ffe66b",
    b: "#ff5fd7",
    num: 110,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const t = i / n,
          a = t * 5 * PI + (i % 2) * PI,
          w = 0.85 - 0.5 * t,
          j = () => (q() - 0.5) * 0.14,
          p = [C(a) * w + j(), t * 1.9 - 0.95, Si(a) * w + j()],
          c = mixC(A, B, q());
        add(...p, 0.035 + 0.045 * q(), c, 0.75, GLOW);
        if (i % 7) continue;
        // a four-pointed star
        for (let k = -5; k <= 5; k++) {
          const s = k * 0.028,
            r = 0.034 * (1 - Math.abs(k) / 7);
          add(p[0] + s, p[1], p[2], r, c, 0.5, GLOW);
          add(p[0], p[1] + s, p[2], r, c, 0.5, GLOW);
        }
        add(...p, 0.2, c, 0.35, GLOW);
      }
    },
  },
  fireflies: {
    n: "Fireflies",
    icon: '<circle cx="7" cy="9" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="14" cy="16" r="3"/><circle cx="23" cy="20" r="2"/><circle cx="6" cy="22" r="2"/>',
    size: [7, 2.6, 6],
    a: "#fbffb0",
    b: "#a8ff3c",
    wide: true,
    num: 34,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const p = [q() * 2 - 1, q() * 1.9 - 0.9, q() * 2 - 1],
          s = 0.7 + 0.6 * q();
        add(...p, 0.022 * s, A, 1, GLOW);
        add(...p, 0.1 * s, B, 0.5, GLOW);
      }
    },
  },
  bubbles: {
    n: "Bubbles",
    icon: '<circle cx="10" cy="17" r="7"/><circle cx="20" cy="8" r="4"/><circle cx="22" cy="21" r="3"/><path d="M6 16q1-3 4-3"/>',
    size: [2.4, 3.2, 2.4],
    a: "#bdf3ff",
    b: "#ffb8f0",
    num: 26,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++)
        add(q() * 1.8 - 0.9, q() * 1.8 - 0.85, q() * 1.8 - 0.9, 0.05 + 0.15 * q() ** 2, mixC(A, B, q()), 0.9, BUBBLE);
    },
  },
  snow: {
    n: "Snow",
    icon: '<path d="M14 2v24M4 8l20 12M24 8L4 20M11 4l3 3 3-3M11 24l3-3 3 3"/>',
    size: [13, 7, 12],
    a: "#ffffff",
    b: "#dbe8ff",
    wide: true,
    num: 420,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++)
        add(q() * 2 - 1, q() * 2 - 1, q() * 2 - 1, 0.008 + 0.011 * q(), mixC(A, B, q()), 1, SOFT);
    },
  },
  rain: {
    n: "Rain",
    icon: '<path d="M6 13q-3-1-2-4t5-2q1-5 6-4t5 5q4 0 4 3t-4 2zM8 17l-2 7M14 17l-2 7M20 17l-2 7"/>',
    size: [12, 7, 11],
    a: "#cfe4ff",
    b: "#8fb4e8",
    wide: true,
    num: 170,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const x = q() * 1.9 - 0.95,
          y = q() * 1.8 - 0.8,
          z = q() * 1.9 - 0.95,
          c = mixC(A, B, q());
        for (let k = 0; k < 9; k++)
          add(x + k * 0.0018, y + k * 0.0125, z, 0.0085, c, 0.5 * (1 - k / 10), SOFT);
      }
    },
  },
  confetti: {
    n: "Confetti",
    icon: '<path d="M4 25l5-13 8 8zM14 9q0-4 3-6M19 14q4-3 6 0M18 10l5-5M11 3h2M24 9h2M23 20h2"/>',
    size: [5, 3.4, 4],
    a: "#ff3fa4",
    b: "#ffd23c",
    num: 190,
    make(add, n, q, A, B) {
      const cs = [A, B, [0.1, 0.8, 0.85], [0.45, 0.35, 0.95], [1, 1, 1]];
      for (let i = 0; i < n; i++)
        add(q() * 2 - 1, q() * 1.96 - 0.96, q() * 2 - 1, 0.018 + 0.016 * q(), cs[Math.floor(q() * 5)], 1, HARD);
    },
  },
};
// standard settings: n amount, r particle size, s strength, v variation
const fx0 = (k) => ({ k, a: FX[k].a, b: FX[k].b, n: 1, r: 1, s: 1, v: 1 });
const fxObj = (k) =>
  Object.assign(O("fx", [0, FX[k].size[1] / 2, 0], FX[k].size.map((v) => v / 2), "Plastic"), {
    fx: fx0(k),
  });
const nameOf = (o) => (o.type == "fx" ? FX[o.fx.k].n : TY[o.type]);
// numbers per particle: x, y, z, radius, red, green, blue, strength, kind
const PN = 9;
// All particles of an effect in world coordinates, with colors lit by `light`
// and by lamps, which nothing blocks here. R is the rotation from objC.
function particles(o, R, light, lamps = []) {
  const f = o.fx,
    s = o.s,
    g = Math.cbrt(s[0] * s[1] * s[2]) * f.r,
    out = [];
  let seed = f.v * 7919 + 13;
  const q = () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  FX[f.k].make(
    (x, y, z, r, c, a, kind) => {
      x *= s[0];
      y *= s[1];
      z *= s[2];
      const p = [
        o.p[0] + R[0] * x + R[1] * y + R[2] * z,
        o.p[1] + R[3] * x + R[4] * y + R[5] * z,
        o.p[2] + R[6] * x + R[7] * y + R[8] * z,
      ];
      if (kind != GLOW) {
        const l = light.slice();
        for (const L of lamps) {
          // fades like in trace(); half, since a cloud catches light from all sides
          const q = (L.p[0] - p[0]) ** 2 + (L.p[1] - p[1]) ** 2 + (L.p[2] - p[2]) ** 2,
            f = Math.max(1 / (1 + q) - 0.0025, 0) * 0.5;
          for (let k = 0; k < 3; k++) l[k] += L.c[k] * f;
        }
        c = c.map((v, k) => Math.min(v * l[k], 1));
      }
      out.push([
        ...p,
        r * g,
        ...c,
        kind == GLOW ? a * f.s : Math.min(a * f.s, 1),
        kind,
      ]);
    },
    Math.max(1, Math.round(FX[f.k].num * f.n)),
    q,
    hex(f.a),
    hex(f.b),
  );
  return out;
}
// Sorts particles into small bundles, so a ray can skip most of them.
function bundles(ps, id, out = []) {
  const lo = [0, 1, 2].map((i) => ps.reduce((m, p) => Math.min(m, p[i]), 1e9)),
    hi = [0, 1, 2].map((i) => ps.reduce((m, p) => Math.max(m, p[i]), -1e9)),
    e = hi.map((v, i) => v - lo[i]);
  if (ps.length > 12) {
    const k = e.indexOf(Math.max(...e)),
      h = ps.length >> 1;
    ps.sort((a, b) => a[k] - b[k]);
    bundles(ps.slice(0, h), id, out);
    bundles(ps.slice(h), id, out);
  } else if (ps.length) {
    const [x, y, z] = lo.map((v, i) => (v + hi[i]) / 2);
    out.push({
      id,
      x,
      y,
      z,
      r: Math.max(...ps.map((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) + p[3])),
      d: Float32Array.from(ps.flat()),
    });
  }
  return out;
}
