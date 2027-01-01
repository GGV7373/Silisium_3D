//! Tools that give a model more faces, see the buttons in edit.js
use crate::{
    V3, along,
    cut::cross,
    dot,
    edit::{self, Kind, Place},
    faces::{self, At, Face, Faces},
    len, scale, sub,
};
use std::collections::{HashMap, HashSet};

// the faces with these numbers, each of them once
pub fn those(q: &Faces, on: &[i32]) -> Vec<usize> {
    let mut on: Vec<usize> = on.iter().map(|i| *i as usize).filter(|i| *i < q.f.len()).collect();
    on.sort();
    on.dedup();
    on
}
/// Pulls the faces in `on` out by `far` in the world, or in if that is less than 0. They keep their numbers, and the new
/// sides come last. Faces beside each other stay together, unless `each` is for itself
pub fn extrude(q: &mut Faces, on: &[i32], at: &Place, far: f64, each: bool) {
    let on = those(q, on);
    if each {
        on.iter().for_each(|i| pull(q, &[*i], at, far));
    } else {
        pull(q, &on, at, far);
    }
}
// the sides of a face, as the corners at the two ends
pub fn sides(f: &[At]) -> impl Iterator<Item = (At, At)> + '_ {
    (0..f.len()).map(|k| (f[k], f[(k + 1) % f.len()]))
}
/// The sides of the faces in `on` that no other of them has, and the face each one belongs to
fn border(q: &Faces, on: &[usize]) -> Vec<(usize, At, At)> {
    let all = || on.iter().flat_map(|i| sides(&q.f[*i]).map(move |(a, b)| (*i, a, b)));
    let known: HashSet<[usize; 2]> = all().map(|(_, a, b)| [a.0, b.0]).collect();
    all().filter(|(_, a, b)| !known.contains(&[b.0, a.0])).collect()
}
/// Moves the points of the faces in `on`, and puts new faces between them and where their border was. `to` has the new
/// places, and `uv` tells where a corner of face i is in the picture now
fn apart(q: &mut Faces, on: &[usize], to: HashMap<usize, V3>, uv: impl Fn(usize, At) -> [f64; 2]) {
    let border = border(q, on);
    // points on the border stay and get a twin, and the ones inside go along
    let edge: HashSet<usize> = border.iter().flat_map(|(_, a, b)| [a.0, b.0]).collect();
    let mut to: Vec<(usize, V3)> = to.into_iter().collect();
    // the order in a HashMap is different each time
    to.sort_by_key(|m| m.0);
    let mut twin = HashMap::new();
    for (k, p) in to {
        if edge.contains(&k) {
            twin.insert(k, q.p.len());
            q.p.push(p);
        } else {
            q.p[k] = p;
        }
    }
    let new = |i: usize, c: At| twin.get(&c.0).map_or(c, |k| (*k, uv(i, c)));
    for i in on {
        for c in &mut q.f[*i] {
            *c = new(*i, *c);
        }
    }
    // an edge that is sharp is that at both ends
    let on = |k: &usize| twin.get(k).copied().unwrap_or(*k);
    let marks: Vec<_> = q.e.iter().map(|([a, b], sharp)| (key(on(a), on(b)), *sharp)).collect();
    let sides: Vec<Face> = border.into_iter().map(|(i, a, b)| q.f[i].with(vec![a, b, new(i, b), new(i, a)])).collect();
    q.f.extend(sides);
    q.e.extend(marks);
}
fn pull(q: &mut Faces, on: &[usize], at: &Place, far: f64) {
    // which ways the faces around each point look. Two that look the same way count once, or they would pull more
    let mut ways: HashMap<usize, Vec<V3>> = HashMap::new();
    for i in on {
        let n = faces::way(&world(q, *i, at));
        for c in &q.f[*i] {
            let a = ways.entry(c.0).or_default();
            if a.iter().all(|m| dot(*m, n) < 0.9999) {
                a.push(n);
            }
        }
    }
    let to = ways
        .iter()
        .map(|(k, a)| {
            // further at a corner, so that each face moves as far as it should, but not without end at a sharp one
            (*k, at.model(along(at.world(q.p[*k]), miter(a, 0.3), far)))
        })
        .collect();
    apart(q, on, to, |_, c| c.1);
}
// the corners of face i in the world
pub fn world(q: &Faces, i: usize, at: &Place) -> Vec<V3> {
    q.f[i].iter().map(|c| at.world(q.p[c.0])).collect()
}
/// How to go 1 in all of these directions at once. `least` says how sharp a corner can be before it is less
pub fn miter(a: &[V3], least: f64) -> V3 {
    let sum = a.iter().fold([0.0; 3], |s, n| along(s, *n, 1.0));
    let l = len(sum);
    // opposite ways, so there is no way out
    if l < 1e-9 {
        return [0.0; 3];
    }
    let n = scale(sum, 1.0 / l);
    scale(n, 1.0 / a.iter().map(|m| dot(*m, n)).fold(1.0, f64::min).max(least))
}
/// Makes the faces in `on` smaller, with a rim that is `wide` in the world around them. They keep their numbers, and the
/// rim comes last. Faces beside each other share a rim, unless `each` is for itself. It stops before they turn over
pub fn inset(q: &mut Faces, on: &[i32], at: &Place, wide: f64, each: bool) {
    let on = those(q, on);
    if each {
        on.iter().for_each(|i| shrink(q, &[*i], at, wide));
    } else {
        shrink(q, &on, at, wide);
    }
}
fn shrink(q: &mut Faces, on: &[usize], at: &Place, wide: f64) {
    // the ways into the face from the border at each point
    let mut ways: HashMap<usize, Vec<V3>> = HashMap::new();
    for (i, a, b) in border(q, on) {
        let n = faces::way(&world(q, i, at));
        let d = cross(n, sub(at.world(q.p[b.0]), at.world(q.p[a.0])));
        let l = len(d);
        if l > 0.0 {
            for k in [a.0, b.0] {
                ways.entry(k).or_default().push(scale(d, 1.0 / l));
            }
        }
    }
    let ways: HashMap<usize, V3> = ways.into_iter().map(|(k, a)| (k, miter(&a, 0.05))).collect();
    let go = |k: usize| ways.get(&k).copied().unwrap_or_default();
    // no side may get shorter than nothing
    let mut most = f64::INFINITY;
    for (a, b) in on.iter().flat_map(|i| sides(&q.f[*i])) {
        let e = sub(at.world(q.p[b.0]), at.world(q.p[a.0]));
        let less = dot(sub(go(a.0), go(b.0)), e);
        if less > 1e-12 {
            most = most.min(dot(e, e) / less);
        }
    }
    let wide = wide.min(most * 0.98);
    let to: HashMap<usize, V3> = ways.iter().map(|(k, d)| (*k, at.model(along(at.world(q.p[*k]), *d, wide)))).collect();
    // the picture stays where it is, so each corner gets another place in it
    let maps: HashMap<usize, _> = on.iter().map(|i| (*i, picture(q, *i, at))).collect();
    let places: HashMap<usize, V3> = to.iter().map(|(k, p)| (*k, at.world(*p))).collect();
    apart(q, on, to, |i, c| maps[&i](c, places[&c.0]));
}
/// Tells what is at a place on face i in the picture, for a corner that moves there
pub fn picture(q: &Faces, i: usize, at: &Place) -> impl Fn(At, V3) -> [f64; 2] + use<> {
    let p = world(q, i, at);
    let f = q.f[i].clone();
    let size = |t: &[usize; 3]| len(cross(sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]])));
    // as in the largest of its triangles
    let t = faces::divide(&p).into_iter().max_by(|a, b| size(a).total_cmp(&size(b))).unwrap();
    let (e, g) = (sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]]));
    let (ee, eg, gg) = (dot(e, e), dot(e, g), dot(g, g));
    let det = ee * gg - eg * eg;
    move |c, to| {
        let k = f.iter().position(|q| q.0 == c.0).unwrap();
        let d = sub(to, p[k]);
        let (de, dg) = (dot(d, e), dot(d, g));
        let (a, b) = if det > 0.0 { ((gg * de - eg * dg) / det, (ee * dg - eg * de) / det) } else { (0.0, 0.0) };
        [0, 1].map(|m| c.1[m] + a * (f[t[1]].1[m] - f[t[0]].1[m]) + b * (f[t[2]].1[m] - f[t[0]].1[m]))
    }
}
/// Takes away the faces in `on`, or all the faces that touch the points or edges there
pub fn delete(q: &mut Faces, kind: Kind, on: &[i32]) {
    let on: HashSet<usize> = on.iter().map(|i| *i as usize).collect();
    let gone: HashSet<[usize; 2]> = match kind {
        Kind::Edge => edit::edges(q).iter().enumerate().filter(|(i, _)| on.contains(i)).map(|(_, e)| key(e[0], e[1])).collect(),
        _ => HashSet::new(),
    };
    let mut i = 0;
    q.f.retain(|f| {
        i += 1;
        !match kind {
            Kind::Face => on.contains(&(i - 1)),
            Kind::Edge => sides(f).any(|(a, b)| gone.contains(&key(a.0, b.0))),
            Kind::Point => f.iter().any(|c| on.contains(&c.0)),
        }
    });
    tidy(q);
}
/// Takes away the points that no face has any more, and gives the new numbers of the others
pub fn tidy(q: &mut Faces) -> Vec<usize> {
    let used: HashSet<usize> = q.f.iter().flatten().map(|c| c.0).collect();
    let mut to = vec![0; q.p.len()];
    let old = std::mem::take(&mut q.p);
    for (k, p) in old.into_iter().enumerate().filter(|(k, _)| used.contains(k)) {
        to[k] = q.p.len();
        q.p.push(p);
    }
    for c in q.f.iter_mut().flatten() {
        c.0 = to[c.0];
    }
    let marks = std::mem::take(&mut q.e);
    q.e = marks.into_iter().filter(|(e, _)| e.iter().all(|k| used.contains(k))).map(|([a, b], sharp)| (key(to[a], to[b]), sharp)).collect();
    to
}
/// Chooses the edges in `on` to be sharp, or soft if false. With None they depend on the angle again
pub fn mark_edges(q: &mut Faces, on: &[i32], sharp: Option<bool>) {
    let all = edit::edges(q);
    for [a, b] in on.iter().filter_map(|i| all.get(*i as usize)) {
        match sharp {
            Some(sharp) => q.e.insert(key(*a, *b), sharp),
            None => q.e.remove(&key(*a, *b)),
        };
    }
}
/// Joins the points in `on` that are closer than `near` in the world, or all of them without it. They meet in the
/// middle, and faces that have nothing left go away. Gives the numbers the points have now. Nothing changes if no points
/// are that close, or if there would be no faces left
pub fn join(q: &mut Faces, on: &[i32], at: &Place, near: Option<f64>) -> Vec<i32> {
    let mut on: Vec<usize> = on.iter().map(|i| *i as usize).filter(|i| *i < q.p.len()).collect();
    on.sort();
    on.dedup();
    let same = on.iter().map(|i| *i as i32).collect();
    // each point goes to the first one that is close enough, so a long row of them does not become one
    let mut groups: Vec<(V3, Vec<usize>)> = Vec::new();
    let mut cells: HashMap<[i64; 3], Vec<usize>> = HashMap::new();
    for i in on {
        let p = at.world(q.p[i]);
        let cell = near.map_or([0; 3], |n| p.map(|v| (v / n.max(1e-6)).floor() as i64));
        let close = (0..27)
            .filter_map(|j| cells.get(&[cell[0] + j % 3 - 1, cell[1] + j / 3 % 3 - 1, cell[2] + j / 9 - 1]))
            .flatten()
            .copied()
            .find(|g| near.is_none_or(|n| len(sub(groups[*g].0, p)) < n));
        match close {
            Some(g) => groups[g].1.push(i),
            None => {
                cells.entry(cell).or_default().push(groups.len());
                groups.push((p, vec![i]));
            }
        }
    }
    let mut new = Faces { p: q.p.clone(), f: Vec::new(), ..Default::default() };
    let mut to: Vec<usize> = (0..q.p.len()).collect();
    let mut joined = HashSet::new();
    for (_, g) in groups.iter().filter(|g| g.1.len() > 1) {
        new.p[g[0]] = scale(g.iter().fold([0.0; 3], |s, i| along(s, q.p[*i], 1.0)), 1.0 / g.len() as f64);
        g.iter().for_each(|i| to[*i] = g[0]);
        joined.insert(g[0]);
    }
    if joined.is_empty() {
        return same;
    }
    // where each new face is, by its points from the lowest one on
    let mut known: HashMap<Vec<usize>, Vec<usize>> = HashMap::new();
    let mut gone = HashSet::new();
    for face in &q.f {
        let f: Vec<At> = face.iter().map(|c| (to[c.0], c.1)).collect();
        if !f.iter().any(|c| joined.contains(&c.0)) {
            new.f.push(face.with(f));
            continue;
        }
        // a face that meets itself in a point becomes one on each side of it
        let mut parts = Vec::new();
        let mut line: Vec<At> = Vec::new();
        for c in f {
            if let Some(k) = line.iter().position(|d| d.0 == c.0 && joined.contains(&c.0)) {
                parts.push(line.split_off(k));
            }
            line.push(c);
        }
        parts.push(line);
        for f in parts.into_iter().filter(|f| f.len() > 2) {
            let from_low = |mut i: Vec<usize>| {
                let k = (0..i.len()).min_by_key(|k| i[*k]).unwrap();
                i.rotate_left(k);
                i
            };
            let i: Vec<usize> = f.iter().map(|c| c.0).collect();
            // two faces back to back have nothing between them
            if let Some(j) = known.get_mut(&from_low(i.iter().rev().copied().collect())).and_then(Vec::pop) {
                gone.insert(j);
                continue;
            }
            known.entry(from_low(i)).or_default().push(new.f.len());
            new.f.push(face.with(f));
        }
    }
    let mut i = 0;
    new.f.retain(|_| {
        i += 1;
        !gone.contains(&(i - 1))
    });
    if new.f.is_empty() {
        return same;
    }
    new.e = q.e.iter().map(|([a, b], sharp)| (key(to[*a], to[*b]), *sharp)).filter(|([a, b], _)| a != b).collect();
    let used: HashSet<usize> = new.f.iter().flatten().map(|c| c.0).collect();
    let now = tidy(&mut new);
    *q = new;
    groups.iter().flat_map(|g| &g.1).map(|i| to[*i]).filter(|i| used.contains(i)).map(|i| now[i] as i32).collect::<std::collections::BTreeSet<_>>().into_iter().collect()
}
/// The sides that only one face has, and the face each one belongs to
fn open_sides(q: &Faces) -> Vec<(usize, At, At)> {
    let mut many: HashMap<[usize; 2], usize> = HashMap::new();
    for (a, b) in q.f.iter().flat_map(|f| sides(f)) {
        *many.entry(key(a.0, b.0)).or_default() += 1;
    }
    let all: Vec<usize> = (0..q.f.len()).collect();
    // two faces that do not look the same way are beside each other too
    border(q, &all).into_iter().filter(|(_, a, b)| many[&key(a.0, b.0)] == 1).collect()
}
/// The holes in a model, each as the face that would fill it
pub fn holes(q: &Faces) -> Vec<Vec<At>> {
    // the other way around along the open sides
    let mut next: HashMap<usize, Vec<At>> = HashMap::new();
    let open = open_sides(q);
    for (_, a, b) in &open {
        next.entry(b.0).or_default().push(*a);
    }
    let mut out = Vec::new();
    for (_, _, start) in &open {
        let mut line = vec![*start];
        while let Some(c) = next.get_mut(&line[line.len() - 1].0).and_then(Vec::pop) {
            // two holes can meet in a point, and then each is a face of its own
            if let Some(k) = line.iter().position(|q| q.0 == c.0) {
                let hole = line.split_off(k + 1);
                if hole.len() > 1 {
                    out.push([vec![c], hole].concat());
                }
            } else {
                line.push(c);
            }
        }
    }
    out
}
/// Fills the holes that touch the points in `on`, or all of them if there are none. Gives the numbers of the new faces
pub fn fill(q: &mut Faces, on: &[i32]) -> Vec<i32> {
    let on: HashSet<usize> = on.iter().map(|i| *i as usize).collect();
    let first = q.f.len();
    let new = holes(q).into_iter().filter(|h| on.is_empty() || h.iter().any(|c| on.contains(&c.0)));
    q.f.extend(new.map(Face::from));
    (first as i32..q.f.len() as i32).collect()
}

