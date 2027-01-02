//! Drawing people. It is done in two steps:
//!   Look      once for each person: skin, underwear, clothes and hair are cut out of the model
//!   bend()    in people.rs, for every pose: moves the points of that to where the pieces are
use crate::{
    V3, cl, dot, mix,
    people::{Body, People, Stand, Who, at, bend, cross, value_at},
    sub,
};
use std::borrow::Cow;

/// how far down the hems are: on arms for tops
fn sleeve(top: &str) -> f64 {
    match top {
        "tank" => -0.12,
        "tee" => 0.62,
        "long" => 1.93,
        _ => 0.24,
    }
}
/// and on legs
fn leg_end(low: &str) -> f64 {
    match low {
        "long" => 1.9,
        "shorts" => 0.82,
        _ => 0.36,
    }
}
const COLLAR: f64 = 1.03;
const WAIST: f64 = 0.2;
/// the lowest hair, from the back of the head to the front
const HAIRLINE: [[f64; 2]; 9] =
    [[-1.0, 6.4], [-0.1, 6.6], [0.02, 7.0], [0.1, 7.5], [0.5, 7.52], [0.58, 7.3], [0.72, 7.6], [0.95, 7.95], [1.4, 8.1]];

// ---------- work on surfaces ----------
type List<'a> = Cow<'a, [f32]>;
/// The triangles t and, for each point: p its place in the model, n which way is out, r its place on the body that is
/// the same for all ages, w how much each piece moves it, and arm, leg and up as in Body
#[derive(Clone)]
pub struct Surface<'a> {
    pub t: Vec<u32>,
    pub p: List<'a>,
    pub n: List<'a>,
    pub r: List<'a>,
    pub w: List<'a>,
    pub arm: List<'a>,
    pub leg: List<'a>,
    pub up: List<'a>,
}
/// Which way each point of the triangles t is out, for the places p
pub fn out_of<T: Copy + Into<f64>>(t: &[u32], p: &[T]) -> Vec<f32> {
    let mut n = vec![0f32; p.len()];
    for t in t.as_chunks::<3>().0 {
        let [a, b, c] = t.map(|i| at(p, i));
        let way = cross(sub(b, a), sub(c, a));
        for i in t {
            for k in 0..3 {
                let v = &mut n[*i as usize * 3 + k];
                *v = (*v as f64 + way[k]) as f32;
            }
        }
    }
    for q in n.as_chunks_mut::<3>().0 {
        let v = q.map(f64::from);
        let l = crate::len(v);
        if l > 0.0 {
            *q = v.map(|v| (v / l) as f32);
        }
    }
    n
}
/// Collects new points between others. point(a, b, t) is the number of the one that is t of the way from a to b, and
/// the same one for triangles that share the side
#[derive(Default)]
struct Between {
    ends: Vec<(u32, u32, f64)>,
    known: crate::Numbers<u32>,
}
impl Between {
    fn point(&mut self, a: u32, b: u32, t: f64) -> u32 {
        *self.known.entry((a.min(b) as u64) << 32 | a.max(b) as u64).or_insert_with(|| {
            self.ends.push((a, b, t));
            self.ends.len() as u32 - 1
        })
    }
    /// the points of s, after `first` if there is anything
    fn on(&self, s: &Surface, first: bool, t: Vec<u32>) -> Surface<'static> {
        let list = |from: &[f32], n: usize| {
            let mut out = if first { from.to_vec() } else { Vec::with_capacity(self.ends.len() * n) };
            for (a, b, t) in &self.ends {
                let (a, b) = (&from[*a as usize * n..][..n], &from[*b as usize * n..][..n]);
                out.extend(a.iter().zip(b).map(|(a, b)| (*a as f64 + (*b as f64 - *a as f64) * t) as f32));
            }
            Cow::Owned(out)
        };
        Surface {
            t,
            p: list(&s.p, 3),
            n: list(&s.n, 3),
            r: list(&s.r, 3),
            w: list(&s.w, s.w.len() / s.up.len()),
            arm: list(&s.arm, 1),
            leg: list(&s.leg, 1),
            up: list(&s.up, 1),
        }
    }
}
/// Four triangles for each one, with new points in the middle of the sides
pub fn finer(s: &Surface) -> Surface<'static> {
    let mut new = Between::default();
    let mut t = Vec::with_capacity(s.t.len() * 4);
    let n = s.up.len() as u32;
    for q in s.t.as_chunks::<3>().0 {
        let [a, b, c] = *q;
        let [x, y, z] = [(a, b), (b, c), (c, a)].map(|(a, b)| n + new.point(a, b, 0.5));
        t.extend([a, x, z, x, b, y, z, y, c, x, y, z]);
    }
    new.on(s, true, t)
}
/// The surface where place(i) is above 0, cut off exactly there, and only with the points it uses
pub fn cut_out(s: &Surface, place: impl Fn(usize) -> f64) -> Surface<'static> {
    let high: Vec<f32> = (0..s.up.len()).map(|i| place(i) as f32).collect();
    let mut new = Between::default();
    let mut t = Vec::new();
    for q in s.t.as_chunks::<3>().0 {
        let mut side = [0; 4];
        let mut n = 0;
        let mut add = |p| {
            side[n] = p;
            n += 1;
        };
        for e in 0..3 {
            let (a, b) = (q[e], q[(e + 1) % 3]);
            let (x, y) = (high[a as usize] as f64, high[b as usize] as f64);
            if x > 0.0 {
                add(new.point(a, a, 0.0));
            }
            if (x > 0.0) != (y > 0.0) {
                add(new.point(a, b, x / (x - y)));
            }
        }
        for k in 2..n {
            t.extend([side[0], side[k - 1], side[k]]);
        }
    }
    new.on(s, false, t)
}
/// Evens out the numbers in a, n for each point, between points that share a side
pub fn blend(t: &[u32], a: &mut [f32], n: usize, times: usize) {
    for _ in 0..times {
        let mut s = vec![0f32; a.len()];
        let mut many = vec![0u32; a.len() / n];
        for q in t.as_chunks::<3>().0 {
            for (i, j) in [(q[0], q[1]), (q[1], q[2]), (q[2], q[0])].map(|(i, j)| (i as usize, j as usize)) {
                for k in 0..n {
                    s[i * n + k] += a[j * n + k];
                    s[j * n + k] += a[i * n + k];
                }
                many[i] += 1;
                many[j] += 1;
            }
        }
        for ((a, s), many) in a.chunks_exact_mut(n).zip(s.chunks_exact(n)).zip(many).filter(|q| q.1 > 0) {
            for (a, s) in a.iter_mut().zip(s) {
                *a = ((*a as f64 + *s as f64 / many as f64) / 2.0) as f32;
            }
        }
    }
}
/// three numbers for each corner, from three for each point
pub fn each_corner<T: Copy>(t: &[u32], p: &[T]) -> Vec<T> {
    t.iter().flat_map(|i| &p[*i as usize * 3..][..3]).copied().collect()
}

