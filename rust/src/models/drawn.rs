//! Models from outlines, so nobody has to write a list of faces: a flat drawing with a thickness, a pipe along a path, and
//! a hull between several outlines. See js/scene/ai.js. All of them are rings of points with a skin between them, and
//! written.rs makes the model from that.
use crate::{PI, V3, along, cut::cross, dot, len, scale, sub};

/// Corners around a pipe
const SIDES: usize = 12;

/// The points, and the corners as written() wants them
pub type Skin = (Vec<f64>, Vec<i32>);

/// A skin between rings with as many points each. The first and the last can also be a single point, a tip. The ends are
/// closed, or `joined` to each other
fn skin(rings: &[Vec<V3>], joined: bool) -> Skin {
    let mut first = Vec::new();
    let mut n = 0;
    for r in rings {
        first.push(n);
        n += r.len() as i32;
    }
    let mut faces = Vec::new();
    for i in 0..if joined { rings.len() } else { rings.len() - 1 } {
        let j = (i + 1) % rings.len();
        let (a, b) = (rings[i].len() as i32, rings[j].len() as i32);
        // the point across from the first one, where the end of a pipe meets its start
        let from = if j == 0 { best(&rings[i], &rings[j]).0 as i32 } else { 0 };
        for k in 0..a.max(b) {
            let l = (k + 1) % a.max(b);
            let (p, q) = (first[i], first[j]);
            let on = |k: i32| q + (k + from) % b;
            match (a, b) {
                (1, 1) => {}
                (1, _) => faces.extend([3, p, on(k), on(l)]),
                (_, 1) => faces.extend([3, p + k, p + l, q]),
                _ => faces.extend([4, p + k, p + l, on(l), on(k)]),
            }
        }
    }
    if !joined {
        for i in [0, rings.len() - 1] {
            let m = rings[i].len() as i32;
            if m > 2 {
                faces.push(m);
                faces.extend(first[i]..first[i] + m);
            }
        }
    }
    (rings.iter().flatten().flatten().copied().collect(), faces)
}
/// Which point of ring b is across from the first one in a, so that the skin is not twisted, and how far apart they are
fn best(a: &[V3], b: &[V3]) -> (usize, f64) {
    // how far apart does not count, or where the rings are
    let middle = |r: &[V3]| scale(r.iter().fold([0.0; 3], |s, p| along(s, *p, 1.0)), 1.0 / r.len() as f64);
    let (ma, mb) = (middle(a), middle(b));
    let off = |s: usize| (0..a.len()).map(|k| sub(sub(a[k], ma), sub(b[(k + s) % b.len()], mb))).map(|d| dot(d, d)).sum::<f64>();
    // the first is the one that was written, and another must be clearly better
    (0..b.len()).map(|s| (s, off(s))).fold((0, off(0)), |best, q| if q.1 < best.1 - 1e-9 { q } else { best })
}
/// A flat drawing that faces the camera, as thick as `deep`
pub fn flat(outline: &[V3], deep: f64) -> Skin {
    skin(&[-0.5, 0.5].map(|z| outline.iter().map(|p| [p[0], p[1], z * deep]).collect::<Vec<_>>()), false)
}
/// A hull between outlines. Where one starts, and which way around it goes, does not matter
pub fn hull(outlines: &[Vec<V3>]) -> Skin {
    let mut rings: Vec<Vec<V3>> = Vec::new();
    for next in outlines {
        let mut next = next.clone();
        if let Some(last) = rings.last().filter(|r| r.len() == next.len() && r.len() > 1) {
            let mut back = next.clone();
            back.reverse();
            let (a, b) = (best(last, &next), best(last, &back));
            let from = if b.1 < a.1 - 1e-9 {
                next = back;
                b.0
            } else {
                a.0
            };
            next.rotate_left(from);
        }
        rings.push(next);
    }
    skin(&rings, false)
}
/// A pipe through points, each with its radius
pub fn pipe(path: &[[f64; 4]], joined: bool) -> Skin {
    let n = path.len();
    let at = |i: usize| [path[i][0], path[i][1], path[i][2]];
    let to = |a: V3| scale(a, 1.0 / len(a));
    let parts = if joined { n } else { n - 1 };
    let ways: Vec<V3> = (0..parts).map(|i| to(sub(at((i + 1) % n), at(i)))).collect();
    // the way of the part before a point and the one after it
    let before = |i: usize| if i > 0 { ways[i - 1] } else if joined { ways[n - 1] } else { ways[0] };
    let after = |i: usize| ways[i.min(parts - 1)];
    // two directions across the pipe, which turn along with it and never twist
    let a = before(0);
    let side = if a[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
    let mut u = to(cross(side, a));
    let rings = (0..n)
        .map(|i| {
            let (a, b) = (before(i), after(i));
            let v = cross(a, u);
            // where two parts meet, the ring lies halfway between them
            let both = along(a, b, 1.0);
            let half = if len(both) > 1e-3 { to(both) } else { a };
            let ring = (0..SIDES)
                .map(|k| {
                    let (s, c) = ((k as f64 + 0.5) / SIDES as f64 * 2.0 * PI).sin_cos();
                    let d = scale(along(scale(u, c), v, s), path[i][3]);
                    // in a sharp bend it would be very far out
                    let far = (-dot(d, half) / dot(a, half).max(1e-3)).clamp(-3.0 * path[i][3], 3.0 * path[i][3]);
                    along(along(at(i), d, 1.0), a, far)
                })
                .collect();
            // the same turn as from a to b
            let axis = cross(a, b);
            let c = dot(a, b);
            if c > -0.999 {
                u = along(along(scale(u, c), cross(axis, u), 1.0), axis, dot(axis, u) / (1.0 + c));
            }
            u = to(along(u, b, -dot(u, b)));
            ring
        })
        .collect::<Vec<_>>();
    skin(&rings, joined)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{faces, written::written};

    // how much is inside, which is only right if the model is closed and looks out everywhere
    fn inside((p, f): &Skin) -> f64 {
        let (q, bad) = written(p, f, 0, 100_000);
        assert!(bad.is_empty(), "{bad:?}");
        let t = &faces::triangles(&q.unwrap())[0];
        t.as_chunks::<9>().0.iter().map(|t| dot([t[0], t[1], t[2]], cross([t[3], t[4], t[5]], [t[6], t[7], t[8]])) / 6.0).sum()
    }
    #[test]
    fn a_flat_drawing_gets_a_thickness() {
        // an L, and the same the other way around
        let mut l = vec![[0., 0., 0.], [3., 0., 0.], [3., 1., 0.], [1., 1., 0.], [1., 2., 0.], [0., 2., 0.]];
        assert!((inside(&flat(&l, 0.5)) - 2.0).abs() < 1e-9);
        l.reverse();
        assert!((inside(&flat(&l, 0.5)) - 2.0).abs() < 1e-9);
    }
    #[test]
    fn a_pipe_is_as_thick_everywhere() {
        let area = SIDES as f64 / 2.0 * (2.0 * PI / SIDES as f64).sin() * 0.01;
        // round corners in all directions, straight up, and a ring
        let bent = [[0., 0., 0., 0.1], [2., 0., 0., 0.1], [2., 2., 0., 0.1], [2., 2., 3., 0.1]];
        assert!((inside(&pipe(&bent, false)) - area * 7.0).abs() < 1e-9);
        assert!((inside(&pipe(&[[0., 0., 0., 0.1], [0., 1., 0., 0.1]], false)) - area).abs() < 1e-9);
        let ring = [[0., 0., 0., 0.1], [2., 0., 0., 0.1], [2., 2., 0., 0.1], [0., 2., 0., 0.1]];
        assert!((inside(&pipe(&ring, true)) - area * 8.0).abs() < 1e-9);
        // a path that leaves the plane comes back turned
        let knot = [[0., 0., 0., 0.1], [2., 0., 0., 0.1], [2., 2., 1., 0.1], [0., 2., 0., 0.1], [-1., 1., 2., 0.1]];
        assert!(inside(&pipe(&knot, true)) > 0.2);
        // one that gets thinner
        assert!(inside(&pipe(&[[0., 0., 0., 0.1], [0., 1., 0., 0.05]], false)) < area * 0.6);
    }
    #[test]
    fn a_hull_is_not_twisted() {
        let square = |z: f64, from: usize, back: bool| {
            let mut a = vec![[-1., -1., z], [1., -1., z], [1., 1., z], [-1., 1., z]];
            a.rotate_left(from);
            if back {
                a.reverse();
            }
            a
        };
        for from in 0..4 {
            for back in [false, true] {
                assert!((inside(&hull(&[square(0., 0, false), square(2., from, back), square(3., 1, false)])) - 12.0).abs() < 1e-9);
            }
        }
        // with a tip in both ends
        let tips = hull(&[vec![[0., 0., -3.]], square(0., 0, false), vec![[0., 0., 3.]]]);
        assert!((inside(&tips) - 8.0).abs() < 1e-9);
    }
}
