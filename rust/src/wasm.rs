//! What the workers and the page call, see js/rust.js. What they do is explained in store.rs.
//!
//! Every worker has a memory of its own with one thread, so nothing else can touch it.
use crate::{Floor, NormalMap, Picture, Store, Tracer, build::Built, cut, draw, melt};
use std::{ptr::addr_of_mut, sync::atomic::AtomicBool};

#[derive(Default)]
struct State {
    store: Store,
    // the picture from the last strip(), sky() or normals(), and the answer of the last find() or look()
    im: Picture,
    found: [f64; 11],
    // the lists from the last build(), or from melt(), cut() or fewer(), and where they are
    built: Built,
    made: Vec<Vec<f64>>,
    lists: Vec<usize>,
}
impl State {
    fn give<const N: usize>(&mut self, lists: [Vec<f64>; N]) -> *const usize {
        self.made = lists.into();
        self.lists = self.made.iter().flat_map(|a| [a.as_ptr() as usize, a.len()]).collect();
        self.lists.as_ptr()
    }
}
static mut STATE: Option<State> = None;
fn state() -> &'static mut State {
    // SAFETY: there is one thread, and no exported function calls another
    unsafe { &mut *addr_of_mut!(STATE) }.get_or_insert_default()
}

/// Makes room for so many bytes, and tells where
#[unsafe(no_mangle)]
extern "C" fn room(bytes: usize) -> *mut u64 {
    state().store.room(bytes).as_mut_ptr()
}
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn mesh(
    k: f64, x: f64, y: f64, z: f64, w: f64, h: f64, cut: f64, cols: f64, q: f64, nw: f64, nr: f64,
) -> usize {
    state().store.mesh([k, x, y, z, w, h, cut, cols, q, nw, nr])
}
/// Makes the triangles in the last room ready. Gives the place of 12 numbers: where each list in Built is, and
/// how long
#[unsafe(no_mangle)]
extern "C" fn build(k: f64, x: f64, y: f64, z: f64) -> *const usize {
    let s = state();
    s.built = s.store.build(k, [x, y, z]);
    let b = &s.built;
    s.lists = vec![
        b.p.as_ptr() as usize, b.p.len(),
        b.n.as_ptr() as usize, b.n.len(),
        b.id2.as_ptr() as usize, b.id2.len(),
        b.bb.as_ptr() as usize, b.bb.len(),
        b.nd.as_ptr() as usize, b.nd.len(),
        b.edges.as_ptr() as usize, b.edges.len(),
    ];
    s.lists.as_ptr()
}
/// The three below use the last rooms too, and give the same kind of list of places
#[unsafe(no_mangle)]
extern "C" fn melt(x: f64, y: f64, z: f64, fine: f64) -> *const usize {
    let s = state();
    let a = s.store.lists(1);
    s.give(melt::melt(&a[0], [x, y, z], fine))
}
#[unsafe(no_mangle)]
extern "C" fn cut(most: f64) -> *const usize {
    let s = state();
    let a = s.store.lists(2);
    s.give(cut::cut(&a[0], &a[1], most))
}
#[unsafe(no_mangle)]
extern "C" fn fewer(goal: usize) -> *const usize {
    let s = state();
    let a = s.store.lists(2);
    s.give(cut::fewer(&a[0], &a[1], goal))
}
#[unsafe(no_mangle)]
extern "C" fn pic(w: usize, h: usize) -> usize {
    state().store.pic(w, h)
}
#[unsafe(no_mangle)]
extern "C" fn scene(i: usize) {
    state().store.scene(i);
}
#[unsafe(no_mangle)]
extern "C" fn noise() {
    state().store.noise();
}
#[unsafe(no_mangle)]
extern "C" fn keep() {
    state().store.keep();
}
#[unsafe(no_mangle)]
extern "C" fn frame() {
    state().store.frame();
}
/// Draws a strip of scene `i`, from the numbers in the last room: see rustWork(). Gives the place of
/// the pixels, and shine() that of how much they shine
#[unsafe(no_mangle)]
extern "C" fn strip(i: usize) -> *const u8 {
    let s = state();
    let job = s.store.job();
    s.im = draw(&s.store.world(i), &job, &AtomicBool::new(false));
    s.im.d.as_ptr()
}
#[unsafe(no_mangle)]
extern "C" fn shine() -> *const u8 {
    state().im.hot.as_ptr()
}
/// Lines y0 to y1 of the sky in scene `i`, see World::sky_rows()
#[unsafe(no_mangle)]
extern "C" fn sky(i: usize, w: usize, y0: usize, y1: usize) -> *const u8 {
    let s = state();
    s.im.d = s.store.world(i).sky_rows(w, y0, y1);
    s.im.d.as_ptr()
}
/// What a ray hits in scene `i`, with or without the floor. Gives the place of the 11 numbers from
/// Tracer::find()
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn find(i: usize, floor: bool, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64) -> *const f64 {
    let s = state();
    let was = s.store.scene_mut(i).fl;
    if !floor {
        s.store.scene_mut(i).fl = Floor::None;
    }
    s.found = Tracer::new(&s.store.world(i), 0).find([x, y, z], [dx, dy, dz]);
    s.store.scene_mut(i).fl = was;
    s.found.as_ptr()
}
/// The color a ray gets in scene `i`, for the tests. Gives the place of red, green and blue
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn look(i: usize, deep: usize, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64) -> *const f64 {
    let s = state();
    let w = s.store.world(i);
    let mut t = Tracer::new(&w, deep);
    t.trace([x, y, z], [dx, dy, dz], 0);
    s.found[..3].copy_from_slice(&t.c);
    s.found.as_ptr()
}
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn normals(
    i: usize, x: f64, y: f64, z: f64, cols: usize, q: usize, w: usize, h: usize, r: f64,
) -> *const u8 {
    let s = state();
    let map = NormalMap { px: &[], cols, q, w, r };
    s.im.d = s.store.normals(i, [x, y, z], &map, h).into_iter().map(|v| v as u8).collect();
    s.im.d.as_ptr()
}
