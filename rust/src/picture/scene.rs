//! The scene as comp() in comp.rs makes it. Scene::write() gives it to JavaScript as one long list of numbers, for the
//! preview. sceneToRust() in rust.js writes the same list, and Scene::read() reads it.
use crate::{V3, dot, len, through};

/// A picture with red, green, blue and how solid it is for each pixel
#[derive(Clone, Copy)]
pub struct Pic<'a> {
    pub d: &'a [u8],
    pub w: usize,
    pub h: usize,
}

// The lists in RUST_LISTS in rust.js have the same order as these
macro_rules! kinds {
    ($name:ident: $($k:ident),+) => {
        #[derive(Clone, Copy, PartialEq, Debug)]
        pub enum $name { $($k),+ }
        impl $name {
            pub fn read(r: &mut Read) -> Self {
                [$(Self::$k),+][r.whole()]
            }
            /// by its name in the library, which is the same in small letters
            #[cfg(any(test, target_arch = "wasm32"))]
            pub fn named(name: &str) -> Option<Self> {
                $(if stringify!($k).eq_ignore_ascii_case(name) { return Some(Self::$k) })+
                None
            }
        }
    };
}
kinds!(Shape: Sphere, Box, Cyl, Cone, Pyr, Octa, Torus, Mesh);
kinds!(Tex: Plain, Marble, Wood, Check, Stripes, Fade, Brick, Tiles, Rust, Carbon, Circuit, Weave, Denim,
    Knit, Granite, Clouds, Water, Fire, Lava, Image, Ground, Own, Fans, Burst, Steps, Lines, Text, Chart, Ticker);
kinds!(Bump: None, Scratches, Bark, Scales, Folds);
kinds!(Shine: None, Wet, Prints, Worn, Inlay);
kinds!(Cover: None, Snow, Dust, Moss);
kinds!(Floor: Check, Water, Marble, Grid, Plain, Sand, Grass, Snow, Street, Clear, None, Neon);

