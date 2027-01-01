//! Sculpting with a brush, as on the terrain. See sculptStart() in edit.js
use crate::{
    V3, along,
    cut::cross,
    dot,
    edit::{self, Kind, Place},
    faces::{self, Faces},
    len, mix, scale, sub,
    tools::{key, sides, world},
};
use std::collections::HashMap;

/// A brush at a place on the model
pub struct Brush {
    pub to: V3,
    /// how far it reaches, in the world
    pub size: f64,
    /// Up by this much in the world, or down if it is less than 0. For a smooth brush how much it does, from 0 to 1
    pub force: f64,
    pub smooth: bool,
    /// 0, 1 or 2 for the directions of the model, where the other side does the same
    pub mirror: Option<usize>,
}
/// Moves the points near the brush, and tells how many there were
pub fn sculpt(q: &mut Faces, at: &Place, b: &Brush) -> usize {
    let place: Vec<V3> = q.p.iter().map(|p| at.world(*p)).collect();
    let to = at.world(b.to);
    // most in the middle, and nothing at the edge
    let much: Vec<f64> = place
        .iter()
        .map(|p| {
            let d = len(sub(*p, to)) / b.size;
            if d < 1.0 { (1.0 - d * d).powi(2) } else { 0.0 }
        })
        .collect();
    let near = much.iter().filter(|m| **m > 0.0).count();
    if near == 0 {
        return 0;
    }
    let mut new: Vec<Option<V3>> = vec![None; place.len()];
    if b.smooth {
        // between its neighbors. Around a hole only those that are there too, or the hole would grow
        let mut uses: HashMap<[usize; 2], usize> = HashMap::new();
        for (a, b) in q.f.iter().flat_map(|f| sides(f)) {
            *uses.entry(key(a.0, b.0)).or_default() += 1;
        }
        let mut sums = vec![([0.0; 3], 0.0, false); place.len()];
        let mut add = |k: usize, p: V3, open: bool| {
            let s = &mut sums[k];
            if open && !s.2 {
                *s = ([0.0; 3], 0.0, true);
            }
            if open == s.2 {
                s.0 = along(s.0, p, 1.0);
                s.1 += 1.0;
            }
        };
        for ([a, c], n) in uses.iter() {
            add(*a, place[*c], *n == 1);
            add(*c, place[*a], *n == 1);
        }
        for (k, (sum, n, _)) in sums.into_iter().enumerate().filter(|(k, s)| much[*k] > 0.0 && s.1 > 0.0) {
            new[k] = Some(mix(place[k], scale(sum, 1.0 / n), (much[k] * b.force).min(1.0)));
        }
    } else {
        // which way each point looks: the large faces around it count more
        let mut ways = vec![[0.0; 3]; place.len()];
        for (i, f) in q.f.iter().enumerate().filter(|(_, f)| f.iter().any(|c| much[c.0] > 0.0)) {
            let p = world(q, i, at);
            let size = faces::divide(&p).iter().map(|t| len(cross(sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]])))).sum::<f64>();
            let n = scale(faces::way(&p), size);
            f.iter().for_each(|c| ways[c.0] = along(ways[c.0], n, 1.0));
        }
        let ways: Vec<V3> = ways.into_iter().map(unit).collect();
        // all of it goes the same way, or the points would spread or meet. First by those in the middle of the brush
        let first = place.iter().enumerate().filter(|(k, _)| much[*k] > 0.0).max_by(|a, b| much[a.0].total_cmp(&much[b.0])).unwrap().0;
        let front = |k: usize| dot(ways[k], ways[first]) > 0.0;
        let way = unit((0..place.len()).filter(|k| much[*k] > 0.0 && front(*k)).fold([0.0; 3], |s, k| along(s, ways[k], much[k])));
        // what looks the other way is the back of something thin
        for k in (0..place.len()).filter(|k| much[*k] > 0.0 && front(*k)) {
            new[k] = Some(along(place[k], way, much[k] * b.force));
        }
    }
    let moved: Vec<V3> = new.iter().zip(&q.p).map(|(n, p)| n.map_or([0.0; 3], |n| sub(at.model(n), *p))).collect();
    let Some(axis) = b.mirror else {
        q.p.iter_mut().zip(moved).for_each(|(p, d)| *p = along(*p, d, 1.0));
        return near;
    };
    let twin = edit::twins(&q.p, axis);
    let was = q.p.clone();
    for (k, p) in q.p.iter_mut().enumerate() {
        let mut d = moved[k];
        if twin[k] == Some(k) {
            // the middle stays in the middle
            d[axis] = 0.0;
        } else if let Some(t) = twin[k] {
            let mut e = moved[t];
            e[axis] = -e[axis];
            if dot(e, e) > dot(d, d) {
                d = e;
            }
        }
        *p = along(was[k], d, 1.0);
        // the sides never go through each other
        let side = was[k][axis];
        if twin[k].is_some_and(|t| t != k) && p[axis] * side.signum() < 5e-4 {
            p[axis] = side.signum() * side.abs().min(5e-4);
        }
    }
    near
}
fn unit(v: V3) -> V3 {
    let l = len(v);
    if l > 0.0 { scale(v, 1.0 / l) } else { v }
}
/// The place on the model under a pixel, or None beside it
pub fn touch(q: &Faces, view: &edit::View, at: [f64; 2]) -> Option<V3> {
    edit::pick_at(q, view, Kind::Face, &[], at, 0.0, false).map(|f| f.1)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools;

    fn sheet() -> Faces {
        let corners = crate::shapes::facing_out("box").iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>();
        let mut q = faces::faces(&corners);
        for _ in 0..4 {
            let all: Vec<i32> = (0..q.f.len() as i32).collect();
            tools::divide(&mut q, &all, false);
        }
        q
    }
    fn place() -> Place {
        Place::read(&[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 2.0, 0.1, 2.0])
    }
    #[test]
    fn up_down_and_smooth() {
        let at = place();
        let brush = |force: f64, smooth: bool, mirror| Brush { to: [0.5, 1.0, 0.25], size: 0.6, force, smooth, mirror };
        let find = |q: &Faces, p: V3| q.p.iter().position(|v| len(sub(*v, p)) < 1e-9).unwrap();
        let old = sheet();
        let (mid, under, other) = (find(&old, [0.5, 1.0, 0.25]), find(&old, [0.5, -1.0, 0.25]), find(&old, [-0.5, 1.0, 0.25]));
        let mut q = old.clone();
        assert!(sculpt(&mut q, &at, &brush(0.3, false, None)) > 20);
        assert!((at.world(q.p[mid])[1] - 0.4).abs() < 1e-9, "{:?}", q.p[mid]);
        // the other side of the thin plate is as it was, and so is what is far away
        assert!(q.p[under] == old.p[under] && q.p[other] == old.p[other]);
        // softer again
        let up = q.clone();
        sculpt(&mut q, &at, &brush(1.0, true, None));
        assert!(q.p[mid][1] < up.p[mid][1] && q.p[mid][1] > 1.0);
        // down, on both sides
        let mut q = old.clone();
        sculpt(&mut q, &at, &brush(-0.05, false, Some(0)));
        assert!((at.world(q.p[mid])[1] - 0.05).abs() < 1e-9);
        assert!((q.p[mid][1] - q.p[other][1]).abs() < 1e-12);
        // nothing there
        assert_eq!(sculpt(&mut old.clone(), &at, &Brush { to: [0.0, 50.0, 0.0], ..brush(1.0, false, None) }), 0);
    }
    #[test]
    fn the_middle_stays_in_a_mirror() {
        let at = place();
        let mut q = sheet();
        let b = Brush { to: [1.0, 1.0, 0.0], size: 0.9, force: 0.4, smooth: false, mirror: Some(0) };
        for to in [[1.0, 1.0, 0.0], [0.1, 1.0, 0.0], [-0.05, 1.0, 0.5]] {
            sculpt(&mut q, &at, &Brush { to, ..b });
        }
        let all: Vec<i32> = (0..q.p.len() as i32).collect();
        assert_eq!(edit::twins_of(&q, Kind::Point, &all, 0).len(), q.p.len());
        assert!(q.p.iter().flatten().all(|v| v.is_finite()));
    }
    #[test]
    fn what_is_under_the_pointer() {
        // from above: 1 in the world is 50 pixels
        let view = edit::View::read(&[800.0, 600.0, 1.0, 0.0, 0.0, 0.0, 6.0], &place());
        let p = touch(&sheet(), &view, [430.0, 300.0]).unwrap();
        assert!(len(sub(p, [0.3, 1.0, 0.0])) < 1e-9, "{p:?}");
        assert!(touch(&sheet(), &view, [700.0, 300.0]).is_none());
    }
}
