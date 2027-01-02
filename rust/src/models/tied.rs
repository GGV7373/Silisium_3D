//! Ropes as shapes of the scene: where their ends are tied, and where everything is after the physics in rope.rs.
//! js/shapes/rope.js calls this. It only gathers the shapes, and puts the new places on them.
use crate::{Told, V3, along, angles_of, len, mix, rope, rot_of, scale, sub, times, turn, unturn};

/// A shape in the world
#[derive(Clone, Copy)]
struct Box3 {
    p: V3,
    s: V3,
    r: [f64; 9],
    turned: V3,
}
impl Box3 {
    fn read(v: &mut Told) -> Box3 {
        let (p, s, turned) = (v.v3(), v.v3(), v.v3());
        Box3 { p, s, r: rot_of(turned[0], turned[1], turned[2]), turned }
    }
    /// from a place in its box, from -1 to 1, to the world
    fn out(&self, q: V3) -> V3 {
        along(self.p, turn(&self.r, [0, 1, 2].map(|k| q[k] * self.s[k])), 1.0)
    }
    fn into(self, p: V3) -> V3 {
        let q = unturn(&self.r, sub(p, self.p));
        [0, 1, 2].map(|k| q[k] / self.s[k])
    }
    fn numbers(&self) -> Vec<f64> {
        [self.p, self.s, self.turned].concat()
    }
}
struct Body {
    weight: f64,
    lo: V3,
    hi: V3,
    of: Vec<usize>,
}
#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Free,
    Air,
    Shape(usize),
    Rope(usize),
}
struct Line {
    length: f64,
    r: f64,
    soft: f64,
    wind: f64,
    ends: [(Kind, V3); 2],
    shape: Box3,
    /// its points in the world
    points: Vec<V3>,
}
impl Line {
    /// how many points the physics uses
    fn nodes(&self) -> usize {
        nodes(self.length)
    }
    /// where end k is, 0 or 1
    fn end(&self, k: usize) -> V3 {
        match if k == 0 { self.points.first() } else { self.points.last() } {
            Some(p) => *p,
            None => self.shape.out([0.0, 1.0 - 2.0 * k as f64, 0.0]),
        }
    }
}
fn nodes(length: f64) -> usize {
    (length * 10.0).round().clamp(12.0, 40.0) as usize
}
fn long(p: &[V3]) -> f64 {
    p.windows(2).map(|w| len(sub(w[1], w[0]))).sum()
}
/// What js/shapes/rope.js tells: the ropes, and all the shapes they have to do with
pub struct Knots {
    floor: f64,
    bodies: Vec<Body>,
    /// each shape, and the body it is a part of
    shapes: Vec<(Option<usize>, Box3)>,
    ropes: Vec<Line>,
}
impl Knots {
    pub fn read(v: &[f64]) -> Knots {
        let mut v = Told(v.iter());
        let floor = v.n();
        let mut bodies: Vec<Body> = (0..v.n() as usize).map(|_| Body { weight: v.n(), lo: v.v3(), hi: v.v3(), of: Vec::new() }).collect();
        let shapes: Vec<_> = (0..v.n() as usize)
            .map(|i| {
                let b = v.n();
                let b = (b >= 0.0).then_some(b as usize);
                if let Some(b) = b {
                    bodies[b].of.push(i);
                }
                (b, Box3::read(&mut v))
            })
            .collect();
        let ropes = (0..v.n() as usize)
            .map(|_| {
                let (length, r, soft, wind) = (v.n(), v.n(), v.n(), v.n());
                let ends = [0, 1].map(|_| {
                    let (kind, i) = (v.n(), v.n() as usize);
                    let kind = match kind as usize {
                        1 => Kind::Air,
                        2 => Kind::Shape(i),
                        3 => Kind::Rope(i),
                        _ => Kind::Free,
                    };
                    (kind, v.v3())
                });
                let shape = Box3::read(&mut v);
                let points = (0..v.n() as usize).map(|_| shape.out(v.v3())).collect();
                Line { length, r, soft, wind, ends, shape, points }
            })
            .collect();
        Knots { floor, bodies, shapes, ropes }
    }
    /// where the weight of a body is, as if all its shapes were equally heavy
    fn middle(&self, b: &Body) -> V3 {
        let heavy = |i: usize| self.shapes[i].1.s.iter().product::<f64>().max(1e-9);
        let all: f64 = b.of.iter().map(|i| heavy(*i)).sum();
        scale(b.of.iter().fold([0.0; 3], |n, i| along(n, self.shapes[*i].1.p, heavy(*i))), 1.0 / all)
    }
    /// The ends that do not hang: in the air, or on a shape that is no body
    fn held(&self, place: impl Fn(usize) -> Box3) -> Vec<V3> {
        let mut out = Vec::new();
        for o in &self.ropes {
            for (k, (kind, at)) in o.ends.iter().enumerate() {
                match *kind {
                    Kind::Air => out.push(o.end(k)),
                    Kind::Shape(i) if self.shapes[i].0.is_none() => out.push(place(i).out(*at)),
                    _ => {}
                }
            }
        }
        out
    }
    /// everything in the order that Ropes::read() in rope.rs has. `fresh` forgets how the ropes were
    fn told(&self, fresh: bool) -> Vec<f64> {
        let wind = self.ropes.iter().fold(0.0, |n: f64, o| n.max(o.wind));
        let mut v = vec![self.floor, wind, self.bodies.len() as f64];
        for b in &self.bodies {
            v.push(b.weight);
            v.extend([self.middle(b), b.lo, b.hi].concat());
        }
        v.push(self.ropes.len() as f64);
        let mut held = 0.0;
        for o in &self.ropes {
            let n = o.nodes();
            v.extend([o.length, o.r, o.soft, n as f64]);
            for (kind, at) in o.ends {
                match kind {
                    Kind::Free => v.extend([0.0; 5]),
                    Kind::Rope(i) => v.extend([3.0, i as f64, at[0], 0.0, 0.0]),
                    Kind::Shape(i) if let Some(b) = self.shapes[i].0 => {
                        v.extend([2.0, b as f64]);
                        v.extend(self.shapes[i].1.out(at));
                    }
                    _ => {
                        v.extend([1.0, held, 0.0, 0.0, 0.0]);
                        held += 1.0;
                    }
                }
            }
            if fresh || o.points.len() < 2 {
                v.push(0.0);
                continue;
            }
            // as many points as it needs now
            v.push(n as f64);
            for i in 0..n {
                let t = i as f64 / (n - 1) as f64 * (o.points.len() - 1) as f64;
                let j = (t as usize).min(o.points.len() - 2);
                v.extend(mix(o.points[j], o.points[j + 1], t - j as f64));
            }
        }
        v
    }
    /// How everything is in each picture: for each shape that hangs its middle and its angles ry, rx and rz, and then each
    /// rope as wear() gives it. `moved` has the middle and the angles of the shapes `who` in each picture
    pub fn hang(&self, who: &[f64], moved: &[f64], frames: usize, how: How) -> Vec<f64> {
        let size = who.len() * 6;
        let held: Vec<V3> = (0..frames)
            .flat_map(|f| {
                self.held(|i| {
                    let was = self.shapes[i].1;
                    match who.iter().position(|w| *w as usize == i) {
                        Some(k) if moved.len() == size * frames => {
                            let q = &moved[f * size + k * 6..][..6];
                            Box3 { p: [q[0], q[1], q[2]], r: rot_of(q[3], q[4], q[5]), ..was }
                        }
                        _ => was,
                    }
                })
            })
            .collect();
        let shot = self.bodies.len() * 12 + self.ropes.iter().map(|o| o.nodes() * 3).sum::<usize>();
        let all = rope::hang(&self.told(how.fresh), &held, frames, how.each, how.rest, how.calm, how.push);
        let mut out = Vec::new();
        for d in all.chunks_exact(shot) {
            for (b, o) in &self.shapes {
                let Some(b) = b else { continue };
                let q = &d[b * 12..][..12];
                let r: [f64; 9] = std::array::from_fn(|i| q[3 + i]);
                out.extend(along([q[0], q[1], q[2]], turn(&r, sub(o.p, self.middle(&self.bodies[*b]))), 1.0));
                out.extend(angles_of(&times(&r, &o.r)));
            }
            let mut at = self.bodies.len() * 12;
            for o in &self.ropes {
                let n = o.nodes() * 3;
                out.extend(wear(d[at..at + n].as_chunks().0, o.r));
                at += n;
            }
        }
        out
    }
    /// A number for everything that decides how it hangs, and where it is, in two halves. The same again means that
    /// nothing has changed
    pub fn stamp(&self) -> Vec<u32> {
        let mut v = vec![self.floor];
        v.extend(self.held(|i| self.shapes[i].1).concat());
        for o in &self.ropes {
            v.extend(o.shape.numbers());
            v.extend([o.length, o.r, o.soft]);
            for (kind, at) in o.ends {
                v.extend(at);
                v.push(match kind {
                    Kind::Free => -2.0,
                    Kind::Rope(i) => i as f64,
                    _ => -1.0,
                });
            }
        }
        for b in &self.bodies {
            v.push(b.weight);
            b.of.iter().for_each(|i| v.extend(self.shapes[*i].1.numbers()));
        }
        // + 0.0, since a file does not keep the sign of zero
        let h = v.iter().flat_map(|v| (v + 0.0).to_le_bytes()).fold(0xcbf29ce484222325u64, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3));
        vec![(h >> 32) as u32, h as u32]
    }
}
/// How the physics runs, see hang() in rope.rs
pub struct How {
    pub each: f64,
    pub rest: bool,
    pub calm: f64,
    pub push: V3,
    pub fresh: bool,
}
/// The shape of a rope through some points: the middle and half the size of the box around it, how long it is, and the
/// points from -1 to 1 in the box
pub fn wear(points: &[V3], r: f64) -> Vec<f64> {
    let [lo, hi] = crate::bounds(points.iter());
    let edge = r * 1.7;
    let shape = Box3 { p: mix(lo, hi, 0.5), s: [0, 1, 2].map(|k| (hi[k] - lo[k]) / 2.0 + edge), r: rot_of(0.0, 0.0, 0.0), turned: [0.0; 3] };
    let mut v = [shape.p, shape.s].concat();
    v.push(long(points));
    v.extend(points.iter().flat_map(|q| shape.into(*q).map(|v| (v * 1e6).round() / 1e6)));
    v
}
/// The same for a new rope of this length from p to q, before the physics has seen it
pub fn first(p: V3, q: V3, length: f64, r: f64) -> Vec<f64> {
    let n = nodes(length);
    let far = len(sub(q, p));
    let sag = (0.375 * far * (length - far)).max(0.0).sqrt();
    let line: Vec<V3> = (0..n)
        .map(|i| {
            let t = i as f64 / (n - 1) as f64;
            let [x, y, z] = mix(p, q, t);
            [x, y - 4.0 * sag * t * (1.0 - t), z]
        })
        .collect();
    wear(&line, r)
}
/// The number of the line closest to [0, 0], if one is closer than `most`. The lines follow each other, each ends with a
/// NaN, and points that cannot be seen are NaN too
pub fn near(lines: &[[f64; 2]], most: f64) -> i32 {
    let (mut best, mut id, mut line) = (most, -1, 0);
    for w in lines.windows(2) {
        let ([a, b], [c, d]) = (w[0], w[1]);
        let (x, y) = (c - a, d - b);
        let l = x * x + y * y;
        let t = if l > 0.0 { (-(a * x + b * y) / l).clamp(0.0, 1.0) } else { 0.0 };
        let r = (a + x * t).hypot(b + y * t);
        if r < best {
            (best, id) = (r, line);
        }
        // the second number of an end is 1, and of a hidden point 0
        if c.is_nan() && d == 1.0 {
            line += 1;
        }
    }
    id
}
#[cfg(test)]
mod tests {
    use super::*;
    const NO: [f64; 2] = [f64::NAN, 0.0];
    const END: [f64; 2] = [f64::NAN, 1.0];
    #[test]
    fn a_box_around_a_rope() {
        let p = [[0.0, 3.0, 0.0], [1.0, 1.0, 0.5], [2.0, 3.0, 0.0]];
        let v = wear(&p, 0.01);
        let b = Box3 { p: [v[0], v[1], v[2]], s: [v[3], v[4], v[5]], r: rot_of(0.0, 0.0, 0.0), turned: [0.0; 3] };
        for (q, l) in p.iter().zip(v[7..].as_chunks::<3>().0) {
            assert!(len(sub(b.out(*l), *q)) < 1e-5);
        }
        assert!((v[6] - long(&p)).abs() < 1e-12);
    }
    #[test]
    fn the_closest_rope_is_found() {
        let lines = [[5.0, -9.0], [5.0, 9.0], END, [-3.0, -9.0], [-3.0, 9.0], END, [-9.0, 1.0], NO, [9.0, 1.0], END];
        assert_eq!(near(&lines, 6.0), 1);
        assert_eq!(near(&lines, 2.0), -1);
        assert_eq!(near(&lines[..3], 6.0), 0);
    }
    /// a ball on a rope from a beam
    fn swing(len: f64, x: f64) -> Vec<f64> {
        let mut v = vec![0.0, 1.0, 2.0, 0.2, 0.7, -0.3, 0.8, 1.3, 0.3, 2.0];
        v.extend([-1.0, x, 4.0, 0.0, 2.0, 0.1, 0.2, 0.0, 0.0, 0.0]);
        v.extend([0.0, 0.5, 1.0, 0.0, 0.3, 0.3, 0.3, 0.0, 0.0, 0.0]);
        v.extend([1.0, len, 0.02, 0.0, 0.0, 2.0, 0.0, 0.0, -1.0, 0.0, 2.0, 1.0, 0.0, 1.0, 0.0]);
        v.extend([0.0, 2.6, 0.0, 1.0, 1.3, 1.0, 0.0, 0.0, 0.0, 0.0]);
        v
    }
    #[test]
    fn what_hangs_comes_to_rest_below() {
        let t = Knots::read(&swing(2.0, 0.0));
        let how = || How { each: 1.0 / 24.0, rest: true, calm: 0.15, push: [0.0; 3], fresh: false };
        let d = t.hang(&[], &[], 1, how());
        assert!(len(sub([d[0], d[1], d[2]], [0.0, 1.6, 0.0])) < 0.01, "{:?}", &d[..6]);
        // the beam moves, and then it is left behind
        let way: Vec<f64> = (0..12).flat_map(|f| [f as f64 * 0.1, 4.0, 0.0, 0.0, 0.0, 0.0]).collect();
        let d = t.hang(&[0.0], &way, 12, how());
        let last = &d[d.len() / 12 * 11..];
        assert!(last[0] > 0.05 && last[0] < 1.0, "{}", last[0]);
    }
    #[test]
    fn the_stamp_changes_with_the_scene() {
        let stamp = |l, x| Knots::read(&swing(l, x)).stamp();
        assert_eq!(stamp(2.0, 0.0), stamp(2.0, -0.0));
        assert_ne!(stamp(2.0, 0.0), stamp(2.1, 0.0));
        assert_ne!(stamp(2.0, 0.0), stamp(2.0, 0.1));
    }
}