// ---------- what a person looks like ----------
/// The names of the parts. js/people/figure.js has the same order
pub const NAMES: [&str; 8] = ["skin", "top", "low", "shoe", "skirt", "hair", "lips", "lash"];
/// A part: the piece it belongs to, its name, and as in Surface. `rest` is r for each corner
pub struct Part {
    pub k: usize,
    pub name: &'static str,
    pub t: Vec<u32>,
    pub p: Vec<f32>,
    pub n: Vec<f32>,
    pub w: Vec<f32>,
    pub rest: Vec<f32>,
}
/// Most of the head, hands and feet never bends. Those parts are in `stiff`, so they need not be made again for each
/// pose
pub struct Look {
    pub stiff: Vec<Part>,
    pub soft: Vec<Part>,
}
type Where<'a> = &'a dyn Fn(usize) -> f64;
type Spot<'a> = &'a dyn Fn(f64, f64, f64) -> f64;

/// What the functions below need to draw person w
pub struct Tailor<'a> {
    d: &'a Body,
    w: &'a Who,
    v: &'a [f32],
    skin: Surface<'a>,
    /// the body of a grown-up without a top is skin and underwear
    bare_top: bool,
    bra: bool,
    briefs: bool,
}
impl Look {
    pub fn new(d: &Body, w: &Who, v: &[f32], bra: bool, briefs: bool) -> Look {
        let b = Tailor::new(d, w, v, bra, briefs);
        let mut l = Look { stiff: Vec::new(), soft: Vec::new() };
        b.skin(&mut l);
        b.head(&mut l.stiff);
        b.underwear(&mut l.soft);
        b.clothes(&mut l.soft);
        l
    }
}
impl<'a> Tailor<'a> {
    pub fn new(d: &'a Body, w: &'a Who, v: &'a [f32], bra: bool, briefs: bool) -> Tailor<'a> {
        let skin = surface(d, d.part("skin"), Cow::Borrowed(&v[..d.n * 3]));
        Tailor { d, w, v, skin, bare_top: w.grown() && w.top == "none", bra, briefs }
    }
    fn of(&self, part: &str) -> Surface<'a> {
        surface(self.d, self.d.part(part), Cow::Borrowed(&self.v[..self.d.n * 3]))
    }
    /// Adds the part of a surface where place(i) is above 0, far(i) outside it. The light follows the new shape. With
    /// `same_light` it follows n, for triangles that are only some of them, or else it would show where they end
    fn layer(&self, to: &mut Vec<Part>, k: &str, name: &'static str, s: &Surface, place: Where, far: Where, same_light: bool) {
        let mut p = s.p.to_vec();
        for (i, (p, n)) in p.as_chunks_mut::<3>().0.iter_mut().zip(s.n.as_chunks::<3>().0).enumerate() {
            let d = far(i);
            for c in 0..3 {
                p[c] = (p[c] as f64 + n[c] as f64 * d) as f32;
            }
        }
        let n = if same_light { s.n.clone() } else { Cow::Owned(out_of(&s.t, &p)) };
        let q = cut_out(&Surface { p: Cow::Owned(p), n, ..s.clone() }, place);
        if !q.t.is_empty() {
            let rest = each_corner(&q.t, &q.r);
            let k = self.d.piece(k);
            to.push(Part { k, name, t: q.t, p: q.p.into_owned(), n: q.n.into_owned(), w: q.w.into_owned(), rest });
        }
    }
    fn arm(&self, i: usize) -> f64 {
        self.d.arm[i] as f64
    }
    fn leg(&self, i: usize) -> f64 {
        self.d.leg[i] as f64
    }
    fn up(&self, i: usize) -> f64 {
        self.d.up[i] as f64
    }
    /// Where the skin of the arms and neck meets that of the body: -1 on the body, 1 past it. They slide in under each
    /// other there, so no edge shows
    fn seam(&self, i: usize) -> f64 {
        cl(((self.arm(i) - 0.05) * 4.0).max((self.up(i) - 0.97) * 14.0), -1.0, 1.0)
    }
    /// arms, legs, neck and head, a little further in than the hems
    fn skin(&self, l: &mut Look) {
        const UNDER: f64 = 0.12;
        let (sleeve, long, bare) = (sleeve(&self.w.top), leg_end(&self.w.low), self.bare_top);
        let barefoot = self.w.shoe == "none";
        let shown = |i: usize| {
            let (arm, leg) = (self.arm(i), self.leg(i));
            let arms = match bare {
                true if leg < 0.1 => self.seam(i) + 0.9,
                true => -1.0,
                false => arm - sleeve + UNDER,
            };
            let legs = leg - long + UNDER;
            let legs = if barefoot { legs } else { legs.min(1.95 - leg) };
            let neck = if !bare && leg < 0.0 && arm < 0.0 { (self.up(i) - COLLAR) * 5.0 + 0.5 } else { -1.0 };
            arms.max(legs).max(neck)
        };
        let far = |i: usize| if bare && self.leg(i) < 0.1 { 0.03 * self.seam(i).min(0.0) } else { 0.0 };
        for (k, t) in &self.d.stiff {
            let s = Surface { t: t.clone(), ..self.skin.clone() };
            let (to, k) = k.map_or((&mut l.soft, "head"), |k| (&mut l.stiff, &self.d.pieces[k]));
            self.layer(to, k, "skin", &s, &shown, &far, true);
        }
    }
    /// The suit, moved in to where the skin is. In the middle of the body, where there is no skin, it moves as much as
    /// it usually does
    pub fn tight_suit(&self) -> Surface<'a> {
        const USUAL: f64 = -0.08;
        let suit = self.of("tights");
        let mut p = suit.p.to_vec();
        for (i, (j, near)) in &self.d.under {
            let n = at(&suit.n, *i);
            let gap = dot(sub(at(&self.skin.p, *j), at(&suit.p, *i)), at(&self.skin.n, *j));
            let far = USUAL + near * (cl(gap, -0.25, 0.05) - USUAL);
            for c in 0..3 {
                let v = &mut p[*i as usize * 3 + c];
                *v = (*v as f64 + n[c] * far) as f32;
            }
        }
        surface(self.d, &suit.t, Cow::Owned(p))
    }
    /// What a grown-up has on where no clothes are chosen. There is no body under it, so under underwear of one's own
    /// it stays, but small and in the same color
    fn underwear(&self, soft: &mut Vec<Part>) {
        let bare_legs = self.w.grown() && self.w.low == "none";
        if !self.bare_top && !bare_legs {
            return;
        }
        let suit = self.tight_suit();
        let still: Where = &|_| 0.0;
        if self.bare_top {
            self.torso(soft, &suit);
            if self.w.sex == "f" {
                self.sports_top(soft, &suit);
            }
        }
        let edge = leg_end("none");
        if bare_legs && self.briefs {
            let middle = suit.t.iter().map(|i| at(&suit.r, *i)).filter(|r| r[0].abs() < 0.15);
            // as a whole number that is not negative, as it always was, or the edge would move in old scenes
            let low = middle.fold(f64::INFINITY, |a, r| a.min(r[1] as i32 as u32 as f64));
            // above 0 where small briefs are, which those of one's own cover
            let inside = |i: usize| {
                let [x, y, _] = at(&suit.r, i as u32);
                (y - low - 0.6 * (x.abs() - 0.3).max(0.0)).min(low + 0.55 - y)
            };
            let beside = |i: usize| (0.1 - inside(i)).min(edge + 0.04 - self.leg(i)).min((WAIST - self.up(i)) * 4.0);
            self.layer(soft, "hips", "low", &suit, &inside, still, true);
            self.layer(soft, "head", "skin", &suit, &beside, still, true);
        } else if bare_legs {
            let shown = |i: usize| (edge - self.leg(i)).min((WAIST - self.up(i)) * 4.0);
            self.layer(soft, "hips", "low", &suit, &shown, &|_| 0.04, true);
        }
    }
    /// Above 0 where the sports top is on surface s: a round neck and wide straps, or only a band that a bra covers
    fn in_top(&self, s: &Surface, i: usize) -> f64 {
        let ([x, _, z], up, arm) = (at(&s.r, i as u32), s.up[i] as f64, s.arm[i] as f64);
        if self.bra {
            ((up - 0.55) * 4.0).min(if z < 0.0 { 0.68 } else { 0.57 } * 4.0 - up * 4.0).min(-0.3 - arm)
        } else {
            ((up - 0.42) * 4.0).min((0.8 + 0.55 * x * x - up) * 4.0).min(-0.3 - arm)
        }
    }
    /// the skin between the neck, the arms and the waist. There is none under the underwear
    fn torso(&self, soft: &mut Vec<Part>, suit: &Surface) {
        let shown = |i: usize| {
            let beside = if self.w.sex == "f" { 0.1 - self.in_top(suit, i) } else { 9.0 };
            (0.9 - self.seam(i)).min((suit.up[i] as f64 - 0.14) * 4.0).min(beside)
        };
        // the same light as on the arms and neck where they meet
        let mut n = suit.n.to_vec();
        for (i, (j, near)) in &self.d.under {
            let f = near * cl(self.seam(*i as usize) + 1.0, 0.0, 1.0);
            let own = at(&self.skin.n, *j);
            for c in 0..3 {
                let v = &mut n[*i as usize * 3 + c];
                *v = (*v as f64 + (own[c] - *v as f64) * f) as f32;
            }
        }
        let s = Surface { n: Cow::Owned(n), ..suit.clone() };
        self.layer(soft, "head", "skin", &s, &shown, &|i| -0.03 * self.seam(i).max(0.0), true);
    }
    fn sports_top(&self, soft: &mut Vec<Part>, suit: &Surface) {
        let (mut whole, mut edge) = (Vec::new(), Vec::new());
        for t in suit.t.as_chunks::<3>().0 {
            match t.iter().filter(|i| self.in_top(suit, **i as usize) > 0.0).count() {
                0 => {}
                3 => whole.extend(t),
                _ => edge.extend(t),
            }
        }
        // smaller triangles along the edge make a rounder neck
        let mut s = finer(&finer(&Surface { t: edge, ..suit.clone() }));
        whole.append(&mut s.t);
        s.t = whole;
        let far = if self.bra { 0.02 } else { 0.05 };
        self.layer(soft, "chest", "top", &s, &|i| self.in_top(&s, i), &|_| far, true);
    }
    /// the clothes that are chosen, and the suit of those who are not grown up
    fn clothes(&self, soft: &mut Vec<Part>) {
        let w = self.w;
        let t = self.d.part("tights");
        let skirt = w.low == "skirt" || w.low == "gown";
        let mut hanging = self.v[..self.d.n * 3].to_vec();
        blend(t, &mut hanging, 3, 5);
        // `even` is how evenly it hangs at each point, from 0 for tight to 1
        let mut cloth = |k: &str, name, even: Where, far: Where, place: Where| {
            let mix = |(i, (h, v)): (usize, (&f32, &f32))| (*v as f64 + (*h as f64 - *v as f64) * even(i / 3)) as f32;
            let p = hanging.iter().zip(self.v).enumerate().map(mix).collect();
            self.layer(soft, k, name, &surface(self.d, t, Cow::Owned(p)), place, far, false);
        };
        if !w.grown() || w.low != "none" {
            let wide = w.low == "long" || w.low == "shorts";
            let long = leg_end(&w.low);
            let far = |i: usize| match w.low.as_str() {
                "long" => 0.09 + 0.13 * cl(self.leg(i), 0.0, 1.6),
                "shorts" => 0.09 + 0.2 * cl(self.leg(i), 0.0, 1.0),
                _ => 0.03,
            };
            let even = |i: usize| if wide { cl(self.leg(i) * 3.0, 0.0, 1.0) } else { 0.9 };
            cloth("hips", "low", &even, &far, &|i| (long - self.leg(i)).min((WAIST - self.up(i)) * 4.0));
        }
        if !self.bare_top {
            let loose = w.top == "tee" || w.top == "long";
            let from = match loose {
                _ if skirt => 0.2,
                true => 0.02,
                false => 0.13,
            };
            let end = sleeve(&w.top);
            let even = |i: usize| if loose { cl((self.up(i) - 0.25) * 5.0, 0.0, 1.0) } else { 0.5 };
            let far = |i: usize| match loose {
                true => 0.12 + 0.06 * cl(self.arm(i), 0.0, 1.0) + 0.2 * cl(0.45 - self.up(i), 0.0, 0.45),
                false => 0.045,
            };
            let place = |i: usize| ((COLLAR - self.up(i)) * 4.0).min(end - self.arm(i)).min((self.up(i) - from) * 4.0);
            cloth("chest", "top", &even, &far, &place);
        }
        if w.shoe != "none" {
            cloth("foot.l", "shoe", &|_| 0.8, &|_| 0.1, &|i| self.leg(i) - 1.88);
        }
        if skirt {
            let end = if w.low == "gown" { 1.8 } else { 0.85 };
            self.layer(soft, "hips", "skirt", &self.of("skirt"), &|i| end - self.leg(i), &|_| 0.08, false);
        }
    }
    /// Something that grows out of the skin of the head where `place`, a function of x, y and z in the model, is above
    /// 0. `x` is how far from the middle, and the face is where z is below 0
    fn grow(&self, stiff: &mut Vec<Part>, name: &'static str, place: Spot, far: &dyn Fn(f64, V3) -> f64, times: usize) {
        let mid = &self.d.middle;
        let high = |p: V3| place(p[0].abs(), p[1], p[2]);
        let near = |i: &u32| {
            let p = at(mid, *i);
            p[1] > 5.9 && self.arm(*i as usize) < 0.0 && high(p) > -0.4
        };
        let t = self.d.part("skin").as_chunks::<3>().0.iter().filter(|t| t.iter().any(near)).flatten().copied().collect();
        let mut s = Surface { t, ..self.skin.clone() };
        // smaller triangles, for a rounder edge
        for _ in 0..times {
            s = finer(&s);
        }
        let of = |i: usize| at(&s.r, i as u32);
        self.layer(stiff, "head", name, &s, &|i| high(of(i)), &|i| far(cl(high(of(i)), 0.0, 1.0), of(i)), false);
    }
    /// Eyebrows, lips, hair and beard
    fn head(&self, stiff: &mut Vec<Part>) {
        let [eye_x, eye_y, _] = self.d.joint(&self.d.middle, "eye.l");
        // 1 in the middle of an oval, and 0 at its edge
        let oval = |x: f64, y: f64, wide: f64, high: f64| 1.0 - (x / wide).powi(2) - (y / high).powi(2);
        let brow = |x: f64, y: f64, z: f64| match z < -0.5 {
            true => oval(x - eye_x - 0.03, y - eye_y - 0.27 + 0.6 * (x - eye_x).powi(2), 0.25, 0.03),
            false => -9.0,
        };
        self.grow(stiff, "hair", &brow, &|_, _| 0.012, 2);
        let lips = |x: f64, y: f64, z: f64| if z < -1.1 { oval(x, y - 6.725, 0.27, 0.075) } else { -9.0 };
        self.grow(stiff, "lips", &lips, &|_, _| 0.004, 2);
        let hair = self.w.hair.as_str();
        if hair != "none" {
            let above = |_: f64, y: f64, z: f64| {
                let y1 = y - value_at(&HAIRLINE, -z);
                if hair == "thin" { y1.min(7.75 - y) } else { y1 }
            };
            let thick = match hair {
                "curly" => 0.3,
                "long" => 0.2,
                "short" => 0.16,
                "thin" => 0.07,
                _ => 0.12,
            };
            let waves = |[x, y, z]: V3| match hair {
                "curly" => 1.0 + 0.35 * (x * 17.0).sin() * (y * 17.0).sin() * (z * 17.0).sin(),
                _ => 1.0 + 0.12 * (x.atan2(z + 0.2) * 40.0).sin(),
            };
            self.grow(stiff, "hair", &above, &|g, p| 0.02 + thick * (g * 3.0).min(1.0) * waves(p), 2);
        }
        if self.w.face == "beard" || self.w.face == "both" {
            let beard = |x: f64, y: f64, z: f64| match z < -0.35 {
                true => (6.85 - y + 0.5 * cl(x - 0.35, 0.0, 0.6)).min(y - 6.25).min(9.0),
                false => -9.0,
            };
            self.grow(stiff, "hair", &beard, &|g, _| 0.02 + 0.1 * (g * 4.0).min(1.0), 1);
        }
        self.layer(stiff, "head", "lash", &self.of("lash"), &|_| 1.0, &|_| 0.0, false);
        if hair == "long" {
            let place = |i: usize| {
                let [_, y, z] = at(&self.d.middle, i as u32);
                (y - 4.9).min(0.35 + z)
            };
            self.layer(stiff, "head", "hair", &self.of("hair"), &place, &|_| 0.1, false);
        }
    }
}
/// the triangles t of the body, with its points at p
pub fn surface<'a>(d: &'a Body, t: &[u32], p: List<'a>) -> Surface<'a> {
    Surface {
        t: t.to_vec(),
        n: Cow::Owned(out_of(t, &p)),
        p,
        r: Cow::Borrowed(&d.middle[..d.n * 3]),
        w: Cow::Borrowed(&d.w),
        arm: Cow::Borrowed(&d.arm),
        leg: Cow::Borrowed(&d.leg),
        up: Cow::Borrowed(&d.up),
    }
}

