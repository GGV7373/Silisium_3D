//! The particles of effects. js/shapes/effects.js has their names, icons, colors and sizes.
//! ADD AN EFFECT: write a function here, add it to make(), and add an entry to FX in js/shapes/effects.js.
use crate::{
    PI, V3, cl, mix, scale,
    scene::{Lamp, Read},
};
use std::cell::Cell;

/// Numbers per particle: x, y, z, radius, red, green, blue, strength, kind
pub const PN: usize = 9;
type Particle = [f64; PN];
// particle kinds: cloudy and lit by the sun, adds light, small solid disc, bubble
const SOFT: f64 = 0.0;
const GLOW: f64 = 1.0;
const HARD: f64 = 2.0;
const BUBBLE: f64 = 3.0;
const WHITE: V3 = [1.0; 3];

/// Where the effect is, how it is lit, and the particles so far
struct Add {
    p: V3,
    s: V3,
    r: [f64; 9],
    light: V3,
    lamps: Vec<Lamp>,
    size: f64,
    strength: f64,
    out: Vec<Particle>,
}
impl Add {
    /// Adds a particle. `at` goes from -1 to 1 inside the box, then its radius, color, strength and kind
    fn dot(&mut self, at: V3, r: f64, mut c: V3, a: f64, kind: f64) {
        let [x, y, z] = [0, 1, 2].map(|k| at[k] * self.s[k]);
        let p = [0, 1, 2].map(|k| self.p[k] + self.r[k * 3] * x + self.r[k * 3 + 1] * y + self.r[k * 3 + 2] * z);
        let a = a * self.strength;
        if kind != GLOW {
            let mut l = self.light;
            for lamp in &self.lamps {
                // fades like in trace(); half, since a cloud catches light from all sides
                let (from, part) = lamp.to_air(p);
                let q: f64 = (0..3).map(|k| (from[k] - p[k]).powi(2)).sum();
                let f = (1.0 / (1.0 + q * lamp.k) - 0.0025).max(0.0) * 0.5;
                let away = if q == 0.0 { 1.0 } else { q.sqrt() };
                let f = f * part * lamp.aimed([0, 1, 2].map(|k| (from[k] - p[k]) / away));
                for k in 0..3 {
                    l[k] += lamp.c[k] * f;
                }
            }
            c = [0, 1, 2].map(|k| (c[k] * l[k]).min(1.0));
        }
        let a = if kind == GLOW { a } else { a.min(1.0) };
        self.out.push([p[0], p[1], p[2], r * self.size, c[0], c[1], c[2], a, kind]);
    }
}
/// 0, 1, 2 and so on, below n
fn to(n: f64) -> impl Iterator<Item = f64> {
    (0..n.max(0.0).ceil() as u32).map(f64::from)
}
fn at(x: f64, y: f64, z: f64) -> V3 {
    [x, y, z]
}
fn inside(p: V3, by: f64) -> V3 {
    p.map(|v| cl(v, -by, by))
}
/// cosine and sine
fn round(a: f64) -> [f64; 2] {
    [a.cos(), a.sin()]
}

