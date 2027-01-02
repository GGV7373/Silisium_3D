//! What the workers and the page call, see js/draw/rust.js. What they do is explained in store.rs.
//!
//! Every worker has a memory of its own with one thread, so nothing else can touch it.
use crate::{
    Floor, NormalMap, Picture, Store, Tracer, bevel,
    build::{self, Built},
    clothes::{Fit, Garment, Tied},
    check, comp, cut, detail, draw, drawn,
    edit::{self, Kind, Place, View},
    effects, faces::{self, Faces},
    figure::{Boxed, NAMES},
    film,
    glb::Glb,
    knife,
    land::{Land, Lands},
    melt, paint,
    people::{Body, People, Stand, Who},
    post, prepare::Tree, sculpt,
    save::{Part, Save},
    scatter, scene::{Read, Tex}, screen,
    shapes::{self, Asked, Shape},
    text, tied::{self, How, Knots}, tools,
    tris::{self, Pixels, Tris},
    written,
};
use std::{collections::HashMap, ptr::addr_of_mut, sync::atomic::AtomicBool};

/// A list for JavaScript
#[allow(dead_code)] // only kept so its place stays the same
enum List {
    F64(Vec<f64>),
    F32(Vec<f32>),
    I32(Vec<i32>),
    U32(Vec<u32>),
    I16(Vec<i16>),
    I8(Vec<i8>),
    U8(Vec<u8>),
}
macro_rules! lists {
    ($($kind:ident $of:ty),*) => {
        $(impl From<Vec<$of>> for List {
            fn from(v: Vec<$of>) -> List {
                List::$kind(v)
            }
        })*
        impl List {
            fn place(&self) -> [usize; 2] {
                match self {
                    // an empty one is nowhere, which may not be a place for its kind
                    $(List::$kind(v) => [if v.is_empty() { 0 } else { v.as_ptr() as usize }, v.len()],)*
                }
            }
        }
    };
}
lists!(F64 f64, F32 f32, I32 i32, U32 u32, I16 i16, I8 i8, U8 u8);

