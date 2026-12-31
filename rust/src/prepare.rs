//! What comp() in js/comp.js needs to make a scene ready: the tree over the shapes, and the lists for the sky
use crate::{PI, V3, cl, sky::fbm};

/// A shape for the tree: its middle, and half the size of the box around it
pub struct Around {
    pub p: V3,
    pub half: V3,
}
impl Around {
    /// for a shape with half size `s` that is turned by r
    pub fn turned(p: V3, s: V3, r: &[f64]) -> Around {
        Around { p, half: [0, 3, 6].map(|k| r[k].abs() * s[0] + r[k + 1].abs() * s[1] + r[k + 2].abs() * s[2]) }
    }
}
/// Boxes inside boxes, so a ray can skip most shapes, like the tree of a model in build.rs. Each node has 6 numbers in
/// `bb`, its box, and 3 in `nd`: the second child, the first place in `id` and the number of shapes. A node with
/// children has -1, -2 or -3 there, for a split along x, y or z, and its first child comes right after it.
pub struct Tree {
    pub id: Vec<i32>,
    pub bb: Vec<f64>,
    pub nd: Vec<i32>,
}
pub fn tree(o: &[Around]) -> Tree {
    let mut id: Vec<i32> = (0..o.len() as i32).collect();
    let (mut bb, mut nd) = (Vec::new(), Vec::new());
    split(o, &mut id, 0, &mut bb, &mut nd);
    Tree { id, bb, nd }
}
fn split(o: &[Around], ids: &mut [i32], from: usize, bb: &mut Vec<f64>, nd: &mut Vec<i32>) {
    let me = nd.len();
    nd.extend([0, from as i32, ids.len() as i32]);
    let all = || ids.iter().map(|i| &o[*i as usize]);
    let lo = [0, 1, 2].map(|k| all().fold(f64::INFINITY, |a, q| a.min(q.p[k] - q.half[k])));
    let hi = [0, 1, 2].map(|k| all().fold(f64::NEG_INFINITY, |a, q| a.max(q.p[k] + q.half[k])));
    // a little larger, so rounding never hides an edge
    bb.extend(lo.map(|v| v - 1e-3));
    bb.extend(hi.map(|v| v + 1e-3));
    if ids.len() <= 4 {
        return;
    }
    let ax = crate::widest(lo, hi);
    ids.sort_by(|a, b| o[*a as usize].p[ax].partial_cmp(&o[*b as usize].p[ax]).unwrap_or(std::cmp::Ordering::Equal));
    nd[me + 2] = -1 - ax as i32;
    let half = (from * 2 + ids.len()) / 2 - from;
    let (a, b) = ids.split_at_mut(half);
    split(o, a, from, bb, nd);
    nd[me] = nd.len() as i32 / 3;
    split(o, b, from + half, bb, nd);
}
/// The colors of the sky from low to high, 257 of them, from `steps` with a height and a color each
pub fn sky_colors(steps: &[[f64; 4]]) -> Vec<f32> {
    let mut out = Vec::with_capacity(257 * 3);
    for i in 0..257 {
        let y = i as f64 / 256.0 * 1.05 - 0.05;
        let mut j = 0;
        while j + 2 < steps.len() && y > steps[j + 1][0] {
            j += 1;
        }
        let (a, b) = (steps[j], steps[j + 1]);
        let t = cl((y - a[0]) / (b[0] - a[0]), 0.0, 1.0);
        out.extend([1, 2, 3].map(|c| (a[c] * (1.0 - t) + b[c] * t) as f32));
    }
    out
}
/// How high the mountains are all the way around, or -1 if there are none
pub fn mountains(mount: f64, g: &[f32]) -> Vec<f32> {
    (0..=2048)
        .map(|i| {
            if !(mount > 0.0) {
                return -1.0;
            }
            let a = i as f64 / 2048.0 * 2.0 * PI;
            let end = (i.min(2048 - i) as f64 / 60.0).min(1.0);
            (0.012 + mount * 0.24 * (fbm(g, a * 4.0 + 30.0, 3.3, 6) - 0.33).max(0.0) * end) as f32
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_tree_has_every_shape_inside_its_boxes() {
        let o: Vec<Around> = (0..50u32)
            .map(|i| Around { p: [0, 1, 2].map(|k| crate::random(i * 3 + k) * 9.0), half: [0.5; 3] })
            .collect();
        let t = tree(&o);
        let mut ids = t.id.clone();
        ids.sort();
        assert_eq!(ids, (0..50).collect::<Vec<_>>());
        for (nd, bb) in t.nd.chunks(3).zip(t.bb.chunks(6)).filter(|q| q.0[2] >= 0) {
            for i in &t.id[nd[1] as usize..][..nd[2] as usize] {
                let q = &o[*i as usize];
                assert!((0..3).all(|k| q.p[k] - 0.5 >= bb[k] && q.p[k] + 0.5 <= bb[k + 3]));
            }
        }
        assert_eq!(tree(&[]).nd, [0, 0, 0]);
    }
}
