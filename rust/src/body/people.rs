//! The body of a person: its shape for an age and a size, and where its pieces are. js/people/people.js puts the pieces
//! together, figure.rs draws the body around them, and clothes.rs ties clothes to it.
use crate::{V3, along, cl, dot, figure::Look, len, mix, rot_of, sub, times, turn};
use std::{collections::HashMap, rc::Rc};

pub type M3 = [f64; 9];
pub const ONE: M3 = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];

/// What was chosen for a person, see WHO in js/people/people.js
#[derive(Clone, PartialEq)]
pub struct Who {
    pub age: f64,
    pub tall: f64,
    pub wide: f64,
    pub grip: f64,
    /// "m" or "f"
    pub sex: String,
    pub hair: String,
    pub top: String,
    pub low: String,
    pub shoe: String,
    pub face: String,
}
impl Who {
    /// Nobody younger is shown in underwear, or with the body of a man or a woman
    pub fn grown(&self) -> bool {
        self.age >= 18.0
    }
    /// the settings that decide the shape of the body
    fn form(&self) -> ([f64; 4], &str) {
        ([self.age, self.tall, self.wide, self.grip], &self.sex)
    }
}
/// The model that all bodies come from: BODY in models/people/body.js, where 1 is about 11 cm
pub struct Body {
    /// how many points there are. After them come the joints
    pub n: usize,
    pub pieces: Vec<String>,
    /// how large an eye is
    pub eye: f64,
    joints: Vec<String>,
    /// the points for each age and size, and the hands from open to closed
    shapes: HashMap<String, Vec<f32>>,
    hands: Vec<Vec<f32>>,
    /// the triangles of "skin", "tights", "skirt", "hair" and "lash"
    parts: HashMap<String, Vec<u32>>,
    /// for each point: 4 pieces, and how much each moves it, from 0 to 255
    pub bones: Vec<u8>,
    /// the points between those of a young man and a young woman. A place there is the same for all bodies
    pub middle: Vec<f32>,
    /// how much each of the pieces moves each point
    pub w: Vec<f32>,
    // Where each point is on the body, for hems: `arm` is 1 at the elbow and 2 at the wrist, `leg` the same for the
    // knee and the ankle, and `up` goes from 0 at the hips to 1 at the neck
    pub arm: Vec<f32>,
    pub leg: Vec<f32>,
    pub up: Vec<f32>,
    /// The suit is a little outside the skin. For each of its points: the closest one of the skin, and how much that
    /// counts, since there is no skin in the middle of the body
    pub under: HashMap<u32, (u32, f64)>,
    /// the skin that only one piece moves, by the number of that piece, and first all the rest
    pub stiff: Vec<(Option<usize>, Vec<u32>)>,
}
/// Where a piece is when the arms and legs hang straight down
#[derive(Clone)]
pub struct At {
    /// the joint in the model, and here
    pub j: V3,
    pub joint: V3,
    /// how the model is turned there, without and with the thumbs ahead
    base: M3,
    a: M3,
    /// the middle, and half the size
    pub c: V3,
    pub s: V3,
}
/// What only depends on age, sex and size: the points of the model, how large 1 is there, and the pieces
pub struct Form {
    pub who: Who,
    pub v: Vec<f32>,
    pub u: f64,
    pub at: Vec<At>,
}
/// How the pieces of a person stand, seen from the hips: rotation and place, and how large the person is
pub struct Stand {
    pub m: Vec<(M3, V3)>,
    pub f: f64,
}
/// What moves the points of a piece: p in the model goes to A p + d
pub type Bone = (M3, V3);