#[derive(Default)]
struct State {
    store: Store,
    /// a file that is imported, and its triangles
    file: Option<Glb>,
    tris: Tris,
    /// a file that is made for another program
    save: Save,
    /// people, and the clothes of their own by number
    people: Option<People>,
    tied: HashMap<u32, Tied>,
    lands: Lands,
    hills: comp::Hills,
    // the picture from the last strip(), sky() or normals(), and the answer of the last find() or look()
    im: Picture,
    found: [f64; 12],
    // the lists that were given last, and where they are
    made: Vec<List>,
    places: Vec<[usize; 2]>,
}
impl State {
    /// Gives lists to askRust() in js/draw/rust.js: a place with where each one is, and how long
    fn give(&mut self, lists: impl IntoIterator<Item = List>) -> *const [usize; 2] {
        self.made = lists.into_iter().collect();
        self.places = self.made.iter().map(List::place).collect();
        self.places.as_ptr()
    }
}
// what meshOf() and made() in JavaScript expect first
fn model(b: Built) -> [List; 6] {
    [b.p.into(), b.n.into(), b.id2.into(), b.bb.into(), b.nd.into(), b.edges.into()]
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
// ---------- work on the side, see askRust(). Each takes over the last rooms, the last one first ----------
/// Makes a model with these corners ready: see meshOf() in mesh.js
#[unsafe(no_mangle)]
extern "C" fn build(k: f64, x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let i = s.store.list::<i16>();
    s.give(model(build::build(&i, k, [x, y, z])))
}
/// Makes a model from any triangles, see addMesh() in mesh.js. All lists are empty if some numbers are not finite
#[unsafe(no_mangle)]
extern "C" fn pack() -> *const [usize; 2] {
    let s = state();
    let [uv, v] = [0, 1].map(|_| s.store.list());
    let Some((i, dim, u, k)) = build::pack(&v, &uv) else {
        return s.give((0..9).map(|_| Vec::<u8>::new().into()));
    };
    let lists = model(build::build(&i, 1.0, dim));
    s.give(lists.into_iter().chain([i.into(), vec![dim[0], dim[1], dim[2], k].into(), u.into()]))
}
/// The mirror image of a model
#[unsafe(no_mangle)]
extern "C" fn flip(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let [mut uv, mut i] = [0, 1].map(|_| s.store.list());
    build::flip(&mut i, &mut uv);
    let lists = model(build::build(&i, 1.0, [x, y, z]));
    s.give(lists.into_iter().chain([i.into(), uv.into()]))
}
#[unsafe(no_mangle)]
extern "C" fn melt(x: f64, y: f64, z: f64, fine: f64) -> *const [usize; 2] {
    let s = state();
    let a = s.store.list();
    s.give(melt::melt(&a, [x, y, z], fine).map(List::from))
}
/// How ropes and what hangs from them are in each picture, see Knots::hang() and askHang() in js/shapes/rope.js
#[unsafe(no_mangle)]
extern "C" fn hang(frames: usize, each: f64, rest: bool, calm: f64, x: f64, z: f64, fresh: bool) -> *const [usize; 2] {
    let s = state();
    let [moved, who, v] = [0, 1, 2].map(|_| s.store.list::<f64>());
    let how = How { each, rest, calm, push: [x, 0.0, z], fresh };
    s.give([Knots::read(&v).hang(&who, &moved, frames, how).into()])
}
#[unsafe(no_mangle)]
extern "C" fn rope_stamp() -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    s.give([Knots::read(&v).stamp().into()])
}
/// A new rope from one place to another
#[unsafe(no_mangle)]
extern "C" fn rope_first(length: f64, r: f64) -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    s.give([tied::first([v[0], v[1], v[2]], [v[3], v[4], v[5]], length, r).into()])
}
#[unsafe(no_mangle)]
extern "C" fn rope_near(most: f64) -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    s.give([vec![tied::near(v.as_chunks().0, most)].into()])
}
/// The camera at some seconds of an animation, see eyesAt() in js/scene/film.js
#[unsafe(no_mangle)]
extern "C" fn film_eyes() -> *const [usize; 2] {
    let s = state();
    let [at, v, t] = [0, 1, 2].map(|_| s.store.list::<f64>());
    s.give([film::eyes(&t, v.as_chunks().0, &at).into_flattened().into()])
}
/// The camera that has some points in the picture, see lookAt() in js/scene/ai.js
#[unsafe(no_mangle)]
extern "C" fn film_frame(fill: f64) -> *const [usize; 2] {
    let s = state();
    let (c, points) = (s.store.list::<f64>(), s.store.list::<f64>());
    let d = |i: usize| [c[i], c[i + 1], c[i + 2]];
    s.give([film::frame(points.as_chunks().0, [d(0), d(3), d(6)], [c[9], c[10]], fill).to_vec().into()])
}
/// How far a step has come after a part t of its time, see ease() in js/scene/film.js
#[unsafe(no_mangle)]
extern "C" fn film_ease(t: f64) -> *const [usize; 2] {
    let s = state();
    let how = s.store.text();
    s.give([vec![film::ease(&how, t)].into()])
}
/// How much a lamp that blinks shines at second s, see blinksAt() in js/scene/film.js
#[unsafe(no_mangle)]
extern "C" fn film_blink(at: f64, seed: f64) -> *const [usize; 2] {
    let s = state();
    let how = s.store.text();
    s.give([vec![film::blink(&how, at, seed)].into()])
}
/// Where the shapes are at second s, see placesAt() in js/scene/film.js
#[unsafe(no_mangle)]
extern "C" fn film_places(at: f64) -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    s.give([film::places(&v, at).into_flattened().into()])
}
#[unsafe(no_mangle)]
extern "C" fn cut(most: f64) -> *const [usize; 2] {
    let s = state();
    let [b, a] = [0, 1].map(|_| s.store.list());
    s.give(cut::cut(&a, &b, most).map(List::from))
}
/// The corners of a shape for cut(), see cornersOf() in cut.js
#[unsafe(no_mangle)]
extern "C" fn corners() -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    let uv = s.store.list::<f32>();
    let p = s.store.list::<f64>();
    let c = cut::corners(&p, &uv, &std::array::from_fn(|i| v[i]), [v[9], v[10], v[11]], [v[12], v[13], v[14]]);
    s.give([c.into_flattened().into()])
}
#[unsafe(no_mangle)]
extern "C" fn fewer(goal: usize) -> *const [usize; 2] {
    let s = state();
    let [b, a] = [0, 1].map(|_| s.store.list());
    s.give(cut::fewer(&a, &b, goal).map(List::from))
}
// ---------- faces with shared points: lists from Faces::pack() in faces.rs ----------
/// The faces in the corners of a shape with this size, see facesOf() in cut.js
#[unsafe(no_mangle)]
extern "C" fn faces(textured: bool, x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let mut q = faces::faces(&s.store.list::<f64>());
    q.resize([1.0 / x, 1.0 / y, 1.0 / z]);
    s.give([q.pack(textured).into()])
}
/// Faces at this size as loose triangles, their places in the picture, and the faces as the new model keeps them
#[unsafe(no_mangle)]
extern "C" fn face_tris(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    q.resize([x, y, z]);
    let [v, uv] = faces::triangles(&q);
    q.fit();
    s.give([v.into(), if textured { uv } else { Vec::new() }.into(), q.pack(textured).into()])
}
/// Which way the corners of a model of this size face, from how it is without the edges that are chosen as sharp or soft
#[unsafe(no_mangle)]
extern "C" fn face_light(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let mut q = s.faces();
    let mut n = s.store.list::<i16>();
    q.resize([x, y, z]);
    for (n, to) in n.as_chunks_mut::<3>().0.iter_mut().zip(faces::facing(&q)) {
        if let Some(to) = to {
            *n = to.map(|v| (v * 32767.0).round() as i16);
        }
    }
    s.give([n.into()])
}
/// The number of the surface of each face, see `mats` in js/scene/files.js
#[unsafe(no_mangle)]
extern "C" fn face_surfaces() -> *const [usize; 2] {
    let s = state();
    let q = s.faces();
    s.give([q.f.iter().map(|f| f.m as i32).collect::<Vec<i32>>().into()])
}
/// Gives the faces in the list surface number m
#[unsafe(no_mangle)]
extern "C" fn face_surface(m: usize) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::give_surface(&mut q, &on, m as u8);
    s.give([q.pack(textured).into()])
}
/// The triangles of a model that have surface number m, as a model that stands in the same place. See surfacesOf() in
/// build.js. A bent one also tells which triangles its own are pieces of. Light goes evenly from one part to the next, since the corners face the same way as in the whole model
#[unsafe(no_mangle)]
extern "C" fn face_part(m: usize, k: f64, x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let from = s.store.list::<i32>();
    let q = s.faces();
    let uv = s.store.list::<f32>();
    let n = s.store.list::<i16>();
    let i = s.store.list::<i16>();
    let mut own = q.owners();
    if !from.is_empty() {
        own = from.iter().map(|t| own[*t as usize]).collect();
    }
    let i = faces::only(&i, 9, &own, m);
    let mut b = build::build(&i, k, [x, y, z]);
    b.n = faces::only(&n, 9, &own, m);
    s.give(model(b).into_iter().chain([i.into(), faces::only(&uv, 6, &own, m).into()]))
}
/// Cuts edges off. Without the last list if there is nothing to cut. See bevel() in bevel.rs. There are fewer faces
/// across if there would be more than `most` triangles
#[unsafe(no_mangle)]
extern "C" fn face_bevel(wide: f64, many: usize, most: usize) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let all = (1..=many).rev().map(|n| {
        let mut q = q.clone();
        let new = bevel::bevel(&mut q, &on, &at, wide, n);
        (q, new)
    });
    let (q, new) = all.into_iter().find(|a| a.0.triangles() <= most).unwrap_or((q.clone(), Vec::new()));
    s.give([q.pack(textured).into(), new.into()])
}
/// Cuts along a line in the picture, and gives the new edges. See knife() in knife.rs
#[unsafe(no_mangle)]
extern "C" fn face_knife(x0: f64, y0: f64, x1: f64, y1: f64, through: bool, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let view = s.view();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let new = knife::knife(&mut q, &view, [[x0, y0], [x1, y1]], through, axis(mirror));
    s.give([q.pack(textured).into(), new.into()])
}
/// The place in the world that is under a pixel, or nothing
#[unsafe(no_mangle)]
extern "C" fn face_touch(x: f64, y: f64) -> *const [usize; 2] {
    let s = state();
    let at = s.store.list::<f64>();
    let at = Place::read(&at);
    let view = View::read(&s.store.list(), &at);
    let q = s.faces();
    s.give([sculpt::touch(&q, &view, [x, y]).map_or(Vec::new(), |p| at.world(p).to_vec()).into()])
}
/// One touch of the brush at a place in the world, and how many points it reached. See sculpt() in sculpt.rs
#[unsafe(no_mangle)]
extern "C" fn face_sculpt(x: f64, y: f64, z: f64, size: f64, force: f64, smooth: bool, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let to = at.model([x, y, z]);
    let near = sculpt::sculpt(&mut q, &at, &sculpt::Brush { to, size, force, smooth, mirror: axis(mirror) });
    s.give([q.pack(textured).into(), vec![near as i32].into()])
}
/// Makes the edges in the list sharp (1), soft (2) or as they are by themselves (0). See mark_edges() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_mark(how: usize) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::mark_edges(&mut q, &on, [None, Some(true), Some(false)][how]);
    s.give([q.pack(textured).into()])
}
/// The same faces in a mirror, see flipMesh() in build.js
#[unsafe(no_mangle)]
extern "C" fn face_flip() -> *const [usize; 2] {
    let s = state();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    q.flip();
    s.give([q.pack(textured).into()])
}
impl State {
    // the faces in the last room
    fn faces(&mut self) -> Faces {
        Faces::read(&self.store.list::<u32>()).expect("faces from here are never wrong").0
    }
    // where the model is, and before that how a view shows it
    fn view(&mut self) -> View {
        let at = Place::read(&self.store.list());
        View::read(&self.store.list(), &at)
    }
}
/// What edit.js draws: the two ends of each edge, how many corners each face has, the point at each corner, the
/// points around the holes, and for each edge 1 if it is chosen as sharp, 2 if soft and 0 if not
#[unsafe(no_mangle)]
extern "C" fn face_look() -> *const [usize; 2] {
    let s = state();
    let q = s.faces();
    let whole = |a: Vec<usize>| a.into_iter().map(|v| v as i32).collect::<Vec<i32>>();
    let marks = edit::edges(&q).iter().map(|[a, b]| q.e.get(&[*a.min(b), *a.max(b)]).map_or(0, |sharp| 2 - *sharp as i32)).collect::<Vec<i32>>();
    s.give([
        whole(edit::edges(&q).concat()).into(),
        whole(q.f.iter().map(|f| f.len()).collect()).into(),
        whole(q.f.iter().flatten().map(|c| c.0).collect()).into(),
        whole(tools::holes(&q).iter().flatten().map(|c| c.0).collect()).into(),
        marks.into(),
    ])
}
/// The pixel of every point, and what can be seen, or nothing for that with `through`. See seen() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_seen(through: bool) -> *const [usize; 2] {
    let s = state();
    let view = s.view();
    let q = s.faces();
    s.give([view.pixels(&q).into(), if through { Vec::new() } else { edit::seen(&q, &view) }.into()])
}
/// The one under the pointer, or -1. See pick() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_pick(kind: usize, x: f64, y: f64, near: f64, through: bool) -> *const [usize; 2] {
    let s = state();
    let only = s.store.list::<i32>();
    let view = s.view();
    let q = s.faces();
    let i = edit::pick(&q, &view, Kind::from(kind), &only, [x, y], near, through);
    s.give([vec![i.map_or(-1, |i| i as i32)].into()])
}
/// Those inside a box. See inside() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_box(kind: usize, x0: f64, y0: f64, x1: f64, y1: f64, through: bool) -> *const [usize; 2] {
    let s = state();
    let view = s.view();
    let q = s.faces();
    s.give([edit::inside(&q, &view, Kind::from(kind), [[x0, y0], [x1, y1]], through).into()])
}
/// The selection as another kind. See swap() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_swap(from: usize, to: usize) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let q = s.faces();
    s.give([edit::swap(&q, Kind::from(from), Kind::from(to), &on).into()])
}
/// The selection with more around it, or less. See reach() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_reach(kind: usize, how: usize) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let q = s.faces();
    s.give([edit::reach(&q, Kind::from(kind), &on, edit::Reach::from(how)).into()])
}
/// Where some points are in the world, and the box around them. See places() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_places() -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let q = s.faces();
    s.give(edit::places(&q, &on, &at).map(|a| a.concat().into()))
}
// how edit.js tells which way the mirror is, where -1 is none
fn axis(mirror: i32) -> Option<usize> {
    usize::try_from(mirror).ok()
}
/// The same things on the other side of the middle. See twins_of() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_twins(kind: usize, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let q = s.faces();
    s.give([axis(mirror).map_or(Vec::new(), |a| edit::twins_of(&q, Kind::from(kind), &on, a)).into()])
}
/// The faces after some points have moved. The last list is the rows, the middle, how far, and how soft, see shift() in edit.rs
#[unsafe(no_mangle)]
extern "C" fn face_move(mirror: i32) -> *const [usize; 2] {
    let s = state();
    let by = s.store.list::<f64>();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let m = edit::Move { by: &std::array::from_fn(|i| by[i]), mid: [by[9], by[10], by[11]], d: [by[12], by[13], by[14]], soft: by[15], mirror: axis(mirror) };
    edit::shift(&mut q, &on, &at, &m);
    s.give([q.pack(textured).into()])
}
/// Pulls out the faces in the list. See extrude() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_extrude(far: f64, each: bool) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::extrude(&mut q, &on, &at, far, each);
    s.give([q.pack(textured).into()])
}
/// Cuts all the way around across an edge: the faces, and the numbers of the new edges. See loop_cuts() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_loop(edge: usize, many: usize, slide: f64, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let on = tools::loop_cuts(&mut q, edge, many, slide, axis(mirror));
    s.give([q.pack(textured).into(), on.into()])
}
/// Makes the faces in the list smaller, with a rim around. See inset() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_inset(wide: f64, each: bool) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::inset(&mut q, &on, &at, wide, each);
    s.give([q.pack(textured).into()])
}
/// Takes away what is in the list. The faces can be none at all, and such a list must not come back here
#[unsafe(no_mangle)]
extern "C" fn face_delete(kind: usize) -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::delete(&mut q, Kind::from(kind), &on);
    s.give([q.pack(textured).into()])
}
/// Fills the holes at some points, or all of them: the faces, and the numbers of the new ones. See fill() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_fill() -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let new = tools::fill(&mut q, &on);
    s.give([q.pack(textured).into(), new.into()])
}
/// Joins points that are closer than `near`, or all of them if it is 0: the faces, and the numbers of the points now.
/// See join() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_join(near: f64, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let now = tools::both(&mut q, Kind::Point, &on, axis(mirror), Kind::Point, |q, on| tools::join(q, on, &at, (near > 0.0).then_some(near)));
    s.give([q.pack(textured).into(), now.into()])
}
/// Turns the faces in the list around. See turn_around() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_turn() -> *const [usize; 2] {
    let s = state();
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    tools::turn_around(&mut q, &on);
    s.give([q.pack(textured).into()])
}
/// Divides the faces in the list `times` times, or smooths all of them: the faces, and the numbers of the new ones. It
/// stops before there are more than `most` triangles. See divide() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_divide(times: usize, smooth: bool, most: usize) -> *const [usize; 2] {
    let s = state();
    let mut on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    for _ in 0..times {
        let mut next = q.clone();
        let new = tools::divide(&mut next, &on, smooth);
        if next.triangles() > most {
            break;
        }
        (q, on) = (next, new);
    }
    s.give([q.pack(textured).into(), on.into()])
}
/// New faces between two holes, or two rows of edges: the faces, and the numbers of the new ones. See bridge() in tools.rs
#[unsafe(no_mangle)]
extern "C" fn face_bridge(kind: usize, mirror: i32) -> *const [usize; 2] {
    let s = state();
    let at = Place::read(&s.store.list());
    let on = s.store.list::<i32>();
    let (mut q, textured) = Faces::read(&s.store.list::<u32>()).expect("faces from here are never wrong");
    let new = tools::both(&mut q, Kind::from(kind), &on, axis(mirror), Kind::Face, |q, on| tools::bridge(q, Kind::from(kind), on, &at));
    s.give([q.pack(textured).into(), new.into()])
}
/// The points and faces of a model from outlines. `kind` is 0 for a flat drawing that is as thick as `x`, 1 for a pipe
/// that ends where it starts if `x` is 1, 2 for a hull, and 3 for a truss in `x` parts. See drawn.rs
#[unsafe(no_mangle)]
extern "C" fn face_drawn(kind: usize, x: f64) -> *const [usize; 2] {
    let s = state();
    let many = s.store.list::<i32>();
    let v = s.store.list::<f64>();
    let (points, corners) = match kind {
        0 => drawn::flat(v.as_chunks().0, x),
        1 => drawn::pipe(v.as_chunks().0, x == 1.0),
        3 => drawn::truss([[v[0], v[1], v[2]], [v[3], v[4], v[5]]], [v[6], v[7]], v[8], many[0] as usize, x as usize),
        _ => {
            let mut rest = v.as_chunks::<3>().0;
            let take = |n: &i32| {
                let (a, b) = rest.split_at(*n as usize);
                rest = b;
                a.to_vec()
            };
            drawn::hull(&many.iter().map(take).collect::<Vec<_>>())
        }
    };
    s.give([points.into(), corners.into()])
}
/// A model that someone wrote as points and faces: its middle and half its size, the faces, and the numbers of those that
/// could not be used. The first two are empty if none of them could. See written() in written.rs
#[unsafe(no_mangle)]
extern "C" fn face_written(round: usize, most: usize) -> *const [usize; 2] {
    let s = state();
    let corners = s.store.list::<i32>();
    let (q, wrong) = written::written(&s.store.list::<f64>(), &corners, round, most);
    let (frame, faces) = q.map(written::fitted).unwrap_or_default();
    s.give([frame.into(), faces.into(), wrong.into()])
}
/// Can the list from a file belong to a model with so many triangles? See meshes() in files.js
#[unsafe(no_mangle)]
extern "C" fn face_good(tris: usize, textured: bool) -> bool {
    Faces::read(&state().store.list::<u32>()).is_some_and(|(q, t)| q.triangles() == tris && t == textured)
}
/// The JSON in the last room
fn told(s: &mut State) -> serde_json::Value {
    serde_json::from_str(&s.store.text()).expect("JavaScript writes it")
}
/// The particles of an effect, see askDust() in effects.js: the numbers of the bundles, the particles in them, and
/// the same ones with all decimals
#[unsafe(no_mangle)]
extern "C" fn dust() -> *const [usize; 2] {
    let s = state();
    let (name, v) = comp::dust(&told(s));
    let mut ps = effects::particles(&name, &v);
    let (heads, d) = effects::bundles(&mut ps);
    s.give([heads.into(), d.into(), ps.into_flattened().into()])
}
/// The heights of a terrain before and after painting, see landHeights() in land.js
#[unsafe(no_mangle)]
extern "C" fn heights(v: f64, n: f64, r: f64, slope: f64) -> *const [usize; 2] {
    let s = state();
    let paint = s.store.list();
    let land = Land { kind: &s.store.text(), set: [v, n, r, slope], paint: &paint };
    let base = s.lands.base(&land, s.store.dice()).to_vec();
    let h = s.lands.heights(&land, s.store.dice());
    s.give([base.into(), h.into()])
}
/// The terrain as a model, see landModel() in land.js
#[unsafe(no_mangle)]
extern "C" fn land(v: f64, n: f64, r: f64, slope: f64, rx: f64, rz: f64) -> *const [usize; 2] {
    let s = state();
    let paint = s.store.list();
    let land = Land { kind: &s.store.text(), set: [v, n, r, slope], paint: &paint };
    let (shape, h) = s.lands.model(&land, s.store.dice(), rx, rz);
    s.give([h.into()].into_iter().chain(shape_lists(shape)))
}
fn shape_lists(s: Shape) -> Vec<List> {
    let mut out = Vec::from(model(s.built));
    out.extend([s.i.into(), s.uv.into(), s.far.into_flattened().into(), vec![s.k, s.r].into()]);
    out
}
/// Does something with the shape in the last 6 rooms, see askShape() in build.js
fn with_shape(s: &mut State, [rx, rz, twist, curve]: [f64; 4], f: impl FnOnce(&Asked, &mut Lands, &[f32]) -> Vec<List>) {
    let paint = s.store.list();
    let [uv, out, tris, set] = [0, 1, 2, 3].map(|_| s.store.list::<f64>());
    let name = s.store.text();
    // terrain has its kind after its type
    let (kind, terrain) = name.split_once(' ').unwrap_or((&name, ""));
    let land = Land { kind: terrain, set: if kind == "land" { [set[0], set[1], set[2], set[3]] } else { [0.0; 4] }, paint: &paint };
    let (tris, out) = (tris.as_chunks().0, out.as_chunks().0);
    let a = Asked { kind, set: &set, tris, out, uv: &uv, land, rx, rz, twist, curve };
    let lists = f(&a, &mut s.lands, s.store.dice());
    s.give(lists);
}
/// A shape as a model, and for a bent one which triangle each of its own is a piece of
#[unsafe(no_mangle)]
extern "C" fn shape(rx: f64, rz: f64, twist: f64, curve: f64) -> *const [usize; 2] {
    let s = state();
    with_shape(s, [rx, rz, twist, curve], |a, lands, g| {
        let mut q = a.made(lands, g);
        let from = std::mem::take(&mut q.from);
        let mut out = shape_lists(q);
        out.push(from.into());
        out
    });
    s.places.as_ptr()
}
/// A shape as lines: how many points each has, and then all the points. Lines that JavaScript has are the triangles
#[unsafe(no_mangle)]
extern "C" fn lines(rx: f64, rz: f64, twist: f64, curve: f64) -> *const [usize; 2] {
    let s = state();
    let many = s.store.list::<f64>();
    with_shape(s, [rx, rz, twist, curve], |a, lands, g| {
        let mut at = a.tris;
        let own = many.iter().map(|n| at.split_off(..*n as usize).unwrap().to_vec()).collect();
        let out = a.lines(own, lands, g);
        let many: Vec<f64> = out.iter().map(|l| l.len() as f64).collect();
        vec![many.into(), out.concat().into_flattened().into()]
    });
    s.places.as_ptr()
}
/// The outline of a shape that is spun around the middle
#[unsafe(no_mangle)]
extern "C" fn outline() -> *const [usize; 2] {
    let s = state();
    let set = s.store.list();
    let line = shapes::line_of(&s.store.text(), &set).expect("this shape has no outline");
    s.give([line.into_flattened().into()])
}
/// A simple shape: its corners, which way they face, and the corners again with every triangle facing out
#[unsafe(no_mangle)]
extern "C" fn simple() -> *const [usize; 2] {
    let s = state();
    let kind = s.store.text();
    let (p, n) = shapes::simple(&kind);
    s.give([p, n, shapes::facing_out(&kind)].map(|a| a.into_flattened().into()))
}
/// What is done to a finished picture, see js/draw/render.js. The picture is in the first room and is changed there
fn painted(w: usize, change: impl FnOnce(&mut [[u8; 4]], usize)) -> *const [usize; 2] {
    let s = state();
    let d = s.store.paint();
    change(d, w);
    s.places = vec![[d.as_ptr() as usize, d.len() * 4]];
    s.places.as_ptr()
}
#[unsafe(no_mangle)]
extern "C" fn bloom(w: usize, power: f64) -> *const [usize; 2] {
    let hot = state().store.list();
    painted(w, |d, w| post::bloom(d, &hot, w, power))
}
#[unsafe(no_mangle)]
extern "C" fn unmix() -> *const [usize; 2] {
    painted(0, |d, _| post::unmix(d))
}
#[unsafe(no_mangle)]
extern "C" fn flare(w: usize) -> *const [usize; 2] {
    let lights = state().store.list();
    painted(w, |d, w| post::flare(d, w, lights.as_chunks().0))
}
#[unsafe(no_mangle)]
extern "C" fn highlights(w: usize) -> *const [usize; 2] {
    let s = state();
    let hot = s.store.list();
    s.give([post::highlights(hot, w).into()])
}
#[unsafe(no_mangle)]
extern "C" fn stars(w: usize) -> *const [usize; 2] {
    let stars = state().store.list();
    painted(w, |d, w| post::stars(d, w, stars.as_chunks().0))
}
#[unsafe(no_mangle)]
extern "C" fn looks() -> *const [usize; 2] {
    let kind = state().store.text();
    painted(0, |d, _| post::look(d, &kind))
}
#[unsafe(no_mangle)]
extern "C" fn tint(r: f64, g: f64, b: f64, power: f64) -> *const [usize; 2] {
    painted(0, |d, _| post::tint(d, [r, g, b], power))
}
#[unsafe(no_mangle)]
extern "C" fn dark_corners(w: usize, power: f64) -> *const [usize; 2] {
    painted(w, |d, w| post::corners(d, w, power))
}
#[unsafe(no_mangle)]
extern "C" fn color_edges(w: usize, power: f64) -> *const [usize; 2] {
    painted(w, |d, w| post::color_edges(d, w, power))
}
#[unsafe(no_mangle)]
extern "C" fn retro(w: usize, frame: f64) -> *const [usize; 2] {
    let kind = state().store.text();
    painted(w, |d, w| post::retro(d, w, &kind, frame))
}
#[unsafe(no_mangle)]
extern "C" fn fewer_colors(w: usize, n: usize, dither: f64) -> *const [usize; 2] {
    painted(w, |d, w| post::fewer_colors(d, w, n, dither != 0.0))
}
/// The triangles of letters in a picture that is `w` wide, see js/shapes/text.js
#[unsafe(no_mangle)]
extern "C" fn letters(w: usize, h: usize, deep: f64, cut: f64) -> *const [usize; 2] {
    let s = state();
    let f = s.store.list();
    s.give([text::letters(&f, w, h, deep, cut).into_flattened().into()])
}
/// How simple models can be far away, see lighter() in detail.js
#[unsafe(no_mangle)]
extern "C" fn far_steps(k: f64, most: f64) -> *const [usize; 2] {
    let s = state();
    let (shapes, eyes) = (s.store.list::<f64>(), s.store.list::<f64>());
    s.give([detail::far_steps(eyes.as_chunks().0, shapes.as_chunks().0, k, most).into()])
}
#[unsafe(no_mangle)]
extern "C" fn far_copies(r: f64, k: f64, most: f64) -> *const [usize; 2] {
    let s = state();
    let [sizes, at, eyes] = [0; 3].map(|_| s.store.list::<f64>());
    s.give([detail::far_copies(eyes.as_chunks().0, at.as_chunks().0, &sizes, r, k, most).into()])
}
/// A model with fewer corners, see rough() in detail.js
#[unsafe(no_mangle)]
extern "C" fn rough(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let [uv, n, p] = [0, 1, 2].map(|_| s.store.list());
    let (p, n, uv) = detail::rough(&p, &n, &uv, [x, y, z]);
    s.give([p.into(), n.into(), uv.into()])
}
/// The picture of a screen, see screen.rs. `tex` is the number of the pattern
#[unsafe(no_mangle)]
extern "C" fn screen(tex: f64) -> *const [usize; 2] {
    let s = state();
    let words = s.store.text();
    s.give([screen::picture(Tex::read(&mut Read::new(&[tex])), &words).into()])
}
/// Work on the normal map in the last room, see detail.js. These numbers are cols, q, W and R of it
#[unsafe(no_mangle)]
extern "C" fn nm_places(cols: usize, q: usize, w: usize, r: f64, h: f64, n: usize) -> *const [usize; 2] {
    state().give([detail::places(&NormalMap { px: &[], cols, q, w, r }, h, n).into()])
}
#[unsafe(no_mangle)]
extern "C" fn nm_flip(cols: usize, q: usize, w: usize, r: f64, n: usize) -> *const [usize; 2] {
    let s = state();
    let px = s.store.list();
    s.give([detail::flip(&NormalMap { px: &px, cols, q, w, r }, n).into()])
}
#[unsafe(no_mangle)]
extern "C" fn nm_fit(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let mut px = s.store.list();
    detail::fit(&mut px, [x, y, z]);
    s.give([px.into()])
}
#[unsafe(no_mangle)]
extern "C" fn nm_pack() -> *const [usize; 2] {
    let s = state();
    let px = s.store.list();
    s.give([detail::pack(&px).into()])
}
#[unsafe(no_mangle)]
extern "C" fn nm_unpack() -> *const [usize; 2] {
    let s = state();
    let px = s.store.list();
    s.give([detail::unpack(&px).into()])
}
// ---------- paint, see js/shapes/paint.js ----------
#[unsafe(no_mangle)]
extern "C" fn pack_cells() -> *const [usize; 2] {
    let s = state();
    let w = s.store.list();
    s.give([paint::pack(&w).into()])
}
/// The list is empty if something is wrong
#[unsafe(no_mangle)]
extern "C" fn unpack_cells(cells: usize) -> *const [usize; 2] {
    let s = state();
    let a = s.store.list();
    s.give([paint::unpack(&a, cells).unwrap_or_default().into()])
}
#[unsafe(no_mangle)]
extern "C" fn mix_cells(t: u32) -> *const [usize; 2] {
    let s = state();
    let [b, mut a] = [0, 1].map(|_| s.store.list());
    paint::mix(&mut a, &b, t);
    s.give([a.into()])
}
fn tree_lists(t: Tree) -> [List; 3] {
    [t.id.into(), t.bb.into(), t.nd.into()]
}
// ---------- importing files: js/shapes/glb.js and js/shapes/mesh.js ----------
/// The last list is what went wrong, or empty
fn or_error<const N: usize>(r: Result<[List; N], String>) -> impl Iterator<Item = List> {
    let (lists, e) = match r {
        Ok(a) => (a, String::new()),
        Err(e) => (std::array::from_fn(|_| Vec::<u8>::new().into()), e),
    };
    lists.into_iter().chain([e.into_bytes().into()])
}
fn json(v: Vec<String>) -> List {
    serde_json::Value::from(v).to_string().into_bytes().into()
}
/// Opens the GLB file in the last room
#[unsafe(no_mangle)]
extern "C" fn glb() -> *const [usize; 2] {
    let s = state();
    let r = Glb::open(s.store.list()).map(|g| {
        s.file = Some(g);
        []
    });
    s.give(or_error(r))
}
/// The pictures it needs, with 3 numbers each: the texture, where it is in the file or -1, and its length; and for
/// each its kind, or else its address
#[unsafe(no_mangle)]
extern "C" fn glb_pictures() -> *const [usize; 2] {
    let s = state();
    let r = s.file.as_ref().unwrap().needed().map(|all| {
        let at = all.iter().flat_map(|n| {
            let [a, l] = n.at.map_or([-1.0, 0.0], |v| v.map(|v| v as f64));
            [n.tex as f64, a, l]
        });
        [at.collect::<Vec<_>>().into(), json(all.iter().map(|n| n.text.clone()).collect())]
    });
    s.give(or_error(r))
}
/// The pixels of texture i
#[unsafe(no_mangle)]
extern "C" fn glb_picture(i: usize, w: usize, h: usize) {
    let s = state();
    let d = s.store.list();
    s.file.as_mut().unwrap().picture(i, Pixels { d, w, h });
}
/// The animations: 3 numbers for each, its number and where it starts and ends, and their names
#[unsafe(no_mangle)]
extern "C" fn glb_animations() -> *const [usize; 2] {
    let s = state();
    let all = s.file.as_mut().unwrap().animations();
    let v: Vec<f64> = all.iter().flat_map(|a| [a.at as f64, a.from, a.to]).collect();
    s.give([v.into(), json(all.into_iter().map(|a| a.name).collect())])
}
/// Makes the triangles at time t of animation i, or as they were saved if that is -1. Gives how many there are, and
/// the textures on them: 2 numbers for each, the texture and the limit for holes or -1
#[unsafe(no_mangle)]
extern "C" fn glb_triangles(i: i32, t: f64, max: usize) -> *const [usize; 2] {
    let s = state();
    let g = s.file.as_mut().unwrap();
    let r = g.triangles((i >= 0).then_some((i as usize, t)), max).map(|t| {
        s.tris = t;
        let skins: Vec<f64> = g.skins.iter().flat_map(|q| [q.tex as f64, q.limit.unwrap_or(-1.0)]).collect();
        [vec![s.tris.on.len() as f64].into(), skins.into()]
    });
    s.give(or_error(r))
}
/// Sorts them into parts, see Tris::group()
#[unsafe(no_mangle)]
extern "C" fn tris_parts() -> *const [usize; 2] {
    let s = state();
    let v = s.tris.group();
    s.give([v.into()])
}
/// The corners in part i and their places in its texture, or of everything if it is -1
#[unsafe(no_mangle)]
extern "C" fn tris_part(i: i32) -> *const [usize; 2] {
    let s = state();
    let (v, uv) = s.tris.part((i >= 0).then_some(i as usize));
    s.give([v.into(), uv.into()])
}
/// A picture of them
#[unsafe(no_mangle)]
extern "C" fn tris_draw(w: usize, h: usize) -> *const [usize; 2] {
    let s = state();
    let px = s.tris.draw(w, h, &s.file.as_ref().unwrap().drawn());
    s.give([px.into()])
}
/// Reads an OBJ file. The rooms have its text, the names of the materials with a line each, and 8 numbers for each:
/// its look, and 1 if it has a texture. Gives how many triangles there are, and 1 if they have no color
#[unsafe(no_mangle)]
extern "C" fn obj(max: usize) -> *const [usize; 2] {
    let s = state();
    let looks = s.store.list::<f64>();
    let names = s.store.text();
    let text = s.store.text();
    let mats = names.split('\n').zip(looks.as_chunks::<8>().0).enumerate();
    let mats = mats.map(|(i, (n, q))| (n, (std::array::from_fn(|k| q[k]), (q[7] != 0.0).then_some(i)))).collect();
    let r = tris::obj(&text, &mats, max).map(|(t, plain)| {
        s.tris = t;
        [vec![s.tris.on.len() as f64, plain as u8 as f64].into()]
    });
    s.give(or_error(r))
}
/// The materials in the text of .mtl files: a name, and the pictures of its color and holes or "", and 14 numbers: the
/// look without the picture of its color, and with it
#[unsafe(no_mangle)]
extern "C" fn mtl() -> *const [usize; 2] {
    let s = state();
    let all = tris::mtl(&s.store.text());
    let looks: Vec<f64> = all.iter().flat_map(|m| m.looks).flatten().collect();
    let names = all.into_iter().flat_map(|m| {
        let [a, b] = m.pics.map(Option::unwrap_or_default);
        [m.name, a, b]
    });
    s.give([json(names.collect()), looks.into()])
}
/// The corners in an STL file, and how many triangles it has
#[unsafe(no_mangle)]
extern "C" fn stl(max: usize) -> *const [usize; 2] {
    let s = state();
    let (v, n) = tris::stl(&s.store.list(), max).map_or_else(|n| (Vec::new(), n), |v| {
        let n = v.len() / 3;
        (v, n)
    });
    s.give([v.into_flattened().into(), vec![n as f64].into()])
}
/// Puts the holes of the last picture in the one before it
#[unsafe(no_mangle)]
extern "C" fn cut_out(w: usize, h: usize, w2: usize, h2: usize) -> *const [usize; 2] {
    let s = state();
    let clear = Pixels { d: s.store.list(), w: w2, h: h2 };
    let mut im = Pixels { d: s.store.list(), w, h };
    tris::cut_out(&mut im, &clear);
    s.give([im.d.into()])
}
#[unsafe(no_mangle)]
extern "C" fn holes() -> *const [usize; 2] {
    let s = state();
    let yes = tris::has_holes(&s.store.list());
    s.give([vec![yes as u8].into()])
}

