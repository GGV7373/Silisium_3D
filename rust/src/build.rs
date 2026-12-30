//! Makes a list of triangles ready for the ray tracer, see meshOf() in mesh.js
use std::{
    collections::{HashMap, hash_map::Entry},
    hash::{BuildHasherDefault, Hasher},
};

/// A model that is ready. Mesh in mesh.rs tells what each list is
#[derive(Default)]
pub struct Built {
    /// the corners as ordinary numbers
    pub p: Vec<f32>,
    /// which way each corner faces, where 32767 is 1
    pub n: Vec<i16>,
    pub id2: Vec<i32>,
    pub bb: Vec<f32>,
    pub nd: Vec<i32>,
    /// the sharp and open edges, as the places of their two ends in `p`
    pub edges: Vec<i32>,
}

/// A quick way to spread whole numbers. The usual one is made to stand up to attacks, and is slower
#[derive(Default)]
struct Spread(u64);
impl Hasher for Spread {
    fn write(&mut self, _: &[u8]) {
        unreachable!("only for u64")
    }
    fn write_u64(&mut self, v: u64) {
        let x = (v ^ (v >> 32)).wrapping_mul(0x9e37_79b9_7f4a_7c15);
        self.0 = x ^ (x >> 29);
    }
    fn finish(&self) -> u64 {
        self.0
    }
}
type Numbers<T> = HashMap<u64, T, BuildHasherDefault<Spread>>;

fn dot(a: [f32; 3], b: [f32; 3]) -> f64 {
    (0..3).map(|c| a[c] as f64 * b[c] as f64).sum()
}
fn length([x, y, z]: [f64; 3]) -> f64 {
    let l = (x * x + y * y + z * z).sqrt();
    if l > 0.0 { l } else { 1.0 }
}