pub fn key(a: usize, b: usize) -> [usize; 2] {
    [a.min(b), a.max(b)]
}
/// Cuts across edge number `edge` and on through the faces with four corners on both sides of it, until it comes around
/// or meets another kind of face. `many` cuts stand evenly, and `slide` from -1 to 1 moves them toward the next one on
/// each side. Gives the numbers of the new edges along the cuts, or nothing if there is no such face beside the edge
pub fn loop_cut(q: &mut Faces, edge: usize, many: usize, slide: f64) -> Vec<i32> {
    let Some(&first) = edit::edges(q).get(edge) else { return Vec::new() };
    let mut beside: HashMap<[usize; 2], Vec<usize>> = HashMap::new();
    for (i, f) in q.f.iter().enumerate() {
        for k in 0..f.len() {
            beside.entry(key(f[k].0, f[(k + 1) % f.len()].0)).or_default().push(i);
        }
    }
    // The edges that are cut, with the end that the cuts are counted from, and the faces between them: the number, the
    // corner where the first edge starts, and if that is the end to count from
    let mut cut = vec![first];
    let mut known: HashMap<[usize; 2], usize> = [(key(first[0], first[1]), 0)].into();
    let mut across: Vec<(usize, usize, bool)> = Vec::new();
    let mut used = HashSet::new();
    for start in beside[&key(first[0], first[1])].clone() {
        let (mut at, mut face) = (first, Some(start));
        while let Some(i) = face.filter(|i| q.f[*i].len() == 4 && used.insert(*i)) {
            let f = &q.f[i];
            let k = (0..4).find(|k| key(f[*k].0, f[(k + 1) % 4].0) == key(at[0], at[1])).unwrap();
            let ahead = f[k].0 == at[0];
            let (w, x) = (f[(k + 2) % 4].0, f[(k + 3) % 4].0);
            across.push((i, k, ahead));
            at = if ahead { [x, w] } else { [w, x] };
            let side = key(at[0], at[1]);
            if known.contains_key(&side) {
                break;
            }
            known.insert(side, cut.len());
            cut.push(at);
            face = beside[&side].iter().copied().find(|j| *j != i);
        }
    }
    if across.is_empty() || many == 0 {
        return Vec::new();
    }
    let part = |i: usize| ((i + 1) as f64 + crate::cl(slide, -0.98, 0.98)) / (many + 1) as f64;
    // the new points on edge n are from here on, `many` of them
    let old = q.p.len();
    for [a, b] in &cut {
        let (a, b) = (q.p[*a], q.p[*b]);
        q.p.extend((0..many).map(|i| crate::mix(a, b, part(i))));
    }
    // the parts of a chosen edge are like the whole
    for (n, [a, b]) in cut.iter().enumerate() {
        if let Some(sharp) = q.e.remove(&key(*a, *b)) {
            let line: Vec<usize> = [*a].into_iter().chain((0..many).map(|i| old + n * many + i)).chain([*b]).collect();
            q.e.extend(line.windows(2).map(|w| (key(w[0], w[1]), sharp)));
        }
    }
    let between = |a: At, b: At, i: usize, n: usize| {
        let t = part(i);
        (old + n * many + i, [0, 1].map(|m| a.1[m] + (b.1[m] - a.1[m]) * t))
    };
    let mut new = Vec::new();
    for (i, k, ahead) in across {
        let c = [0, 1, 2, 3].map(|n| q.f[i][(k + n) % 4]);
        // from the end to count from, on the edge it came in by and on the other one
        let [a, b, e, d] = if ahead { c } else { [c[1], c[0], c[3], c[2]] };
        let row = |a: At, b: At| {
            let n = known[&key(a.0, b.0)];
            // around a band with a twist the last one can be counted from the other end
            let turned = cut[n][0] != a.0;
            let mut row: Vec<At> = (0..many).map(|i| if turned { between(b, a, i, n) } else { between(a, b, i, n) }).collect();
            if turned {
                row.reverse();
            }
            [vec![a], row, vec![b]].concat()
        };
        let (near, far) = (row(a, b), row(d, e));
        new.extend((1..=many).map(|i| key(near[i].0, far[i].0)));
        let strip = |i: usize| {
            let f = [near[i], near[i + 1], far[i + 1], far[i]];
            if ahead { f.to_vec() } else { vec![f[1], f[0], f[3], f[2]] }
        };
        let old = q.f[i].clone();
        q.f[i] = old.with(strip(0));
        q.f.extend((1..=many).map(|i| old.with(strip(i))));
    }
    // a face that was not cut gets the points too, or there would be a crack
    for f in &mut q.f {
        let n = f.len();
        if !(0..n).any(|k| known.contains_key(&key(f[k].0, f[(k + 1) % n].0))) {
            continue;
        }
        f.c = (0..n)
            .flat_map(|k| {
                let (a, b) = (f[k], f[(k + 1) % n]);
                let mut side = vec![a];
                if let Some(n) = known.get(&key(a.0, b.0)) {
                    if cut[*n][0] == a.0 {
                        side.extend((0..many).map(|i| between(a, b, i, *n)));
                    } else {
                        side.extend((0..many).rev().map(|i| between(b, a, i, *n)));
                    }
                }
                side
            })
            .collect();
    }
    let new: HashSet<[usize; 2]> = new.into_iter().collect();
    edit::edges(q).iter().enumerate().filter(|(_, [a, b])| new.contains(&key(*a, *b))).map(|(i, _)| i as i32).collect()
}

