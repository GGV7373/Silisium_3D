//! Simpler models for far away, and the pictures that keep the details of a finer model: normal maps. See
//! js/shapes/detail.js
use crate::{NormalMap, Numbers, V3, cl, len};
use std::collections::HashSet;

/// How many steps a model needs along its longest side, so that no corner moves more than `most` pixels when it is `far` away.
/// `size` is half the length of that side, and `k` how many pixels a shape gets that is as wide as it is far away
fn steps(size: f64, far: f64, k: f64, most: f64) -> f64 {
    (2.0 * size * k / far.max(0.05) / most).max(8.0).log2().ceil().exp2()
}
fn nearest(eyes: &[V3], p: V3) -> f64 {
    eyes.iter().map(|e| len(crate::sub(p, *e))).fold(f64::INFINITY, f64::min)
}
/// steps() for each shape, seen from the nearest of the cameras: its place, the radius of the ball around it and its size
pub fn far_steps(eyes: &[V3], shapes: &[[f64; 5]], k: f64, most: f64) -> Vec<f64> {
    shapes.iter().map(|&[x, y, z, r, size]| steps(size, nearest(eyes, [x, y, z]) - r, k, most)).collect()
}
/// The same for shapes that are copied, where the copy that needs the most detail decides. `r` is how far they reach from the
/// middle of a copy, and the copies are as in scatter.js
pub fn far_copies(eyes: &[V3], at: &[[f64; 13]], sizes: &[f64], r: f64, k: f64, most: f64) -> Vec<f64> {
    // how large one looks, where 1 is as wide as it is far away
    let look = at.iter().map(|c| c[3] / (nearest(eyes, [c[0], c[1], c[2]]) - r * c[3]).max(0.05)).fold(0.0, f64::max);
    sizes.iter().map(|size| steps(*size, 1.0 / look, k, most)).collect()
}
/// Moves all corners in the same small box to one place, and drops the triangles that disappear. The boxes divide each
/// side in `g` steps. Every corner keeps its own direction and place in the picture, so the light and the texture stay
/// as they were. `p` and `n` have 3 numbers for each corner, and `uv` 2 if there is any.
pub fn rough(p: &[f32], n: &[f32], uv: &[f32], g: [f64; 3]) -> (Vec<f64>, Vec<f32>, Vec<f32>) {
    let corners = p.as_chunks::<3>().0;
    let size = [0, 1, 2].map(|k| corners.iter().fold(1e-9, |m: f64, q| m.max(q[k].abs() as f64)));
    let mut boxes = Numbers::default();
    // the sum of the corners in each box, and how many
    let mut sum: Vec<[f64; 4]> = Vec::new();
    let of: Vec<usize> = corners
        .iter()
        .map(|q| {
            let c = [0, 1, 2].map(|k| cl(((q[k] as f64 / size[k] / 2.0 + 0.5) * g[k]).floor(), 0.0, g[k] - 1.0) as u64);
            let at = *boxes.entry((c[0] * 1024 + c[1]) * 1024 + c[2]).or_insert(sum.len());
            if at == sum.len() {
                sum.push([0.0; 4]);
            }
            for k in 0..3 {
                sum[at][k] += q[k] as f64;
            }
            sum[at][3] += 1.0;
            at
        })
        .collect();
    let mut out = (Vec::new(), Vec::new(), Vec::new());
    let mut had = HashSet::new();
    for (t, c) in of.as_chunks::<3>().0.iter().enumerate() {
        if c[0] == c[1] || c[1] == c[2] || c[0] == c[2] {
            continue;
        }
        // the same triangle may come from both of two that are close
        let first = (0..3).min_by_key(|j| c[*j]).unwrap();
        if uv.is_empty() && sum.len() < 8192 && !had.insert([c[first], c[(first + 1) % 3], c[(first + 2) % 3]]) {
            continue;
        }
        for (v, c) in c.iter().enumerate() {
            let i = t * 3 + v;
            let s = sum[*c];
            out.0.extend([0, 1, 2].map(|k| s[k] / s[3]));
            out.1.extend(&n[i * 3..][..3]);
            if !uv.is_empty() {
                out.2.extend(&uv[i * 2..][..2]);
            }
        }
    }
    out
}

