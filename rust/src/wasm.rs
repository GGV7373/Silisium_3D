//! What the workers and the page call, see js/rust.js. All `unsafe` code is here.
//!
//! JavaScript fills some rooms with numbers and then calls mesh(), pic() or scene(), which take them
//! over as they are, without another copy. Every worker has a memory of its own with one thread, so
//! nothing else can touch it.
use crate::{Cam, Dust, Floor, Job, Mesh, NormalMap, Pic, Picture, Scene, Tracer, World, bake, draw};
use std::{ptr::addr_of_mut, slice::from_raw_parts};

// whole 8 bytes, so every kind of number fits, and how many bytes are used
type Room = (Vec<u64>, usize);
struct State {
    // what JavaScript has filled, until something takes it over
    rooms: Vec<Room>,
    // `G` in utils.js
    noise: Room,
    // each with the rooms it uses
    meshes: Vec<Mesh<'static>>,
    mesh_rooms: Vec<Vec<Room>>,
    pics: Vec<Pic<'static>>,
    pic_rooms: Vec<Vec<Room>>,
    scenes: Vec<Option<(Scene, Dust<'static>, Vec<Room>)>>,
    // how many meshes stay from one frame of a video to the next
    kept: usize,
    // the picture from the last strip() or normals(), and the answer of the last find()
    im: Picture,
    found: [f64; 8],
}
static mut STATE: State = State {
    rooms: Vec::new(),
    noise: (Vec::new(), 0),
    meshes: Vec::new(),
    mesh_rooms: Vec::new(),
    pics: Vec::new(),
    pic_rooms: Vec::new(),
    scenes: Vec::new(),
    kept: 0,
    im: Picture { d: Vec::new(), hot: Vec::new() },
    found: [0.0; 8],
};
fn state() -> &'static mut State {
    // SAFETY: there is one thread, and no exported function calls another
    unsafe { &mut *addr_of_mut!(STATE) }
}
impl State {
    fn take(&mut self, n: usize) -> Vec<Room> {
        self.rooms.split_off(self.rooms.len() - n)
    }
    fn world(&self, i: usize) -> World<'_> {
        let (scene, dust, _) = self.scenes[i].as_ref().expect("there is no scene");
        World { g: numbers(&self.noise), scene, meshes: &self.meshes, pics: &self.pics, dust }
    }
}
fn numbers<T>((v, bytes): &Room) -> &'static [T] {
    // SAFETY: T is only f64, f32, i32, i16, i8 and u8, where all bytes are fine. What is in a Vec
    // stays in place, and everything that uses it is kept and removed together with it
    unsafe { from_raw_parts(v.as_ptr().cast(), bytes / size_of::<T>()) }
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
    k: f64, x: f64, y: f64, z: f64, w: usize, h: usize, cut: bool, cols: usize, q: usize, nw: usize, nr: f64,
) -> usize {
    let s = state();
    let r = s.take(8);
    let (d, px): (&[u8], &[i8]) = (numbers(&r[6]), numbers(&r[7]));
    s.meshes.push(Mesh {
        bb: numbers(&r[0]),
        nd: numbers(&r[1]),
        id2: numbers(&r[2]),
        i: numbers(&r[3]),
        n: numbers(&r[4]),
        uv: numbers(&r[5]),
        k,
        dim: [x, y, z],
        pic: (!d.is_empty()).then_some(Pic { d, w, h }),
        cut,
        nm: (!px.is_empty()).then_some(NormalMap { px, cols, q, w: nw, r: nr }),
    });
    s.mesh_rooms.push(r);
    s.meshes.len() - 1
}
/// A picture for a material, from the last room. Gives its number.
#[unsafe(no_mangle)]
extern "C" fn pic(w: usize, h: usize) -> usize {
    let s = state();
    let r = s.take(1);
    s.pics.push(Pic { d: numbers(&r[0]), w, h });
    s.pic_rooms.push(r);
    s.pics.len() - 1
}
/// Scene number `i`, from the last 3 rooms: the bundles of particles, the particles, and the rest
#[unsafe(no_mangle)]
extern "C" fn scene(i: usize) {
    let s = state();
    let r = s.take(3);
    if s.scenes.len() <= i {
        s.scenes.resize_with(i + 1, || None);
    }
    s.scenes[i] = Some((Scene::read(numbers(&r[2])), Dust::new(numbers(&r[0]), numbers(&r[1])), r));
}
/// The random numbers for noise(), from the last room
#[unsafe(no_mangle)]
extern "C" fn noise() {
    let s = state();
    s.noise = s.rooms.pop().expect("there is no room");
}
/// The models that are here now stay for the whole video
#[unsafe(no_mangle)]
extern "C" fn keep() {
    let s = state();
    s.kept = s.meshes.len();
}
/// Forgets the scenes, the pictures and all other models
#[unsafe(no_mangle)]
extern "C" fn frame() {
    let s = state();
    s.scenes.clear();
    s.pics.clear();
    s.pic_rooms.clear();
    s.meshes.truncate(s.kept);
    s.mesh_rooms.truncate(s.kept);
}
/// Draws a strip of scene `i`, from the numbers in the last room: see rustWork(). Gives the place of
/// the pixels, and shine() that of how much they shine
#[unsafe(no_mangle)]
extern "C" fn strip(i: usize) -> *const u8 {
    let s = state();
    let r = s.take(1);
    let v: &[f64] = numbers(&r[0]);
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
    s.im = draw(&s.world(i), &job);
    s.im.d.as_ptr()
}
/// What a ray hits in scene `i`, with or without the floor. Gives the place of the 8 numbers from
/// Tracer::find()
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn find(i: usize, floor: bool, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64) -> *const f64 {
    let s = state();
    let fl = |s: &mut State, to| std::mem::replace(&mut s.scenes[i].as_mut().expect("there is no scene").0.fl, to);
    let was = (!floor).then(|| fl(s, Floor::None));
    s.found = Tracer::new(&s.world(i), 0).find([x, y, z], [dx, dy, dz]);
    if let Some(was) = was {
        fl(s, was);
    }
    s.found.as_ptr()
}
/// Makes a normal map for the triangles in the last 2 rooms, the corners and the way they face, from
/// model `i`. x, y and z are its size, and the rest is the size of the map: see nmBake() in
/// detail.js. Gives the place of the pixels
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn normals(
    i: usize, x: f64, y: f64, z: f64, cols: usize, q: usize, w: usize, h: usize, r: f64,
) -> *const u8 {
    let s = state();
    let g = NormalMap { px: &[], cols, q, w, r };
    let v = s.take(2);
    let px = bake(numbers(&v[0]), numbers(&v[1]), &s.meshes[i], [x, y, z], &g, h);
    s.im.d = px.into_iter().map(|v| v as u8).collect();
    s.im.d.as_ptr()
}
#[unsafe(no_mangle)]
extern "C" fn shine() -> *const u8 {
    state().im.hot.as_ptr()
}