/// Turns the faces in `on` around, so they look the other way
pub fn turn_around(q: &mut Faces, on: &[i32]) {
    for i in those(q, on) {
        // corner 0 stays first, so they are divided along the same lines
        q.f[i][1..].reverse();
    }
}
/// Gives the faces in `on` surface number m
pub fn give_surface(q: &mut Faces, on: &[i32], m: u8) {
    for i in those(q, on) {
        q.f[i].m = m;
    }
}
/// Divides each face in `on` into one face with four corners for each corner it has. `smooth` is for the whole model,
/// and rounds it too, as Catmull and Clark do. Gives the numbers of the new faces
pub fn divide(q: &mut Faces, on: &[i32], smooth: bool) -> Vec<i32> {
    let on = if smooth { (0..q.f.len()).collect() } else { those(q, on) };
    let center = |q: &Faces, f: &[At]| scale(f.iter().fold([0.0; 3], |s, c| along(s, q.p[c.0], 1.0)), 1.0 / f.len() as f64);
    let mut parts: Vec<Face> = Vec::new();
    for i in &on {
        let f = &q.f[*i];
        let p: Vec<V3> = f.iter().map(|c| q.p[c.0]).collect();
        let (n, m) = (faces::way(&p), center(q, f));
        // where the middle does not see all of the sides, such as in an L, the triangles are divided instead
        if f.len() > 3 && (0..p.len()).any(|k| dot(cross(sub(p[k], m), sub(p[(k + 1) % p.len()], m)), n) <= 0.0) {
            parts.extend(faces::divide(&p).into_iter().map(|t| f.with(t.map(|k| f[k]).to_vec())));
        } else {
            parts.push(f.clone());
        }
    }
    let old = q.p.len();
    // the point in the middle of each side, and the middles of the faces beside it
    let mut number: HashMap<[usize; 2], usize> = HashMap::new();
    let mut cut: Vec<([usize; 2], Vec<V3>)> = Vec::new();
    let middles: Vec<V3> = parts.iter().map(|f| center(q, f)).collect();
    for (f, m) in parts.iter().zip(&middles) {
        for (a, b) in sides(f) {
            let k = key(a.0, b.0);
            let n = *number.entry(k).or_insert_with(|| {
                cut.push((k, Vec::new()));
                cut.len() - 1
            });
            cut[n].1.push(*m);
        }
    }
    let half = |q: &Faces, [a, b]: [usize; 2]| crate::mix(q.p[a], q.p[b], 0.5);
    let mut new: Vec<V3> = cut.iter().map(|(k, _)| half(q, *k)).collect();
    let mut moved = Vec::new();
    if smooth {
        // at each point: the middles of the sides there, those of them on a border, and the middles of the faces
        let mut beside: Vec<[Vec<V3>; 3]> = vec![Default::default(); old];
        for ((k, m), half) in cut.iter().zip(&new) {
            for i in k {
                beside[*i][0].push(*half);
                // an edge that is chosen to be sharp stays like a border
                if m.len() != 2 || q.e.get(k) == Some(&true) {
                    beside[*i][1].push(*half);
                }
            }
        }
        for (f, m) in parts.iter().zip(&middles) {
            f.iter().for_each(|c| beside[c.0][2].push(*m));
        }
        let mean = |a: &[V3]| scale(a.iter().fold([0.0; 3], |s, p| along(s, *p, 1.0)), 1.0 / a.len() as f64);
        for (i, [all, edge, round]) in beside.iter().enumerate() {
            let p = q.p[i];
            moved.push(match edge.len() {
                0 if !all.is_empty() => {
                    let n = all.len() as f64;
                    scale(along(along(mean(round), mean(all), 2.0), p, n - 3.0), 1.0 / n)
                }
                // along a border, also where more than two faces meet
                2 => crate::mix(p, mean(edge), 0.5),
                _ => p,
            });
        }
        for (p, (k, m)) in new.iter_mut().zip(&cut) {
            if let [a, b] = m[..]
                && q.e.get(k) != Some(&true)
            {
                *p = crate::mix(*p, crate::mix(a, b, 0.5), 0.5);
            }
        }
    }
    q.p.extend(new);
    let inside = q.p.len();
    q.p.extend(middles);
    if smooth {
        q.p[..old].copy_from_slice(&moved);
    }
    let between = |a: At, b: At| number.get(&key(a.0, b.0)).map(|n| (old + n, [0, 1].map(|m| (a.1[m] + b.1[m]) / 2.0)));
    for (n, (k, _)) in cut.iter().enumerate() {
        if let Some(sharp) = q.e.remove(k) {
            q.e.extend(k.map(|a| (key(a, old + n), sharp)));
        }
    }
    let gone: HashSet<usize> = on.into_iter().collect();
    let mut i = 0;
    q.f.retain(|_| {
        i += 1;
        !gone.contains(&(i - 1))
    });
    // a face that was not divided gets the points too, or there would be a crack
    for f in &mut q.f {
        if sides(f).any(|(a, b)| between(a, b).is_some()) {
            f.c = sides(f).flat_map(|(a, b)| [Some(a), between(a, b)]).flatten().collect();
        }
    }
    let first = q.f.len();
    for (i, f) in parts.iter().enumerate() {
        let n = f.len();
        let uv = [0, 1].map(|m| f.iter().map(|c| c.1[m]).sum::<f64>() / n as f64);
        q.f.extend((0..n).map(|k| {
            let (before, c, after) = (f[(k + n - 1) % n], f[k], f[(k + 1) % n]);
            f.with(vec![c, between(c, after).unwrap(), (inside + i, uv), between(before, c).unwrap()])
        }));
    }
    (first as i32..q.f.len() as i32).collect()
}
/// Puts new faces between two holes, or between two rows of edges beside holes. `on` has edges, or faces that are taken
/// away first. Gives the numbers of the new faces, or nothing if there are not two holes or two rows
pub fn bridge(q: &mut Faces, kind: Kind, on: &[i32], at: &Place) -> Vec<i32> {
    // the sides the new faces get, in the way they go around
    let open: Vec<(At, At)> = if kind == Kind::Face {
        border(q, &those(q, on)).into_iter().map(|(_, a, b)| (a, b)).collect()
    } else {
        let all = edit::edges(q);
        let on: HashSet<[usize; 2]> = on.iter().filter_map(|i| all.get(*i as usize)).map(|e| key(e[0], e[1])).collect();
        open_sides(q).into_iter().filter(|(_, a, b)| on.contains(&key(a.0, b.0))).map(|(_, a, b)| (b, a)).collect()
    };
    let Some([a, mut b]) = rows(&open) else { return Vec::new() };
    let closed = a.1;
    if closed != b.1 {
        return Vec::new();
    }
    let a = a.0;
    // the other side goes the other way
    b.0.reverse();
    let mut b: Vec<(At, At)> = b.0.into_iter().map(|(s, t)| (t, s)).collect();
    let (n, m) = (a.len(), b.len());
    // the steps along both: where one has more edges, some of the faces are triangles
    let mut steps = vec![(0, 0)];
    while let Some(&(i, j)) = steps.last().filter(|s| **s != (n, m)) {
        let (x, y) = ((i + 1) * m, (j + 1) * n);
        steps.push((i + (x <= y) as usize, j + (y <= x) as usize));
    }
    if closed {
        // start where the new faces are shortest
        let place = |r: &[(At, At)]| r.iter().map(|s| at.world(q.p[s.0.0])).collect::<Vec<V3>>();
        let (p, r) = (place(&a), place(&b));
        let long = |by: usize| {
            let far = steps.iter().map(|(i, j)| sub(p[i % n], r[(j + by) % m]));
            far.map(|d| dot(d, d)).sum::<f64>()
        };
        let best = (0..m).map(|by| (long(by), by)).min_by(|a, b| a.0.total_cmp(&b.0)).unwrap().1;
        b.rotate_left(best);
    }
    let new: Vec<Vec<At>> = steps
        .windows(2)
        .map(|s| {
            let ((i, j), (k, l)) = (s[0], s[1]);
            let mut f = Vec::new();
            if k > i {
                f.extend([a[i].0, a[i].1]);
            } else {
                f.push(if i < n { a[i].0 } else { a[i - 1].1 });
            }
            if l > j {
                f.extend([b[j].1, b[j].0]);
            } else {
                f.push(if j < m { b[j].0 } else { b[j - 1].1 });
            }
            f
        })
        .collect();
    let many = new.len();
    q.f.extend(new.into_iter().map(Face::from));
    if kind == Kind::Face {
        delete(q, kind, on);
    }
    ((q.f.len() - many) as i32..q.f.len() as i32).collect()
}
type Row = (Vec<(At, At)>, bool);
/// The two rows that these sides make, and if each comes around to where it started. None if there are more or fewer, or
/// if they meet
fn rows(all: &[(At, At)]) -> Option<[Row; 2]> {
    let mut next: HashMap<usize, usize> = HashMap::new();
    let mut ends = HashSet::new();
    for (i, (a, b)) in all.iter().enumerate() {
        if next.insert(a.0, i).is_some() || !ends.insert(b.0) {
            return None;
        }
    }
    let mut out: Vec<Row> = Vec::new();
    // first those that start somewhere, and what is left goes around
    for closed in [false, true] {
        for (a, _) in all.iter().filter(|s| closed || !ends.contains(&s.0.0)) {
            let (mut row, mut p) = (Vec::new(), a.0);
            while let Some(i) = next.remove(&p) {
                row.push(all[i]);
                p = all[i].1.0;
            }
            if !row.is_empty() {
                out.push((row, closed));
            }
        }
    }
    out.try_into().ok()
}

