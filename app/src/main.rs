//! Silisium 3D as a program: the same page as the website in a window of its own. Rust draws the
//! pictures on all cores, and opens and saves files.
//!
//!     silisium-3d [files]                       opens them
//!     silisium-3d --render scene.json out.png   makes a picture with the settings in the scene, or
//!                                               a video if the name ends with .webm
//!     silisium-3d --draft scene.json out.png    the same, but small and quick, to see if it is right
//!     silisium-3d --sheet scene.json out.png    makes 12 small pictures of its animation in one
//!     silisium-3d --check scene.json            tells what is wrong in the scene
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod draw;
mod files;
mod projects;
mod update;

use files::Files;
use std::path::{Path, PathBuf};
use tauri::{
    AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder,
    ipc::{InvokeBody, Request, Response},
};
use tauri_plugin_opener::OpenerExt;

/// Where the picture goes, and which of --render, --draft, --sheet and --check it is. The last one makes no picture
struct Output(Option<(PathBuf, String)>);

#[tauri::command]
fn rendering(out: State<'_, Output>) -> Option<(String, String)> {
    out.0.as_ref().map(|(p, how)| (p.to_string_lossy().into(), how.clone()))
}
#[tauri::command]
fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
/// The end of --render: the picture, or a text about what went wrong. For --check it is what was found
#[tauri::command]
fn rendered(q: Request<'_>, out: State<'_, Output>, app: AppHandle) {
    let Some((path, _)) = &out.0 else { return };
    if let InvokeBody::Json(v) = q.body()
        && let Some(said) = v["said"].as_str()
    {
        println!("{said}");
        return app.exit(v["bad"].as_bool().unwrap_or(true).into());
    }
    let done = match q.body() {
        InvokeBody::Raw(b) => std::fs::write(path, b).map_err(|e| e.to_string()),
        InvokeBody::Json(v) => Err(v["error"].as_str().unwrap_or("no picture").to_string()),
    };
    match (&done, beside(&out)) {
        (Err(e), _) => eprintln!("{e}"),
        // the video is there, so its parts are not needed
        (_, Ok(p)) if matches!(q.body(), InvokeBody::Raw(_)) => drop(std::fs::remove_file(p)),
        _ => {}
    }
    app.exit(done.is_err().into());
}

/// Where the finished pictures of a video are kept until it is ready, see fileKeeper() in program.js
fn beside(out: &Output) -> Result<PathBuf, String> {
    let Some((path, how)) = &out.0 else { return Err("no video".into()) };
    if how != "--render" || !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("webm")) {
        return Err("no video".into());
    }
    let mut name = path.as_os_str().to_owned();
    name.push(".kept");
    Ok(name.into())
}
#[tauri::command]
fn kept(out: State<'_, Output>) -> Result<Response, String> {
    Ok(Response::new(std::fs::read(beside(&out)?).unwrap_or_default()))
}
/// Number 0 takes the place of what was there, and the others come after it
#[tauri::command]
fn keep(q: Request<'_>, out: State<'_, Output>) -> Result<(), String> {
    use std::io::Write;
    let (to, b) = (beside(&out)?, files::data(&q)?);
    let done = if files::header(&q, "number")? == "0" {
        files::put(&to, b)
    } else {
        std::fs::OpenOptions::new().append(true).open(&to).and_then(|mut f| f.write_all(b))
    };
    done.map_err(|e| e.to_string())
}

fn paths(args: &[String], folder: &Path) -> Vec<PathBuf> {
    args.iter().map(|a| folder.join(a.strip_prefix("file://").unwrap_or(a))).filter(|p| p.is_file()).collect()
}

