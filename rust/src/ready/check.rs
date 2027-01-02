//! Finds what floats, and what sits inside something else, for troubles() in ai.js.
//!
//! Lines go through each shape, along x, y and z. Where they go in and out tells what is beside and inside what.
use crate::{Tracer, V3, World};

/// Things that are closer than this touch each other
const NEAR: f64 = 0.03;
/// Lines through a shape along each axis, in both directions across it
const LINES: usize = 5;

/// What is known about one thing, which is a shape or a group
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Found {
    /// the first of the things that touch each other
    pub with: usize,
    /// do they stand on the floor?
    pub stands: bool,
    /// how far down the next surface is, and whose it is. None is the floor
    pub gap: f64,
    pub over: Option<usize>,
    /// how much of it is inside something else, 0 to 1, and in what
    pub inside: f64,
    pub of: usize,
}
fn first(with: &[usize], mut i: usize) -> usize {
    while with[i] != i {
        i = with[i];
    }
    i
}
fn join(with: &mut [usize], a: usize, b: usize) {
    let (a, b) = (first(with, a), first(with, b));
    with[a.max(b)] = a.min(b);
}
/// `thing` has the number of the thing each shape in the scene belongs to. `ends` are places at the very end of a thing
/// along an axis, 0 to 2: the thing, the axis and the place. There are `n` things
pub fn check(w: &World, n: usize, thing: &[usize], ends: &[(usize, usize, V3)]) -> Vec<Found> {
    let all = &w.scene.solids.o;
    let mut t = Tracer::new(w, 0);
    let mut with: Vec<usize> = (0..n).collect();
    let mut stands = vec![false; n];
    let mut below = vec![(f64::INFINITY, None); n];
    let mut long = vec![0.0; n];
    let mut inside = vec![std::collections::BTreeMap::<usize, f64>::new(); n];
    // outside of everything, so that a line goes into a shape before it comes out
    let start = [0, 1, 2].map(|k| all.iter().map(|o| o.p[k] - o.br.sqrt()).fold(0.0, f64::min) - 1.0);
    let along = |k: usize| [0, 1, 2].map(|i| if i == k { 1.0 } else { 0.0 });
    // the shapes of other things that a line along axis k through p comes close to
    let others = |me: usize, k: usize, p: V3| {
        (0..all.len()).filter(move |&j| {
            let far = |i: usize| (all[j].p[i] - p[i]).powi(2);
            thing[j] != me && far((k + 1) % 3) + far((k + 2) % 3) < all[j].br
        })
    };
    for (i, o) in all.iter().enumerate() {
        let me = thing[i];
        let half = [0, 1, 2].map(|k| (0..3).map(|j| (o.r[k * 3 + j] * o.s[j]).abs()).sum::<f64>());
        for k in 0..3 {
            for line in 0..LINES * LINES {
                let (a, b) = ((k + 1) % 3, (k + 2) % 3);
                // a little beside the middle, or they go exactly between two triangles
                let part = |v: usize| (v as f64 + 0.5) / LINES as f64 * 2.0 - 1.0 + 0.0137;
                let mut p = start;
                p[a] = o.p[a] + half[a] * part(line % LINES);
                p[b] = o.p[b] + half[b] * part(line / LINES);
                let own = t.through(i, p, along(k));
                // a surface that is open has no inside
                if own.is_empty() || own.len() % 2 == 1 {
                    continue;
                }
                let own = own.as_chunks::<2>().0;
                long[me] += own.iter().map(|[a, b]| b - a).sum::<f64>();
                for j in others(me, k, p) {
                    let its = t.through(j, p, along(k));
                    let mut touch = own.iter().flatten().any(|a| its.iter().any(|b| (a - b).abs() < NEAR));
                    if its.len() % 2 == 0 {
                        let both: f64 = own.iter().flat_map(|a| its.as_chunks::<2>().0.iter().map(|b| (a[1].min(b[1]) - a[0].max(b[0])).max(0.0))).sum();
                        touch |= both > 0.0;
                        // one sees through glass, so what is in it can be seen
                        if both > 0.0 && all[j].m.glass < 0.3 {
                            *inside[me].entry(thing[j]).or_default() += both;
                        }
                    }
                    if touch {
                        join(&mut with, me, thing[j]);
                    }
                }
            }
        }
    }
    for &(me, k, p) in ends {
        stands[me] |= p[1] < NEAR;
        let at = p[k] - start[k];
        let mut from = p;
        from[k] = start[k];
        for j in others(me, k, p) {
            let its = t.through(j, from, along(k));
            if its.iter().any(|v| (v - at).abs() < NEAR) || its.as_chunks::<2>().0.iter().any(|v| v[0] < at && at < v[1]) {
                join(&mut with, me, thing[j]);
            }
            if k == 1 {
                for v in its {
                    if v < at && at - v < below[me].0 {
                        below[me] = (at - v, Some(thing[j]));
                    }
                }
            }
        }
        if k == 1 && p[1] >= 0.0 && p[1] < below[me].0 {
            below[me] = (p[1], None);
        }
    }
    let down: Vec<usize> = (0..n).filter(|&i| stands[i]).map(|i| first(&with, i)).collect();
    (0..n)
        .map(|i| {
            let with = first(&with, i);
            let (of, most) = inside[i].iter().fold((i, 0.0), |a, (k, v)| if *v > a.1 { (*k, *v) } else { a });
            let (gap, over) = below[i];
            Found { with, stands: down.contains(&with), gap, over, inside: if most > 0.0 { (most / long[i]).min(1.0) } else { 0.0 }, of }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Dust, comp, scene::Shape};

    // shapes with their middle and half their size
    fn found(shapes: &[(Shape, V3, V3)]) -> Vec<Found> {
        let scene = comp::tests::plain(shapes);
        let w = World { g: &vec![0.5; 65536], scene: &scene, meshes: &[], pics: &[], dust: &Dust::empty() };
        let ends: Vec<_> = shapes.iter().enumerate().map(|(i, (_, p, s))| (i, 1, [p[0], p[1] - s[1], p[2]])).collect();
        check(&w, shapes.len(), &(0..shapes.len()).collect::<Vec<_>>(), &ends)
    }
    #[test]
    fn what_floats_is_found() {
        let table = (Shape::Box, [0.0, 0.5, 0.0], [1.0, 0.5, 1.0]);
        let ball = |y: f64| (Shape::Sphere, [0.3, y, 0.2], [0.2; 3]);
        // on the table, above it, and beside it
        let q = found(&[table, ball(1.2), (Shape::Cyl, [0.3, 1.6, 0.2], [0.1, 0.1, 0.1])]);
        assert_eq!([q[0].stands, q[1].stands, q[2].stands], [true, true, false]);
        assert!((q[2].gap - 0.1).abs() < 1e-3 && q[2].over == Some(1), "{q:?}");
        let q = found(&[table, (Shape::Box, [3.0, 2.0, 0.0], [0.5; 3]), (Shape::Box, [3.9, 2.0, 0.0], [0.4, 0.1, 0.1])]);
        assert!(!q[1].stands && !q[2].stands && q[2].with == 1 && (q[1].gap - 1.5).abs() < 1e-9 && q[1].over.is_none(), "{q:?}");
        // what hangs on the side of something does not float
        assert!(found(&[table, (Shape::Box, [1.1, 0.7, 0.0], [0.1, 0.1, 0.1])])[1].stands);
    }
    #[test]
    fn what_is_inside_something_is_found() {
        let house = (Shape::Box, [0.0, 1.0, 0.0], [1.0; 3]);
        let q = found(&[house, (Shape::Sphere, [0.2, 0.9, 0.1], [0.3; 3]), (Shape::Box, [1.0, 0.5, 0.0], [0.5, 0.5, 0.5])]);
        assert!(q[1].inside > 0.99 && q[1].of == 0 && q[0].inside < 0.2, "{q:?}");
        assert!((0.4..0.6).contains(&q[2].inside) && q[2].of == 0, "{q:?}");
    }
}
