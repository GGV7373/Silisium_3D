//! What the workers and the page call, see "Rust" in js/workers.js. All `unsafe` code is here.
//!
//! A worker fills some rooms with numbers and then calls mesh(), pic() or scene(), which use them
//! as they are, without another copy. Every worker has a memory of its own with one thread, so
//! nothing else can touch it.
use crate::{Cam, Dust, Floor, Job, Mesh, NormalMap, Pic, Picture, Scene, Tracer, World, bake, draw};
use std::{ptr::addr_of_mut, slice::from_raw_parts};

struct State {
    // whole 8 bytes, so every kind of number fits
    rooms: Vec<(Vec<u64>, usize)>,
    meshes: Vec<Mesh<'static>>,
    pics: Vec<Pic<'static>>,
    dust: Dust<'static>,
    scene: Option<Scene>,
    // how many rooms and meshes stay from one frame of a video to the next. The first room is `G`
    kept: (usize, usize),
    // the picture from the last draw() or bake()
    im: Picture,
    // the scenes that the page looks for shapes in, and the last answer
    finders: Vec<Scene>,
    found: [f64; 8],
}
static mut STATE: State = State {
    rooms: Vec::new(),
    meshes: Vec::new(),
    pics: Vec::new(),
    dust: Dust::empty(),
    scene: None,
    kept: (0, 0),
    im: Picture { d: Vec::new(), hot: Vec::new() },
    finders: Vec::new(),
    found: [0.0; 8],
};
fn state() -> &'static mut State {
    // SAFETY: there is one thread, and no exported function calls another
    unsafe { &mut *addr_of_mut!(STATE) }
}
impl State {
    // The numbers in the room that is `back` from the last one
    fn read<T>(&self, back: usize) -> &'static [T] {
        self.at(self.rooms.len() - back)
    }
    fn at<T>(&self, i: usize) -> &'static [T] {
        let (v, bytes) = &self.rooms[i];
        // SAFETY: T is only f64, f32, i32, i16, i8 and u8, where all bytes are fine. What is in a
        // Vec stays in place until frame() removes it, together with all that uses it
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
/// A model from the last 8 rooms: bb, nd, id2, I, N, uv, its picture and its normal map. The last
/// three can be empty. Gives its number.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn mesh(
    k: f64, x: f64, y: f64, z: f64, w: usize, h: usize, cut: bool, cols: usize, q: usize, nw: usize, r: f64,
) -> usize {
    let s = state();
    let (d, px): (&[u8], &[i8]) = (s.read(2), s.read(1));
    s.meshes.push(Mesh {
        bb: s.read(8),
        nd: s.read(7),
        id2: s.read(6),
        i: s.read(5),
        n: s.read(4),
        uv: s.read(3),
        k,
        dim: [x, y, z],
        pic: (!d.is_empty()).then_some(Pic { d, w, h }),
        cut,
        nm: (!px.is_empty()).then_some(NormalMap { px, cols, q, w: nw, r }),
    });
    s.meshes.len() - 1
}
/// A picture for a material, from the last room. Gives its number.
#[unsafe(no_mangle)]
extern "C" fn pic(w: usize, h: usize) -> usize {
    let s = state();
    s.pics.push(Pic { d: s.read(1), w, h });
    s.pics.len() - 1
}
/// The scene from the last 3 rooms: the bundles of particles, the particles, and the rest
#[unsafe(no_mangle)]
extern "C" fn scene() {
    let s = state();
    s.dust = Dust::new(s.read(3), s.read(2));
    s.scene = Some(Scene::read(s.read(1)));
}
/// The models that are here now stay for the whole video
#[unsafe(no_mangle)]
extern "C" fn keep() {
    let s = state();
    s.kept = (s.rooms.len(), s.meshes.len());
}
/// Forgets everything else, before the next scene
#[unsafe(no_mangle)]
extern "C" fn frame() {
    let s = state();
    s.dust = Dust::empty();
    s.scene = None;
    s.finders.clear();
    s.pics.clear();
    s.meshes.truncate(s.kept.1);
    s.rooms.truncate(s.kept.0);
}
/// Draws a strip, from the numbers in the last room: see work() in workers.js. Gives the place of
/// the pixels, and shine() that of how much they shine
#[unsafe(no_mangle)]
extern "C" fn strip() -> *const u8 {
    let s = state();
    let v: &[f64] = s.read(1);
    let cam = |i: usize| Cam::read(v[i..i + 16].try_into().unwrap());
    let n = |i: usize| v[i] as usize;
    let job = Job {
        cam: cam(0),
        smart: v[16],
        n: n(17),
        w: n(18),
        h: n(19),
        x0: n(20),
        x1: n(21),
        y0: n(22),
        y1: n(23),
        deep: n(24),
        sharp: v[25] != 0.0,
        aa: n(26),
        to: (v.len() > 27).then(|| cam(27)),
    };
    let w = World {
        g: s.at(0),
        scene: s.scene.as_ref().expect("there is no scene"),
        meshes: &s.meshes,
        pics: &s.pics,
        dust: &s.dust,
    };
    s.im = draw(&w, &job);
    s.rooms.pop();
    s.im.d.as_ptr()
}
/// Keeps the scene from scene() for find(), as number `i`. The models stay until frame()
#[unsafe(no_mangle)]
extern "C" fn finder(i: usize) {
    let s = state();
    let scene = s.scene.take().expect("there is no scene");
    // the scene has copied its numbers, and particles cannot be hit
    s.dust = Dust::empty();
    s.rooms.truncate(s.rooms.len() - 3);
    if i < s.finders.len() { s.finders[i] = scene } else { s.finders.push(scene) }
}
/// What a ray hits in finder `i`. Gives the place of the 8 numbers from Tracer::find()
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn find(i: usize, floor: bool, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64) -> *const f64 {
    let s = state();
    s.finders[i].fl = if floor { Floor::Plain } else { Floor::None };
    let w = World { g: &[], scene: &s.finders[i], meshes: &s.meshes, pics: &[], dust: &s.dust };
    s.found = Tracer::new(&w, 0).find([x, y, z], [dx, dy, dz]);
    s.found.as_ptr()
}
/// Makes a normal map for the triangles in the last 2 rooms, the corners and the way they face, from
/// the last model. x, y and z are its size, and the rest is the size of the map: see nmBake() in
/// detail.js. Gives the place of the pixels
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn normals(x: f64, y: f64, z: f64, cols: usize, q: usize, w: usize, h: usize, r: f64) -> *const u8 {
    let s = state();
    let g = NormalMap { px: &[], cols, q, w, r };
    let px = bake(s.read(2), s.read(1), s.meshes.last().expect("there is no model"), [x, y, z], &g, h);
    s.im.d = px.into_iter().map(|v| v as u8).collect();
    s.im.d.as_ptr()
}
#[unsafe(no_mangle)]
extern "C" fn shine() -> *const u8 {
    state().im.hot.as_ptr()
}
