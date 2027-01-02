//! Cuts shapes with each other, and makes models with fewer triangles, see cut.js
use crate::V3;
use std::collections::{HashMap, HashSet};

const NEAR: f64 = 1e-6;
/// x, y, z and the place in the picture
pub type Corner = [f64; 5];
/// A direction and a distance
pub type Plane = [f64; 4];
#[derive(Clone)]
struct Face {
    p: Vec<Corner>,
    n: Plane,
}

fn sub(a: &[f64], b: &[f64]) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: &[f64], b: &[f64]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
pub fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn len(a: V3) -> f64 {
    dot(&a, &a).sqrt()
}
/// Corners as they are seen from another shape: how they are turned, where they are and how large
pub fn corners(p: &[f64], uv: &[f32], turned: &[f64; 9], at: V3, size: V3) -> Vec<Corner> {
    let on = |i: usize| uv.get(i).map_or(0.0, |v| *v as f64);
    let one = |(i, q): (usize, &[f64; 3])| {
        let v = crate::turn(turned, [0, 1, 2].map(|k| q[k] * size[k]));
        [at[0] + v[0], at[1] + v[1], at[2] + v[2], on(i * 2), on(i * 2 + 1)]
    };
    p.as_chunks().0.iter().enumerate().map(one).collect()
}
/// The plane of a triangle, or nothing if it has no size
pub fn plane(a: &[f64], b: &[f64], c: &[f64]) -> Option<Plane> {
    let n = cross(sub(b, a), sub(c, a));
    let l = len(n);
    (l > 1e-14).then(|| [n[0] / l, n[1] / l, n[2] / l, dot(&n, a) / l])
}
/// The part of a face in front of plane n, and the part behind. Both are missing if it lies in the plane
fn split(f: Face, n: &Plane) -> (Option<Face>, Option<Face>) {
    let d: Vec<f64> = f.p.iter().map(|q| dot(q, n) - n[3]).collect();
    let front = d.iter().any(|v| *v > NEAR);
    let back = d.iter().any(|v| *v < -NEAR);
    match (front, back) {
        (false, false) => return (None, None),
        (true, false) => return (Some(f), None),
        (false, true) => return (None, Some(f)),
        _ => {}
    }
    let (mut a, mut b) = (Vec::new(), Vec::new());
    for (i, q) in f.p.iter().enumerate() {
        let j = (i + 1) % f.p.len();
        if d[i] >= -NEAR {
            a.push(*q);
        }
        if d[i] <= NEAR {
            b.push(*q);
        }
        if d[i] > NEAR && d[j] < -NEAR || d[i] < -NEAR && d[j] > NEAR {
            // always from the same end, so the neighbour gets exactly the same point
            let (s, e) = if d[i] > 0.0 { (i, j) } else { (j, i) };
            let t = d[s] / (d[s] - d[e]);
            let m = std::array::from_fn(|k| f.p[s][k] + (f.p[e][k] - f.p[s][k]) * t);
            a.push(m);
            b.push(m);
        }
    }
    let face = |p: Vec<Corner>| (p.len() > 2).then_some(Face { p, n: f.n });
    (face(a), face(b))
}
/// Knows what is inside a closed shape. Each node has the plane of one triangle, and where the rest of the shape in
/// front of it and behind it is in the list, if there is any
struct Node {
    n: Plane,
    front: Option<usize>,
    back: Option<usize>,
}
fn tree(faces: &[Face]) -> Vec<Node> {
    let new = |a: &[Face]| Node { n: a[a.len() / 2].n, front: None, back: None };
    // one from the middle, since neighbours often come after each other
    let mut all = vec![new(faces)];
    let mut todo = vec![(0, faces.to_vec())];
    while let Some((at, a)) = todo.pop() {
        let (mut front, mut back) = (Vec::new(), Vec::new());
        for f in a {
            let (p, q) = split(f, &all[at].n);
            front.extend(p);
            back.extend(q);
        }
        if !front.is_empty() {
            all[at].front = Some(all.len());
            todo.push((all.len(), front));
            all.push(new(&todo.last().unwrap().1));
        }
        if !back.is_empty() {
            all[at].back = Some(all.len());
            todo.push((all.len(), back));
            all.push(new(&todo.last().unwrap().1));
        }
    }
    all
}
/// The parts of the faces that are inside the tree, or outside it. A face that lies in the surface counts as inside
/// if `flush` and it faces the same way, and else as outside
fn sift(faces: Vec<Face>, tree: &[Node], inside: bool, flush: bool) -> Vec<Face> {
    let mut out = Vec::new();
    for whole in faces {
        let (mut kept, mut lost) = (Vec::new(), false);
        let mut todo = vec![(whole.clone(), 0)];
        while let Some((f, at)) = todo.pop() {
            let node = &tree[at];
            let flat = f.clone();
            let (mut p, mut q) = split(f, &node.n);
            if p.is_none() && q.is_none() {
                if flush && dot(&flat.n, &node.n) > 0.0 { q = Some(flat) } else { p = Some(flat) }
            }
            for (part, next, keep) in [(p, node.front, !inside), (q, node.back, inside)] {
                let Some(part) = part else { continue };
                match next {
                    Some(k) => todo.push((part, k)),
                    None if keep => kept.push(part),
                    None => lost = true,
                }
            }
        }
        // in one piece again if the cut does not go through it
        if lost { out.extend(kept) } else { out.push(whole) }
    }
    out
}
fn bounds<'a>(faces: impl IntoIterator<Item = &'a Face>) -> [V3; 2] {
    let mut b: [V3; 2] = [[1e9; 3], [-1e9; 3]];
    for q in faces.into_iter().flat_map(|f| &f.p) {
        for i in 0..3 {
            b[0][i] = b[0][i].min(q[i]);
            b[1][i] = b[1][i].max(q[i]);
        }
    }
    b
}
fn touches(a: &[V3; 2], b: &[V3; 2]) -> bool {
    (0..3).all(|i| a[0][i] < b[1][i] + NEAR && a[1][i] > b[0][i] - NEAR)
}
/// The faces of a without what is inside b, or nothing if they do not meet
fn minus(a: &[Face], b: &[Face]) -> Option<Vec<Face>> {
    let (box_a, box_b) = (bounds(a), bounds(b));
    if !touches(&box_a, &box_b) {
        return None;
    }
    // what is far from the other shape needs no cutting
    let (by, mut out): (Vec<Face>, Vec<Face>) = a.iter().cloned().partition(|f| touches(&bounds([f]), &box_b));
    let n = by.len();
    let left = sift(by, &tree(b), false, true);
    let near = b.iter().filter(|f| touches(&bounds([*f]), &box_a)).cloned().collect();
    let walls = sift(near, &tree(a), true, false);
    if walls.is_empty() && left.len() == n {
        return None;
    }
    out.extend(left);
    out.extend(walls.into_iter().map(|mut f| {
        f.p.reverse();
        f.n = f.n.map(|v| -v);
        f
    }));
    Some(out)
}
fn round(v: f64) -> i64 {
    (v + 0.5).floor() as i64
}
/// Triangles for the faces. Where a corner of one lies on the side of another, that one gets a corner there too, so
/// round shapes keep their smooth look and there are no cracks
fn triangles(faces: &[Face]) -> [Vec<f64>; 2] {
    const CELL: f64 = 0.05;
    let mut known = HashSet::new();
    let mut grid: HashMap<[i64; 3], Vec<Corner>> = HashMap::new();
    for q in faces.iter().flat_map(|f| &f.p) {
        if known.insert([0, 1, 2].map(|i| round(q[i] * 1e5))) {
            grid.entry([0, 1, 2].map(|i| (q[i] / CELL).floor() as i64)).or_default().push(*q);
        }
    }
    let mut out = [Vec::new(), Vec::new()];
    for f in faces {
        let mut line: Vec<Corner> = Vec::new();
        for (i, a) in f.p.iter().enumerate() {
            let b = &f.p[(i + 1) % f.p.len()];
            let d = sub(b, a);
            let l = len(d);
            if l < 1e-5 {
                continue;
            }
            line.push(*a);
            let mut on: Vec<(f64, Corner)> = Vec::new();
            let mut seen = HashSet::new();
            let steps = (l / CELL).ceil() as i64 * 2;
            for s in 0..=steps {
                let t = s as f64 / steps as f64;
                let c = [0, 1, 2].map(|k| ((a[k] + d[k] * t) / CELL).floor() as i64);
                for j in 0..27 {
                    let g = [c[0] + j % 3 - 1, c[1] + j / 3 % 3 - 1, c[2] + j / 9 - 1];
                    if !seen.insert(g) {
                        continue;
                    }
                    for q in grid.get(&g).into_iter().flatten() {
                        let u = sub(q, a);
                        let t = dot(&u, &d) / l;
                        if !(2e-5..=l - 2e-5).contains(&t) || len([0, 1, 2].map(|k| u[k] - d[k] * t / l)) > 5e-6 {
                            continue;
                        }
                        on.push((t, std::array::from_fn(|k| if k < 3 { q[k] } else { a[k] + (b[k] - a[k]) * t / l })));
                    }
                }
            }
            on.sort_by(|s, t| s.0.total_cmp(&t.0));
            line.extend(on.into_iter().map(|q| q.1));
        }
        // cut off one corner after another, but never one that lies on a straight line
        while line.len() > 2 {
            let n = line.len();
            let (mut best, mut top) = (None, 1e-13);
            for i in 0..n {
                let e = sub(&line[i], &line[(i + n - 1) % n]);
                let g = sub(&line[(i + 1) % n], &line[i]);
                let area = dot(&f.n, &cross(e, g));
                // the roundest corner first, and not one that leaves only a straight line
                let good = area / (len(e) + len(g)).powi(2);
                if area > 1e-13 && good > top {
                    (best, top) = (Some(i), good);
                }
            }
            let Some(i) = best else { break };
            for q in [line[(i + n - 1) % n], line[i], line[(i + 1) % n]] {
                out[0].extend(&q[..3]);
                out[1].extend(&q[3..]);
            }
            line.remove(i);
        }
    }
    out
}
/// Cuts the first shape with the others. `v` has 5 numbers for each corner, and `many` how many triangles each shape
/// has. Gives the corners, their places in the picture and [if anything was cut, how many triangles were too many]
pub fn cut(v: &[f64], many: &[f64], most: f64) -> [Vec<f64>; 3] {
    let mut rest = v;
    let mut next = |n: f64| {
        let (own, more) = rest.split_at(n as usize * 15);
        rest = more;
        own.chunks_exact(15)
            .filter_map(|t| {
                let p: Vec<Corner> = t.chunks_exact(5).map(|q| q.try_into().unwrap()).collect();
                plane(&p[0], &p[1], &p[2]).map(|n| Face { p, n })
            })
            .collect::<Vec<Face>>()
    };
    let mut a = next(many[0]);
    let mut done = false;
    for &n in &many[1..] {
        let mut b = next(n);
        if a.is_empty() || b.is_empty() {
            continue;
        }
        let all = (a.len() + b.len()) as f64;
        if all > most {
            return [Vec::new(), Vec::new(), vec![0.0, all]];
        }
        // the new sides get one color of the texture
        let [.., x, y] = a[0].p[0];
        for q in b.iter_mut().flat_map(|f| &mut f.p) {
            (q[3], q[4]) = (x, y);
        }
        if let Some(r) = minus(&a, &b) {
            a = r;
            done = true;
        }
    }
    let [p, uv] = if done { triangles(&a) } else { Default::default() };
    [p, uv, vec![done as u8 as f64, 0.0]]
}

