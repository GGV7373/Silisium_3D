//! Knife: cuts along a line that is drawn in the picture. See knifeNext() in edit.js
use crate::{
    V3,
    edit::{self, Solid, View},
    faces::{At, Faces},
    mix,
    tools::{key, sides},
};
use std::collections::{HashMap, HashSet};

// so many pixels from a point the cut goes through it
const SNAP: f64 = 4.0;

/// Where a cut goes through the border of a face
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
enum Spot {
    Point(usize),
    /// between these two, the lowest one first
    Side([usize; 2]),
}
/// Cuts the faces that the line from a to b goes all the way across, in pixels. Only those that can be seen, or with
/// `through` all of them. With a mirror it does the same on the other side. Gives the numbers of the new edges
pub fn knife(q: &mut Faces, view: &View, line: [[f64; 2]; 2], through: bool, mirror: Option<usize>) -> Vec<i32> {
    let mut new = HashSet::new();
    slice(q, view, line, through, &mut new);
    if let Some(axis) = mirror {
        slice(q, &view.across(axis), line, through, &mut new);
    }
    edit::edges(q).iter().enumerate().filter(|(_, [a, b])| new.contains(&key(*a, *b))).map(|(i, _)| i as i32).collect()
}
// `new` has the edges of the cuts so far
fn slice(q: &mut Faces, view: &View, [a, b]: [[f64; 2]; 2], through: bool, new: &mut HashSet<[usize; 2]>) {
    let d = [b[0] - a[0], b[1] - a[1]];
    let long = d[0].hypot(d[1]);
    if long < 1.0 {
        return;
    }
    let d = d.map(|v| v / long);
    // how many pixels each point is from the line, and how far along it. None behind the eye
    let spots: Vec<Option<[f64; 2]>> = q
        .p
        .iter()
        .map(|p| {
            let s = view.see(*p)?.0;
            let e = [s[0] - a[0], s[1] - a[1]];
            let off = e[1] * d[0] - e[0] * d[1];
            Some([if off.abs() < SNAP { 0.0 } else { off }, e[0] * d[0] + e[1] * d[1]])
        })
        .collect();
    let place = |s: Spot, p: &[V3]| match s {
        Spot::Point(k) => p[k],
        Spot::Side([a, b]) => mix(p[a], p[b], split(view, [p[a], p[b]], [spots[a].unwrap()[0], spots[b].unwrap()[0]])),
    };
    let front = edit::fronts(q, view);
    let solid = if through { None } else { Solid::new(q) };
    // the cuts in each face
    let mut cuts: Vec<(usize, [Spot; 2])> = Vec::new();
    for (i, f) in q.f.iter().enumerate() {
        if !through && !front[i] {
            continue;
        }
        let Some(s) = f.iter().map(|c| spots[c.0]).collect::<Option<Vec<[f64; 2]>>>() else { continue };
        let n = f.len();
        // where the line crosses the border, with how far along it that is
        let mut on: Vec<(f64, Spot)> = Vec::new();
        for k in 0..n {
            let l = (k + 1) % n;
            if s[k][0] == 0.0 {
                on.push((s[k][1], Spot::Point(f[k].0)));
            } else if s[k][0] * s[l][0] < 0.0 {
                let t = s[k][0] / (s[k][0] - s[l][0]);
                on.push((s[k][1] + (s[l][1] - s[k][1]) * t, Spot::Side(key(f[k].0, f[l].0))));
            }
        }
        on.sort_by(|a, b| a.0.total_cmp(&b.0));
        for w in on.windows(2) {
            let ([(from, x), (to, y)], ends) = ([w[0], w[1]], -SNAP * 2.0..=long + SNAP * 2.0);
            if x == y || !ends.contains(&from) || !ends.contains(&to) {
                continue;
            }
            // along a side there is nothing to cut
            if let (Spot::Point(x), Spot::Point(y)) = (x, y)
                && sides(f).any(|(a, b)| key(a.0, b.0) == key(x, y))
            {
                continue;
            }
            // between the two it must be inside the face, which can go in and out
            let mid = (from + to) / 2.0;
            let inside = (0..n).filter(|k| {
                let (u, v) = (s[*k], s[(k + 1) % n]);
                (u[0] > 0.0) != (v[0] > 0.0) && u[1] + (v[1] - u[1]) * u[0] / (u[0] - v[0]) > mid
            });
            // one from the side is a line, but with points on both sides of the cut there is no doubt
            let plain = on.len() == 2 && s.iter().any(|s| s[0] > 0.0) && s.iter().any(|s| s[0] < 0.0);
            if !plain && inside.count() % 2 == 0 {
                continue;
            }
            if solid.as_ref().is_some_and(|s| !s.open(mix(place(x, &q.p), place(y, &q.p), 0.5), view)) {
                continue;
            }
            cuts.push((i, [x, y]));
        }
    }
    // the sides that are cut get a point, in all the faces that have them
    let mut made: HashMap<[usize; 2], (usize, f64)> = HashMap::new();
    for spot in cuts.iter().flat_map(|c| c.1) {
        if let Spot::Side([a, b]) = spot
            && !made.contains_key(&[a, b])
        {
            let t = split(view, [q.p[a], q.p[b]], [spots[a].unwrap()[0], spots[b].unwrap()[0]]);
            made.insert([a, b], (q.p.len(), t));
            q.p.push(mix(q.p[a], q.p[b], t));
            if let Some(sharp) = q.e.remove(&[a, b]) {
                q.e.extend([(key(a, q.p.len() - 1), sharp), (key(b, q.p.len() - 1), sharp)]);
            }
            // a cut that goes across an earlier one
            if new.remove(&[a, b]) {
                new.extend([key(a, q.p.len() - 1), key(b, q.p.len() - 1)]);
            }
        }
    }
    for f in &mut q.f {
        if !sides(f).any(|(a, b)| made.contains_key(&key(a.0, b.0))) {
            continue;
        }
        f.c = sides(f)
            .flat_map(|(a, b)| {
                let on = made.get(&key(a.0, b.0)).map(|(n, t)| {
                    let t = if a.0 < b.0 { *t } else { 1.0 - t };
                    (*n, [0, 1].map(|m| a.1[m] + (b.1[m] - a.1[m]) * t))
                });
                [Some(a), on].into_iter().flatten()
            })
            .collect();
    }
    let number = |s: Spot| match s {
        Spot::Point(k) => k,
        Spot::Side(e) => made[&e].0,
    };
    // a face that is cut several times is in several parts after the first one
    let mut parts: HashMap<usize, Vec<usize>> = HashMap::new();
    for (i, ends) in cuts {
        let [x, y] = ends.map(number);
        for j in parts.entry(i).or_insert_with(|| vec![i]).clone() {
            let f = q.f[j].clone();
            let (Some(k), Some(l)) = (f.iter().position(|c| c.0 == x), f.iter().position(|c| c.0 == y)) else { continue };
            let (k, l) = (k.min(l), k.max(l));
            if l - k < 2 || l - k > f.len() - 2 {
                continue;
            }
            let inner: Vec<At> = f[k..=l].to_vec();
            let outer: Vec<At> = f[l..].iter().chain(&f[..=k]).copied().collect();
            q.f[j] = f.with(inner);
            parts.get_mut(&i).unwrap().push(q.f.len());
            q.f.push(f.with(outer));
            new.insert(key(x, y));
            break;
        }
    }
}
// How far from p to r a side meets the line, when they are so many pixels from it. What is far away is smaller there
fn split(view: &View, [p, r]: [V3; 2], [a, b]: [f64; 2]) -> f64 {
    let (a, b) = (a * view.depth(p), b * view.depth(r));
    a / (a - b)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{edit::Place, faces, tools, tools::measure};

    fn of(kind: &str) -> Faces {
        faces::faces(&crate::shapes::facing_out(kind).iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>())
    }
    fn place() -> Place {
        Place::read(&[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 2.0, 1.0, 3.0])
    }
    // from the front, where 1 in the world is 50 pixels and the middle is at 400, 300
    fn front() -> View {
        View::read(&[800.0, 600.0, 2.0, 0.0, 0.0, 0.0, 6.0], &place())
    }
    #[test]
    fn a_cut_from_the_front() {
        // the front is 200 x 100 pixels
        let line = [[350.0, 200.0], [350.0, 400.0]];
        for (through, faces, edges) in [(false, 7, 1), (true, 10, 4)] {
            let mut q = of("box");
            let new = knife(&mut q, &front(), line, through, None);
            assert_eq!((q.f.len(), new.len()), (faces, edges), "through: {through}");
            for i in &new {
                let e = edit::edges(&q)[*i as usize];
                assert!(e.iter().all(|k| (q.p[*k][0] + 0.5).abs() < 1e-9), "{:?}", e.map(|k| q.p[k]));
            }
            let (open, v) = measure(&q, &place());
            assert!(open == 0 && (v - 48.0).abs() < 1e-9);
        }
        // the same on the other side
        let mut q = of("box");
        assert_eq!(knife(&mut q, &front(), line, false, Some(0)).len(), 2);
        assert_eq!((q.f.len(), measure(&q, &place()).0), (8, 0));
        // not all the way across
        let mut q = of("box");
        assert!(knife(&mut q, &front(), [[350.0, 200.0], [350.0, 300.0]], false, None).is_empty());
        assert_eq!((q.f.len(), q.p.len()), (6, 8));
        // from corner to corner it needs no new points
        assert_eq!(knife(&mut q, &front(), [[301.0, 251.0], [499.0, 349.0]], false, None).len(), 1);
        assert_eq!((q.f.len(), q.p.len()), (7, 8));
        // and again there is nothing left to cut
        assert!(knife(&mut q, &front(), [[301.0, 251.0], [499.0, 349.0]], false, None).is_empty());
        // across the first cut
        assert_eq!(knife(&mut q, &front(), [[290.0, 300.0], [510.0, 300.0]], false, None).len(), 2);
        assert_eq!((q.f.len(), measure(&q, &place()).0), (9, 0));
    }
    #[test]
    fn a_crossed_mirror_and_marks() {
        // the two cuts meet in the middle
        let mut q = of("box");
        let all: Vec<i32> = (0..12).collect();
        tools::mark_edges(&mut q, &all, Some(true));
        for (i, f) in q.f.iter_mut().enumerate() {
            f.m = i as u8;
        }
        let at = place();
        let new = knife(&mut q, &front(), [[290.0, 260.0], [510.0, 340.0]], false, Some(0));
        let (open, v) = measure(&q, &at);
        assert!(open == 0 && (v - 48.0).abs() < 1e-9 && q.f.len() == 9, "{open} {v} {}", q.f.len());
        assert_eq!(new.len(), 4, "all four arms of the cross");
        assert_eq!(q.e.len(), 12 + 4, "the parts of a marked edge are marked");
        let m = q.f[6].m;
        assert!(q.f[6..].iter().all(|f| f.m == m) && q.f[m as usize].m == m);
    }
    #[test]
    fn a_face_that_goes_in_and_out() {
        // like an M, seen from the front, so the cut meets it twice
        let p = [[-1.0, -1.0], [-1.0, 1.0], [0.0, -0.5], [1.0, 1.0], [1.0, -1.0]];
        let mut q = Faces {
            p: p.map(|[x, y]| [x, y, 0.0]).to_vec(),
            f: vec![p.iter().enumerate().map(|(i, _)| (i, p[i])).collect()],
            ..Default::default()
        };
        let front = front();
        let new = knife(&mut q, &front, [[200.0, 290.0], [600.0, 290.0]], false, None);
        assert_eq!((new.len(), q.f.len(), q.p.len()), (2, 3, 9));
        // the picture follows
        assert!(q.f.iter().flatten().all(|c| (c.1[0] - q.p[c.0][0]).abs() < 1e-9 && (c.1[1] - q.p[c.0][1]).abs() < 1e-9));
    }
    #[test]
    fn the_cut_is_straight_in_the_3d_view() {
        let at = place();
        // from above and the side
        let d = |v: V3| crate::scale(v, 1.0 / crate::len(v));
        let f = d([0.5, -0.5, 1.0]);
        let r = d(crate::cut::cross([0.0, 1.0, 0.0], f));
        let u = crate::cut::cross(f, r);
        let e = crate::scale(f, -12.0);
        let mut a = vec![800.0, 600.0, 0.0];
        a.extend([e, f, r, u].concat());
        a.extend([0.66, 0.5]);
        let view = View::read(&a, &at);
        for through in [false, true] {
            let mut q = of("box");
            let old = q.p.len();
            let new = knife(&mut q, &view, [[20.0, 280.0], [780.0, 330.0]], through, None);
            assert!(new.len() >= 2 && measure(&q, &at).0 == 0);
            for p in &q.p[old..] {
                let s = view.see(*p).unwrap().0;
                assert!((s[1] - 280.0 - (s[0] - 20.0) * 50.0 / 760.0).abs() < 1e-6, "{s:?}");
            }
        }
    }
}
