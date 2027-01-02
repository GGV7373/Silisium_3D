//! Models that someone wrote as points and faces, such as an AI. See js/scene/ai.js.
//!
//! Who writes a model by hand often lists the corners of a face the wrong way around, or a point that is not there. The
//! first is put right here, and the second is told.
use crate::{V3, cut::cross, dot, faces::{self, Face, Faces}, sub, tools};
use std::collections::{HashMap, HashSet, VecDeque};

/// The model, and the numbers of the faces that could not be used. `corners` has how many corners a face has, which points
/// they are, and then the next face. The model is made rounder up to `round` times, but never gets more than `most` triangles
pub fn written(points: &[f64], corners: &[i32], round: usize, most: usize) -> (Option<Faces>, Vec<i32>) {
    let p = points.as_chunks::<3>().0.to_vec();
    let (mut f, mut wrong) = (Vec::<Face>::new(), Vec::new());
    let (mut rest, mut number) = (corners, 0);
    while let Some((n, a)) = rest.split_first() {
        let (own, a) = a.split_at(a.len().min((*n).max(0) as usize));
        rest = a;
        let there = own.iter().all(|i| p.get(*i as usize).is_some_and(|p| p.iter().all(|v| v.is_finite())));
        if own.len() > 2 && there && own.iter().collect::<HashSet<_>>().len() == own.len() {
            f.push(own.iter().map(|i| (*i as usize, [0.0; 2])).collect());
        } else {
            wrong.push(number);
        }
        number += 1;
    }
    let mut q = Faces { p, f, ..Default::default() };
    if q.f.is_empty() || q.triangles() > most {
        return (None, wrong);
    }
    tools::tidy(&mut q);
    look_out(&mut q);
    for _ in 0..round {
        let mut next = q.clone();
        tools::divide(&mut next, &[], true);
        if next.triangles() > most {
            break;
        }
        q = next;
    }
    (Some(q), wrong)
}
/// Turns faces around, so those beside each other look the same way, and out of each part of the model
fn look_out(q: &mut Faces) {
    let mut beside: HashMap<[usize; 2], Vec<(usize, bool)>> = HashMap::new();
    for (i, f) in q.f.iter().enumerate() {
        for (a, b) in tools::sides(f) {
            beside.entry(tools::key(a.0, b.0)).or_default().push((i, a.0 < b.0));
        }
    }
    let mut turned: Vec<Option<bool>> = vec![None; q.f.len()];
    let mut around = Vec::new();
    for first in 0..q.f.len() {
        if turned[first].is_some() {
            continue;
        }
        turned[first] = Some(false);
        let (mut part, mut next) = (Vec::new(), VecDeque::from([first]));
        while let Some(i) = next.pop_front() {
            part.push(i);
            for (a, b) in tools::sides(&q.f[i]) {
                // where more than two faces meet, nobody knows which belong together
                let [x, y] = beside[&tools::key(a.0, b.0)][..] else { continue };
                let (j, way) = if x.0 == i { y } else { x };
                if turned[j].is_none() {
                    // two that look the same way go opposite ways along their edge
                    turned[j] = Some(turned[i].unwrap() ^ (way == (a.0 < b.0)));
                    next.push_back(j);
                }
            }
        }
        let from = q.p[q.f[first][0].0];
        let volume: f64 = part.iter().map(|i| volume(q, *i, from) * if turned[*i] == Some(true) { -1.0 } else { 1.0 }).sum();
        around.extend(part.into_iter().filter(|i| turned[*i].unwrap() ^ (volume < 0.0)).map(|i| i as i32));
    }
    tools::turn_around(q, &around);
}
/// Six times what is between a face and a point, and less than 0 if the face looks towards it
fn volume(q: &Faces, face: usize, from: V3) -> f64 {
    let p: Vec<V3> = q.f[face].iter().map(|c| sub(q.p[c.0], from)).collect();
    faces::divide(&p).into_iter().map(|[a, b, c]| dot(p[a], cross(p[b], p[c]))).sum()
}
/// The middle of the model and half its size, and the faces as a model keeps them
pub fn fitted(mut q: Faces) -> (Vec<f64>, Vec<u32>) {
    let frame = q.frame().concat();
    q.fit();
    (frame, q.pack(false))
}

#[cfg(test)]
mod tests {
    use super::*;

    const BOX: [f64; 24] = [0., 0., 0., 2., 0., 0., 2., 4., 0., 0., 4., 0., 0., 0., 6., 2., 0., 6., 2., 4., 6., 0., 4., 6.];
    fn whole(q: &Faces) -> f64 {
        (0..q.f.len()).map(|i| volume(q, i, [9.0, -7.0, 5.0])).sum::<f64>() / 6.0
    }
    #[test]
    fn faces_look_out_whichever_way_they_were_written() {
        let sides = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
        for wrong in 0..64 {
            let list: Vec<i32> = sides
                .iter()
                .enumerate()
                .flat_map(|(i, f)| {
                    let mut f = f.to_vec();
                    if wrong >> i & 1 == 1 {
                        f.reverse();
                    }
                    [vec![4], f].concat()
                })
                .collect();
            let (q, bad) = written(&BOX, &list, 0, 1000);
            assert!(bad.is_empty() && (whole(&q.unwrap()) - 48.0).abs() < 1e-9, "{wrong}");
        }
    }
    #[test]
    fn wrong_faces_are_told_and_the_others_stay() {
        // a point that is not there, one below 0, the same twice, too few corners, and a list that is cut short
        let (q, bad) = written(&BOX, &[3, 0, 1, 2, 3, 0, 1, 8, 3, 0, -1, 2, 3, 0, 1, 1, 2, 0, 1], 0, 1000);
        assert_eq!((q.unwrap().f.len(), bad), (1, vec![1, 2, 3, 4]));
        assert!(written(&BOX, &[], 0, 1000).0.is_none());
        assert!(written(&[f64::NAN, 0., 0., 1., 0., 0., 0., 1., 0.], &[3, 0, 1, 2], 0, 1000).0.is_none());
    }
    #[test]
    fn it_gets_rounder_but_not_too_large() {
        let list = [4, 0, 3, 2, 1, 4, 4, 5, 6, 7, 4, 0, 1, 5, 4, 4, 3, 7, 6, 2, 4, 0, 4, 7, 3, 4, 1, 2, 6, 5];
        let many = |round, most| written(&BOX, &list, round, most).0.map(|q| q.triangles());
        assert_eq!([many(0, 1000), many(2, 1000), many(3, 200), many(0, 11)], [Some(12), Some(192), Some(192), None]);
        let (frame, _) = fitted(written(&BOX, &list, 0, 1000).0.unwrap());
        assert_eq!(frame, [1., 2., 3., 1., 2., 3.]);
    }
}
