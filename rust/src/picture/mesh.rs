//! Models with triangles, see mesh.js and detail.js
use crate::{E, V3, along, cl, dot, len, people::cross, scale, scene::Pic, through};

/// A model, see meshOf() in mesh.js
#[derive(Clone)]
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
    /// where each corner is on the body or cloth before it moved, for paint, or empty
    pub rest: &'a [f32],
    pub pic: Option<Pic<'a>>,
    /// some of the picture is clear, and rays go on through that
    pub cut: bool,
    pub nm: Option<NormalMap<'a>>,
}
/// See nmGrid() in detail.js
#[derive(Clone)]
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
            let b = &b.map(f64::from);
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
    /// Does a ray hit triangle `id` before `far`? hit() has the same written out, since it is slower with a call to this
    pub fn meets(&self, id: usize, o: V3, d: V3, far: f64) -> bool {
        let z = 32767.0 / self.k;
        let (o, d, flat) = (o.map(|v| v * z), d.map(|v| v * z), 1e-14 * z * z * z);
        let p = self.i[id * 9..id * 9 + 9].as_chunks::<3>().0;
        let [a, e, f] = [p[0], p[1], p[2]].map(|q| q.map(f64::from));
        let (e, f) = (crate::sub(e, a), crate::sub(f, a));
        let p = cross(d, f);
        let det = dot(e, p);
        if det > -flat && det < flat {
            return false;
        }
        let (q, s) = (1.0 / det, crate::sub(o, a));
        let r = cross(s, e);
        let (u, v, t) = (dot(s, p) * q, dot(d, r) * q, dot(f, r) * q);
        u >= 0.0 && v >= 0.0 && u + v <= 1.0 && t > E && t < far && !self.clear(id, u, v)
    }
    // is triangle `id` see-through there, in its picture?
    fn clear(&self, id: usize, u: f64, v: f64) -> bool {
        let (true, Some(p)) = (self.cut, &self.pic) else { return false };
        let [a, b] = self.place(id, u, v);
        let x = ((a - a.floor()) * p.w as f64) as usize;
        let y = ((b - b.floor()) * p.h as f64) as usize;
        p.d[(y * p.w + x) * 4 + 3] < 128
    }
    /// The place in its picture, if it has one
    pub fn place(&self, id: usize, u: f64, v: f64) -> [f64; 2] {
        let Some(p) = self.uv.get(id * 6..id * 6 + 6) else { return [0.0; 2] };
        let w = 1.0 - u - v;
        [0, 1].map(|c| p[c] as f64 * w + p[c + 2] as f64 * u + p[c + 4] as f64 * v)
    }
    /// The place before the body moved, if the model has that
    pub fn before(&self, id: usize, u: f64, v: f64) -> Option<V3> {
        let p = self.rest.get(id * 9..id * 9 + 9)?;
        let w = 1.0 - u - v;
        Some([0, 1, 2].map(|c| p[c] as f64 * w + p[c + 3] as f64 * u + p[c + 6] as f64 * v))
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
// the same way, but 1 long
fn unit(a: V3) -> V3 {
    let l = len(a);
    a.map(|v| v / if l > 0.0 { l } else { 1.0 })
}
/// The pixels of a normal map for the simple triangles `v`, 9 numbers each, from the `fine` model:
/// nmBake() in detail.js. `faces` is the way each corner faces, and the size of the picture is in `g`
pub fn bake(v: &[f64], faces: &[i16], fine: &Mesh, size: V3, g: &NormalMap, h: usize) -> Vec<i8> {
    let mut px = vec![0; g.w * h * 4];
    let mut stk = [0; 128];
    // how far away the finer surface may be
    let most = crate::max(crate::max(size[0], size[1]), size[2]) * 0.12;
    let by_size = |a: V3| [a[0] / size[0], a[1] / size[1], a[2] / size[2]];
    let end = g.r as usize + 2;
    for (t, (v, n)) in v.chunks_exact(9).zip(faces.chunks_exact(9)).enumerate() {
        for j in 0..=end {
            for i in 0..=end - j {
                let (a, b) = (crate::min(i as f64 / g.r, 1.0), crate::min(j as f64 / g.r, 1.0));
                let over = crate::max(a + b - 1.0, 0.0) / 2.0;
                let a = cl(a - over, 0.0, 1.0);
                let b = cl(b - over, 0.0, 1.0 - a);
                let c = 1.0 - a - b;
                let p = [0, 1, 2].map(|k| v[k] * c + v[3 + k] * a + v[6 + k] * b);
                let m = unit([0, 1, 2].map(|k| n[k] as f64 * c + n[3 + k] as f64 * a + n[6 + k] as f64 * b));
                // the nearest side of the finer model that faces the same way
                let mut best = (most, m);
                for d in [m, scale(m, -1.0)] {
                    let way = by_size(d);
                    let from = by_size(along(p, d, -(most * 1e-3)));
                    if let Some(hit) = fine.hit(&mut stk, from, way, most, false) {
                        let w = unit(by_size(fine.normal(&hit, way)));
                        if hit.t < best.0 && dot(w, m) > 0.1 {
                            best = (hit.t, w);
                        }
                    }
                }
                let at = g.pixel(t, i, j);
                for k in 0..3 {
                    px[at + k] = (best.1[k] * 127.0 + 0.5).floor() as i8;
                }
            }
        }
    }
    px
}
impl NormalMap<'_> {
    // where pixel i, j of triangle t is. The second triangle in each square is turned halfway around
    pub fn pixel(&self, t: usize, i: usize, j: usize) -> usize {
        let &NormalMap { cols, q, w, .. } = self;
        let (s, turned) = (t >> 1, t & 1 == 1);
        let row = (s / cols) * q + if turned { q - 1 - j } else { j };
        (row * w + (s % cols) * q + if turned { q - 1 - i } else { i }) * 4
    }
    fn read(&self, t: usize, u: f64, v: f64) -> [f64; 3] {
        let &NormalMap { px, w, r, .. } = self;
        let (x, y) = (u * r, v * r);
        let (i, j) = (x as usize, y as usize);
        let (a, b) = (x - i as f64, y - j as f64);
        let k = self.pixel(t, i, j);
        let go = |n: usize| if t & 1 == 1 { k - n } else { k + n };
        let at = [k, go(4), go(w * 4), go(w * 4 + 4)];
        let c = [(1.0 - a) * (1.0 - b), a * (1.0 - b), (1.0 - a) * b, a * b];
        [0, 1, 2].map(|n| {
            px[at[0] + n] as f64 * c[0] + px[at[1] + n] as f64 * c[1] + px[at[2] + n] as f64 * c[2] + px[at[3] + n] as f64 * c[3]
        })
    }
}
