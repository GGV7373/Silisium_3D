# To do

⭐ = most important. The size of each job is in brackets.

## Rust

Strict types, fewer mistakes and more speed. What goes where and in which order is in
[the plan](docs/rust.md), and the numbers are in the [speed test](docs/speed-test.md).

- [ ] ⭐ **The rest of the ray tracer in Rust**: everything in `workerCode()`. `meshHit()` and `haze()` are done (large)
- [ ] **Measure again**: whole scenes in Chrome, Firefox and the Linux program, before the JavaScript version is removed (small)
- [ ] **Small pictures and normal maps in Rust** too, and then remove the JavaScript version (medium)

## The program

- [ ] **Tauri instead of `silisium.py`**, for Linux and Windows, with the ray tracer as ordinary Rust (large)
- [ ] **Save over the same file**, recent files, and opening files by double-clicking (medium)
- [ ] **Larger models and pictures** than a browser can handle (medium)
- [ ] **A queue of renders**, MP4 and single pictures (large)
- [ ] **Render from the terminal**, when `comp()` is in Rust (large)

## Tests

- [ ] **`browser.test.js` on Windows**: it does not find the browser by itself, cannot close it, and two checks of the smoke fail (small)