fn main() {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    let folder = std::env::current_dir().unwrap_or_default();
    let mut out = None;
    if let Some(how @ "--check") = args.first().map(String::as_str) {
        if args.len() != 2 || paths(&args[1..], &folder).is_empty() {
            eprintln!("Write: silisium-3d --check scene.json");
            std::process::exit(2);
        }
        out = Some((PathBuf::new(), how.into()));
    } else if let Some(how @ ("--render" | "--draft" | "--sheet")) = args.first().map(String::as_str) {
        let sheet = how == "--sheet";
        // a contact sheet is never a video
        let good = args.len() == 3 && !(sheet && args[2].to_lowercase().ends_with(".webm"));
        if !good || paths(&args[1..2], &folder).is_empty() {
            eprintln!("Write: silisium-3d {how} scene.json picture.png");
            std::process::exit(2);
        }
        let how = how.to_string();
        out = args.pop().map(|p| (folder.join(p), how));
    }
    let quiet = out.is_some();
    let files = Files::default();
    for p in paths(&args, &folder) {
        files.allow(&p);
        files.waiting.lock().unwrap().push(p);
    }

    let mut app = tauri::Builder::default();
    if !quiet {
        // two windows would overwrite each other's scene. This must be the first plugin
        app = app.plugin(tauri_plugin_single_instance::init(|app, args, folder| {
            let files = app.state::<Files>();
            for p in paths(args.get(1..).unwrap_or_default(), Path::new(&folder)) {
                files.allow(&p);
                files.waiting.lock().unwrap().push(p);
            }
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.eval("openWaiting()");
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }));
    }
    app.plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(draw::Renders::default())
        .manage(files)
        .manage(projects::Project::default())
        .manage(Output(out))
        .invoke_handler(tauri::generate_handler![
            draw::begin, draw::frame, draw::strip, draw::stop,
            files::save_as, files::save, files::choose, files::read, files::stamp, files::recent, files::waiting,
            projects::projects, projects::project_home, projects::pick_folder, projects::new_project,
            projects::open_project, projects::forget_project, projects::project_file, projects::show_project,
            update::can_update, update::update,
            rendering, rendered, version, keep, kept,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Silisium 3D")
                .inner_size(1400.0, 850.0)
                .maximized(!quiet)
                .visible(!quiet)
                // --render must not change the scene that is being edited
                .incognito(quiet)
                // the page takes care of files that are dropped on it
                .disable_drag_drop_handler()
                .on_page_load(|w, e| {
                    if e.event() == tauri::webview::PageLoadEvent::Started {
                        draw::forget(&w.state());
                    }
                })
                // links to websites open in the normal browser
                .on_navigation(move |url| {
                    let own = !matches!(url.scheme(), "http" | "https") || url.host_str() == Some("tauri.localhost");
                    if !own {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    own
                })
                .build()?;
            #[cfg(target_os = "linux")]
            linux(&win)?;
            #[cfg(not(target_os = "linux"))]
            let _ = win;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the program could not start");
}

#[cfg(target_os = "linux")]
fn linux(win: &tauri::WebviewWindow) -> tauri::Result<()> {
    use tauri_plugin_dialog::DialogExt;
    use webkit2gtk::{CacheModel, HardwareAccelerationPolicy, SettingsExt, WebContextExt, WebViewExt};
    let app = win.app_handle().clone();
    win.with_webview(move |w| {
        let view = w.inner();
        if let Some(s) = view.settings() {
            s.set_enable_webgl(true);
            s.set_hardware_acceleration_policy(HardwareAccelerationPolicy::Always);
            s.set_enable_page_cache(false);
        }
        // one page needs no memory for going back to earlier pages
        if let Some(c) = view.context() {
            c.set_cache_model(CacheModel::DocumentViewer);
        }
        view.connect_web_process_terminated(move |view, _| {
            if app.state::<Output>().0.is_some() {
                eprintln!("The page stopped.");
                return app.exit(1);
            }
            app.dialog()
                .message("It opens again with the scene as it was last kept.")
                .title("Silisium 3D stopped")
                .show(|_| {});
            view.reload();
        });
    })
}