// ---------- ready to be a shape ----------
/// Triangles from -1 to 1 around their middle c, where 1 is `half`, with a direction for each corner if there is any
pub struct Boxed {
    pub k: usize,
    pub name: &'static str,
    pub c: V3,
    pub half: V3,
    pub tris: Vec<V3>,
    pub out: Vec<V3>,
    pub rest: Vec<f32>,
}
impl Boxed {
    pub fn new(k: usize, name: &'static str, t: &[u32], p: &[f32], n: &[f32], rest: Vec<f32>) -> Boxed {
        let (mut lo, mut hi) = ([1e9f64; 3], [-1e9f64; 3]);
        for q in p.as_chunks::<3>().0 {
            for k in 0..3 {
                lo[k] = lo[k].min(q[k] as f64);
                hi[k] = hi[k].max(q[k] as f64);
            }
        }
        let c = mix(lo, hi, 0.5);
        let half = sub(hi, c).map(|v| v.max(1e-3));
        let own = |i: &u32| {
            let q = at(p, *i);
            [0, 1, 2].map(|k| ((q[k] - c[k]) / half[k]) as f32 as f64)
        };
        let out = if n.is_empty() { Vec::new() } else { t.iter().map(|i| at(n, *i)).collect() };
        Boxed { k, name, c, half, tris: t.iter().map(own).collect(), out, rest }
    }
}
impl People {
    /// What never bends, made in the numbers of the piece it is on
    pub fn still(&mut self, w: &Who, bra: bool, briefs: bool) -> Vec<Boxed> {
        let (look, form) = (self.look(w, bra, briefs), self.form(w));
        let hips = form.at[0].c;
        let away: Vec<V3> = form.at.iter().map(|q| sub(q.c, hips)).collect();
        let bones = form.bones(&Stand { m: away.iter().map(|p| (crate::people::ONE, *p)).collect(), f: 1.0 });
        let part = |q: &Part| {
            let mut p = bend(&q.p, &q.w, &bones, false);
            for (i, v) in p.iter_mut().enumerate() {
                *v = (*v as f64 - away[q.k][i % 3]) as f32;
            }
            Boxed::new(q.k, q.name, &q.t, &p, &bend(&q.n, &q.w, &bones, true), q.rest.clone())
        };
        look.stiff.iter().map(part).collect()
    }
    /// The rest, seen from the hips
    pub fn moving(&mut self, w: &Who, bra: bool, briefs: bool, stand: &Stand) -> Vec<Boxed> {
        let (look, bones) = (self.look(w, bra, briefs), self.form(w).bones(stand));
        let part = |q: &Part| {
            let [p, n] = [(&q.p, false), (&q.n, true)].map(|(p, way)| bend(p, &q.w, &bones, way));
            Boxed::new(q.k, q.name, &q.t, &p, &n, q.rest.clone())
        };
        look.soft.iter().map(part).collect()
    }
}