// ---------- files for other programs: saveModel() in js/shapes/glb.js ----------
impl State {
    /// A shape to save from 2 rooms: where it stands, 15 numbers for each copy of it, and its name and material
    fn part(&mut self) -> (Part, Vec<Place>) {
        let look = told(self);
        let at = self.store.list::<f64>().as_chunks::<15>().0.iter().map(|a| Place::read(a)).collect();
        (Part { name: look["n"].as_str().unwrap_or("Shape").into(), look }, at)
    }
}
/// Adds a shape to the GLB file, from its triangles, their places in the picture, and its faces or nothing. With `own`
/// that is only the faces with the surface `m`. False if its numbers are not finite
#[unsafe(no_mangle)]
extern "C" fn save_part(own: bool, m: usize) -> bool {
    let s = state();
    let (part, at) = s.part();
    let q = Faces::read(&s.store.list::<u32>()).map(|q| q.0);
    let uv = s.store.list::<f32>();
    let p = s.store.list::<f64>();
    s.save.add(part, p.as_chunks().0, &uv, q.as_ref(), &at, own.then_some(m)).is_some()
}
/// Adds a shape to the OBJ file, from its faces
#[unsafe(no_mangle)]
extern "C" fn save_faces(own: bool, m: usize) -> bool {
    let s = state();
    let (part, at) = s.part();
    let q = s.faces();
    s.save.add_faces(part, &q, &at, own.then_some(m)).is_some()
}
/// The GLB file. The last room has the name and the kinds of the pictures, and each picture has a room before it
#[unsafe(no_mangle)]
extern "C" fn save_glb() -> *const [usize; 2] {
    let s = state();
    let t = told(s);
    let kinds = t["pics"].as_array().cloned().unwrap_or_default();
    let mut pics: Vec<(String, Vec<u8>)> = kinds.iter().rev().map(|k| (k.as_str().unwrap_or("").into(), s.store.list())).collect();
    pics.reverse();
    let b = s.save.glb(t["n"].as_str().unwrap_or("Model"), &pics);
    s.give([b.into()])
}
#[unsafe(no_mangle)]
extern "C" fn save_obj() -> *const [usize; 2] {
    let s = state();
    let t = s.save.obj();
    s.give([t.into_bytes().into()])
}

