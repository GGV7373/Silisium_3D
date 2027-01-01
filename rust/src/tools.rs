//! Tools that give a model more faces, see the buttons in edit.js
use crate::{
    V3, dot,
    edit::Place,
    faces::{self, Faces},
    len, scale,
};
use std::collections::{HashMap, HashSet};

/// Pulls the faces in `on` out by `far` in the world, or in if that is less than 0. They keep their numbers, and the new
/// sides come last. Faces beside each other stay together, unless `each` is for itself
pub fn extrude(q: &mut Faces, on: &[i32], at: &Place, far: f64, each: bool) {
    let mut on: Vec<usize> = on.iter().map(|i| *i as usize).filter(|i| *i < q.f.len()).collect();
    on.sort();
    on.dedup();
    if each {
        on.iter().for_each(|i| pull(q, &[*i], at, far));
    } else {
        pull(q, &on, at, far);
    }
}
fn pull(q: &mut Faces, on: &[usize], at: &Place, far: f64) {
    let sides = |f: &[faces::At]| (0..f.len()).map(|k| (f[k], f[(k + 1) % f.len()])).collect::<Vec<_>>();
    let all: Vec<_> = on.iter().flat_map(|i| sides(&q.f[*i])).collect();
    let known: HashSet<[usize; 2]> = all.iter().map(|(a, b)| [a.0, b.0]).collect();
    // the sides that no other of these faces has
    let border: Vec<_> = all.into_iter().filter(|(a, b)| !known.contains(&[b.0, a.0])).collect();
    // which ways the faces around each point look. Two that look the same way count once, or they would pull more
    let mut ways: HashMap<usize, Vec<V3>> = HashMap::new();
    for i in on {
        let p: Vec<V3> = q.f[*i].iter().map(|c| at.world(q.p[c.0])).collect();
        let n = faces::way(&p);
        for c in &q.f[*i] {
            let a = ways.entry(c.0).or_default();
            if a.iter().all(|m| dot(*m, n) < 0.9999) {
                a.push(n);
            }
        }
    }
    let to = |k: usize| {
        let a = &ways[&k];
        let sum = a.iter().fold([0.0; 3], |s, n| crate::along(s, *n, 1.0));
        let l = len(sum);
        // opposite ways, so there is no way out
        if l < 1e-9 {
            return q.p[k];
        }
        let n = scale(sum, 1.0 / l);
        // further at a corner, so that each face moves as far as it should, but not without end at a sharp one
        let least = a.iter().map(|m| dot(*m, n)).fold(1.0, f64::min).max(0.3);
        at.model(crate::along(at.world(q.p[k]), n, far / least))
    };
    let mut moved: Vec<(usize, V3)> = ways.keys().map(|k| (*k, to(*k))).collect();
    // the order in a HashMap is different each time
    moved.sort_by_key(|m| m.0);
    // points on the border stay and get a twin, and the ones inside go along
    let edge: HashSet<usize> = border.iter().flat_map(|(a, b)| [a.0, b.0]).collect();
    let mut twin = HashMap::new();
    for (k, p) in moved {
        if edge.contains(&k) {
            twin.insert(k, q.p.len());
            q.p.push(p);
        } else {
            q.p[k] = p;
        }
    }
    for i in on {
        for c in &mut q.f[*i] {
            c.0 = *twin.get(&c.0).unwrap_or(&c.0);
        }
    }
    q.f.extend(border.into_iter().map(|(a, b)| vec![a, b, (twin[&b.0], b.1), (twin[&a.0], a.1)]));
}

