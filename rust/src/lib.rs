//! The ray tracer in Rust, one function at a time. The names and the order of every calculation
//! are as in js/, since the pictures must have exactly the same pixels. tests/workers.test.js
//! compares them.
#[cfg(target_arch = "wasm32")]
mod wasm;

const E: f64 = 1e-4;

fn cl(v: f64, a: f64, b: f64) -> f64 {
    if v < a { a } else if v > b { b } else { v }
}
// Math.max and Math.min: the answer is NaN if one of them is, unlike f64::max. A ray along the
// side of a box gives NaN, and must look inside it.
fn max(a: f64, b: f64) -> f64 {
    if a > b || a.is_nan() { a } else { b }
}
fn min(a: f64, b: f64) -> f64 {
    if a < b || a.is_nan() { a } else { b }
}

// Does a ray go through box b before `far`? `inv` is 1 / its direction. ODD is for rays that can
// give NaN, and is slower.
#[inline(always)]
fn through<const ODD: bool>(b: &[f32; 6], o: [f64; 3], inv: [f64; 3], far: f64) -> bool {
    let low = |a, b| if ODD { min(a, b) } else if a < b { a } else { b };
    let high = |a, b| if ODD { max(a, b) } else if a > b { a } else { b };
    let p = [0, 1, 2].map(|k| (b[k] as f64 - o[k]) * inv[k]);
    let q = [0, 1, 2].map(|k| (b[k + 3] as f64 - o[k]) * inv[k]);
    let near = [0, 1, 2].map(|k| low(p[k], q[k]));
    let end = [0, 1, 2].map(|k| high(p[k], q[k]));
    let (a, b) = (
        high(high(high(near[0], near[1]), near[2]), 0.0),
        low(low(low(end[0], end[1]), end[2]), far),
    );
    // NaN counts as through
    !(a > b)
}

// ---------- models ----------
/// A model, see meshOf() in mesh.js
pub struct Mesh<'a> {
    pub bb: &'a [f32],
    pub nd: &'a [i32],
    pub id2: &'a [i32],
    pub i: &'a [i16],
    pub n: &'a [i16],
    pub k: f64,
    pub dim: [f64; 3],
    /// the place in the picture for each corner, or empty
    pub uv: &'a [f32],
    /// how solid each pixel is, and the width and height. Only if some are clear
    pub cut: Option<(&'a [u8], usize, usize)>,
    pub nm: Option<NormalMap<'a>>,
}
/// See nmGrid() in detail.js
pub struct NormalMap<'a> {
    pub px: &'a [i8],
    pub cols: usize,
    pub q: usize,
    pub w: usize,
    pub r: f64,
}
/// Where a ray hit: how far away, the first number of the triangle in `i`, and the place on it
pub struct Hit {
    pub t: f64,
    pub tri: usize,
    pub u: f64,
    pub v: f64,
}