// ---------- people: js/people/people.js, js/people/figure.js and js/people/clothes.js ----------
impl State {
    fn people(&mut self) -> &mut People {
        self.people.as_mut().unwrap()
    }
    /// A person from 2 rooms: the words and the numbers, see whoLists() in people.js
    fn who(&mut self) -> Who {
        let n = self.store.list::<f64>();
        let words = self.store.text();
        let mut w = words.split(' ').map(String::from);
        let [sex, hair, top, low, shoe, face] = std::array::from_fn(|_| w.next().unwrap());
        Who { age: n[0], tall: n[1], wide: n[2], grip: n[3], sex, hair, top, low, shoe, face }
    }
    /// How they stand, from a room with the rotation and place of each piece
    fn stand(&mut self, f: f64) -> Stand {
        let v = self.store.list::<f64>();
        let of = |q: &[f64; 12]| (std::array::from_fn(|i| q[i]), [q[9], q[10], q[11]]);
        Stand { m: v.as_chunks::<12>().0.iter().map(of).collect(), f }
    }
    /// Parts of a person as models, for partsFrom() in figure.js. First how many, and 10 numbers for each: the piece,
    /// the name, the middle, half the size, and how wide and long it is compared to its height
    fn give_parts(&mut self, all: &[Boxed]) -> *const [usize; 2] {
        // only the proportions matter, not the size
        let short = |v: f64| format!("{v:.2e}").parse::<f64>().unwrap();
        let mut heads = vec![all.len() as f64];
        let mut lists = Vec::new();
        for q in all {
            let [x, y, z] = q.half;
            let (rx, rz) = (short(x / y), short(z / y));
            heads.extend([q.k as f64, NAMES.iter().position(|n| *n == q.name).map_or(-1.0, |i| i as f64)]);
            heads.extend(q.c.into_iter().chain(q.half).chain([rx, rz]));
            let ask = Asked { kind: "mesh", set: &q.half, tris: &q.tris, out: &q.out, rx, rz, ..Asked::default() };
            lists.extend(shape_lists(ask.made(&mut self.lands, &[])));
            lists.push(q.rest.clone().into());
        }
        self.give([heads.into()].into_iter().chain(lists))
    }
}
/// Reads the body, BODY as text. Gives the box around it, for paint
#[unsafe(no_mangle)]
extern "C" fn body() -> *const [usize; 2] {
    let s = state();
    let b = Body::read(&s.store.text()).unwrap();
    let on = ["skin", "tights", "skirt", "hair"].iter().flat_map(|k| b.part(k)).map(|i| crate::people::at(&b.middle, *i));
    let around = crate::bounds(on.collect::<Vec<_>>().iter());
    s.people = Some(People::new(b));
    s.give([around.as_flattened().to_vec().into()])
}
/// The body of a person: how large 1 in the model is, the eyes and the joint of the head there, and for each piece its
/// joint, its middle and its size
#[unsafe(no_mangle)]
extern "C" fn body_form() -> *const [usize; 2] {
    let s = state();
    let w = s.who();
    let p = s.people();
    let f = p.form(&w);
    let eyes = ["eye.l", "eye.r"].map(|k| p.body.joint(&f.v, k));
    let head = f.at[p.body.piece("head")].j;
    let first = [f.u].into_iter().chain(eyes.into_iter().flatten()).chain(head);
    let v: Vec<f64> = first.chain(f.at.iter().flat_map(|q| [q.joint, q.c, q.s]).flatten()).collect();
    s.give([v.into()])
}
/// The parts that never bend. `bra` and `briefs` tell what underwear of one's own is worn
#[unsafe(no_mangle)]
extern "C" fn body_still(bra: bool, briefs: bool) -> *const [usize; 2] {
    let s = state();
    let w = s.who();
    let all = s.people().still(&w, bra, briefs);
    s.give_parts(&all)
}
/// The others, for a person who stands like this and is f times as large
#[unsafe(no_mangle)]
extern "C" fn body_moving(bra: bool, briefs: bool, f: f64) -> *const [usize; 2] {
    let s = state();
    let m = s.stand(f);
    let w = s.who();
    let all = s.people().moving(&w, bra, briefs, &m);
    s.give_parts(&all)
}
/// Ties garment `id` to a body. The rooms have the person, how they stood, the triangles, and where it was: p, R, s,
/// out, over, and 1 for underwear and for a bra
#[unsafe(no_mangle)]
extern "C" fn body_tie(id: u32, f: f64) -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    let tris = s.store.list::<f64>();
    let m = s.stand(f);
    let who = s.who();
    let g = Garment {
        tris: tris.as_chunks().0,
        p: [v[0], v[1], v[2]],
        r: std::array::from_fn(|i| v[3 + i]),
        s: [v[12], v[13], v[14]],
        out: v[15],
        over: v[16],
        under: v[17] != 0.0,
        bra: v[18] != 0.0,
    };
    let q = s.people().tie(&who, &m, &g);
    s.tied.insert(id, q);
    s.give([])
}
#[unsafe(no_mangle)]
extern "C" fn body_untie(id: u32) {
    state().tied.remove(&id);
}
/// Garment `id` on a person, or no part if they may not wear it
#[unsafe(no_mangle)]
extern "C" fn body_worn(id: u32, f: f64) -> *const [usize; 2] {
    let s = state();
    let m = s.stand(f);
    let who = s.who();
    let all = s.people.as_mut().unwrap().worn(&s.tied[&id], &who, &m);
    s.give_parts(all.as_slice())
}
/// Finds the place for a garment with the points in the last room: how much larger, from where, to where, and how far
/// up the arms must be or -1
#[unsafe(no_mangle)]
extern "C" fn body_fit(f: f64, size: f64, side: f64, up: f64, ahead: f64) -> *const [usize; 2] {
    let s = state();
    let on = s.store.text();
    let x = s.store.list::<f64>();
    let m = s.stand(f);
    let who = s.who();
    let q = s.people().fit(&who, &m, x.as_chunks().0, &Fit { on: &on, size, side, up, ahead });
    let v: Vec<f64> = [q.big].into_iter().chain(q.from).chain(q.to).chain([q.arms.unwrap_or(-1.0)]).collect();
    s.give([v.into()])
}
/// The body as the text of an OBJ file
#[unsafe(no_mangle)]
extern "C" fn body_obj(f: f64, x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let m = s.stand(f);
    let who = s.who();
    let text = s.people().obj(&who, &m, [x, y, z]);
    s.give([text.into_bytes().into()])
}