/// For the tests: how far the closed model is from being closed, and its volume
#[cfg(test)]
pub fn measure(q: &Faces, at: &Place) -> (usize, f64) {
    let mut n: HashMap<[usize; 2], usize> = HashMap::new();
    for f in &q.f {
        for k in 0..f.len() {
            *n.entry([f[k].0, f[(k + 1) % f.len()].0]).or_default() += 1;
        }
    }
    let open = n.iter().filter(|([a, b], v)| **v != 1 || !n.contains_key(&[*b, *a])).count();
    let p: Vec<V3> = faces::triangles(q)[0].as_chunks::<3>().0.iter().map(|p| at.world(*p)).collect();
    // from one of its own corners, so the place does not matter
    let volume = p.as_chunks::<3>().0.iter().map(|t| {
        let [a, b, c] = t.map(|v| crate::sub(v, p[0]));
        dot(a, crate::cut::cross(b, c)) / 6.0
    });
    (open, volume.sum())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn of(kind: &str) -> Faces {
        faces::faces(&crate::shapes::facing_out(kind).iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>())
    }
    /// turned, up in the air, and 4 x 2 x 6 if it is a box
    fn place() -> Place {
        let mut a = vec![5.0, 3.0, -2.0];
        a.extend(crate::rot_of(30.0, 20.0, 10.0));
        a.extend([2.0, 1.0, 3.0]);
        Place::read(&a)
    }
    fn facing(q: &Faces, k: usize, v: f64) -> i32 {
        q.f.iter().position(|f| f.iter().all(|c| q.p[c.0][k] == v)).unwrap() as i32
    }
    fn check(mut q: Faces, on: &[i32], far: f64, each: bool, points: usize, many: usize, size: f64) {
        let at = place();
        extrude(&mut q, on, &at, far, each);
        let (open, volume) = measure(&q, &at);
        assert_eq!((q.p.len(), q.f.len(), open), (points, many, 0), "{on:?} by {far}");
        assert!((volume - size).abs() < 1e-6, "{on:?} by {far}: {volume}, not {size}");
        assert!(Faces::read(&q.pack(false)).is_some());
    }
    #[test]
    fn faces_are_pulled_out_and_in() {
        let q = || of("box");
        let (top, side, under) = (facing(&q(), 1, 1.0), facing(&q(), 0, 1.0), facing(&q(), 1, -1.0));
        // the box is 48, and its top 24
        check(q(), &[top], 0.5, false, 12, 10, 60.0);
        check(q(), &[top, top, 99, -1], 0.5, false, 12, 10, 60.0);
        check(q(), &[top], -0.5, false, 12, 10, 36.0);
        check(q(), &[top, under], 0.5, false, 16, 14, 72.0);
        // two that meet stay together, and the corner between them is filled: 24 and 12, and 6 x 0.5 x 0.5
        check(q(), &[top, side], 0.5, false, 14, 12, 48.0 + 12.0 + 6.0 + 1.5);
        check(q(), &[top, side], 0.5, true, 16, 14, 48.0 + 12.0 + 6.0);
        // all of them: nothing new, only a larger box
        check(q(), &[0, 1, 2, 3, 4, 5], 0.5, false, 8, 6, 5.0 * 3.0 * 7.0);
        check(q(), &[], 0.5, false, 8, 6, 48.0);
    }
    #[test]
    fn a_face_with_many_corners_and_a_picture() {
        let mut q = of("cyl");
        let lid = facing(&q, 1, 1.0);
        let at = place();
        let was = measure(&q, &at).1;
        for (k, c) in q.f.iter_mut().flatten().enumerate() {
            c.1 = [k as f64, 0.5];
        }
        let corners = q.f[lid as usize].clone();
        extrude(&mut q, &[lid], &at, 1.0, false);
        let (open, now) = measure(&q, &at);
        assert_eq!((q.f.len(), open), (66 + 64, 0));
        // it was 2 tall
        assert!((now / was - 1.5).abs() < 1e-6, "{was} became {now}");
        let same = |a: &[faces::At], b: &[faces::At]| a.iter().zip(b).all(|(a, b)| a.1 == b.1);
        assert!(same(&q.f[lid as usize], &corners), "the picture on the lid moved");
        assert!(q.f[66][0].1 == q.f[66][3].1 && q.f[66][1].1 == q.f[66][2].1);
    }
}
