//! Bevel: cuts the sharp edges of a model off, so they catch the light. See the button in edit.js
use crate::{
    V3, along,
    cut::cross,
    dot,
    edit::{self, Place},
    faces::{self, At, Face, Faces},
    len, mix, scale, sub,
    tools::{key, miter, picture, sides, those, tidy, world},
};
use std::collections::{BTreeMap, HashMap};

/// One corner of a face: the face, and which corner
type Corner = (usize, usize);

/// Where a point of a cut edge ends up: it goes this way for each 1 that the cut is wide
struct Slide {
    from: usize,
    way: V3,
}
/// The faces around a point, between two edges that are cut off
struct Sector {
    /// the faces, in the way they go around the point
    c: Vec<Corner>,
    /// the points that come instead of the old one, the same way around
    p: Vec<usize>,
    /// the other end of the cut edge after them. None at a hole
    next: Option<usize>,
}
struct Around {
    v: usize,
    sectors: Vec<Sector>,
    /// if the faces go all the way around the point
    closed: bool,
}

/// Cuts off the edges in `on`, `wide` in the world on each side, with `many` faces across. More of them make it round. It
/// stops before the faces beside them turn over. Gives the numbers of the new faces, and the old ones keep theirs. Edges
/// without a face on both sides are left as they are
pub fn bevel(q: &mut Faces, on: &[i32], at: &Place, wide: f64, many: usize) -> Vec<i32> {
    // the face to the left of each side, and nothing where several have the same one
    let mut left: HashMap<(usize, usize), Option<Corner>> = HashMap::new();
    for (i, f) in q.f.iter().enumerate() {
        for (k, (a, b)) in sides(f).enumerate() {
            left.entry((a.0, b.0)).and_modify(|c| *c = None).or_insert(Some((i, k)));
        }
    }
    let face = |a: usize, b: usize| left.get(&(a, b)).copied().flatten();
    let whole = |a: usize, b: usize| face(a, b).zip(face(b, a)).is_some_and(|(x, y)| x.0 != y.0);
    let all = edit::edges(q);
    let mut cut: Vec<[usize; 2]> = on.iter().filter_map(|i| all.get(*i as usize)).filter(|[a, b]| whole(*a, *b)).map(|[a, b]| key(*a, *b)).collect();
    cut.sort();
    cut.dedup();
    if cut.is_empty() || wide <= 0.0 || many == 0 {
        return Vec::new();
    }
    let is_cut = |a: usize, b: usize| cut.binary_search(&key(a, b)).is_ok();
    let place: Vec<V3> = q.p.iter().map(|p| at.world(*p)).collect();
    let ways: Vec<V3> = (0..q.f.len()).map(|i| faces::way(&world(q, i, at))).collect();
    let after = |(i, k): Corner| q.f[i][(k + 1) % q.f[i].len()].0;
    let before = |(i, k): Corner| q.f[i][(k + q.f[i].len() - 1) % q.f[i].len()].0;
    let along_edge = |v: usize, to: usize| unit(sub(place[to], place[v]));
    // from the edges into the face at a corner
    let inward = |c: Corner, leaving: bool| {
        let v = q.f[c.0][c.1].0;
        let d = if leaving { along_edge(v, after(c)) } else { scale(along_edge(v, before(c)), -1.0) };
        unit(cross(ways[c.0], d))
    };
    // how to go along the edge from v to `to`, to get 1 away from cut edges that go these ways
    let slide = |v: usize, to: usize, from: &[usize]| {
        let d = along_edge(v, to);
        let far = from.iter().map(|e| 1.0 / len(cross(d, along_edge(v, *e))).max(0.2)).sum::<f64>() / from.len() as f64;
        scale(d, far)
    };

    let mut corners: BTreeMap<usize, Vec<Corner>> = BTreeMap::new();
    for (i, f) in q.f.iter().enumerate() {
        for (k, c) in f.iter().enumerate() {
            corners.entry(c.0).or_default().push((i, k));
        }
    }
    let mut ends: Vec<usize> = cut.iter().flatten().copied().collect();
    ends.sort();
    ends.dedup();
    // the new points, after the old ones
    let old = q.p.len();
    let mut new: Vec<Slide> = Vec::new();
    let mut around: Vec<Around> = Vec::new();
    for v in ends {
        let mut left = corners[&v].clone();
        // the next face around the point, on the other side of the edge that comes in
        let next = |c: Corner| face(v, before(c)).filter(|_| face(before(c), v) == Some((c.0, (c.1 + q.f[c.0].len() - 1) % q.f[c.0].len())));
        while !left.is_empty() {
            // start at a hole if there is one, and else at an edge that is cut
            let follows = |c: &Corner| left.iter().any(|d| next(*d) == Some(*c));
            let start = left.iter().find(|c| !follows(c)).or_else(|| left.iter().find(|c| is_cut(v, after(**c)))).unwrap_or(&left[0]);
            let closed = follows(start);
            let mut ring = vec![*start];
            while let Some(c) = next(ring[ring.len() - 1]).filter(|c| !ring.contains(c)) {
                ring.push(c);
            }
            left.retain(|c| !ring.contains(c));
            if !ring.iter().any(|c| is_cut(v, after(*c)) || is_cut(v, before(*c))) {
                continue;
            }
            let mut add = |way: V3| {
                new.push(Slide { from: v, way });
                old + new.len() - 1
            };
            let mut sectors = Vec::new();
            for c in ring.chunk_by(|c, _| !is_cut(v, before(*c))) {
                let (first, last) = (c[0], c[c.len() - 1]);
                let (a, b) = (after(first), before(last));
                let (cut_a, cut_b) = (is_cut(v, a), is_cut(v, b));
                let p = match (c.len(), cut_a, cut_b) {
                    (1, true, true) => vec![add(miter(&[inward(first, true), inward(last, false)], 0.05))],
                    (1, true, false) => vec![add(slide(v, b, &[a]))],
                    (1, false, _) => vec![add(slide(v, a, &[b]))],
                    (2, true, true) => vec![add(slide(v, before(first), &[a, b]))],
                    _ => {
                        let mut p = Vec::new();
                        if cut_a {
                            p.push(add(slide(v, before(first), &[a])));
                        }
                        if !(cut_a && cut_b && c.len() == 3) {
                            p.push(v);
                        }
                        if cut_b {
                            p.push(add(slide(v, after(last), &[b])));
                        }
                        p
                    }
                };
                sectors.push(Sector { c: c.to_vec(), p, next: cut_b.then_some(b) });
            }
            around.push(Around { v, sectors, closed });
        }
    }
    // what comes instead of each corner, in the way the face goes
    let mut instead: HashMap<Corner, Vec<usize>> = HashMap::new();
    for s in around.iter().flat_map(|a| &a.sectors) {
        let (n, m) = (s.c.len(), s.p.len());
        for (j, c) in s.c.iter().enumerate() {
            let cut_a = is_cut(q.f[c.0][c.1].0, after(s.c[0]));
            instead.insert(
                *c,
                match () {
                    _ if m == 1 => vec![s.p[0]],
                    _ if j == 0 && cut_a => vec![s.p[0]],
                    _ if j == n - 1 && s.next.is_some() => vec![s.p[m - 1]],
                    // this one has the cut edge's neighbors on one side or on both
                    _ => {
                        let from = if j == 1 && cut_a { 0 } else { cut_a as usize };
                        let to = if j + 2 == n && s.next.is_some() { m } else { m - s.next.is_some() as usize };
                        s.p[from..to].iter().rev().copied().collect()
                    }
                },
            );
        }
    }
    // no side may get shorter than nothing
    let far = |k: usize| k.checked_sub(old).map_or([0.0; 3], |k| new[k].way);
    let mut most = f64::INFINITY;
    for (i, f) in q.f.iter().enumerate() {
        for k in 0..f.len() {
            let l = (k + 1) % f.len();
            let (Some(a), Some(b)) = (ends_at(&instead, (i, k), f).1, ends_at(&instead, (i, l), f).0) else { continue };
            let e = sub(place[f[l].0], place[f[k].0]);
            let less = dot(sub(far(a), far(b)), e);
            if less > 1e-12 {
                most = most.min(dot(e, e) / less);
            }
        }
    }
    let wide = wide.min(most * 0.98);
    let mut p = place.clone();
    p.extend(new.iter().map(|s| along(place[s.from], s.way, wide)));

    // the points across each cut edge at both its ends, by that end and the other one, the way they go around the point
    let mut across: HashMap<(usize, usize), Vec<usize>> = HashMap::new();
    for a in &around {
        let n = a.sectors.len();
        let total: usize = a.sectors.iter().map(|s| s.p.len()).sum();
        for (j, s) in a.sectors.iter().enumerate() {
            let Some(to) = s.next else { continue };
            let (from, end) = (s.p[s.p.len() - 1], a.sectors[(j + 1) % n].p[0]);
            // one edge that only turns at the point has the same points on both sides of it
            let shared = a.closed && n == 2 && total == 2;
            if shared && j == 1 {
                let mut row = across[&(a.v, a.sectors[0].next.unwrap())].clone();
                row.reverse();
                across.insert((a.v, to), row);
                continue;
            }
            let d = along_edge(a.v, to);
            let on_edge = (dot(sub(p[from], place[a.v]), d) + dot(sub(p[end], place[a.v]), d)) / 2.0;
            let top = if shared { place[a.v] } else { along(place[a.v], d, on_edge) };
            let mut row = vec![from];
            for m in 1..many {
                row.push(if from == end {
                    from
                } else {
                    p.push(round(p[from], top, p[end], m as f64 / many as f64));
                    p.len() - 1
                });
            }
            row.push(end);
            across.insert((a.v, to), row);
        }
    }
    // an edge that is cut at only one end of it has the curve in the face there
    for a in &around {
        if let (true, [s]) = (a.closed, &a.sectors[..])
            && let (3, Some(to)) = (s.c.len(), s.next)
        {
            instead.insert(s.c[1], across[&(a.v, to)].clone());
        }
    }

    let was = q.clone();
    let maps: HashMap<usize, _> = {
        let mut on: Vec<i32> = instead.keys().map(|c| c.0 as i32).collect();
        on.sort();
        those(q, &on).into_iter().map(|i| (i, picture(q, i, at))).collect()
    };
    // the corner k of face i, moved to point n
    let moved = |(i, k): Corner, n: usize| -> At { (n, maps[&i](was.f[i][k], p[n])) };
    let mut marks: BTreeMap<[usize; 2], bool> = BTreeMap::new();
    for i in 0..was.f.len() {
        let f = &was.f[i];
        for k in 0..f.len() {
            let l = (k + 1) % f.len();
            if let (Some(sharp), false) = (was.e.get(&key(f[k].0, f[l].0)), is_cut(f[k].0, f[l].0)) {
                let (Some(a), Some(b)) = (ends_at(&instead, (i, k), f).1, ends_at(&instead, (i, l), f).0) else { continue };
                marks.insert(key(a, b), *sharp);
            }
        }
        if (0..f.len()).any(|k| instead.contains_key(&(i, k))) {
            q.f[i].c = (0..f.len()).flat_map(|k| instead.get(&(i, k)).map_or(vec![f[k]], |a| a.iter().map(|n| moved((i, k), *n)).collect())).collect();
        }
    }
    q.e = marks;
    let first = q.f.len();
    let mut add = |mut f: Vec<At>, m: u8| {
        f.dedup_by_key(|c| c.0);
        if f.len() > 1 && f[0].0 == f[f.len() - 1].0 {
            f.pop();
        }
        if f.len() > 2 {
            q.f.push(Face { c: f, m });
        }
    };
    for [a, b] in &cut {
        let (Some(x), Some(y)) = (face(*a, *b), face(*b, *a)) else { continue };
        let (at_a, at_b) = (&across[&(*a, *b)], &across[&(*b, *a)]);
        let next = |(i, k): Corner| (i, (k + 1) % was.f[i].len());
        for m in 0..many {
            // at b it goes from the left face to the other one, and at a the other way
            let [v, v2, u2, u] = [at_b[m], at_b[m + 1], at_a[many - m - 1], at_a[many - m]];
            // the picture goes on from the nearest of the two faces
            let (i, from_a, from_b) = if m * 2 < many { (x.0, x, next(x)) } else { (y.0, next(y), y) };
            add(vec![moved(from_b, v), moved(from_a, u), moved(from_a, u2), moved(from_b, v2)], was.f[i].m);
        }
    }
    // what is open at the points where several edges meet
    for a in &around {
        let total: usize = a.sectors.iter().map(|s| s.p.len()).sum();
        if total < 3 && !(a.closed && a.sectors.len() > 2) || a.closed && a.sectors.len() == 1 && a.sectors[0].c.len() == 3 {
            continue;
        }
        let mut ring = Vec::new();
        for s in &a.sectors {
            ring.extend(&s.p);
            if let Some(to) = s.next {
                let row = &across[&(a.v, to)];
                ring.extend(&row[1..many]);
            }
        }
        let c = a.sectors[0].c[0];
        let m = was.f[c.0].m;
        let round = if many > 1 && a.closed && a.sectors.len() > 2 && total == a.sectors.len() { ball(&ring, &mut p, many.div_ceil(2)) } else { None };
        // where the old point is still there, each part of the ring starts and ends at it
        let start = ring.iter().position(|k| *k == a.v).unwrap_or(0);
        ring.rotate_left(start);
        let parts = || ring.chunk_by(|_, k| *k != a.v).map(<[usize]>::to_vec).collect();
        for f in round.unwrap_or_else(parts) {
            // not with moved(), which has no place for these points yet
            add(f.into_iter().map(|n| (n, maps[&c.0](was.f[c.0][c.1], p[n]))).collect(), m);
        }
    }
    q.p.extend(p[old..].iter().map(|p| at.model(*p)));
    tidy(q);
    (first as i32..q.f.len() as i32).collect()
}
// the first and the last point at a corner
fn ends_at(instead: &HashMap<Corner, Vec<usize>>, c: Corner, f: &Face) -> (Option<usize>, Option<usize>) {
    instead.get(&c).map_or((Some(f[c.1].0), Some(f[c.1].0)), |a| (a.first().copied(), a.last().copied()))
}
fn unit(v: V3) -> V3 {
    let l = len(v);
    if l > 0.0 { scale(v, 1.0 / l) } else { v }
}
/// A place on the curve from a to b that is a part of a circle, where the lines along its ends meet in `top`
fn round(a: V3, top: V3, b: V3, t: f64) -> V3 {
    let (x, y) = (unit(sub(a, top)), unit(sub(b, top)));
    let w = ((1.0 - dot(x, y)) / 2.0).max(0.0).sqrt();
    let k = [(1.0 - t) * (1.0 - t), 2.0 * t * (1.0 - t) * w, t * t];
    let all = k[0] + k[1] + k[2];
    [0, 1, 2].map(|i| (a[i] * k[0] + top[i] * k[1] + b[i] * k[2]) / all)
}
/// Faces inside a ring of points that is nearly on a ball, in `steps` rings. None if it is not
fn ball(ring: &[usize], p: &mut Vec<V3>, steps: usize) -> Option<Vec<Vec<usize>>> {
    let all: Vec<V3> = ring.iter().map(|i| p[*i]).collect();
    let mid = scale(all.iter().fold([0.0; 3], |s, v| along(s, *v, 1.0)), 1.0 / all.len() as f64);
    let size = all.iter().map(|v| len(sub(*v, mid))).fold(0.0, f64::max);
    // The middle c of the ball is where |v - mid|² = 2 (v - mid)·c + k for all of them, as near as it can be: 4 equations
    let mut m = [[0.0; 5]; 4];
    for v in &all {
        let d = scale(sub(*v, mid), 1.0 / size);
        let row = [2.0 * d[0], 2.0 * d[1], 2.0 * d[2], 1.0, dot(d, d)];
        for i in 0..4 {
            for j in 0..5 {
                m[i][j] += row[i] * row[j];
            }
        }
    }
    for i in 0..4 {
        let best = (i..4).max_by(|a, b| m[*a][i].abs().total_cmp(&m[*b][i].abs())).unwrap();
        m.swap(i, best);
        if m[i][i].abs() < 1e-6 {
            return None; // flat
        }
        let top = m[i];
        for (_, row) in m.iter_mut().enumerate().filter(|(j, _)| *j != i) {
            let k = row[i] / top[i];
            row.iter_mut().zip(top).for_each(|(a, b)| *a -= b * k);
        }
    }
    let c = along(mid, [0, 1, 2].map(|i| m[i][4] / m[i][i]), size);
    let far: Vec<f64> = all.iter().map(|v| len(sub(*v, c))).collect();
    let mean = far.iter().sum::<f64>() / far.len() as f64;
    let ways: Vec<V3> = all.iter().map(|v| unit(sub(*v, c))).collect();
    let up = unit(ways.iter().fold([0.0; 3], |s, v| along(s, *v, 1.0)));
    if ways.iter().any(|w| dot(*w, up) < 0.2) || far.iter().any(|f| (f / mean - 1.0).abs() > 0.3) {
        return None;
    }
    let n = ring.len();
    let mut rows = vec![ring.to_vec()];
    for s in 1..steps {
        let t = s as f64 / steps as f64;
        rows.push((0..n).map(|i| p.len() + i).collect());
        p.extend((0..n).map(|i| along(c, unit(mix(ways[i], up, t)), far[i] + (mean - far[i]) * t)));
    }
    let top = p.len();
    p.push(along(c, up, mean));
    let mut out = Vec::new();
    for w in rows.windows(2) {
        out.extend((0..n).map(|i| vec![w[0][i], w[0][(i + 1) % n], w[1][(i + 1) % n], w[1][i]]));
    }
    let last = &rows[rows.len() - 1];
    out.extend((0..n).map(|i| vec![last[i], last[(i + 1) % n], top]));
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::{self, measure};

    fn of(kind: &str) -> Faces {
        faces::faces(&crate::shapes::facing_out(kind).iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>())
    }
    // turned, and 4 x 2 x 6 if it is a box
    fn place() -> Place {
        let mut a = vec![5.0, 3.0, -2.0];
        a.extend(crate::rot_of(30.0, 20.0, 10.0));
        a.extend([2.0, 1.0, 3.0]);
        Place::read(&a)
    }
    // those with both ends where `ok` says
    fn some(q: &Faces, ok: impl Fn(V3) -> bool) -> Vec<i32> {
        edit::edges(q).iter().enumerate().filter(|(_, e)| e.iter().all(|k| ok(q.p[*k]))).map(|(i, _)| i as i32).collect()
    }
    fn volume(q: &Faces, at: &Place, name: &str) -> f64 {
        let (open, v) = measure(q, at);
        assert_eq!(open, 0, "{name} is closed");
        assert!(Faces::read(&q.pack(false)).is_some(), "{name}");
        for i in 0..q.f.len() {
            let mut c: Vec<usize> = q.f[i].iter().map(|c| c.0).collect();
            c.sort();
            c.dedup();
            assert_eq!(c.len(), q.f[i].len(), "{name}: a face has a point twice");
        }
        v
    }
    #[test]
    fn edges_of_a_box_are_cut_off() {
        let at = place();
        let w = 0.2;
        // one edge that is 6 long
        let one = |p: V3| p[0] == 1.0 && p[1] == 1.0;
        let mut q = of("box");
        let on = some(&q, one);
        assert_eq!(on.len(), 1);
        let new = bevel(&mut q, &on, &at, w, 1);
        assert_eq!((new, q.f.len(), q.p.len()), (vec![6], 7, 10));
        assert!((volume(&q, &at, "one edge") - (48.0 - 6.0 * w * w / 2.0)).abs() < 1e-6);
        // round: a quarter of a circle is left
        let mut q = of("box");
        bevel(&mut q, &on, &at, w, 12);
        let round = 48.0 - 6.0 * w * w * (1.0 - std::f64::consts::PI / 4.0);
        assert!((volume(&q, &at, "a round edge") - round).abs() < 2e-3);
        // around the top: each corner takes away less than the two edges would by themselves
        let mut q = of("box");
        let on = some(&q, |p| p[1] == 1.0);
        bevel(&mut q, &on, &at, w, 1);
        assert_eq!(q.f.len(), 10);
        let v = volume(&q, &at, "the top");
        let top = (4.0 - 2.0 * w) * (6.0 - 2.0 * w);
        let want = 24.0 * (2.0 - w) + w / 3.0 * (24.0 + top + 4.0 * (4.0 - w) * (6.0 - w)) / 2.0;
        assert!((v - want).abs() < 1e-6, "{v} {want}");
        // all of it. The corners are triangles
        let mut q = of("box");
        let all: Vec<i32> = (0..12).collect();
        assert_eq!(bevel(&mut q, &all, &at, w, 1).len(), 12 + 8);
        assert_eq!((q.p.len(), q.f.iter().filter(|f| f.len() == 3).count()), (24, 8));
        volume(&q, &at, "all edges");
        // and parts of a ball when it is round
        let mut q = of("box");
        bevel(&mut q, &all, &at, w, 8);
        let (a, b, c) = (4.0 - 2.0 * w, 2.0 - 2.0 * w, 6.0 - 2.0 * w);
        let pi = std::f64::consts::PI;
        let want = a * b * c + 2.0 * w * (a * b + b * c + c * a) + pi * w * w * (a + b + c) + 4.0 / 3.0 * pi * w * w * w;
        let v = volume(&q, &at, "all edges, round");
        assert!((v - want).abs() < 0.02 && v < want, "{v} {want}");
        for p in &q.p {
            assert!(p.iter().all(|v| v.abs() <= 1.0 + 1e-9));
        }
    }
    #[test]
    fn every_kind_of_corner_stays_closed() {
        let at = place();
        for kind in ["box", "pyr", "octa", "cyl", "cone", "sphere"] {
            let n = edit::edges(&of(kind)).len() as i32;
            if of(kind).f.len() > 2000 {
                continue;
            }
            let before = measure(&of(kind), &at);
            if before.0 > 0 {
                continue;
            }
            let lists: Vec<Vec<i32>> = vec![(0..n).collect(), vec![0], vec![1, 2], (0..n).step_by(2).collect(), (0..n).step_by(3).collect(), (0..n / 2).collect()];
            for (i, on) in lists.iter().enumerate() {
                for many in [1, 2, 3, 6] {
                    let mut q = of(kind);
                    assert!(!bevel(&mut q, on, &at, 0.05, many).is_empty());
                    let v = volume(&q, &at, &format!("{kind} {i} with {many}"));
                    assert!(v > before.1 * 0.5 && v < before.1 + 1e-2, "{kind} {i}: {v} of {}", before.1);
                }
                // far too wide
                let mut q = of(kind);
                bevel(&mut q, on, &at, 50.0, 2);
                let v = volume(&q, &at, kind);
                assert!(v > 0.0, "{kind} {i}: {v}");
            }
        }
    }
    #[test]
    fn a_divided_box_and_an_open_one() {
        let at = place();
        let mut whole = of("box");
        tools::divide(&mut whole, &[], false);
        let all: Vec<i32> = (0..whole.f.len() as i32).collect();
        tools::divide(&mut whole, &all, false);
        // along one old edge, halfway, across the flat top, and around the top
        let n = |q: &Faces, ok: &dyn Fn(V3) -> bool| some(q, ok);
        let cases: Vec<(&str, Vec<i32>)> = vec![
            ("an edge", n(&whole, &|p| p[0] == 1.0 && p[1] == 1.0)),
            ("half an edge", n(&whole, &|p| p[0] == 1.0 && p[1] == 1.0 && p[2] >= 0.0)),
            ("a flat row", n(&whole, &|p| p[0] == 0.0 && p[1] == 1.0)),
            ("the top", n(&whole, &|p| p[1] == 1.0)),
            ("everything", (0..edit::edges(&whole).len() as i32).collect()),
        ];
        for (name, on) in cases {
            for many in [1, 4] {
                let mut q = whole.clone();
                bevel(&mut q, &on, &at, 0.1, many);
                let v = volume(&q, &at, name);
                assert!(v > 47.0 && v <= 48.0 + 1e-6, "{name}: {v}");
            }
        }
        // without its lid: the edges up to the hole are cut, and the ones around it are not
        let mut q = of("box");
        let lid = q.f.iter().position(|f| f.iter().all(|c| q.p[c.0][1] == 1.0)).unwrap() as i32;
        tools::delete(&mut q, edit::Kind::Face, &[lid]);
        let rim = some(&q, |p| p[1] == 1.0);
        assert!(bevel(&mut q.clone(), &rim, &at, 0.1, 1).is_empty());
        for many in [1, 3] {
            let mut q = q.clone();
            let all: Vec<i32> = (0..12).collect();
            bevel(&mut q, &all, &at, 0.1, many);
            let hole = tools::fill(&mut q, &[]);
            assert_eq!(hole.len(), 1);
            volume(&q, &at, "open");
        }
    }
    #[test]
    fn the_picture_marks_and_surfaces_come_along() {
        let at = place();
        let mut q = of("box");
        for i in 0..q.f.len() {
            q.f[i].m = i as u8;
            for k in 0..q.f[i].len() {
                let p = q.p[q.f[i][k].0];
                q.f[i][k].1 = [p[0] * 3.0 + p[1], p[2] - p[1]];
            }
        }
        let on = some(&q, |p| p[0] == 1.0 && p[1] == 1.0);
        let other = some(&q, |p| p[0] == -1.0 && p[1] == 1.0);
        let end = some(&q, |p| p[2] == 1.0 && p[1] == 1.0);
        tools::mark_edges(&mut q, &[other[0], end[0]], Some(true));
        let old = q.clone();
        let new = bevel(&mut q, &on, &at, 0.2, 1);
        assert_eq!(q.e.len(), 2, "both marks are still there");
        for f in &q.f[..6] {
            for c in f {
                let p = q.p[c.0];
                assert!((c.1[0] - p[0] * 3.0 - p[1]).abs() < 1e-9 && (c.1[1] - p[2] + p[1]).abs() < 1e-9);
            }
        }
        let m = q.f[new[0] as usize].m;
        assert!(old.f[m as usize].iter().filter(|c| old.p[c.0][0] == 1.0 && old.p[c.0][1] == 1.0).count() == 2, "from a face beside it");
        assert!((0..6).all(|i| q.f[i].m == i as u8));
    }
}
