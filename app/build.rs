//! Puts the page in one folder, page/, for Tauri to build into the program
use std::{fs, path::Path};

fn copy(from: &Path, to: &Path) {
    println!("cargo:rerun-if-changed={}", from.display());
    if from.is_dir() {
        fs::create_dir_all(to).unwrap();
        for f in fs::read_dir(from).unwrap().flatten() {
            copy(&f.path(), &to.join(f.file_name()));
        }
    } else {
        fs::copy(from, to).unwrap();
    }
}
fn main() {
    let page = Path::new("page");
    // files that are gone must not stay in the program
    let _ = fs::remove_dir_all(page);
    fs::create_dir_all(page).unwrap();
    // the program opens straight in the editor, without the home page of the website
    for (from, to) in [
        ("demo.html", "index.html"),
        ("icon.svg", "icon.svg"),
        ("css", "css"),
        ("js", "js"),
        ("models", "models"),
    ] {
        copy(&Path::new("..").join(from), &page.join(to));
    }
    tauri_build::build()
}
