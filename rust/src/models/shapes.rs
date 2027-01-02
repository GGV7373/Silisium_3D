//! Shapes as triangles: the simple ones, those made from settings, and what bend and twist do to them. js/shapes/build.js
//! calls this. A shape goes from -1 to 1, and rx and rz are its width and length compared to its height.
use crate::{
    PI, V3,
    build::{Built, build},
    cl,
    land::{Land, Lands},
    rope,
};

type Line = Vec<[f64; 2]>;
/// How a corner is counted while a shape is cut: x, y, z and the place in its picture
type Corner = [f64; 5];

/// A model like the ones from meshOf() in mesh.js
#[derive(Default)]
pub struct Shape {
    pub built: Built,
    /// the corners as whole numbers, where 32767 is k
    pub i: Vec<i16>,
    /// the place of each corner in its picture, if it has one
    pub uv: Vec<f32>,
    /// the outermost corners, to find the bounds quickly
    pub far: Vec<V3>,
    pub k: f64,
    /// radius compared to half the height
    pub r: f64,
    /// for a bent shape: which triangle each one is a piece of
    pub from: Vec<i32>,
}
/// What js/shapes/build.js tells about a shape
#[derive(Default)]
pub struct Asked<'a> {
    pub kind: &'a str,
    /// its settings: how thick or round it is, or if an outline is smooth and then its points, or half the size of its box
    pub set: &'a [f64],
    /// its triangles, which way the corners face and their places in a picture, if JavaScript has them
    pub tris: &'a [V3],
    pub out: &'a [V3],
    pub uv: &'a [f64],
    pub land: Land<'a>,
    /// width and length compared to the height
    pub rx: f64,
    pub rz: f64,
    /// in degrees
    pub twist: f64,
    pub curve: f64,
}

fn round(a: f64) -> [f64; 2] {
    [a.cos(), a.sin()]
}
/// angle number i of n around a circle
fn part(i: usize, n: usize) -> [f64; 2] {
    round(i as f64 * 2.0 * PI / n as f64)
}
fn half_up(v: f64) -> i16 {
    (v + 0.5).floor() as i16
}

// ---------- the simple shapes ----------
/// A simple shape: corners, and which way each one faces
pub fn simple(kind: &str) -> (Vec<V3>, Vec<V3>) {
    let mut out = (Vec::new(), Vec::new());
    let a = &mut out;
    match kind {
        "sphere" => grid(a, 32, |[x, z], b| {
            let [y, s] = round(b * PI);
            let q = [s * x, y, s * z];
            (q, q)
        }),
        "torus" => grid(a, 32, |[x, z], b| {
            let [c, y] = round(b * (2.0 * PI));
            let l = 0.72 + 0.28 * c;
            ([l * x, y, l * z], [c * x, y * 0.28, c * z])
        }),
        "cyl" => {
            grid(a, 1, |[x, z], b| ([x, b * 2.0 - 1.0, z], [x, 0.0, z]));
            cap(a, 1.0);
            cap(a, -1.0);
        }
        "cone" => {
            grid(a, 8, |[x, z], b| ([x * (1.0 - b), b * 2.0 - 1.0, z * (1.0 - b)], [x, 0.5, z]));
            cap(a, -1.0);
        }
        "box" => {
            for k in 0..3 {
                for q in [1.0, -1.0] {
                    let mut n = [0.0; 3];
                    n[k] = q;
                    let v = [[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0]].map(|[a, b]| {
                        let mut v = [q; 3];
                        v[(k + 1) % 3] = a;
                        v[(k + 2) % 3] = b;
                        v
                    });
                    flat(a, n, &v);
                }
            }
        }
        "pyr" => {
            flat(a, [0.0, -1.0, 0.0], &[[-1.0, -1.0, -1.0], [1.0, -1.0, -1.0], [1.0, -1.0, 1.0], [-1.0, -1.0, 1.0]]);
            for [x, z] in [[1.0, 0.0], [0.0, 1.0], [-1.0, 0.0], [0.0, -1.0f64]] {
                flat(a, [2.0 * x, 1.0, 2.0 * z], &[[x + z, -1.0, z + x], [x - z, -1.0, z - x], [0.0, 1.0, 0.0]]);
            }
        }
        "octa" => {
            for x in [1.0, -1.0] {
                for y in [1.0, -1.0] {
                    for z in [1.0, -1.0] {
                        flat(a, [x, y, z], &[[x, 0.0, 0.0], [0.0, y, 0.0], [0.0, 0.0, z]]);
                    }
                }
            }
        }
        k => panic!("there is no shape {k}"),
    }
    out
}
type Faces = (Vec<V3>, Vec<V3>);
/// 64 steps around and `nv` from the bottom to the top
fn grid((p, n): &mut Faces, nv: usize, f: impl Fn([f64; 2], f64) -> (V3, V3)) {
    for i in 0..64 {
        for j in 0..nv {
            for (a, b) in [(0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)] {
                let (q, m) = f(round((i + a) as f64 / 64.0 * 2.0 * PI), (j + b) as f64 / nv as f64);
                p.push(q);
                n.push(m);
            }
        }
    }
}
fn cap((p, n): &mut Faces, y: f64) {
    for i in 0..64 {
        let at = |i: usize| {
            let [x, z] = round(i as f64 / 32.0 * PI);
            [x, y, z]
        };
        p.extend([[0.0, y, 0.0], at(i), at(i + 1)]);
        n.extend([[0.0, y, 0.0]; 3]);
    }
}
fn flat((p, n): &mut Faces, way: V3, v: &[V3]) {
    for i in 2..v.len() {
        p.extend([v[0], v[i - 1], v[i]]);
        n.extend([way; 3]);
    }
}
/// The triangles of a simple shape, with every one facing out
pub fn facing_out(kind: &str) -> Vec<V3> {
    let (p, n) = simple(kind);
    let mut out = Vec::with_capacity(p.len());
    for (t, n) in p.as_chunks::<3>().0.iter().zip(n.as_chunks::<3>().0) {
        let [a, b, c] = *t;
        let (u, w) = (crate::sub(b, a), crate::sub(c, a));
        // the normals of the corners together, since those at a tip may be odd
        let d: f64 = (0..3)
            .map(|k| {
                let (i, j) = ((k + 1) % 3, (k + 2) % 3);
                (u[i] * w[j] - u[j] * w[i]) * (n[0][k] + n[1][k] + n[2][k])
            })
            .sum();
        if d.abs() > 1e-9 {
            out.extend(if d > 0.0 { [a, b, c] } else { [a, c, b] });
        }
    }
    out
}