/// The value at x on a line through [x, y] points
pub fn value_at(a: &[[f64; 2]], x: f64) -> f64 {
    let i = a.iter().rposition(|q| q[0] <= x).unwrap_or(0).min(a.len() - 2);
    let ([p, u], [q, v]) = (a[i], a[i + 1]);
    u + (v - u) * cl((x - p) / (q - p), 0.0, 1.0)
}
pub fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
/// Point i in a list of numbers
pub fn at<T: Copy + Into<f64>>(p: &[T], i: u32) -> V3 {
    let i = i as usize * 3;
    [p[i].into(), p[i + 1].into(), p[i + 2].into()]
}
/// The shortest turn from direction a to b
fn turn_to(a: V3, b: V3) -> M3 {
    let c = cross(a, b);
    let w = len(a) * len(b) + dot(a, b);
    let n = (dot(c, c) + w * w).sqrt();
    if n < 1e-9 {
        return [1.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, -1.0];
    }
    let [x, y, z, w] = [c[0] / n, c[1] / n, c[2] / n, w / n];
    [
        1.0 - 2.0 * (y * y + z * z),
        2.0 * (x * y - w * z),
        2.0 * (x * z + w * y),
        2.0 * (x * y + w * z),
        1.0 - 2.0 * (x * x + z * z),
        2.0 * (y * z - w * x),
        2.0 * (x * z - w * y),
        2.0 * (y * z + w * x),
        1.0 - 2.0 * (x * x + y * y),
    ]
}
fn un64(s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len() / 4 * 3);
    let (mut bits, mut n) = (0u32, 0);
    for c in s.bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => break,
        };
        bits = bits << 6 | v as u32;
        n += 6;
        if n >= 8 {
            n -= 8;
            out.push((bits >> n) as u8);
        }
    }
    out
}
/// what the piece hangs on
fn hangs(k: &str) -> Option<String> {
    let (n, side) = k.split_once('.').map_or((k, None), |(n, d)| (n, Some(d)));
    let up = match n {
        "chest" | "thigh" => "hips",
        "neck" | "arm" => "chest",
        "head" => "neck",
        "fore" => "arm",
        "hand" => "fore",
        "shin" => "thigh",
        "foot" => "shin",
        _ => return None,
    };
    let alone = up == "hips" || up == "chest";
    Some(side.filter(|_| !alone).map_or_else(|| up.into(), |d| format!("{up}.{d}")))
}

