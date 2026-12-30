# The move to Rust

The plan for moving the ray tracer to Rust, and for what the website and the program each can do.
The jobs are in [TODO.md](../TODO.md) and the numbers in the [speed test](speed-test.md).

## The rule

**A scene opens everywhere and gives the same picture everywhere.** So no material, shape, effect,
world or look is only for the program. It only gets what a web page cannot do: use more memory,
handle files freely and work without a window.

Speed is not a reason to keep something out of the browser. In the test, Rust as WebAssembly was
nearly as fast as Rust in a program: 3.2–3.5 against 3.3–3.7 times JavaScript for particles.

## What goes where

| Feature | Website | Program | Why |
| --- | --- | --- | --- |
| The editor, all shapes, materials, effects, worlds and looks | Yes | Yes | The rule |
| The ray tracer on all cores | Yes | Yes | The same Rust code |
| Import of GLB, OBJ, STL and images, and saving scenes | Yes | Yes | Works today |
| Pictures in the sizes there are now, and WebM video | Yes | Yes | Works today |
| GLB files with Draco or Meshopt compression | Yes, later | Yes, later | Can be done in WebAssembly |
| Quicker cutting, melting and simplifying | Yes, later | Yes, later | The same Rust code |
| **Models over 1,000,000 triangles or 200 MB** | No | Yes | In the browser every worker has its own copy. A program has one for all cores |
| **Very large pictures**, for posters | No | Yes | A canvas has a largest size. A program can write the file bit by bit |
| **Save over the same file, and recent files** | No, it downloads a new one | Yes | Firefox does not let a page write to a file you chose |
| **Open a scene or model by double-clicking it** | No | Yes | Needs to be installed |
| **A queue of renders** that goes on when the window is closed | No | Yes | A page stops when it is closed |
| **MP4 video, and a video as single pictures** | No | Yes | Needs another encoder, and many files in a folder |
| **Render from the terminal** | No | Yes, last | `comp()` and all it uses must be in Rust first |

A scene with a model that is too large for the website breaks the rule. When the program saves one,
it should offer to save a simplified copy for the website too. `simplify()` does that already.

Workers could share one copy of a model with `SharedArrayBuffer`, but that needs headers GitHub Pages
cannot send, and it does not work when `index.html` is opened from a folder.

## The steps

1. **Done: the two slowest functions**, `meshHit()` and `haze()`
2. **Done: the whole ray tracer in the workers.** One call draws a strip of lines, so rays no longer go
   back and forth between the two languages. JavaScript takes over if WebAssembly does not start
3. **Remove the JavaScript version.** First measure in Chrome, Firefox and the Linux program. Small
   pictures and normal maps use Rust now. The page still needs `hit()` for the mouse, painting, scatter, star
   glints and lens flare, and draws by itself without a graphics card or when workers fail
4. **The program.** Tauri instead of `silisium.py`: a window with the same page, and Rust behind it.
   It uses WebKitGTK 4.1 on Linux like today, and also works on Windows. The page prepares the scene
   with `comp()` and the program traces it, with one copy of each model
5. **What only the program can do**, one at a time: saving over the same file and double-clicking
   first, then large models and pictures, the queue and MP4
6. **Preparing the scene in Rust**, and then rendering from the terminal. The materials, objects and
   worlds are ready for it: `library.rs` reads them from `data/library.json`

The website gets everything up to step 3, and nothing in it waits for the program.

## Decided on 30 December 2026

- **Sine and powers come from Rust**, and a difference of 1 in 255 from JavaScript was to be allowed. That
  was not needed: only `Math.hypot` gave other last digits, so `raytracer.js` has `hyp()` instead. In Node
  the pictures are exactly the same, and `workers.test.js` checks that. Other browsers may still
  differ in the JavaScript version, but not in the Rust one
- **Tauri replaces `silisium.py`** in step 4, since Windows comes with it. The price is a larger build,
  and the Flatpak must have the source of everything Tauri uses
