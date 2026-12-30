//! Gets the newest release and hands it to what installs programs on this computer.
//! The address is fixed here, so the page cannot choose what is installed
use crate::files::Answer;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, Manager, async_runtime};
use tauri_plugin_opener::OpenerExt;

const FROM: &str = "https://github.com/GGV7373/Silisium_3D/releases/latest/download/";
/// The file for this kind of installation, or none for one that was built from the source
fn kind() -> Option<&'static str> {
    if cfg!(windows) {
        Some("silisium-3d-setup.exe")
    } else {
        Path::new("/.flatpak-info").exists().then_some("silisium-3d.flatpak")
    }
}
#[tauri::command]
pub fn can_update() -> bool {
    kind().is_some()
}
fn curl() -> Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // the one that comes with Windows, and no black window
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
        let mut c = Command::new(PathBuf::from(root).join(r"System32\curl.exe"));
        c.creation_flags(0x0800_0000);
        c
    }
    #[cfg(not(windows))]
    Command::new("curl")
}
// a whole file, or an error. Something that is only half there never gets the real name
fn download(name: &str, folder: &Path) -> Answer<PathBuf> {
    fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    let (part, to) = (folder.join(format!("{name}.part")), folder.join(name));
    let done = curl()
        .args(["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https"])
        .args(["--connect-timeout", "20", "--max-time", "900", "--output"])
        .arg(&part)
        .arg(format!("{FROM}{name}"))
        .output()
        .map_err(|e| e.to_string())?;
    if !done.status.success() {
        let _ = fs::remove_file(&part);
        return Err(String::from_utf8_lossy(&done.stderr).trim().to_string());
    }
    fs::rename(&part, &to).map_err(|e| e.to_string())?;
    Ok(to)
}
/// Downloads the newest version and starts installing it. Gives where the file is
#[tauri::command]
pub async fn update(app: AppHandle) -> Answer<String> {
    let name = kind().ok_or("this one was built from the source")?;
    let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("update");
    let file = async_runtime::spawn_blocking(move || download(name, &folder)).await.map_err(|e| e.to_string())??;
    if cfg!(windows) {
        // it shows how far it is, closes the program, and opens the new one
        Command::new(&file).args(["/P", "/R"]).spawn().map_err(|e| e.to_string())?;
        app.exit(0);
    } else {
        app.opener().open_path(file.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())?;
    }
    Ok(file.to_string_lossy().into())
}

/// Needs the network: cargo test -- --ignored
#[cfg(test)]
#[test]
#[ignore]
fn gets_the_release() {
    let folder = std::env::temp_dir().join(format!("silisium-update-{}", std::process::id()));
    let file = download("silisium-3d.flatpak", &folder).unwrap();
    assert!(fs::read(file).unwrap().starts_with(b"flatpak"));
    assert!(download("nothing.here", &folder).is_err() && !folder.join("nothing.here.part").exists());
    fs::remove_dir_all(folder).unwrap();
}
