//! Keeps the models, pictures and scenes that js/draw/rust.js moves here.
//!
//! JavaScript fills some rooms with numbers, and then mesh(), pic() and scene() take them over as they
//! are, without another copy.
use crate::{Cam, Dust, Job, Mesh, NormalMap, Pic, Scene, World};
use std::{slice::from_raw_parts, sync::Arc};

// whole 8 bytes, so every kind of number fits, and how many bytes are used
type Room = (Vec<u64>, usize);
/// A model and the rooms it uses. A copy uses the same rooms
#[derive(Clone)]
pub struct Model(Mesh<'static>, #[allow(dead_code)] Arc<Vec<Room>>);

#[derive(Default)]
pub struct Store {
    // what has been filled, until something takes it over
    rooms: Vec<Room>,
    // the picture that was changed last
    painted: Room,
    // `G` in utils.js
    noise: Arc<Room>,
    meshes: Vec<Mesh<'static>>,
    models: Vec<Model>,
    // each with the rooms it uses
    pics: Vec<Pic<'static>>,
    pic_rooms: Vec<Room>,
    scenes: Vec<Option<(Scene, Dust<'static>, Vec<Room>)>>,
    // how many models stay from one frame of a video to the next
    kept: usize,
}
pub trait Number: 'static {}
impl Number for f64 {}
impl Number for f32 {}
impl Number for i32 {}
impl Number for u32 {}
impl Number for i16 {}
impl Number for i8 {}
impl Number for u8 {}
fn numbers<T: Number>((v, bytes): &Room) -> &'static [T] {
    // SAFETY: all bytes are fine for a Number. What is in a Vec stays in place, and everything that
    // uses it is kept and removed together with it
    unsafe { from_raw_parts(v.as_ptr().cast(), bytes / size_of::<T>()) }
}

impl Store {
    fn take(&mut self, n: usize) -> Vec<Room> {
        self.rooms.split_off(self.rooms.len() - n)
    }
    /// Makes room for so many bytes
    pub fn room(&mut self, bytes: usize) -> &mut [u64] {
        self.painted = Room::default(); // it has been read, and the next can use its place
        self.rooms.push((vec![0; bytes.div_ceil(8)], bytes));
        &mut self.rooms.last_mut().unwrap().0
    }
    /// Everything there is to draw in scene `i`
    pub fn world(&self, i: usize) -> World<'_> {
        let (scene, dust, _) = self.scenes[i].as_ref().expect("there is no scene");
        World { g: numbers(&self.noise), scene, meshes: &self.meshes, pics: &self.pics, dust }
    }
    pub fn scene_mut(&mut self, i: usize) -> &mut Scene {
        &mut self.scenes[i].as_mut().expect("there is no scene").0
    }
    /// A model from the last 9 rooms: bb, nd, id2, I, N, uv, its picture, its normal map and rest. The last
    /// four can be empty. The numbers are k, its size, the size of the picture, if that has clear
    /// parts, and cols, q, W and R of the normal map. Gives its number.
    pub fn mesh(&mut self, v: [f64; 11]) -> usize {
        let [k, x, y, z, w, h, cut, cols, q, nw, r] = v;
        let a = self.take(9);
        let (d, px): (&[u8], &[i8]) = (numbers(&a[6]), numbers(&a[7]));
        let mesh = Mesh {
            bb: numbers(&a[0]),
            nd: numbers(&a[1]),
            id2: numbers(&a[2]),
            i: numbers(&a[3]),
            n: numbers(&a[4]),
            uv: numbers(&a[5]),
            rest: numbers(&a[8]),
            k,
            dim: [x, y, z],
            pic: (!d.is_empty()).then_some(Pic { d, w: w as usize, h: h as usize }),
            cut: cut != 0.0,
            nm: (!px.is_empty()).then_some(NormalMap { px, cols: cols as usize, q: q as usize, w: nw as usize, r }),
        };
        self.add(Model(mesh, Arc::new(a)))
    }
    /// Takes over the last room, which has numbers for something on the side
    #[cfg(target_arch = "wasm32")]
    pub fn list<T: Number + Copy>(&mut self) -> Vec<T> {
        numbers(&self.take(1)[0]).to_vec()
    }
    /// Takes over the picture in the last room, to change it where it is, since it can be very large
    #[cfg(target_arch = "wasm32")]
    pub fn paint(&mut self) -> &mut [[u8; 4]] {
        self.painted = self.take(1).remove(0);
        let (v, bytes) = &mut self.painted;
        // SAFETY: the bytes are in v, which nothing else uses
        unsafe { std::slice::from_raw_parts_mut(v.as_mut_ptr().cast(), *bytes / 4) }
    }
    /// The text in the last room
    #[cfg(target_arch = "wasm32")]
    pub fn text(&mut self) -> String {
        String::from_utf8_lossy(numbers(&self.take(1)[0])).into_owned()
    }
    /// The random numbers from noise()
    #[cfg(target_arch = "wasm32")]
    pub fn dice(&self) -> &[f32] {
        numbers(&self.noise)
    }
    /// Adds a model that is somewhere else already. Gives its number.
    pub fn add(&mut self, m: Model) -> usize {
        self.meshes.push(m.0.clone());
        self.models.push(m);
        self.meshes.len() - 1
    }
    pub fn model(&self, i: usize) -> &Model {
        &self.models[i]
    }
    /// Another store with the same noise and models, for the next frame of a video
    pub fn fork(&self) -> Store {
        Store {
            noise: self.noise.clone(),
            meshes: self.meshes.clone(),
            models: self.models.clone(),
            ..Store::default()
        }
    }
    /// A picture for a material, from the last room. Gives its number.
    pub fn pic(&mut self, w: usize, h: usize) -> usize {
        let a = self.rooms.pop().expect("there is no room");
        self.pics.push(Pic { d: numbers(&a), w, h });
        self.pic_rooms.push(a);
        self.pics.len() - 1
    }
    /// Scene number `i`, from the last 3 rooms: the bundles of particles, the particles, and the rest
    pub fn scene(&mut self, i: usize) {
        let a = self.take(3);
        if self.scenes.len() <= i {
            self.scenes.resize_with(i + 1, || None);
        }
        self.scenes[i] = Some((Scene::read(numbers(&a[2])), Dust::new(numbers(&a[0]), numbers(&a[1])), a));
    }
    /// The random numbers for noise(), from the last room
    pub fn noise(&mut self) {
        self.noise = Arc::new(self.rooms.pop().expect("there is no room"));
    }
    /// The models that are here now stay for the whole video
    pub fn keep(&mut self) {
        self.kept = self.meshes.len();
    }
    /// Forgets the scenes, the pictures and all other models
    pub fn frame(&mut self) {
        self.scenes.clear();
        self.pics.clear();
        self.pic_rooms.clear();
        self.meshes.truncate(self.kept);
        self.models.truncate(self.kept);
    }
    /// What to draw, from the last room: see rustWork()
    pub fn job(&mut self) -> Job {
        Job::read(numbers(&self.rooms.pop().expect("there is no room")))
    }
    /// The pixels of a normal map for the triangles `v`, whose corners face `faces`, from model `i`. `size` is its size,
    /// and the map is `h` high: see bake()
    #[cfg(target_arch = "wasm32")]
    pub fn normals(&self, i: usize, v: &[f64], faces: &[i16], size: [f64; 3], map: &NormalMap, h: usize) -> Vec<i8> {
        crate::bake(v, faces, &self.meshes[i], size, map, h)
    }
}
impl Job {
    /// From the numbers in rustWork() in rust.js, in the same order
    pub fn read(v: &[f64]) -> Job {
        let cam = |i: usize| Cam::read(v[i..i + 16].try_into().unwrap());
        let n = |i: usize| v[i] as usize;
        Job {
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
            quick: v[27],
            to: (v.len() > 28).then(|| cam(28)),
        }
    }
}