/// Uses a tool on `on`, and then on the same things on the other side of the middle. That is for tools that make one thing
/// of everything in the selection, and the others can have both sides at once. `to` is the kind of things the tool gives
/// the numbers of, and only those on the first side come back. If it does not work on both sides nothing changes
pub fn both(q: &mut Faces, kind: Kind, on: &[i32], axis: Option<usize>, to: Kind, mut tool: impl FnMut(&mut Faces, &[i32]) -> Vec<i32>) -> Vec<i32> {
    let other = axis.map_or(Vec::new(), |a| edit::twins_of(q, kind, on, a));
    // over the middle already, so it is the same on both sides
    if other.is_empty() || other.iter().any(|i| on.contains(i)) {
        return tool(q, on);
    }
    // they get other numbers on the way
    let other = edit::marks(q, kind, &other);
    let was = q.clone();
    let size = |q: &Faces| (q.p.len(), q.f.len());
    let new = tool(q, on);
    let once = size(q);
    if once == size(&was) {
        return new;
    }
    let new = edit::marks(q, to, &new);
    let other = edit::find(q, kind, &other);
    // a cut may have been there already, on its way around
    if other.is_empty() {
        return edit::find(q, to, &new);
    }
    tool(q, &other);
    if size(q) == once {
        *q = was;
        return Vec::new();
    }
    edit::find(q, to, &new)
}
/// The same for loop_cut(), which slides the other way on the other side if the edge there starts at its other end
pub fn loop_cuts(q: &mut Faces, edge: usize, many: usize, slide: f64, axis: Option<usize>) -> Vec<i32> {
    let (Some(axis), Some(&[a, b])) = (axis, edit::edges(q).get(edge)) else { return loop_cut(q, edge, many, slide) };
    let out = q.p[b][axis] - q.p[a][axis];
    // an edge across the middle can only be cut the same on both sides
    if edit::twins_of(q, Kind::Edge, &[edge as i32], axis) == [edge as i32] && out.abs() > 1e-4 {
        return loop_cut(q, edge, many, 0.0);
    }
    let from = q.p[a];
    both(q, Kind::Edge, &[edge as i32], Some(axis), Kind::Edge, |q, on| {
        let [a, b] = edit::edges(q)[on[0] as usize].map(|k| {
            let d = sub(q.p[k], from);
            let mut e = q.p[k];
            e[axis] = -e[axis];
            let e = sub(e, from);
            dot(d, d).min(dot(e, e))
        });
        loop_cut(q, on[0] as usize, many, if a <= b { slide } else { -slide })
    })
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
        let [a, b, c] = t.map(|v| sub(v, p[0]));
        dot(a, cross(b, c)) / 6.0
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
    fn faces_get_a_rim() {
        let at = place();
        let (top, side) = (facing(&of("box"), 1, 1.0), facing(&of("box"), 0, 1.0));
        let size = |q: &Faces, i: i32| {
            let p = world(q, i as usize, &at);
            faces::divide(&p).iter().map(|t| len(cross(sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]]))) / 2.0).sum::<f64>()
        };
        // the top is 4 x 6 and the side 2 x 6. Each test: which, how wide, points, faces, and how large they get
        for (on, wide, each, points, many, area) in [
            (vec![top], 0.5, false, 12, 10, vec![3.0 * 5.0]),
            (vec![top, side], 0.5, true, 16, 14, vec![3.0 * 5.0, 1.0 * 5.0]),
            // nothing between them
            (vec![top, side], 0.5, false, 14, 12, vec![3.5 * 5.0, 1.5 * 5.0]),
            // too wide: it stops a little before nothing is left
            (vec![top], 50.0, false, 12, 10, vec![0.04 * 4.0 * 0.5 * (6.0 - 1.96 * 2.0) * 1.0]),
        ] {
            let mut q = of("box");
            inset(&mut q, &on, &at, wide, each);
            let (open, volume) = measure(&q, &at);
            assert_eq!((q.p.len(), q.f.len(), open), (points, many, 0), "{on:?} by {wide}");
            assert!((volume - 48.0).abs() < 1e-6, "{on:?} by {wide}: {volume}");
            for (i, a) in on.iter().zip(area) {
                assert!((size(&q, *i) - a).abs() < 1e-6, "{on:?} by {wide}: {} and not {a}", size(&q, *i));
            }
        }
        // all of a closed model has no border
        let mut q = of("box");
        inset(&mut q, &[0, 1, 2, 3, 4, 5], &at, 0.5, false);
        assert_eq!(q.f.len(), 6);
        // a round lid, and the picture stays where it is
        let mut q = of("cyl");
        let lid = facing(&q, 1, 1.0);
        for i in 0..q.f.len() {
            for k in 0..q.f[i].len() {
                let p = q.p[q.f[i][k].0];
                q.f[i][k].1 = [p[0] * 3.0, p[2] - 1.0];
            }
        }
        inset(&mut q, &[lid], &at, 0.4, false);
        assert_eq!((q.f.len(), measure(&q, &at).0), (66 + 64, 0));
        for c in q.f[lid as usize].iter().chain(q.f[66..].iter().flatten()) {
            let p = q.p[c.0];
            assert!((c.1[0] - p[0] * 3.0).abs() < 1e-9 && (c.1[1] - p[2] + 1.0).abs() < 1e-9, "{p:?} {c:?}");
        }
    }
    #[test]
    fn holes_are_made_and_filled() {
        let at = place();
        let (top, side, under) = (facing(&of("box"), 1, 1.0), facing(&of("box"), 0, 1.0), facing(&of("box"), 1, -1.0));
        // what is taken away, then the points and faces that are left and the holes, and how many faces fill them
        let points: Vec<i32> = (0..8).filter(|i| of("box").p[*i as usize] == [1.0, 1.0, 1.0]).collect();
        let e = edge(&of("box"), |a, b| a[1] == 1.0 && b[1] == 1.0) as i32;
        for (kind, on, points, many, holes_in) in [
            (Kind::Face, vec![top], 8, 5, 1),
            (Kind::Face, vec![top, under], 8, 4, 2),
            (Kind::Face, vec![top, side], 8, 4, 1),
            (Kind::Edge, vec![e], 8, 4, 1),
            (Kind::Point, points, 7, 3, 1),
            (Kind::Face, (0..6).collect(), 0, 0, 0),
        ] {
            let mut q = of("box");
            delete(&mut q, kind, &on);
            assert_eq!((q.p.len(), q.f.len(), holes(&q).len()), (points, many, holes_in), "{on:?}");
            let new = fill(&mut q, &[]);
            assert_eq!((new.len(), measure(&q, &at).0), (holes_in, 0), "{on:?} is open");
            if kind == Kind::Face && (on == [top] || on == [top, under]) {
                assert!((measure(&q, &at).1 - 48.0).abs() < 1e-6, "the lid is the wrong way around");
            }
        }
        // only the hole that is pointed at
        let mut q = of("cyl");
        let lids = [facing(&q, 1, 1.0), facing(&q, 1, -1.0)];
        delete(&mut q, Kind::Face, &lids);
        let up = q.p.iter().position(|p| p[1] > 0.0).unwrap() as i32;
        assert_eq!(fill(&mut q, &[up]), [64]);
        assert!(q.f[64].len() == 64 && q.f[64].iter().all(|c| q.p[c.0][1] == 1.0));
        assert_eq!(fill(&mut q, &[up]).len(), 0);
        // two holes that meet in a point: squares on a flat sheet, all but two that touch at a corner
        let p = (0..25).map(|i| [(i % 5) as f64, (i / 5) as f64, 0.0]).collect();
        let f = (0..16).map(|i| i / 4 * 5 + i % 4).map(|k| [k, k + 1, k + 6, k + 5].map(|k| (k, [0.0; 2])).to_vec().into()).collect();
        let mut q = Faces { p, f, ..Default::default() };
        delete(&mut q, Kind::Face, &[5, 10]);
        let mut n: Vec<usize> = holes(&q).iter().map(Vec::len).collect();
        n.sort();
        assert_eq!(n, [4, 4, 16], "the last one is around the sheet");
        let middle = q.p.iter().position(|p| *p == [2.0, 2.0, 0.0]).unwrap() as i32;
        assert_eq!(fill(&mut q, &[middle]).len(), 2);
    }
    #[test]
    fn points_are_joined() {
        // 2 wide, 4 tall and 6 long, so the points are 2 apart at least
        let at = place();
        let on = |q: &Faces, ok: &dyn Fn(V3) -> bool| (0..q.p.len()).filter(|i| ok(q.p[*i])).map(|i| i as i32).collect::<Vec<_>>();
        let up = |p: V3| p[1] == 1.0;
        // the lid in one point makes a pyramid
        let mut q = of("box");
        let lid = on(&q, &up);
        let new = join(&mut q, &lid, &at, None);
        assert_eq!((q.p.len(), q.f.len(), new.len()), (5, 5, 1));
        assert!(len(sub(q.p[new[0] as usize], [0.0, 1.0, 0.0])) < 1e-9);
        let (open, size) = measure(&q, &at);
        assert!(open == 0 && (size - 16.0).abs() < 1e-6, "{open} {size}");
        // only those that are close: a roof, and nothing at all
        let shortest = {
            let p: Vec<V3> = lid.iter().map(|i| at.world(of("box").p[*i as usize])).collect();
            p[1..].iter().map(|v| len(sub(*v, p[0]))).fold(f64::MAX, f64::min)
        };
        let mut q = of("box");
        assert_eq!(join(&mut q, &lid, &at, Some(shortest * 1.01)).len(), 2);
        let (open, size) = measure(&q, &at);
        assert!((q.p.len(), q.f.len(), open) == (6, 5, 0) && (size - 24.0).abs() < 1e-6, "{open} {size}");
        let mut q = of("box");
        assert_eq!(join(&mut q, &lid, &at, Some(shortest * 0.99)), lid);
        assert_eq!((q.p.len(), q.f.len()), (8, 6));
        assert_eq!(join(&mut q, &[], &at, None).len(), 0);
        // opposite corners of a face: what is left of it has no size
        let far = on(&q, &|p| up(p) && p[0] == p[2]);
        join(&mut q, &far, &at, None);
        assert!(far.len() == 2 && (q.p.len(), q.f.len(), measure(&q, &at).0) == (7, 5, 0), "{} {}", q.p.len(), q.f.len());
        // all of it: nothing would be left
        let mut q = of("box");
        join(&mut q, &(0..8).collect::<Vec<_>>(), &at, None);
        assert_eq!((q.p.len(), q.f.len()), (8, 6));
        // flat: the top down on the bottom is back to back, and that is nothing either
        let n = q.p.len();
        for p in &mut q.p {
            p[1] *= 1e-6;
        }
        join(&mut q, &(0..8).collect::<Vec<_>>(), &at, Some(0.01));
        assert_eq!(q.p.len(), n);
        // two boxes beside each other become one, without a wall between them
        let (mut q, mut r) = (of("box"), of("box"));
        r.p.iter_mut().for_each(|p| p[0] += 2.0);
        q.f.extend(r.f.iter().map(|f| f.iter().map(|c| (c.0 + 8, c.1)).collect()));
        q.p.extend(r.p);
        assert_eq!(join(&mut q, &(0..16).collect::<Vec<_>>(), &at, Some(0.01)).len(), 12);
        let (open, size) = measure(&q, &at);
        assert!((q.p.len(), q.f.len(), open) == (12, 10, 0) && (size - 96.0).abs() < 1e-6, "{open} {size}");
    }
    #[test]
    fn faces_turn_around() {
        let at = place();
        let mut q = of("box");
        turn_around(&mut q, &[0, 1, 2, 3, 4, 5, 5, 99]);
        let (open, size) = measure(&q, &at);
        assert!(open == 0 && (size + 48.0).abs() < 1e-6, "{open} {size}");
        turn_around(&mut q, &[0]);
        assert_eq!(measure(&q, &at).0, 4);
        // that is not a hole
        assert!(holes(&q).is_empty());
    }
    #[test]
    fn faces_are_divided() {
        let at = place();
        for (kind, on, points, many, new) in [
            ("box", vec![0], 8 + 5, 9, 4),
            ("box", vec![0, 0, 99], 8 + 5, 9, 4),
            ("box", (0..6).collect(), 26, 24, 24),
            ("box", vec![], 8, 6, 0),
            ("octa", (0..8).collect(), 6 + 12 + 8, 24, 24),
        ] {
            let mut q = of(kind);
            let before = measure(&q, &at).1;
            let now = divide(&mut q, &on, false);
            let (open, size) = measure(&q, &at);
            assert_eq!((q.p.len(), q.f.len(), now.len(), open), (points, many, new, 0), "{kind} {on:?}");
            assert!((size - before).abs() < 1e-6, "{kind} {on:?}: {before} became {size}");
            assert!(now.iter().all(|i| q.f[*i as usize].len() == 4));
        }
        // an L where the middle is outside, and the picture stays
        let p = [[0.0, 0.0], [9.0, 0.0], [9.0, 1.0], [1.0, 1.0], [1.0, 9.0], [0.0, 9.0]];
        let mut q = Faces { p: p.map(|[x, y]| [x, y, 0.0]).to_vec(), f: vec![p.iter().copied().enumerate().collect::<Face>()], ..Default::default() };
        divide(&mut q, &[0], false);
        assert_eq!(q.f.len(), 12);
        for i in 0..q.f.len() {
            let p: Vec<V3> = q.f[i].iter().map(|c| q.p[c.0]).collect();
            assert!(faces::way(&p)[2] > 0.99, "face {i} is turned over");
            assert!(q.f[i].iter().zip(&p).all(|(c, p)| len(sub([c.1[0], c.1[1], 0.0], *p)) < 1e-9));
        }
    }
    #[test]
    fn chosen_edges_follow_the_tools() {
        let at = place();
        // the four edges around the top of a box
        let lid = || {
            let mut q = of("box");
            let on: Vec<i32> = (0..).zip(edit::edges(&q)).filter(|(_, e)| e.iter().all(|k| q.p[*k][1] == 1.0)).map(|e| e.0).collect();
            mark_edges(&mut q, &on, Some(true));
            q
        };
        // how many there are, and how many of them are at this height
        let count = |q: &Faces, y: f64| {
            let q = Faces::read(&q.pack(false)).unwrap().0;
            (q.e.len(), q.e.keys().filter(|e| e.iter().all(|k| (q.p[*k][1] - y).abs() < 1e-6)).count())
        };
        let top = facing(&of("box"), 1, 1.0);
        assert_eq!(count(&lid(), 1.0), (4, 4));
        let mut q = lid();
        mark_edges(&mut q, &(0..12).collect::<Vec<_>>(), None);
        assert!(q.e.is_empty());
        let mut q = lid();
        extrude(&mut q, &[top], &at, 1.0, false);
        assert_eq!(count(&q, 1.0), (8, 4));
        let mut q = lid();
        inset(&mut q, &[top], &at, 0.5, false);
        assert_eq!(count(&q, 1.0), (8, 8));
        // a cut across two of them
        let mut q = lid();
        let e = edge(&q, |a, b| a[1] == 1.0 && b[1] == 1.0);
        loop_cut(&mut q, e, 2, 0.0);
        assert_eq!(count(&q, 1.0), (8, 8));
        let mut q = lid();
        divide(&mut q, &[top], false);
        assert_eq!(count(&q, 1.0), (8, 8));
        // points get other numbers
        let mut q = lid();
        delete(&mut q, Kind::Face, &[facing(&of("box"), 1, -1.0)]);
        assert_eq!(count(&q, 1.0), (4, 4));
        let mut q = lid();
        let two: Vec<i32> = (0..8).filter(|i| q.p[*i as usize][1] == 1.0 && q.p[*i as usize][0] == 1.0).collect();
        join(&mut q, &two, &at, None);
        assert_eq!(count(&q, 1.0), (3, 3));
        // smooth rounds the rest, and the lid stays flat
        let mut q = lid();
        divide(&mut q, &[], true);
        divide(&mut q, &[], true);
        assert_eq!(count(&q, 1.0), (16, 16));
        let low = q.p.iter().map(|p| p[1]).fold(0.0, f64::min);
        assert!(low > -0.99 && measure(&q, &at).0 == 0, "{low}");
    }
    #[test]
    fn a_model_gets_smooth() {
        let mut q = of("box");
        for many in [24, 96, 384] {
            let now = divide(&mut q, &[], true);
            assert_eq!((q.f.len(), now.len(), measure(&q, &place()).0), (many, many, 0));
        }
        // nearly a ball
        let far: Vec<f64> = q.p.iter().map(|p| len(*p)).collect();
        let [lo, hi] = [far.iter().copied().fold(9.0, f64::min), far.iter().copied().fold(0.0, f64::max)];
        assert!(lo > 0.75 && hi < 1.0 && hi / lo < 1.2, "{lo} {hi}");
        // the first round of a corner: the middle of the faces is 1/3, of the sides 2/3
        let mut q = of("box");
        let i = q.p.iter().position(|p| *p == [1.0; 3]).unwrap();
        divide(&mut q, &[], true);
        assert!(len(sub(q.p[i], [5.0 / 9.0; 3])) < 1e-9, "{:?}", q.p[i]);
        // an open sheet stays flat and keeps its border
        let p: Vec<V3> = (0..9).map(|i| [(i % 3) as f64, (i / 3) as f64, 0.0]).collect();
        let f = [0, 1, 3, 4].map(|k| [k, k + 1, k + 4, k + 3].map(|k| (k, [0.0; 2])).to_vec().into()).to_vec();
        let mut q = Faces { p, f, ..Default::default() };
        divide(&mut q, &[], true);
        assert!(q.p.iter().all(|p| p[2] == 0.0) && len(sub(q.p[1], [1.0, 0.0, 0.0])) < 1e-9 && len(sub(q.p[4], [1.0, 1.0, 0.0])) < 1e-9);
    }
    /// is every point and face on the other side too?
    fn mirrored(q: &Faces) -> bool {
        edit::twins_of(q, Kind::Point, &(0..q.p.len() as i32).collect::<Vec<_>>(), 0).len() == q.p.len()
            && edit::twins_of(q, Kind::Face, &(0..q.f.len() as i32).collect::<Vec<_>>(), 0).len() == q.f.len()
    }
    #[test]
    fn tools_work_on_both_sides() {
        let at = place();
        let (right, top) = (facing(&of("box"), 0, 1.0), facing(&of("box"), 1, 1.0));
        let size = |q: &Faces| measure(q, &at);
        // join: the two corners at the top of each side, which makes a roof
        let mut q = of("box");
        let on: Vec<i32> = q.f[right as usize].iter().map(|c| c.0 as i32).filter(|i| q.p[*i as usize][1] > 0.0).collect();
        let now = both(&mut q, Kind::Point, &on, Some(0), Kind::Point, |q, on| join(q, on, &at, None));
        assert!(now.len() == 1 && q.p[now[0] as usize] == [1.0, 1.0, 0.0] && q.p.len() == 6 && mirrored(&q), "{now:?} {:?}", q.p);
        // each side in one point leaves nothing between them, so nothing happens
        let mut q = of("box");
        let on: Vec<i32> = q.f[right as usize].iter().map(|c| c.0 as i32).collect();
        both(&mut q, Kind::Point, &on, Some(0), Kind::Point, |q, on| join(q, on, &at, None));
        assert_eq!((q.p.len(), q.f.len()), (8, 6));
        // loop cuts: an upright edge goes around both sides, and one across the middle stays there
        for (ok, many) in [(0, 10), (1, 10)] {
            let mut q = of("box");
            let e = edge(&q, |a, b| a[ok] != b[ok]);
            loop_cuts(&mut q, e, 1, 0.5, Some(0));
            assert!(q.f.len() == many && mirrored(&q) && size(&q).0 == 0, "{ok}");
        }
        // with a cut in the middle each side has its own, and it slides the same way out
        let half = || {
            let mut q = of("box");
            let e = edge(&q, |a, b| a[0] != b[0]);
            loop_cut(&mut q, e, 1, 0.0);
            q
        };
        for i in 0..edit::edges(&half()).len() {
            let mut q = half();
            let now = loop_cuts(&mut q, i, 2, 0.4, Some(0));
            assert!(mirrored(&q) && size(&q).0 == 0 && !now.is_empty(), "edge {i}");
            assert!((size(&q).1 - 48.0).abs() < 1e-6);
        }
        // a tunnel in each half, from the top to the bottom
        let mut q = half();
        let lids: Vec<i32> = (0..q.f.len() as i32).filter(|i| q.f[*i as usize].iter().all(|c| q.p[c.0][1].abs() == 1.0 && q.p[c.0][0] >= 0.0) && world_way(&q, *i)).collect();
        assert_eq!(lids.len(), 2);
        let all = [lids.clone(), edit::twins_of(&q, Kind::Face, &lids, 0)].concat();
        inset(&mut q, &all, &at, 0.3, true);
        let new = both(&mut q, Kind::Face, &lids, Some(0), Kind::Face, |q, on| bridge(q, Kind::Face, on, &at));
        assert!(new.len() == 4 && mirrored(&q) && size(&q).0 == 0, "{new:?}");
        assert!(new.iter().all(|i| q.f[*i as usize].iter().all(|c| q.p[c.0][0] > 0.0)), "the other side is selected");
        // the top is over the middle, so it is used once
        let mut q = of("box");
        let mut times = 0;
        both(&mut q, Kind::Face, &[top], Some(0), Kind::Face, |_, on| {
            times += 1;
            on.to_vec()
        });
        assert_eq!(times, 1);
    }
    // does it look up or down?
    fn world_way(q: &Faces, i: i32) -> bool {
        faces::way(&q.f[i as usize].iter().map(|c| q.p[c.0]).collect::<Vec<_>>())[1].abs() > 0.9
    }
    #[test]
    fn holes_and_edges_get_a_bridge() {
        let at = place();
        // a tunnel through a box: the lids are 2 x 4 inside their rims, and it is 2 tall
        let mut q = of("box");
        let lids = [facing(&q, 1, 1.0), facing(&q, 1, -1.0)];
        inset(&mut q, &lids, &at, 1.0, true);
        assert_eq!(bridge(&mut q, Kind::Face, &lids, &at).len(), 4);
        let (open, size) = measure(&q, &at);
        assert!((q.p.len(), q.f.len(), open) == (16, 16, 0) && (size - 32.0).abs() < 1e-6, "{open} {size}");
        // two boxes above each other, with the same and with another number of corners
        for (kind, many, size) in [("box", 4, Some(24.0 * 3.0)), ("cyl", 64, None)] {
            for edges in [false, true] {
                let (mut q, mut r) = (of("box"), of(kind));
                r.p.iter_mut().for_each(|p| p[1] += 3.0);
                q.f.extend(r.f.iter().map(|f| f.iter().map(|c| (c.0 + 8, c.1)).collect()));
                q.p.extend(r.p);
                let on = [facing(&q, 1, 1.0), facing(&q, 1, 2.0)];
                let new = if edges {
                    delete(&mut q, Kind::Face, &on);
                    let all: Vec<i32> = (0..edit::edges(&q).len() as i32).collect();
                    bridge(&mut q, Kind::Edge, &all, &at)
                } else {
                    bridge(&mut q, Kind::Face, &on, &at)
                };
                let (open, now) = measure(&q, &at);
                assert_eq!((new.len(), open), (many, 0), "{kind}, edges: {edges}");
                // 2 + 1 + 2 tall, and the top is 24
                if let Some(size) = size {
                    assert!((now - size / 3.0 * 5.0).abs() < 1e-6, "{kind}: {now}");
                }
                assert!(Faces::read(&q.pack(false)).is_some());
            }
        }
        // two sheets beside each other: an edge of each, and then rows with 2 and 1
        let sheet = || {
            let p = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 3], [2, 3], [0, 4], [2, 4]].map(|[x, y]| [x as f64, y as f64, 0.0]).to_vec();
            let f = [[0, 1, 4, 3], [1, 2, 5, 4], [6, 7, 9, 8]].map(|f| f.map(|k| (k, [0.0; 2])).to_vec().into()).to_vec();
            Faces { p, f, ..Default::default() }
        };
        for (low, many) in [(vec![[3, 4]], 1), (vec![[3, 4], [4, 5]], 2)] {
            let mut q = sheet();
            let on: Vec<i32> = (0..).zip(edit::edges(&q)).filter(|(_, e)| low.contains(&key(e[0], e[1])) || key(e[0], e[1]) == [6, 7]).map(|e| e.0).collect();
            let new = bridge(&mut q, Kind::Edge, &on, &at);
            assert_eq!(new.len(), many);
            for i in new {
                let p: Vec<V3> = q.f[i as usize].iter().map(|c| q.p[c.0]).collect();
                assert!(faces::way(&p)[2] > 0.99, "the bridge is turned over");
            }
        }
        // one hole, faces that meet, and edges without a hole
        for (kind, on) in [(Kind::Face, vec![0]), (Kind::Face, vec![0, 1, 2]), (Kind::Edge, vec![0, 1, 2, 3]), (Kind::Face, (0..6).collect())] {
            let mut q = of("box");
            assert!(bridge(&mut q, kind, &on, &at).is_empty() && q.f.len() == 6, "{on:?}");
        }
    }
    // the number of the first edge where both ends are like this
    fn edge(q: &Faces, ok: impl Fn(V3, V3) -> bool) -> usize {
        edit::edges(q).iter().position(|[a, b]| ok(q.p[*a], q.p[*b])).unwrap()
    }
    #[test]
    fn a_cut_goes_around() {
        let at = place();
        let up = |a: V3, b: V3| a[1] != b[1] && a[0] == b[0] && a[2] == b[2];
        let flat = |a: V3, b: V3| a[1] == b[1] && a[1].abs() < 1e-9;
        // the kind, which edge, how many cuts, and then the points, faces and new edges that come
        for (kind, n, points, many, new) in [("box", 1, 4, 4, 4), ("box", 3, 12, 12, 12), ("cyl", 2, 128, 128, 128), ("sphere", 1, 31, 30, 30), ("sphere", 2, 62, 60, 60), ("torus", 1, 64, 64, 64)] {
            for slide in [0.0, 0.5, -0.9] {
                let mut q = of(kind);
                let (was, before) = ((q.p.len(), q.f.len()), measure(&q, &at).1);
                let e = match kind {
                    "sphere" => edge(&q, flat),
                    "torus" => 0,
                    _ => edge(&q, up),
                };
                let on = loop_cut(&mut q, e, n, slide);
                let (open, now) = measure(&q, &at);
                let name = format!("{kind}, {n} cuts, slide {slide}");
                if kind == "torus" {
                    // around the ring or around the tube
                    assert!([32, 64].contains(&on.len()), "{name}: {}", on.len());
                } else {
                    assert_eq!((q.p.len() - was.0, q.f.len() - was.1, on.len()), (points, many, new), "{name}");
                }
                assert!(open == 0 && (now - before).abs() < 1e-6, "{name}: {open} open, {before} became {now}");
                assert!(Faces::read(&q.pack(false)).is_some());
                if kind == "box" {
                    let sides = edit::edges(&q);
                    for i in on {
                        let [a, b] = sides[i as usize].map(|k| q.p[k][1]);
                        assert!((a - b).abs() < 1e-9 && a.abs() < 1.0, "{name}: the cut is not level");
                    }
                    // the lid and the bottom are as they were
                    assert_eq!(q.f.iter().filter(|f| f.iter().all(|c| q.p[c.0][1].abs() == 1.0)).count(), 2);
                }
            }
        }
    }
    #[test]
    fn a_cut_that_stops_or_crosses_itself() {
        let at = place();
        // nothing to follow: a pyramid has triangles on the sides, and there is no edge 99
        let mut q = of("octa");
        assert!(loop_cut(&mut q, 0, 1, 0.0).is_empty() && loop_cut(&mut q, 99, 1, 0.0).is_empty());
        assert_eq!(q.f.len(), 8);
        // the bottom of a pyramid is cut, and the sides it meets get a point each
        let mut q = of("pyr");
        let e = edge(&q, |a, b| a[1] == -1.0 && b[1] == -1.0);
        let on = loop_cut(&mut q, e, 1, 0.3);
        assert_eq!((q.p.len(), q.f.len(), on.len(), measure(&q, &at).0), (7, 6, 1, 0));
        // after Extrude, cuts one after another in every direction
        let mut q = of("box");
        let top = facing(&q, 1, 1.0);
        extrude(&mut q, &[top], &at, 1.0, false);
        let size = measure(&q, &at).1;
        for i in 0..40 {
            let e = i * 7 % edit::edges(&q).len();
            loop_cut(&mut q, e, 1 + i % 2, 0.2);
            if q.f.len() > 3000 {
                break;
            }
        }
        let (open, now) = measure(&q, &at);
        assert!(open == 0 && (now - size).abs() < 1e-6, "{open} open, {size} became {now}");
    }
    #[test]
    fn the_picture_is_cut_in_the_same_place() {
        // two squares beside each other, with the picture over both
        let p = [[0.0, 0.0], [1.0, 0.0], [2.0, 0.0], [0.0, 1.0], [1.0, 1.0], [2.0, 1.0]];
        let f = [[0, 1, 4, 3], [1, 2, 5, 4]].map(|f: [usize; 4]| f.map(|i| (i, p[i])).to_vec());
        let sheet = || Faces { p: p.map(|[x, y]| [x, y, 0.0]).to_vec(), f: f.iter().cloned().map(Face::from).collect(), ..Default::default() };
        for (e, many) in [(0, 3), (1, 4), (3, 4)] {
            for slide in [0.0, 0.6] {
                let mut q = sheet();
                assert!(!loop_cut(&mut q, e, 1, slide).is_empty());
                assert_eq!(q.f.len(), many, "edge {e}");
                for c in q.f.iter().flatten() {
                    assert!((0..2).all(|m| (q.p[c.0][m] - c.1[m]).abs() < 1e-9), "edge {e}: {:?} {c:?}", q.p[c.0]);
                }
            }
        }
        // a band that is turned over once
        let p = (0..5).flat_map(|i| [[i as f64, 0.0, 0.0], [i as f64, 1.0, 0.0]]).collect();
        let f = (0..5).map(|i| (if i < 4 { [i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1] } else { [8, 1, 0, 9] }).map(|k| (k, [0.0; 2])).to_vec().into()).collect();
        let mut q = Faces { p, f, ..Default::default() };
        let on = loop_cut(&mut q, 3, 2, 0.0);
        assert_eq!((q.p.len(), q.f.len(), on.len()), (20, 15, 10));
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
        let same = |a: &[At], b: &[At]| a.iter().zip(b).all(|(a, b)| a.1 == b.1);
        assert!(same(&q.f[lid as usize], &corners), "the picture on the lid moved");
        assert!(q.f[66][0].1 == q.f[66][3].1 && q.f[66][1].1 == q.f[66][2].1);
    }
}