pub struct Logo {
    pub pic: usize,
    pub n: V3,
    pub u: [f64; 4],
    pub v: [f64; 4],
}
/// Colors in a box of cells around a shape, see paint.js
pub struct Paint {
    /// the picture, where the layers of cells follow each other, and how many cells there are each way
    pub pic: usize,
    pub n: V3,
    /// the middle and half the size
    pub c: V3,
    pub h: V3,
}
/// See matC()
pub struct Mat {
    pub tex: Tex,
    pub bump: Bump,
    pub a: V3,
    pub b: V3,
    pub c: V3,
    pub refl: f64,
    pub glass: f64,
    pub gloss: f64,
    pub k: f64,
    pub glow: f64,
    pub flick: f64,
    pub bend: f64,
    pub blur: f64,
    pub rise: f64,
    pub rock: f64,
    pub snow: f64,
    /// how much of the color comes from a thin film of oil or soap
    pub oil: f64,
    /// where the shine is another, and how much: see spots() in surface.rs
    pub shine: Shine,
    pub much: f64,
    /// what lies where it faces up, and how much: see lying() in surface.rs
    pub cover: Cover,
    pub lay: f64,
    pub img: Option<usize>,
    /// how many pixels the picture of a screen has moved, see screen.rs
    pub run: f64,
    pub logo: Option<Logo>,
    pub paint: Option<Paint>,
}
/// See objC()
pub struct Obj {
    pub shape: Shape,
    pub mesh: usize,
    /// the place, and the squared radius of the ball around it
    pub p: V3,
    pub br: f64,
    pub s: V3,
    pub r: [f64; 9],
    pub lit: bool,
    pub clear: bool,
    pub m: Mat,
}
/// Boxes inside boxes, see treeOf()
pub struct Tree {
    id: Vec<usize>,
    bb: Vec<[f64; 6]>,
    nd: Vec<[i32; 3]>,
}
/// See solids()
pub struct Solids {
    pub o: Vec<Obj>,
    pub tree: Tree,
}
/// Where a copy stands, see scatter.js
pub struct Spot {
    pub p: V3,
    pub f: f64,
    pub r: [f64; 9],
}
pub struct Set {
    pub at: Vec<Spot>,
    pub tree: Tree,
    pub kit: Solids,
}
#[derive(Clone)]
pub struct Lamp {
    pub p: V3,
    pub c: V3,
    pub k: f64,
    /// A spotlight shines down in its own rotation. `tan` is how wide the circle of light is one unit away, from its
    /// middle, or 0 for a lamp that shines in every direction. `soft` is how much of it is a soft edge
    pub r: [f64; 9],
    pub tan: f64,
    pub soft: f64,
    /// what the light goes through: 0 nothing, 1 blinds, 2 a window. Then it is square and not round
    pub through: f64,
    /// A flat lamp shines down from a whole rectangle around `p`, and this is half its size along x and z. 0 is a point
    pub flat: [f64; 2],
}
/// Three places on a line from 0 to 1 and how much each counts, which give the light of all of it. They are close together
/// near 0, where there is most light
const PLACES: [[f64; 2]; 3] = [[0.0127016654, 0.0626133979], [0.25, 0.4444444444], [0.7872983346, 0.4929421576]];
impl Lamp {
    /// How many numbers read() takes
    pub const N: usize = 21;
    pub fn read(r: &mut Read) -> Lamp {
        Lamp { p: r.all(), c: r.all(), k: r.n(), r: r.all(), tan: r.n(), soft: r.n(), through: r.n(), flat: r.all() }
    }
    pub fn is_flat(&self) -> bool {
        self.flat[0] > 0.0
    }
    /// How much light a flat lamp gives at `p` on a surface that faces n, without shadows. Each place on it shines most
    /// straight ahead, and all of them together as much as a lamp that is a point. flatLamp() in webgl.js is the same
    pub fn light_at(&self, p: V3, n: V3) -> f64 {
        let (at, n) = (crate::unturn(&self.r, crate::sub(p, self.p)), crate::unturn(&self.r, n));
        if at[1] >= 0.0 {
            return 0.0;
        }
        // from the place nearest to p and out to both edges
        let along = |i: usize| {
            let (half, x) = (self.flat[i], at[i * 2]);
            let near = crate::cl(x, -half, half);
            let part = |k: usize| {
                let ([t, w], far) = (PLACES[k % 3], if k < 3 { half - near } else { -half - near });
                [near + far * t - x, w * far.abs() / (2.0 * half)]
            };
            [0, 1, 2, 3, 4, 5].map(part)
        };
        let (wide, long) = (along(0), along(1));
        let mut sum = 0.0;
        for [x, a] in wide {
            for [z, b] in long {
                let to = [x, -at[1], z];
                let q = crate::dot(to, to);
                sum += a * b * (1.0 / (1.0 + q * self.k) - 0.0025).max(0.0) * crate::dot(n, to).max(0.0) * to[1] / q;
            }
        }
        sum
    }
    /// The place on a flat lamp that is at u and v, both from -1 to 1
    pub fn place(&self, u: f64, v: f64) -> V3 {
        let q = crate::turn(&self.r, [u * self.flat[0], 0.0, v * self.flat[1]]);
        [0, 1, 2].map(|i| self.p[i] + q[i])
    }
    /// The place on a flat lamp that a ray from p in direction d goes nearest to. Without a direction it is nearest to p
    pub fn nearest(&self, p: V3, d: V3) -> V3 {
        let (at, d) = (crate::unturn(&self.r, crate::sub(p, self.p)), crate::unturn(&self.r, d));
        // as far as to the plane of the lamp, but not much past the lamp
        let (by, size) = (-crate::dot(at, d), (self.flat[0].powi(2) + self.flat[1].powi(2)).sqrt());
        let far = if d[1] > 1e-6 { crate::cl(-at[1] / d[1], by - size, by + size) } else { by + size }.max(0.0);
        let [u, v] = [0, 1].map(|i| crate::cl((at[i * 2] + d[i * 2] * far) / self.flat[i], -1.0, 1.0));
        self.place(u, v)
    }
    /// How much of its light goes to a place in the air or in smoke: the place on the lamp nearest to it, and how much
    /// that shines this way
    pub fn to_air(&self, p: V3) -> (V3, f64) {
        if !self.is_flat() {
            return (self.p, 1.0);
        }
        let from = self.nearest(p, [0.0; 3]);
        let to = crate::sub(from, p);
        let y = crate::dot([self.r[1], self.r[4], self.r[7]], to);
        (from, (y / crate::dot(to, to).sqrt().max(1e-4)).max(0.0))
    }
    /// From where to where a ray in direction d is in the light of a spotlight. `to` goes from the start of it to the lamp.
    /// inside() in webgl.js is the same
    pub fn inside(&self, to: V3, d: V3) -> [f64; 2] {
        let all = [-1e9, 1e9];
        if self.tan == 0.0 {
            return all;
        }
        let ([x, y, z], [u, v, w]) = (crate::unturn(&self.r, to), crate::unturn(&self.r, d));
        // what light goes through is square, and this is the circle around it
        let t = self.tan * self.tan * if self.through == 0.0 { 1.0 } else { 2.0 };
        // where x² + z² = t y², when the ray has gone so far
        let a = u * u + w * w - t * v * v;
        let a = if a.abs() < 1e-9 { 1e-9 } else { a };
        let b = (x * u + z * w - t * y * v) / a;
        let root = b * b - (x * x + z * z - t * y * y) / a;
        if root < 0.0 {
            return if a > 0.0 { [0.0, 0.0] } else { all };
        }
        let (from, end) = (b - root.sqrt(), b + root.sqrt());
        if a < 0.0 {
            // in the light all the way from or to far away
            if v > 0.0 { [-1e9, from] } else { [end, 1e9] }
        } else if y - v * b > 0.0 {
            [from, end]
        } else {
            [0.0, 0.0]
        }
    }
    /// How much of its light goes to a place, 0 to 1. `to` is the direction from there to the lamp. aimed() in webgl.js is
    /// the same
    pub fn aimed(&self, to: V3) -> f64 {
        if self.tan == 0.0 {
            return 1.0;
        }
        let [x, y, z] = crate::unturn(&self.r, to);
        if y < 1e-6 {
            return 0.0;
        }
        let (u, v) = (x / y / self.tan, z / y / self.tan);
        let even = |t: f64| {
            let t = crate::cl(t, 0.0, 1.0);
            t * t * (3.0 - 2.0 * t)
        };
        let far = if self.through == 0.0 { (u * u + v * v).sqrt() } else { u.abs().max(v.abs()) };
        let light = even((1.0 - far) / self.soft.max(0.02));
        let edge = 0.06 + 0.5 * self.soft;
        // how far it is to the middle of the nearest of these lines, 0 to 1
        let line = |v: f64| (crate::part(v) - 0.5).abs() * 2.0;
        light
            * match self.through as u8 {
                // nine openings
                1 => even((0.6 - line(v * 4.5 + 0.5)) / edge + 0.5),
                // two panes beside each other and three above each other
                2 => even((0.9 - line(u)) / edge + 0.5) * even((0.86 - line(v * 1.5 + 0.5)) / edge + 0.5),
                _ => 1.0,
            }
    }
}
/// `K` in the JavaScript code. The names are the same
pub struct Scene {
    pub solids: Solids,
    pub sets: Vec<Set>,
    pub lamps: Vec<Lamp>,
    pub lut: Vec<V3>,
    pub mt: Vec<f64>,
    pub p: V3,
    pub r: V3,
    pub u: V3,
    pub pr: f64,
    pub pc: f64,
    pub ps: f64,
    /// with stripes, the planet is a sun, with this color at the top
    pub bars: f64,
    /// how high the city far away is, or 0 for none
    pub city: f64,
    pub pcol: V3,
    pub ptop: V3,
    pub sun: V3,
    pub amb: V3,
    pub sc: V3,
    pub cloud: V3,
    pub m1: V3,
    pub m2: V3,
    pub clouds: f64,
    pub stars: bool,
    /// the colors in `lut` go from straight down to straight up, and not from the horizon
    pub fade: bool,
    pub hz: V3,
    pub fl: Floor,
    pub fa: V3,
    pub fb: V3,
    pub fr: f64,
    pub ft: f64,
    pub deep: f64,
    pub refl: bool,
    pub shad: bool,
    pub soft: f64,
    pub haze: f64,
    pub rays: f64,
    /// how much the air around lamps glows
    pub halo: f64,
    /// a transparent background
    pub bare: bool,
}

