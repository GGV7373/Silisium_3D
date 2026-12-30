//! Projects: folders with scenes/ and models/ in them
use crate::files::{Answer, Files, data, header, listed, put, text, write_list};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State, ipc::Request};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const LIST: &str = "projects.txt";
const MOST: usize = 1000; // files that are shown

/// The folder that is open. The page can only write there
#[derive(Default)]
pub struct Project(Mutex<Option<PathBuf>>);

fn known(app: &AppHandle) -> Vec<PathBuf> {
    listed(app, LIST).into_iter().filter(|p| p.is_dir()).collect()
}
fn home(app: &AppHandle) -> PathBuf {
    let p = app.path();
    p.document_dir().or_else(|_| p.home_dir()).unwrap_or_default().join("Silisium 3D")
}
/// A name that is one file or folder on every system, and not hidden
fn good_name(n: &str) -> bool {
    let bad = |c: char| c.is_control() || "<>:\"/\\|?*".contains(c);
    !n.is_empty() && n.len() <= 200 && !n.contains(bad) && !n.starts_with('.') && !n.ends_with(['.', ' '])
}
/// The files in a folder that the program can use, also in folders inside it, the newest first
fn inside(folder: &Path, ends: &[&str], deep: u8, out: &mut Vec<PathBuf>) {
    for e in fs::read_dir(folder).into_iter().flatten().flatten() {
        // a link could lead out of the project
        let Ok(kind) = e.file_type() else { continue };
        let p = e.path();
        if kind.is_dir() && deep > 0 {
            inside(&p, ends, deep - 1, out);
        } else if kind.is_file() && p.extension().is_some_and(|x| ends.iter().any(|e| x.eq_ignore_ascii_case(e))) {
            out.push(p);
        }
    }
}
fn found(folder: &Path, ends: &[&str]) -> Vec<PathBuf> {
    let mut a = Vec::new();
    inside(folder, ends, 3, &mut a);
    a.sort_by_cached_key(|p| std::cmp::Reverse(fs::metadata(p).and_then(|m| m.modified()).ok()));
    a.truncate(MOST);
    a
}

/// Is this a scene from Silisium? Other programs have .json files too
fn is_scene(p: &Path) -> bool {
    let mut b = [0; 12];
    fs::File::open(p).and_then(|mut f| f.read_exact(&mut b)).is_ok() && b.starts_with(b"{\"silisium\"")
}
/// The files of a kind in one folder of the project, and those that lie beside it
fn both(root: &Path, folder: &str, ends: &[&str]) -> Vec<PathBuf> {
    let mut a = found(&root.join(folder), ends);
    inside(root, ends, 0, &mut a);
    a
}

#[tauri::command]
pub fn projects(app: AppHandle, files: State<'_, Files>) -> Vec<String> {
    let a = known(&app);
    a.iter().for_each(|p| files.allow(p));
    a.iter().map(|p| text(p)).collect()
}
#[tauri::command]
pub fn project_home(app: AppHandle) -> String {
    text(&home(&app))
}
#[tauri::command]
pub async fn pick_folder(app: AppHandle, files: State<'_, Files>) -> Answer<Option<String>> {
    let mut ask = app.dialog().file();
    if let Some(w) = app.get_webview_window("main") {
        ask = ask.set_parent(&w);
    }
    let Some(p) = ask.blocking_pick_folder() else { return Ok(None) };
    let p = p.into_path().map_err(|e| e.to_string())?;
    files.allow(&p);
    Ok(Some(text(&p)))
}
#[tauri::command]
pub async fn new_project(name: String, parent: Option<PathBuf>, app: AppHandle, files: State<'_, Files>) -> Answer<String> {
    if !good_name(&name) {
        return Err("Choose a name without signs such as / : * and ?".into());
    }
    if let Some(p) = &parent {
        files.check(p)?;
    }
    let p = parent.unwrap_or_else(|| home(&app)).join(&name);
    if p.exists() {
        return Err(format!("There is something called {name} there already."));
    }
    fs::create_dir_all(&p).map_err(|e| e.to_string())?;
    files.allow(&p);
    Ok(text(&p))
}
/// Gives the folder, its scenes and its models
#[tauri::command]
pub async fn open_project(
    path: PathBuf, app: AppHandle, files: State<'_, Files>, open: State<'_, Project>,
) -> Answer<(String, Vec<String>, Vec<String>)> {
    files.check(&path)?;
    for f in ["scenes", "models"] {
        fs::create_dir_all(path.join(f)).map_err(|e| e.to_string())?;
    }
    let mut scenes = both(&path, "scenes", &["json"]);
    scenes.retain(|p| is_scene(p));
    let mut models = both(&path, "models", &["glb", "obj", "stl", "json", "mtl", "png", "jpg", "jpeg", "webp", "bmp"]);
    models.retain(|p| !scenes.contains(p));
    scenes.iter().chain(&models).for_each(|p| files.allow(p));
    let mut a = known(&app);
    a.retain(|p| p != &path);
    a.insert(0, path.clone());
    write_list(&app, LIST, &a);
    let name = text(&path);
    *open.0.lock().unwrap() = Some(path);
    let all = |a: Vec<PathBuf>| a.iter().map(|p| text(p)).collect();
    Ok((name, all(scenes), all(models)))
}
/// Takes it off the list. The folder stays
#[tauri::command]
pub fn forget_project(path: PathBuf, app: AppHandle) {
    let mut a = known(&app);
    a.retain(|p| p != &path);
    write_list(&app, LIST, &a);
}
/// Puts a new file in scenes/ or models/, and gives its path
#[tauri::command]
pub async fn project_file(q: Request<'_>, files: State<'_, Files>, open: State<'_, Project>) -> Answer<String> {
    let folder = header(&q, "folder")?;
    let name = header(&q, "name")?;
    if !["scenes", "models"].contains(&folder.as_str()) || !good_name(&name) {
        return Err(format!("{name} cannot be the name of a file"));
    }
    let root = open.0.lock().unwrap().clone().ok_or("no project is open")?;
    let p = root.join(folder).join(name);
    if p.exists() {
        return Err(format!("{} is there already", p.display()));
    }
    put(&p, data(&q)?).map_err(|e| e.to_string())?;
    files.allow(&p);
    Ok(text(&p))
}
#[tauri::command]
pub fn show_project(app: AppHandle, open: State<'_, Project>) -> Answer<()> {
    let root = open.0.lock().unwrap().clone().ok_or("no project is open")?;
    app.opener().open_path(text(&root), None::<&str>).map_err(|e| e.to_string())
}

#[test]
fn names_and_files() {
    for n in ["", "..", ".x", "a/b", "a\\b", "c:", "x."] {
        assert!(!good_name(n), "{n}");
    }
    assert!(good_name("My film 2") && good_name("løve.glb"));
    let dir = std::env::temp_dir().join(format!("silisium-project-{}", std::process::id()));
    fs::create_dir_all(dir.join("cars")).unwrap();
    for f in ["a.GLB", "cars/b.obj", "c.txt"] {
        fs::write(dir.join(f), b"x").unwrap();
    }
    assert_eq!(found(&dir, &["glb", "obj"]).len(), 2);
    fs::write(dir.join("d.json"), b"{\"silisium\":1}").unwrap();
    fs::write(dir.join("e.json"), b"{\"name\":\"other\"}").unwrap();
    let mut a = both(&dir, "scenes", &["json"]);
    a.retain(|p| is_scene(p));
    assert_eq!(a, [dir.join("d.json")]);
    fs::remove_dir_all(&dir).unwrap();
}
