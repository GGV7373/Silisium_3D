//! The ray tracer, for the website and for the program in app/. comp.rs prepares the scene, and js/draw/webgl.js
//! draws the quick preview, which must look the same. tests/workers.test.js checks the pictures.
// the tests do not use all that the WebAssembly file does
#![cfg_attr(test, allow(dead_code))]
// colors and noise use rounded numbers that must stay as they are, and NaN has to count as a hit
#![allow(clippy::approx_constant, clippy::neg_cmp_op_on_partial_ord)]
/// What a ray hits, and the finished picture
mod picture {
    pub mod camera;
    pub mod dust;
    pub mod mesh;
    #[cfg(any(test, target_arch = "wasm32"))]
    pub mod post;
    pub mod scene;
    pub mod sky;
    pub mod store;
    pub mod surface;
    pub mod trace;
}
/// Makes a scene ready to draw, also in an animation
mod ready {
    #[cfg(any(test, target_arch = "wasm32"))]
    pub mod check;
    #[cfg(any(test, target_arch = "wasm32"))]
    pub mod comp;
    #[cfg(any(test, target_arch = "wasm32"))]
    pub mod film;
    #[cfg(not(target_arch = "wasm32"))]
    pub mod library;
    #[cfg(any(test, target_arch = "wasm32"))]
    pub mod prepare;
}
/// What a scene is made of
#[cfg(any(test, target_arch = "wasm32"))]
mod models {
    pub mod build;
    pub mod cut;
    pub mod detail;
    pub mod drawn;
    pub mod effects;
    pub mod land;
    pub mod melt;
    pub mod paint;
    pub mod rope;
    pub mod scatter;
    pub mod screen;
    pub mod shapes;
    pub mod text;
    pub mod tied;
}
/// Models from files, and for other programs
#[cfg(any(test, target_arch = "wasm32"))]
mod files {
    pub mod glb;
    pub mod save;
    pub mod tris;
    pub mod written;
}
/// People and clothes
mod body {
    pub mod clothes;
    pub mod figure;
    pub mod people;
}
/// Changing a model by hand
#[cfg(any(test, target_arch = "wasm32"))]
mod editing {
    pub mod bevel;
    pub mod edit;
    pub mod faces;
    pub mod knife;
    pub mod sculpt;
    pub mod tools;
}
#[cfg(target_arch = "wasm32")]
mod wasm;

// so the other files can say crate::trace, whichever folder it is in. No two files have the same name
pub use body::{clothes, figure, people};
#[cfg(not(target_arch = "wasm32"))]
pub use ready::library;
use picture::*;
#[cfg(any(test, target_arch = "wasm32"))]
use {editing::*, files::*, models::*, ready::*};

pub use camera::{Cam, Job, Picture, draw};
pub use dust::Dust;
pub use mesh::{Mesh, NormalMap, bake};
pub use scene::{Floor, Pic, Scene};
pub use store::{Model, Store};
pub use trace::Tracer;

use std::{
    collections::HashMap,
    hash::{BuildHasherDefault, Hasher},
};

/// A quick way to spread whole numbers. The usual one is made to stand up to attacks, and is slower
#[derive(Default)]
struct Spread(u64);
impl Hasher for Spread {
    fn write(&mut self, _: &[u8]) {
        unreachable!("only for u64")
    }
    fn write_u64(&mut self, v: u64) {
        let x = (v ^ (v >> 32)).wrapping_mul(0x9e37_79b9_7f4a_7c15);
        self.0 = x ^ (x >> 29);
    }
    fn finish(&self) -> u64 {
        self.0
    }
}
type Numbers<T> = HashMap<u64, T, BuildHasherDefault<Spread>>;


/// Everything there is to draw
pub struct World<'a> {
    /// the random numbers for noise(), `G` in utils.js
    pub g: &'a [f32],
    pub scene: &'a Scene,
    pub meshes: &'a [Mesh<'a>],
    pub pics: &'a [Pic<'a>],
    pub dust: &'a Dust<'a>,
}

type V3 = [f64; 3];
const PI: f64 = std::f64::consts::PI;
const E: f64 = 1e-4;

fn cl(v: f64, a: f64, b: f64) -> f64 {
    if v < a { a } else if v > b { b } else { v }
}
// Math.max and Math.min: the answer is NaN if one of them is, unlike f64::max. A ray along the
// side of a box gives NaN, and must look inside it.
fn max(a: f64, b: f64) -> f64 {
    if a > b || a.is_nan() { a } else { b }
}
fn min(a: f64, b: f64) -> f64 {
    if a < b || a.is_nan() { a } else { b }
}

fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn len(a: V3) -> f64 {
    dot(a, a).sqrt()
}
fn scale(a: V3, f: f64) -> V3 {
    a.map(|v| v * f)
}
// a + b * f
fn along(a: V3, b: V3, f: f64) -> V3 {
    [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f]
}
fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
// from a to b
fn mix(a: V3, b: V3, t: f64) -> V3 {
    along(a, sub(b, a), t)
}
// R * v and v * R, where R is a rotation from rotOf()
fn turn(r: &[f64; 9], v: V3) -> V3 {
    [dot([r[0], r[1], r[2]], v), dot([r[3], r[4], r[5]], v), dot([r[6], r[7], r[8]], v)]
}
fn unturn(r: &[f64; 9], v: V3) -> V3 {
    [dot([r[0], r[3], r[6]], v), dot([r[1], r[4], r[7]], v), dot([r[2], r[5], r[8]], v)]
}
/// turn * tilt * roll, in degrees, as rotOf() in comp.js
fn rot_of(ry: f64, rx: f64, rz: f64) -> [f64; 9] {
    let [(sa, ca), (sb, cb), (sc, cc)] = [ry, rx, rz].map(|v| (v * PI / 180.0).sin_cos());
    [
        ca * cc + sa * sb * sc,
        sa * sb * cc - ca * sc,
        sa * cb,
        cb * sc,
        cb * cc,
        -sb,
        ca * sb * sc - sa * cc,
        sa * sc + ca * sb * cc,
        ca * cb,
    ]
}
/// Reads numbers one by one
#[cfg(any(test, target_arch = "wasm32"))]
struct Told<'a>(std::slice::Iter<'a, f64>);
#[cfg(any(test, target_arch = "wasm32"))]
impl Told<'_> {
    fn n(&mut self) -> f64 {
        *self.0.next().expect("the page gives all the numbers")
    }
    fn v3(&mut self) -> V3 {
        [self.n(), self.n(), self.n()]
    }
}
/// The angles ry, rx and rz of a rotation, in degrees, as anglesOf() in comp.js
#[cfg(any(test, target_arch = "wasm32"))]
fn angles_of(r: &[f64; 9]) -> [f64; 3] {
    let rx = cl(-r[5], -1.0, 1.0).asin();
    // straight up or down, turn and roll are the same
    let flat = rx.cos().abs() < 1e-6;
    let ry = if flat { (-r[6]).atan2(r[0]) } else { r[2].atan2(r[8]) };
    let rz = if flat { 0.0 } else { r[3].atan2(r[4]) };
    [ry, rx, rz].map(|v| v * 180.0 / PI)
}
/// Rotation a times rotation b
fn times(a: &[f64; 9], b: &[f64; 9]) -> [f64; 9] {
    std::array::from_fn(|i| {
        let (r, k) = (i / 3 * 3, i % 3);
        a[r] * b[k] + a[r + 1] * b[3 + k] + a[r + 2] * b[6 + k]
    })
}
/// The box around some corners
fn bounds<'a>(p: impl Iterator<Item = &'a V3>) -> [V3; 2] {
    p.fold([[f64::INFINITY; 3], [f64::NEG_INFINITY; 3]], |[lo, hi], q| {
        [[0, 1, 2].map(|k| lo[k].min(q[k])), [0, 1, 2].map(|k| hi[k].max(q[k]))]
    })
}
fn floor(v: f64) -> i64 {
    v.floor() as i64
}
// what is left after the whole number
fn part(v: f64) -> f64 {
    v - v.floor()
}
/// A number from 0 to 1 for each seed, where one seed is 0x6d2b79f5 more than the last. Old scenes need these
#[cfg(any(test, target_arch = "wasm32"))]
fn random(s: u32) -> f64 {
    let t = (s ^ (s >> 15)).wrapping_mul(s | 1);
    let t = t ^ t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    (t ^ (t >> 14)) as f64 / 4294967296.0
}
/// The axis along which a box is longest
#[cfg(any(test, target_arch = "wasm32"))]
fn widest(lo: V3, hi: V3) -> usize {
    let e = sub(hi, lo);
    (1..3).fold(0, |a, k| if e[k] > e[a] { k } else { a })
}

// Does a ray go through box b before `far`? `inv` is 1 / its direction. ODD is for rays that can
// give NaN, and is slower.
#[inline(always)]
fn through<const ODD: bool>(b: &[f64; 6], o: [f64; 3], inv: [f64; 3], far: f64) -> bool {
    let low = |a, b| if ODD { min(a, b) } else if a < b { a } else { b };
    let high = |a, b| if ODD { max(a, b) } else if a > b { a } else { b };
    let p = [0, 1, 2].map(|k| (b[k] - o[k]) * inv[k]);
    let q = [0, 1, 2].map(|k| (b[k + 3] - o[k]) * inv[k]);
    let near = [0, 1, 2].map(|k| low(p[k], q[k]));
    let end = [0, 1, 2].map(|k| high(p[k], q[k]));
    let (a, b) = (
        high(high(high(near[0], near[1]), near[2]), 0.0),
        low(low(low(end[0], end[1]), end[2]), far),
    );
    // NaN counts as through
    !(a > b)
}
