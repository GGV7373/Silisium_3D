//! Faces with 3 or more corners that share their points, for changing a model by hand.
//!
//! The ray tracer and the preview only know loose triangles. To change a model, a point must be one thing that all the
//! faces around it share. A model made from faces keeps them beside its triangles, as the list from pack(). JavaScript
//! keeps that list and saves it, but only this file knows what is in it. A face with n corners is always n - 2
//! triangles, in the same order as the faces.
use crate::{V3, along, cut::{cross, plane}, dot, len, sub};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};

/// A point, by number, and its place in the picture
pub type At = (usize, [f64; 2]);
/// The corners of a face, and the number of its surface: 0 is that of the shape, and the others are its `mats`
#[derive(Clone, Default, PartialEq)]
#[cfg_attr(test, derive(Debug))]
pub struct Face {
    pub c: Vec<At>,
    pub m: u8,
}
impl Face {
    /// other corners, and the same surface
    pub fn with(&self, c: Vec<At>) -> Face {
        Face { c, m: self.m }
    }
}
impl From<Vec<At>> for Face {
    fn from(c: Vec<At>) -> Face {
        Face { c, m: 0 }
    }
}
impl FromIterator<At> for Face {
    fn from_iter<T: IntoIterator<Item = At>>(c: T) -> Face {
        c.into_iter().collect::<Vec<At>>().into()
    }
}
impl std::ops::Deref for Face {
    type Target = Vec<At>;
    fn deref(&self) -> &Vec<At> {
        &self.c
    }
}
impl std::ops::DerefMut for Face {
    fn deref_mut(&mut self) -> &mut Vec<At> {
        &mut self.c
    }
}
impl<'a> IntoIterator for &'a Face {
    type Item = &'a At;
    type IntoIter = std::slice::Iter<'a, At>;
    fn into_iter(self) -> Self::IntoIter {
        self.c.iter()
    }
}
impl<'a> IntoIterator for &'a mut Face {
    type Item = &'a mut At;
    type IntoIter = std::slice::IterMut<'a, At>;
    fn into_iter(self) -> Self::IntoIter {
        self.c.iter_mut()
    }
}
#[derive(Clone, Default)]
pub struct Faces {
    pub p: Vec<V3>,
    pub f: Vec<Face>,
    /// edges that are chosen to be sharp, or soft if false. The lowest point comes first. Others depend on the angle. An
    /// edge that is gone can still be here, until pack()
    pub e: BTreeMap<[usize; 2], bool>,
}
impl Faces {
    /// As one list: how many points and faces, 1 if there is a picture, 2 more if there are chosen edges and 4 more if
    /// faces have surfaces of their own, the points, how many corners each face has, the point at each corner, the places
    /// in the picture, how many edges are chosen if there are any, and two numbers for each of those: its points, where
    /// the first is doubled and has 1 more if it is sharp. Last the surface of each face, if they are not all 0. Numbers
    /// with decimals are f32
    pub fn pack(&self, textured: bool) -> Vec<u32> {
        let corners = || self.f.iter().flatten();
        let real = |v: f64| (v as f32).to_bits();
        let own = self.f.iter().any(|f| f.m > 0);
        let mut e: Vec<_> = self.e.iter().collect();
        if !e.is_empty() {
            let side = |f: &Face, k: usize| (f[k].0, f[(k + 1) % f.len()].0);
            let there: HashSet<[usize; 2]> = self.f.iter().flat_map(|f| (0..f.len()).map(move |k| side(f, k))).map(|(a, b)| [a.min(b), a.max(b)]).collect();
            e.retain(|e| there.contains(e.0));
        }
        let mut out = vec![self.p.len() as u32, self.f.len() as u32, textured as u32 + if e.is_empty() { 0 } else { 2 } + if own { 4 } else { 0 }];
        out.extend(self.p.iter().flatten().map(|v| real(*v)));
        out.extend(self.f.iter().map(|f| f.len() as u32));
        out.extend(corners().map(|c| c.0 as u32));
        if textured {
            out.extend(corners().flat_map(|c| c.1).map(real));
        }
        if !e.is_empty() {
            out.push(e.len() as u32);
        }
        out.extend(e.into_iter().flat_map(|([a, b], sharp)| [(a * 2) as u32 + *sharp as u32, *b as u32]));
        if own {
            out.extend(self.f.iter().map(|f| f.m as u32));
        }
        out
    }
    /// The faces in such a list, and if there is a picture. None if something is wrong, since it can come from any file
    pub fn read(a: &[u32]) -> Option<(Faces, bool)> {
        let (&[points, many, has], a) = a.split_first_chunk()?;
        let textured = has & 1;
        let real = |v: &u32| Some(f32::from_bits(*v) as f64).filter(|v| v.is_finite());
        let (p, a) = a.split_at_checked((points as usize).checked_mul(3)?)?;
        let p: Vec<V3> = p.iter().map(real).collect::<Option<Vec<f64>>>()?.as_chunks().0.to_vec();
        let (many, a) = a.split_at_checked(many as usize)?;
        if many.is_empty() || has > 7 || many.iter().any(|n| *n < 3) {
            return None;
        }
        let corners = many.iter().try_fold(0usize, |s, n| s.checked_add(*n as usize))?;
        let (i, a) = a.split_at_checked(corners)?;
        let (uv, e) = a.split_at_checked(if textured == 1 { corners.checked_mul(2)? } else { 0 })?;
        let (e, own) = e.split_at_checked(e.len().checked_sub(if has & 4 > 0 { many.len() } else { 0 })?)?;
        if own.iter().any(|m| *m > 255) {
            return None;
        }
        let (many_e, e) = if has & 2 > 0 { e.split_first().map(|(n, e)| (*n as usize, e))? } else { (0, e) };
        let edges = e.as_chunks::<2>().0;
        if i.iter().any(|i| *i >= points) || edges.len() != many_e || e.len() % 2 == 1 || edges.is_empty() == (has & 2 > 0) || edges.iter().any(|[a, b]| a / 2 >= *b || *b >= points) {
            return None;
        }
        let uv: Vec<f64> = uv.iter().map(real).collect::<Option<_>>()?;
        let mut at = i.iter().enumerate().map(|(k, i)| (*i as usize, uv.as_chunks().0.get(k).copied().unwrap_or_default()));
        let mut f: Vec<Face> = many.iter().map(|n| at.by_ref().take(*n as usize).collect()).collect();
        f.iter_mut().zip(own).for_each(|(f, m)| f.m = *m as u8);
        let e = edges.iter().map(|[a, b]| ([*a as usize / 2, *b as usize], a % 2 == 1)).collect();
        Some((Faces { p, f, e }, textured == 1))
    }
    /// How many triangles they become
    pub fn triangles(&self) -> usize {
        self.f.iter().map(|f| f.len() - 2).sum()
    }
    /// The surface of each of those triangles
    pub fn owners(&self) -> Vec<u8> {
        self.f.iter().flat_map(|f| std::iter::repeat_n(f.m, f.len() - 2)).collect()
    }
    pub fn resize(&mut self, by: V3) {
        for q in &mut self.p {
            *q = [0, 1, 2].map(|k| q[k] * by[k]);
        }
    }
    /// The middle of the box around them, and half its size. A point that no face uses does not count
    pub fn frame(&self) -> [V3; 2] {
        let [lo, hi] = crate::bounds(self.f.iter().flatten().map(|c| &self.p[c.0]));
        let half = sub(hi, lo).map(|v| v / 2.0);
        let most = half.into_iter().fold(0.0, f64::max);
        let most = if most == 0.0 { 1.0 } else { most };
        // flat models have a little thickness, see pack() in build.rs
        [[0, 1, 2].map(|k| (lo[k] + hi[k]) / 2.0), half.map(|v| v.max(most * 0.004))]
    }
    /// Puts that box from -1 to 1, as wearTris() in cut.js does with the triangles
    pub fn fit(&mut self) {
        let [mid, half] = self.frame();
        for q in &mut self.p {
            *q = [0, 1, 2].map(|k| (q[k] - mid[k]) / half[k]);
        }
    }
    /// The same in a mirror, left to right. Corner 0 stays first, so they are divided along the same lines
    pub fn flip(&mut self) {
        self.resize([-1.0, 1.0, 1.0]);
        for f in &mut self.f {
            f[1..].reverse();
        }
    }
}
struct Tri {
    v: [usize; 3],
    uv: [[f64; 2]; 3],
    n: V3,
    size: f64,
}

