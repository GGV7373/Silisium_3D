//! Draws for the page on all cores, with one copy of each model. See js/program.js
use silisium::{Model, Store, draw};
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex, MutexGuard,
        atomic::{AtomicBool, Ordering::Relaxed},
    },
};
use tauri::{
    State, async_runtime,
    ipc::{InvokeBody, Request, Response},
};

/// One picture or video
struct Render {
    /// the scene, or for a video where shapes move, the models that never change
    base: Arc<Store>,
    frames: Mutex<HashMap<u32, Arc<Store>>>,
    stop: AtomicBool,
}
type Models = Mutex<HashMap<u32, Model>>;
#[derive(Default)]
pub struct Renders {
    renders: Mutex<HashMap<u32, Arc<Render>>>,
    /// they stay from one picture to the next, by the numbers that program.js gives them
    models: Arc<Models>,
}
// what is inside is still good if a thread stopped while it had it
fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// A header with a number
fn number(q: &Request, name: &str) -> Result<u32, String> {
    let v = q.headers().get(name).and_then(|v| v.to_str().ok()?.parse().ok());
    v.ok_or_else(|| format!("no {name}"))
}
fn bytes(q: &Request) -> Result<Vec<u8>, String> {
    match q.body() {
        InvokeBody::Raw(b) => Ok(b.clone()),
        InvokeBody::Json(_) => Err("no bytes".into()),
    }
}
/// Heavy work in a thread of its own. If it panics, the page is told
async fn heavy<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())
}

/// Does what tape() in program.js wrote: a list of numbers, each step with its kind first
fn play(s: &mut Store, tape: &[u8], models: &Models) {
    let mut v = tape.as_chunks::<8>().0.iter();
    let next = |v: &mut std::slice::Iter<[u8; 8]>| f64::from_le_bytes(*v.next().expect("the tape is too short"));
    while v.len() > 0 {
        match next(&mut v) as u8 {
            0 => {
                let n = next(&mut v) as usize;
                assert!(n <= v.len() * 8, "the tape is too short");
                for (to, from) in s.room(n).iter_mut().zip(&mut v.by_ref().take(n.div_ceil(8))) {
                    *to = u64::from_ne_bytes(*from);
                }
            }
            1 => {
                let id = next(&mut v) as u32;
                let i = s.mesh(std::array::from_fn(|_| next(&mut v)));
                lock(models).insert(id, s.model(i).clone());
            }
            2 => {
                let id = next(&mut v) as u32;
                let m = lock(models).get(&id).cloned();
                s.add(m.expect("the model is gone"));
            }
            3 => drop(lock(models).remove(&(next(&mut v) as u32))),
            4 => {
                let (w, h) = (next(&mut v), next(&mut v));
                s.pic(w as usize, h as usize);
            }
            5 => s.scene(next(&mut v) as usize),
            6 => s.noise(),
            k => panic!("no step {k}"),
        }
    }
}

/// Starts picture number `run`
#[tauri::command]
pub async fn begin(q: Request<'_>, all: State<'_, Renders>) -> Result<(), String> {
    let (run, tape, models) = (number(&q, "run")?, bytes(&q)?, all.models.clone());
    let base = heavy(move || {
        let mut s = Store::default();
        play(&mut s, &tape, &models);
        Arc::new(s)
    })
    .await?;
    let r = Render { base, frames: Mutex::default(), stop: AtomicBool::new(false) };
    lock(&all.renders).insert(run, Arc::new(r));
    Ok(())
}
fn render(all: &Renders, run: u32) -> Result<Arc<Render>, String> {
    lock(&all.renders).get(&run).cloned().ok_or_else(|| "it has stopped".into())
}
/// The scene of one frame. Those before `from` are not needed any more
#[tauri::command]
pub async fn frame(q: Request<'_>, all: State<'_, Renders>) -> Result<(), String> {
    let (r, f, from) = (render(&all, number(&q, "run")?)?, number(&q, "frame")?, number(&q, "from")?);
    let (tape, models, base) = (bytes(&q)?, all.models.clone(), r.base.clone());
    let s = heavy(move || {
        let mut s = base.fork();
        play(&mut s, &tape, &models);
        Arc::new(s)
    })
    .await?;
    let mut frames = lock(&r.frames);
    frames.retain(|&k, _| k >= from);
    frames.insert(f, s);
    Ok(())
}
/// Draws some lines: 4 bytes for each pixel, and then one for how much each shines
#[tauri::command]
pub async fn strip(q: Request<'_>, all: State<'_, Renders>) -> Result<Response, String> {
    let (r, f, tape) = (render(&all, number(&q, "run")?)?, number(&q, "frame")?, bytes(&q)?);
    let im = heavy(move || {
        let v: Vec<f64> = tape.as_chunks().0.iter().map(|b| f64::from_le_bytes(*b)).collect();
        let s = lock(&r.frames).get(&f).unwrap_or(&r.base).clone();
        let mut im = draw(&s.world(0), &silisium::Job::read(&v), &r.stop);
        im.d.append(&mut im.hot);
        im.d
    })
    .await?;
    Ok(Response::new(im))
}
#[tauri::command]
pub fn stop(run: u32, all: State<'_, Renders>) {
    if let Some(r) = lock(&all.renders).remove(&run) {
        r.stop.store(true, Relaxed);
    }
}
/// The page has started again, so it knows nothing of what is here
pub fn forget(all: &Renders) {
    for (_, r) in lock(&all.renders).drain() {
        r.stop.store(true, Relaxed);
    }
    lock(&all.models).clear();
}

/// Everything that is moved comes out as it was, and a video uses the models of the first scene
#[test]
fn plays_a_tape() {
    let models = Models::default();
    let mut tape = Vec::new();
    let mut put = |v: &[f64]| tape.extend(v.iter().flat_map(|v| v.to_le_bytes()));
    // the rooms of a model with no triangles, and the model
    for _ in 0..9 {
        put(&[0.0, 0.0]);
    }
    put(&[1.0, 7.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    put(&[0.0, 3.0, 5.0, 6.0]); // 3 bytes take a whole number, and then the noise
    let mut s = Store::default();
    play(&mut s, &tape, &models);
    assert_eq!(lock(&models).len(), 1);
    let mut next = s.fork();
    let step = |v: &[f64]| v.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<_>>();
    play(&mut next, &step(&[2.0, 7.0, 3.0, 7.0]), &models);
    assert!(lock(&models).is_empty());
    let _ = next.model(1);
}