/// `n` is the number of steps. q() gives random numbers from 0 to 1, always the same for the same settings
fn make(name: &str, add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3, own: [f64; 3]) {
    let mut words = name.split(' ');
    match words.next().unwrap() {
        "smoke" => smoke(add, n, q, a, b),
        "fog" => fog(add, n, q, a, b),
        "dust" => dust(add, n, q, a, b),
        "flames" => flames(add, n, q, a, b),
        "sparks" => sparks(add, n, q, a, b),
        "flash" => flash(add, n, a, b),
        "explosion" => explosion(add, n, q, a, b),
        "muzzle" => muzzle(add, n, q, a, b),
        "tracers" => tracers(add, n, q, a, b),
        "shockwave" => shockwave(add, n, q, a, b),
        "debris" => debris(add, n, q, a, b),
        "splatter" => splatter(add, n, q, a, b),
        "fireball" => fireball(add, n, q, a, b),
        "lightning" => lightning(add, n, q, a, b),
        "laser" => laser(add, n, q, a, b),
        "magic" => magic(add, n, q, a, b),
        "fireflies" => fireflies(add, n, q, a, b),
        "bubbles" => bubbles(add, n, q, a, b),
        "snow" => snow(add, n, q, a, b),
        "rain" => rain(add, n, q, a, b),
        "confetti" => confetti(add, n, q, a, b),
        "blast" => blast(add, n, q, a, b),
        "splash" => splash(add, n, q, a, b),
        "steam" => steam(add, n, q, a, b),
        "welding" => welding(add, n, q, a, b),
        "rocket" => rocket(add, n, q, a, b),
        "speed" => speed(add, n, q, a, b),
        "meteor" => meteor(add, n, q, a, b),
        "fireworks" => fireworks(add, n, q, a, b),
        "portal" => portal(add, n, q, a, b),
        "galaxy" => galaxy(add, n, q, a, b),
        "warp" => warp(add, n, q, a, b),
        "embers" => embers(add, n, q, a, b),
        "leaves" => leaves(add, n, q, a, b),
        "sand" => sand(add, n, q, a, b),
        "wisps" => wisps(add, n, q, a, b),
        "heal" => heal(add, n, q, a, b),
        "poison" => poison(add, n, q, a, b),
        "beams" => beams(add, n, q, a, b),
        "arcs" => arcs(add, n, q, a, b),
        "hologram" => hologram(add, n, q, a, b),
        "field" => field(add, n, q, a, b),
        "aurora" => aurora(add, n, q, a, b),
        "circle" => circle(add, n, q, a, b),
        "data" => data(add, n, q, a, b),
        "underwater" => underwater(add, n, q, a, b),
        "curl" => curl(add, n, q, a, b),
        "motes" => motes(add, n, q, a, b),
        "papers" => papers(add, n, q, a, b),
        "hole" => hole(add, n, q, a, b),
        "own" => own_effect(add, n, q, a, b, [words.next().unwrap(), words.next().unwrap()], own),
        k => panic!("there is no effect {k}"),
    }
}
fn smoke(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let t = (i + q()) / n;
        let w = 0.1 + 0.6 * t;
        let x = (q() + q() - 1.0) * w + 0.35 * t * t;
        let z = (q() + q() - 1.0) * w;
        let c = mix(a, b, cl(t + q() * 0.4 - 0.2, 0.0, 1.0));
        add.dot(at(x, t * 2.0 - 1.0, z), 0.16 + 0.34 * t, c, 0.42 * (1.0 - t).powf(0.7), SOFT);
    }
}
fn fog(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        add.dot(at(q() * 2.0 - 1.0, q() * 1.2 - 1.0, q() * 2.0 - 1.0), 0.35 + 0.35 * q(), mix(a, b, q()), 0.16, SOFT);
    }
}
fn dust(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // a cloud kicked up from the ground: a low ring of puffs, and grains above it
    for i in to(n) {
        let [x, z] = round(q() * 2.0 * PI);
        let d = q().powf(0.6);
        let c = mix(a, b, q());
        if i % 3.0 != 0.0 {
            let p = at(x * d * 0.8, -0.9 + q() * (0.4 + 0.7 * d), z * d * 0.8);
            add.dot(p, 0.14 + 0.2 * d, c, 0.3 * (1.1 - 0.6 * d), SOFT);
        } else {
            add.dot(at(x * d, q().powf(1.5) * 1.9 - 0.95, z * d), 0.008 + 0.012 * q(), c, 0.9, HARD);
        }
    }
}
fn flames(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let t = q().powf(1.3);
        let w = 0.6 * (1.0 - t) + 0.06;
        let p = at((q() + q() - 1.0) * w, t * 2.0 - 1.0, (q() + q() - 1.0) * w);
        add.dot(p, 0.3 * (1.0 - t) + 0.05, mix(a, b, cl(t * 1.3, 0.0, 1.0)), 0.3, GLOW);
    }
}
fn sparks(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(0.0, -0.95, 0.0), 0.35, b, 0.5, GLOW);
    for _ in to(n) {
        let [x, z] = round(q() * 2.0 * PI);
        let v = 0.25 + 0.75 * q();
        let up = 1.9 + 1.7 * q();
        let s = 0.15 + 0.85 * q();
        for k in to(9.0) {
            let t = s - k * 0.018;
            if t < 0.0 {
                break;
            }
            let p = at(x * v * t, -1.0 + up * t - 1.9 * t * t, z * v * t);
            add.dot(p, 0.034 * (1.0 - k * 0.08), mix(a, b, cl(k / 5.0, 0.0, 1.0)), 0.42 * (1.0 - k / 10.0), GLOW);
        }
    }
}
fn flash(add: &mut Add, n: f64, a: V3, b: V3) {
    add.dot([0.0; 3], 1.0, b, 0.35, GLOW);
    add.dot([0.0; 3], 0.42, a, 1.0, GLOW);
    // three stars across each other, so it is a star from every side, also in mirrors.
    // Where two of them share an arm it is only drawn once.
    let mut arms: Vec<V3> = Vec::new();
    for j in 0..3 {
        for i in to(n) {
            let [y, x] = round(i * 2.0 * PI / n);
            let l = if i % 2.0 != 0.0 { 0.55 } else { 1.0 };
            let p = [x * l, y * l, 0.0];
            let p = [0, 1, 2].map(|k| p[(k + j) % 3]);
            // the last one of those that are the same
            match arms.iter_mut().find(|o| (0..3).all(|k| (o[k] - p[k]).abs() < 1e-6)) {
                Some(o) => *o = p,
                None => arms.push(p),
            }
        }
    }
    for p in arms {
        for k in to(34.0) {
            let t = k / 34.0;
            add.dot(scale(p, t), 0.075 * (1.0 - t) + 0.012, mix(a, b, t), 0.45, GLOW);
        }
    }
}
fn explosion(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot([0.0; 3], 0.6, a, 0.7, GLOW);
    for _ in to(n) {
        let y = q() * 2.0 - 1.0;
        let [x, z] = round(q() * 2.0 * PI);
        let l = (1.0 - y * y).sqrt();
        let d = q().cbrt();
        let s = q();
        let p = [x * l, y, z * l];
        if s < 0.4 {
            add.dot(scale(p, 0.35 + 0.4 * d), 0.24, mix([0.16, 0.12, 0.13], b, 0.25 * q()), 0.4, SOFT);
        } else if s < 0.82 {
            add.dot(scale(p, 0.62 * d), 0.2, mix(a, b, d), 0.42, GLOW);
        } else {
            for k in to(10.0) {
                let c = mix(a, b, k / 10.0);
                add.dot(scale(p, 0.72 + 0.27 * d - k * 0.022), 0.03 * (1.0 - k * 0.07), c, 0.8, GLOW);
            }
        }
    }
}
fn muzzle(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(-0.85, 0.0, 0.0), 0.34, a, 1.0, GLOW);
    add.dot(at(-0.6, 0.0, 0.0), 0.8, b, 0.3, GLOW);
    // the jet: narrow at the barrel, then wide, then a point
    for i in to(n) {
        let t = (i + q()) / n;
        let w = 0.2 * (PI * (t * 1.2 + 0.12).min(1.0)).sin();
        let p = at(-0.95 + 1.85 * t, (q() - 0.5) * w, (q() - 0.5) * w);
        add.dot(p, 0.06 + w * 1.1, mix(a, b, cl(t * 1.4 - 0.2, 0.0, 1.0)), 0.4, GLOW);
    }
    // flames out of the sides, leaning forward
    let turn = q() * PI;
    for i in to(5.0) {
        let [y, z] = round(turn + i * 2.0 * PI / 5.0);
        let l = 0.6 + 0.35 * q();
        for k in to(16.0) {
            let t = k / 16.0;
            let p = at(-0.8 + 0.4 * t * l, y * l * t, z * l * t);
            add.dot(p, 0.15 * (1.0 - t) + 0.03, mix(a, b, t), 0.4, GLOW);
        }
    }
    for _ in to(n / 5.0) {
        let [y, z] = round(q() * 2.0 * PI);
        let w = 0.2 + 0.6 * q();
        let s = 0.4 + 0.55 * q();
        for k in to(7.0) {
            let t = s - k * 0.011;
            add.dot(at(-0.9 + 1.8 * t, y * w * t, z * w * t), 0.03 * (1.0 - k * 0.1), mix(a, b, k / 7.0), 0.7, GLOW);
        }
    }
}
fn tracers(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let x = -0.78 + 1.74 * (i + 0.8 * q()) / n;
        let y = (q() - 0.5) * 0.9;
        let z = (q() - 0.5) * 0.9;
        add.dot(at(x, y, z), 0.24, b, 0.5, GLOW);
        for k in to(26.0) {
            let c = mix(a, b, cl(k / 14.0, 0.0, 1.0));
            add.dot(at(x - k * 0.0085, y, z), 0.085 * (1.0 - k * 0.03), c, 0.75 * (1.0 - k / 28.0), GLOW);
        }
    }
}
fn shockwave(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let [x, z] = round((i + q()) / n * 2.0 * PI);
        let c = mix(a, b, q());
        // the front, which is thick and rolls up, and thin dust that is left behind it
        if i % 4.0 != 0.0 {
            let d = 0.82 + 0.09 * (q() + q() - 1.0);
            add.dot(at(x * d, -0.7 + 1.2 * q().powf(1.5), z * d), 0.13 + 0.09 * q(), c, 0.36, SOFT);
        } else {
            let d = 0.35 + 0.4 * q();
            for k in to(5.0) {
                let p = at(x * (d + k * 0.035), -0.85, z * (d + k * 0.035));
                add.dot(p, 0.07, c, 0.07 + 0.2 * d * d, SOFT);
            }
        }
        if i % 3.0 == 0.0 {
            let d = 0.86 + 0.12 * q();
            add.dot(at(x * d, -0.8 + 1.7 * q().powi(2), z * d), 0.007 + 0.009 * q(), a, 1.0, HARD);
        }
    }
}
fn debris(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let [x, z] = round(q() * 2.0 * PI);
        let out = 0.25 + 0.65 * q();
        let up = 1.7 + 1.9 * q();
        let fly = |t: f64| at(x * out * t, -0.95 + up * t - 1.75 * t * t, z * out * t);
        let t = 0.35 + 0.65 * q();
        let s = 0.022 + 0.05 * q().powi(2);
        // two pieces of rock for each one of metal
        let c = if i % 3.0 != 0.0 { a } else { b };
        let p = inside(fly(t), 0.93);
        // a rough lump: small discs in different shades
        for _ in 0..9 {
            let e = [q(), q(), q()].map(|v| (v - 0.5) * s * 1.7);
            let size = s * (0.35 + 0.35 * q());
            let shade = cl(0.7 + e[1] / s * 0.6, 0.25, 1.2);
            add.dot([0, 1, 2].map(|j| p[j] + e[j]), size, scale(c, shade), 1.0, HARD);
        }
        // dust behind it
        for k in to(9.0).skip(1) {
            add.dot(fly(t - k * 0.028), s * (0.7 + k * 0.1), mix(a, WHITE, 0.3), 0.2 * (1.0 - k / 10.0), SOFT);
        }
    }
}
fn splatter(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // where a drop is after time t, thrown to the right and pulled down
    let throw = || {
        let [y, z] = round(q() * 2.0 * PI);
        let w = 0.75 * q().powf(0.7);
        let v = 0.8 + 1.1 * q();
        move |t: f64| at(-1.0 + v * t, y * w * t + 0.9 * t - 1.2 * t * t, z * w * t)
    };
    let mut dot = |p: V3, r: f64, c: V3| add.dot(inside(p, 0.97), r, c, 1.0, HARD);
    for i in to(n) {
        let fly = throw();
        let c = mix(a, b, q());
        let t = 0.1 + 0.9 * q();
        if i % 6.0 != 0.0 {
            let r = 0.014 + 0.04 * q().powi(3);
            dot(fly(t), r, c);
            continue;
        }
        // a string that gets thin, with beads and a heavy drop in front
        let l = 0.25 + 0.3 * q();
        for k in to(60.0) {
            let u = t - l * k / 60.0;
            if u < 0.0 {
                break;
            }
            let r = if k > 0.0 { 0.02 * (1.0 - k / 75.0) } else { 0.042 };
            dot(fly(u), r * (1.0 + 0.35 * (k * 0.7).sin()), c);
        }
    }
    // most of it is where it started
    for _ in to(n / 2.0) {
        dot(throw()(0.16 * q()), 0.02 + 0.05 * q(), mix(a, b, q()));
    }
}
fn fireball(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    let x0 = 0.62;
    add.dot(at(x0, 0.0, 0.0), 0.62, b, 0.5, GLOW);
    add.dot(at(x0, 0.0, 0.0), 0.42, a, 0.9, GLOW);
    for i in to(n) {
        let t = q().powf(1.3);
        let [y, z] = round(q() * 2.0 * PI);
        let w = 0.55 * (1.0 - t).powf(0.8) * q().sqrt();
        let p = at(x0 - 1.55 * t, y * w, z * w);
        if i % 6.0 == 0.0 {
            // dots torn loose
            for k in to(5.0) {
                let p = at(p[0] - k * 0.012, p[1] * 1.6, p[2] * 1.6);
                add.dot(p, 0.03 * (1.0 - k * 0.15), mix(a, b, k / 5.0), 0.7, GLOW);
            }
        } else if i % 6.0 == 1.0 && t > 0.35 {
            add.dot(p, 0.2, mix([0.13, 0.1, 0.1], b, 0.15), 0.25, SOFT);
        } else {
            add.dot(p, 0.3 * (1.0 - t) + 0.07, mix(a, b, cl(t * 1.6 + 0.15, 0.0, 1.0)), 0.3, GLOW);
        }
    }
}
fn lightning(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // from p towards the floor in crooked steps; w is the thickness
    let mut bolt = |p: V3, dir: f64, steps: usize, w: f64| {
        let mut path = vec![p];
        for i in 0..steps {
            let o = path[i];
            let e = at(
                cl(o[0] + dir + (q() - 0.5) * 0.36, -1.0, 1.0),
                o[1] - 0.1,
                cl(o[2] + (q() - 0.5) * 0.3, -1.0, 1.0),
            );
            path.push(e);
            for k in to(12.0) {
                let m = mix(o, e, k / 12.0);
                add.dot(m, 0.036 * w, a, 0.4, GLOW);
                if k % 6.0 == 0.0 {
                    add.dot(m, 0.24 * w, b, 0.2, GLOW);
                }
            }
        }
        path
    };
    let main = bolt(at(0.0, 1.0, 0.0), 0.0, 20, 1.0);
    for _ in to(n) {
        let from = main[2 + (q() * 12.0) as usize];
        let dir = if q() < 0.5 { -0.09 } else { 0.09 };
        bolt(from, dir, 4 + (q() * 5.0) as usize, 0.6);
    }
}
fn laser(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(0.0, -1.0, 0.0), 0.3, WHITE, 0.6, GLOW);
    for i in to(n) {
        let u = if n > 1.0 { i / (n - 1.0) } else { 0.5 };
        let c = mix(a, b, u);
        let z = q() * 1.6 - 0.8;
        for k in to(130.0) {
            let t = k / 130.0;
            let p = at((u * 2.0 - 1.0) * t, t * 2.0 - 1.0, z * t);
            let f = 1.0 - t * 0.6;
            add.dot(p, 0.03, mix(c, WHITE, 0.5), 0.6 * f, GLOW);
            if k % 4.0 == 0.0 {
                add.dot(p, 0.13, c, 0.2 * f, GLOW);
            }
        }
    }
}
fn magic(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let t = i / n;
        let [x, z] = round(t * 5.0 * PI + i % 2.0 * PI);
        let w = 0.85 - 0.5 * t;
        let j = || (q() - 0.5) * 0.14;
        let p = at(x * w + j(), t * 1.9 - 0.95, z * w + j());
        let c = mix(a, b, q());
        add.dot(p, 0.035 + 0.045 * q(), c, 0.75, GLOW);
        if i % 7.0 != 0.0 {
            continue;
        }
        // a four-pointed star
        for k in -5..=5 {
            let s = k as f64 * 0.028;
            let r = 0.034 * (1.0 - (k as f64).abs() / 7.0);
            add.dot(at(p[0] + s, p[1], p[2]), r, c, 0.5, GLOW);
            add.dot(at(p[0], p[1] + s, p[2]), r, c, 0.5, GLOW);
        }
        add.dot(p, 0.2, c, 0.35, GLOW);
    }
}
fn fireflies(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 2.0 - 1.0, q() * 1.9 - 0.9, q() * 2.0 - 1.0);
        let s = 0.7 + 0.6 * q();
        add.dot(p, 0.022 * s, a, 1.0, GLOW);
        add.dot(p, 0.1 * s, b, 0.5, GLOW);
    }
}
fn bubbles(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 1.8 - 0.9, q() * 1.8 - 0.85, q() * 1.8 - 0.9);
        add.dot(p, 0.05 + 0.15 * q().powi(2), mix(a, b, q()), 0.9, BUBBLE);
    }
}
fn snow(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 2.0 - 1.0, q() * 2.0 - 1.0, q() * 2.0 - 1.0);
        add.dot(p, 0.008 + 0.011 * q(), mix(a, b, q()), 1.0, SOFT);
    }
}
fn rain(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 1.9 - 0.95, q() * 1.8 - 0.8, q() * 1.9 - 0.95);
        let c = mix(a, b, q());
        for k in to(9.0) {
            add.dot(at(p[0] + k * 0.0018, p[1] + k * 0.0125, p[2]), 0.0085, c, 0.5 * (1.0 - k / 10.0), SOFT);
        }
    }
}
fn confetti(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    let cs = [a, b, [0.1, 0.8, 0.85], [0.45, 0.35, 0.95], WHITE];
    for _ in to(n) {
        let p = at(q() * 2.0 - 1.0, q() * 1.96 - 0.96, q() * 2.0 - 1.0);
        add.dot(p, 0.018 + 0.016 * q(), cs[(q() * 5.0) as usize], 1.0, HARD);
    }
}
fn blast(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(-0.95, 0.0, 0.0), 0.22, a, 0.7, GLOW);
    for i in to(n) {
        let t = q().powf(0.7);
        let [y, z] = round(q() * 2.0 * PI);
        let w = (0.04 + 0.7 * t) * q().sqrt();
        let p = at(-0.95 + 1.7 * t, y * w, z * w);
        if i % 5.0 == 0.0 && t > 0.5 {
            add.dot(p, 0.26 * t, mix([0.13, 0.1, 0.1], b, 0.2), 0.3, SOFT);
        } else if i % 5.0 == 1.0 {
            for k in to(6.0) {
                let p = at(p[0] - k * 0.012, p[1] * (1.2 - k * 0.015), p[2] * (1.2 - k * 0.015));
                add.dot(p, 0.026 * (1.0 - k * 0.12), mix(a, b, k / 6.0), 0.7, GLOW);
            }
        } else {
            let c = mix(a, b, cl(t * 1.2 - 0.1 + 0.3 * q(), 0.0, 1.0));
            add.dot(p, 0.07 + 0.26 * t, c, 0.36 * (1.1 - 0.6 * t), GLOW);
        }
    }
}
fn splash(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // A thin wall of water that leans outwards, with a wavy rim. Drops leave the tops.
    let tops = (n * 0.65 + 0.5).floor().max(5.0);
    let turn = q() * 6.0;
    let tall: Vec<f64> = to(tops).map(|_| 0.75 + 0.45 * q()).collect();
    // how high the rim is at angle a, highest at the tops
    let rim = |a: f64| {
        let k = (a / 2.0 / PI * tops + tops) % tops;
        let i = k.floor();
        let f = k - i;
        let e = f * f * (3.0 - 2.0 * f);
        let i = i as usize;
        (tall[i] * (1.0 - e) + tall[(i + 1) % tall.len()] * e) * (0.62 + 0.38 * (f * 2.0 * PI).cos().powi(3))
    };
    let wall = |a: f64, y: f64| {
        let d = 0.42 + 0.3 * y.powf(1.7);
        let [x, z] = round(a + turn);
        at(x * d, -0.97 + y, z * d)
    };
    for _ in to(n * 110.0) {
        let e = q() * 2.0 * PI;
        let t = q();
        let y = rim(e) * t;
        // see-through at the bottom, whiter towards the rim
        add.dot(wall(e, y), 0.05, mix(b, a, 0.15 + 0.6 * t * t + 0.25 * q()), 0.2 + 0.2 * t, SOFT);
    }
    // the rim is thicker, since the water gathers there
    for i in to(n * 22.0) {
        let e = i / n / 22.0 * 2.0 * PI;
        add.dot(wall(e, rim(e)), 0.026, mix(b, a, 0.75 + 0.25 * q()), 0.75, HARD);
    }
    for i in to(tops) {
        let e = i / tops * 2.0 * PI;
        // a string of drops, larger the closer they are to the rim
        for k in to(6.0) {
            let p = wall(e + 0.04 * k * (q() - 0.5), tall[i as usize] + 0.03 + k * (0.055 + 0.05 * q()));
            let r = 0.036 * (1.0 - k * 0.13) * (0.7 + 0.5 * q());
            add.dot(at(p[0], p[1].min(0.96), p[2]), r, mix(b, a, 0.7 + 0.3 * q()), 0.95, HARD);
        }
    }
    for _ in to(n) {
        // drops thrown further out, rings on the water, and mist in the middle
        for _ in 0..3 {
            let [x, z] = round(q() * 2.0 * PI);
            let d = 0.6 + 0.36 * q();
            add.dot(at(x * d, -0.8 + 1.3 * q() * (1.3 - d), z * d), 0.012 + 0.016 * q(), a, 0.95, HARD);
        }
        for k in 0..18 {
            let [x, z] = round(q() * 2.0 * PI);
            let d = if k % 2 != 0 { 0.92 } else { 0.66 };
            add.dot(at(x * d, -0.97, z * d), 0.06, a, 0.28, SOFT);
        }
        add.dot(at((q() - 0.5) * 0.7, -0.92 + 0.35 * q(), (q() - 0.5) * 0.7), 0.2, a, 0.14, SOFT);
    }
}
fn steam(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let t = (i + q()) / n;
        let [y, z] = round(q() * 2.0 * PI);
        let w = (0.03 + 0.62 * t.powf(1.3)) * q().sqrt();
        let p = at(-0.98 + 1.8 * t, y * w + 0.25 * t.powi(3), z * w);
        add.dot(p, 0.05 + 0.33 * t, mix(a, b, q()), 0.6 * (1.0 - t).powf(1.2) + 0.03, SOFT);
    }
}
fn welding(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(-0.8, 0.3, 0.0), 0.45, [0.55, 0.75, 1.0], 0.5, GLOW);
    add.dot(at(-0.8, 0.3, 0.0), 0.13, WHITE, 1.0, GLOW);
    for _ in to(n) {
        let v = 0.5 + 1.2 * q();
        let side = (q() - 0.5) * 1.1;
        let up = 0.9 * q() - 0.1;
        // when it lands, and how fast it leaves the floor again
        let land = (up + (up * up + 4.0 * 2.6 * 1.26).sqrt()) / 5.2;
        let back = 0.45 * (5.2 * land - up);
        let s = (0.1 + 0.9 * q()) * (land + back / 2.6);
        for k in to(12.0) {
            let t = s - k * 0.012;
            let u = t - land;
            if t < 0.0 {
                break;
            }
            let y = if u < 0.0 { 0.3 + up * t - 2.6 * t * t } else { -0.96 + back * u - 2.6 * u * u };
            let p = at(cl(-0.8 + v * t, -1.0, 1.0), y, cl(side * t, -1.0, 1.0));
            let c = mix(a, b, cl(k / 7.0, 0.0, 1.0));
            add.dot(p, 0.024 * (1.0 - k * 0.06), c, 0.6 * (1.0 - k / 13.0), GLOW);
        }
    }
}
fn rocket(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let t = (i + q()) / n;
        let [x, z] = round(q() * 2.0 * PI);
        let w = (0.34 + 0.3 * (PI * (t * 1.3).min(1.0)).sin()) * (1.0 - t).powf(0.6) * q().sqrt();
        let c = mix(a, b, cl(t * 3.0 - 0.3, 0.0, 1.0));
        add.dot(at(x * w, 0.97 - 1.9 * t, z * w), 0.16 + 0.12 * (1.0 - t), c, 0.1 + 0.06 * t, GLOW);
    }
    // the bright rings, closer and weaker further down
    for i in to(6.0) {
        let y = 0.84 - 0.2 * i + 0.006 * i * i;
        let s = 1.0 - i * 0.12;
        for k in to(18.0) {
            let [x, z] = round(k * 2.0 * PI / 18.0);
            add.dot(at(x * 0.2 * s, y, z * 0.2 * s), 0.09 * s, mix(a, WHITE, 0.5), 0.1 * s, GLOW);
        }
        add.dot(at(0.0, y, 0.0), 0.17 * s, WHITE, 0.45 * s, GLOW);
    }
}
fn speed(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let x = 0.2 + 0.78 * q();
        let [y, z] = round(q() * 2.0 * PI);
        let w = 0.3 + 0.65 * q();
        let l = 0.5 + 0.6 * q();
        let c = mix(a, b, q());
        for k in to(90.0) {
            let t = k / 90.0;
            let s = 0.6 * (t * 12.0 + 0.2).min(1.0) * (1.0 - t);
            add.dot(at(x - l * t, y * w, z * w), 0.034 * (1.0 - 0.6 * t), c, s, GLOW);
        }
    }
}
fn meteor(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // the box is long, so sideways steps are shorter than steps up
    let x0 = 0.74;
    let f = 1.4 / 5.0;
    for _ in 0..70 {
        let y = q() * 2.0 - 1.0;
        let [x, z] = round(q() * 2.0 * PI);
        let l = (1.0 - y * y).sqrt();
        let d = 0.36 + 0.07 * q();
        let hot = q() < 0.22;
        let r = 0.1 + 0.05 * q();
        let c = if hot { mix(b, a, 0.4) } else { [0.3, 0.23, 0.2].map(|v| v * (0.6 + 0.8 * q())) };
        add.dot(at(x0 + x * l * d * f, y * d, z * l * d * f * 3.57), r, c, 1.0, HARD);
    }
    // hot air pressed together in front
    add.dot(at(x0 + 0.05, 0.0, 0.0), 0.62, b, 0.25, GLOW);
    for i in to(n) {
        let t = q().powf(1.4);
        let [y, z] = round(q() * 2.0 * PI);
        let w = (0.52 * (1.0 - t).powf(0.8) + 0.03) * (0.5 + 0.5 * q());
        let p = at(x0 - 1.68 * t, y * w, z * w);
        if i % 5.0 == 0.0 {
            for k in to(7.0) {
                let p = at(cl(p[0] - k * 0.008, -1.0, 1.0), p[1] * 1.7, p[2] * 1.7);
                add.dot(p, 0.024 * (1.0 - k * 0.1), mix(a, b, k / 7.0), 0.7, GLOW);
            }
        } else if i % 5.0 == 1.0 && t > 0.3 {
            add.dot(p, 0.22, mix([0.14, 0.11, 0.11], b, 0.1), 0.25, SOFT);
        } else {
            let c = mix(a, b, cl(t * 1.8, 0.0, 1.0));
            add.dot(p, 0.26 * (1.0 - t) + 0.05, c, 0.26 * cl((t - 0.06) * 6.0, 0.05, 1.0), GLOW);
        }
    }
}
fn fireworks(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    let cs = [a, b, [0.3, 0.85, 1.0], [0.5, 1.0, 0.45], [0.75, 0.5, 1.0]];
    for i in to(n) {
        let s = 0.6 + 0.4 * q();
        let m = at((i + 0.5) / n * 1.3 - 0.65, 0.05 + 0.4 * q(), q() - 0.5);
        let c = cs[i as usize % 5];
        add.dot(m, 0.16, WHITE, 0.6, GLOW);
        add.dot(m, 0.5 * s, c, 0.16, GLOW);
        for j in to(64.0) {
            // spread evenly over a ball
            let y = 1.0 - 2.0 * (j + 0.5) / 64.0;
            let [x, z] = round(j * 2.39996 + i);
            let l = (1.0 - y * y).sqrt();
            let r = s * (0.9 + 0.1 * q());
            for k in to(15.0) {
                let t = 1.0 - k * 0.045;
                let p = at(
                    m[0] + x * l * 0.34 * r * t,
                    m[1] + (y * 0.54 * t - 0.1 * t * t) * r,
                    m[2] + z * l * 0.5 * r * t,
                );
                let c = if k > 0.0 { c } else { WHITE };
                add.dot(p, 0.017 * (1.0 - k * 0.045), c, 0.85 * (1.0 - k / 16.0), GLOW);
            }
        }
    }
}
fn portal(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // the middle, with arms that turn into it
    add.dot([0.0; 3], 1.25, b, 0.3, GLOW);
    add.dot([0.0; 3], 0.6, a, 0.35, GLOW);
    for i in to(n) {
        let t = (i + 0.5) / n;
        let [x, y] = round(i % 4.0 * (PI / 2.0) + t * 5.0);
        let d = 0.72 * t;
        add.dot(at(x * d, y * d, 0.0), 0.07 + 0.08 * t, mix(a, b, t), 0.24, GLOW);
    }
    // the ring, and sparks that leave it along the edge
    for i in to(n) {
        let [x, y] = round((i + q()) / n * 2.0 * PI);
        let d = 0.76 + 0.03 * (q() - 0.5);
        add.dot(at(x * d, y * d, (q() - 0.5) * 0.4), 0.055, mix(a, b, q() * 0.6), 0.55, GLOW);
        let v = 0.12 + 0.55 * q().powi(2);
        for k in to(10.0) {
            let t = v - k * 0.016;
            if t < 0.0 {
                break;
            }
            let p = at(cl(x * d - y * t, -1.0, 1.0), cl(y * d + x * t, -1.0, 1.0), (q() - 0.5) * 0.2);
            add.dot(p, 0.021 * (1.0 - k * 0.06), mix(a, b, k / 10.0), 0.6 * (1.0 - k / 12.0), GLOW);
        }
    }
}
fn galaxy(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // a flat disc that leans towards the viewer
    let place = |d: f64, a: f64, h: f64| {
        let [x, v] = round(a);
        let v = v * d;
        at(x * d, v * 0.86 + h * 0.5, v * 0.7 - h)
    };
    add.dot([0.0; 3], 0.45, a, 0.2, GLOW);
    add.dot([0.0; 3], 0.16, a, 0.5, GLOW);
    for i in to(n) {
        let t = q().powf(0.8);
        let j = (q() + q() + q() - 1.5) * (0.75 - 0.35 * t);
        let p = i % 2.0 * PI + t * 6.5 + j;
        let d = 0.06 + 0.9 * t;
        let h = (q() - 0.5) * 0.08;
        let pink = i % 23.0 == 0.0;
        if i % 4.0 == 0.0 {
            let c = mix(a, b, cl(t * 1.6, 0.0, 1.0));
            add.dot(place(d, p, h), 0.14, c, 0.09 * cl(t * 3.0, 0.15, 1.2 - t), GLOW);
        } else {
            let r = 0.007 + 0.012 * q().powi(3);
            let c = if pink { [1.0, 0.45, 0.7] } else { mix(a, b, cl(t * 1.3 * q() + t * 0.3, 0.0, 1.0)) };
            add.dot(place(d, p, h), r, c, 0.9, GLOW);
        }
    }
}
fn warp(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // lines straight ahead: seen from the front they all come from one point
    for _ in to(n) {
        let [x, y] = round(q() * 2.0 * PI);
        let d = 0.14 + 0.86 * q().sqrt();
        let l = 0.1 + 0.25 * q();
        let z = -1.0 + l + (2.0 - l) * q();
        let c = q();
        for k in to(56.0) {
            let t = k / 56.0;
            let c = mix(a, b, cl(t * 0.8 + c * 0.4, 0.0, 1.0));
            add.dot(at(x * d, y * d, z - l * (1.0 - t)), 0.0048 * (1.0 - 0.5 * t), c, 0.6 * (1.0 - t), GLOW);
        }
    }
}
fn embers(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 2.0 - 1.0, q() * 2.0 - 1.0, q() * 2.0 - 1.0);
        add.dot(p, 0.02 + 0.02 * q(), mix(a, b, q()), 0.8, GLOW);
    }
}
fn leaves(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for _ in to(n) {
        let p = at(q() * 1.9 - 0.95, q() * 1.94 - 0.97, q() * 1.9 - 0.95);
        let [x, z] = round(q() * 2.0 * PI);
        let y = q() * 1.4 - 0.7;
        let c = mix(a, b, q());
        let s = 0.7 + 0.5 * q();
        // a row of dots, widest in the middle; divided by the shape of the box
        for k in -3..=3 {
            let k = k as f64;
            let p = at(p[0] + k * 0.0068 * s * x, p[1] + k * 0.0136 * s * y, p[2] + k * 0.0077 * s * z);
            add.dot(p, 0.014 * s * (1.0 - k * k / 14.0), scale(c, 1.0 + k * 0.06), 1.0, HARD);
        }
    }
}
fn curl(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // two thin veils that go straight up, and then swing more and more to the sides
    for _ in 0..2 {
        let turn = [0; 6].map(|_| q() * 2.0 * PI);
        let fast = 0.8 + 0.4 * q();
        for i in to(n) {
            let t = i / n;
            let wide = cl((t - 0.18) / 0.82, 0.0, 1.0).powf(1.4);
            for side in -3..=3 {
                let u = side as f64 / 3.0;
                let wave = |k: usize, f: f64| (t.powf(0.8) * f * fast + turn[k] + u * 0.55).sin() * wide;
                let p = at(
                    wave(0, 15.0) * 0.5 + wave(1, 31.0) * 0.28 + u * 0.03,
                    t * 1.9 - 0.97 + wave(2, 31.0) * 0.07,
                    wave(3, 13.0) * 0.5 + wave(4, 27.0) * 0.28,
                );
                // seen most along the edges, where the veil folds
                let edge = if side == 3 || side == -3 { 2.2 } else { 1.0 };
                let c = mix(a, b, t);
                add.dot(inside(p, 0.97), 0.03 + 0.07 * t, c, 0.11 * edge * (1.0 - t).powf(0.8), SOFT);
            }
        }
    }
}
fn motes(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // the beam, from a small hole at the top
    let wide = |t: f64| 0.1 + 0.62 * t;
    for k in to(70.0) {
        let t = k / 69.0;
        let w = wide(t);
        add.dot(at(0.0, 0.97 - 1.94 * t, 0.0), w * 1.15, b, 0.011 / w * (1.0 - 0.45 * t), GLOW);
    }
    // what floats in it: most of it is small and sharp, and some is close to the eye and blurry
    for i in to(n) {
        let t = q().sqrt();
        let [x, z] = round(q() * 2.0 * PI);
        let d = wide(t) * q().sqrt();
        let p = at(x * d, 0.97 - 1.94 * t, z * d);
        if i % 12.0 == 0.0 {
            add.dot(p, 0.03 + 0.02 * q(), b, 0.16, GLOW);
        } else {
            add.dot(p, 0.005 + 0.006 * q(), mix(a, b, q()), 0.35 + 0.65 * q(), GLOW);
        }
    }
}
fn papers(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // sheets keep their size when the box gets another one, and the dot size makes them larger
    let usual = add.s.iter().product::<f64>().cbrt();
    let big = add.size / usual;
    for i in to(n) {
        // every fourth lies on the floor
        let lies = i % 4.0 == 3.0;
        let m = at(q() * 1.8 - 0.9, if lies { -0.99 } else { q() * 1.8 - 0.85 }, q() * 1.8 - 0.9);
        let lean = if lies { 0.0 } else { 90.0 };
        let r = crate::rot_of(q() * 360.0, (q() - 0.5) * 2.0 * lean, (q() - 0.5) * 2.0 * lean);
        let bow = if lies { 0.1 } else { 0.3 + 0.7 * q() };
        let c = mix(a, b, q());
        for x in -5..=5 {
            for z in -7..=7 {
                let (x, z) = (x as f64 * 0.022, z as f64 * 0.022);
                // it bends across, which also makes some of it face another way
                let p = crate::turn(&r, [x, bow * (x * x * 4.0 - 0.02), z]);
                let up = crate::turn(&r, [-bow * x * 8.0, 1.0, 0.0]);
                let shade = 0.5 + 0.45 * up[1].abs() / crate::len(up);
                let p = [0, 1, 2].map(|k| m[k] + p[k] * big / add.s[k]);
                add.dot(inside(p, 0.995), 0.0165 / usual, scale(c, shade), 1.0, HARD);
            }
        }
    }
}
fn sand(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let y = q().powf(1.7) * 1.9 - 0.95;
        let x = q() * 2.0 - 1.0;
        let z = q() * 2.0 - 1.0;
        let c = mix(a, b, q());
        // thickest at the floor, in long clouds
        if i % 2.0 != 0.0 {
            for k in to(3.0) {
                let s = 0.13 * (1.15 - 0.55 * (y + 1.0) * 0.9);
                add.dot(at(x + k * 0.07, y + 0.03 * k, z), 0.3 + 0.12 * q(), c, s, SOFT);
            }
        }
        for _ in 0..3 {
            let u = q() * 1.9 - 0.95;
            let v = q().powf(1.4) * 1.9 - 0.95;
            let w = q() * 2.0 - 1.0;
            for k in to(6.0) {
                add.dot(at(u + k * 0.0022, v + k * 0.0006, w), 0.0048, c, 0.7 * (1.0 - k / 7.0), SOFT);
            }
        }
    }
}
fn wisps(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let [x, z] = round((i + 0.5 * q()) / n * 2.0 * PI);
        let d = 0.2 + 0.5 * q();
        let turn = q() * 2.0 * PI;
        let top = -0.1 + q();
        let l = 0.9 + 0.3 * q();
        let path = |t: f64| {
            let w = 0.05 + 0.22 * t;
            let [u, v] = round(turn + t * 7.0);
            at(x * d + u * w, top - l * t, z * d + v * w)
        };
        add.dot(path(0.0), 0.24, b, 0.5, GLOW);
        add.dot(path(0.0), 0.1, a, 0.9, GLOW);
        for k in to(80.0) {
            let t = k / 80.0;
            let p = inside(path(t), 1.0);
            add.dot(p, 0.075 * (1.0 - 0.75 * t), mix(a, b, cl(t * 2.0, 0.0, 1.0)), 0.3 * (1.0 - t), GLOW);
            if k % 5.0 == 0.0 {
                add.dot(p, 0.17, b, 0.09 * (1.0 - t), GLOW);
            }
        }
    }
}
fn heal(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // a ring on the floor that lights up a soft column
    for i in to(60.0) {
        let [x, z] = round(i * 2.0 * PI / 60.0);
        add.dot(at(x * 0.85, -0.97, z * 0.85), 0.09, b, 0.3, GLOW);
    }
    for i in to(9.0) {
        add.dot(at(0.0, -0.8 + i * 0.17, 0.0), 0.75, b, 0.075 * (1.0 - i / 10.0), GLOW);
    }
    for i in to(n) {
        let t = q();
        let [x, z] = round(q() * 2.0 * PI);
        let d = 0.45 + 0.45 * q();
        let p = at(x * d, t * 1.9 - 0.95, z * d);
        let s = (1.0 - 0.6 * t) * (0.6 + 0.6 * q());
        add.dot(p, 0.024 * s, a, 1.0, GLOW);
        add.dot(p, 0.1 * s, b, 0.55, GLOW);
        // some leave a line below them
        if i % 3.0 == 0.0 {
            for k in to(14.0).skip(1) {
                let p = at(p[0], (p[1] - k * 0.011).max(-1.0), p[2]);
                add.dot(p, 0.016 * s, b, 0.45 * (1.0 - k / 14.0), GLOW);
            }
        }
    }
}
fn poison(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let [x, z] = round(q() * 2.0 * PI);
        let d = 0.85 * q().sqrt();
        let y = q().powf(1.8) * (1.5 - d) - 0.85;
        let p = at(x * d, y, z * d);
        if i % 9.0 != 0.0 {
            let r = 0.24 + 0.12 * q();
            let c = mix(a, b, cl(0.5 * q() + 0.35 * (y + 1.0), 0.0, 1.0));
            add.dot(p, r, c, 0.34 * (1.15 - d), SOFT);
        } else {
            add.dot(at(p[0], cl(y + 0.5, -1.0, 0.95), p[2]), 0.03 + 0.04 * q(), b, 0.8, BUBBLE);
        }
    }
}
fn beams(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let x = if n > 1.0 { i / (n - 1.0) * 1.3 - 0.65 } else { 0.0 };
        let end = cl(x + (q() - 0.5) * 1.1, -0.9, 0.9);
        let z = q() * 1.6 - 0.8;
        add.dot(at(x, -0.97, 0.0), 0.13, a, 1.0, GLOW);
        for k in to(110.0) {
            let t = k / 110.0;
            let p = at(x + (end - x) * t, -0.97 + 1.9 * t, z * t);
            add.dot(p, 0.035 + 0.15 * t, mix(a, b, t), 0.3 * (1.0 - t) / (1.0 + 2.5 * t), GLOW);
        }
    }
}
fn arcs(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for x in [-1.0, 1.0] {
        add.dot(at(x, 0.0, 0.0), 0.4, b, 0.6, GLOW);
    }
    for i in to(n) {
        // out from one end, crooked and bent to one side, and back together at the other
        let [y, z] = round(q() * 2.0 * PI);
        let bow = 0.15 + 0.6 * q();
        let thin = if i > 0.0 { 0.5 + 0.4 * q() } else { 1.0 };
        let path: Vec<V3> = to(25.0)
            .map(|k| {
                let w = (k / 24.0 * PI).sin();
                at(k / 12.0 - 1.0, w * (y * bow + (q() - 0.5) * 0.45), w * (z * bow + (q() - 0.5) * 0.45))
            })
            .collect();
        for k in 0..240 {
            let p = mix(path[k / 10], path[k / 10 + 1], (k % 10) as f64 / 10.0);
            add.dot(p, 0.03 * thin, a, 0.45, GLOW);
            if k % 5 == 0 {
                add.dot(p, 0.17 * thin, b, 0.2, GLOW);
            }
        }
    }
}
fn hologram(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    let wide = |t: f64| 0.1 + 0.82 * t;
    add.dot(at(0.0, -0.97, 0.0), 0.3, b, 0.8, GLOW);
    add.dot(at(0.0, -0.97, 0.0), 0.12, a, 1.0, GLOW);
    // the light, and its edge
    for k in to(40.0) {
        let t = k / 40.0;
        add.dot(at(0.0, t * 1.93 - 0.97, 0.0), wide(t) * 1.15, b, 0.05 * (1.2 - t), GLOW);
    }
    for i in to(10.0) {
        let [x, z] = round(i * PI / 5.0);
        for k in to(60.0) {
            let t = k / 60.0;
            add.dot(at(x * wide(t), t * 1.93 - 0.97, z * wide(t)), 0.02, b, 0.3 * (1.0 - t), GLOW);
        }
    }
    // lines around it, each with a gap where the picture is bad
    for i in to(n) {
        let t = 0.15 + 0.85 * (i + 0.6 * q()) / n;
        let gap = q() * 2.0 * PI;
        let l = 2.0 * PI - 1.6 * q();
        let m = (l * wide(t) * 30.0).ceil();
        let s = 0.25 + 0.4 * q();
        for k in to(m) {
            let [x, z] = round(gap + l * k / m);
            add.dot(at(x * wide(t), t * 1.93 - 0.97, z * wide(t)), 0.024, mix(b, a, 0.4), s, GLOW);
        }
    }
}
fn field(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // a ball made of 20 triangles, each cut into n x n small ones. Lines from the middle
    // of every small one to its edges make hexagons.
    let len = |v: V3| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    let g = (1.0 + 5f64.sqrt()) / 2.0;
    let mut points: Vec<V3> = Vec::new();
    for s in [-1.0, 1.0] {
        for t in [-g, g] {
            points.extend([[0.0, s, t], [s, t, 0.0], [t, 0.0, s]]);
        }
    }
    let near = |a: V3, b: V3| len([a[0] - b[0], a[1] - b[1], a[2] - b[2]]) < 2.1;
    let mid = |p: &[V3]| [0, 1, 2].map(|i| p.iter().map(|v| v[i]).sum::<f64>() / p.len() as f64);
    let dots = (20.0 / n).ceil();
    let mut cell = |p: [V3; 3]| {
        let m = mid(&p);
        let s = 0.2 + 0.6 * q().powi(2);
        for e in 0..3 {
            for k in to(dots) {
                let d = mix(m, mid(&[p[e], p[(e + 1) % 3]]), (k + 0.5) / dots);
                add.dot(scale(d, 0.97 / len(d)), 0.015, mix(b, a, s), s, GLOW);
            }
        }
    };
    for (i, &a) in points.iter().enumerate() {
        for (j, &b) in points.iter().enumerate().skip(i + 1) {
            for &c in &points[j + 1..] {
                if !(near(a, b) && near(b, c) && near(a, c)) {
                    continue;
                }
                let on = |x: f64, y: f64| [0, 1, 2].map(|i| (a[i] * (n - x - y) + b[i] * x + c[i] * y) / n);
                for x in to(n) {
                    for y in to(n - x) {
                        cell([on(x, y), on(x + 1.0, y), on(x, y + 1.0)]);
                        if x + y < n - 1.0 {
                            cell([on(x + 1.0, y + 1.0), on(x + 1.0, y), on(x, y + 1.0)]);
                        }
                    }
                }
            }
        }
    }
    // the thin film, which is brightest along the edge
    for i in to(260.0) {
        let y = 1.0 - 2.0 * (i + 0.5) / 260.0;
        let l = (1.0 - y * y).sqrt();
        let [x, z] = round(i * 2.39996);
        add.dot(at(x * l * 0.95, y * 0.95, z * l * 0.95), 0.17, b, 0.07, GLOW);
    }
}
fn aurora(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let z = if n > 1.0 { i / (n - 1.0) * 1.3 - 0.65 } else { 0.0 };
        let [e, f, c, d] = [q(), q(), q(), q()].map(|v| v * 2.0 * PI);
        let low = -0.3 + 0.3 * q();
        for j in to(150.0) {
            // folds along the way, and rays that are brighter and taller than others
            let x = j / 149.0 * 2.0 - 1.0;
            let ray = 0.5 + 0.25 * (x * 31.0 + c).sin() + 0.25 * (x * 53.0 + d).sin();
            let s = (0.35 + 0.65 * ray) * (1.0 - x * x) * (0.65 + 0.35 * (x * 5.0 + d).sin());
            let h = 0.45 + 0.4 * ray;
            let y = low + 0.1 * (x * 3.0 + f).sin();
            let z = z + 0.22 * (x * 4.0 + e).sin() + 0.07 * (x * 11.0 + f).sin();
            for k in to(9.0) {
                let t = k / 9.0;
                let s = 0.36 * s * (1.0 - t).powf(1.4) * (t * 6.0 + 0.3).min(1.0);
                add.dot(at(x, y + h * t, z), 0.056, mix(a, b, t.powf(0.8)), s, GLOW);
            }
        }
    }
}
fn circle(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    type Flat = [f64; 2];
    let mut i = 0;
    let mut dot = |[x, z]: Flat, s: f64| {
        add.dot(at(x, -0.94, z), 0.02 * s, a, 0.55, GLOW);
        if i % 5 == 0 {
            add.dot(at(x, -0.9, z), 0.1, b, 0.22, GLOW);
        }
        i += 1;
    };
    let turn = q() * PI;
    for d in [0.97, 0.73, 0.7, 0.33, 0.12] {
        let m = (2.0 * PI * d / 0.02).ceil();
        for k in to(m) {
            dot(round(k * 2.0 * PI / m).map(|v| v * d), 1.0);
        }
    }
    let mut line = |[x, z]: Flat, [u, v]: Flat, s: f64| {
        let m = (((u - x).powi(2) + (v - z).powi(2)).sqrt() / 0.02).ceil().max(1.0);
        for k in to(m + 1.0) {
            dot([x + (u - x) * k / m, z + (v - z) * k / m], s);
        }
    };
    let tip = |k: f64| round(turn + k * PI / 3.0).map(|v| v * 0.7);
    for k in to(6.0) {
        line(tip(k), tip(k + 2.0), 1.0);
    }
    // runes: a few strokes between points in a small grid
    for k in to(n) {
        let [x, z] = round(turn + k * 2.0 * PI / n);
        let any = || {
            let u = ((q() * 3.0).floor() - 1.0) * 0.045;
            let d = 0.85 + ((q() * 3.0).floor() - 1.0) * 0.065;
            [x * d - z * u, z * d + x * u]
        };
        let mut p = [x * 0.785, z * 0.785];
        line(p, [x * 0.915, z * 0.915], 0.8);
        for _ in 0..3 {
            let next = any();
            line(p, next, 0.8);
            p = next;
        }
    }
    // light and sparks that rise from it
    add.dot(at(0.0, -0.9, 0.0), 0.9, b, 0.12, GLOW);
    for _ in to(n * 5.0) {
        let [x, z] = round(q() * 2.0 * PI);
        let d = q().sqrt() * 0.95;
        let t = q().powf(1.5);
        let p = at(x * d, t * 1.9 - 0.95, z * d);
        add.dot(p, 0.018 * (1.0 - 0.5 * t), a, 0.8 * (1.0 - 0.6 * t), GLOW);
    }
}
fn data(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    for i in to(n) {
        let x = (i + 0.2 + 0.6 * q()) / n * 1.94 - 0.97;
        let z = q() * 1.9 - 0.95;
        let len = 7.0 + (q() * 12.0).floor();
        let low = q() * 1.3 - 0.95;
        // signs of 4 x 5 dots, the lowest is the newest; divided by the shape of the box
        for j in to(len) {
            let y = low + j * 0.088;
            if y > 0.93 {
                break;
            }
            for k in 0..20 {
                if q() < 0.55 {
                    let p = at(x + (k % 4) as f64 * 0.0085, y + (k / 4) as f64 * 0.0128, z);
                    let (c, s) = if j > 0.0 { (b, 0.85 * (1.0 - j / len)) } else { (a, 1.0) };
                    add.dot(p, 0.0088, c, s, GLOW);
                }
            }
        }
        add.dot(at(x + 0.013, low + 0.026, z), 0.06, b, 0.4, GLOW);
    }
}
fn underwater(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    // rays from the surface, all with the same slant
    for _ in to(n / 16.0) {
        let x = q() * 1.7 - 1.0;
        let z = q() * 1.8 - 0.9;
        let w = 0.05 + 0.07 * q();
        for k in to(60.0) {
            let t = k / 60.0;
            let s = 0.075 * (1.0 - t).powf(0.8);
            add.dot(at(x + 0.3 * t, 1.0 - 2.0 * t, z), w * (1.0 + t), mix(a, b, t), s, GLOW);
        }
    }
    // murky water
    for _ in to(n / 5.0) {
        add.dot(at(q() * 2.0 - 1.0, q() * 1.8 - 0.9, q() * 2.0 - 1.0), 0.35 + 0.2 * q(), b, 0.09, SOFT);
    }
    // bubbles in wobbling rows that grow on the way up
    for _ in to(n / 22.0) {
        let x = q() * 1.7 - 0.85;
        let z = q() * 1.7 - 0.85;
        let e = q() * 2.0 * PI;
        for k in to(9.0) {
            let t = (k + 0.7 * q()) / 9.0;
            let [c, s] = round(e + t * 9.0);
            let r = (0.008 + 0.022 * t) * (0.6 + 0.8 * q());
            add.dot(at(x + 0.03 * s, t * 1.9 - 0.95, z + 0.03 * c), r, a, 0.9, BUBBLE);
        }
    }
    for _ in to(n) {
        add.dot(at(q() * 2.0 - 1.0, q() * 2.0 - 1.0, q() * 2.0 - 1.0), 0.003 + 0.004 * q(), a, 0.7, SOFT);
    }
}
/// Put where the user clicks, see holeAt() in build.js; its underside is on the surface
fn hole(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
    add.dot(at(0.0, -0.5, 0.0), 1.1, b, 0.45, SOFT);
    // cracks
    for i in to(n) {
        let mut e = (i + 0.7 * q()) / n * 2.0 * PI;
        let l = 0.55 + 0.45 * q();
        for k in to(26.0) {
            let t = k / 26.0;
            let d = 0.25 + (l - 0.25) * t;
            e += (q() - 0.5) * 0.09;
            let [x, z] = round(e);
            add.dot(at(x * d, -0.7, z * d), 0.1 * (1.0 - 0.75 * t), b, 0.9, HARD);
        }
    }
    // torn edge around the hole
    for i in to(26.0) {
        let [x, z] = round(i * 2.0 * PI / 26.0);
        let d = 0.3 + 0.05 * q();
        let r = 0.16 + 0.07 * q();
        add.dot(at(x * d, 0.0, z * d), r, a.map(|v| v * (0.6 + 0.4 * q())), 1.0, HARD);
    }
    for i in to(12.0) {
        let [x, z] = round(i);
        add.dot(at(x * 0.12, 0.6, z * 0.12), 0.32, b, 1.0, HARD);
    }
}
/// Built by the user: how the dots move, what they look like, and how long their tail is, how fast they fall and
/// how much they spread
fn own_effect(
    add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3, [way, look]: [&str; 2], [tail, fall, wide]: [f64; 3],
) {
    // what the dots look like: kind, size and strength
    let (kind, size, power) = match look {
        "glow" => (GLOW, 0.05, 0.7),
        "soft" => (SOFT, 0.24, 0.35),
        "hard" => (HARD, 0.035, 1.0),
        "bubble" => (BUBBLE, 0.1, 0.9),
        k => panic!("there are no dots {k}"),
    };
    let tail = (tail * 10.0 + 0.5).floor();
    // glowing dots in a tail add up, and would turn white
    let power = if kind == GLOW { power / (1.0 + tail * 0.3) } else { power };
    for _ in to(n) {
        let go = movement(way, q, wide);
        let t = q();
        let r = size * (0.6 + 0.8 * q());
        let c = q();
        for k in to(tail + 1.0) {
            let u = t - k * 0.016;
            if u < 0.0 {
                break;
            }
            let [x, y, z] = go(u);
            let p = inside(at(x, y - fall * u * u * 1.6, z), 1.0);
            add.dot(p, r * (1.0 - k * 0.07), mix(a, b, cl(c * 0.6 + k * 0.06, 0.0, 1.0)), power * (1.0 - k * 0.08), kind);
        }
    }
}
/// ADD A MOVEMENT: gets random numbers and the spread from 0 to 1, and gives where a dot is at time t from 0 to 1.
/// Its name goes in MOVES in js/shapes/effects.js.
fn movement(way: &str, q: &impl Fn() -> f64, w: f64) -> Box<dyn Fn(f64) -> V3> {
    match way {
        "burst" => {
            let y = q() * 2.0 - 1.0;
            let [x, z] = round(q() * 2.0 * PI);
            let l = (1.0 - y * y).sqrt();
            let v = 1.0 - w * q();
            Box::new(move |t| at(x * l * v * t, y * v * t, z * l * v * t))
        }
        "rise" => {
            let x = (q() * 2.0 - 1.0) * (0.1 + 0.9 * w);
            let z = (q() * 2.0 - 1.0) * (0.1 + 0.9 * w);
            let a = q() * 2.0 * PI;
            Box::new(move |t| {
                let [c, s] = round(a + t * 9.0);
                at(x + 0.06 * s, t * 2.0 - 1.0, z + 0.06 * c)
            })
        }
        "jet" => {
            let [x, z] = round(q() * 2.0 * PI);
            let v = w * q().sqrt();
            Box::new(move |t| at(x * v * t, t * 2.0 - 1.0, z * v * t))
        }
        "ring" => {
            let a = q() * 2.0 * PI;
            let d = 0.95 - 0.8 * w * q();
            let y = (q() - 0.5) * w * 0.5;
            Box::new(move |t| {
                let [x, z] = round(a + t * 3.0);
                at(x * d, y, z * d)
            })
        }
        "spiral" => {
            let a = (q() * 3.0).floor() * (2.0 * PI / 3.0);
            let j = [q(), q(), q()].map(|v| (v - 0.5) * 0.3 * w);
            Box::new(move |t| {
                let [x, z] = round(a + t * 9.0);
                let d = 0.8 - 0.4 * t;
                at(x * d + j[0], t * 1.9 - 0.95 + j[1], z * d + j[2])
            })
        }
        "fill" => {
            let [x, y, z] = [q(), q(), q()].map(|v| v * 2.0 - 1.0);
            let [c, s] = round(q() * 2.0 * PI);
            Box::new(move |t| at(x + c * w * 0.4 * t, y, z + s * w * 0.4 * t))
        }
        k => panic!("there is no movement {k}"),
    }
}
/// All particles of effect `name` in the world, with colors lit by the sky and by lamps, which nothing blocks here.
/// `v` has the numbers in the same order as in askDust() in effects.js. For an own effect, `name` also has the
/// movement and the dots
pub fn particles(name: &str, v: &[f64]) -> Vec<Particle> {
    let three = |i: usize| [v[i], v[i + 1], v[i + 2]];
    let s = three(3);
    let mut add = Add {
        p: three(0),
        s,
        r: v[6..15].try_into().unwrap(),
        light: three(15),
        lamps: v[31..].chunks_exact(Lamp::N).map(|l| Lamp::read(&mut Read::new(l))).collect(),
        size: (s[0] * s[1] * s[2]).cbrt() * v[24],
        strength: v[25],
        out: Vec::new(),
    };
    // whole numbers of 32 bits, as in the first version in JavaScript
    let seed = Cell::new((v[26] * 7919.0 + 13.0) as i64 as u32);
    let first = Cell::new((v[26] * 7919.0 + 13.0).fract());
    let q = || {
        // a variation with decimals counts them in the first number only
        let s = (seed.get() as f64 + first.take() + 0x6d2b_79f5 as f64) as i64 as u32;
        seed.set(s);
        crate::random(s)
    };
    make(name, &mut add, v[27], &q, three(18), three(21), three(28));
    add.out
}
/// Sorts particles into small bundles, so a ray can skip most of them. Gives x, y, z, radius and how many numbers
/// for each bundle, and then all the particles
pub fn bundles(ps: &mut [Particle]) -> (Vec<f64>, Vec<f32>) {
    let mut out = (Vec::new(), Vec::with_capacity(ps.len() * PN));
    split(ps, &mut out);
    out
}
fn split(ps: &mut [Particle], out: &mut (Vec<f64>, Vec<f32>)) {
    if ps.is_empty() {
        return;
    }
    let lo = [0, 1, 2].map(|i| ps.iter().fold(1e9, |m, p| f64::min(m, p[i])));
    let hi = [0, 1, 2].map(|i| ps.iter().fold(-1e9, |m, p| f64::max(m, p[i])));
    if ps.len() > 12 {
        let k = crate::widest(lo, hi);
        ps.sort_by(|a, b| a[k].partial_cmp(&b[k]).unwrap());
        let (a, b) = ps.split_at_mut(ps.len() / 2);
        split(a, out);
        split(b, out);
        return;
    }
    let c = [0, 1, 2].map(|i| (lo[i] + hi[i]) / 2.0);
    let far = |p: &Particle| (0..3).map(|i| (p[i] - c[i]).powi(2)).sum::<f64>().sqrt() + p[3];
    out.0.extend([c[0], c[1], c[2], ps.iter().map(far).fold(0.0, f64::max), (ps.len() * PN) as f64]);
    out.1.extend(ps.iter().flatten().map(|v| *v as f32));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn numbers(n: f64, v: f64, own: [f64; 3]) -> Vec<f64> {
        let mut a = vec![0.0, 2.0, 0.0, 1.0, 2.0, 1.5, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
        a.extend([1.0, 1.0, 1.0, 1.0, 0.5, 0.0, 0.0, 0.5, 1.0, 1.0, 1.0, v, n]);
        a.extend(own);
        a
    }
    #[test]
    fn bundles_lose_nothing() {
        let was = particles("galaxy", &numbers(900.0, 1.0, [0.0; 3]));
        let (heads, d) = bundles(&mut was.clone());
        assert_eq!(d.len(), was.len() * PN);
        assert_eq!(heads.chunks_exact(5).map(|h| h[4]).sum::<f64>(), d.len() as f64);
        let sorted = |mut a: Vec<Vec<f32>>| {
            a.sort_by(|a, b| a.partial_cmp(b).unwrap());
            a
        };
        let old = was.iter().map(|p| p.map(|v| v as f32).to_vec()).collect();
        assert_eq!(sorted(d.chunks_exact(PN).map(<[f32]>::to_vec).collect()), sorted(old));
    }
    #[test]
    fn own_effects_stay_in_their_box() {
        for m in ["burst", "rise", "jet", "ring", "spiral", "fill"] {
            for d in ["glow", "soft", "hard", "bubble"] {
                let a = particles(&format!("own {m} {d}"), &numbers(40.0, 1.0, [1.0; 3]));
                assert!(a.len() > 40);
                for p in a {
                    assert!((0..3).all(|i| (p[i] - [0.0, 2.0, 0.0][i]).abs() <= [1.0, 2.0, 1.5][i] + 1e-9), "{m} {p:?}");
                }
            }
        }
    }
}