// ---------- shapes that are made from their settings ----------
/// The whole outline of a turned shape, from the middle and back to it
fn outline(set: &[f64]) -> Line {
    let smooth = set[0] != 0.0;
    let p = set[1..].as_chunks::<2>().0;
    let top = p.iter().fold(f64::MIN, |a, q| a.max(q[0]));
    // never so thin that nothing is left
    let a: Line = p.iter().map(|q| if top < 0.05 { [0.05, q[1]] } else { *q }).collect();
    let lo = a.iter().fold(f64::MAX, |m, q| m.min(q[1]));
    let hi = a.iter().fold(f64::MIN, |m, q| m.max(q[1]));
    let mut out = vec![[0.0, a[0][1]], a[0]];
    for i in 1..a.len() {
        let q = [a[i.max(2) - 2], a[i - 1], a[i], a[(i + 1).min(a.len() - 1)]];
        if smooth {
            for k in 1..6 {
                // a soft curve through all the points, but never outside them
                let t = k as f64 / 6.0;
                let [r, y] = [0, 1].map(|c| {
                    (2.0 * q[1][c]
                        + (q[2][c] - q[0][c]) * t
                        + (2.0 * q[0][c] - 5.0 * q[1][c] + 4.0 * q[2][c] - q[3][c]) * t * t
                        + (3.0 * q[1][c] - q[0][c] - 3.0 * q[2][c] + q[3][c]) * t * t * t)
                        / 2.0
                });
                out.push([cl(r, 0.0, top.max(0.05)), cl(y, lo, hi)]);
            }
        }
        out.push(a[i]);
    }
    out.push([0.0, a[a.len() - 1][1]]);
    out
}
/// The outline of a shape that is spun around the middle, or nothing for the others
pub fn line_of(kind: &str, set: &[f64]) -> Option<Line> {
    match kind {
        "turn" => Some(outline(set)),
        "tube" => {
            let r = 1.0 - set[0].min(0.98);
            Some(vec![[1.0, -1.0], [1.0, 1.0], [r, 1.0], [r, -1.0], [1.0, -1.0]])
        }
        "dome" => {
            let mut a = vec![[0.0, -1.0]];
            a.extend((0..16).map(|i| {
                let [c, s] = round(i as f64 / 32.0 * PI);
                [c, s * 2.0 - 1.0]
            }));
            a.push([0.0, 1.0]);
            Some(a)
        }
        _ => None,
    }
}
/// Triangles for an outline that is spun around the middle in n steps
fn spin(mut line: Line, n: usize) -> Vec<V3> {
    let area: f64 = line.windows(2).map(|q| q[0][0] * q[1][1] - q[1][0] * q[0][1]).sum();
    if area < 0.0 {
        line.reverse(); // or it would be inside out
    }
    let around: Vec<[f64; 2]> = (0..n).map(|i| part(i, n)).collect();
    let at = |i: usize, [r, y]: [f64; 2]| {
        let [c, s] = around[i % n];
        [r * c, y, r * s]
    };
    let mut out = Vec::new();
    for w in line.windows(2) {
        let [p, q] = [w[0], w[1]];
        if p == q {
            continue;
        }
        for i in 0..n {
            if p[0] > 0.0 {
                out.extend([at(i, p), at(i, q), at(i + 1, p)]);
            }
            if q[0] > 0.0 {
                out.extend([at(i, q), at(i + 1, q), at(i + 1, p)]);
            }
        }
    }
    out
}
/// The same outline as lines: rings, and the outline itself on eight sides
fn spin_lines(line: &Line, rings: impl Iterator<Item = [f64; 2]>) -> Vec<Vec<V3>> {
    let ring = |[r, y]: [f64; 2]| {
        (0..=24)
            .map(|i| {
                let [c, s] = part(i, 24);
                [c * r, y, s * r]
            })
            .collect()
    };
    let mut out: Vec<Vec<V3>> = rings.filter(|q| q[0] > 0.0).map(ring).collect();
    out.extend((1..=8).map(|i| {
        let [c, s] = part(i, 8);
        line.iter().map(|&[r, y]| [r * c, y, r * s]).collect::<Vec<_>>()
    }));
    out
}
/// Half the size of a box with round edges, and the radius of those, when it is 1 high
fn box_edge(e: f64, rx: f64, rz: f64) -> (V3, f64) {
    ([rx, 1.0, rz], e * rx.min(1.0).min(rz))
}
fn round_box(e: f64, rx: f64, rz: f64) -> Vec<V3> {
    let (d, r) = box_edge(e, rx, rz);
    // each quarter turn has its own steps, with the flat sides between them
    let steps: Vec<([f64; 2], usize)> =
        (0..4).flat_map(|q| (0..9).map(move |i| (round((q as f64 + i as f64 / 8.0) * PI / 2.0), q))).collect();
    let at = |([cv, sv], q): ([f64; 2], usize), ([cu, su], c): ([f64; 2], usize)| {
        let flat = |k: usize, up: bool| if up { d[k] - r } else { r - d[k] };
        let w = sv * r;
        [(flat(0, c == 0 || c == 3) + cu * w) / d[0], flat(1, q == 0) + cv * r, (flat(2, c < 2) + su * w) / d[2]]
    };
    let mut out = Vec::new();
    let mut quad = |a: V3, b, c: V3, g| out.extend([a, b, c, a, c, g]);
    for j in 1..18 {
        for i in 0..36 {
            let (u, w) = (steps[i], steps[(i + 1) % 36]);
            quad(at(steps[j - 1], u), at(steps[j - 1], w), at(steps[j], w), at(steps[j], u));
        }
    }
    let c = [0, 9, 18, 27].map(|i| at(steps[0], steps[i]));
    quad(c[3], c[2], c[1], c[0]);
    let c = [0, 9, 18, 27].map(|i| at(steps[17], steps[i]));
    quad(c[0], c[1], c[2], c[3]);
    // the tips have triangles without a size
    drop_empty(&out)
}
/// The triangles that have a size
pub fn drop_empty(p: &[V3]) -> Vec<V3> {
    let same = |a: V3, b: V3| (0..3).all(|k| (a[k] - b[k]).abs() < 1e-6);
    p.as_chunks::<3>().0.iter().filter(|[a, b, c]| !same(*a, *b) && !same(*b, *c) && !same(*a, *c)).flatten().copied().collect()
}
/// the edge of each flat side
fn round_box_lines(e: f64, rx: f64, rz: f64) -> Vec<Vec<V3>> {
    let (d, r) = box_edge(e, rx, rz);
    let f = d.map(|v| 1.0 - r / v);
    let mut out = Vec::new();
    for k in 0..3 {
        for side in [1.0, -1.0] {
            let corner = |[a, b]: [f64; 2]| {
                let mut v = [side; 3];
                let (i, j) = ((k + 1) % 3, (k + 2) % 3);
                v[i] = a * f[i];
                v[j] = b * f[j];
                v
            };
            out.push([[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0], [-1.0, -1.0]].map(corner).to_vec());
        }
    }
    out
}

