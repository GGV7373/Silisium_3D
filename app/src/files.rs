//! Opening and saving, with paths, which a web page cannot do
use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    AppHandle, Manager, State,
    ipc::{InvokeBody, Request, Response},
};
use tauri_plugin_dialog::DialogExt;

const RECENT: usize = 10;

#[derive(Default)]
pub struct Files {
    /// the page may only use paths that the user has chosen
    chosen: Mutex<HashSet<PathBuf>>,
    /// what to open when the page is ready
    pub waiting: Mutex<Vec<PathBuf>>,
}
impl Files {
    pub fn allow(&self, p: &Path) {
        self.chosen.lock().unwrap().insert(p.into());
    }
    pub fn check(&self, p: &Path) -> Result<(), String> {
        let ok = self.chosen.lock().unwrap().contains(p);
        if ok { Ok(()) } else { Err(format!("{} was not chosen", p.display())) }
    }
}
pub type Answer<T> = Result<T, String>;
pub fn text(p: &Path) -> String {
    p.to_string_lossy().into()
}
/// The paths in a list that is kept for the next time
pub fn listed(app: &AppHandle, name: &str) -> Vec<PathBuf> {
    let f = app.path().app_config_dir().ok().map(|d| d.join(name));
    let t = f.and_then(|f| fs::read_to_string(f).ok()).unwrap_or_default();
    t.lines().map(PathBuf::from).collect()
}
/// A list that cannot be kept is no reason to fail
pub fn write_list(app: &AppHandle, name: &str, a: &[PathBuf]) {
    if let Ok(d) = app.path().app_config_dir() {
        let _ = fs::create_dir_all(&d);
        let _ = fs::write(d.join(name), a.iter().map(|p| text(p) + "\n").collect::<String>());
    }
}
fn recent_paths(app: &AppHandle) -> Vec<PathBuf> {
    listed(app, "recent.txt").into_iter().filter(|p| p.is_file()).collect()
}
fn remember(app: &AppHandle, p: &Path) {
    let mut a = recent_paths(app);
    a.retain(|q| q != p);
    a.insert(0, p.into());
    a.truncate(RECENT);
    write_list(app, "recent.txt", &a);
}
/// The old file is only replaced when the new one is complete
pub fn put(p: &Path, data: &[u8]) -> io::Result<()> {
    let mut part = p.as_os_str().to_owned();
    part.push(".part");
    let part = PathBuf::from(part);
    let done = fs::write(&part, data).and_then(|_| fs::rename(&part, p));
    if done.is_err() {
        let _ = fs::remove_file(&part);
        // some folders only let us write the file that was chosen
        if !p.exists() || fs::metadata(p).is_ok_and(|m| m.len() == 0) {
            return fs::write(p, data);
        }
    }
    done
}
pub fn data<'a>(q: &'a Request) -> Answer<&'a [u8]> {
    match q.body() {
        InvokeBody::Raw(b) => Ok(b),
        InvokeBody::Json(_) => Err("no bytes".into()),
    }
}
/// A header that program.js has written with encodeURIComponent()
pub fn header(q: &Request, name: &str) -> Answer<String> {
    let v = q.headers().get(name).and_then(|v| v.to_str().ok()).ok_or_else(|| format!("no {name}"))?;
    let b = v.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        let hex = (b[i] == b'%').then(|| u8::from_str_radix(v.get(i + 1..i + 3)?, 16).ok()).flatten();
        out.push(hex.unwrap_or(b[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}
fn is_scene(p: &Path) -> bool {
    p.extension().is_some_and(|e| e.eq_ignore_ascii_case("json"))
}

/// Asks where to put a file. Gives the path, or nothing if the user cancels
#[tauri::command]
pub async fn save_as(q: Request<'_>, app: AppHandle, files: State<'_, Files>) -> Answer<Option<String>> {
    let mut ask = app.dialog().file().set_file_name(header(&q, "name")?);
    if let Some(w) = app.get_webview_window("main") {
        ask = ask.set_parent(&w);
    }
    let Some(p) = ask.blocking_save_file() else { return Ok(None) };
    let p = p.into_path().map_err(|e| e.to_string())?;
    put(&p, data(&q)?).map_err(|e| e.to_string())?;
    files.allow(&p);
    if is_scene(&p) {
        remember(&app, &p);
    }
    Ok(Some(text(&p)))
}
/// Saves over a file that was opened or saved before
#[tauri::command]
pub async fn save(q: Request<'_>, files: State<'_, Files>) -> Answer<()> {
    let p = PathBuf::from(header(&q, "path")?);
    files.check(&p)?;
    put(&p, data(&q)?).map_err(|e| e.to_string())
}
/// Asks for a scene to open
#[tauri::command]
pub async fn choose(app: AppHandle, files: State<'_, Files>) -> Answer<Option<String>> {
    let mut ask = app.dialog().file().add_filter("Silisium scenes", &["json"]);
    if let Some(w) = app.get_webview_window("main") {
        ask = ask.set_parent(&w);
    }
    let Some(p) = ask.blocking_pick_file() else { return Ok(None) };
    let p = p.into_path().map_err(|e| e.to_string())?;
    files.allow(&p);
    Ok(Some(text(&p)))
}
#[tauri::command]
pub async fn read(path: PathBuf, app: AppHandle, files: State<'_, Files>) -> Answer<Response> {
    files.check(&path)?;
    let b = fs::read(&path).map_err(|e| e.to_string())?;
    if is_scene(&path) {
        remember(&app, &path);
    }
    Ok(Response::new(b))
}
/// When a file was written and how large it is, so the page can see that another program has changed it
fn stamp_of(p: &Path) -> io::Result<String> {
    let m = fs::metadata(p)?;
    let at = m.modified()?.duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    Ok(format!("{} {}", at.as_nanos(), m.len()))
}
#[tauri::command]
pub async fn stamp(path: PathBuf, files: State<'_, Files>) -> Answer<String> {
    files.check(&path)?;
    stamp_of(&path).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn recent(app: AppHandle, files: State<'_, Files>) -> Vec<String> {
    let a = recent_paths(&app);
    a.iter().for_each(|p| files.allow(p));
    a.iter().map(|p| text(p)).collect()
}
/// The files the program was started with
#[tauri::command]
pub fn waiting(files: State<'_, Files>) -> Vec<String> {
    let a = std::mem::take(&mut *files.waiting.lock().unwrap());
    a.iter().map(|p| text(p)).collect()
}

#[test]
fn saves_over_a_file() {
    let p = std::env::temp_dir().join(format!("silisium-{}.json", std::process::id()));
    put(&p, b"one").unwrap();
    let was = stamp_of(&p).unwrap();
    assert_eq!(stamp_of(&p).unwrap(), was);
    put(&p, b"three").unwrap();
    assert_eq!(fs::read(&p).unwrap(), b"three");
    assert_ne!(stamp_of(&p).unwrap(), was);
    fs::remove_file(&p).unwrap();
    assert!(stamp_of(&p).is_err());
    let f = Files::default();
    assert!(f.check(&p).is_err());
    f.allow(&p);
    assert!(f.check(&p).is_ok());
}