/// The same number for corners closer than `near`
struct Weld {
    near: f64,
    cells: HashMap<[i64; 3], Vec<usize>>,
    p: Vec<V3>,
}
impl Weld {
    fn add(&mut self, q: V3) -> usize {
        // a point close to the side of a cell may have its twin in the next one
        let c = q.map(|v| (v / self.near / 4.0).floor() as i64);
        for j in 0..27 {
            let g = [c[0] + j % 3 - 1, c[1] + j / 3 % 3 - 1, c[2] + j / 9 - 1];
            let twin = self.cells.get(&g).and_then(|a| a.iter().find(|i| len(sub(self.p[**i], q)) < self.near));
            if let Some(i) = twin {
                return *i;
            }
        }
        self.p.push(q);
        self.cells.entry(c).or_default().push(self.p.len() - 1);
        self.p.len() - 1
    }
}

/// Finds the faces in loose triangles: flat parts become one face, and the other triangles become squares two and two
/// where that looks right. `v` has 5 numbers for each corner: where it is, and the place in the picture
pub fn faces(v: &[f64]) -> Faces {
    let corners = v.as_chunks::<5>().0;
    let all: Vec<V3> = corners.iter().map(|q| [q[0], q[1], q[2]]).collect();
    let [lo, hi] = crate::bounds(all.iter());
    let size = sub(hi, lo).into_iter().fold(0.0, f64::max) / 2.0;
    let mut weld = Weld { near: size * 1e-5, cells: HashMap::new(), p: Vec::new() };
    let mut tris = Vec::new();
    for t in corners.as_chunks::<3>().0 {
        let v = t.map(|q| weld.add([q[0], q[1], q[2]]));
        let [a, b, c] = v.map(|i| weld.p[i]);
        let Some([x, y, z, _]) = plane(&a, &b, &c) else { continue };
        if v[0] != v[1] && v[1] != v[2] && v[0] != v[2] {
            tris.push(Tri { v, uv: t.map(|q| [q[3], q[4]]), n: [x, y, z], size: len(cross(sub(b, a), sub(c, a))) });
        }
    }
    let p = weld.p;
    // the largest first, since they know best which way a flat part faces
    tris.sort_by(|a, b| b.size.total_cmp(&a.size));
    // the triangle on each side, by the way it goes around. None where more than one goes the same way
    let mut sides: HashMap<[usize; 2], Option<usize>> = HashMap::new();
    for (i, t) in tris.iter().enumerate() {
        for k in 0..3 {
            sides.entry([t.v[k], t.v[(k + 1) % 3]]).and_modify(|q| *q = None).or_insert(Some(i));
        }
    }
    let beside = |t: usize, k: usize| {
        let (a, b) = (tris[t].v[k], tris[t].v[(k + 1) % 3]);
        sides[&[a, b]].and_then(|_| sides.get(&[b, a]).copied().flatten())
    };
    let mut used = vec![false; tris.len()];
    let (mut flat, mut single) = (Vec::new(), Vec::new());
    for i in 0..tris.len() {
        if used[i] {
            continue;
        }
        used[i] = true;
        let f = spread(i, &tris, &p, size, &mut used, &beside);
        if f.len() == 3 { single.push(i) } else { flat.push(f) }
    }
    drop_straight(&mut flat, &single, &tris, &p, size);
    flat.extend(pairs(&single, &tris, &p, &beside));
    // only the points that are left
    let mut at = vec![usize::MAX; p.len()];
    let mut out = Faces::default();
    for c in flat.iter_mut().flatten() {
        if at[c.0] == usize::MAX {
            at[c.0] = out.p.len();
            out.p.push(p[c.0]);
        }
        c.0 = at[c.0];
    }
    out.f = flat.into_iter().map(Face::from).collect();
    out
}
/// The flat face around triangle `first`. It grows by one triangle at a time and never gets a hole, so around a window
/// it stops before it meets itself
fn spread(first: usize, tris: &[Tri], p: &[V3], size: f64, used: &mut [bool], beside: &impl Fn(usize, usize) -> Option<usize>) -> Vec<At> {
    let s = &tris[first];
    let o = p[s.v[0]];
    // the picture goes on in the same way over the whole face
    let (e, f) = (sub(p[s.v[1]], o), sub(p[s.v[2]], o));
    let (ee, ef, ff) = (dot(e, e), dot(e, f), dot(f, f));
    let det = ee * ff - ef * ef;
    let place = |q: V3| {
        let g = sub(q, o);
        let (ge, gf) = (dot(g, e), dot(g, f));
        let (a, b) = ((ff * ge - ef * gf) / det, (ee * gf - ef * ge) / det);
        [0, 1].map(|m| s.uv[0][m] + a * (s.uv[1][m] - s.uv[0][m]) + b * (s.uv[2][m] - s.uv[0][m]))
    };
    let mut line: Vec<At> = (0..3).map(|k| (s.v[k], s.uv[k])).collect();
    let mut next: VecDeque<usize> = (0..3).filter_map(|k| beside(first, k)).collect();
    while let Some(i) = next.pop_front() {
        let t = &tris[i];
        if used[i] || dot(t.n, s.n) < 1.0 - 1e-7 || t.v.iter().any(|k| dot(sub(p[*k], o), s.n).abs() > size * 5e-5) {
            continue;
        }
        let want = t.v.map(|k| place(p[k]));
        // pictures repeat, so whole steps do not matter
        let step = [0, 1].map(|m| (want[0][m] - t.uv[0][m]).round());
        if (0..3).any(|k| (0..2).any(|m| (want[k][m] - t.uv[k][m] - step[m]).abs() > 2e-3)) {
            continue;
        }
        let n = line.len();
        let on = t.v.map(|k| line.iter().position(|q| q.0 == k));
        // the line goes the other way along a side they share
        let shared = [0, 1, 2].map(|k| matches!((on[k], on[(k + 1) % 3]), (Some(a), Some(b)) if (b + 1) % n == a));
        match shared.iter().filter(|q| **q).count() {
            1 => {
                let k = shared.iter().position(|q| *q).unwrap();
                let far = (k + 2) % 3;
                if on[far].is_some() {
                    continue;
                }
                line.insert(on[(k + 1) % 3].unwrap() + 1, (t.v[far], want[far]));
            }
            2 => {
                // the point between the two sides is inside now
                let k = shared.iter().position(|q| !*q).unwrap();
                line.remove(on[(k + 2) % 3].unwrap());
            }
            _ => continue,
        }
        used[i] = true;
        next.extend((0..3).filter_map(|k| beside(i, k)));
    }
    line
}
/// Takes away the points in the middle of a straight side, in both of the faces that have them
fn drop_straight(flat: &mut [Vec<At>], single: &[usize], tris: &[Tri], p: &[V3], size: f64) {
    let mut uses: Vec<Vec<usize>> = vec![Vec::new(); p.len()];
    for (i, f) in flat.iter().enumerate() {
        for c in f {
            uses[c.0].push(i);
        }
    }
    // a triangle needs all its corners
    for k in single.iter().flat_map(|t| tris[*t].v) {
        uses[k].clear();
    }
    for (k, on) in uses.iter().enumerate() {
        if on.is_empty() || on.len() > 2 || on.iter().any(|f| flat[*f].len() < 4) {
            continue;
        }
        let ends: Vec<(usize, [usize; 2])> = on
            .iter()
            .map(|f| {
                let (f, n) = (&flat[*f], flat[*f].len());
                let i = f.iter().position(|c| c.0 == k).unwrap();
                (i, [f[(i + n - 1) % n].0, f[(i + 1) % n].0])
            })
            .collect();
        let [a, b] = ends[0].1;
        if ends.len() == 2 && ends[1].1 != [b, a] {
            continue;
        }
        let (e, g) = (sub(p[k], p[a]), sub(p[b], p[k]));
        let bow = len(cross(e, g));
        if dot(e, g) > 0.0 && bow < 1e-3 * len(e) * len(g) && bow < size * 2e-5 * len(sub(p[b], p[a])) {
            for (f, (i, _)) in on.iter().zip(ends) {
                flat[*f].remove(i);
            }
        }
    }
}
/// The triangles in `single` two and two where they look like a square, the best ones first, and then the rest. The
/// side that two of them had in common goes from corner 0 to 2, where triangles() divides them again
fn pairs(single: &[usize], tris: &[Tri], p: &[V3], beside: &impl Fn(usize, usize) -> Option<usize>) -> Vec<Vec<At>> {
    let mut free = vec![false; tris.len()];
    for &i in single {
        free[i] = true;
    }
    let mut found: Vec<(f64, [usize; 2], Vec<At>)> = Vec::new();
    for &i in single {
        for k in 0..3 {
            let Some(j) = beside(i, k).filter(|j| *j > i && free[*j]) else { continue };
            let (s, t) = (&tris[i], &tris[j]);
            let fold = dot(s.n, t.n);
            if fold < 0.85 {
                continue;
            }
            let (a, b, c) = (k, (k + 1) % 3, (k + 2) % 3);
            let at = |q: usize| t.v.iter().position(|v| *v == q).unwrap();
            let (ta, tb) = (at(s.v[a]), at(s.v[b]));
            let step = [0, 1].map(|m| (s.uv[a][m] - t.uv[ta][m]).round());
            let moved = |k: usize| [0, 1].map(|m| t.uv[k][m] + step[m]);
            let far = |a: [f64; 2], b: [f64; 2]| (0..2).any(|m| (a[m] - b[m]).abs() > 2e-3);
            if far(s.uv[a], moved(ta)) || far(s.uv[b], moved(tb)) {
                continue;
            }
            let d = 3 - ta - tb;
            let f = vec![(s.v[a], s.uv[a]), (t.v[d], moved(d)), (s.v[b], s.uv[b]), (s.v[c], s.uv[c])];
            // how far the worst corner is from a right angle
            let skew = (0..4)
                .map(|n| {
                    let [e, g] = [3, 1].map(|m| sub(p[f[(n + m) % 4].0], p[f[n].0]));
                    (dot(e, g) / len(e) / len(g)).abs()
                })
                .fold(0.0, f64::max);
            // 40 degrees
            if skew < 0.643 {
                found.push((skew + 1.0 - fold, [i, j], f));
            }
        }
    }
    found.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut out = Vec::new();
    for (_, two, f) in found {
        if two.iter().all(|i| free[*i]) {
            for i in two {
                free[i] = false;
            }
            out.push(f);
        }
    }
    let rest = single.iter().filter(|i| free[**i]).map(|i| (0..3).map(|k| (tris[*i].v[k], tris[*i].uv[k])).collect());
    out.extend(rest);
    out
}
/// Which way a face looks, also if it is not quite flat
pub fn way(f: &[V3]) -> V3 {
    let mut n = [0.0; 3];
    for k in 1..f.len() - 1 {
        n = along(n, cross(sub(f[k], f[0]), sub(f[k + 1], f[0])), 1.0);
    }
    let l = len(n);
    n.map(|v| v / if l > 0.0 { l } else { 1.0 })
}
/// Divides a face in triangles, always two less than it has corners
pub fn divide(f: &[V3]) -> Vec<[usize; 3]> {
    let n = way(f);
    // positive where the face turns the right way at b
    let turn = |a: usize, b: usize, c: usize| {
        let (e, g) = (sub(f[b], f[a]), sub(f[c], f[b]));
        let l = len(e) * len(g);
        if l > 0.0 { dot(cross(e, g), n) / l } else { 0.0 }
    };
    if f.len() == 4 {
        let good = turn(0, 1, 2) > 1e-9 && turn(0, 2, 3) > 1e-9;
        return if good { vec![[0, 1, 2], [0, 2, 3]] } else { vec![[1, 2, 3], [1, 3, 0]] };
    }
    let mut left: Vec<usize> = (0..f.len()).collect();
    let mut out = Vec::new();
    let (mut i, mut tried) = (0, 0);
    while left.len() > 3 {
        let m = left.len();
        i %= m;
        let [a, b, c] = [left[(i + m - 1) % m], left[i], left[(i + 1) % m]];
        // no other corner may be inside, or on the new side
        let inside = |q: usize| [[a, b], [b, c], [c, a]].iter().all(|[s, t]| dot(cross(sub(f[*t], f[*s]), sub(f[q], f[*s])), n) >= -1e-12);
        let ear = turn(a, b, c) > 1e-9 && !left.iter().any(|q| ![a, b, c].contains(q) && inside(*q));
        // a face that crosses itself has to be divided too
        if ear || tried > m {
            out.push([a, b, c]);
            left.remove(i);
            tried = 0;
        } else {
            tried += 1;
        }
        i += 1;
    }
    out.push([left[0], left[1], left[2]]);
    out
}
/// The faces as loose triangles, in the same order: 9 numbers for each, and 6 for their places in the picture
pub fn triangles(q: &Faces) -> [Vec<f64>; 2] {
    let mut out = [Vec::new(), Vec::new()];
    for f in &q.f {
        let p: Vec<V3> = f.iter().map(|c| q.p[c.0]).collect();
        for k in divide(&p).into_iter().flatten() {
            out[0].extend(p[k]);
            out[1].extend(f[k].1);
        }
    }
    out
}