// ---------- bend and twist ----------
/// Cuts triangles until none is taller than 1/8. An edge is always cut in the middle, so two triangles that share it
/// still fit together. Each has the number of the one it is from
fn cut(mut todo: Vec<([Corner; 3], i32)>) -> Vec<([Corner; 3], i32)> {
    let mut out = Vec::new();
    while let Some((t, from)) = todo.pop() {
        let h = [0, 1, 2].map(|k| (t[k][1] - t[(k + 1) % 3][1]).abs());
        let k = (1..3).fold(0, |a, k| if h[k] > h[a] { k } else { a });
        if h[k] <= 0.1251 {
            out.push((t, from));
            continue;
        }
        let [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
        let mut m = a;
        for i in 0..5 {
            m[i] = (a[i] + b[i]) / 2.0;
        }
        todo.extend([([a, m, c], from), ([m, b, c], from)]);
    }
    out
}
impl Asked<'_> {
    fn bent(&self) -> bool {
        self.twist != 0.0 || self.curve != 0.0
    }
    /// Moves a point. The bottom stays in place, and a positive bend goes to the right
    fn warp(&self, [x, mut y, z]: V3) -> V3 {
        let (rx, rz) = (self.rx, self.rz);
        let be = self.curve * PI / 180.0;
        let t = (y + 1.0) / 2.0;
        let [c, s] = round(self.twist * PI / 180.0 * t);
        let (x, z) = (x * rx, z * rz);
        let (mut x, z) = (x * c + z * s, z * c - x * s);
        if be != 0.0 {
            let r = 2.0 / be;
            let [c, s] = round(be * t);
            y = (r - x) * s - 1.0;
            x = r - (r - x) * c;
        }
        [x / rx, y, z / rz]
    }
    /// the corners before it is bent, with every triangle facing out
    fn base(&self, lands: &mut Lands, g: &[f32]) -> Vec<V3> {
        match self.kind {
            "mesh" | "melt" => self.tris.to_vec(),
            "land" => lands.triangles(&self.land, g),
            "rbox" => round_box(self.set[0], self.rx, self.rz),
            "rope" => {
                let [p, _] = rope::skin(self.set, self.rx, self.rz);
                p
            }
            k => match line_of(k, self.set) {
                Some(l) => spin(l, if k == "turn" { 48 } else { 64 }),
                None => facing_out(k),
            },
        }
    }
    /// The shape as a model
    pub fn made(&self, lands: &mut Lands, g: &[f32]) -> Shape {
        let mut p = self.base(lands, g);
        let mut uv: Vec<f32> = Vec::new();
        let mut from = Vec::new();
        if self.bent() {
            let corner = |i: usize| {
                let [x, y, z] = p[i];
                let [u, v] = if self.uv.is_empty() { [0.0; 2] } else { [self.uv[i * 2], self.uv[i * 2 + 1]] };
                [x, y, z, u, v]
            };
            let c = cut((0..p.len() / 3).map(|t| ([0, 1, 2].map(|k| corner(t * 3 + k)), t as i32)).collect());
            from = c.iter().map(|t| t.1).collect();
            let c: Vec<[Corner; 3]> = c.into_iter().map(|t| t.0).collect();
            if !self.uv.is_empty() {
                uv = c.iter().flatten().flat_map(|q| [q[3] as f32, q[4] as f32]).collect();
            }
            p = c.iter().flatten().map(|q| self.warp([q[0], q[1], q[2]])).collect();
        }
        let dim = [self.rx, 1.0, self.rz];
        let k = p.iter().flatten().fold(0.0, |a: f64, v| a.max(v.abs()));
        let i: Vec<i16> = p.iter().flatten().map(|v| half_up(v / k * 32767.0)).collect();
        let mut built = build(&i, k, dim);
        if !self.bent() {
            // the exact way out at a point, since the triangles alone would make flat sides look round
            let faces: Option<Vec<V3>> = if !self.out.is_empty() {
                let f = [0, 1, 2].map(|c| self.set[c] / dim[c]);
                Some(self.out.iter().map(|q| [0, 1, 2].map(|c| q[c] * f[c])).collect())
            } else if self.kind == "rope" {
                let [_, n] = rope::skin(self.set, self.rx, self.rz);
                Some(n)
            } else if self.kind == "rbox" {
                let (d, r) = box_edge(self.set[0], self.rx, self.rz);
                Some(p.iter().map(|q| [0, 1, 2].map(|k| q[k] * d[k] - cl(q[k] * d[k], r - d[k], d[k] - r))).collect())
            } else {
                None
            };
            if let Some(faces) = faces {
                built.n = faces.iter().flat_map(|q| facing(*q)).collect();
            }
        }
        let far = far_points(&p, dim);
        let r = p.iter().fold(0.0, |a: f64, q| a.max((q[0] * dim[0]).powi(2) + q[1].powi(2) + (q[2] * dim[2]).powi(2))).sqrt();
        Shape { built, i, uv, far, k, r, from }
    }
    /// The shape as lines, from `own` if it is not one of those that are made from settings
    pub fn lines(&self, own: Vec<Vec<V3>>, lands: &mut Lands, g: &[f32]) -> Vec<Vec<V3>> {
        let a = if !own.is_empty() {
            own
        } else {
            match self.kind {
                "land" => lands.lines(&self.land, g),
                "rbox" => round_box_lines(self.set[0], self.rx, self.rz),
                "rope" => vec![self.set[2..].as_chunks().0.to_vec()],
                k => match line_of(k, self.set) {
                    None => Vec::new(),
                    Some(l) => match k {
                        "turn" => spin_lines(&l, self.set[1..].as_chunks().0.iter().copied()),
                        "dome" => spin_lines(&l, l.iter().copied().skip(1).step_by(5)),
                        _ => spin_lines(&l, l.iter().copied()),
                    },
                },
            }
        };
        if !self.bent() {
            return a;
        }
        // the lines are bent too, in short pieces
        a.iter()
            .map(|l| {
                let mut out: Vec<V3> = l.first().map(|p| self.warp(*p)).into_iter().collect();
                for w in l.windows(2) {
                    let step = |k: usize| [0, 1, 2].map(|j| w[0][j] + (w[1][j] - w[0][j]) * k as f64 / 8.0);
                    out.extend((1..=8).map(|k| self.warp(step(k))));
                }
                out
            })
            .collect()
    }
}
/// a direction of any length as whole numbers, where 32767 is 1
pub fn facing(q: V3) -> [i16; 3] {
    let l = crate::len(q);
    let l = if l > 0.0 { l } else { 1.0 };
    q.map(|v| half_up(v / l * 32767.0))
}
/// The outermost of the points p in 26 directions
pub fn far_points(p: &[V3], dim: V3) -> Vec<V3> {
    let ways: [V3; 27] = std::array::from_fn(|d| {
        [(d % 3) as f64 - 1.0, (d / 3 % 3) as f64 - 1.0, (d / 9) as f64 - 1.0]
    });
    ways.iter()
        .map(|w| {
            let e = [w[0] * dim[0], w[1], w[2] * dim[2]];
            let mut best = (-1e9, [0.0; 3]);
            for q in p {
                let v = crate::dot(*q, e);
                if v > best.0 {
                    best = (v, *q);
                }
            }
            best.1
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ask<'a>(kind: &'a str, set: &'a [f64], twist: f64, curve: f64) -> Asked<'a> {
        let land = Land { kind: "", set: [1.0, 3.0, 0.5, 0.0], paint: &[] };
        Asked { kind, set, tris: &[], out: &[], uv: &[], land, rx: 0.5, rz: 0.4, twist, curve }
    }
    /// the volume, which is below 0 if the triangles face inwards
    fn volume(s: &Shape) -> f64 {
        s.built.p.chunks_exact(9).map(|t| {
            let [a, b, c] = [0, 3, 6].map(|i| [t[i] as f64, t[i + 1] as f64, t[i + 2] as f64]);
            crate::dot(a, [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]) / 6.0
        }).sum()
    }
    #[test]
    fn shapes_face_out_and_keep_their_volume_when_twisted() {
        let g = vec![0.5; 65536];
        let vase = [1.0, 0.0, -1.0, 1.0, 0.0, 0.3, 1.0];
        for (kind, set) in [
            ("sphere", &[][..]), ("box", &[]), ("cyl", &[]), ("cone", &[]), ("pyr", &[]), ("octa", &[]), ("torus", &[]),
            ("tube", &[0.25]), ("dome", &[]), ("rbox", &[0.25]), ("turn", &vase), ("land", &[]),
        ] {
            let at = |twist, curve| volume(&ask(kind, set, twist, curve).made(&mut Lands::default(), &g));
            let plain = at(0.0, 0.0);
            assert!(plain > 0.0, "{kind}: {plain}");
            assert!((at(60.0, 0.0) / plain - 1.0).abs() < 0.06, "{kind}: {plain} and {}", at(60.0, 0.0));
            assert!(at(0.0, 70.0) > 0.0);
        }
    }
}
