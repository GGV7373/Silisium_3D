# To do

⭐ = most important. The size of each job is in brackets.

## Rust

Strict types, fewer mistakes and more speed. What goes where and in which order is in
[the plan](docs/rust.md), and the numbers are in the [speed test](docs/speed-test.md).

- [ ] ⭐ **Measure again**: whole scenes in Chrome, Firefox and the Linux program, before the JavaScript version is removed (small)
- [ ] **The rest of the page in Rust**, and then remove the JavaScript version: finding what is under the mouse, painting, scatter, star glints and lens flare, the coarse view without a graphics card, and rendering when workers fail (medium)

## The program

- [ ] **Tauri instead of `silisium.py`**, for Linux and Windows, with the ray tracer as ordinary Rust (large)
- [ ] **Save over the same file**, recent files, and opening files by double-clicking (medium)
- [ ] **Larger models and pictures** than a browser can handle (medium)
- [ ] **A queue of renders**, MP4 and single pictures (large)
- [ ] **Render from the terminal**, when `comp()` is in Rust (large)

## Tests

- [ ] **`browser.test.js` on Windows**: it does not find the browser by itself, cannot close it, and two checks of the smoke fail (small)

## Remove
- [ ] **Remove most of the main features from the JavaScript version**, and remove the JavaScript version itself (medium)
- [ ] **Simplify the online website** Have most of the features in the app, and remove the JavaScript version itself (medium)

## Add for the app only

- [ ] **Add a 3d modeler in the app**, for making models from scratch, and for cutting, melting and simplifying (large)
- [ ] **Add clothes simple physics** to the app, for making clothes move realistically (large)
- [ ] **Easy animation** in the app, for moving objects, persons(hands, legs, head and more) and cameras (large)
- [ ] **Make a better renderer that is faster and has more settings** (large) 

## Mabye later, if there is time
- [ ] **Simple way for an AI to help you** with making models, textures, animations and scenes (large)
- [ ] **Make use of folders and projects** in the app, for organizing models, textures, animations and scenes that you make you self (medium)