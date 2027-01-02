//! 3D letters from a picture of them, see js/shapes/text.js
use crate::{V3, shapes::drop_empty};
use std::collections::HashMap;

type P2 = [f64; 2];
type Line = Vec<P2>;

fn far(a: P2, b: P2) -> f64 {
    ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt()
}
/// 1 for a line without a length, which nothing may be divided by
fn or1(l: f64) -> f64 {
    if l > 0.0 { l } else { 1.0 }
}
/// each point of a closed line, with the next one
fn around(p: &Line) -> impl Iterator<Item = (P2, P2)> {
    p.iter().enumerate().map(|(i, a)| (*a, p[(i + 1) % p.len()]))
}

/// The closed edges of what is solid (over 0.5) in a picture of w x h numbers. The outermost lines must be empty.
fn contours(f: &[f32], w: usize, h: usize) -> Vec<Line> {
    // each edge between two neighbours has a number: twice the first one, and 1 more if it goes down instead of right
    let mut next = HashMap::new();
    let mut order = Vec::new();
    for y in 0..h - 1 {
        for x in 0..w - 1 {
            let i = y * w + x;
            let on = [i, i + 1, i + w + 1, i + w].map(|k| f[k] > 0.5);
            if on == [on[0]; 4] {
                continue;
            }
            let side = [2 * i, 2 * (i + 1) + 1, 2 * (i + w), 2 * i + 1];
            // around the square: where it stops being solid, back to where it started
            for k in 0..4 {
                if on[k] && !on[(k + 1) % 4] {
                    let mut j = k;
                    while on[(j + 3) % 4] {
                        j = (j + 3) % 4;
                    }
                    if next.insert(side[k], side[(j + 3) % 4]).is_none() {
                        order.push(side[k]);
                    }
                }
            }
        }
    }
    let at = |e: usize| {
        let i = e / 2;
        let j = i + if e & 1 == 1 { w } else { 1 };
        let t = (0.5 - f[i] as f64) / (f[j] as f64 - f[i] as f64);
        let (x, y) = ((i % w) as f64, (i / w) as f64);
        if e & 1 == 1 { [x, y + t] } else { [x + t, y] }
    };
    let mut out = Vec::new();
    for mut e in order {
        let mut p = Vec::new();
        while let Some(to) = next.remove(&e) {
            p.push(at(e));
            e = to;
        }
        if p.len() > 3 {
            out.push(p);
        }
    }
    out
}
/// Leaves out points of a closed line that are nearer than d to the line without them
fn simpler(p: &Line, d: f64) -> Line {
    let n = p.len();
    let farthest = |a: usize| (0..n).fold(a, |b, i| if far(p[i], p[a]) > far(p[b], p[a]) { i } else { b });
    let a = farthest(0);
    let middle = (farthest(a) + n - a) % n;
    let q: Line = p[a..].iter().chain(&p[..a]).copied().collect();
    let mut keep = vec![false; n];
    keep[0] = true;
    keep[middle] = true;
    let mut todo = vec![(0, middle), (middle, n)];
    while let Some((i, j)) = todo.pop() {
        let (s, e) = (q[i], q[j % n]);
        let l = or1(far(s, e));
        let (mut top, mut at) = (d, None);
        for (k, o) in q.iter().enumerate().take(j).skip(i + 1) {
            let v = ((o[0] - s[0]) * (e[1] - s[1]) - (o[1] - s[1]) * (e[0] - s[0])).abs() / l;
            if v > top {
                (top, at) = (v, Some(k));
            }
        }
        if let Some(k) = at {
            keep[k] = true;
            todo.extend([(i, k), (k, j)]);
        }
    }
    q.into_iter().zip(keep).filter(|q| q.1).map(|q| q.0).collect()
}
fn area(p: &Line) -> f64 {
    around(p).map(|(a, b)| a[0] * b[1] - b[0] * a[1]).sum::<f64>() / 2.0
}
fn within([x, y]: P2, p: &Line) -> bool {
    around(p).filter(|(a, b)| (a[1] > y) != (b[1] > y) && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])).count() % 2 == 1
}
/// The same line, moved in by `cut`
fn inner(p: &Line, cut: f64) -> Line {
    let n = p.len();
    (0..n)
        .map(|i| {
            let (a, b, c) = (p[(i + n - 1) % n], p[i], p[(i + 1) % n]);
            let [s, e] = [(a, b), (b, c)].map(|(s, e)| {
                let l = or1(far(s, e));
                [(s[1] - e[1]) / l, (e[0] - s[0]) / l]
            });
            let (x, y) = (s[0] + e[0], s[1] + e[1]);
            let k = 2.0 * cut / (x * x + y * y).max(0.8); // not too far out in a sharp corner
            [b[0] + x * k, b[1] + y * k]
        })
        .collect()
}
fn quad(out: &mut Vec<V3>, [a, b, c, d]: [V3; 4]) {
    out.extend([a, b, c, a, c, d]);
}
/// The flat side in front and behind
fn face(out: &mut Vec<V3>, loops: &[Line], z: f64) {
    // cut into bands between the heights of all points, so each piece has 4 corners
    let mut ys: Vec<f64> = loops.iter().flatten().map(|p| p[1]).collect();
    ys.sort_by(f64::total_cmp);
    ys.dedup();
    let sides: Vec<(P2, P2)> =
        loops.iter().flat_map(around).map(|(a, b)| if a[1] < b[1] { (a, b) } else { (b, a) }).collect();
    for w in ys.windows(2) {
        let (lo, hi) = (w[0], w[1]);
        let x = |y: f64, (a, b): (P2, P2)| a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
        let mut e: Vec<P2> =
            sides.iter().filter(|(a, b)| a[1] <= lo && b[1] >= hi).map(|s| [x(lo, *s), x(hi, *s)]).collect();
        e.sort_by(|a, b| (a[0] + a[1]).total_cmp(&(b[0] + b[1])));
        for p in e.as_chunks::<2>().0 {
            let [[a, d], [b, c]] = *p;
            quad(out, [[d, hi, -z], [c, hi, -z], [b, lo, -z], [a, lo, -z]]);
            quad(out, [[a, lo, z], [b, lo, z], [c, hi, z], [d, hi, z]]);
        }
    }
}
fn wall(out: &mut Vec<V3>, p: &Line, q: &Line, z0: f64, z1: f64) {
    for ((a, b), (d, c)) in around(p).zip(around(q)) {
        quad(out, [[a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z1], [d[0], d[1], z1]]);
    }
}
/// Triangles for a picture as in contours(): flat in front and behind, `deep` thick, with edges cut off by `cut`.
/// Everything is in pixels, with y up.
pub fn letters(f: &[f32], w: usize, h: usize, deep: f64, cut: f64) -> Vec<V3> {
    let all: Vec<(Line, f64)> = contours(f, w, h)
        .iter()
        .map(|p| simpler(p, 0.2).iter().rev().map(|q| [q[0], h as f64 - q[1]]).collect::<Line>())
        .filter(|p| p.len() > 2)
        .map(|p| {
            let a = area(&p);
            (p, a)
        })
        .filter(|q| q.1.abs() > 2.0)
        .collect();
    // the outside goes one way around and holes the other
    let mut solid: Vec<(Vec<Line>, f64)> = all.iter().filter(|q| q.1 > 0.0).map(|q| (vec![q.0.clone()], q.1)).collect();
    for (p, _) in all.iter().filter(|q| q.1 < 0.0) {
        let own = solid.iter_mut().filter(|q| within(p[0], &q.0[0])).min_by(|a, b| a.1.total_cmp(&b.1));
        if let Some(own) = own {
            own.0.push(p.clone());
        }
    }
    let mut out = Vec::new();
    let z = deep / 2.0;
    for (loops, _) in &solid {
        if cut == 0.0 {
            face(&mut out, loops, z);
            loops.iter().for_each(|p| wall(&mut out, p, p, -z, z));
            continue;
        }
        let small: Vec<Line> = loops.iter().map(|p| inner(p, cut)).collect();
        face(&mut out, &small, z);
        for (p, small) in loops.iter().zip(&small) {
            wall(&mut out, small, p, -z, cut - z);
            wall(&mut out, p, p, cut - z, z - cut);
            wall(&mut out, p, small, z - cut, z);
        }
    }
    drop_empty(&out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ring_and_a_dot_have_three_edges() {
        let (w, h) = (80, 60);
        let f: Vec<f32> = (0..w * h)
            .map(|i| {
                let (x, y) = ((i % w) as f64, (i / w) as f64);
                let r = far([x, y], [28.3, 30.2]);
                let ring = (20.0 - r).min(r - 10.0);
                let dot = 6.0 - (x - 62.0).abs().max((y - 12.0).abs());
                (ring.max(dot) + 0.5).clamp(0.0, 1.0) as f32
            })
            .collect();
        assert_eq!(contours(&f, w, h).len(), 3);
        assert!(!letters(&f, w, h, 16.0, 2.0).is_empty());
    }
}
