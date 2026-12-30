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
// kind: one of KINDS, for the menu beside the search
// icon: SVG drawn on a 28 x 28 grid
// size: [width, height, length] when it is added
// a, b: colors
// wide: true for weather that covers the scene
// aim:  the side it flies towards, if that is not the top; see SIDES
// span: true if it stretches between two selected shapes; it must point right
// num:  number of steps at normal amount
// make: called with add, num, random and both colors. Coordinates go from -1 to 1
//       inside the box. add(x, y, z, radius, color, strength, kind)
const KINDS = ["Action", "Sci-fi", "Nature", "Magic", "Show"];
const FX = {
  smoke: {
    n: "Smoke",
    kind: "Nature",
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
    kind: "Nature",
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
    kind: "Nature",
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
    kind: "Action",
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
    kind: "Action",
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
    kind: "Action",
    icon: '<path d="M14 2l2 10 10 2-10 2-2 10-2-10-10-2 10-2zM7 7l3 3M21 7l-3 3M7 21l3-3M21 21l-3-3"/>',
    size: [2.6, 2.6, 2.6],
    a: "#ffffff",
    b: "#7fb8ff",
    num: 8,
    make(add, n, q, A, B) {
      add(0, 0, 0, 1, B, 0.35, GLOW);
      add(0, 0, 0, 0.42, A, 1, GLOW);
      // three stars across each other, so it is a star from every side, also in mirrors.
      // Where two of them share an arm it is only drawn once.
      const arms = new Map();
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < n; i++) {
          const a = (i * 2 * PI) / n,
            l = i % 2 ? 0.55 : 1,
            p = [Si(a) * l, C(a) * l, 0];
          arms.set(p.map((_, k) => Math.round(p[(k + j) % 3] * 1e6)).join(), p.map((_, k) => p[(k + j) % 3]));
        }
      for (const p of arms.values()) {
        for (let k = 0; k < 34; k++) {
          const t = k / 34;
          add(...p.map((v) => v * t), 0.075 * (1 - t) + 0.012, mixC(A, B, t), 0.45, GLOW);
        }
      }
    },
  },
  explosion: {
    n: "Explosion",
    kind: "Action",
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
  muzzle: {
    n: "Muzzle flash",
    kind: "Action",
    icon: '<path d="M2 12h5v5H2zM8 14l6-3-3-7 7 6 8 4-8 5-7 6 3-7z"/>',
    size: [1.8, 1, 1],
    a: "#fff6c8",
    b: "#ff7a1a",
    aim: "right",
    num: 60,
    make(add, n, q, A, B) {
      add(-0.85, 0, 0, 0.34, A, 1, GLOW);
      add(-0.6, 0, 0, 0.8, B, 0.3, GLOW);
      // the jet: narrow at the barrel, then wide, then a point
      for (let i = 0; i < n; i++) {
        const t = (i + q()) / n,
          w = 0.2 * Si(PI * Math.min(t * 1.2 + 0.12, 1));
        add(-0.95 + 1.85 * t, (q() - 0.5) * w, (q() - 0.5) * w, 0.06 + w * 1.1, mixC(A, B, cl(t * 1.4 - 0.2, 0, 1)), 0.4, GLOW);
      }
      // flames out of the sides, leaning forward
      const turn = q() * PI;
      for (let i = 0; i < 5; i++) {
        const a = turn + (i * 2 * PI) / 5,
          l = 0.6 + 0.35 * q();
        for (let k = 0; k < 16; k++) {
          const t = k / 16;
          add(-0.8 + 0.4 * t * l, C(a) * l * t, Si(a) * l * t, 0.15 * (1 - t) + 0.03, mixC(A, B, t), 0.4, GLOW);
        }
      }
      for (let i = 0; i < n / 5; i++) {
        const a = q() * 2 * PI,
          w = 0.2 + 0.6 * q(),
          s = 0.4 + 0.55 * q();
        for (let k = 0; k < 7; k++) {
          const t = s - k * 0.011;
          add(-0.9 + 1.8 * t, C(a) * w * t, Si(a) * w * t, 0.03 * (1 - k * 0.1), mixC(A, B, k / 7), 0.7, GLOW);
        }
      }
    },
  },
  tracers: {
    n: "Tracers",
    kind: "Action",
    icon: '<path d="M2 8h9M15 8h3M9 14h10M23 14h3M3 20h7M14 20h3"/><circle cx="13" cy="8" r="1.5"/><circle cx="21" cy="14" r="1.5"/><circle cx="12" cy="20" r="1.5"/>',
    size: [7, 0.7, 0.7],
    a: "#fffbd6",
    b: "#ff5a1c",
    aim: "right",
    num: 6,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const x = -0.78 + (1.74 * (i + 0.8 * q())) / n,
          y = (q() - 0.5) * 0.9,
          z = (q() - 0.5) * 0.9;
        add(x, y, z, 0.24, B, 0.5, GLOW);
        for (let k = 0; k < 26; k++)
          add(x - k * 0.0085, y, z, 0.085 * (1 - k * 0.03), mixC(A, B, cl(k / 14, 0, 1)), 0.75 * (1 - k / 28), GLOW);
      }
    },
  },
  shockwave: {
    n: "Shockwave",
    kind: "Action",
    icon: '<ellipse cx="14" cy="17" rx="12" ry="6"/><ellipse cx="14" cy="17" rx="6" ry="2.5"/><path d="M14 11V3M6 11L3 6M22 11l3-5"/>',
    size: [6, 0.8, 6],
    a: "#a8927a",
    b: "#efe4d0",
    num: 340,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const a = ((i + q()) / n) * 2 * PI,
          c = mixC(A, B, q());
        // the front, which is thick and rolls up, and thin dust that is left behind it
        if (i % 4) {
          const d = 0.82 + 0.09 * (q() + q() - 1);
          add(C(a) * d, -0.7 + 1.2 * q() ** 1.5, Si(a) * d, 0.13 + 0.09 * q(), c, 0.36, SOFT);
        } else {
          const d = 0.35 + 0.4 * q();
          for (let k = 0; k < 5; k++)
            add(C(a) * (d + k * 0.035), -0.85, Si(a) * (d + k * 0.035), 0.07, c, 0.07 + 0.2 * d * d, SOFT);
        }
        if (i % 3 == 0) {
          const d = 0.86 + 0.12 * q();
          add(C(a) * d, -0.8 + 1.7 * q() ** 2, Si(a) * d, 0.007 + 0.009 * q(), A, 1, HARD);
        }
      }
    },
  },
  debris: {
    n: "Flying debris",
    kind: "Action",
    icon: '<path d="M4 8l4-3 3 4-4 3zM17 3l5 1 1 5-5 0zM12 13l5 1-1 5-5-1zM21 15l4 2-2 4-4-2zM3 18l4-1 2 4-4 2z"/>',
    size: [4, 3, 4],
    a: "#7d6b5a",
    b: "#aab4c0",
    num: 30,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const a = q() * 2 * PI,
          out = 0.25 + 0.65 * q(),
          up = 1.7 + 1.9 * q(),
          at = (t) => [C(a) * out * t, -0.95 + up * t - 1.75 * t * t, Si(a) * out * t],
          t = 0.35 + 0.65 * q(),
          s = 0.022 + 0.05 * q() ** 2,
          c = i % 3 ? A : B, // two pieces of rock for each one of metal
          p = at(t).map((v) => cl(v, -0.93, 0.93));
        // a rough lump: small discs in different shades
        for (let k = 0; k < 9; k++) {
          const e = [q(), q(), q()].map((v) => (v - 0.5) * s * 1.7);
          add(...p.map((v, j) => v + e[j]), s * (0.35 + 0.35 * q()), c.map((v) => v * cl(0.7 + (e[1] / s) * 0.6, 0.25, 1.2)), 1, HARD);
        }
        // dust behind it
        for (let k = 1; k < 9; k++) {
          const m = at(t - k * 0.028);
          add(...m, s * (0.7 + k * 0.1), mixC(A, [1, 1, 1], 0.3), 0.2 * (1 - k / 10), SOFT);
        }
      }
    },
  },
  splatter: {
    n: "Splatter",
    kind: "Action",
    icon: '<path d="M3 14q5-6 10-3l10-6-7 8 9 1-9 3 5 6-8-4q-6 3-10-5z"/><circle cx="25" cy="20" r="1.5"/><circle cx="17" cy="4" r="1.5"/>',
    size: [3, 1.6, 1.6],
    a: "#c01018",
    b: "#5e0408",
    aim: "right",
    num: 90,
    make(add, n, q, A, B) {
      // where a drop is after time t, thrown to the right and pulled down
      const throwIt = () => {
          const a = q() * 2 * PI,
            w = 0.75 * q() ** 0.7,
            v = 0.8 + 1.1 * q();
          return (t) => [-1 + v * t, C(a) * w * t + 0.9 * t - 1.2 * t * t, Si(a) * w * t];
        },
        dot = (p, r, c) => {
          add(...p.map((v) => cl(v, -0.97, 0.97)), r, c, 1, HARD);
        };
      for (let i = 0; i < n; i++) {
        const at = throwIt(),
          c = mixC(A, B, q()),
          t = 0.1 + 0.9 * q();
        if (i % 6) {
          const r = 0.014 + 0.04 * q() ** 3;
          dot(at(t), r, c);
          continue;
        }
        // a string that gets thin, with beads and a heavy drop in front
        const l = 0.25 + 0.3 * q();
        for (let k = 0; k < 60; k++) {
          const u = t - (l * k) / 60;
          if (u < 0) break;
          dot(at(u), (k ? 0.02 * (1 - k / 75) : 0.042) * (1 + 0.35 * Si(k * 0.7)), c);
        }
      }
      // most of it is where it started
      for (let i = 0; i < n / 2; i++) dot(throwIt()(0.16 * q()), 0.02 + 0.05 * q(), mixC(A, B, q()));
    },
  },
  fireball: {
    n: "Fireball",
    kind: "Magic",
    icon: '<circle cx="19" cy="14" r="6"/><path d="M17 8Q10 5 2 7q5 1 7 3-4 0-7 3 5 0 7 2-3 1-5 5 7-2 13 0"/>',
    size: [3.2, 1.2, 1.2],
    a: "#ffe58a",
    b: "#ff3c08",
    aim: "right",
    num: 150,
    make(add, n, q, A, B) {
      const x0 = 0.62;
      add(x0, 0, 0, 0.62, B, 0.5, GLOW);
      add(x0, 0, 0, 0.42, A, 0.9, GLOW);
      for (let i = 0; i < n; i++) {
        const t = q() ** 1.3,
          a = q() * 2 * PI,
          w = 0.55 * (1 - t) ** 0.8 * Math.sqrt(q()),
          p = [x0 - 1.55 * t, C(a) * w, Si(a) * w];
        if (i % 6 == 0) {
          // dots torn loose
          for (let k = 0; k < 5; k++)
            add(p[0] - k * 0.012, p[1] * 1.6, p[2] * 1.6, 0.03 * (1 - k * 0.15), mixC(A, B, k / 5), 0.7, GLOW);
        } else if (i % 6 == 1 && t > 0.35) add(...p, 0.2, mixC([0.13, 0.1, 0.1], B, 0.15), 0.25, SOFT);
        else add(...p, 0.3 * (1 - t) + 0.07, mixC(A, B, cl(t * 1.6 + 0.15, 0, 1)), 0.3, GLOW);
      }
    },
  },
  lightning: {
    n: "Lightning",
    kind: "Nature",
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
    kind: "Show",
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
    kind: "Magic",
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
    kind: "Nature",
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
    kind: "Nature",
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
    kind: "Nature",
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
    kind: "Nature",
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
    kind: "Show",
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
  blast: {
    n: "Fire blast",
    kind: "Action",
    icon: '<path d="M2 14q8-3 12-9l1 5 7-6-1 6 5-1-3 5 3 5-5-1 1 6-7-6-1 5q-4-6-12-9z"/>',
    size: [3.6, 1.8, 1.8],
    a: "#ffe58a",
    b: "#ff3c08",
    aim: "right",
    num: 190,
    make(add, n, q, A, B) {
      add(-0.95, 0, 0, 0.22, A, 0.7, GLOW);
      for (let i = 0; i < n; i++) {
        const t = q() ** 0.7,
          a = q() * 2 * PI,
          w = (0.04 + 0.7 * t) * Math.sqrt(q()),
          p = [-0.95 + 1.7 * t, C(a) * w, Si(a) * w];
        if (i % 5 == 0 && t > 0.5) add(...p, 0.26 * t, mixC([0.13, 0.1, 0.1], B, 0.2), 0.3, SOFT);
        else if (i % 5 == 1)
          for (let k = 0; k < 6; k++)
            add(p[0] - k * 0.012, p[1] * (1.2 - k * 0.015), p[2] * (1.2 - k * 0.015), 0.026 * (1 - k * 0.12), mixC(A, B, k / 6), 0.7, GLOW);
        else add(...p, 0.07 + 0.26 * t, mixC(A, B, cl(t * 1.2 - 0.1 + 0.3 * q(), 0, 1)), 0.36 * (1.1 - 0.6 * t), GLOW);
      }
    },
  },
  splash: {
    n: "Water splash",
    kind: "Nature",
    icon: '<path d="M4 20L2 9l6 7 2-11 4 10 4-10 2 11 6-7-2 11"/><ellipse cx="14" cy="21" rx="11" ry="4"/><circle cx="14" cy="4" r="1.500"/>',
    size: [2.8, 1.8, 2.8],
    a: "#f2fbff",
    b: "#5fa8d8",
    num: 20,
    make(add, n, q, A, B) {
      // A thin wall of water that leans outwards, with a wavy rim. Drops leave the tops.
      const tops = Math.max(5, Math.round(n * 0.65)),
        turn = q() * 6,
        tall = Array.from({ length: tops }, () => 0.75 + 0.45 * q()),
        // how high the rim is at angle a, highest at the tops
        rim = (a) => {
          const k = ((a / 2 / PI) * tops + tops) % tops,
            i = Math.floor(k),
            f = k - i,
            e = f * f * (3 - 2 * f);
          return (tall[i] * (1 - e) + tall[(i + 1) % tops] * e) * (0.62 + 0.38 * C(f * 2 * PI) ** 3);
        },
        at = (a, y) => {
          const d = 0.42 + 0.3 * y ** 1.7;
          return [C(a + turn) * d, -0.97 + y, Si(a + turn) * d];
        };
      for (let i = 0; i < n * 110; i++) {
        const a = q() * 2 * PI,
          t = q(),
          y = rim(a) * t;
        // see-through at the bottom, whiter towards the rim
        add(...at(a, y), 0.05, mixC(B, A, 0.15 + 0.6 * t * t + 0.25 * q()), 0.2 + 0.2 * t, SOFT);
      }
      // the rim is thicker, since the water gathers there
      for (let i = 0; i < n * 22; i++) {
        const a = (i / n / 22) * 2 * PI;
        add(...at(a, rim(a)), 0.026, mixC(B, A, 0.75 + 0.25 * q()), 0.75, HARD);
      }
      for (let i = 0; i < tops; i++) {
        const a = (i / tops) * 2 * PI;
        // a string of drops, larger the closer they are to the rim
        for (let k = 0; k < 6; k++) {
          const p = at(a + 0.04 * k * (q() - 0.5), tall[i] + 0.03 + k * (0.055 + 0.05 * q()));
          add(p[0], Math.min(p[1], 0.96), p[2], 0.036 * (1 - k * 0.13) * (0.7 + 0.5 * q()), mixC(B, A, 0.7 + 0.3 * q()), 0.95, HARD);
        }
      }
      for (let i = 0; i < n; i++) {
        // drops thrown further out, rings on the water, and mist in the middle
        for (let k = 0; k < 3; k++) {
          const e = q() * 2 * PI,
            d = 0.6 + 0.36 * q();
          add(C(e) * d, -0.8 + 1.3 * q() * (1.3 - d), Si(e) * d, 0.012 + 0.016 * q(), A, 0.95, HARD);
        }
        for (let k = 0; k < 18; k++) {
          const e = q() * 2 * PI,
            d = k % 2 ? 0.92 : 0.66;
          add(C(e) * d, -0.97, Si(e) * d, 0.06, A, 0.28, SOFT);
        }
        add((q() - 0.5) * 0.7, -0.92 + 0.35 * q(), (q() - 0.5) * 0.7, 0.2, A, 0.14, SOFT);
      }
    },
  },
  steam: {
    n: "Steam jet",
    kind: "Action",
    icon: '<path d="M2 11h6v6H2zM8 12l17-6M8 14h18M8 16l17 6M18 10l4 1M18 18l4-1"/>',
    size: [3.4, 0.9, 0.9],
    a: "#ffffff",
    b: "#c4ccd6",
    aim: "right",
    num: 190,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const t = (i + q()) / n,
          a = q() * 2 * PI,
          w = (0.03 + 0.62 * t ** 1.3) * Math.sqrt(q());
        add(-0.98 + 1.8 * t, C(a) * w + 0.25 * t ** 3, Si(a) * w, 0.05 + 0.33 * t, mixC(A, B, q()), 0.6 * (1 - t) ** 1.2 + 0.03, SOFT);
      }
    },
  },
  welding: {
    n: "Welding sparks",
    kind: "Action",
    icon: '<path d="M3 4l7 7M10 11q8-4 9 11M10 11q12-5 15 11M10 11q3 2 4 11M19 22q2-5 4-1"/><circle cx="10" cy="11" r="2"/>',
    size: [2.8, 1.6, 1.6],
    a: "#fffbe0",
    b: "#ff9a2e",
    aim: "right",
    num: 60,
    make(add, n, q, A, B) {
      add(-0.8, 0.3, 0, 0.45, [0.55, 0.75, 1], 0.5, GLOW);
      add(-0.8, 0.3, 0, 0.13, [1, 1, 1], 1, GLOW);
      for (let i = 0; i < n; i++) {
        const v = 0.5 + 1.2 * q(),
          side = (q() - 0.5) * 1.1,
          up = 0.9 * q() - 0.1,
          // when it lands, and how fast it leaves the floor again
          land = (up + Math.sqrt(up * up + 4 * 2.6 * 1.26)) / 5.2,
          back = 0.45 * (5.2 * land - up),
          s = (0.1 + 0.9 * q()) * (land + back / 2.6);
        for (let k = 0; k < 12; k++) {
          const t = s - k * 0.012,
            u = t - land;
          if (t < 0) break;
          const y = u < 0 ? 0.3 + up * t - 2.6 * t * t : -0.96 + back * u - 2.6 * u * u;
          add(cl(-0.8 + v * t, -1, 1), y, cl(side * t, -1, 1), 0.024 * (1 - k * 0.06), mixC(A, B, cl(k / 7, 0, 1)), 0.6 * (1 - k / 13), GLOW);
        }
      }
    },
  },
  rocket: {
    n: "Rocket flame",
    kind: "Sci-fi",
    icon: '<path d="M10 2h8l2 5H8zM9 7q-3 9 5 19 8-10 5-19M14 10l2 3-2 3-2-3zM14 17l1 2-1 2-1-2z"/>',
    size: [1, 4.4, 1],
    a: "#8fc4ff",
    b: "#ff7a1a",
    aim: "bottom",
    num: 260,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const t = (i + q()) / n,
          a = q() * 2 * PI,
          w = (0.34 + 0.3 * Si(PI * Math.min(t * 1.3, 1))) * (1 - t) ** 0.6 * Math.sqrt(q());
        add(C(a) * w, 0.97 - 1.9 * t, Si(a) * w, 0.16 + 0.12 * (1 - t), mixC(A, B, cl(t * 3 - 0.3, 0, 1)), 0.1 + 0.06 * t, GLOW);
      }
      // the bright rings, closer and weaker further down
      for (let i = 0; i < 6; i++) {
        const y = 0.84 - 0.2 * i + 0.006 * i * i,
          s = 1 - i * 0.12;
        for (let k = 0; k < 18; k++) {
          const a = (k * 2 * PI) / 18;
          add(C(a) * 0.2 * s, y, Si(a) * 0.2 * s, 0.09 * s, mixC(A, [1, 1, 1], 0.5), 0.1 * s, GLOW);
        }
        add(0, y, 0, 0.17 * s, [1, 1, 1], 0.45 * s, GLOW);
      }
    },
  },
  speed: {
    n: "Speed lines",
    kind: "Action",
    icon: '<path d="M2 6h17M8 11h18M2 16h13M10 21h14M19 16h5"/>',
    size: [5, 1.8, 1.8],
    a: "#ffffff",
    b: "#7fc8ff",
    aim: "right",
    num: 22,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const x = 0.2 + 0.78 * q(),
          a = q() * 2 * PI,
          w = 0.3 + 0.65 * q(),
          l = 0.5 + 0.6 * q(),
          c = mixC(A, B, q());
        for (let k = 0; k < 90; k++) {
          const t = k / 90;
          add(x - l * t, C(a) * w, Si(a) * w, 0.034 * (1 - 0.6 * t), c, 0.6 * Math.min(1, t * 12 + 0.2) * (1 - t), GLOW);
        }
      }
    },
  },
  meteor: {
    n: "Meteor",
    kind: "Sci-fi",
    icon: '<circle cx="20" cy="19" r="6"/><path d="M15 15L3 3M19 13L11 3M14 19L3 12"/><circle cx="19" cy="18" r="1.500"/>',
    size: [5, 1.4, 1.4],
    a: "#ffe08a",
    b: "#ff4a10",
    aim: "right",
    num: 190,
    make(add, n, q, A, B) {
      // the box is long, so sideways steps are shorter than steps up
      const x0 = 0.74,
        f = 1.4 / 5;
      for (let i = 0; i < 70; i++) {
        const y = q() * 2 - 1,
          a = q() * 2 * PI,
          l = Math.sqrt(1 - y * y),
          d = 0.36 + 0.07 * q(),
          hot = q() < 0.22;
        add(x0 + C(a) * l * d * f, y * d, Si(a) * l * d * f * 3.57, 0.1 + 0.05 * q(), hot ? mixC(B, A, 0.4) : [0.3, 0.23, 0.2].map((v) => v * (0.6 + 0.8 * q())), 1, HARD);
      }
      // hot air pressed together in front
      add(x0 + 0.05, 0, 0, 0.62, B, 0.25, GLOW);
      for (let i = 0; i < n; i++) {
        const t = q() ** 1.4,
          a = q() * 2 * PI,
          w = (0.52 * (1 - t) ** 0.8 + 0.03) * (0.5 + 0.5 * q()),
          p = [x0 - 1.68 * t, C(a) * w, Si(a) * w];
        if (i % 5 == 0)
          for (let k = 0; k < 7; k++)
            add(cl(p[0] - k * 0.008, -1, 1), p[1] * 1.7, p[2] * 1.7, 0.024 * (1 - k * 0.1), mixC(A, B, k / 7), 0.7, GLOW);
        else if (i % 5 == 1 && t > 0.3) add(...p, 0.22, mixC([0.14, 0.11, 0.11], B, 0.1), 0.25, SOFT);
        else add(...p, 0.26 * (1 - t) + 0.05, mixC(A, B, cl(t * 1.8, 0, 1)), 0.26 * cl((t - 0.06) * 6, 0.05, 1), GLOW);
      }
    },
  },
  fireworks: {
    n: "Fireworks",
    kind: "Show",
    icon: '<path d="M10 9V2M10 13v7M8 11H2M12 11h6M8.500 9.500l-4-4M11.500 9.500l4-4M8.500 12.500l-4 4M11.500 12.500l4 4M21 21v-3M21 23v3M20 22h-3M22 22h3"/>',
    size: [8, 5, 5],
    a: "#ffd23c",
    b: "#ff3f7a",
    wide: true,
    num: 5,
    make(add, n, q, A, B) {
      const cs = [A, B, [0.3, 0.85, 1], [0.5, 1, 0.45], [0.75, 0.5, 1]];
      for (let i = 0; i < n; i++) {
        const s = 0.6 + 0.4 * q(),
          m = [((i + 0.5) / n) * 1.3 - 0.65, 0.05 + 0.4 * q(), q() - 0.5],
          c = cs[i % 5];
        add(...m, 0.16, [1, 1, 1], 0.6, GLOW);
        add(...m, 0.5 * s, c, 0.16, GLOW);
        for (let j = 0; j < 64; j++) {
          // spread evenly over a ball
          const y = 1 - (2 * (j + 0.5)) / 64,
            a = j * 2.39996 + i,
            l = Math.sqrt(1 - y * y),
            r = s * (0.9 + 0.1 * q());
          for (let k = 0; k < 15; k++) {
            const t = 1 - k * 0.045;
            add(m[0] + C(a) * l * 0.34 * r * t, m[1] + (y * 0.54 * t - 0.1 * t * t) * r, m[2] + Si(a) * l * 0.5 * r * t, 0.017 * (1 - k * 0.045), k ? c : [1, 1, 1], 0.85 * (1 - k / 16), GLOW);
          }
        }
      }
    },
  },
  portal: {
    n: "Spark portal",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="8"/><circle cx="14" cy="14" r="4"/><path d="M14 6q7-4 12 0M22 14q4 7 0 12M14 22q-7 4-12 0M6 14q-4-7 0-12"/>',
    size: [2.8, 2.8, 0.5],
    a: "#fff0b0",
    b: "#ff8a1e",
    num: 210,
    make(add, n, q, A, B) {
      // the middle, with arms that turn into it
      add(0, 0, 0, 1.25, B, 0.3, GLOW);
      add(0, 0, 0, 0.6, A, 0.35, GLOW);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          a = (i % 4) * (PI / 2) + t * 5,
          d = 0.72 * t;
        add(C(a) * d, Si(a) * d, 0, 0.07 + 0.08 * t, mixC(A, B, t), 0.24, GLOW);
      }
      // the ring, and sparks that leave it along the edge
      for (let i = 0; i < n; i++) {
        const a = ((i + q()) / n) * 2 * PI,
          d = 0.76 + 0.03 * (q() - 0.5);
        add(C(a) * d, Si(a) * d, (q() - 0.5) * 0.4, 0.055, mixC(A, B, q() * 0.6), 0.55, GLOW);
        const v = 0.12 + 0.55 * q() ** 2;
        for (let k = 0; k < 10; k++) {
          const t = v - k * 0.016;
          if (t < 0) break;
          add(cl(C(a) * d - Si(a) * t, -1, 1), cl(Si(a) * d + C(a) * t, -1, 1), (q() - 0.5) * 0.2, 0.021 * (1 - k * 0.06), mixC(A, B, k / 10), 0.6 * (1 - k / 12), GLOW);
        }
      }
    },
  },
  galaxy: {
    n: "Galaxy",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="2.500"/><path d="M16 13q3-5-3-6-8 0-9 7M12 15q-3 5 3 6 8 0 9-7"/><path d="M22 5h1M5 23h1M24 22h1M4 6h1"/>',
    size: [8, 4, 5],
    a: "#fff1d0",
    b: "#7f8cff",
    num: 900,
    make(add, n, q, A, B) {
      // a flat disc that leans towards the viewer
      const put = (d, a, h, ...k) => {
        const v = Si(a) * d;
        add(C(a) * d, v * 0.86 + h * 0.5, v * 0.7 - h, ...k);
      };
      add(0, 0, 0, 0.45, A, 0.2, GLOW);
      add(0, 0, 0, 0.16, A, 0.5, GLOW);
      for (let i = 0; i < n; i++) {
        const t = q() ** 0.8,
          j = (q() + q() + q() - 1.5) * (0.75 - 0.35 * t),
          a = (i % 2) * PI + t * 6.5 + j,
          d = 0.06 + 0.9 * t,
          h = (q() - 0.5) * 0.08,
          pink = i % 23 == 0;
        if (i % 4 == 0) put(d, a, h, 0.14, mixC(A, B, cl(t * 1.6, 0, 1)), 0.09 * cl(t * 3, 0.15, 1.2 - t), GLOW);
        else put(d, a, h, 0.007 + 0.012 * q() ** 3, pink ? [1, 0.45, 0.7] : mixC(A, B, cl(t * 1.3 * q() + t * 0.3, 0, 1)), 0.9, GLOW);
      }
    },
  },
  warp: {
    n: "Warp stars",
    kind: "Sci-fi",
    icon: '<path d="M14 11V2M14 17v9M11 14H2M17 14h9M12 12L5 5M16 12l7-7M12 16l-7 7M16 16l7 7"/>',
    size: [16, 10, 24],
    a: "#ffffff",
    b: "#6fa8ff",
    wide: true,
    aim: "front",
    num: 120,
    make(add, n, q, A, B) {
      // lines straight ahead: seen from the front they all come from one point
      for (let i = 0; i < n; i++) {
        const a = q() * 2 * PI,
          d = 0.14 + 0.86 * Math.sqrt(q()),
          l = 0.1 + 0.25 * q(),
          z = -1 + l + (2 - l) * q(),
          c = q();
        for (let k = 0; k < 56; k++) {
          const t = k / 56;
          add(C(a) * d, Si(a) * d, z - l * (1 - t), 0.0048 * (1 - 0.5 * t), mixC(A, B, cl(t * 0.8 + c * 0.4, 0, 1)), 0.6 * (1 - t), GLOW);
        }
      }
    },
  },
  embers: {
    n: "Embers",
    kind: "Nature",
    icon: '<circle cx="8" cy="20" r="2"/><circle cx="14" cy="12" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="19" cy="20" r="1.500"/><circle cx="7" cy="8" r="1.500"/>',
    size: [2, 3, 2],
    a: "#ffd23c",
    b: "#ff3808",
    num: 60,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++)
        add(q() * 2 - 1, q() * 2 - 1, q() * 2 - 1, 0.02 + 0.02 * q(), mixC(A, B, q()), 0.8, GLOW);
    },
  },
  leaves: {
    n: "Falling leaves",
    kind: "Nature",
    icon: '<path d="M4 12Q5 4 14 3q0 9-10 9zM4 12l6-6M15 24q-1-8 10-10 0 9-10 10zM15 24l6-6"/>',
    size: [9, 4.5, 8],
    a: "#e8862a",
    b: "#b8321e",
    wide: true,
    num: 110,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const p = [q() * 1.9 - 0.95, q() * 1.94 - 0.97, q() * 1.9 - 0.95],
          a = q() * 2 * PI,
          y = q() * 1.4 - 0.7,
          c = mixC(A, B, q()),
          s = 0.7 + 0.5 * q();
        // a row of dots, widest in the middle; divided by the shape of the box
        for (let k = -3; k <= 3; k++)
          add(p[0] + k * 0.0068 * s * C(a), p[1] + k * 0.0136 * s * y, p[2] + k * 0.0077 * s * Si(a), 0.014 * s * (1 - (k * k) / 14), c.map((v) => v * (1 + k * 0.06)), 1, HARD);
      }
    },
  },
  sand: {
    n: "Sandstorm",
    kind: "Nature",
    icon: '<path d="M2 7h15q5 0 5-3M5 12h20M2 17h16q5 0 5 4M7 22h7M4 26h2M18 26h2M22 8h2"/>',
    size: [14, 4.5, 11],
    a: "#c98a52",
    b: "#e8c08a",
    wide: true,
    num: 150,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const y = q() ** 1.7 * 1.9 - 0.95,
          x = q() * 2 - 1,
          z = q() * 2 - 1,
          c = mixC(A, B, q());
        // thickest at the floor, in long clouds
        if (i % 2)
          for (let k = 0; k < 3; k++)
            add(x + k * 0.07, y + 0.03 * k, z, 0.3 + 0.12 * q(), c, 0.13 * (1.15 - 0.55 * (y + 1) * 0.9), SOFT);
        for (let j = 0; j < 3; j++) {
          const u = q() * 1.9 - 0.95,
            v = q() ** 1.4 * 1.9 - 0.95,
            w = q() * 2 - 1;
          for (let k = 0; k < 6; k++) add(u + k * 0.0022, v + k * 0.0006, w, 0.0048, c, 0.7 * (1 - k / 7), SOFT);
        }
      }
    },
  },
  wisps: {
    n: "Soul wisps",
    kind: "Magic",
    icon: '<path d="M8 25q-6-6 0-11t2-11q6 6 1 12t-3 10zM19 25q-4-5 0-8t1-9q5 6 1 9t-2 8z"/>',
    size: [2.4, 3.2, 2.4],
    a: "#f0fffb",
    b: "#58c8d8",
    num: 6,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5 * q()) / n) * 2 * PI,
          d = 0.2 + 0.5 * q(),
          turn = q() * 2 * PI,
          top = -0.1 + 1 * q(),
          l = 0.9 + 0.3 * q(),
          at = (t) => {
            const w = 0.05 + 0.22 * t;
            return [C(a) * d + C(turn + t * 7) * w, top - l * t, Si(a) * d + Si(turn + t * 7) * w];
          };
        add(...at(0), 0.24, B, 0.5, GLOW);
        add(...at(0), 0.1, A, 0.9, GLOW);
        for (let k = 0; k < 80; k++) {
          const t = k / 80;
          add(...at(t).map((v) => cl(v, -1, 1)), 0.075 * (1 - 0.75 * t), mixC(A, B, cl(t * 2, 0, 1)), 0.3 * (1 - t), GLOW);
          if (k % 5 == 0) add(...at(t).map((v) => cl(v, -1, 1)), 0.17, B, 0.09 * (1 - t), GLOW);
        }
      }
    },
  },
  heal: {
    n: "Healing glow",
    kind: "Magic",
    icon: '<path d="M12 10h4v4h4v4h-4v4h-4v-4H8v-4h4zM5 8V4M3 6h4M23 9V5M21 7h4"/>',
    size: [1.8, 2.8, 1.8],
    a: "#eaffd0",
    b: "#3cff7a",
    num: 70,
    make(add, n, q, A, B) {
      // a ring on the floor that lights up a soft column
      for (let i = 0; i < 60; i++) {
        const a = (i * 2 * PI) / 60;
        add(C(a) * 0.85, -0.97, Si(a) * 0.85, 0.09, B, 0.3, GLOW);
      }
      for (let i = 0; i < 9; i++) add(0, -0.8 + i * 0.17, 0, 0.75, B, 0.075 * (1 - i / 10), GLOW);
      for (let i = 0; i < n; i++) {
        const t = q(),
          a = q() * 2 * PI,
          d = 0.45 + 0.45 * q(),
          p = [C(a) * d, t * 1.9 - 0.95, Si(a) * d],
          s = (1 - 0.6 * t) * (0.6 + 0.6 * q());
        add(...p, 0.024 * s, A, 1, GLOW);
        add(...p, 0.1 * s, B, 0.55, GLOW);
        // some leave a line below them
        if (i % 3 == 0) for (let k = 1; k < 14; k++) add(p[0], Math.max(p[1] - k * 0.011, -1), p[2], 0.016 * s, B, 0.45 * (1 - k / 14), GLOW);
      }
    },
  },
  poison: {
    n: "Poison cloud",
    kind: "Magic",
    icon: '<path d="M6 22q-5-1-4-5t5-3q1-6 7-6t6 6q6-1 6 4t-5 4z"/><circle cx="11" cy="17" r="1.500"/><circle cx="17" cy="17" r="1.500"/><circle cx="9" cy="4" r="1.500"/><circle cx="19" cy="5" r="1"/>',
    size: [4, 1.1, 4],
    a: "#4f8f1e",
    b: "#b4e04a",
    num: 150,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const a = q() * 2 * PI,
          d = 0.85 * Math.sqrt(q()),
          y = q() ** 1.8 * (1.5 - d) - 0.85,
          p = [C(a) * d, y, Si(a) * d];
        if (i % 9) add(...p, 0.24 + 0.12 * q(), mixC(A, B, cl(0.5 * q() + 0.35 * (y + 1), 0, 1)), 0.34 * (1.15 - d), SOFT);
        else add(p[0], cl(y + 0.5, -1, 0.95), p[2], 0.03 + 0.04 * q(), B, 0.8, BUBBLE);
      }
    },
  },
  beams: {
    n: "Searchlights",
    kind: "Show",
    icon: '<path d="M6 25L2 3h7zM20 25L14 4l8-1zM4 25h5M18 25h5"/>',
    size: [8, 6, 2],
    a: "#ffffff",
    b: "#a8c8ff",
    num: 4,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const x = n > 1 ? (i / (n - 1)) * 1.3 - 0.65 : 0,
          to = cl(x + (q() - 0.5) * 1.1, -0.9, 0.9),
          z = q() * 1.6 - 0.8;
        add(x, -0.97, 0, 0.13, A, 1, GLOW);
        for (let k = 0; k < 110; k++) {
          const t = k / 110;
          add(x + (to - x) * t, -0.97 + 1.9 * t, z * t, 0.035 + 0.15 * t, mixC(A, B, t), (0.3 * (1 - t)) / (1 + 2.5 * t), GLOW);
        }
      }
    },
  },
  arcs: {
    n: "Electric arcs",
    kind: "Sci-fi",
    icon: '<circle cx="4" cy="14" r="2.500"/><circle cx="24" cy="14" r="2.500"/><path d="M6 13l4-5 3 5 3-6 2 5 4 1M6 15l4 4 3-3 4 5 2-5 3-1"/>',
    size: [4, 0.9, 0.9],
    a: "#ffffff",
    b: "#5aa8ff",
    aim: "right",
    span: true,
    num: 5,
    make(add, n, q, A, B) {
      for (const x of [-1, 1]) add(x, 0, 0, 0.4, B, 0.6, GLOW);
      for (let i = 0; i < n; i++) {
        // out from one end, crooked and bent to one side, and back together at the other
        const a = q() * 2 * PI,
          bow = 0.15 + 0.6 * q(),
          thin = i ? 0.5 + 0.4 * q() : 1,
          path = Array.from({ length: 25 }, (_, k) => {
            const w = Si((k / 24) * PI);
            return [k / 12 - 1, w * (C(a) * bow + (q() - 0.5) * 0.45), w * (Si(a) * bow + (q() - 0.5) * 0.45)];
          });
        for (let k = 0; k < 240; k++) {
          const p = mixC(path[(k / 10) | 0], path[((k / 10) | 0) + 1], (k % 10) / 10);
          add(...p, 0.03 * thin, A, 0.45, GLOW);
          if (k % 5 == 0) add(...p, 0.17 * thin, B, 0.2, GLOW);
        }
      }
    },
  },
  hologram: {
    n: "Hologram",
    kind: "Sci-fi",
    icon: '<path d="M12 24L3 5M16 24l9-19M10 25h8"/><ellipse cx="14" cy="5" rx="11" ry="2.500"/><ellipse cx="14" cy="11" rx="8" ry="2"/><ellipse cx="14" cy="17" rx="5" ry="1.500"/>',
    size: [2.2, 2.8, 2.2],
    a: "#d8fbff",
    b: "#25b4ff",
    num: 15,
    make(add, n, q, A, B) {
      const wide = (t) => 0.1 + 0.82 * t;
      add(0, -0.97, 0, 0.3, B, 0.8, GLOW);
      add(0, -0.97, 0, 0.12, A, 1, GLOW);
      // the light, and its edge
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        add(0, t * 1.93 - 0.97, 0, wide(t) * 1.15, B, 0.05 * (1.2 - t), GLOW);
      }
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5;
        for (let k = 0; k < 60; k++) {
          const t = k / 60;
          add(C(a) * wide(t), t * 1.93 - 0.97, Si(a) * wide(t), 0.02, B, 0.3 * (1 - t), GLOW);
        }
      }
      // lines around it, each with a gap where the picture is bad
      for (let i = 0; i < n; i++) {
        const t = 0.15 + (0.85 * (i + 0.6 * q())) / n,
          gap = q() * 2 * PI,
          l = 2 * PI - 1.6 * q(),
          m = Math.ceil(l * wide(t) * 30),
          s = 0.25 + 0.4 * q();
        for (let k = 0; k < m; k++) {
          const a = gap + (l * k) / m;
          add(C(a) * wide(t), t * 1.93 - 0.97, Si(a) * wide(t), 0.024, mixC(B, A, 0.4), s, GLOW);
        }
      }
    },
  },
  field: {
    n: "Force field",
    kind: "Sci-fi",
    icon: '<circle cx="14" cy="14" r="11.500"/><path d="M14 9l4.500 2.500v5L14 19l-4.500-2.500v-5zM14 9V2.500M18.500 11.500l5.500-3M18.500 16.500l5.500 3M14 19v6.500M9.500 16.500l-5.500 3M9.500 11.500l-5.500-3"/>',
    size: [3, 3, 3],
    a: "#c8f4ff",
    b: "#2a8cff",
    num: 3,
    make(add, n, q, A, B) {
      // a ball made of 20 triangles, each cut into n x n small ones. Lines from the middle
      // of every small one to its edges make hexagons.
      const g = (1 + Math.sqrt(5)) / 2,
        V = [-1, 1].flatMap((s) => [-g, g].flatMap((t) => [[0, s, t], [s, t, 0], [t, 0, s]])),
        near = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])) < 2.1,
        mid = (...p) => [0, 1, 2].map((i) => p.reduce((s, v) => s + v[i], 0) / p.length),
        dots = Math.ceil(20 / n),
        cell = (...p) => {
          const m = mid(...p),
            s = 0.2 + 0.6 * q() ** 2;
          for (let e = 0; e < 3; e++)
            for (let k = 0; k < dots; k++) {
              const d = mixC(m, mid(p[e], p[(e + 1) % 3]), (k + 0.5) / dots),
                l = 0.97 / Math.hypot(...d);
              add(...d.map((v) => v * l), 0.015, mixC(B, A, s), s, GLOW);
            }
        };
      V.forEach((a, i) =>
        V.forEach((b, j) =>
          V.forEach((c, k) => {
            if (!(i < j && j < k && near(a, b) && near(b, c) && near(a, c))) return;
            const at = (x, y) => a.map((v, i) => (v * (n - x - y) + b[i] * x + c[i] * y) / n);
            for (let x = 0; x < n; x++)
              for (let y = 0; x + y < n; y++) {
                cell(at(x, y), at(x + 1, y), at(x, y + 1));
                if (x + y < n - 1) cell(at(x + 1, y + 1), at(x + 1, y), at(x, y + 1));
              }
          }),
        ),
      );
      // the thin film, which is brightest along the edge
      for (let i = 0; i < 260; i++) {
        const y = 1 - (2 * (i + 0.5)) / 260,
          l = Math.sqrt(1 - y * y);
        add(C(i * 2.39996) * l * 0.95, y * 0.95, Si(i * 2.39996) * l * 0.95, 0.17, B, 0.07, GLOW);
      }
    },
  },
  aurora: {
    n: "Northern lights",
    kind: "Nature",
    icon: '<path d="M3 20q4-6 8-3t8-1 6-4M3 20V9M7 16V4M11 17V6M15 18V5M19 16V3M22 14V4M25 12V5"/>',
    size: [34, 14, 16],
    a: "#4dffa0",
    b: "#8a4dff",
    wide: true,
    num: 3,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const z = n > 1 ? (i / (n - 1)) * 1.3 - 0.65 : 0,
          [a, b, c, d] = [q(), q(), q(), q()].map((v) => v * 2 * PI),
          low = -0.3 + 0.3 * q();
        for (let j = 0; j < 150; j++) {
          // folds along the way, and rays that are brighter and taller than others
          const x = (j / 149) * 2 - 1,
            ray = 0.5 + 0.25 * Si(x * 31 + c) + 0.25 * Si(x * 53 + d),
            s = (0.35 + 0.65 * ray) * (1 - x * x) * (0.65 + 0.35 * Si(x * 5 + d)),
            h = 0.45 + 0.4 * ray,
            y = low + 0.1 * Si(x * 3 + b);
          for (let k = 0; k < 9; k++) {
            const t = k / 9;
            add(x, y + h * t, z + 0.22 * Si(x * 4 + a) + 0.07 * Si(x * 11 + b), 0.056, mixC(A, B, t ** 0.8), 0.36 * s * (1 - t) ** 1.4 * Math.min(1, t * 6 + 0.3), GLOW);
          }
        }
      }
    },
  },
  circle: {
    n: "Magic circle",
    kind: "Magic",
    icon: '<ellipse cx="14" cy="16" rx="12" ry="8"/><ellipse cx="14" cy="16" rx="8.500" ry="5.500"/><path d="M14 10.500l7 8H7zM14 21.500l7-8H7zM6 5v3M14 2v3M22 5v3"/>',
    size: [3.6, 0.9, 3.6],
    a: "#ffe9a8",
    b: "#ff6a1e",
    num: 14,
    make(add, n, q, A, B) {
      let i = 0;
      const dot = (x, z, s = 1) => {
          add(x, -0.94, z, 0.02 * s, A, 0.55, GLOW);
          if (i++ % 5 == 0) add(x, -0.9, z, 0.1, B, 0.22, GLOW);
        },
        line = ([x, z], [u, v], s) => {
          const m = Math.ceil(Math.hypot(u - x, v - z) / 0.02) || 1;
          for (let k = 0; k <= m; k++) dot(x + ((u - x) * k) / m, z + ((v - z) * k) / m, s);
        },
        ring = (d) => {
          const m = Math.ceil((2 * PI * d) / 0.02);
          for (let k = 0; k < m; k++) dot(C((k * 2 * PI) / m) * d, Si((k * 2 * PI) / m) * d);
        },
        turn = q() * PI,
        tip = (k) => [C(turn + (k * PI) / 3) * 0.7, Si(turn + (k * PI) / 3) * 0.7];
      [0.97, 0.73, 0.7, 0.33, 0.12].forEach(ring);
      for (let k = 0; k < 6; k++) line(tip(k), tip(k + 2));
      // runes: a few strokes between points in a small grid
      for (let k = 0; k < n; k++) {
        const a = turn + (k * 2 * PI) / n,
          at = () => {
            const u = (Math.floor(q() * 3) - 1) * 0.045,
              d = 0.85 + (Math.floor(q() * 3) - 1) * 0.065;
            return [C(a) * d - Si(a) * u, Si(a) * d + C(a) * u];
          };
        let p = [C(a) * 0.785, Si(a) * 0.785];
        line(p, [C(a) * 0.915, Si(a) * 0.915], 0.8);
        for (let j = 0; j < 3; j++) line(p, (p = at()), 0.8);
      }
      // light and sparks that rise from it
      add(0, -0.9, 0, 0.9, B, 0.12, GLOW);
      for (let k = 0; k < n * 5; k++) {
        const a = q() * 2 * PI,
          d = Math.sqrt(q()) * 0.95,
          t = q() ** 1.5;
        add(C(a) * d, t * 1.9 - 0.95, Si(a) * d, 0.018 * (1 - 0.5 * t), A, 0.8 * (1 - 0.6 * t), GLOW);
      }
    },
  },
  data: {
    n: "Data rain",
    kind: "Sci-fi",
    icon: '<path d="M4 3h3v4H4zM4 11h3M4 15h3v4H4zM12 7h3v4h-3zM12 15v4h3M12 23h3M20 3v4h3M20 11h3v4h-3zM21 19v5"/>',
    size: [9, 6, 3],
    a: "#e4ffe8",
    b: "#18d848",
    num: 34,
    make(add, n, q, A, B) {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.2 + 0.6 * q()) / n) * 1.94 - 0.97,
          z = q() * 1.9 - 0.95,
          len = 7 + Math.floor(q() * 12),
          low = q() * 1.3 - 0.95;
        // signs of 4 x 5 dots, the lowest is the newest; divided by the shape of the box
        for (let j = 0; j < len; j++) {
          const y = low + j * 0.088;
          if (y > 0.93) break;
          for (let k = 0; k < 20; k++)
            if (q() < 0.55)
              add(x + (k % 4) * 0.0085, y + (k >> 2) * 0.0128, z, 0.0088, j ? B : A, j ? 0.85 * (1 - j / len) : 1, GLOW);
        }
        add(x + 0.013, low + 0.026, z, 0.06, B, 0.4, GLOW);
      }
    },
  },
  underwater: {
    n: "Underwater",
    kind: "Nature",
    icon: '<path d="M2 4q3-3 6 0t6 0 6 0 6 0M9 8L4 22M15 8l-3 15"/><circle cx="21" cy="12" r="3"/><circle cx="18" cy="19" r="2"/><circle cx="23" cy="23" r="1.500"/>',
    size: [12, 7, 10],
    a: "#d8fbff",
    b: "#2f8fc0",
    wide: true,
    num: 130,
    make(add, n, q, A, B) {
      // rays from the surface, all with the same slant
      for (let i = 0; i < n / 16; i++) {
        const x = q() * 1.7 - 1,
          z = q() * 1.8 - 0.9,
          w = 0.05 + 0.07 * q();
        for (let k = 0; k < 60; k++) {
          const t = k / 60;
          add(x + 0.3 * t, 1 - 2 * t, z, w * (1 + t), mixC(A, B, t), 0.075 * (1 - t) ** 0.8, GLOW);
        }
      }
      // murky water
      for (let i = 0; i < n / 5; i++) add(q() * 2 - 1, q() * 1.8 - 0.9, q() * 2 - 1, 0.35 + 0.2 * q(), B, 0.09, SOFT);
      // bubbles in wobbling rows that grow on the way up
      for (let i = 0; i < n / 22; i++) {
        const x = q() * 1.7 - 0.85,
          z = q() * 1.7 - 0.85,
          a = q() * 2 * PI;
        for (let k = 0; k < 9; k++) {
          const t = (k + 0.7 * q()) / 9;
          add(x + 0.03 * Si(a + t * 9), t * 1.9 - 0.95, z + 0.03 * C(a + t * 9), (0.008 + 0.022 * t) * (0.6 + 0.8 * q()), A, 0.9, BUBBLE);
        }
      }
      for (let i = 0; i < n; i++) add(q() * 2 - 1, q() * 2 - 1, q() * 2 - 1, 0.003 + 0.004 * q(), A, 0.7, SOFT);
    },
  },
  // put where the user clicks, see holeAt() in build.js; its underside is on the surface
  hole: {
    n: "Bullet hole",
    kind: "Action",
    icon: '<circle cx="14" cy="14" r="4"/><path d="M14 10l-1-8M17 11l6-6M18 15l8 2M16 18l3 7M12 18l-5 6M10 15l-8 1M11 11L5 6"/>',
    size: [0.4, 0.07, 0.4],
    a: "#c9c2b6",
    b: "#0b0908",
    num: 7,
    make(add, n, q, A, B) {
      add(0, -0.5, 0, 1.1, B, 0.45, SOFT);
      // cracks
      for (let i = 0; i < n; i++) {
        let a = ((i + 0.7 * q()) / n) * 2 * PI;
        const l = 0.55 + 0.45 * q();
        for (let k = 0; k < 26; k++) {
          const t = k / 26,
            d = 0.25 + (l - 0.25) * t;
          a += (q() - 0.5) * 0.09;
          add(C(a) * d, -0.7, Si(a) * d, 0.1 * (1 - 0.75 * t), B, 0.9, HARD);
        }
      }
      // torn edge around the hole
      for (let i = 0; i < 26; i++) {
        const a = (i * 2 * PI) / 26,
          d = 0.3 + 0.05 * q();
        add(C(a) * d, 0, Si(a) * d, 0.16 + 0.07 * q(), A.map((v) => v * (0.6 + 0.4 * q())), 1, HARD);
      }
      for (let i = 0; i < 12; i++) add(C(i) * 0.12, 0.6, Si(i) * 0.12, 0.32, B, 1, HARD);
    },
  },
  // built by the user: how the dots move, what they look like, tail, fall and spread
  own: {
    n: "Own effect",
    icon: '<path d="M14 5v18M5 14h18"/><circle cx="6" cy="6" r="2"/><circle cx="22" cy="6" r="2"/><circle cx="6" cy="22" r="2"/><circle cx="22" cy="22" r="2"/>',
    size: [2.4, 2.4, 2.4],
    a: "#fff3b0",
    b: "#ff5fd7",
    more: { m: "burst", d: "glow", t: 0.4, g: 0, w: 0.6 },
    num: 80,
    make(add, n, q, A, B, f) {
      const [kind, size, power] = DOTS[f.d].is,
        tail = Math.round(f.t * 10),
        // glowing dots in a tail add up, and would turn white
        p = kind == GLOW ? power / (1 + tail * 0.3) : power;
      for (let i = 0; i < n; i++) {
        const go = MOVES[f.m].go(q, f.w),
          t = q(),
          r = size * (0.6 + 0.8 * q()),
          c = q();
        for (let k = 0; k <= tail; k++) {
          const u = t - k * 0.016;
          if (u < 0) break;
          const [x, y, z] = go(u);
          add(cl(x, -1, 1), cl(y - f.g * u * u * 1.6, -1, 1), cl(z, -1, 1), r * (1 - k * 0.07), mixC(A, B, cl(c * 0.6 + k * 0.06, 0, 1)), p * (1 - k * 0.08), kind);
        }
      }
    },
  },
};
// ADD A MOVEMENT: go() gets random numbers and the spread from 0 to 1, and returns where
// a dot is at time t from 0 to 1.
const MOVES = {
  burst: {
    n: "Bursts out",
    go(q, w) {
      const y = q() * 2 - 1,
        a = q() * 2 * PI,
        l = Math.sqrt(1 - y * y),
        v = 1 - w * q();
      return (t) => [C(a) * l * v * t, y * v * t, Si(a) * l * v * t];
    },
  },
  rise: {
    n: "Rises",
    go(q, w) {
      const x = (q() * 2 - 1) * (0.1 + 0.9 * w),
        z = (q() * 2 - 1) * (0.1 + 0.9 * w),
        a = q() * 2 * PI;
      return (t) => [x + 0.06 * Si(a + t * 9), t * 2 - 1, z + 0.06 * C(a + t * 9)];
    },
  },
  jet: {
    n: "Shoots up",
    go(q, w) {
      const a = q() * 2 * PI,
        v = w * Math.sqrt(q());
      return (t) => [C(a) * v * t, t * 2 - 1, Si(a) * v * t];
    },
  },
  ring: {
    n: "Goes in a ring",
    go(q, w) {
      const a = q() * 2 * PI,
        d = 0.95 - 0.8 * w * q(),
        y = (q() - 0.5) * w * 0.5;
      return (t) => [C(a + t * 3) * d, y, Si(a + t * 3) * d];
    },
  },
  spiral: {
    n: "Spirals up",
    go(q, w) {
      const a = Math.floor(q() * 3) * ((2 * PI) / 3),
        j = [q(), q(), q()].map((v) => (v - 0.5) * 0.3 * w);
      return (t) => [C(a + t * 9) * (0.8 - 0.4 * t) + j[0], t * 1.9 - 0.95 + j[1], Si(a + t * 9) * (0.8 - 0.4 * t) + j[2]];
    },
  },
  fill: {
    n: "Floats everywhere",
    go(q, w) {
      const [x, y, z] = [q(), q(), q()].map((v) => v * 2 - 1),
        a = q() * 2 * PI;
      return (t) => [x + C(a) * w * 0.4 * t, y, z + Si(a) * w * 0.4 * t];
    },
  },
};
// what the dots of an own effect look like: kind, size and strength
const DOTS = {
  glow: { n: "Glowing", is: [GLOW, 0.05, 0.7] },
  soft: { n: "Smoke", is: [SOFT, 0.24, 0.35] },
  hard: { n: "Solid", is: [HARD, 0.035, 1] },
  bubble: { n: "Bubbles", is: [BUBBLE, 0.1, 0.9] },
};
// standard settings: n amount, r particle size, s strength, v variation, and for an own
// effect m movement, d dots, t tail, g fall, w spread
const fx0 = (k) => ({ k, a: FX[k].a, b: FX[k].b, n: 1, r: 1, s: 1, v: 1, ...FX[k].more });
const fxObj = (k) =>
  Object.assign(O("fx", [0, FX[k].size[1] / 2, 0], FX[k].size.map((v) => v / 2), "Plastic"), {
    fx: fx0(k),
  });
const nameOf = (o) =>
  o.type == "fx" ? FX[o.fx.k].n : o.scat ? "Scattered " + kitName(o.scat.of).toLowerCase() : TY[o.type];
// what is copied by a scatter
const kitName = (a) => (a.length > 1 && a[0].gn) || a[0].n || nameOf(a[0]);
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
            f = Math.max(1 / (1 + q * L.k) - 0.0025, 0) * 0.5;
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
    f,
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
