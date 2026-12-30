//! The scene as comp() in js/comp.js makes it. sceneToRust() in rust.js writes it as one long
//! list of numbers, and Scene::read() reads them in the same order.
use crate::{V3, through};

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
            fn read(r: &mut Read) -> Self {
                [$(Self::$k),+][r.whole()]
            }
        }
    };
}
kinds!(Shape: Sphere, Box, Cyl, Cone, Pyr, Octa, Torus, Mesh);
kinds!(Tex: Plain, Marble, Wood, Check, Stripes, Fade, Brick, Tiles, Rust, Carbon, Circuit, Weave, Denim,
    Knit, Granite, Clouds, Water, Fire, Lava, Image, Ground, Own);
kinds!(Bump: None, Scratches, Bark, Scales, Folds);
kinds!(Floor: Check, Water, Marble, Grid, Plain, Sand, Grass, Snow, Street, Clear, None);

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
    pub img: Option<usize>,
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
pub struct Lamp {
    pub p: V3,
    pub c: V3,
    pub k: f64,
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
    pub pcol: V3,
    pub sun: V3,
    pub amb: V3,
    pub sc: V3,
    pub cloud: V3,
    pub m1: V3,
    pub m2: V3,
    pub clouds: f64,
    pub stars: bool,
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
    /// a transparent background
    pub bare: bool,
}

pub struct Read<'a> {
    v: std::slice::Iter<'a, f64>,
}
impl Read<'_> {
    fn n(&mut self) -> f64 {
        *self.v.next().expect("the scene is too short")
    }
    fn whole(&mut self) -> usize {
        self.n() as usize
    }
    fn yes(&mut self) -> bool {
        self.n() != 0.0
    }
    fn all<const N: usize>(&mut self) -> [f64; N] {
        std::array::from_fn(|_| self.n())
    }
    // a list with its length first
    fn list<T>(&mut self, f: impl Fn(&mut Self) -> T) -> Vec<T> {
        (0..self.whole()).map(|_| f(self)).collect()
    }
    // a place in a list, or -1
    fn maybe(&mut self) -> Option<usize> {
        let v = self.n();
        (v >= 0.0).then_some(v as usize)
    }
    fn mat(&mut self) -> Mat {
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
            img: self.maybe(),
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
        let r = &mut Read { v: v.iter() };
        let k = Scene {
            solids: r.solids(),
            sets: r.list(|r| Set {
                at: r.list(|r| Spot { p: r.all(), f: r.n(), r: r.all() }),
                tree: r.tree(),
                kit: r.solids(),
            }),
            lamps: r.list(|r| Lamp { p: r.all(), c: r.all(), k: r.n() }),
            lut: r.list(|r| r.all()),
            mt: r.list(|r| r.n()),
            p: r.all(),
            r: r.all(),
            u: r.all(),
            pr: r.n(),
            pc: r.n(),
            ps: r.n(),
            pcol: r.all(),
            sun: r.all(),
            amb: r.all(),
            sc: r.all(),
            cloud: r.all(),
            m1: r.all(),
            m2: r.all(),
            clouds: r.n(),
            stars: r.yes(),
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
            bare: r.yes(),
        };
        assert!(r.v.next().is_none(), "the scene is too long");
        k
    }
}
impl Tree {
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
