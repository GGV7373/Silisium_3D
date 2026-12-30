//! What the workers call, see "Rust" in js/workers.js. All `unsafe` code is here.
//!
//! A worker fills some rooms with numbers and then calls mesh() or dust(), which use them as they
//! are, without another copy. Every worker has a memory of its own with one thread, so nothing
//! else can touch it.
use crate::{Dust, Mesh, NormalMap};
use std::{ptr::addr_of_mut, slice::from_raw_parts};

struct State {
    // whole 8 bytes, so every kind of number fits
    rooms: Vec<(Vec<u64>, usize)>,
    meshes: Vec<Mesh<'static>>,
    dust: Dust<'static>,
    // how many rooms and meshes stay from one frame of a video to the next
    kept: (usize, usize),
    stack: [usize; 128],
    out: [f64; 5],
}
static mut STATE: State = State {
    rooms: Vec::new(),
    meshes: Vec::new(),
    dust: Dust::empty(),
    kept: (0, 0),
    stack: [0; 128],
    out: [0.0; 5],
};
fn state() -> &'static mut State {
    // SAFETY: there is one thread, and no exported function calls another
    unsafe { &mut *addr_of_mut!(STATE) }
}
impl State {
    // The numbers in the room that is `back` from the last one
    fn read<T>(&self, back: usize) -> &'static [T] {
        let (v, bytes) = &self.rooms[self.rooms.len() - back];
        // SAFETY: T is only f64, f32, i32, i16, i8 and u8, where all bytes are fine. What is in a
        // Vec stays in place until frame() removes it, together with the models that use it
        unsafe { from_raw_parts(v.as_ptr().cast(), bytes / size_of::<T>()) }
    }
}

/// Makes room for so many bytes, and tells where
#[unsafe(no_mangle)]
extern "C" fn room(bytes: usize) -> *mut u64 {
    let s = state();
    s.rooms.push((vec![0; bytes.div_ceil(8)], bytes));
    s.rooms.last_mut().unwrap().0.as_mut_ptr()
}
/// Where hit() and haze() leave their answers
#[unsafe(no_mangle)]
extern "C" fn out() -> *const f64 {
    state().out.as_ptr()
}
/// A model from the last 8 rooms: bb, nd, id2, I, N, uv, how solid its picture is, and its normal
/// map. The last three can be empty. Gives its number.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn mesh(k: f64, x: f64, y: f64, z: f64, w: usize, h: usize, cols: usize, q: usize, nw: usize, r: f64) -> usize {
    let s = state();
    let (solid, px) = (s.read(2), s.read(1));
    s.meshes.push(Mesh {
        bb: s.read(8),
        nd: s.read(7),
        id2: s.read(6),
        i: s.read(5),
        n: s.read(4),
        uv: s.read(3),
        k,
        dim: [x, y, z],
        cut: (!solid.is_empty()).then_some((solid, w, h)),
        nm: (!px.is_empty()).then_some(NormalMap { px, cols, q, w: nw, r }),
    });
    s.meshes.len() - 1
}
/// All the particles, from the last 2 rooms
#[unsafe(no_mangle)]
extern "C" fn dust() {
    let s = state();
    s.dust = Dust::new(s.read(2), s.read(1));
}
/// What is here now stays for the whole video
#[unsafe(no_mangle)]
extern "C" fn keep() {
    let s = state();
    s.kept = (s.rooms.len(), s.meshes.len());
}
/// Forgets everything else, before the next frame
#[unsafe(no_mangle)]
extern "C" fn frame() {
    let s = state();
    s.dust = Dust::empty();
    s.meshes.truncate(s.kept.1);
    s.rooms.truncate(s.kept.0);
}
/// meshHit(). Leaves the normal and the place in the picture in `out`, but not with `any`
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn hit(m: usize, ox: f64, oy: f64, oz: f64, dx: f64, dy: f64, dz: f64, far: f64, any: bool) -> f64 {
    let s = state();
    let m = &s.meshes[m];
    let d = [dx, dy, dz];
    let Some(h) = m.hit(&mut s.stack, [ox, oy, oz], d, far, any) else { return 1e9 };
    if !any {
        let [x, y, z] = m.normal(&h, d);
        let [u, v] = m.place(h.tri / 9, h.u, h.v);
        s.out = [x, y, z, u, v];
    }
    h.t
}
/// haze(). s is the direction of the sun, and r, g, b, al the color so far. The new one is in `out`
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn haze(
    ox: f64, oy: f64, oz: f64, dx: f64, dy: f64, dz: f64, far: f64,
    sx: f64, sy: f64, sz: f64, r: f64, g: f64, b: f64, al: f64,
) {
    let s = state();
    let c = s.dust.haze([ox, oy, oz], [dx, dy, dz], far, [sx, sy, sz], [r, g, b, al]);
    s.out[..4].copy_from_slice(&c);
}
