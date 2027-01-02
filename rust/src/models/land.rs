//! Terrain. js/shapes/land.js has the names, colors and sizes of the kinds.
//! ADD A KIND OF TERRAIN: write a function here, add it to KINDS, and add an entry to LANDS in js/shapes/land.js.
use crate::{
    cl,
    shapes::Shape,
    sky::{fbm, noise},
};
use std::rc::Rc;

/// Squares along each side of terrain from older scenes, and of the kinds in KINDS
const LAND_N: usize = 48;
const FINE_N: usize = 96;
/// Whole numbers in what is painted for the full height of the terrain
const H_STEP: f64 = 4000.0;

/// A place on the terrain: x and z go from -1 to 1. `u` and `w` are the same for noise, where one hill is about 1 wide
struct Spot<'a> {
    x: f64,
    z: f64,
    u: f64,
    w: f64,
    /// roughness, 0 to 1
    r: f64,
    g: &'a [f32],
}
impl Spot<'_> {
    /// how strong each finer step of the noise is. Half as strong is 0.5, as in fbm()
    fn fine(&self) -> f64 {
        0.2 + 0.6 * self.r
    }
    /// Noise from 0 to 1, about 0.5 on average, that follows the Roughness slider
    fn f(&self, mut x: f64, mut y: f64, n: usize) -> f64 {
        let (mut s, mut t, mut a) = (0.0, 0.0, 1.0);
        for i in 0..n {
            s += a * noise(self.g, x + (i * 17) as f64, y + (i * 9) as f64);
            t += a;
            x *= 2.0;
            y *= 2.0;
            a *= self.fine();
        }
        s / t * 0.97
    }
    fn noise(&self, x: f64, y: f64) -> f64 {
        noise(self.g, x, y)
    }
}
struct Kind {
    name: &'static str,
    /// The height at a place. Any height is fine, since the top is moved to 1. Below 0 is under the floor.
    up: fn(&Spot) -> f64,
    /// how close to the edges it starts to go down: 4 is early, 24 is late
    edge: f64,
    /// true to keep the height as it is
    flat: bool,
}
const KINDS: [Kind; 7] = [
    Kind { name: "hills", up: hills, edge: 4.0, flat: false },
    Kind { name: "mountains", up: mountains, edge: 4.0, flat: false },
    Kind { name: "dunes", up: dunes, edge: 4.0, flat: false },
    Kind { name: "island", up: island, edge: 4.0, flat: false },
    Kind { name: "canyon", up: canyon, edge: 24.0, flat: false },
    Kind { name: "flat", up: flat, edge: 12.0, flat: false },
    Kind { name: "plain", up: plain, edge: 12.0, flat: true },
];
fn soft(t: f64) -> f64 {
    let t = cl(t, 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
fn hills(q: &Spot) -> f64 {
    0.04 + (q.f(q.u, q.w, 5) - 0.25).max(0.0)
}
fn mountains(q: &Spot) -> f64 {
    // sharp ridges: noise that is folded in the middle
    let (mut s, mut a, mut t) = (0.0, 1.0, 0.0);
    let (mut u, mut w) = (q.u * 0.7, q.w * 0.7);
    for i in 0..6 {
        s += a * (1.0 - (2.0 * q.noise(u + (i * 13) as f64, w + (i * 7) as f64) - 1.0).abs()).powi(2);
        t += a;
        a *= q.fine() * 0.8;
        u *= 2.03;
        w *= 2.03;
    }
    let high = 0.25 + 1.3 * q.f(q.u * 0.5 + 9.0, q.w * 0.5 + 4.0, 2);
    let h = (s / t).powi(2) * high * (1.0 - 0.5 * (q.x * q.x + q.z * q.z));
    // the tallest ones are held back, or a single peak would make the rest look small
    0.03 + 1.0 - (-2.6 * h.max(0.0)).exp()
}
fn dunes(q: &Spot) -> f64 {
    // long waves with a gentle side and a steep side
    let a = q.u * 1.1 + q.w * 0.35 + 1.6 * q.noise(q.u * 0.5 + 5.0, q.w * 0.5 + 8.0);
    let t = a - a.floor();
    let wave = if t < 0.62 { soft(t / 0.62) } else { soft((1.0 - t) / 0.38) };
    0.15 + wave * (0.3 + 0.7 * q.noise(q.u * 0.55 + 9.0, q.w * 0.55 + 3.0))
        + (q.f(q.u * 3.0, q.w * 3.0, 3) - 0.48) * 0.16 * q.r
}
fn island(q: &Spot) -> f64 {
    // a flat beach around higher land, and a bottom that goes under the floor
    let d = 0.82 - (q.x * q.x + q.z * q.z).sqrt() * 1.15 + (q.f(q.u * 0.8, q.w * 0.8, 4) - 0.48) * 1.1;
    if d < 0.0 {
        (d * 0.55).max(-0.3)
    } else if d < 0.16 {
        d * 0.3
    } else {
        0.048 + (d - 0.16).powf(1.3) * (0.35 + 1.1 * q.f(q.u * 1.6 + 7.0, q.w * 1.6 + 2.0, 5))
    }
}
fn canyon(q: &Spot) -> f64 {
    // a river bed that winds along, with walls in steps
    let bed = 0.32 * (q.u * 0.95).sin() + 0.5 * (q.noise(q.u * 0.9 + 4.0, q.w * 0.05 + 2.0) - 0.5);
    let d = (q.z - bed).abs() - 0.1 + (q.f(q.u * 1.4, q.w * 1.4, 4) - 0.48) * 0.35;
    let t = cl(d / 0.5, 0.0, 1.0) * 4.0;
    let s = t.floor();
    0.05 + (s + soft((t - s - 0.5) * 2.6)) / 4.0 * 0.9 + (q.f(q.u * 3.0 + q.x, q.w * 3.0, 3) - 0.48) * 0.12 * q.r
}
fn flat(q: &Spot) -> f64 {
    let hill = (q.noise(q.u * 0.8 + 3.0, q.w * 0.8 + 6.0) - 0.58).max(0.0).powf(1.2);
    0.12 + hill * 3.0 * (0.4 + q.f(q.u, q.w, 4)) + (q.f(q.u * 1.5, q.w * 1.5, 3) - 0.48) * 0.05
}
fn plain(q: &Spot) -> f64 {
    0.06 + (q.f(q.u, q.w, 3) - 0.48) * 0.08 * q.r
}

/// The settings of a terrain, see land.js
#[derive(Default)]
pub struct Land<'a> {
    /// empty for terrain from older scenes
    pub kind: &'a str,
    /// variation, number of hills, roughness, and how far in from the edges it slopes: 0 is not at all, and 1 is from the middle
    pub set: [f64; 4],
    /// what is raised and lowered by painting, or nothing
    pub paint: &'a [i16],
}
/// How much of the height is left at a place, when the terrain slopes gently to its edges
fn slope(far: f64, x: f64, z: f64) -> f64 {
    if far > 0.0 { soft((1.0 - x.abs()) / far) * soft((1.0 - z.abs()) / far) } else { 1.0 }
}
fn place(i: usize, n: usize) -> f64 {
    i as f64 / n as f64 * 2.0 - 1.0
}
/// What stays from one terrain to the next
#[derive(Default)]
pub struct Lands {
    base: Vec<(String, [f64; 4], Rc<Vec<f64>>)>,
    topo: Option<Rc<Topo>>,
}
impl Lands {
    /// The heights of all the points before painting, where 1 is the top
    pub fn base(&mut self, land: &Land, g: &[f32]) -> Rc<Vec<f64>> {
        if let Some((_, _, h)) = self.base.iter().find(|q| q.0 == land.kind && q.1 == land.set) {
            return h.clone();
        }
        let h = Rc::new(base(land, g));
        if self.base.len() > 11 {
            self.base.remove(0);
        }
        self.base.push((land.kind.into(), land.set, h.clone()));
        h
    }
    /// The heights with what is painted. The border stays down, so the shape is closed. The last number is the
    /// underside.
    pub fn heights(&mut self, land: &Land, g: &[f32]) -> Vec<f64> {
        let n = FINE_N;
        let b = self.base(land, g);
        let least = b.iter().fold(0.0, |a: f64, v| a.min(*v));
        let low = if least < 0.0 { least - 0.03 } else { 0.0 };
        let mut h = Vec::with_capacity(b.len() + 1);
        for j in 0..=n {
            for q in 0..=n {
                let i = h.len();
                h.push(if q == 0 || j == 0 || q == n || j == n {
                    low
                } else if land.paint.len() == b.len() {
                    let edge = (1.0 - place(q, n).powi(12)) * (1.0 - place(j, n).powi(12));
                    (b[i] + land.paint[i] as f64 / H_STEP * edge).max(b[i].min(0.003))
                } else {
                    b[i]
                });
            }
        }
        h.push(low);
        h
    }
    fn topo(&mut self) -> Rc<Topo> {
        self.topo.get_or_insert_with(|| Rc::new(Topo::new())).clone()
    }
    /// The terrain as a model like the ones from build(), but much quicker to make
    pub fn model(&mut self, land: &Land, g: &[f32], rx: f64, rz: f64) -> (Shape, Vec<f64>) {
        let topo = self.topo();
        let h = self.heights(land, g);
        let n = FINE_N;
        let mid = (n + 1) * (n + 1);
        let mut points = Vec::with_capacity(mid * 3 + 3);
        let mut up = Vec::with_capacity(mid);
        let (mut k, mut r) = (1.0f64, 0.0f64);
        for j in 0..=n {
            for q in 0..=n {
                let i = up.len();
                let (x, y, z) = (place(q, n), h[i] * 2.0 - 1.0, place(j, n));
                // how steep it is, from the points beside it
                let steep = |at: usize, step: usize| {
                    let (a, b) = (if at > 0 { i - step } else { i }, if at < n { i + step } else { i });
                    (h[a] - h[b]) * n as f64 / if at > 0 && at < n { 2.0 } else { 1.0 }
                };
                let (a, b) = (steep(q, 1) / rx, steep(j, n + 1) / rz);
                let l = 32767.0 / (a * a + 1.0 + b * b).sqrt();
                points.extend([x as f32, y as f32, z as f32]);
                up.push([(a * l) as i16, l as i16, (b * l) as i16]);
                k = k.max(y.abs());
                r = r.max(((x * rx).powi(2) + y * y + (z * rz).powi(2)).sqrt());
            }
        }
        points.extend([0.0, (h[mid] * 2.0 - 1.0) as f32, 0.0]);
        let z = 32767.0 / k;
        let whole: Vec<i16> = points.iter().map(|v| (*v as f64 * z + 0.5).floor() as i16).collect();
        let mut s = Shape { k, r, ..Shape::default() };
        let b = &mut s.built;
        for (c, &v) in topo.points.iter().enumerate() {
            let at = &whole[v as usize * 3..][..3];
            s.i.extend(at);
            b.p.extend(at.iter().map(|v| (*v as f64 / z) as f32));
            b.n.extend(if c < n * n * 6 { up[v as usize] } else { [0, -32767, 0] });
        }
        b.id2 = topo.id.clone();
        b.nd = topo.nd.clone();
        b.bb = topo.boxes(&b.p);
        s.far = crate::shapes::far_points(points.iter().map(|v| *v as f64).collect::<Vec<_>>().as_chunks().0, [rx, 1.0, rz]);
        (s, h)
    }
    /// A plain grid for shapes that are bent or cut: its points from -1 to 1, and the height of the underside
    fn grid(&mut self, land: &Land, g: &[f32]) -> (Vec<[f64; 3]>, f64) {
        let n = LAND_N;
        let points = |h: &dyn Fn(usize, usize) -> f64| {
            (0..=n).flat_map(|j| (0..=n).map(move |i| (i, j))).map(|(i, j)| [place(i, n), h(i, j) * 2.0 - 1.0, place(j, n)]).collect()
        };
        if !land.kind.is_empty() {
            let h = self.heights(land, g);
            return (points(&|i, j| h[j * 2 * (FINE_N + 1) + i * 2]), h[h.len() - 1] * 2.0 - 1.0);
        }
        // hills that sink to the floor along the edges
        let [v, many, _, far] = land.set;
        let h: Vec<f64> = (0..(n + 1) * (n + 1))
            .map(|k| {
                let (x, z) = (place(k % (n + 1), n), place(k / (n + 1), n));
                let hill = fbm(g, (x + 1.0) * many + v * 7.3, (z + 1.0) * many + v * 3.1, 5) - 0.25;
                (0.04 + hill.max(0.0)) * (1.0 - x.powi(4)) * (1.0 - z.powi(4)) * slope(far, x, z)
            })
            .collect();
        let top = h.iter().fold(f64::MIN, |a, v| a.max(*v));
        (points(&|i, j| h[j * (n + 1) + i] / top), -1.0)
    }
    /// a coarser grid for the wireframe
    pub fn lines(&mut self, land: &Land, g: &[f32]) -> Vec<Vec<[f64; 3]>> {
        let (p, _) = self.grid(land, g);
        let at = |i: usize, j: usize| p[j * (LAND_N + 1) + i];
        let each = |step| (0..=LAND_N).step_by(step);
        let mut out: Vec<_> = each(4).map(|i| each(2).map(|j| at(i, j)).collect()).collect();
        out.extend(each(4).map(|j| each(2).map(|i| at(i, j)).collect::<Vec<_>>()));
        out
    }
    /// The terrain as triangles, closed underneath
    pub fn triangles(&mut self, land: &Land, g: &[f32]) -> Vec<[f64; 3]> {
        let n = LAND_N;
        let (points, low) = self.grid(land, g);
        let p = |i: usize, j: usize| points[j * (n + 1) + i];
        let mid = [0.0, low, 0.0];
        let mut out = Vec::new();
        for i in 0..n {
            for j in 0..n {
                let (a, c) = (p(i, j), p(i + 1, j + 1));
                out.extend([a, c, p(i + 1, j), a, p(i, j + 1), c]);
            }
            out.extend([mid, p(i, 0), p(i + 1, 0), mid, p(i + 1, n), p(i, n)]);
            out.extend([mid, p(0, i + 1), p(0, i), mid, p(n, i), p(n, i + 1)]);
        }
        out
    }
}
fn base(land: &Land, g: &[f32]) -> Vec<f64> {
    let kind = KINDS.iter().find(|q| q.name == land.kind).unwrap_or_else(|| panic!("there is no terrain {}", land.kind));
    let [v, many, r, far] = land.set;
    let mut h = Vec::with_capacity((FINE_N + 1) * (FINE_N + 1));
    let mut top: f64 = 1e-6;
    for j in 0..=FINE_N {
        for q in 0..=FINE_N {
            let (x, z) = (place(q, FINE_N), place(j, FINE_N));
            let up = (kind.up)(&Spot { x, z, u: (x + 1.0) * many + v * 7.3, w: (z + 1.0) * many + v * 3.1, r, g });
            let up = if up > 0.0 { up * (1.0 - x.powf(kind.edge)) * (1.0 - z.powf(kind.edge)) * slope(far, x, z) } else { up };
            h.push(up);
            top = top.max(up);
        }
    }
    if !kind.flat {
        h.iter_mut().for_each(|v| *v /= top);
    }
    h
}
/// Which points each triangle has, and the tree over the triangles, like in build(). They are the same for all
/// terrain, so only the boxes have to be found again when it changes.
struct Topo {
    points: Vec<u32>,
    id: Vec<i32>,
    nd: Vec<i32>,
}
impl Topo {
    fn new() -> Topo {
        let n = FINE_N;
        let mid = ((n + 1) * (n + 1)) as u32;
        let at = |i: usize, j: usize| (j * (n + 1) + i) as u32;
        let mut points = Vec::new();
        for j in 0..n {
            for i in 0..n {
                points.extend([at(i, j), at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1)]);
            }
        }
        for i in 0..n {
            points.extend([mid, at(i, 0), at(i + 1, 0), mid, at(i + 1, n), at(i, n)]);
            points.extend([mid, at(0, i + 1), at(0, i), mid, at(n, i), at(n, i + 1)]);
        }
        let many = points.len() / 3;
        let mut t = Topo { points, id: Vec::new(), nd: Vec::new() };
        t.node(1, &mut |t, first| if first { t.under(2 * n * n, many) } else { t.land(0, n, 0, n) });
        t
    }
    fn node(&mut self, ax: i32, kid: &mut dyn FnMut(&mut Topo, bool)) {
        let me = self.nd.len();
        self.nd.extend([0, 0, -1 - ax]);
        kid(self, true);
        self.nd[me] = (self.nd.len() / 3) as i32;
        kid(self, false);
    }
    fn leaf(&mut self, a: impl IntoIterator<Item = usize>) {
        let from = self.id.len();
        self.id.extend(a.into_iter().map(|v| v as i32));
        self.nd.extend([0, from as i32, (self.id.len() - from) as i32]);
    }
    fn land(&mut self, i0: usize, i1: usize, j0: usize, j1: usize) {
        let (w, h) = (i1 - i0, j1 - j0);
        if w * h < 3 {
            let all = (j0..j1).flat_map(|j| (i0..i1).flat_map(move |i| [(j * FINE_N + i) * 2, (j * FINE_N + i) * 2 + 1]));
            self.leaf(all);
        } else if w >= h {
            let c = (i0 + i1) / 2;
            self.node(0, &mut |t, first| if first { t.land(i0, c, j0, j1) } else { t.land(c, i1, j0, j1) });
        } else {
            let c = (j0 + j1) / 2;
            self.node(2, &mut |t, first| if first { t.land(i0, i1, j0, c) } else { t.land(i0, i1, c, j1) });
        }
    }
    fn under(&mut self, a: usize, b: usize) {
        if b - a < 5 {
            return self.leaf(a..b);
        }
        let c = (a + b) / 2;
        self.node(0, &mut |t, first| if first { t.under(a, c) } else { t.under(c, b) });
    }
    fn boxes(&self, p: &[f32]) -> Vec<f32> {
        let mut bb = vec![0.0; self.nd.len() * 2];
        // the children come after their parents
        for t in (0..self.nd.len() / 3).rev() {
            let [second, from, many] = [0, 1, 2].map(|k| self.nd[t * 3 + k]);
            let (mut lo, mut hi) = ([9f32; 3], [-9f32; 3]);
            let mut add = |a: &[f32], b: &[f32]| {
                for c in 0..3 {
                    lo[c] = if a[c] < lo[c] { a[c] } else { lo[c] };
                    hi[c] = if b[c] > hi[c] { b[c] } else { hi[c] };
                }
            };
            if many < 0 {
                for kid in [t + 1, second as usize] {
                    add(&bb[kid * 6..][..3], &bb[kid * 6 + 3..][..3]);
                }
            } else {
                for i in &self.id[from as usize..][..many as usize] {
                    for q in p[*i as usize * 9..][..9].chunks_exact(3) {
                        add(q, q);
                    }
                }
                lo = lo.map(|v| (v as f64 - 1e-5) as f32);
                hi = hi.map(|v| (v as f64 + 1e-5) as f32);
            }
            bb[t * 6..][..3].copy_from_slice(&lo);
            bb[t * 6 + 3..][..3].copy_from_slice(&hi);
        }
        bb
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_kind_is_closed_and_painting_raises_it() {
        let g: Vec<f32> = (0..65536u32).map(|i| crate::random(i) as f32).collect();
        for k in KINDS {
            let mut paint = vec![0; (FINE_N + 1) * (FINE_N + 1)];
            let at = 40 * (FINE_N + 1) + 50;
            paint[at] = 8000;
            let mut land = Land { kind: k.name, set: [5.0, 3.0, 0.7, 0.0], paint: &[] };
            let mut all = Lands::default();
            let (s, h) = all.model(&land, &g, 1.5, 1.0);
            assert!(s.built.p.iter().all(|v| v.is_finite()) && h.iter().all(|v| *v <= 1.0 && *v > -1.0), "{}", k.name);
            assert_eq!(h[0], h[h.len() - 1], "{}: the edge is not at the bottom", k.name);
            land.paint = &paint;
            assert!(all.heights(&land, &g)[at] > h[at] + 1.9, "{}: painting does nothing", k.name);
        }
    }
    #[test]
    fn the_edges_slope_gently_when_asked() {
        let g: Vec<f32> = (0..65536u32).map(|i| crate::random(i) as f32).collect();
        let n = FINE_N;
        for k in KINDS {
            let high = |far| Lands::default().heights(&Land { kind: k.name, set: [5.0, 3.0, 0.5, far], paint: &[] }, &g);
            // the highest place on the way around, so many squares in from the edges
            let around = |h: &[f64], d: usize| (d..=n - d).flat_map(|i| [(i, d), (i, n - d), (d, i), (n - d, i)]).map(|(i, j)| h[j * (n + 1) + i]).fold(0.0, f64::max);
            let (steep, gentle) = (high(0.0), high(1.0));
            assert!(around(&gentle, 2) < 0.01, "{}: there is still a cliff", k.name);
            assert!(around(&gentle, 2) < around(&steep, 2) * 0.1, "{}: it does nothing", k.name);
            // a short slope leaves the middle as it was, apart from how the top is moved to 1
            let mid = |h: &[f64]| h[50 * (n + 1) + 40] / h[44 * (n + 1) + 55];
            assert!((mid(&steep) - mid(&high(0.3))).abs() < 1e-9, "{}: the middle has changed", k.name);
        }
    }
}