// ---------- fewer triangles ----------
struct Point {
    p: V3,
    /// the planes around it, summed, which tells how far it has moved away from them
    q: [f64; 10],
    t: Vec<usize>,
    edge: bool,
    age: u32,
}
struct Tri {
    v: [usize; 3],
    uv: [[f64; 2]; 3],
    n: Plane,
    dead: bool,
}
/// Two points that can move together, where to, and how old they were
#[derive(Clone, Copy)]
struct Offer {
    cost: f64,
    a: usize,
    b: usize,
    p: V3,
    ages: [u32; 2],
}
/// The cheapest on top
#[derive(Default)]
struct Heap(Vec<Offer>);
impl Heap {
    fn push(&mut self, e: Offer) {
        let mut i = self.0.len();
        self.0.push(e);
        while i > 0 {
            let j = (i - 1) / 2;
            if self.0[j].cost <= e.cost {
                break;
            }
            self.0[i] = self.0[j];
            i = j;
        }
        self.0[i] = e;
    }
    fn pop(&mut self) -> Option<Offer> {
        let e = self.0.pop()?;
        let Some(&top) = self.0.first() else { return Some(e) };
        let mut i = 0;
        loop {
            let mut j = 2 * i + 1;
            if j >= self.0.len() {
                break;
            }
            if j + 1 < self.0.len() && self.0[j + 1].cost < self.0[j].cost {
                j += 1;
            }
            if self.0[j].cost >= e.cost {
                break;
            }
            self.0[i] = self.0[j];
            i = j;
        }
        self.0[i] = e;
        Some(top)
    }
}
fn offer(pts: &[Point], i: usize, j: usize) -> Option<Offer> {
    let (a, b) = (&pts[i], &pts[j]);
    let half = [0, 1, 2].map(|k| (a.p[k] + b.p[k]) / 2.0);
    let places: &[V3] = match (a.edge, b.edge) {
        (true, true) => return None,
        (true, false) => &[a.p],
        (false, true) => &[b.p],
        _ => &[a.p, b.p, half],
    };
    let q: [f64; 10] = std::array::from_fn(|i| a.q[i] + b.q[i]);
    // short sides first where everything is flat
    let short = 1e-9 * len(sub(&a.p, &b.p));
    let mut best: Option<Offer> = None;
    for &p in places {
        let [x, y, z] = p;
        let c = q[0] * x * x + 2.0 * q[1] * x * y + 2.0 * q[2] * x * z + 2.0 * q[3] * x
            + q[4] * y * y + 2.0 * q[5] * y * z + 2.0 * q[6] * y
            + q[7] * z * z + 2.0 * q[8] * z + q[9];
        let cost = c.max(0.0) + short;
        if best.is_none_or(|b| cost < b.cost) {
            best = Some(Offer { cost, a: i, b: j, p, ages: [a.age, b.age] });
        }
    }
    best
}
/// The picture moves along: read it at the new place p of corner c, in the triangle as it was
fn slide(t: &mut Tri, c: usize, p: V3, pts: &[Point]) {
    let o = pts[t.v[0]].p;
    let (e, f, g) = (sub(&pts[t.v[1]].p, &o), sub(&pts[t.v[2]].p, &o), sub(&p, &o));
    let (ee, ef, ff, ge, gf) = (dot(&e, &e), dot(&e, &f), dot(&f, &f), dot(&g, &e), dot(&g, &f));
    let det = ee * ff - ef * ef;
    let det = if det == 0.0 { 1.0 } else { det };
    let (s, r) = ((ff * ge - ef * gf) / det, (ee * gf - ef * ge) / det);
    t.uv[c] = [0, 1].map(|m| t.uv[0][m] + s * (t.uv[1][m] - t.uv[0][m]) + r * (t.uv[2][m] - t.uv[0][m]));
}
/// Moves the two ends of a side together, over and over, where it changes the shape least, until there are `goal`
/// triangles. `v` has 9 numbers for each, and uv 6 or nothing. Based on Garland and Heckbert's error quadrics
pub fn fewer(v: &[f64], uv: &[f64], goal: usize) -> [Vec<f64>; 2] {
    let (mut pts, mut tris): (Vec<Point>, Vec<Tri>) = Default::default();
    let mut ids = HashMap::new();
    for (i, t) in v.chunks_exact(9).enumerate() {
        let v = [0, 3, 6].map(|k| {
            let p = [t[k], t[k + 1], t[k + 2]];
            *ids.entry(p.map(|c| round(c * 1e5))).or_insert_with(|| {
                pts.push(Point { p, q: [0.0; 10], t: Vec::new(), edge: false, age: 0 });
                pts.len() - 1
            })
        });
        if v[0] == v[1] || v[1] == v[2] || v[0] == v[2] {
            continue;
        }
        let Some(n) = plane(&pts[v[0]].p, &pts[v[1]].p, &pts[v[2]].p) else { continue };
        let [a, b, c, d] = n;
        for k in v {
            let sum = [a * a, a * b, a * c, -a * d, b * b, b * c, -b * d, c * c, -c * d, d * d];
            for (q, x) in pts[k].q.iter_mut().zip(sum) {
                *q += x;
            }
            pts[k].t.push(tris.len());
        }
        let at = |k: usize| if uv.is_empty() { [0.0; 2] } else { [uv[(i * 3 + k) * 2], uv[(i * 3 + k) * 2 + 1]] };
        tris.push(Tri { v, uv: [at(0), at(1), at(2)], n, dead: false });
    }
    // points on an open edge stay, or holes would grow
    let mut sides: Vec<([usize; 2], usize)> = Vec::new();
    let mut known = HashMap::new();
    for t in &tris {
        for k in 0..3 {
            let (a, b) = (t.v[k], t.v[(k + 1) % 3]);
            let side = [a.min(b), a.max(b)];
            let at = *known.entry(side).or_insert_with(|| {
                sides.push((side, 0));
                sides.len() - 1
            });
            sides[at].1 += 1;
        }
    }
    for (side, _) in sides.iter().filter(|q| q.1 != 2) {
        for &k in side {
            pts[k].edge = true;
        }
    }
    let mut heap = Heap::default();
    for ([a, b], _) in sides {
        if let Some(e) = offer(&pts, a, b) {
            heap.push(e);
        }
    }
    let mut left = tris.len();
    while left > goal {
        let Some(Offer { a: i, b: j, p, ages, .. }) = heap.pop() else { break };
        if [pts[i].age, pts[j].age] != ages {
            continue;
        }
        let (gone, mut stay): (Vec<usize>, Vec<usize>) = pts[i].t.iter().partition(|t| tris[**t].v.contains(&j));
        stay.extend(pts[j].t.iter().filter(|t| !tris[**t].v.contains(&i)));
        // no triangle may turn over or become a line
        let now: Option<Vec<Plane>> = stay
            .iter()
            .map(|&t| {
                let [a, b, c] = tris[t].v.map(|k| if k == i || k == j { p } else { pts[k].p });
                plane(&a, &b, &c).filter(|n| dot(n, &tris[t].n) >= 0.3)
            })
            .collect();
        let Some(now) = now else { continue };
        // and a thin part must not close up
        let around = |q: usize| -> HashSet<usize> {
            pts[q].t.iter().flat_map(|t| tris[*t].v).filter(|k| *k != i && *k != j).collect()
        };
        if around(i).intersection(&around(j)).count() != gone.len() {
            continue;
        }
        for (&t, n) in stay.iter().zip(now) {
            let t = &mut tris[t];
            if !uv.is_empty() {
                let c = t.v.iter().position(|q| *q == i || *q == j).unwrap();
                slide(t, c, p, &pts);
            }
            t.n = n;
        }
        for &t in &gone {
            tris[t].dead = true;
            left -= 1;
            for k in tris[t].v {
                if k != i && k != j {
                    pts[k].t.retain(|q| *q != t);
                }
            }
        }
        let mut next = Vec::new();
        for &t in &stay {
            tris[t].v = tris[t].v.map(|k| if k == j { i } else { k });
            for k in tris[t].v {
                if k != i && !next.contains(&k) {
                    next.push(k);
                }
            }
        }
        let (q, edge) = (pts[j].q, pts[j].edge);
        pts[j].age += 1;
        let a = &mut pts[i];
        a.p = p;
        a.t = stay;
        a.edge |= edge;
        a.age += 1;
        for (x, y) in a.q.iter_mut().zip(q) {
            *x += y;
        }
        for k in next {
            if let Some(e) = offer(&pts, i, k) {
                heap.push(e);
            }
        }
    }
    let live = || tris.iter().filter(|t| !t.dead);
    [
        live().flat_map(|t| t.v).flat_map(|k| pts[k].p).collect(),
        if uv.is_empty() { Vec::new() } else { live().flat_map(|t| t.uv).flatten().collect() },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a cube as 12 triangles, with 5 numbers for each corner
    fn cube(at: f64, half: f64) -> Vec<f64> {
        let mut out = Vec::new();
        for a in 0..3 {
            for s in [-1.0, 1.0] {
                for [u, v] in [[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, -1.0], [1.0, 1.0], [-1.0, 1.0]] {
                    let mut p = [0.0; 5];
                    p[a] = s * half + at;
                    p[(a + 1) % 3] = u * s * half + at;
                    p[(a + 2) % 3] = v * half + at;
                    out.extend(p);
                }
            }
        }
        out
    }
    fn volume(v: &[f64]) -> f64 {
        v.chunks_exact(9).map(|t| dot(&t[..3], &cross(sub(&t[3..6], &[0.0; 3]), sub(&t[6..9], &[0.0; 3]))) / 6.0).sum()
    }
    #[test]
    fn a_corner_is_cut_off() {
        let both = [cube(0.0, 1.0), cube(1.0, 1.0)].concat();
        let [v, _, how] = cut(&both, &[12.0, 12.0], 1e4);
        assert_eq!(how, [1.0, 0.0]);
        assert!((volume(&v) - 7.0).abs() < 1e-9, "{}", volume(&v));
        assert_eq!(cut(&both, &[12.0, 12.0], 20.0)[2], [0.0, 24.0], "too many");
        let apart = [cube(0.0, 1.0), cube(5.0, 1.0)].concat();
        assert_eq!(cut(&apart, &[12.0, 12.0], 1e4)[2], [0.0, 0.0], "they do not meet");
    }
    #[test]
    fn a_flat_sheet_needs_few_triangles() {
        let mut v = Vec::new();
        for i in 0..100 {
            let (x, y) = ((i % 10) as f64, (i / 10) as f64);
            v.extend([x, 0.0, y, x + 1.0, 0.0, y, x + 1.0, 0.0, y + 1.0]);
            v.extend([x, 0.0, y, x + 1.0, 0.0, y + 1.0, x, 0.0, y + 1.0]);
        }
        let [p, uv] = fewer(&v, &[], 60);
        assert!(p.len() / 9 <= 60 && uv.is_empty());
        let area: f64 = p.chunks_exact(9).map(|t| len(cross(sub(&t[3..6], &t[..3]), sub(&t[6..9], &t[..3]))) / 2.0).sum();
        assert!((area - 100.0).abs() < 1e-9);
    }
}