/// Makes a scene ready. See comp() in comp.rs, and in js/scene/comp.js for what it gives: the scene, which shapes are in it,
/// and the light from the sky, how visible the lamps are and the effects
#[unsafe(no_mangle)]
extern "C" fn comp() -> *const [usize; 2] {
    let s = state();
    let (at, v) = (s.store.list::<f64>(), s.store.list::<f64>());
    let j = told(s);
    let q = comp::comp(&j, &v, &at, s.store.dice(), &mut s.hills);
    let from: Vec<i32> = q.from.iter().flat_map(|a| [a.len() as i32].into_iter().chain(a.iter().copied())).collect();
    let mut more = q.light.to_vec();
    more.extend(q.unseen.iter().map(|v| f64::from(*v)));
    s.give([q.scene.write().into(), from.into(), more.into(), q.effects.into_flattened().into()])
}

// ---------- the ray tracer ----------
/// Where the copies of a scatter stand on the shapes in scene `on`, outside those in scene `out` and never over or under
/// those in scene `keep`, or -1 if there are none: see placeAll() in scatter.js
#[unsafe(no_mangle)]
extern "C" fn scatter(on: i32, out: i32, keep: i32) -> *const [usize; 2] {
    let s = state();
    let along = s.store.list::<f64>();
    let mask = s.store.list();
    let before = s.store.list::<f64>();
    let a = s.store.list::<f64>();
    let three = |i: usize| [a[i], a[i + 1], a[i + 2]];
    let q = scatter::Asked {
        pattern: a[0],
        num: a[1],
        size: a[2],
        vary: a[3],
        lean: a[4] != 0.0,
        c: three(5),
        h: three(8),
        ry: a[11],
        top: a[12],
        lo: three(13),
        hi: three(16),
        mask: &mask,
        before: before.as_chunks().0,
        along: along.as_chunks().0,
        wide: a[19],
    };
    let [on, out, keep] = [on, out, keep].map(|i| (i >= 0).then(|| s.store.world(i as usize)));
    let p = scatter::place(&q, on.as_ref(), out.as_ref(), keep.as_ref());
    let tree = tree_lists(p.tree.unwrap_or(Tree { id: Vec::new(), bb: Vec::new(), nd: Vec::new() }));
    let first = [p.at.into_flattened().into(), p.spots.into_flattened().into(), vec![p.n].into()];
    s.give(first.into_iter().chain(tree))
}
/// The tree over the copies of a part, 13 numbers each, where half its size is x, y, z: see layParts() in scatter.js
#[unsafe(no_mangle)]
extern "C" fn copies(x: f64, y: f64, z: f64) -> *const [usize; 2] {
    let s = state();
    let at = s.store.list::<f64>();
    s.give(tree_lists(scatter::around(at.as_chunks().0, [-x, -y, -z], [x, y, z])))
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
/// What a ray hits in scene `i`, with or without the floor. Gives the place of the 12 numbers from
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
/// What floats and what is inside something in scene `i`, with n things: see troubles() in js/scene/ai.js
#[unsafe(no_mangle)]
extern "C" fn check(i: usize, n: usize) -> *const [usize; 2] {
    let s = state();
    let (ends, thing) = (s.store.list::<f64>(), s.store.list::<u32>());
    let ends: Vec<_> = ends.as_chunks::<5>().0.iter().map(|[a, k, x, y, z]| (*a as usize, *k as usize, [*x, *y, *z])).collect();
    let thing: Vec<_> = thing.iter().map(|v| *v as usize).collect();
    let found = check::check(&s.store.world(i), n, &thing, &ends);
    let out = found.iter().flat_map(|q| [q.with as f64, q.stands.into(), q.gap, q.over.map_or(-1.0, |v| v as f64), q.inside, q.of as f64]).collect::<Vec<f64>>();
    s.give([out.into()])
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
/// The pixels of a normal map for the triangles in the last room, see nmBake() in detail.js
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
extern "C" fn normals(
    i: usize, x: f64, y: f64, z: f64, cols: usize, q: usize, w: usize, h: usize, r: f64,
) -> *const [usize; 2] {
    let s = state();
    let v = s.store.list::<f64>();
    let whole: Vec<i16> = v.iter().map(|v| (v / 4.0 * 32767.0 + 0.5).floor() as i16).collect();
    let faces = build::build(&whole, 4.0, [1.0; 3]).n;
    let map = NormalMap { px: &[], cols, q, w, r };
    let px = s.store.normals(i, &v, &faces, [x, y, z], &map, h);
    s.give([px.into()])
}