/// Which way the corners of triangles() look at the points where an edge is chosen to be sharp or soft, and None for the
/// others. The faces around a point share the light where they meet in a soft edge, or in one that is nearly flat
pub fn facing(q: &Faces) -> Vec<Option<V3>> {
    if q.e.is_empty() {
        return vec![None; q.triangles() * 3];
    }
    let marked: HashSet<usize> = q.e.keys().flatten().copied().collect();
    let here: Vec<Vec<V3>> = q.f.iter().map(|f| f.iter().map(|c| q.p[c.0]).collect()).collect();
    let ways: Vec<V3> = here.iter().map(|p| way(p)).collect();
    // the corners at each of those points, as a face and a place in it
    let mut at: BTreeMap<usize, Vec<(usize, usize)>> = BTreeMap::new();
    for (i, f) in q.f.iter().enumerate() {
        for (k, c) in f.iter().enumerate().filter(|(_, c)| marked.contains(&c.0)) {
            at.entry(c.0).or_default().push((i, k));
        }
    }
    let mut out: HashMap<(usize, usize), V3> = HashMap::new();
    for (p, all) in at {
        // the faces on each edge from here
        let mut edges: HashMap<usize, Vec<usize>> = HashMap::new();
        for (n, (i, k)) in all.iter().enumerate() {
            let f = &q.f[*i];
            for end in [f[(k + 1) % f.len()].0, f[(k + f.len() - 1) % f.len()].0] {
                edges.entry(end).or_default().push(n);
            }
        }
        // those that share the light get the same number
        let mut group: Vec<usize> = (0..all.len()).collect();
        for (end, on) in edges {
            for w in on.windows(2) {
                let flat = dot(ways[all[w[0]].0], ways[all[w[1]].0]) > 0.75;
                if !q.e.get(&[p.min(end), p.max(end)]).map_or(flat, |sharp| !sharp) {
                    continue;
                }
                let (a, b) = (group[w[0]], group[w[1]]);
                group.iter_mut().filter(|g| **g == b).for_each(|g| *g = a);
            }
        }
        // a face counts as much as the angle it has here
        let mut sum = vec![[0.0; 3]; all.len()];
        for (n, (i, k)) in all.iter().enumerate() {
            let f = &here[*i];
            let [a, b] = [1, f.len() - 1].map(|j| sub(f[(k + j) % f.len()], f[*k]));
            let l = len(a) * len(b);
            if l > 0.0 {
                sum[group[n]] = along(sum[group[n]], ways[*i], (dot(a, b) / l).clamp(-1.0, 1.0).acos());
            }
        }
        for (n, c) in all.into_iter().enumerate() {
            let s = sum[group[n]];
            let l = len(s);
            out.insert(c, if l > 1e-9 { s.map(|v| v / l) } else { ways[c.0] });
        }
    }
    let corners = here.iter().enumerate().flat_map(|(i, p)| divide(p).into_iter().flatten().map(move |k| (i, k)));
    corners.map(|c| out.get(&c).copied()).collect()
}