#[cfg(any(test, target_arch = "wasm32"))]
impl From<crate::prepare::Tree> for Tree {
    fn from(t: crate::prepare::Tree) -> Tree {
        Tree {
            id: t.id.into_iter().map(|i| i as usize).collect(),
            bb: t.bb.as_chunks().0.to_vec(),
            nd: t.nd.as_chunks().0.to_vec(),
        }
    }
}
/// 13 numbers for each copy, as in scatter.js
impl From<&[f64; 13]> for Spot {
    fn from(v: &[f64; 13]) -> Spot {
        Spot { p: [v[0], v[1], v[2]], f: v[3], r: std::array::from_fn(|i| v[4 + i]) }
    }
}
pub struct Read<'a> {
    v: std::slice::Iter<'a, f64>,
}
impl<'a> Read<'a> {
    pub fn new(v: &'a [f64]) -> Self {
        Read { v: v.iter() }
    }
    pub fn n(&mut self) -> f64 {
        *self.v.next().expect("the scene is too short")
    }
    pub fn whole(&mut self) -> usize {
        self.n() as usize
    }
    pub fn yes(&mut self) -> bool {
        self.n() != 0.0
    }
    pub fn all<const N: usize>(&mut self) -> [f64; N] {
        std::array::from_fn(|_| self.n())
    }
    // a list with its length first
    pub fn list<T>(&mut self, f: impl Fn(&mut Self) -> T) -> Vec<T> {
        (0..self.whole()).map(|_| f(self)).collect()
    }
    // a place in a list, or -1
    pub fn maybe(&mut self) -> Option<usize> {
        let v = self.n();
        (v >= 0.0).then_some(v as usize)
    }
    pub fn mat(&mut self) -> Mat {
        Mat {
            tex: Tex::read(self),
            bump: Bump::read(self),
            a: self.all(),
            b: self.all(),
            c: self.all(),
            refl: self.n(),
            glass: self.n(),
            gloss: self.n(),
            k: self.n(),
            glow: self.n(),
            flick: self.n(),
            bend: self.n(),
            blur: self.n(),
            rise: self.n(),
            rock: self.n(),
            snow: self.n(),
            oil: self.n(),
            shine: Shine::read(self),
            much: self.n(),
            cover: Cover::read(self),
            lay: self.n(),
            img: self.maybe(),
            run: self.n(),
            logo: self.maybe().map(|pic| Logo { pic, n: self.all(), u: self.all(), v: self.all() }),
            paint: self.maybe().map(|pic| Paint { pic, n: self.all(), c: self.all(), h: self.all() }),
        }
    }
    fn tree(&mut self) -> Tree {
        Tree {
            id: self.list(|r| r.whole()),
            bb: self.list(|r| r.all()),
            nd: self.list(|r| r.all().map(|v: f64| v as i32)),
        }
    }
    fn solids(&mut self) -> Solids {
        Solids {
            o: self.list(|r| Obj {
                shape: Shape::read(r),
                mesh: r.maybe().unwrap_or(usize::MAX),
                p: r.all(),
                br: r.n(),
                s: r.all(),
                r: r.all(),
                lit: r.yes(),
                clear: r.yes(),
                m: r.mat(),
            }),
            tree: self.tree(),
        }
    }
}
impl Scene {
    pub fn read(v: &[f64]) -> Scene {
        let r = &mut Read::new(v);
        let k = Scene {
            solids: r.solids(),
            sets: r.list(|r| Set {
                at: r.list(|r| Spot::from(&r.all())),
                tree: r.tree(),
                kit: r.solids(),
            }),
            lamps: r.list(Lamp::read),
            lut: r.list(|r| r.all()),
            mt: r.list(|r| r.n()),
            p: r.all(),
            r: r.all(),
            u: r.all(),
            pr: r.n(),
            pc: r.n(),
            ps: r.n(),
            bars: r.n(),
            city: r.n(),
            pcol: r.all(),
            ptop: r.all(),
            sun: r.all(),
            amb: r.all(),
            sc: r.all(),
            cloud: r.all(),
            m1: r.all(),
            m2: r.all(),
            clouds: r.n(),
            stars: r.yes(),
            fade: r.yes(),
            hz: r.all(),
            fl: Floor::read(r),
            fa: r.all(),
            fb: r.all(),
            fr: r.n(),
            ft: r.n(),
            deep: r.n(),
            refl: r.yes(),
            shad: r.yes(),
            soft: r.n(),
            haze: r.n(),
            rays: r.n(),
            halo: r.n(),
            bare: r.yes(),
        };
        assert!(r.v.next().is_none(), "the scene is too long");
        k
    }
}
#[cfg(any(test, target_arch = "wasm32"))]
#[derive(Default)]
struct Write(Vec<f64>);
#[cfg(any(test, target_arch = "wasm32"))]
impl Write {
    fn all(&mut self, v: &[f64]) {
        self.0.extend_from_slice(v);
    }
    fn n(&mut self, v: impl Into<f64>) {
        self.0.push(v.into());
    }
    fn whole(&mut self, v: usize) {
        self.0.push(v as f64);
    }
    fn mat(&mut self, m: &Mat) {
        self.all(&[m.tex as u8 as f64, m.bump as u8 as f64]);
        self.all([m.a, m.b, m.c].as_flattened());
        self.all(&[m.refl, m.glass, m.gloss, m.k, m.glow, m.flick, m.bend, m.blur, m.rise, m.rock, m.snow, m.oil, m.shine as u8 as f64, m.much, m.cover as u8 as f64, m.lay]);
        self.n(m.img.map_or(-1.0, |i| i as f64));
        self.n(m.run);
        match &m.logo {
            Some(l) => {
                self.whole(l.pic);
                self.all(&l.n);
                self.all([l.u, l.v].as_flattened());
            }
            None => self.n(-1.0),
        }
        match &m.paint {
            Some(p) => {
                self.whole(p.pic);
                self.all([p.n, p.c, p.h].as_flattened());
            }
            None => self.n(-1.0),
        }
    }
    fn tree(&mut self, t: &Tree) {
        self.whole(t.id.len());
        self.0.extend(t.id.iter().map(|i| *i as f64));
        self.whole(t.bb.len());
        self.all(t.bb.as_flattened());
        self.whole(t.nd.len());
        self.0.extend(t.nd.as_flattened().iter().map(|i| *i as f64));
    }
    fn solids(&mut self, q: &Solids) {
        self.whole(q.o.len());
        for o in &q.o {
            self.n(o.shape as u8);
            self.n(if o.mesh == usize::MAX { -1.0 } else { o.mesh as f64 });
            self.all(&o.p);
            self.n(o.br);
            self.all(&o.s);
            self.all(&o.r);
            self.n(o.lit);
            self.n(o.clear);
            self.mat(&o.m);
        }
        self.tree(&q.tree);
    }
}
#[cfg(any(test, target_arch = "wasm32"))]
impl Scene {
    /// What read() reads
    pub fn write(&self) -> Vec<f64> {
        let w = &mut Write::default();
        w.solids(&self.solids);
        w.whole(self.sets.len());
        for s in &self.sets {
            w.whole(s.at.len());
            for c in &s.at {
                w.all(&c.p);
                w.n(c.f);
                w.all(&c.r);
            }
            w.tree(&s.tree);
            w.solids(&s.kit);
        }
        w.whole(self.lamps.len());
        for l in &self.lamps {
            w.all([l.p, l.c].as_flattened());
            w.n(l.k);
            w.all(&l.r);
            w.all(&[l.tan, l.soft, l.through, l.flat[0], l.flat[1]]);
        }
        w.whole(self.lut.len());
        w.all(self.lut.as_flattened());
        w.whole(self.mt.len());
        w.all(&self.mt);
        w.all([self.p, self.r, self.u].as_flattened());
        w.all(&[self.pr, self.pc, self.ps, self.bars, self.city]);
        w.all([self.pcol, self.ptop, self.sun, self.amb, self.sc, self.cloud, self.m1, self.m2].as_flattened());
        w.n(self.clouds);
        w.n(self.stars);
        w.n(self.fade);
        w.all(&self.hz);
        w.n(self.fl as u8);
        w.all([self.fa, self.fb].as_flattened());
        w.all(&[self.fr, self.ft, self.deep]);
        w.n(self.refl);
        w.n(self.shad);
        w.all(&[self.soft, self.haze, self.rays, self.halo]);
        w.n(self.bare);
        std::mem::take(&mut w.0)
    }
}
/// Shadow rays toward something round: they start at `o`, and go at most `size` to the side for each step along `d`, which
/// is 1 long. Those longer than `far` do not count
pub struct Cone {
    pub o: V3,
    pub d: V3,
    pub size: f64,
    pub far: f64,
}
impl Cone {
    // the ball around what rays do not reach is a little larger, since numbers are rounded
    const MORE: f64 = 1.0 + 1e-6;
    /// Do all the rays miss the ball around p with squared radius br?
    pub fn misses(&self, p: V3, br: f64) -> bool {
        let c = crate::sub(p, self.o);
        let (q, t) = (dot(c, c), dot(c, self.d));
        let r = br.sqrt() * Self::MORE + 1e-9;
        if q <= r * r {
            return false;
        }
        let side = (q - t * t).max(0.0).sqrt();
        let long = (1.0 + self.size * self.size).sqrt();
        t + side * self.size < 0.0 || side - t * self.size > r * long || q.sqrt() - r > self.far * long
    }
    // the same for a box
    fn misses_box(&self, b: &[f64; 6]) -> bool {
        let far = [0, 1, 2].map(|k| (b[k] - self.o[k]).abs().max((b[k + 3] - self.o[k]).abs()));
        // no ray is further to the side than this when it leaves the box
        let more = dot(far, far).sqrt() * self.size * Self::MORE + 1e-9;
        let (mut from, mut to) = (0.0f64, self.far * (1.0 + self.size));
        for k in 0..3 {
            let (lo, hi) = (b[k] - more - self.o[k], b[k + 3] + more - self.o[k]);
            if self.d[k].abs() < 1e-9 {
                if lo > 0.0 || hi < 0.0 {
                    return true;
                }
                continue;
            }
            let (p, q) = (lo / self.d[k], hi / self.d[k]);
            from = from.max(p.min(q));
            to = to.min(p.max(q));
        }
        from > to
    }
    /// Do all the rays go away from a flat side, where n is the way it faces and `over` is above 0 for what is in front of it?
    pub fn leaves(&self, n: V3, over: f64) -> bool {
        over > 0.0 && dot(n, self.d) > len(n) * (self.size * Self::MORE + 1e-9)
    }
}
impl Tree {
    /// Is there something that `near` says yes to, among the ids in boxes that the rays can meet?
    pub fn any(&self, stack: &mut [usize; 64], c: &Cone, mut near: impl FnMut(usize) -> bool) -> bool {
        let mut sp = 1;
        stack[0] = 0;
        while sp > 0 {
            sp -= 1;
            let k = stack[sp];
            if c.misses_box(&self.bb[k]) {
                continue;
            }
            let [two, from, n] = self.nd[k];
            if n < 0 {
                stack[sp] = two as usize;
                stack[sp + 1] = k + 1;
                sp += 2;
            } else if self.id[from as usize..(from + n) as usize].iter().any(|i| near(*i)) {
                return true;
            }
        }
        false
    }
    /// meets(): fills `near` with the ids whose boxes a ray meets before `far`, the nearest first
    pub fn meets(&self, stack: &mut [usize; 64], o: V3, d: V3, far: f64, near: &mut Vec<usize>) {
        near.clear();
        let inv = d.map(|v| 1.0 / v);
        let odd = !inv.iter().all(|v| v.is_finite());
        let mut sp = 1;
        stack[0] = 0;
        while sp > 0 {
            sp -= 1;
            let k = stack[sp];
            let b = &self.bb[k];
            if !(if odd { through::<true>(b, o, inv, far) } else { through::<false>(b, o, inv, far) }) {
                continue;
            }
            let [two, from, c] = self.nd[k];
            if c < 0 {
                let two = two as usize;
                let first = d[(-1 - c) as usize] >= 0.0;
                stack[sp] = if first { two } else { k + 1 };
                stack[sp + 1] = if first { k + 1 } else { two };
                sp += 2;
            } else {
                near.extend_from_slice(&self.id[from as usize..(from + c) as usize]);
            }
        }
    }
}
