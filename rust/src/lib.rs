//! The ray tracer, for the website and for the program in app/. js/comp.js prepares the scene, and js/webgl.js draws the quick preview, which must
//! look the same. tests/workers.test.js checks the pictures.
// colors and noise use rounded numbers that must stay as they are, and NaN has to count as a hit
#![allow(clippy::approx_constant, clippy::neg_cmp_op_on_partial_ord)]
#[cfg(any(test, target_arch = "wasm32"))]
mod build;
mod camera;
#[cfg(any(test, target_arch = "wasm32"))]
mod cut;
mod dust;
#[cfg(not(target_arch = "wasm32"))]
pub mod library;
#[cfg(any(test, target_arch = "wasm32"))]
mod melt;
mod mesh;
mod scene;
mod sky;
mod store;
mod surface;
mod trace;
#[cfg(target_arch = "wasm32")]
mod wasm;

pub use camera::{Cam, Job, Picture, draw};
pub use dust::Dust;
pub use mesh::{Mesh, NormalMap, bake};
pub use scene::{Floor, Pic, Scene};
pub use store::{Model, Store};
pub use trace::Tracer;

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
fn floor(v: f64) -> i64 {
    v.floor() as i64
}
// what is left after the whole number
fn part(v: f64) -> f64 {
    v - v.floor()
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