/// The place in the picture for each corner of `n` triangles, for the preview. `h` is how high it is
pub fn places(m: &NormalMap, h: f64, n: usize) -> Vec<f32> {
    let (q, w) = (m.q as f64, m.w as f64);
    let corners = [[0.5, 0.5], [m.r + 0.5, 0.5], [0.5, m.r + 0.5]];
    (0..n)
        .flat_map(|t| {
            let (x0, y0) = ((t / 2 % m.cols) as f64 * q, (t / 2 / m.cols) as f64 * q);
            let turn = move |v: f64| if t & 1 == 1 { q - v } else { v };
            corners.map(|[x, y]| [((x0 + turn(x)) / w) as f32, ((y0 + turn(y)) / h) as f32])
        })
        .flatten()
        .collect()
}
fn half_up(v: f64) -> i8 {
    (v + 0.5).floor() as i8
}
/// The picture for a model whose size is changed by f along each side: slopes change with it
pub fn fit(px: &mut [i8], f: [f64; 3]) {
    for p in px.as_chunks_mut::<4>().0 {
        let a = [0, 1, 2].map(|k| p[k] as f64 / f[k]);
        let l = len(a);
        if l > 0.0 {
            for k in 0..3 {
                p[k] = half_up(a[k] / l * 127.0);
            }
        }
    }
}
fn side(v: f64) -> f64 {
    if v < 0.0 { -1.0 } else { 1.0 }
}
// the lower half of the directions is folded over the corners of the square
fn fold(x: f64, z: f64) -> [f64; 2] {
    [(1.0 - z.abs()) * side(x), (1.0 - x.abs()) * side(z)]
}
/// Two numbers for each pixel, to save it: the directions are folded out on a square
pub fn pack(px: &[i8]) -> Vec<i8> {
    px.as_chunks::<4>()
        .0
        .iter()
        .flat_map(|p| {
            let [x, y, z, _] = p.map(|v| v as f64);
            let l = x.abs() + y.abs() + z.abs();
            if l == 0.0 {
                return [-128; 2];
            }
            let (x, z) = (x / l, z / l);
            (if y < 0.0 { fold(x, z) } else { [x, z] }).map(|v| half_up(v * 127.0))
        })
        .collect()
}
/// The opposite
pub fn unpack(s: &[i8]) -> Vec<i8> {
    s.as_chunks::<2>()
        .0
        .iter()
        .flat_map(|p| {
            if p[0] == -128 {
                return [0; 4];
            }
            let [x, z] = p.map(|v| v as f64 / 127.0);
            let y = 1.0 - x.abs() - z.abs();
            let [x, z] = if y < 0.0 { fold(x, z) } else { [x, z] };
            let l = len([x, y, z]) / 127.0;
            [half_up(x / l), half_up(y / l), half_up(z / l), 0]
        })
        .collect()
}
/// The same picture for the mirror image of a model with `n` triangles, where the last two corners change places
pub fn flip(m: &NormalMap, n: usize) -> Vec<i8> {
    let mut px = vec![0; m.px.len()];
    let end = m.r as usize + 2;
    for t in 0..n {
        for j in 0..=end {
            for i in 0..=end - j {
                let (a, b) = (m.pixel(t, i, j), m.pixel(t, j, i));
                px[a] = m.px[b].saturating_neg();
                px[a + 1] = m.px[b + 1];
                px[a + 2] = m.px[b + 2];
            }
        }
    }
    px
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_nearest_camera_decides() {
        let (near, far) = ([0.0, 0.0, 0.0], [0.0, 0.0, 900.0]);
        let shape = [[0.0, 0.0, 1000.0, 1.0, 1.0]];
        let of = |eyes: &[V3]| far_steps(eyes, &shape, 480.0, 0.33)[0];
        assert!(of(&[near]) < of(&[far]) && of(&[near, far]) == of(&[far]));
        // inside it, everything is needed
        assert!(of(&[[0.0, 0.0, 999.5]]) > 1e4);
        // a large copy far away can need more than a small one that is nearer
        let copy = |z, f| [0.0, 0.0, z, f, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];
        let many = |at: &[[f64; 13]]| far_copies(&[near], at, &[1.0], 1.0, 480.0, 0.33)[0];
        assert_eq!(many(&[copy(500.0, 1.0), copy(1000.0, 8.0)]), many(&[copy(1000.0, 8.0)]));
        assert!(many(&[copy(500.0, 1.0)]) < many(&[copy(1000.0, 8.0)]));
        // one copy is as the shape itself
        assert_eq!(many(&[copy(1000.0, 1.0)]), of(&[near]));
    }
    #[test]
    fn a_packed_map_comes_back() {
        let px: Vec<i8> = (0..200).flat_map(|i| {
            let a = [0, 1, 2].map(|k| crate::random(i * 3 + k) * 2.0 - 1.0);
            let l = len(a) / 127.0;
            [half_up(a[0] / l), half_up(a[1] / l), half_up(a[2] / l), 0]
        }).collect();
        for (a, b) in unpack(&pack(&px)).iter().zip(&px) {
            assert!((*a as i32 - *b as i32).abs() < 4);
        }
    }
}