impl Mesh<'_> {
    /// Finds the nearest triangle closer than `far`, or with `any` the first one it comes across
    pub fn hit(&self, stk: &mut [usize; 128], o: [f64; 3], d: [f64; 3], far: f64, any: bool) -> Option<Hit> {
        let [dx, dy, dz] = d;
        // the ray in the whole numbers of i, which is quicker than changing every corner
        let z = 32767.0 / self.k;
        let (px0, py0, pz0) = (o[0] * z, o[1] * z, o[2] * z);
        let (gx, gy, gz) = (dx * z, dy * z, dz * z);
        let flat = 1e-14 * z * z * z;
        let inv = [1.0 / dx, 1.0 / dy, 1.0 / dz];
        // straight along an axis: only then can through() meet NaN
        let odd = !inv.iter().all(|v| v.is_finite());
        let mut best = Hit { t: far, tri: usize::MAX, u: 0.0, v: 0.0 };
        let mut sp = 1;
        stk[0] = 0;
        while sp > 0 {
            sp -= 1;
            let k = stk[sp];
            let b: &[f32; 6] = self.bb[k * 6..k * 6 + 6].try_into().unwrap();
            if !(if odd { through::<true>(b, o, inv, best.t) } else { through::<false>(b, o, inv, best.t) }) {
                continue;
            }
            let nd: &[i32; 3] = self.nd[k * 3..k * 3 + 3].try_into().unwrap();
            let c = nd[2];
            if c < 0 {
                // the side the ray comes from goes last, so it is looked at first
                let two = nd[0] as usize;
                let near = (if c == -1 { dx } else if c == -2 { dy } else { dz }) >= 0.0;
                stk[sp] = if near { two } else { k + 1 };
                stk[sp + 1] = if near { k + 1 } else { two };
                sp += 2;
                continue;
            }
            let from = nd[1] as usize;
            for &id in &self.id2[from..from + c as usize] {
                let id = id as usize;
                let p: &[i16; 9] = self.i[id * 9..id * 9 + 9].try_into().unwrap();
                let [ax, ay, az] = [p[0] as f64, p[1] as f64, p[2] as f64];
                let (ex, ey, ez) = (p[3] as f64 - ax, p[4] as f64 - ay, p[5] as f64 - az);
                let (fx, fy, fz) = (p[6] as f64 - ax, p[7] as f64 - ay, p[8] as f64 - az);
                let px = gy * fz - gz * fy;
                let py = gz * fx - gx * fz;
                let pz = gx * fy - gy * fx;
                let det = ex * px + ey * py + ez * pz;
                if det > -flat && det < flat {
                    continue;
                }
                let q = 1.0 / det;
                let (tx, ty, tz) = (px0 - ax, py0 - ay, pz0 - az);
                let u = (tx * px + ty * py + tz * pz) * q;
                if u < 0.0 || u > 1.0 {
                    continue;
                }
                let rx = ty * ez - tz * ey;
                let ry = tz * ex - tx * ez;
                let rz = tx * ey - ty * ex;
                let v = (gx * rx + gy * ry + gz * rz) * q;
                if v < 0.0 || u + v > 1.0 {
                    continue;
                }
                let t = (fx * rx + fy * ry + fz * rz) * q;
                if t > E && t < best.t {
                    if self.clear(id, u, v) {
                        continue;
                    }
                    best = Hit { t, tri: id * 9, u, v };
                    if any {
                        return Some(best);
                    }
                }
            }
        }
        (best.tri != usize::MAX).then_some(best)
    }
    // is triangle `id` see-through there, in its picture?
    fn clear(&self, id: usize, u: f64, v: f64) -> bool {
        let Some((solid, w, h)) = self.cut else { return false };
        let [a, b] = self.place(id, u, v);
        let x = ((a - a.floor()) * w as f64) as usize;
        let y = ((b - b.floor()) * h as f64) as usize;
        solid[y * w + x] < 128
    }
    /// The place in its picture, if it has one
    pub fn place(&self, id: usize, u: f64, v: f64) -> [f64; 2] {
        let Some(p) = self.uv.get(id * 6..id * 6 + 6) else { return [0.0; 2] };
        let w = 1.0 - u - v;
        [0, 1].map(|c| p[c] as f64 * w + p[c + 2] as f64 * u + p[c + 4] as f64 * v)
    }
    /// Which way the surface faces, of any length. d is the way the ray goes.
    pub fn normal(&self, h: &Hit, d: [f64; 3]) -> [f64; 3] {
        let w = 1.0 - h.u - h.v;
        let p = &self.n[h.tri..h.tri + 9];
        let s = [0, 1, 2].map(|c| p[c] as f64 * w + p[c + 3] as f64 * h.u + p[c + 6] as f64 * h.v);
        let dim = self.dim;
        let Some(nm) = &self.nm else { return [0, 1, 2].map(|c| s[c] * dim[c]) };
        // from the picture of a finer model
        let mut n = nm.read(h.tri / 9, h.u, h.v);
        // but never facing away where the simple model faces the eye, or it would look like the inside
        let s = s.map(|v| v / 258.0);
        let along = |n: [f64; 3]| n[0] * dim[0] * d[0] + n[1] * dim[1] * d[1] + n[2] * dim[2] * d[2];
        let (a, b) = (along(n), along(s));
        if b != 0.0 && a / b < 0.05 {
            let f = 0.05 - a / b;
            n = [0, 1, 2].map(|c| n[c] + s[c] * f);
        }
        [0, 1, 2].map(|c| n[c] * dim[c])
    }
}
impl NormalMap<'_> {
    fn read(&self, t: usize, u: f64, v: f64) -> [f64; 3] {
        let &NormalMap { px, cols, q, w, r } = self;
        let s = t >> 1;
        let (x, y) = (u * r, v * r);
        let (i, j) = (x as usize, y as usize);
        let (a, b) = (x - i as f64, y - j as f64);
        // the second triangle in each square is turned halfway around
        let turned = t & 1 == 1;
        let row = (s / cols) * q + if turned { q - 1 - j } else { j };
        let k = (row * w + (s % cols) * q + if turned { q - 1 - i } else { i }) * 4;
        let go = |n: usize| if turned { k - n } else { k + n };
        let at = [k, go(4), go(w * 4), go(w * 4 + 4)];
        let c = [(1.0 - a) * (1.0 - b), a * (1.0 - b), (1.0 - a) * b, a * b];
        [0, 1, 2].map(|n| {
            px[at[0] + n] as f64 * c[0] + px[at[1] + n] as f64 * c[1] + px[at[2] + n] as f64 * c[2] + px[at[3] + n] as f64 * c[3]
        })
    }
}

// ---------- particles ----------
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