/// What belongs to the triangles with surface m, in a list with `each` numbers for a triangle
pub fn only<T: Copy>(all: &[T], each: usize, own: &[u8], m: usize) -> Vec<T> {
    all.chunks_exact(each).zip(own).filter(|(_, o)| **o as usize == m).flat_map(|(t, _)| t).copied().collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shapes::facing_out;

    fn of(p: &[V3]) -> Faces {
        faces(&p.iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>())
    }
    fn volume(p: &[f64]) -> f64 {
        p.as_chunks::<3>().0.as_chunks::<3>().0.iter().map(|[a, b, c]| dot(*a, cross(*b, *c)) / 6.0).sum()
    }
    /// every side has one face on each side of it
    fn closed(q: &Faces) -> bool {
        let mut n = HashMap::new();
        for f in &q.f {
            for k in 0..f.len() {
                *n.entry([f[k].0, f[(k + 1) % f.len()].0]).or_insert(0) += 1;
            }
        }
        n.iter().all(|([a, b], v)| *v == 1 && n.contains_key(&[*b, *a]))
    }
    #[test]
    fn simple_shapes_get_the_faces_they_should() {
        for (kind, points, many) in
            [("box", 8, 6), ("pyr", 5, 5), ("octa", 6, 8), ("cyl", 128, 66), ("cone", 65, 65), ("sphere", 64 * 31 + 2, 64 * 32), ("torus", 64 * 32, 64 * 32)]
        {
            let p = facing_out(kind);
            let q = of(&p);
            assert_eq!((q.p.len(), q.f.len()), (points, many), "{kind}");
            assert!(closed(&q), "{kind} is open");
            let [v, uv] = triangles(&q);
            assert_eq!((v.len() / 9, uv.len() / 6), (q.f.iter().map(|f| f.len() - 2).sum(), v.len() / 9), "{kind}");
            let (a, b) = (volume(&p.concat()), volume(&v));
            assert!(a > 0.0 && (a - b).abs() < 1e-9, "{kind}: {a} became {b}");
        }
    }
    #[test]
    fn lists_are_read_back_and_wrong_ones_are_not() {
        let mut q = of(&facing_out("box"));
        let a = q.pack(false);
        let (same, textured) = Faces::read(&a).unwrap();
        assert!(!textured && same.p == q.p && same.f == q.f && same.triangles() == 12);
        assert!(Faces::read(&q.pack(true)).unwrap().1);
        let bad = |i: usize, v: u32| {
            let mut a = a.clone();
            a[i] = v;
            Faces::read(&a).is_none()
        };
        assert!(bad(0, 7) && bad(0, u32::MAX) && bad(1, 0) && bad(1, u32::MAX) && bad(2, 1) && bad(2, 2));
        assert!(bad(3, f32::NAN.to_bits()), "a point without a place");
        assert!(bad(27, 2) && bad(27, u32::MAX), "the number of corners");
        assert!(bad(33, 8), "a point that is not there");
        assert!((0..a.len()).all(|n| Faces::read(&a[..n]).is_none()), "a list that is too short");
        // a mirror turns nothing inside out, and fit() gives the same box again
        q.p[0][0] *= 3.0;
        let size = volume(&triangles(&q)[0]);
        q.flip();
        assert!((volume(&triangles(&q)[0]) - size).abs() < 1e-9 && closed(&q));
        q.fit();
        let [lo, hi] = crate::bounds(q.p.iter());
        assert!(lo.iter().all(|v| (v + 1.0).abs() < 1e-9) && hi.iter().all(|v| (v - 1.0).abs() < 1e-9));
    }
    #[test]
    fn a_face_can_have_corners_that_go_in() {
        // a star, and a comb with points in the middle of its straight back
        let star: Vec<V3> = (0..10)
            .map(|i| {
                let (s, c) = (i as f64 * crate::PI / 5.0).sin_cos();
                let r = if i % 2 == 0 { 1.0 } else { 0.3 };
                [r * c, r * s, 0.0]
            })
            .collect();
        let comb = [[0.0, 0.0], [1.0, 0.0], [2.0, 0.0], [3.0, 0.0], [3.0, 2.0], [2.0, 2.0], [2.0, 1.0], [1.0, 1.0], [1.0, 2.0], [0.0, 2.0]].map(|[x, y]| [x, y, 0.0]);
        for (f, size) in [(&star[..], 5.0 * 0.3 * (crate::PI / 5.0).sin()), (&comb[..], 5.0)] {
            let t = divide(f);
            assert_eq!(t.len(), f.len() - 2);
            let each: Vec<f64> = t.iter().map(|[a, b, c]| cross(sub(f[*b], f[*a]), sub(f[*c], f[*a]))[2] / 2.0).collect();
            assert!(each.iter().all(|a| *a > 1e-9), "turned over or empty: {each:?}");
            assert!((each.iter().sum::<f64>() - size).abs() < 1e-9, "{each:?}");
        }
    }
    #[test]
    fn a_frame_gets_no_hole_and_folds_stay() {
        // a flat square with a square hole: 8 points, so it takes at least two faces
        let (mut p, ring) = (Vec::new(), [[-1.0, -1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, 1.0f64]]);
        for i in 0..4 {
            let ([a, b], [c, d]) = (ring[i], ring[(i + 1) % 4]);
            let q = [[a, b, 0.0], [c, d, 0.0], [c / 2.0, d / 2.0, 0.0], [a / 2.0, b / 2.0, 0.0]];
            p.extend([q[0], q[1], q[2], q[0], q[2], q[3]]);
        }
        let q = of(&p);
        assert_eq!(q.p.len(), 8);
        for f in &q.f {
            let mut k: Vec<usize> = f.iter().map(|c| c.0).collect();
            k.sort();
            k.dedup();
            assert_eq!(k.len(), f.len(), "a point is twice in one face");
        }
        let size: f64 = triangles(&q)[0].chunks_exact(9).map(|t| ((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])) / 2.0).sum();
        assert!((size - 3.0).abs() < 1e-9, "{size}");
        // a square that is bent a little along the line between two corners is still bent there
        let (a, b, c, d) = ([0.0, 0.0, 0.0], [1.0, 0.0, 0.1], [1.0, 1.0, 0.0], [0.0, 1.0, 0.1]);
        for t in [[a, b, c, a, c, d], [b, c, d, b, d, a]] {
            let q = of(&t);
            assert_eq!((q.p.len(), q.f.len()), (4, 1));
            let has = |p: V3| triangles(&q)[0].as_chunks::<3>().0.iter().filter(|q| **q == p).count();
            assert_eq!([has(t[0]), has(t[2]), has(t[1])], [2, 2, 1]);
        }
    }
    #[test]
    fn the_picture_stays_and_its_seams_too() {
        // two squares beside each other: one picture over both, one that repeats, and two that do not fit
        let square = |x: f64, u: f64| [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 0.0], [1.0, 1.0], [0.0, 1.0]].map(|[a, b]| [x + a, b, 0.0, u + a, b]);
        for (u, many) in [(1.0, 1), (0.0, 1), (0.5, 2)] {
            let q = faces(&[square(0.0, 0.0), square(1.0, u)].concat().concat());
            assert_eq!(q.f.len(), many, "{u}");
            let [v, uv] = triangles(&q);
            for (p, at) in v.chunks_exact(3).zip(uv.chunks_exact(2)) {
                let off = at[0] - p[0];
                assert!((at[1] - p[1]).abs() < 1e-9 && (off - off.round()).abs() < 1e-9 || u == 0.5, "{p:?} {at:?}");
            }
        }
    }
    #[test]
    fn chosen_edges_are_sharp_or_soft() {
        let mut q = of(&facing_out("box"));
        assert!(facing(&q).iter().all(Option::is_none) && facing(&q).len() == 36);
        // every edge soft: each corner looks straight out from the middle
        let all: Vec<[usize; 2]> = q.f.iter().flat_map(|f| (0..4).map(|k| [f[k].0, f[(k + 1) % 4].0])).filter(|[a, b]| a < b).collect();
        q.e = all.iter().map(|e| (*e, false)).collect();
        let v = triangles(&q)[0].clone();
        for (p, n) in v.as_chunks::<3>().0.iter().zip(facing(&q)) {
            assert!((dot(*p, n.unwrap()) / len(*p) - 1.0).abs() < 1e-9);
        }
        // and back from a list
        let a = q.pack(false);
        let (same, _) = Faces::read(&a).unwrap();
        assert!(a[2] == 2 && same.e == q.e && a == same.pack(false) && same.e.len() == 12);
        assert!((0..a.len()).all(|n| Faces::read(&a[..n]).is_none()), "a list that is too short");
        for (at, v) in [(a.len() - 1, 8), (a.len() - 2, 99), (2, 0), (2, 4)] {
            let mut a = a.clone();
            a[at] = v;
            assert!(Faces::read(&a).is_none());
        }
        // one soft edge: only the two faces beside it share the light, and only there
        q.e = [(all[0], false)].into();
        let n: Vec<V3> = facing(&q).into_iter().flatten().collect();
        assert!(n.iter().any(|n| n.iter().filter(|v| v.abs() > 0.7).count() == 2) && n.iter().all(|n| n.iter().filter(|v| v.abs() > 0.1).count() < 3));
        // sharp edges all around a part of a flat sheet do not change it, and a cylinder gets flat sides
        let mut q = of(&facing_out("cyl"));
        let up = |q: &Faces, a: usize, b: usize| q.p[a][0] == q.p[b][0] && q.p[a][2] == q.p[b][2];
        q.e = q.f.iter().flat_map(|f| (0..f.len()).map(|k| [f[k].0, f[(k + 1) % f.len()].0])).filter(|[a, b]| a < b && up(&q, *a, *b)).map(|e| (e, true)).collect();
        assert_eq!(q.e.len(), 64);
        let v = triangles(&q)[0].clone();
        for (t, n) in v.as_chunks::<9>().0.iter().zip(facing(&q).as_chunks::<3>().0) {
            let w = way(&t.as_chunks::<3>().0[..]);
            assert!(n.iter().all(|n| dot(n.unwrap(), w) > 0.99999));
        }
        // an edge that is not there any more is not kept
        q.e.insert([0, 1000], true);
        q.f.truncate(1);
        assert!(Faces::read(&q.pack(false)).is_some());
    }
}