impl Body {
    /// Reads BODY, written as JSON
    pub fn read(json: &str) -> Option<Body> {
        let j: serde_json::Value = serde_json::from_str(json).ok()?;
        let n = j["n"].as_u64()? as usize;
        let size = j["size"].as_f64()?;
        let names = |k: &str| -> Option<Vec<String>> { j[k].as_array()?.iter().map(|v| Some(v.as_str()?.into())).collect() };
        // the model looks the other way
        let points = |v: &serde_json::Value| -> Option<Vec<f32>> {
            let b = un64(v.as_str()?);
            let all = b.as_chunks::<2>().0.iter().enumerate();
            Some(all.map(|(i, q)| (i16::from_le_bytes(*q) as f64 / 32767.0 * size * if i % 3 == 2 { -1.0 } else { 1.0 }) as f32).collect())
        };
        let quads = |v: &serde_json::Value| -> Option<Vec<u32>> {
            let b = un64(v.as_str()?);
            Some(b.as_chunks::<8>().0.iter().flat_map(|q| [0, 2, 1, 0, 3, 2].map(|c| u16::from_le_bytes([q[c * 2], q[c * 2 + 1]]) as u32)).collect())
        };
        let shapes: HashMap<_, _> = j["shapes"].as_object()?.iter().map(|(k, v)| Some((k.clone(), points(v)?))).collect::<Option<_>>()?;
        let middle = shapes["myoung"].iter().zip(&shapes["fyoung"]).map(|(a, b)| ((*a as f64 + *b as f64) / 2.0) as f32).collect();
        let mut b = Body {
            n,
            pieces: names("pieces")?,
            eye: j["eye"].as_f64()?,
            joints: names("joints")?,
            hands: j["hands"].as_array()?.iter().map(points).collect::<Option<_>>()?,
            parts: j["parts"].as_object()?.iter().map(|(k, v)| Some((k.clone(), quads(v)?))).collect::<Option<_>>()?,
            bones: un64(j["bones"].as_str()?),
            shapes,
            middle,
            w: Vec::new(),
            arm: Vec::new(),
            leg: Vec::new(),
            up: Vec::new(),
            under: HashMap::new(),
            stiff: vec![(None, Vec::new())],
        };
        b.hems();
        b.match_suit();
        for t in b.part("skin").to_vec().as_chunks::<3>().0 {
            let k = b.bones[t[0] as usize * 8];
            let alone = t.iter().all(|i| b.bones[*i as usize * 8] == k && b.bones[*i as usize * 8 + 4] > 253);
            let k = alone.then_some(k as usize);
            match b.stiff.iter_mut().find(|q| q.0 == k) {
                Some(q) => q.1.extend(t),
                None => b.stiff.push((k, t.to_vec())),
            }
        }
        Some(b)
    }
    pub fn part(&self, k: &str) -> &[u32] {
        &self.parts[k]
    }
    pub fn piece(&self, k: &str) -> usize {
        self.pieces.iter().position(|q| q == k).unwrap()
    }
    /// Where joint k is, for a body with the points p
    pub fn joint(&self, p: &[f32], k: &str) -> V3 {
        at(p, (self.n + self.joints.iter().position(|q| q == k).unwrap()) as u32)
    }
    /// How far point p is from a to b
    pub fn between(p: V3, a: V3, b: V3) -> f64 {
        dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a))
    }
    fn hems(&mut self) {
        let m = self.pieces.len();
        let [s, e, wr, h, k, a, neck] =
            ["arm.l", "fore.l", "hand.l", "thigh.l", "shin.l", "foot.l", "neck"].map(|k| self.joint(&self.middle, k));
        self.w = vec![0.0; self.n * m];
        for i in 0..self.n {
            let bones: [u8; 8] = self.bones[i * 8..][..8].try_into().unwrap();
            for q in 0..4 {
                let w = &mut self.w[i * m + bones[q] as usize];
                *w = (*w as f64 + bones[q + 4] as f64 / 255.0) as f32;
            }
            let part = |names: &[&str]| -> f64 {
                let own = (0..4).filter(|q| names.iter().any(|n| self.pieces[bones[*q] as usize].starts_with(n)));
                own.map(|q| bones[q + 4] as f64 / 255.0).sum()
            };
            let [x, y, z] = at(&self.middle, i as u32);
            let p = [x.abs(), y, z];
            let wa = part(&["arm", "fore", "hand"]);
            let on = if part(&["fore", "hand"]) > part(&["arm"]) {
                1.0 + Body::between(p, e, wr).max(0.0)
            } else {
                Body::between(p, s, e).min(1.0)
            };
            self.arm.push(on.min(wa * 4.0 - 1.0) as f32);
            self.leg.push(if wa > 0.3 {
                -1.0
            } else if y > k[1] {
                (h[1] - y) / (h[1] - k[1])
            } else {
                1.0 + (k[1] - y) / (k[1] - a[1])
            } as f32);
            self.up.push(if wa > 0.5 { 0.85 } else { (y - 0.25 * z - h[1]) / (neck[1] - h[1]) } as f32);
        }
    }
    fn match_suit(&mut self) {
        // further away than this it does not count, so only the boxes around a point are looked at
        const FAR: f64 = 0.35;
        let cell = |p: V3| p.map(|v| (v / FAR).floor() as i32);
        let mut near: HashMap<[i32; 3], Vec<u32>> = HashMap::new();
        let mut had = vec![false; self.n];
        for i in self.part("skin") {
            if !std::mem::replace(&mut had[*i as usize], true) {
                near.entry(cell(at(&self.middle, *i))).or_default().push(*i);
            }
        }
        for i in self.parts["tights"].iter() {
            let p = at(&self.middle, *i);
            let [a, b, c] = cell(p);
            let (mut best, mut far) = (0, FAR * FAR);
            for k in 0..27 {
                for j in near.get(&[a + k / 9 - 1, b + k / 3 % 3 - 1, c + k % 3 - 1]).into_iter().flatten() {
                    let d = sub(p, at(&self.middle, *j));
                    if dot(d, d) < far {
                        (best, far) = (*j, dot(d, d));
                    }
                }
            }
            self.under.insert(*i, (best, cl((FAR - far.sqrt()) / 0.15, 0.0, 1.0)));
        }
    }
    /// Only grown-ups get the shape of a man or a woman. Everybody younger grows towards the same plain body
    pub fn shape(&self, w: &Who) -> Vec<f32> {
        let sex = w.sex.as_str();
        let grow = if sex == "f" && !w.grown() { "m" } else { sex };
        let old = cl((w.age - 35.0) / 55.0, 0.0, 1.0);
        let t = cl((w.age - 10.0) / 9.0, 0.0, 1.0);
        let young = if w.age < 10.0 { cl((10.0 - w.age) / 9.0, 0.0, 1.0) } else { 0.0 };
        let mut out = vec![0f32; self.middle.len()];
        let mut add = |sex: &str, k: &str, f: f64| {
            if f != 0.0 {
                for (o, v) in out.iter_mut().zip(&self.shapes[&format!("{sex}{k}")]) {
                    *o = (*o as f64 + *v as f64 * f) as f32;
                }
            }
        };
        add(sex, "baby", young);
        add(sex, "child", (1.0 - young) * (1.0 - t));
        add(grow, "young", t * (1.0 - old));
        add(grow, "old", t * old);
        let (more, f) = if w.wide > 1.0 { ("max", (w.wide - 1.0) / 0.6) } else { ("min", (1.0 - w.wide) / 0.3) };
        for (sex, k, q) in [(sex, "child", 1.0 - t), (grow, "young", t)] {
            add(sex, &format!("{k}{more}"), q * f);
            add(sex, k, -q * f);
        }
        // the hands of a child are smaller
        let reach = |p: &[f32]| len(sub(self.joint(p, "hand.l"), self.joint(p, "fore.l")));
        let small = reach(&out) / reach(&self.hands[0]);
        let (a, b, x) = if w.grip < 0.4 { (0, 1, w.grip / 0.4) } else { (1, 2, (w.grip - 0.4) / 0.6) };
        let hand = |k: usize, i: usize| self.hands[k][i] as f64;
        for (i, v) in out.iter_mut().enumerate() {
            *v = (*v as f64 + (hand(a, i) + (hand(b, i) - hand(a, i)) * x - hand(0, i)) * small) as f32;
        }
        out
    }
    pub fn form(&self, w: &Who) -> Form {
        const HEIGHTS: [[f64; 2]; 8] =
            [[3.0, 0.54], [5.0, 0.62], [8.0, 0.73], [11.0, 0.83], [14.0, 0.93], [18.0, 1.0], [60.0, 1.0], [100.0, 0.95]];
        let v = self.shape(w);
        let high = if w.sex == "m" { 1.78 } else { 1.66 } * w.tall * value_at(&HEIGHTS, w.age);
        let ys = || self.part("skin").iter().map(|i| v[*i as usize * 3 + 1] as f64);
        let (lo, hi) = (ys().fold(1e9, f64::min), ys().fold(-1e9, f64::max));
        let u = high / (hi - lo);
        let joint = |k: &str| match k {
            "hips" => mix(self.joint(&v, "thigh.l"), self.joint(&v, "thigh.r"), 0.5),
            "chest" => self.joint(&v, "waist"),
            k => self.joint(&v, k),
        };
        let mut all: Vec<At> = Vec::new();
        for k in &self.pieces {
            let (n, d) = k.split_once('.').unwrap_or((k, ""));
            let up = hangs(k).map(|k| &all[self.piece(&k)]);
            let j = joint(k);
            let before = up.map_or(ONE, |u| u.base);
            let next = match n {
                "arm" => "fore",
                "fore" => "hand",
                "thigh" => "shin",
                "shin" => "foot",
                _ => "",
            };
            // arms and legs hang straight down
            let base = if !next.is_empty() {
                let way = turn(&before, sub(joint(&format!("{next}.{d}")), j));
                times(&turn_to(way, [0.0, -1.0, 0.0]), &before)
            } else if n == "hand" {
                before
            } else {
                ONE
            };
            // the thumbs point ahead
            let thumb = if n == "hand" { 32.0 } else { 16.0 } * if d == "l" { -1.0 } else { 1.0 };
            let a = if n == "fore" || n == "hand" { times(&rot_of(thumb, 0.0, 0.0), &base) } else { base };
            let joint = match up {
                Some(q) => along(q.joint, turn(&q.a, sub(j, q.j)), u),
                None => [j[0] * u, (j[1] - lo) * u, j[2] * u],
            };
            all.push(At { j, joint, base, a, c: [0.0; 3], s: [0.0; 3] });
        }
        let mut boxes = vec![([9.0; 3], [-9.0; 3]); all.len()];
        for i in self.part("skin").iter().chain(self.part("tights")) {
            let k = self.bones[*i as usize * 8] as usize;
            let q = &all[k];
            let p = along(q.joint, turn(&q.a, sub(at(&v, *i), q.j)), u);
            let (lo, hi) = &mut boxes[k];
            for c in 0..3 {
                lo[c] = p[c].min(lo[c]);
                hi[c] = p[c].max(hi[c]);
            }
        }
        // the feet are on the floor
        let floor = boxes[self.piece("foot.l")].0[1].min(boxes[self.piece("foot.r")].0[1]);
        for (q, (lo, hi)) in all.iter_mut().zip(boxes) {
            q.c = mix(lo, hi, 0.5);
            q.s = [0, 1, 2].map(|c| ((hi[c] - lo[c]) / 2.0).max(0.01));
            q.joint[1] -= floor;
            q.c[1] -= floor;
        }
        Form { who: w.clone(), v, u, at: all }
    }
}
impl Form {
    pub fn bones(&self, stand: &Stand) -> Vec<Bone> {
        let f = stand.f;
        let of = |(q, (r, p)): (&At, &(M3, V3))| {
            let a = times(r, &q.a).map(|v| v * self.u * f);
            let j = along(*p, turn(r, sub(q.joint, q.c)), f);
            (a, sub(j, turn(&a, q.j)))
        };
        self.at.iter().zip(&stand.m).map(of).collect()
    }
}
/// The points p where the pieces are, or with `way` the directions p turned the same way. `w` is how much each bone
/// moves each point
pub fn bend(p: &[f32], w: &[f32], bones: &[Bone], way: bool) -> Vec<f32> {
    let mut out = Vec::with_capacity(p.len());
    for (p, w) in p.as_chunks::<3>().0.iter().zip(w.chunks_exact(bones.len())) {
        let p = p.map(f64::from);
        let mut q = [0f32; 3];
        for ((a, d), g) in bones.iter().zip(w).filter(|b| *b.1 >= 1e-4) {
            let d = if way { [0.0; 3] } else { *d };
            for c in 0..3 {
                q[c] = (q[c] as f64 + *g as f64 * (a[c * 3] * p[0] + a[c * 3 + 1] * p[1] + a[c * 3 + 2] * p[2] + d[c])) as f32;
            }
        }
        out.extend(q);
    }
    out
}

