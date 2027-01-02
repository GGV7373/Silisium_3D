//! Clothes of one's own. Any model can be worn: every point of it is tied to the body near it, so it bends with the
//! arms and legs and fits another age. See js/people/clothes.js
use crate::{
    Numbers, V3, along, bounds, cl, dot,
    figure::{Boxed, Tailor, blend, out_of},
    mix,
    people::{Body, Bone, Form, M3, People, Stand, Who, at, bend, cross},
    sub, turn,
};
use std::{
    collections::{HashMap, HashSet},
    rc::Rc,
};

/// A garment as it was when it was put on
pub struct Garment<'a> {
    pub tris: &'a [V3],
    /// where it was, seen from the hips
    pub p: V3,
    pub r: M3,
    pub s: V3,
    /// how much looser it is, and how far it lies over other clothes
    pub out: f64,
    pub over: f64,
    /// underwear, which lies on the skin as it is drawn. That is further in than the suit
    pub under: bool,
    pub bra: bool,
}
/// A garment that is tied to a body
pub struct Tied {
    under: bool,
    t: Vec<u32>,
    /// how much each piece moves each point
    w: Vec<f32>,
    /// where the points are on the model
    rest: Vec<f32>,
    /// the four closest points of the body, and how much each counts
    near: Vec<[u32; 4]>,
    far: Vec<[f32; 4]>,
    /// its corners, for paint
    local: Vec<f32>,
    form: Rc<Form>,
}
/// Where the points of the body and the suit are when it stands like the bones
pub fn points(d: &Body, bones: &[Bone], v: &[f32]) -> Vec<f32> {
    bend(&v[..d.n * 3], &d.w, bones, false)
}
/// all the triangles of the body and the suit, and the points in them
fn whole(d: &Body) -> (Vec<u32>, Vec<u32>) {
    let t = [d.part("tights"), d.part("skin")].concat();
    let mut had = vec![false; d.n];
    let ids = t.iter().copied().filter(|i| !std::mem::replace(&mut had[*i as usize], true)).collect();
    (t, ids)
}
/// Takes the wrinkles out of the cloth with points x. Its edges stay where they are, and every second step goes back
/// out, so it does not shrink
fn iron(t: &[u32], x: &mut [V3]) {
    let sides: HashSet<(u32, u32)> = t.as_chunks::<3>().0.iter().flat_map(|q| [(q[0], q[1]), (q[1], q[2]), (q[2], q[0])]).collect();
    let mut edge = vec![false; x.len()];
    for (a, b) in &sides {
        if !sides.contains(&(*b, *a)) {
            edge[*a as usize] = true;
            edge[*b as usize] = true;
        }
    }
    for k in 0..60 {
        let mut to: Vec<f32> = x.iter().flatten().map(|v| *v as f32).collect();
        blend(t, &mut to, 3, 1);
        let f = if k % 2 == 1 { -1.04 } else { 1.0 };
        for (i, q) in x.iter_mut().enumerate().filter(|q| !edge[q.0]) {
            *q = mix(*q, at(&to, i as u32), f);
        }
    }
}
/// x where a x = b
fn solve(a: &M3, b: V3) -> V3 {
    let [r, s, t] = [0, 3, 6].map(|i| [a[i], a[i + 1], a[i + 2]]);
    let (st, tr, rs) = (cross(s, t), cross(t, r), cross(r, s));
    let det = dot(r, st);
    // twisted so much that it is flat: leave it where it is
    if det.abs() < 1e-12 {
        return b;
    }
    [0, 1, 2].map(|i| (st[i] * b[0] + tr[i] * b[1] + rs[i] * b[2]) / det)
}
impl People {
    pub fn tie(&mut self, who: &Who, stand: &Stand, g: &Garment) -> Tied {
        let form = self.form(who);
        let d = &self.body;
        let mut ids = HashMap::new();
        let mut x: Vec<V3> = Vec::new();
        let t: Vec<u32> = g.tris.iter().map(|q| {
            *ids.entry(q.map(|v| (v * 1e4 + 0.5).floor() as i64)).or_insert_with(|| {
                x.push(along(g.p, turn(&g.r, [q[0] * g.s[0], q[1] * g.s[1], q[2] * g.s[2]]), 1.0));
                x.len() as u32 - 1
            })
        }).collect();
        let bones = form.bones(stand);
        let p = if g.under {
            points(d, &bones, &Tailor::new(d, who, &form.v, false, false).tight_suit().p)
        } else {
            points(d, &bones, &form.v)
        };
        let (body, on_body) = whole(d);
        let faces = out_of(&body, &p);
        let size = form.u * stand.f; // 1 in the model
        let (n, m) = (x.len(), d.pieces.len());
        // the points of the body in boxes, so only those close by are looked at
        let cell = size * 0.5;
        let mut grid: Numbers<Vec<u32>> = Numbers::default();
        let key = |q: [i64; 3]| q.iter().fold(0, |a, v| a << 21 | (v + (1 << 20)) as u64 & 0x1f_ffff);
        for i in &on_body {
            // the hands beside the hips do not pull at underwear
            if !(g.under && d.arm[*i as usize] > 0.2) {
                grid.entry(key(at(&p, *i).map(|v| (v / cell).floor() as i64))).or_default().push(*i);
            }
        }
        let own = out_of(&t, x.as_flattened());
        let mut w = vec![0f32; n * m];
        let (mut near, mut far) = (vec![[0; 4]; n], vec![[0f32; 4]; n]);
        let (mut push, mut ways, mut need) = (vec![0f32; n * 3], vec![0f32; n * 3], vec![0f32; n]);
        for v in 0..n {
            let (q, face) = (x[v], at(&own, v as u32));
            let best = closest(&grid, key, q, face, cell, &p, &faces, on_body[0]);
            let all: f64 = best.iter().map(|q| 1.0 / (q.0 + 1e-6)).sum();
            // What is inside the body comes out, and what lies deeper stays below the rest of the cloth. Of the closest
            // points together, or the cloth gets wrinkles
            let (mut way, mut deep) = ([0.0; 3], 0.0);
            for (k, (dist, i)) in best.iter().enumerate() {
                near[v][k] = *i;
                let share = 1.0 / (dist + 1e-6) / all;
                far[v][k] = share as f32;
                let b = &d.bones[*i as usize * 8..][..8];
                for c in 0..4 {
                    let w = &mut w[v * m + b[c] as usize];
                    *w = (*w as f64 + share * b[c + 4] as f64 / 255.0) as f32;
                }
                let (out, share, away) = (at(&faces, *i), far[v][k] as f64, sub(q, at(&p, *i)));
                for c in 0..3 {
                    way[c] += share * out[c];
                    deep += share * out[c] * away[c] / size;
                }
            }
            let (skin, soft) = if g.under { (0.015, 0.015) } else { (0.06, 0.05) };
            let to = if deep < skin + soft {
                skin + soft * ((deep - skin - soft) / soft).exp()
            } else if g.under {
                skin + soft
            } else {
                deep
            };
            let f = (to - deep + g.out + g.over) * size;
            for c in 0..3 {
                push[v * 3 + c] = (way[c] * f) as f32;
                ways[v * 3 + c] = way[c] as f32;
            }
            need[v] = f as f32;
        }
        // neighbors move alike, or the cloth gets bumps
        blend(&t, &mut push, 3, if g.under { 40 } else { 20 });
        // but what must come out of the body still does. A bra has room enough, and stays smooth
        for _ in 0..if g.bra { 0 } else { 4 } {
            for v in 0..n {
                let (need, way) = (need[v] as f64, at(&ways, v as u32));
                let d = need - dot(at(&push, v as u32), way);
                if need > 0.0 && d > 0.0 {
                    for c in 0..3 {
                        push[v * 3 + c] = (push[v * 3 + c] as f64 + way[c] * d) as f32;
                    }
                }
            }
            blend(&t, &mut push, 3, 2);
        }
        for (x, p) in x.iter_mut().flatten().zip(&push) {
            *x += *p as f64;
        }
        if g.under && g.over == 0.0 {
            iron(&t, &mut x);
        }
        blend(&t, &mut w, m, 6);
        let mut rest = Vec::with_capacity(n * 3);
        for (x, w) in x.iter().zip(w.chunks_exact_mut(m)) {
            let (mut a, mut d) = ([0.0; 9], [0.0; 3]);
            let all: f64 = w.iter().map(|v| *v as f64).sum();
            for (w, (ba, bd)) in w.iter_mut().zip(&bones) {
                let g = *w as f64 / if all == 0.0 { 1.0 } else { all };
                *w = g as f32;
                if g != 0.0 {
                    for c in 0..9 {
                        a[c] += g * ba[c];
                    }
                    d = along(d, *bd, g);
                }
            }
            rest.extend(solve(&a, sub(*x, d)).map(|v| v as f32));
        }
        let local = g.tris.iter().flatten().map(|v| *v as f32).collect();
        Tied { under: g.under, t, w, rest, near, far, local, form }
    }
    /// A garment on person w, seen from the hips. Underwear is only shown on grown-ups
    pub fn worn(&mut self, q: &Tied, w: &Who, stand: &Stand) -> Option<Boxed> {
        if q.under && !w.grown() {
            return None;
        }
        let form = self.form(w);
        let mut p = q.rest.clone();
        if form.v != q.form.v {
            // how far this body is from the one it was tied to
            let mut gap = vec![0f32; p.len()];
            for ((gap, near), far) in gap.as_chunks_mut::<3>().0.iter_mut().zip(&q.near).zip(&q.far) {
                for (i, f) in near.iter().zip(far) {
                    let d = sub(at(&form.v, *i), at(&q.form.v, *i));
                    for c in 0..3 {
                        gap[c] = (gap[c] as f64 + *f as f64 * d[c]) as f32;
                    }
                }
            }
            blend(&q.t, &mut gap, 3, 4);
            p.iter_mut().zip(gap).for_each(|(p, g)| *p += g);
        }
        Some(Boxed::new(0, "", &q.t, &bend(&p, &q.w, &form.bones(stand), false), &[], q.local.clone()))
    }
}
/// The four points of the body that are closest to q, with how far away they are, squared
#[allow(clippy::too_many_arguments)]
fn closest(
    grid: &Numbers<Vec<u32>>, key: impl Fn([i64; 3]) -> u64, q: V3, face: V3, cell: f64, p: &[f32], faces: &[f32], any: u32,
) -> Vec<(f64, u32)> {
    let [x, y, z] = q.map(|v| (v / cell).floor() as i64);
    let mut best: Vec<(f64, u32)> = Vec::with_capacity(5);
    for r in 0..40i64 {
        for a in -r..=r {
            for b in -r..=r {
                let side = a.abs() == r || b.abs() == r;
                for c in (-r..=r).step_by(if side { 1 } else { 2 * r as usize }) {
                    for i in grid.get(&key([x + a, y + b, z + c])).into_iter().flatten() {
                        // what faces the other way is probably the body beside a sleeve, and not the arm in it
                        let away = if dot(at(faces, *i), face) < 0.0 { 4.0 } else { 1.0 };
                        let gap = sub(at(p, *i), q);
                        let d = dot(gap, gap) * away;
                        if best.len() < 4 || d < best[3].0 {
                            best.insert(best.iter().position(|q| q.0 > d).unwrap_or(best.len()), (d, *i));
                            best.truncate(4);
                        }
                    }
                }
            }
        }
        if best.len() == 4 && best[3].0 <= (r as f64 * cell).powi(2) {
            break;
        }
    }
    if best.is_empty() { vec![(1.0, any)] } else { best }
}

