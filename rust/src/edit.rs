//! Selecting and moving points, edges and faces with the mouse, see edit.js. The places are those in faces.rs
use crate::{
    V3, along, build, dot,
    faces::{self, Faces},
    len,
    mesh::Mesh,
    scale, sub,
};
use std::collections::{HashMap, HashSet};

#[derive(Clone, Copy, PartialEq)]
pub enum Kind {
    Point,
    Edge,
    Face,
}
impl Kind {
    pub fn from(n: usize) -> Kind {
        [Kind::Point, Kind::Edge, Kind::Face][n]
    }
}
/// How a view shows the model: the pixel of place p is m * p, where the third number is how far away it is and divides
/// the others. The eye is at e, or in that direction if the last number is 0
pub struct View {
    m: [[f64; 4]; 3],
    e: V3,
    near: bool,
}
/// Where a model is in the world, how it is turned and its size
pub struct Place {
    p: V3,
    r: [f64; 9],
    s: V3,
}
impl Place {
    /// 15 numbers from placeOf() in edit.js
    pub fn read(a: &[f64]) -> Place {
        Place { p: [a[0], a[1], a[2]], r: std::array::from_fn(|i| a[3 + i]), s: [a[12], a[13], a[14]] }
    }
    /// A place on the model, in the world
    pub fn world(&self, p: V3) -> V3 {
        along(self.p, crate::turn(&self.r, [0, 1, 2].map(|k| p[k] * self.s[k])), 1.0)
    }
    /// A direction in the world, seen from the model
    fn way_in(&self, d: V3) -> V3 {
        let b = crate::unturn(&self.r, d);
        [0, 1, 2].map(|k| b[k] / self.s[k])
    }
    /// A place in the world, on the model
    pub fn model(&self, w: V3) -> V3 {
        self.way_in(sub(w, self.p))
    }
}
impl View {
    /// Numbers from sightOf() in edit.js: how many pixels wide and tall the view is and which one it is. Number 0 is the
    /// 3D view, with the camera: where it is, forward, right, up, and half the width and height 1 away. The others are top,
    /// front and side, with the middle and half the height
    pub fn read(a: &[f64], at: &Place) -> View {
        let [w, h, kind] = [a[0], a[1], a[2]];
        let v = |i: usize| [a[i], a[i + 1], a[i + 2]];
        // the pixel of a place in the world, times how far away it is
        let see = |p: V3| {
            if kind == 0.0 {
                let d = sub(p, v(3));
                let far = dot(d, v(6));
                [(dot(d, v(9)) / a[15] + far) * w / 2.0, (far - dot(d, v(12)) / a[16]) * h / 2.0, far]
            } else {
                let [x, y] = [[0, 2], [0, 1], [2, 1]][kind as usize - 1];
                let k = h / 2.0 / a[6];
                [w / 2.0 + (p[x] - a[3 + x]) * k, h / 2.0 - (p[y] - a[3 + y]) * k, 1.0]
            }
        };
        let zero = see(at.world([0.0; 3]));
        let side = [0, 1, 2].map(|k| sub(see(at.world(std::array::from_fn(|i| (i == k) as u8 as f64))), zero));
        let e = match kind as usize {
            0 => at.model(v(3)),
            n => at.way_in([[0.0, 1.0, 0.0], [0.0, 0.0, -1.0], [1.0, 0.0, 0.0]][n - 1]),
        };
        View { m: [0, 1, 2].map(|i| [side[0][i], side[1][i], side[2][i], zero[i]]), e, near: kind == 0.0 }
    }
    /// The pixel of every point, two numbers for each. NaN behind the eye
    pub fn pixels(&self, q: &Faces) -> Vec<f64> {
        q.p.iter().flat_map(|p| self.see(*p).map_or([f64::NAN; 2], |s| s.0)).collect()
    }
    // the pixel, and how far away it is. None behind the eye
    pub fn see(&self, p: V3) -> Option<([f64; 2], f64)> {
        let [x, y, w] = self.m.map(|r| dot([r[0], r[1], r[2]], p) + r[3]);
        // without a place for the eye, what is further that way is nearer
        (w > 0.05).then(|| ([x / w, y / w], if self.near { w } else { -dot(self.e, p) }))
    }
    /// How far away p is where that makes it smaller, and else 1
    pub fn depth(&self, p: V3) -> f64 {
        let r = self.m[2];
        dot([r[0], r[1], r[2]], p) + r[3]
    }
    /// The same view of the model in a mirror
    pub fn across(&self, axis: usize) -> View {
        let mut m = self.m;
        m.iter_mut().for_each(|r| r[axis] = -r[axis]);
        View { m, e: across(self.e, axis), near: self.near }
    }
    fn to_eye(&self, p: V3) -> V3 {
        if self.near { sub(self.e, p) } else { self.e }
    }
}
/// The model as the ray tracer has it, to find out what hides what
pub struct Solid {
    i: Vec<i16>,
    dim: V3,
    built: build::Built,
    frame: [V3; 2],
}
impl Solid {
    pub fn new(q: &Faces) -> Option<Solid> {
        let (i, dim, ..) = build::pack(&faces::triangles(q)[0], &[])?;
        Some(Solid { built: build::build(&i, 1.0, dim), i, dim, frame: q.frame() })
    }
    /// Is there nothing between p and the eye?
    pub fn open(&self, p: V3, view: &View) -> bool {
        let Solid { i, dim, built: b, frame: [mid, half] } = self;
        let mesh = Mesh { bb: &b.bb, nd: &b.nd, id2: &b.id2, i, n: &b.n, k: 1.0, dim: *dim, uv: &[], rest: &[], pic: None, cut: false, nm: None };
        let fit = |v: V3| [0, 1, 2].map(|k| v[k] / half[k]);
        let d = fit(view.to_eye(p));
        let far = len(d);
        let d = scale(d, 1.0 / far);
        // a little away from the faces it is a part of
        let from = along(fit(sub(p, *mid)), d, 2e-3);
        mesh.hit(&mut [0; 128], from, d, if view.near { far } else { 1e9 }, true).is_none()
    }
}
/// The sides of the faces, each of them once, in the order they are found
pub fn edges(q: &Faces) -> Vec<[usize; 2]> {
    let mut known = HashMap::new();
    let mut out = Vec::new();
    for f in &q.f {
        for k in 0..f.len() {
            let (a, b) = (f[k].0, f[(k + 1) % f.len()].0);
            known.entry([a.min(b), a.max(b)]).or_insert_with(|| out.push([a, b]));
        }
    }
    out
}
// the points of every one of a kind
fn all(q: &Faces, kind: Kind) -> Vec<Vec<usize>> {
    match kind {
        Kind::Point => (0..q.p.len()).map(|i| vec![i]).collect(),
        Kind::Edge => edges(q).iter().map(|e| e.to_vec()).collect(),
        Kind::Face => q.f.iter().map(|f| f.iter().map(|c| c.0).collect()).collect(),
    }
}
fn corners(q: &Faces, f: &[faces::At]) -> Vec<V3> {
    f.iter().map(|c| q.p[c.0]).collect()
}
// a place on it that shows if it can be seen
fn middle(q: &Faces, kind: Kind, one: &[usize]) -> V3 {
    let p: Vec<V3> = one.iter().map(|i| q.p[*i]).collect();
    let of = |k: &[usize]| scale(k.iter().fold([0.0; 3], |s, i| along(s, p[*i], 1.0)), 1.0 / k.len() as f64);
    // the middle of a face that goes in can be outside it
    if kind == Kind::Face { of(&faces::divide(&p)[0]) } else { of(&(0..p.len()).collect::<Vec<_>>()) }
}
/// Which faces show their front
pub fn fronts(q: &Faces, view: &View) -> Vec<bool> {
    // that is where the eye is on that side
    let front = |f: &faces::Face| {
        let p = corners(q, f);
        dot(faces::way(&p), view.to_eye(p[0])) > 0.0
    };
    q.f.iter().map(front).collect()
}
/// Which points, edges and faces can be seen, in that order
pub fn seen(q: &Faces, view: &View) -> Vec<u8> {
    let sides = edges(q);
    let front = fronts(q, view);
    let (mut p, mut e): (Vec<bool>, Vec<bool>);
    // shortcut: in large models, what is on the front of a hidden part shows too, since this is done for every picture
    if let Some(s) = (q.p.len() + sides.len() < 6000).then(|| Solid::new(q)).flatten() {
        p = q.p.iter().map(|p| s.open(*p, view)).collect();
        e = sides.iter().map(|k| s.open(middle(q, Kind::Edge, k), view)).collect();
    } else {
        p = vec![false; q.p.len()];
        for (f, _) in q.f.iter().zip(&front).filter(|q| *q.1) {
            f.iter().for_each(|c| p[c.0] = true);
        }
        e = sides.iter().map(|[a, b]| p[*a] && p[*b]).collect();
    }
    p.append(&mut e);
    p.into_iter().chain(front).map(u8::from).collect()
}
/// The nearest one of a kind under the pointer `at`, at most `near` pixels away. With `through` it may be hidden. Only
/// looks at those in `only`, if there are any
pub fn pick(q: &Faces, view: &View, kind: Kind, only: &[i32], at: [f64; 2], near: f64, through: bool) -> Option<usize> {
    pick_at(q, view, kind, only, at, near, through).map(|f| f.0)
}
/// The same, and the place on it that is under the pointer
pub fn pick_at(q: &Faces, view: &View, kind: Kind, only: &[i32], at: [f64; 2], near: f64, through: bool) -> Option<(usize, V3)> {
    let count = match kind {
        Kind::Point => q.p.len(),
        Kind::Face => q.f.len(),
        Kind::Edge => 0,
    };
    let sides = if kind == Kind::Edge { edges(q) } else { Vec::new() };
    let mut may = vec![only.is_empty(); count.max(sides.len())];
    for i in only {
        if let Some(m) = may.get_mut(*i as usize) {
            *m = true;
        }
    }
    // for each: how many pixels away, how far from the eye, and the place to look at
    let mut found: Vec<(f64, f64, usize, V3)> = Vec::new();
    let away = |a: [f64; 2]| (a[0] - at[0]).hypot(a[1] - at[1]);
    for i in (0..may.len()).filter(|i| may[*i]) {
        match kind {
            Kind::Point => {
                if let Some((s, far)) = view.see(q.p[i]) {
                    found.push((away(s), far, i, q.p[i]));
                }
            }
            Kind::Edge => {
                let [a, b] = sides[i].map(|k| q.p[k]);
                let (Some((s, wa)), Some((t, wb))) = (view.see(a), view.see(b)) else { continue };
                let d = [t[0] - s[0], t[1] - s[1]];
                let l = d[0] * d[0] + d[1] * d[1];
                let k = if l > 0.0 { crate::cl(((at[0] - s[0]) * d[0] + (at[1] - s[1]) * d[1]) / l, 0.0, 1.0) } else { 0.0 };
                // the middle in the picture is not the middle of an edge that goes away from the eye
                let on = if view.near { k * wa / (wb + k * (wa - wb)) } else { k };
                found.push((away([s[0] + d[0] * k, s[1] + d[1] * k]), wa + (wb - wa) * on, i, crate::mix(a, b, on)));
            }
            Kind::Face => {
                let p = corners(q, &q.f[i]);
                for t in faces::divide(&p) {
                    let [Some((a, x)), Some((b, y)), Some((c, z))] = t.map(|k| view.see(p[k])) else { continue };
                    let turn = |a: [f64; 2], b: [f64; 2], c: [f64; 2]| (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
                    let size = turn(a, b, c);
                    let w = [turn(b, c, at), turn(c, a, at), turn(a, b, at)].map(|v| v / size);
                    if size.abs() > 1e-9 && w.iter().all(|v| *v >= 0.0) {
                        let far = if view.near { 1.0 / (w[0] / x + w[1] / y + w[2] / z) } else { w[0] * x + w[1] * y + w[2] * z };
                        // what is far away is smaller in the picture
                        let on = if view.near { [w[0] / x * far, w[1] / y * far, w[2] / z * far] } else { w };
                        found.push((0.0, far, i, (0..3).fold([0.0; 3], |s, m| along(s, p[t[m]], on[m]))));
                    }
                }
            }
        }
    }
    found.retain(|f| f.0 <= near);
    // those in the same place, such as the front and the back of a box from the side: the one in front
    found.sort_by(|a, b| a.0.round().total_cmp(&b.0.round()).then(a.1.total_cmp(&b.1)));
    if through || kind == Kind::Face || found.is_empty() {
        return found.first().map(|f| (f.2, f.3));
    }
    let solid = Solid::new(q)?;
    found.iter().find(|f| solid.open(f.3, view)).map(|f| (f.2, f.3))
}
/// Those of a kind that are all inside a box in the picture
pub fn inside(q: &Faces, view: &View, kind: Kind, [a, b]: [[f64; 2]; 2], through: bool) -> Vec<i32> {
    let on: Vec<bool> =
        q.p.iter().map(|p| view.see(*p).is_some_and(|(s, _)| (0..2).all(|k| s[k] >= a[k].min(b[k]) && s[k] <= a[k].max(b[k])))).collect();
    let solid = if through { None } else { Solid::new(q) };
    all(q, kind)
        .iter()
        .enumerate()
        .filter(|(_, o)| o.iter().all(|i| on[*i]) && solid.as_ref().is_none_or(|s| s.open(middle(q, kind, o), view)))
        .map(|(i, _)| i as i32)
        .collect()
}
/// The selection as another kind: edges and faces are selected when all their points are
pub fn swap(q: &Faces, from: Kind, to: Kind, on: &[i32]) -> Vec<i32> {
    let was = all(q, from);
    let mut p = vec![false; q.p.len()];
    for i in on.iter().filter_map(|i| was.get(*i as usize)).flatten() {
        p[*i] = true;
    }
    all(q, to).iter().enumerate().filter(|(_, o)| o.iter().all(|i| p[*i])).map(|(i, _)| i as i32).collect()
}
/// How a selection grows or shrinks, in the order of the buttons in edit.js
#[derive(Clone, Copy, PartialEq)]
pub enum Reach {
    Loop,
    Connected,
    More,
    Less,
}
impl Reach {
    pub fn from(n: usize) -> Reach {
        [Reach::Loop, Reach::Connected, Reach::More, Reach::Less][n]
    }
}
/// The selection with more around it, or less
pub fn reach(q: &Faces, kind: Kind, on: &[i32], how: Reach) -> Vec<i32> {
    let parts = all(q, kind);
    let mut lit = vec![false; parts.len()];
    for i in on {
        if let Some(l) = lit.get_mut(*i as usize) {
            *l = true;
        }
    }
    // points are beside each other when there is an edge between them, and the others when they share a point
    let links: Vec<[usize; 2]> = if kind == Kind::Point { edges(q) } else { Vec::new() };
    let mut near = vec![false; q.p.len()];
    match how {
        Reach::Loop => match kind {
            Kind::Point => {
                let more = edge_loops(q, &swap(q, Kind::Point, Kind::Edge, on));
                swap(q, Kind::Edge, Kind::Point, &more).iter().for_each(|i| lit[*i as usize] = true);
            }
            Kind::Edge => edge_loops(q, on).iter().for_each(|i| lit[*i as usize] = true),
            Kind::Face => face_loops(q, &mut lit),
        },
        Reach::Connected => {
            let mut beside = vec![Vec::new(); q.p.len()];
            for [a, b] in edges(q) {
                beside[a].push(b);
                beside[b].push(a);
            }
            let mut next: Vec<usize> = parts.iter().zip(&lit).filter(|(_, l)| **l).flat_map(|(p, _)| p.clone()).collect();
            while let Some(i) = next.pop() {
                if !std::mem::replace(&mut near[i], true) {
                    next.extend(&beside[i]);
                }
            }
            lit = parts.iter().map(|p| near[p[0]]).collect();
        }
        // less is more of what is not selected
        Reach::More | Reach::Less => {
            let more = how == Reach::More;
            for p in parts.iter().zip(&lit).filter(|(_, l)| **l == more).flat_map(|(p, _)| p) {
                near[*p] = true;
            }
            let mut grown: Vec<bool> = parts.iter().map(|p| p.iter().any(|i| near[*i])).collect();
            for [a, b] in links {
                grown[a] |= near[b];
                grown[b] |= near[a];
            }
            lit = grown.into_iter().map(|g| g == more).collect();
        }
    }
    lit.iter().enumerate().filter(|(_, l)| **l).map(|(i, _)| i as i32).collect()
}
// the faces beside each of the edges, which have the same numbers as in `sides`
fn beside(q: &Faces, sides: &[[usize; 2]]) -> (HashMap<[usize; 2], usize>, Vec<Vec<usize>>) {
    let number: HashMap<[usize; 2], usize> = sides.iter().enumerate().flat_map(|(i, [a, b])| [([*a, *b], i), ([*b, *a], i)]).collect();
    let mut out = vec![Vec::new(); sides.len()];
    for (i, f) in q.f.iter().enumerate() {
        for k in 0..f.len() {
            out[number[&[f[k].0, f[(k + 1) % f.len()].0]]].push(i);
        }
    }
    (number, out)
}
/// The edges in `on` and the ones that go on from them: straight over points where four edges meet, along the border of
/// an open model, and around a face with more than four corners, such as a lid
fn edge_loops(q: &Faces, on: &[i32]) -> Vec<i32> {
    let sides = edges(q);
    let (_, faces) = beside(q, &sides);
    let mut at = vec![Vec::new(); q.p.len()];
    for (i, e) in sides.iter().enumerate() {
        e.iter().for_each(|p| at[*p].push(i));
    }
    let on_from = |e: usize, p: usize| -> Option<usize> {
        let others = || at[p].iter().copied().filter(move |i| *i != e);
        let only = |ok: &dyn Fn(usize) -> bool| {
            let mut a = others().filter(|i| ok(*i));
            a.next().filter(|_| a.next().is_none())
        };
        let shares = |i: usize| faces[i].iter().any(|f| faces[e].contains(f));
        match (faces[e].len(), at[p].len()) {
            (1, _) => only(&|i| faces[i].len() == 1),
            (2, 4) if others().all(|i| faces[i].len() == 2) => only(&|i| !shares(i)),
            (2, 3) => {
                let mut lids = faces[e].iter().filter(|f| q.f[**f].len() > 4);
                let lid = lids.next().filter(|_| lids.next().is_none())?;
                only(&|i| faces[i].contains(lid))
            }
            _ => None,
        }
    };
    let mut out: Vec<i32> = Vec::new();
    let mut known = HashSet::new();
    for &e in on {
        let Some(&ends) = sides.get(e as usize) else { continue };
        if known.insert(e as usize) {
            out.push(e);
        }
        for end in ends {
            let (mut e, mut p) = (e as usize, end);
            while let Some(i) = on_from(e, p).filter(|i| known.insert(*i)) {
                out.push(i as i32);
                p = if sides[i][0] == p { sides[i][1] } else { sides[i][0] };
                e = i;
            }
        }
    }
    out
}
/// Adds the rows of faces with four corners that go on from two selected ones beside each other
fn face_loops(q: &Faces, lit: &mut [bool]) {
    let sides = edges(q);
    let (number, faces) = beside(q, &sides);
    let quad = |i: usize| q.f[i].len() == 4;
    let between: Vec<usize> =
        (0..sides.len()).filter(|e| faces[*e].len() == 2 && faces[*e].iter().all(|i| lit[*i] && quad(*i))).collect();
    let mut crossed = HashSet::new();
    for start in between {
        if !crossed.insert(start) {
            continue;
        }
        for first in &faces[start] {
            let (mut e, mut i) = (start, *first);
            while quad(i) {
                lit[i] = true;
                let side = |k: usize| number[&[q.f[i][k % 4].0, q.f[i][(k + 1) % 4].0]];
                e = side((0..4).find(|k| side(*k) == e).unwrap() + 2);
                let Some(next) = faces[e].iter().find(|j| **j != i).filter(|_| crossed.insert(e)) else { break };
                i = *next;
            }
        }
    }
}
/// Where the points in `on` are in the world, and the two ends of the box around them
pub fn places(q: &Faces, on: &[i32], at: &Place) -> [Vec<V3>; 2] {
    let p: Vec<V3> = on.iter().filter_map(|i| q.p.get(*i as usize)).map(|p| at.world(*p)).collect();
    let ends = if p.is_empty() { Vec::new() } else { crate::bounds(p.iter()).to_vec() };
    [p, ends]
}
/// How a selection moves: turned or resized with the rows in `by`, where `mid` in the world stays, and then moved by d.
/// Points closer than `soft` in the world come along, less the farther away they are. With `mirror`, which is 0, 1 or 2
/// for the directions of the model, the other side does the same the other way around
pub struct Move<'a> {
    pub by: &'a [f64; 9],
    pub mid: V3,
    pub d: V3,
    pub soft: f64,
    pub mirror: Option<usize>,
}
pub fn shift(q: &mut Faces, on: &[i32], at: &Place, m: &Move) {
    let own = along_with(&q.p, &q.p, on, on, at, m.soft);
    let to = |p: V3, much: f64| {
        let was = at.world(p);
        let w = crate::turn(m.by, sub(was, m.mid));
        at.model(crate::mix(was, [0, 1, 2].map(|k| m.mid[k] + w[k] + m.d[k]), much))
    };
    let Some(axis) = m.mirror else {
        for (p, much) in q.p.iter_mut().zip(own).filter(|(_, much)| *much > 0.0) {
            *p = to(*p, much);
        }
        return;
    };
    let twin = twins(&q.p, axis);
    let over: Vec<V3> = q.p.iter().map(|p| across(*p, axis)).collect();
    let chosen: HashSet<usize> = on.iter().map(|i| *i as usize).collect();
    let theirs: Vec<i32> = (0..).zip(&twin).filter(|(_, t)| t.is_some_and(|t| chosen.contains(&t))).map(|t| t.0).collect();
    let other = along_with(&over, &q.p, on, &theirs, at, m.soft);
    // where both of two twins are selected, the side with the most of the selection decides
    let lead = on.iter().filter_map(|i| q.p.get(*i as usize)).map(|p| p[axis]).sum::<f64>() > -1e-6;
    for (i, p) in q.p.iter_mut().enumerate() {
        let much = own[i].max(other[i]);
        if much <= 0.0 {
            continue;
        }
        let was = p[axis];
        // the middle stays in the middle
        if was.abs() < SAME {
            *p = to(*p, much);
            p[axis] = was;
            continue;
        }
        let first = if (own[i] - other[i]).abs() < 1e-9 { (was > 0.0) == lead } else { own[i] > other[i] };
        *p = if first { to(*p, much) } else { across(to(over[i], much), axis) };
        // the sides never go through each other, and twins do not become one point
        if twin[i].is_some() && p[axis] * was.signum() < SAME * 5.0 {
            p[axis] = was.signum() * was.abs().min(SAME * 5.0);
        }
    }
}
/// Points closer than this are the same one in a mirror. A model goes from -1 to 1
const SAME: f64 = 1e-4;
fn across(mut p: V3, axis: usize) -> V3 {
    p[axis] = -p[axis];
    p
}
/// For each point the one on the other side of the middle, which is itself in the middle
pub fn twins(all: &[V3], axis: usize) -> Vec<Option<usize>> {
    let cell = |p: V3| p.map(|v| (v / SAME / 2.0).floor() as i64);
    let mut cells: HashMap<[i64; 3], Vec<usize>> = HashMap::new();
    for (i, p) in all.iter().enumerate() {
        cells.entry(cell(*p)).or_default().push(i);
    }
    let find = |(i, p): (usize, &V3)| {
        if p[axis].abs() < SAME {
            return Some(i);
        }
        let to = across(*p, axis);
        let c = cell(to);
        let near = (0..27).filter_map(|j| cells.get(&[c[0] + j % 3 - 1, c[1] + j / 3 % 3 - 1, c[2] + j / 9 - 1])).flatten();
        near.map(|k| (len(sub(all[*k], to)), *k)).filter(|q| q.0 < SAME).min_by(|a, b| a.0.total_cmp(&b.0)).map(|q| q.1)
    };
    all.iter().enumerate().map(find).collect()
}
/// The points, edges or faces on the other side of the middle from those in `on`, where there are any
pub fn twins_of(q: &Faces, kind: Kind, on: &[i32], axis: usize) -> Vec<i32> {
    let twin = twins(&q.p, axis);
    let parts = all(q, kind);
    let sorted = |mut a: Vec<usize>| {
        a.sort();
        a
    };
    let number: HashMap<Vec<usize>, usize> = parts.iter().enumerate().map(|(i, p)| (sorted(p.clone()), i)).collect();
    let other = |i: &i32| {
        let p = parts.get(*i as usize)?.iter().map(|k| twin[*k]).collect::<Option<Vec<_>>>()?;
        number.get(&sorted(p)).map(|i| *i as i32)
    };
    on.iter().filter_map(other).collect()
}
/// What the points, edges or faces in `on` are, by the places of their points, to find them again with find() when they
/// have other numbers
pub fn marks(q: &Faces, kind: Kind, on: &[i32]) -> HashSet<Vec<[u64; 3]>> {
    let parts = all(q, kind);
    on.iter().filter_map(|i| parts.get(*i as usize)).map(|p| mark(q, p)).collect()
}
fn mark(q: &Faces, p: &[usize]) -> Vec<[u64; 3]> {
    let mut m: Vec<_> = p.iter().map(|i| q.p[*i].map(f64::to_bits)).collect();
    m.sort();
    m
}
pub fn find(q: &Faces, kind: Kind, marks: &HashSet<Vec<[u64; 3]>>) -> Vec<i32> {
    all(q, kind).iter().enumerate().filter(|(_, p)| marks.contains(&mark(q, p))).map(|(i, _)| i as i32).collect()
}
// How much each of the places moves, from 0 to 1, when the points `on` in p do. Those in `whole` move all the way
fn along_with(places: &[V3], p: &[V3], on: &[i32], whole: &[i32], at: &Place, soft: f64) -> Vec<f64> {
    let mut much = vec![0.0; places.len()];
    for i in whole {
        if let Some(m) = much.get_mut(*i as usize) {
            *m = 1.0;
        }
    }
    if soft <= 0.0 {
        return much;
    }
    // sorted from left to right, so only those that can be close enough are measured
    let mut row: Vec<V3> = on.iter().filter_map(|i| p.get(*i as usize)).map(|p| at.world(*p)).collect();
    row.sort_by(|a, b| a[0].total_cmp(&b[0]));
    for (p, m) in places.iter().zip(&mut much).filter(|(_, m)| **m == 0.0) {
        let p = at.world(*p);
        let here = row.partition_point(|r| r[0] < p[0]);
        let mut near = soft;
        for r in row[here..].iter() {
            if r[0] - p[0] >= near {
                break;
            }
            near = near.min(len(sub(*r, p)));
        }
        for r in row[..here].iter().rev() {
            if p[0] - r[0] >= near {
                break;
            }
            near = near.min(len(sub(*r, p)));
        }
        let t = 1.0 - near / soft;
        *m = t * t * (3.0 - 2.0 * t);
    }
    much
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cube() -> Faces {
        let p: Vec<f64> = crate::shapes::facing_out("box").iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect();
        faces::faces(&p)
    }
    fn here() -> Place {
        Place { p: [0.0; 3], r: crate::rot_of(0.0, 0.0, 0.0), s: [1.0; 3] }
    }
    /// from the front, 100 pixels for each unit, and the middle at 200, 200
    fn flat() -> View {
        View::read(&[400.0, 400.0, 2.0, 0.0, 0.0, 0.0, 2.0], &here())
    }
    /// the same way, but from a place 5 in front of the middle
    fn deep() -> View {
        let cam = [[0.0, 0.0, -5.0], [0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]].concat();
        View::read(&[&[400.0, 400.0, 0.0], &cam[..], &[1.0, 1.0]].concat(), &here())
    }
    #[test]
    fn a_click_finds_what_is_in_front() {
        let q = cube();
        assert_eq!(edges(&q).len(), 12);
        let corner = |v: &View, x: f64, y: f64, through: bool| pick(&q, v, Kind::Point, &[], [x, y], 10.0, through).map(|i| q.p[i]);
        for through in [false, true] {
            assert_eq!(corner(&flat(), 303.0, 97.0, through), Some([1.0, 1.0, -1.0]));
        }
        assert_eq!(corner(&flat(), 250.0, 97.0, true), None);
        // at 4 away the front is 50 pixels for each unit, and at 6 away the back is 33
        assert_eq!(corner(&deep(), 250.0, 150.0, false), Some([1.0, 1.0, -1.0]));
        assert_eq!(corner(&deep(), 233.0, 167.0, false), None, "the back is hidden");
        assert_eq!(corner(&deep(), 233.0, 167.0, true), Some([1.0, 1.0, 1.0]));
        let side = |v: &View, x, y, only: &[i32]| pick(&q, v, Kind::Face, only, [x, y], 10.0, false);
        let front = side(&deep(), 200.0, 200.0, &[]).unwrap();
        assert!(q.f[front].iter().all(|c| q.p[c.0][2] == -1.0), "not the front");
        assert_eq!(side(&flat(), 200.0, 200.0, &[]), Some(front));
        assert_eq!(side(&flat(), 320.0, 200.0, &[]), None);
        let other = side(&flat(), 200.0, 200.0, &(0..6).filter(|i| *i != front as i32).collect::<Vec<_>>()).unwrap();
        assert!(q.f[other].iter().all(|c| q.p[c.0][2] == 1.0), "not the back");
        let e = pick(&q, &deep(), Kind::Edge, &[], [200.0, 152.0], 10.0, false).unwrap();
        assert!(edges(&q)[e].iter().all(|i| q.p[*i][1] == 1.0 && q.p[*i][2] == -1.0));
    }
    #[test]
    fn what_can_be_seen() {
        let q = cube();
        let s = seen(&q, &deep());
        assert_eq!(s.len(), 8 + 12 + 6);
        let n = |r: std::ops::Range<usize>| s[r].iter().filter(|v| **v == 1).count();
        assert_eq!([n(0..8), n(8..20), n(20..26)], [4, 4, 1]);
    }
    #[test]
    fn a_box_and_other_kinds() {
        let q = cube();
        let right = [[250.0, 50.0], [350.0, 350.0]];
        let n = |kind, through| inside(&q, &flat(), kind, right, through).len();
        assert_eq!([n(Kind::Point, true), n(Kind::Edge, true), n(Kind::Face, true)], [4, 4, 1]);
        assert_eq!([n(Kind::Point, false), n(Kind::Edge, false)], [2, 1]);
        let face = inside(&q, &flat(), Kind::Face, right, true);
        let p = swap(&q, Kind::Face, Kind::Point, &face);
        assert!(p.len() == 4 && p.iter().all(|i| q.p[*i as usize][0] == 1.0));
        assert_eq!(swap(&q, Kind::Point, Kind::Edge, &p).len(), 4);
        assert_eq!(swap(&q, Kind::Point, Kind::Face, &p), face);
        assert!(swap(&q, Kind::Point, Kind::Edge, &p[..1]).is_empty());
        assert!(swap(&q, Kind::Point, Kind::Point, &[99, -1]).is_empty());
    }
    // a flat sheet of 4 by 4 squares
    fn sheet() -> Faces {
        let p = (0..25).map(|i| [(i % 5) as f64, (i / 5) as f64, 0.0]).collect();
        let f = (0..16).map(|i| i / 4 * 5 + i % 4).map(|k| [k, k + 1, k + 6, k + 5].map(|k| (k, [0.0; 2])).to_vec().into()).collect();
        Faces { p, f, ..Default::default() }
    }
    fn edge(q: &Faces, a: V3, b: V3) -> i32 {
        edges(q).iter().position(|e| e.map(|i| q.p[i]) == [a, b] || e.map(|i| q.p[i]) == [b, a]).unwrap() as i32
    }
    #[test]
    fn loops_go_on_from_the_selection() {
        let q = sheet();
        let go = |kind, on: &[i32]| reach(&q, kind, on, Reach::Loop);
        // straight across the sheet, and all the way around it
        let row = go(Kind::Edge, &[edge(&q, [1.0, 2.0, 0.0], [2.0, 2.0, 0.0])]);
        assert!(row.len() == 4 && row.iter().all(|e| edges(&q)[*e as usize].iter().all(|i| q.p[*i][1] == 2.0)), "{row:?}");
        assert_eq!(go(Kind::Edge, &[edge(&q, [1.0, 0.0, 0.0], [2.0, 0.0, 0.0])]).len(), 16);
        assert_eq!(go(Kind::Point, &[11, 12]), [10, 11, 12, 13, 14]);
        assert_eq!(go(Kind::Point, &[11]), [11], "one point has no direction");
        assert_eq!(go(Kind::Face, &[5, 6]), [4, 5, 6, 7]);
        assert_eq!(go(Kind::Face, &[5, 9]), [1, 5, 9, 13]);
        assert_eq!(go(Kind::Face, &[5]), [5]);
        assert_eq!(go(Kind::Edge, &[999, -1]), [0i32; 0]);
        // around the lid of a cylinder, and the faces around its side
        let p: Vec<f64> = crate::shapes::facing_out("cyl").iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect();
        let q = faces::faces(&p);
        let up = |i: &usize| q.p[*i][1] == 1.0;
        let rim = edges(&q).iter().position(|e| e.iter().all(up)).unwrap() as i32;
        let rim = reach(&q, Kind::Edge, &[rim], Reach::Loop);
        assert!(rim.len() == 64 && rim.iter().all(|e| edges(&q)[*e as usize].iter().all(up)), "{}", rim.len());
        let wall = (0..q.f.len()).find(|i| q.f[*i].len() == 4).unwrap();
        let next = (0..q.f.len()).find(|i| *i != wall && q.f[*i].len() == 4 && q.f[*i].iter().filter(|c| q.f[wall].iter().any(|d| d.0 == c.0)).count() == 2);
        assert_eq!(reach(&q, Kind::Face, &[wall as i32, next.unwrap() as i32], Reach::Loop).len(), 64);
        // three edges meet at the corners of a box
        assert_eq!(reach(&cube(), Kind::Edge, &[3], Reach::Loop), [3]);
    }
    #[test]
    fn more_and_less_and_connected() {
        let mut q = sheet();
        let go = |q: &Faces, kind, on: &[i32], how| reach(q, kind, on, how);
        assert_eq!(go(&q, Kind::Point, &[12], Reach::More), [7, 11, 12, 13, 17]);
        assert_eq!(go(&q, Kind::Point, &[7, 11, 12, 13, 17], Reach::Less), [12]);
        assert_eq!(go(&q, Kind::Face, &[5], Reach::More), [0, 1, 2, 4, 5, 6, 8, 9, 10]);
        // the border of the sheet is not beside anything else
        assert_eq!(go(&q, Kind::Face, &[0, 1, 2, 4, 5, 6, 8, 9, 10], Reach::Less), [0, 1, 4, 5]);
        assert_eq!(go(&q, Kind::Edge, &[0], Reach::More).len(), 4);
        // two sheets that do not touch
        let other = sheet();
        q.f.extend(other.f.iter().map(|f| f.iter().map(|c| (c.0 + 25, c.1)).collect()));
        q.p.extend(other.p);
        let n = |kind, on: &[i32]| go(&q, kind, on, Reach::Connected).len();
        assert_eq!([n(Kind::Point, &[3]), n(Kind::Edge, &[3]), n(Kind::Face, &[3]), n(Kind::Face, &[3, 20]), n(Kind::Face, &[])], [25, 40, 16, 32, 0]);
        for kind in [Kind::Point, Kind::Edge, Kind::Face] {
            assert!(go(&q, kind, &[], Reach::More).is_empty() && go(&q, kind, &[], Reach::Less).is_empty());
        }
    }
    #[test]
    fn points_move_in_the_world() {
        let mut q = cube();
        // turned a quarter around y, twice as wide as it is tall, and up in the air
        let r = crate::rot_of(90.0, 0.0, 0.0);
        let at = Place { p: [5.0, 3.0, 0.0], r, s: [2.0, 1.0, 1.0] };
        let all: Vec<i32> = (0..8).collect();
        let [was, ends] = places(&q, &all, &at);
        // what was its width goes along z now
        assert!(len(sub(ends[0], [4.0, 2.0, -2.0])) < 1e-9 && len(sub(ends[1], [6.0, 4.0, 2.0])) < 1e-9, "{ends:?}");
        assert!(places(&q, &[], &at)[1].is_empty());
        shift(&mut q, &[2, 99], &at, &Move { by: &crate::rot_of(0.0, 0.0, 0.0), mid: [1.0, 2.0, 3.0], d: [0.5, -2.0, 1.0], soft: 0.0, mirror: None });
        for (i, (p, w)) in places(&q, &all, &at)[0].iter().zip(was).enumerate() {
            let to = if i == 2 { along(w, [0.5, -2.0, 1.0], 1.0) } else { w };
            assert!(len(sub(*p, to)) < 1e-9, "point {i}");
        }
        // all of it twice as tall, with the bottom where it is
        let tall = [1.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 1.0];
        let mut q = cube();
        shift(&mut q, &all, &at, &Move { by: &tall, mid: [0.0, 2.0, 0.0], d: [0.0; 3], soft: 0.0, mirror: None });
        let [_, ends] = places(&q, &all, &at);
        assert!((ends[0][1] - 2.0).abs() < 1e-9 && (ends[1][1] - 6.0).abs() < 1e-9);
    }
    #[test]
    fn nearby_points_come_along() {
        // a row of points 1 apart in the world, and number 5 is lifted by 2
        let mut a = vec![0.0; 3];
        a.extend(crate::rot_of(0.0, 0.0, 0.0));
        a.extend([2.0, 1.0, 1.0]);
        let at = Place::read(&a);
        let lifted = |on: &[i32], soft: f64| {
            let mut q = Faces { p: (0..11).map(|i| [i as f64 / 2.0, 0.0, 0.0]).collect(), f: Vec::new(), ..Default::default() };
            shift(&mut q, on, &at, &Move { by: &crate::rot_of(0.0, 0.0, 0.0), mid: [0.0; 3], d: [0.0, 2.0, 0.0], soft, mirror: None });
            q.p.iter().map(|p| p[1]).collect::<Vec<f64>>()
        };
        let y = lifted(&[5], 2.0);
        assert!([0.0, 1.0, 2.0, 1.0, 0.0].iter().zip(&y[3..8]).all(|(a, b)| (a - b).abs() < 1e-9), "{y:?}");
        assert!(y[..3].iter().chain(&y[8..]).all(|v| *v == 0.0), "{y:?}");
        assert_eq!(lifted(&[5], 0.0).iter().filter(|v| **v != 0.0).count(), 1);
        // the nearest one counts, and nothing moves without a selection
        assert!((lifted(&[2, 9], 2.0)[8] - 1.0).abs() < 1e-9 && lifted(&[], 5.0).iter().all(|v| *v == 0.0));
    }
    #[test]
    fn the_other_side_does_the_same() {
        // turned, up in the air, and not the same size in every direction
        let mut a = vec![5.0, 3.0, -2.0];
        a.extend(crate::rot_of(30.0, 20.0, 10.0));
        a.extend([2.0, 1.0, 3.0]);
        let at = Place::read(&a);
        // 5 x 3 points on a sheet, and the ones in the middle are number 2, 7 and 12
        let sheet = || Faces { p: (0..15).map(|i| [(i % 5) as f64 / 2.0 - 1.0, (i / 5) as f64 - 1.0, 0.0]).collect(), f: Vec::new(), ..Default::default() };
        let still = crate::rot_of(0.0, 0.0, 0.0);
        // d is a direction on the model here
        let go = |on: &[i32], by: &[f64; 9], d: V3, soft: f64| {
            let mut q = sheet();
            let d = sub(at.world(d), at.world([0.0; 3]));
            shift(&mut q, on, &at, &Move { by, mid: at.world([0.5, 0.0, 0.0]), d, soft, mirror: Some(0) });
            q.p
        };
        let same = |p: &[V3]| (0..15).all(|i| len(sub(p[i], across(p[i / 5 * 5 + 4 - i % 5], 0))) < 1e-9);
        let near = |a: V3, b: V3| len(sub(a, b)) < 1e-9;
        for on in [vec![4], vec![0], vec![4, 0], vec![2], vec![3, 2, 9], (0..15).collect()] {
            for by in [still, crate::rot_of(0.0, 40.0, 25.0), [2.0, 0.0, 0.0, 0.0, 0.5, 0.0, 0.0, 0.0, 1.5]] {
                for soft in [0.0, 1.5, 9.0] {
                    let p = go(&on, &by, [0.2, 0.3, 0.1], soft);
                    assert!(same(&p), "{on:?} {soft}: {p:?}");
                    assert!(p.iter().zip(&sheet().p).all(|(p, q)| p[0] * q[0] >= 0.0 && (q[0] != 0.0 || p[0] == 0.0)), "{on:?} goes through the middle");
                }
            }
        }
        // the selected one goes where it should, and the other one against it
        let p = go(&[4], &still, [0.2, 0.3, 0.1], 0.0);
        assert!(near(p[4], [1.2, -0.7, 0.1]) && near(p[0], [-1.2, -0.7, 0.1]) && near(p[3], sheet().p[3]));
        let p = go(&[0], &still, [0.2, 0.3, 0.1], 0.0);
        assert!(near(p[0], [-0.8, -0.7, 0.1]) && near(p[4], [0.8, -0.7, 0.1]));
        let p = go(&[2], &still, [0.2, 0.3, 0.1], 0.0);
        assert!(near(p[2], [0.0, -0.7, 0.1]));
        // stops at the middle, and is still two points
        let p = go(&[4], &still, [-5.0, 0.0, 0.0], 0.0);
        assert!(p[4][0] > SAME && p[4][0] < 0.001 && twins(&p, 0)[4] == Some(0));
        // without a twin only one side moves
        let mut q = sheet();
        q.p[0][1] = -0.9;
        assert_eq!(twins_of(&q, Kind::Point, &[4, 3, 2], 0), [1, 2]);
        // edges and faces
        let q = cube();
        let right = q.f.iter().position(|f| f.iter().all(|c| q.p[c.0][0] == 1.0)).unwrap() as i32;
        let left = q.f.iter().position(|f| f.iter().all(|c| q.p[c.0][0] == -1.0)).unwrap() as i32;
        assert_eq!(twins_of(&q, Kind::Face, &[right], 0), [left]);
        assert_eq!(twins_of(&q, Kind::Face, &[right], 1), [right]);
        for (i, [a, b]) in edges(&q).into_iter().enumerate() {
            let [c, d] = edges(&q)[twins_of(&q, Kind::Edge, &[i as i32], 2)[0] as usize].map(|k| across(q.p[k], 2));
            assert!([c, d] == [q.p[a], q.p[b]] || [d, c] == [q.p[a], q.p[b]]);
        }
    }
}