/// The body, and what was made last
pub struct People {
    pub body: Body,
    forms: Vec<Rc<Form>>,
    looks: Vec<(Who, bool, bool, Rc<Look>)>,
}
impl People {
    pub fn new(body: Body) -> People {
        People { body, forms: Vec::new(), looks: Vec::new() }
    }
    pub fn form(&mut self, w: &Who) -> Rc<Form> {
        if let Some(f) = self.forms.iter().find(|f| f.who.form() == w.form()) {
            return f.clone();
        }
        let f = Rc::new(self.body.form(w));
        self.forms.push(f.clone());
        if self.forms.len() > 30 {
            self.forms.remove(0);
        }
        f
    }
    /// The parts of a person, where `bra` and `briefs` tell what underwear of one's own is worn
    pub fn look(&mut self, w: &Who, bra: bool, briefs: bool) -> Rc<Look> {
        if let Some(q) = self.looks.iter().find(|q| q.0 == *w && q.1 == bra && q.2 == briefs) {
            return q.3.clone();
        }
        let f = self.form(w);
        let l = Rc::new(Look::new(&self.body, w, &f.v, bra, briefs));
        self.looks.push((w.clone(), bra, briefs, l.clone()));
        if self.looks.len() > 30 {
            self.looks.remove(0);
        }
        l
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::figure::Boxed;

    pub fn body() -> Body {
        let js = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../models/people/body.js")).unwrap();
        Body::read(js.split_once("BODY = ").unwrap().1.trim_end().trim_end_matches(';')).unwrap()
    }
    pub fn who(age: f64, sex: &str) -> Who {
        let [hair, top, low, shoe, face] = ["short", "none", "none", "none", "none"].map(String::from);
        Who { age, tall: 1.0, wide: 1.5, grip: 0.0, sex: sex.into(), hair, top, low, shoe, face }
    }
    /// how a person stands with the arms down
    pub fn standing(f: &Form) -> Stand {
        Stand { m: f.at.iter().map(|q| (ONE, sub(q.c, f.at[0].c))).collect(), f: 1.0 }
    }

    #[test]
    fn only_grown_ups_have_the_body_of_one() {
        let mut b = body();
        let ages = |b: &Body| [3.0, 12.0, 17.0, 17.99].map(|age| b.shape(&who(age, "f")));
        let (before, grown) = (ages(&b), b.shape(&who(18.0, "f")));
        for (k, p) in b.shapes.iter_mut() {
            if ["fyoung", "fold"].iter().any(|n| k.starts_with(n)) {
                p.iter_mut().for_each(|v| *v += 1.0);
            }
        }
        assert!(ages(&b) == before, "a child has the body of a grown-up");
        assert!(b.shape(&who(18.0, "f")) != grown);
        let there = |i: &u32| {
            let i = *i as usize;
            b.arm[i] > -0.7 || b.leg[i] > 0.1 || b.up[i] > 0.7
        };
        assert!(b.part("skin").iter().all(there), "there is a body under the suit");
    }
    #[test]
    fn everybody_is_drawn_whole_and_children_wear_the_suit() {
        let mut p = People::new(body());
        let finite = |a: &[Boxed]| a.iter().all(|q| q.tris.iter().chain(&q.out).flatten().chain(&q.c).all(|v| v.is_finite()));
        for age in [3.0, 17.0, 18.0, 95.0] {
            for sex in ["m", "f"] {
                // the skin that shows without clothes, also if somebody asks for underwear of one's own
                let mut seen = Vec::new();
                for own in [false, true] {
                    let w = who(age, sex);
                    let l = p.look(&w, own, own);
                    seen.push(l.soft.iter().map(|q| (q.k, q.name, q.t.len())).collect::<Vec<_>>());
                    let on = |name| l.soft.iter().filter(|q| q.name == name).count();
                    if age < 18.0 {
                        assert_eq!((on("top"), on("low")), (1, 1), "the suit is gone at {age}");
                        assert!(on("skin") <= 1, "there is skin where the suit is at {age}");
                    } else {
                        assert_eq!((on("top"), on("low")), ((sex == "f") as usize, 1), "wrong underwear at {age}");
                    }
                }
                assert!(age >= 18.0 || seen[0] == seen[1], "a child has other clothes under underwear");
                for (hair, top, low, shoe, face) in [
                    ("curly", "tee", "long", "shoes", "both"),
                    ("long", "tank", "skirt", "none", "beard"),
                    ("thin", "long", "gown", "shoes", "glasses"),
                    ("none", "none", "shorts", "none", "none"),
                ] {
                    let [hair, top, low, shoe, face] = [hair, top, low, shoe, face].map(String::from);
                    let w = Who { hair, top, low, shoe, face, ..who(age, sex) };
                    let m = standing(&p.form(&w));
                    assert!(finite(&p.still(&w, false, false)) && finite(&p.moving(&w, false, false, &m)));
                }
            }
        }
    }
}
