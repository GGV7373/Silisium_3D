//! Particles, see effects.js
use crate::{cl, max, min};

/// Numbers per particle, and the kinds, as in effects.js
const PN: usize = 9;
const SOFT: f32 = 0.0;
const GLOW: f32 = 1.0;
const HARD: f32 = 2.0;
// how many bundles there are in each group
const GROUP: usize = 8;

/// A ball around some particles, or around some other balls: x, y, z and radius, and which
struct Ball {
    c: [f64; 4],
    from: usize,
    to: usize,
}
impl Ball {
    // does the ray come near it before `far`?
    fn met(&self, o: [f64; 3], d: [f64; 3], far: f64) -> bool {
        let [x, y, z, r] = self.c;
        let (x, y, z) = (x - o[0], y - o[1], z - o[2]);
        let m = x * d[0] + y * d[1] + z * d[2];
        !(m + r < 0.0 || m - r > far || x * x + y * y + z * z - m * m > r * r)
    }
}
/// All the particles in a scene. The order is kept, since they are drawn on top of each other.
pub struct Dust<'a> {
    d: &'a [f32],
    bundles: Vec<Ball>,
    groups: Vec<Ball>,
}
impl<'a> Dust<'a> {
    pub const fn empty() -> Self {
        Dust { d: &[], bundles: Vec::new(), groups: Vec::new() }
    }
    /// `heads` has x, y, z, radius and how many numbers in `d`, for each bundle from bundles()
    pub fn new(heads: &[f64], d: &'a [f32]) -> Self {
        let mut at = 0;
        let bundles: Vec<Ball> = heads
            .chunks_exact(5)
            .map(|h| {
                let from = at;
                at += h[4] as usize;
                Ball { c: [h[0], h[1], h[2], h[3]], from, to: at }
            })
            .collect();
        let groups = bundles
            .chunks(GROUP)
            .enumerate()
            .map(|(i, a)| {
                let c = [0, 1, 2].map(|k| {
                    let lo = a.iter().map(|b| b.c[k]).fold(f64::INFINITY, f64::min);
                    let hi = a.iter().map(|b| b.c[k]).fold(f64::NEG_INFINITY, f64::max);
                    (lo + hi) / 2.0
                });
                let r = a
                    .iter()
                    .map(|b| ((b.c[0] - c[0]).powi(2) + (b.c[1] - c[1]).powi(2) + (b.c[2] - c[2]).powi(2)).sqrt() + b.c[3])
                    .fold(0.0, f64::max);
                // a little larger, so rounding never hides a bundle
                Ball { c: [c[0], c[1], c[2], r * 1.000001 + 1e-6], from: i * GROUP, to: i * GROUP + a.len() }
            })
            .collect();
        Dust { d, bundles, groups }
    }
    pub fn is_empty(&self) -> bool {
        self.bundles.is_empty()
    }
    /// haze(): puts the particles between the eye and `far` on top of a color. `c` is red, green,
    /// blue and how solid it is
    pub fn haze(&self, o: [f64; 3], w: [f64; 3], far: f64, s: [f64; 3], c: [f64; 4]) -> [f64; 4] {
        let [ox, oy, oz] = o;
        let [dx, dy, dz] = w;
        let (mut r, mut g, mut b, mut see) = (0.0, 0.0, 0.0, 1.0);
        let (mut ar, mut ag, mut ab) = (0.0, 0.0, 0.0);
        for ball in self.groups.iter().filter(|q| q.met(o, w, far)) {
            for ball in self.bundles[ball.from..ball.to].iter().filter(|q| q.met(o, w, far)) {
                for p in self.d[ball.from..ball.to].as_chunks::<PN>().0 {
                    let x = p[0] as f64 - ox;
                    let y = p[1] as f64 - oy;
                    let z = p[2] as f64 - oz;
                    let size = p[3] as f64;
                    let t = x * dx + y * dy + z * dz;
                    let q = (x * x + y * y + z * z - t * t) / (size * size);
                    if q >= 1.0 {
                        continue;
                    }
                    // fade where the particle meets a surface or the eye
                    let mut a = p[7] as f64 * cl(((far - t) / size) * 0.5 + 0.5, 0.0, 1.0) * cl(t / size, 0.0, 1.0);
                    if a <= 0.0 {
                        continue;
                    }
                    let [pr, pg, pb] = [p[4] as f64, p[5] as f64, p[6] as f64];
                    let kind = p[8];
                    if kind == GLOW {
                        a *= (1.0 - q) * (1.0 - q);
                        ar += pr * a;
                        ag += pg * a;
                        ab += pb * a;
                        continue;
                    }
                    // from the middle of the particle to the ray, in radii
                    let u = (t * dx - x) / size;
                    let v = (t * dy - y) / size;
                    let (mut l, mut hi) = (1.0, 0.0);
                    if kind == SOFT {
                        let w = (t * dz - z) / size;
                        a *= (1.0 - q) * (1.0 - q);
                        l = 0.85 + 0.15 * v + 0.15 * (u * s[0] + v * s[1] + w * s[2]);
                    } else if kind == HARD {
                        a *= cl((1.0 - q) * 6.0, 0.0, 1.0);
                    } else {
                        hi = cl((v * 0.8 - u * 0.6 - 0.45) * 8.0, 0.0, 1.0) * cl((0.7 - q) * 8.0, 0.0, 1.0);
                        a *= max(
                            0.08 + 0.75 * cl((q - 0.5) * 2.2, 0.0, 1.0) * cl((1.0 - q) * 12.0, 0.0, 1.0),
                            hi,
                        );
                    }
                    let k = see * a;
                    r += k * (pr * l + hi);
                    g += k * (pg * l + hi);
                    b += k * (pb * l + hi);
                    see *= 1.0 - a;
                }
            }
        }
        [
            c[0] * see + r + ar,
            c[1] * see + g + ag,
            c[2] * see + b + ab,
            1.0 - (1.0 - c[3]) * see * (1.0 - min(max(max(ar, ag), ab), 1.0)),
        ]
    }
}