/// `i` has 9 numbers for each triangle, where 32767 is `k`, and `dim` is the size of the model
pub fn build(i: &[i16], k: f64, dim: [f64; 3]) -> Built {
    let i = &i[..i.len() / 9 * 9];
    let p: Vec<f32> = i.iter().map(|&v| (v as f64 / 32767.0 * k) as f32).collect();
    let flat = sides(&p, dim);
    let (id, points) = same_points(i);
    let n = corners(&flat, &id, points);
    let edges = edges(&flat, &id);
    let (id2, bb, nd) = tree(&p);
    Built { p, n, id2, bb, nd, edges }
}
/// Which way each triangle faces
fn sides(p: &[f32], dim: [f64; 3]) -> Vec<[f32; 3]> {
    p.chunks_exact(9)
        .map(|t| {
            let g = |i: usize| t[i] as f64 * dim[i % 3];
            let [ax, ay, az] = [g(3) - g(0), g(4) - g(1), g(5) - g(2)];
            let [bx, by, bz] = [g(6) - g(0), g(7) - g(1), g(8) - g(2)];
            let v = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
            let l = length(v);
            v.map(|x| (x / l) as f32)
        })
        .collect()
}
/// A number for each corner, the same for those in the same place, and how many there are
fn same_points(i: &[i16]) -> (Vec<u32>, usize) {
    let mut ids = Numbers::default();
    let id = i
        .chunks_exact(3)
        .map(|c| {
            let key = c.iter().fold(0, |k, &v| k << 16 | (v as u16) as u64);
            let new = ids.len() as u32;
            *ids.entry(key).or_insert(new)
        })
        .collect();
    (id, ids.len())
}
/// Which way each corner faces: between the triangles around it that face nearly the same way
fn corners(flat: &[[f32; 3]], id: &[u32], points: usize) -> Vec<i16> {
    // the triangles at point k are at[from[k]..from[k + 1]]
    let mut from = vec![0; points + 1];
    for &k in id {
        from[k as usize + 1] += 1;
    }
    for k in 0..points {
        from[k + 1] += from[k];
    }
    let mut next = from.clone();
    let mut at = vec![0; id.len()];
    for (c, &k) in id.iter().enumerate() {
        at[next[k as usize]] = c / 3;
        next[k as usize] += 1;
    }
    let mut out = Vec::with_capacity(id.len() * 3);
    for (c, &k) in id.iter().enumerate() {
        let own = flat[c / 3];
        let mut v = [0.0; 3];
        for &t in at[from[k as usize]..from[k as usize + 1]].iter().take(40) {
            if dot(flat[t], own) > 0.75 {
                for (a, b) in v.iter_mut().zip(flat[t]) {
                    *a += b as f64;
                }
            }
        }
        if v == [0.0; 3] {
            v = own.map(f64::from);
        }
        let l = length(v);
        // half goes up, as in Math.round()
        out.extend(v.map(|x| (x / l * 32767.0 + 0.5).floor() as i16));
    }
    out
}
/// The edges between triangles that face different ways, and then those with only one triangle
fn edges(flat: &[[f32; 3]], id: &[u32]) -> Vec<i32> {
    // the first triangle at each edge, its two ends, and if there is no other triangle yet
    let mut found: Vec<(usize, [i32; 2], bool)> = Vec::with_capacity(id.len() / 2);
    let mut seen = Numbers::default();
    let mut out = Vec::new();
    for c in 0..id.len() {
        let t = c / 3;
        let d = t * 3 + (c + 1) % 3;
        let ends = [c as i32 * 3, d as i32 * 3];
        let (a, b) = (id[c].min(id[d]) as u64, id[c].max(id[d]) as u64);
        match seen.entry(a << 32 | b) {
            Entry::Vacant(e) => {
                e.insert(found.len());
                found.push((t, ends, true));
            }
            Entry::Occupied(e) => {
                let (other, _, open) = &mut found[*e.get()];
                if *open && dot(flat[*other], flat[t]) < 0.8 {
                    out.extend(ends);
                }
                *open = false;
            }
        }
    }
    out.extend(found.iter().filter(|q| q.2).flat_map(|q| q.1));
    out
}
/// Boxes inside boxes. For each: the second child, the first triangle and how many. Those with children
/// have -1, -2 or -3 there, for a split along x, y or z
fn tree(p: &[f32]) -> (Vec<i32>, Vec<f32>, Vec<i32>) {
    let middle: Vec<[f32; 3]> = p
        .chunks_exact(9)
        .map(|t| [0, 1, 2].map(|c| ((t[c] as f64 + t[c + 3] as f64 + t[c + 6] as f64) / 3.0) as f32))
        .collect();
    let mut id2: Vec<i32> = (0..middle.len() as i32).collect();
    let (mut bb, mut nd) = (Vec::new(), Vec::new());
    split(p, &middle, &mut id2, 0, &mut bb, &mut nd);
    (id2, bb, nd)
}
/// The box around the triangles in `ids`, which start at `from`, and all the boxes in it
fn split(p: &[f32], middle: &[[f32; 3]], ids: &mut [i32], from: usize, bb: &mut Vec<f32>, nd: &mut Vec<i32>) {
    let me = nd.len();
    nd.extend([0, from as i32, ids.len() as i32]);
    let (mut lo, mut hi) = ([9f32; 3], [-9f32; 3]);
    for &t in ids.iter() {
        for q in p[t as usize * 9..][..9].chunks_exact(3) {
            for c in 0..3 {
                lo[c] = lo[c].min(q[c]);
                hi[c] = hi[c].max(q[c]);
            }
        }
    }
    bb.extend(lo.map(|v| (v as f64 - 1e-5) as f32));
    bb.extend(hi.map(|v| (v as f64 + 1e-5) as f32));
    if ids.len() <= 5 {
        return;
    }
    let wide = [0, 1, 2].map(|c| hi[c] as f64 - lo[c] as f64);
    let mut ax = 0;
    for c in 1..3 {
        if wide[c] > wide[ax] {
            ax = c;
        }
    }
    ids.sort_by(|&a, &b| middle[a as usize][ax].total_cmp(&middle[b as usize][ax]));
    nd[me + 2] = -1 - ax as i32;
    let half = (from * 2 + ids.len()) / 2 - from;
    let (a, b) = ids.split_at_mut(half);
    split(p, middle, a, from, bb, nd);
    nd[me] = nd.len() as i32 / 3;
    split(p, middle, b, from + half, bb, nd);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_square_of_two_triangles() {
        let a = 32767;
        let m = build(&[-a, 0, -a, a, 0, a, a, 0, -a, -a, 0, -a, -a, 0, a, a, 0, a], 1.0, [1.0; 3]);
        assert_eq!(m.n, [0, a, 0].repeat(6), "everything faces up");
        assert_eq!(m.edges.len(), 4 * 2, "the line across is not an edge");
        assert_eq!((m.id2, m.nd), (vec![0, 1], vec![0, 0, 2]));
        assert!(m.bb[0] < -1.0 && m.bb[3] > 1.0, "the box goes around it");
    }
    #[test]
    fn nothing_and_no_size() {
        assert!(build(&[], 1.0, [1.0; 3]).p.is_empty());
        assert_eq!(build(&[5; 9], 1.0, [1.0; 3]).n, [0; 9]);
    }
}
