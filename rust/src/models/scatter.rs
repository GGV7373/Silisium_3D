//! Where the copies of a scatter stand, see js/shapes/scatter.js
use crate::{
    PI, Tracer, V3, World, cl,
    prepare::{Around, Tree, tree},
    rot_of, times,
};
use std::collections::HashMap;

/// squares along each side of the painted mask
const MASK_N: usize = 48;
/// A place that is taken: x, z and radius
type Spot = [f64; 3];

/// What js/shapes/scatter.js tells
pub struct Asked<'a> {
    pub pattern: f64,
    pub num: f64,
    pub size: f64,
    pub vary: f64,
    pub lean: bool,
    /// the area: its middle, half its size, how it is turned and its top
    pub c: V3,
    pub h: V3,
    pub ry: f64,
    pub top: f64,
    /// the box around what is copied
    pub lo: V3,
    pub hi: V3,
    /// where copies may stand, or nothing
    pub mask: &'a [u8],
    /// the places that other scatters have taken
    pub before: &'a [Spot],
}
pub struct Placed {
    /// how many have a place, with those outside the mask
    pub n: f64,
    /// for each copy: x, y, z, size and rotation
    pub at: Vec<[f64; 13]>,
    pub spots: Vec<Spot>,
    pub tree: Option<Tree>,
}
/// five random numbers for try i of pattern v, the same every time
fn lots(v: f64, i: u32) -> [f64; 5] {
    let seed = (i + 1).wrapping_mul(0x9e37_79b1) ^ ((v + 1.0) as i64 as u32).wrapping_mul(0x85eb_ca6b);
    std::array::from_fn(|k| crate::random(seed.wrapping_add(0x6d2b_79f5u32.wrapping_mul(k as u32 + 1))))
}
/// how much of the mask is painted at a, b: 0 to 1
fn mask_at(m: &[u8], a: f64, b: f64) -> f64 {
    let [x, y] = [a, b].map(|v| cl((v + 1.0) / 2.0 * MASK_N as f64 - 0.5, 0.0, MASK_N as f64 - 1.001));
    let (i, j) = (x as usize, y as usize);
    let (u, v) = (x - i as f64, y - j as f64);
    let at = |i: usize, j: usize| m.get(j * MASK_N + i).copied().unwrap_or(0) as f64;
    ((at(i, j) * (1.0 - u) + at(i + 1, j) * u) * (1.0 - v) + (at(i, j + 1) * (1.0 - u) + at(i + 1, j + 1) * u) * v) / 255.0
}
/// the shortest turn from straight up to direction u
fn lean_to(u: V3) -> [f64; 9] {
    let l = crate::len(u);
    let deg = 180.0 / PI;
    let ry = (u[0] / l).atan2(u[2] / l) * deg;
    times(&rot_of(ry, cl(u[1] / l, -1.0, 1.0).acos() * deg, 0.0), &rot_of(-ry, 0.0, 0.0))
}
/// `ground` has the shapes they stand on, if it is not the floor, and `rest` those they may not be inside
pub fn place(q: &Asked, ground: Option<&World>, rest: Option<&World>) -> Placed {
    let wide = ((q.hi[0] - q.lo[0] + q.hi[2] - q.lo[2]) / 4.0).max(0.01) * q.size;
    let tall = (q.hi[1] - q.lo[1]) * q.size;
    // the places taken, in squares as wide as the largest copy
    let cell = q.before.iter().fold(wide, |a, s| a.max(s[2])) * 2.0;
    let square = |x: f64, z: f64| ((x / cell).floor() as i64, (z / cell).floor() as i64);
    let mut taken: HashMap<(i64, i64), Vec<Spot>> = HashMap::new();
    for s in q.before {
        taken.entry(square(s[0], s[1])).or_default().push(*s);
    }
    let mut ground = ground.map(|w| Tracer::new(w, 0));
    let mut rest = rest.map(|w| Tracer::new(w, 0));
    let (sin, cos) = (q.ry * PI / 180.0).sin_cos();
    let (mut at, mut spots) = (Vec::new(), Vec::new());
    let (mut n, mut miss) = (0.0, 0);
    for i in 0..(q.num * 40.0) as u32 {
        if n >= q.num || miss >= 1500 {
            break;
        }
        miss += 1;
        let [a, b, c, turn, luck] = lots(q.pattern, i);
        let (a, b) = (a * 2.0 - 1.0, b * 2.0 - 1.0);
        let x = q.c[0] + a * q.h[0] * cos + b * q.h[2] * sin;
        let z = q.c[2] + b * q.h[2] * cos - a * q.h[0] * sin;
        let f = (1.0 - q.vary * 0.8 * c) * q.size;
        let r = wide / q.size * f;
        let (sx, sz) = square(x, z);
        let near = (-1..2).flat_map(|i| (-1..2).map(move |j| (sx + i, sz + j))).filter_map(|k| taken.get(&k)).flatten();
        if near.into_iter().any(|s| ((s[0] - x).powi(2) + (s[1] - z).powi(2)).sqrt() < (s[2] + r) * 0.9) {
            continue;
        }
        let (mut y, mut up) = (q.top, [0.0, 1.0, 0.0]);
        if let Some(t) = &mut ground {
            let [far, what, _, nx, ny, nz, ..] = t.find([x, y + 1.0, z], [0.0, -1.0, 0.0]);
            if what == -1.0 {
                continue;
            }
            y += 1.0 - far;
            up = if ny < 0.0 { [-nx, -ny, -nz] } else { [nx, ny, nz] };
            if up[1] < 0.4 {
                continue; // too steep to stand on
            }
        }
        if let Some(t) = &mut rest {
            let h = tall / q.size * f;
            // the way out of a closed shape goes through its back
            let mut inside = |x: f64, y: f64, z: f64| {
                let hit = t.find([x, y, z], [0.0, 1.0, 0.0]);
                hit[1] != -1.0 && hit[4] > 0.0
            };
            if [[0.0, 0.0], [0.7, 0.0], [-0.7, 0.0], [0.0, 0.7], [0.0, -0.7]]
                .iter()
                .any(|[u, v]| [0.1, 0.5].iter().any(|k| inside(x + u * r, y + k * h, z + v * r)))
            {
                continue;
            }
        }
        miss = 0;
        n += 1.0;
        taken.entry((sx, sz)).or_default().push([x, z, r]);
        // a copy outside the mask still takes its place, so painting never moves the others
        if !q.mask.is_empty() && mask_at(q.mask, a, b) <= luck * 0.98 + 0.01 {
            continue;
        }
        spots.push([x, z, r]);
        let spin = rot_of(turn * 360.0, 0.0, 0.0);
        // standing straight on a slope: sink a bit, so no side hangs in the air
        let sink = if q.lean { 0.0 } else { r * 0.5 * (up[0] * up[0] + up[2] * up[2]).sqrt() / up[1] };
        let rot = if q.lean { times(&lean_to(up), &spin) } else { spin };
        let mut copy = [x, y - sink, z, f, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        copy[4..].copy_from_slice(&rot);
        at.push(copy);
    }
    let tree = (!at.is_empty()).then(|| around(&at, q.lo, q.hi));
    Placed { n, at, spots, tree }
}
/// The tree over copies of something in the box from `lo` to `hi`
pub fn around(at: &[[f64; 13]], lo: V3, hi: V3) -> Tree {
    let middle = [0, 1, 2].map(|k| (lo[k] + hi[k]) / 2.0);
    let boxes: Vec<Around> = at
        .iter()
        .map(|a| {
            let (f, r) = (a[3], &a[4..]);
            let p = [0, 1, 2]
                .map(|k| a[k] + f * (r[k * 3] * middle[0] + r[k * 3 + 1] * middle[1] + r[k * 3 + 2] * middle[2]));
            Around::turned(p, [0, 1, 2].map(|k| (hi[k] - middle[k]) * f), r)
        })
        .collect();
    tree(&boxes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_stay_apart_and_a_mask_only_takes_some_away() {
        let ask = |mask: &[u8]| {
            let q = Asked {
                pattern: 1.0, num: 60.0, size: 1.0, vary: 0.5, lean: false, c: [0.0; 3], h: [4.0, 1.0, 4.0], ry: 30.0,
                top: 0.0, lo: [-0.3, 0.0, -0.3], hi: [0.3, 0.6, 0.3], mask, before: &[[0.0, 0.0, 1.0]],
            };
            place(&q, None, None).spots
        };
        let all = ask(&[]);
        assert_eq!(all.len(), 60);
        for (i, a) in all.iter().enumerate() {
            let far = |b: &Spot| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2)).sqrt() >= (a[2] + b[2]) * 0.9;
            assert!(far(&[0.0, 0.0, 1.0]) && all[..i].iter().all(far));
        }
        let half = ask(&(0..MASK_N * MASK_N).map(|i| if i % MASK_N < MASK_N / 2 { 255 } else { 0 }).collect::<Vec<_>>());
        assert!(half.len() > 15 && half.len() < 45 && half.iter().all(|s| all.contains(s)));
    }
    #[test]
    fn the_tree_has_room_for_copies_that_are_turned() {
        let mut copy = [1.0, 2.0, 3.0, 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        copy[4..].copy_from_slice(&rot_of(90.0, 0.0, 0.0));
        let t = around(&[copy], [-3.0, -1.0, -0.5], [3.0, 1.0, 0.5]);
        for (v, want) in t.bb.iter().zip([0.0, 0.0, -3.0, 2.0, 4.0, 9.0]) {
            assert!((v - want).abs() < 2e-3, "{:?}", t.bb);
        }
    }
}