// ---------- finding the place ----------
/// Where the clothes go and how large they are, see PLACES in js/people/clothes.js
pub struct Fit<'a> {
    pub on: &'a str,
    pub size: f64,
    /// how far it is moved: sideways, up and ahead
    pub side: f64,
    pub up: f64,
    pub ahead: f64,
}
/// A point p of the garment goes to `to` + (p - `from`) * `big`. If it has sleeves, `arms` is how far up the arms
/// must be, in degrees
pub struct Fitted {
    pub big: f64,
    pub from: V3,
    pub to: V3,
    pub arms: Option<f64>,
}
/// if point i of the body is where these clothes go
fn is_there(on: &str, d: &Body, i: u32) -> bool {
    let i = i as usize;
    let (up, arm, leg) = (d.up[i] as f64, d.arm[i] as f64, d.leg[i] as f64);
    match on {
        "low" => arm < 0.0 && up < 0.22 && leg < 1.9,
        "all" => up < 1.02 && leg < 1.9,
        "hat" | "head" => up > 1.25 && arm < 0.0,
        "feet" => leg > 1.85,
        "bust" => up > 0.4 && up < 0.75 && arm < -0.5,
        "hips" => arm < 0.0 && up < 0.2 && leg < 0.4,
        _ => up > 0.02 && up < 1.02 && arm < 0.3,
    }
}
/// How high the front of a bra is, or the lowest point between the legs, for points around the middle
fn level(on: &str, p: &[V3]) -> f64 {
    let wide = p.iter().fold(0.0, |a: f64, q| a.max(q[0].abs()));
    if on == "hips" {
        return p.iter().filter(|q| q[0].abs() < wide * 0.06).fold(f64::INFINITY, |a, q| a.min(q[1]));
    }
    let front = p.iter().fold(f64::INFINITY, |a, q| a.min(q[2]));
    let a: Vec<f64> = p.iter().filter(|q| q[2] < front * 0.96).map(|q| q[1]).collect();
    a.iter().sum::<f64>() / a.len() as f64
}
fn or1(v: f64) -> f64 {
    if v == 0.0 { 1.0 } else { v }
}
/// How wide some numbers are
fn wide(a: impl Iterator<Item = f64>) -> f64 {
    let (lo, hi) = a.fold((1e9f64, -1e9f64), |(lo, hi), v| (lo.min(v), hi.max(v)));
    hi - lo
}
impl People {
    /// Finds the place for the points x of a garment, on a body that stands like this
    pub fn fit(&mut self, who: &Who, stand: &Stand, x: &[V3], fit: &Fit) -> Fitted {
        let form = self.form(who);
        let d = &self.body;
        let on = fit.on;
        let p = points(d, &form.bones(stand), &form.v);
        let (_, ids) = whole(d);
        let there: Vec<V3> = ids.iter().filter(|i| is_there(on, d, **i)).map(|i| at(&p, *i)).collect();
        let (body, own) = (bounds(there.iter()), bounds(x.iter()));
        let tall = |b: &[V3; 2], k: usize| b[1][k] - b[0][k];
        // which side decides the size. Underwear is as wide as the body there, however high it is
        let side = match on {
            "hat" | "head" | "bust" | "hips" => 0,
            "feet" => 2,
            _ => 1,
        };
        let high = tall(&body, side) / or1(tall(&own, side));
        // How much larger it must be to go around the body: at the waist for what is worn below, and else at the chest,
        // from front to back, where sleeves do not count. For other places it is not known
        let girth = if ["top", "low", "all"].contains(&on) {
            let low = on == "low";
            let c = if low { 0 } else { 2 };
            let from = own[1][1] - tall(&own, 1) * if low { 0.15 } else { 0.5 };
            let around = |i: &&u32| {
                let (up, arm) = (d.up[**i as usize] as f64, d.arm[**i as usize]);
                arm < 0.0 && if low { up > 0.1 && up < 0.22 } else { up > 0.3 && up < 0.9 }
            };
            wide(ids.iter().filter(around).map(|i| at(&p, *i)[c])) / or1(wide(x.iter().filter(|p| p[1] > from).map(|p| p[c])))
        } else {
            f64::INFINITY
        };
        // shorts, a crop top or a short dress are not made longer: they are as wide as the body
        let short = high > girth * 1.5;
        let big = if short { girth } else { high } * 1.04 * fit.size;
        let from = mix(own[0], own[1], 0.5);
        let mut to = along(mix(body[0], body[1], 0.5), [fit.side, fit.up, -fit.ahead], 1.0);
        // a hat stands on the head, a little down on it
        if on == "hat" {
            to[1] = body[0][1] + tall(&body, 1) * 0.7 + tall(&own, 1) * big / 2.0 + fit.up;
        }
        if short {
            to[1] = body[1][1] + 0.02 * tall(&body, 1) - tall(&own, 1) * big / 2.0 + fit.up;
        }
        if on == "bust" || on == "hips" {
            let level = |q: &[V3], b: &[V3; 2]| {
                let m = mix(b[0], b[1], 0.5);
                level(on, &q.iter().map(|p| [p[0] - m[0], p[1], p[2] - m[2]]).collect::<Vec<_>>())
            };
            to[1] = level(&there, &body) + (from[1] - level(x, &own)) * big + fit.up;
        }
        let mut arms = None;
        if on == "top" || on == "all" {
            // the ends of the sleeves tell how the arms were when it was made
            let s = sub(form.at[d.piece("arm.l")].joint, form.at[0].c);
            let y: Vec<V3> = x.iter().map(|p| along(to, sub(*p, from), big)).collect();
            let [lo, hi] = bounds(y.iter());
            if lo[0].abs().max(hi[0].abs()) > s[0].abs() * 1.35 {
                // from the shoulder to the middle of the end of the sleeve, a little closer each time
                let sleeve = y.iter().map(|p| [p[0].abs() - s[0].abs(), p[1] - s[1]]);
                let sleeve: Vec<[f64; 2]> = sleeve.filter(|p| p[0] > s[0].abs() * 0.1).collect();
                let mut deg: f64 = 45.0;
                for _ in 0..6 {
                    let (sin, cos) = deg.to_radians().sin_cos();
                    let along = |p: &[f64; 2]| p[0] * sin - p[1] * cos;
                    let far = sleeve.iter().fold(0.0, |a: f64, p| a.max(along(p))) * 0.9;
                    let ends: Vec<_> = sleeve.iter().filter(|p| along(p) > far).collect();
                    let [x, y] = [0, 1].map(|c| ends.iter().map(|p| p[c]).sum::<f64>() / ends.len() as f64);
                    if !ends.is_empty() {
                        deg = cl(x.atan2(-y).to_degrees(), 6.0, 120.0);
                    }
                }
                arms = Some(deg);
            }
        }
        Fitted { big, from, to, arms }
    }
    /// The body as an OBJ file, to make clothes around in another program. The hips are at `hips`
    pub fn obj(&mut self, who: &Who, stand: &Stand, hips: V3) -> String {
        let form = self.form(who);
        let d = &self.body;
        let p = points(d, &form.bones(stand), &form.v);
        let mut out = String::from("# A body from Silisium 3D, in meters. Make clothes around it, and save only the clothes\n");
        let mut faces = String::new();
        let mut ids = HashMap::new();
        for t in [d.part("skin"), d.part("tights")].concat().as_chunks::<3>().0 {
            faces += "f";
            for i in t {
                let n = ids.len() + 1;
                let n = *ids.entry(*i).or_insert_with(|| {
                    let [x, y, z] = along(at(&p, *i), hips, 1.0);
                    out += &format!("v {x:.4} {y:.4} {z:.4}\n");
                    n
                });
                faces += &format!(" {n}");
            }
            faces += "\n";
        }
        out + &faces
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::people::tests::{body, standing, who};

    #[test]
    fn a_garment_stays_where_it_was_and_underwear_is_for_grown_ups() {
        let mut p = People::new(body());
        let w = who(30.0, "m");
        let m = standing(&p.form(&w));
        // a wide ring around the hips
        let ring = |i: usize, y: f64| {
            let (s, c) = (i as f64 / 16.0 * std::f64::consts::TAU).sin_cos();
            [s, y, c]
        };
        let tris: Vec<V3> = (0..16)
            .flat_map(|i| [ring(i, -1.0), ring(i, 1.0), ring(i + 1, 1.0), ring(i, -1.0), ring(i + 1, 1.0), ring(i + 1, -1.0)])
            .collect();
        let r = crate::people::ONE;
        for under in [false, true] {
            let g = Garment { tris: &tris, p: [0.0; 3], r, s: [1.2, 0.1, 1.2], out: 0.0, over: 0.0, under, bra: false };
            let q = p.tie(&w, &m, &g);
            for age in [3.0, 17.0, 17.99, 18.0, 40.0] {
                let w = who(age, "f");
                let m = standing(&p.form(&w));
                assert_eq!(p.worn(&q, &w, &m).is_some(), !under || age >= 18.0, "{age}");
            }
            let on = p.worn(&q, &w, &m).unwrap();
            if !under {
                assert!((on.half[0] - 1.2).abs() < 0.15 && on.c.iter().all(|v| v.abs() < 0.15), "{:?} {:?}", on.half, on.c);
            }
        }
    }
}
