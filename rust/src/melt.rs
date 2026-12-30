//! Shapes that melt together, see melt.js. The surface is found from distances: every shape tells how far away a
//! point is, below 0 inside. A soft minimum of them all has round joints.
use crate::{V3, cl};

enum Kind<'a> {
    Ball,
    /// how round the corners are
    Box(f64),
    /// flat sides, as a direction and a distance
    Sides(&'a [f64]),
    /// how thick the ring is
    Ring(f64),
    /// a shape that is spun, from its outline
    Spun(&'a [f64], f64),
}
struct Shape<'a> {
    p: &'a [f64],
    s: &'a [f64],
    r: &'a [f64],
    /// how softly it melts
    k: f64,
    kind: Kind<'a>,
}
fn len(v: V3) -> f64 {
    (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt()
}

impl Shape<'_> {
    fn far(&self, at: V3) -> f64 {
        let r = self.r;
        let q = [0, 1, 2].map(|i| at[i] - self.p[i]);
        let [x, y, z] = [0, 1, 2].map(|i| r[i] * q[0] + r[i + 3] * q[1] + r[i + 6] * q[2]);
        let [a, b, c] = [self.s[0], self.s[1], self.s[2]];
        match self.kind {
            Kind::Ball => {
                let n = len([x / a, y / b, z / c]);
                let g = len([x / a / a, y / b / b, z / c / c]);
                if g > 1e-9 { n * (n - 1.0) / g } else { -a.min(b).min(c) }
            }
            Kind::Box(r) => {
                let [x, y, z] = [x.abs() - a + r, y.abs() - b + r, z.abs() - c + r];
                len([x.max(0.0), y.max(0.0), z.max(0.0)]) + x.max(y).max(z).min(0.0) - r
            }
            Kind::Sides(p) => {
                p.chunks_exact(4).fold(-1e9, |d, n| f64::max(d, x * n[0] + y * n[1] + z * n[2] - n[3]))
            }
            Kind::Ring(r) => ((((x / a).hypot(z / c) - 0.72) / 0.28).hypot(y / b) - 1.0) * r,
            Kind::Spun(line, wide) => outline(line, (x / a).hypot(z / c) * wide, y),
        }
    }
}
/// The distance from r, y to an outline of [r, y] points, below 0 inside
fn outline(line: &[f64], r: f64, y: f64) -> f64 {
    let n = line.len() / 2;
    let (mut best, mut odd) = (1e18, false);
    for i in 0..n {
        let j = (i + 1) % n;
        let [r0, y0, r1, y1] = [line[i * 2], line[i * 2 + 1], line[j * 2], line[j * 2 + 1]];
        if (y0 > y) != (y1 > y) && r < (r1 - r0) * (y - y0) / (y1 - y0) + r0 {
            odd = !odd;
        }
        // the way back along the middle is not a side
        if r0 == 0.0 && r1 == 0.0 {
            continue;
        }
        let (u, v) = (r1 - r0, y1 - y0);
        let l = u * u + v * v;
        let t = cl(((r - r0) * u + (y - y0) * v) / if l > 0.0 { l } else { 1.0 }, 0.0, 1.0);
        let (p, q) = (r - r0 - u * t, y - y0 - v * t);
        best = f64::min(best, p * p + q * q);
    }
    if odd { -best.sqrt() } else { best.sqrt() }
}
/// The distance to all the shapes together. The widest joints come first, so the smaller of two decides
fn together(all: &[Shape], at: V3) -> f64 {
    let mut d = 1e9;
    for q in all {
        // never more than the real distance, and quick
        let least = len([0, 1, 2].map(|i| at[i] - q.p[i])) - len([q.s[0], q.s[1], q.s[2]]);
        if d < 1e8 && least > d + q.k {
            continue;
        }
        let e = q.far(at);
        let h = (q.k - (d - e).abs()).max(0.0) / q.k;
        d = d.min(e) - h * h * q.k / 4.0;
    }
    d
}
/// `v` has for each shape: its place, half its size, its turn, how softly it melts, the number of its kind and how
/// many numbers that needs, and then those. meltTris() in melt.js writes them
fn read(mut v: &[f64]) -> Vec<Shape<'_>> {
    let mut out = Vec::new();
    while !v.is_empty() {
        let (head, rest) = v.split_at(18);
        let (own, next) = rest.split_at(head[17] as usize);
        let kind = match head[16] as usize {
            0 => Kind::Ball,
            1 => Kind::Box(own[0]),
            2 => Kind::Sides(own),
            3 => Kind::Ring(own[0]),
            _ => Kind::Spun(own, (head[3] + head[5]) / 2.0),
        };
        out.push(Shape { p: &head[..3], s: &head[3..6], r: &head[6..15], k: head[15], kind });
        v = next;
    }
    out.sort_by(|a, b| b.k.total_cmp(&a.k));
    out
}
/// The surface as triangles, from -1 to 1 in the box b, and the way out at each corner. Space is divided into
/// cubes, and each cube that the surface goes through gets one point
pub fn melt(shapes: &[f64], b: V3, fine: f64) -> [Vec<f64>; 2] {
    let shapes = read(shapes);
    let far = |p| together(&shapes, p);
    let most = b[0].max(b[1]).max(b[2]);
    let h = 2.0 * most / fine;
    // room around it, for joints that bulge out
    let lo = b.map(|v| -v - 2.5 * h - 0.08 * most);
    let [nx, ny, nz] = lo.map(|v| (-2.0 * v / h).ceil() as usize + 1);
    let at = |i: usize, j: usize, k: usize| (k * ny + j) * nx + i;
    let mut f = Vec::with_capacity(nx * ny * nz);
    for k in 0..nz {
        for j in 0..ny {
            for i in 0..nx {
                let d = far([lo[0] + i as f64 * h, lo[1] + j as f64 * h, lo[2] + k as f64 * h]) as f32;
                f.push(if d == 0.0 || d.is_nan() { 1e-9 } else { d });
            }
        }
    }
    // wide enough to go softly around sharp edges
    let e = h * 0.45;
    let slope = |p: V3| {
        let g = [0, 1, 2].map(|k| {
            let (mut u, mut v) = (p, p);
            u[k] += e;
            v[k] -= e;
            far(u) - far(v)
        });
        let l = len(g);
        g.map(|v| if l > 0.0 { v / l } else { v })
    };
    let mut id = vec![usize::MAX; f.len()];
    let (mut points, mut ways) = (Vec::new(), Vec::new());
    for k in 0..nz - 1 {
        for j in 0..ny - 1 {
            for i in 0..nx - 1 {
                let c: [f64; 8] = std::array::from_fn(|q| f[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))] as f64);
                let inside = c.iter().filter(|v| **v < 0.0).count();
                if inside == 0 || inside == 8 {
                    continue;
                }
                // the middle of where the sides of the cube are crossed
                let (mut p, mut m) = ([0.0; 3], 0.0);
                for q in 0..8usize {
                    for a in 0..3 {
                        let s = 1 << a;
                        if q & s != 0 || (c[q] < 0.0) == (c[q | s] < 0.0) {
                            continue;
                        }
                        m += 1.0;
                        for (x, v) in p.iter_mut().enumerate() {
                            *v += (q >> x & 1) as f64;
                        }
                        p[a] += c[q] / (c[q] - c[q | s]);
                    }
                }
                let cube = [i, j, k];
                let v: V3 = std::array::from_fn(|a| lo[a] + (cube[a] as f64 + p[a] / m) * h);
                // onto the real surface
                let (g, d) = (slope(v), cl(far(v), -h / 2.0, h / 2.0));
                let v: V3 = std::array::from_fn(|a| v[a] - g[a] * d);
                id[at(i, j, k)] = points.len();
                points.push([v[0] / b[0], v[1] / b[1], v[2] / b[2]]);
                ways.push(slope(v));
            }
        }
    }
    let mut out = [Vec::new(), Vec::new()];
    // four cubes meet around every side of a cube that is crossed
    for k in 1..nz - 1 {
        for j in 1..ny - 1 {
            for i in 1..nx - 1 {
                let v = f[at(i, j, k)] < 0.0;
                for (w, mut c) in [
                    (at(i + 1, j, k), [at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)]),
                    (at(i, j + 1, k), [at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)]),
                    (at(i, j, k + 1), [at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)]),
                ] {
                    if (f[w] < 0.0) == v {
                        continue;
                    }
                    if !v {
                        c.reverse();
                    }
                    for q in [0, 1, 2, 0, 2, 3] {
                        out[0].extend(points[id[c[q]]]);
                        out[1].extend(ways[id[c[q]]]);
                    }
                }
            }
        }
    }
    out
}

#[test]
fn a_ball_stays_a_ball() {
    let mut v = vec![0.0, 0.0, 0.0, 1.0, 1.0, 1.0];
    v.extend([1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.1, 0.0, 0.0]);
    let [p, n] = melt(&v, [1.0; 3], 20.0);
    assert!(p.len() > 9000 && p.len() == n.len());
    assert!(p.chunks_exact(3).all(|p| (len([p[0], p[1], p[2]]) - 1.0).abs() < 0.01));
}
