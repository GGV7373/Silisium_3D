# The move to Rust

The plan for moving the calculations to Rust, and for what the website and the program each can do.
The jobs are in [TODO.md](../TODO.md) and the numbers in the [speed test](speed-test.md).

## The rule

**A scene opens everywhere and gives the same picture everywhere.** The website has
fewer buttons, though: `js/web.js` lists what it has, and the program has everything. The program also gets what a web page
cannot do: use more memory, handle files freely and work without a window.

Speed is not a reason to keep something out of the browser. In the test, Rust as WebAssembly was
nearly as fast as Rust in a program: 3.2–3.5 against 3.3–3.7 times JavaScript for particles.

## What goes where

| Feature | Website | Program | Why |
| --- | --- | --- | --- |
| Showing and rendering every shape, material, effect, world and look | Yes | Yes | The rule |
| The tools and choices for making them | Some, and up to 60 shapes | All | The website is a small version, see `js/web.js` |
| The ray tracer on all cores | Yes | Yes | The same Rust code |
| Import of GLB, OBJ, STL and images, and saving scenes | Yes | Yes | Works today |
| Pictures up to 3 times the shape, such as 1920 × 1440 | Yes | Yes | Works today |
| Larger pictures and WebM video | No | Yes | See `js/web.js` |
| GLB files with Draco or Meshopt compression | Yes, later | Yes, later | Can be done in WebAssembly |
| Quicker cutting, melting, effects, terrain, people and import | Yes | Yes | The same Rust code |
| **Models over 1,000,000 triangles or 200 MB** | No | Yes | In the browser every worker has its own copy. A program has one for all cores |
| **Very large pictures**, for posters | No | Yes | A canvas has a largest size. A program can write the file bit by bit |
| **Save over the same file, and recent files** | No, it downloads a new one | Yes | Firefox does not let a page write to a file you chose |
| **Open a scene or model by double-clicking it** | No | Yes | Needs to be installed |
| **A queue of renders** that goes on when the window is closed | No | Yes | A page stops when it is closed |
| **MP4 video, and a video as single pictures** | No | Yes | Needs another encoder, and many files in a folder |
| **Render from the terminal** | No | Yes | Needs a desktop until the rest of step 7 is done |

A scene with a model that is too large for the website breaks the rule. When the program saves one,
it should offer to save a simplified copy for the website too. `simplify()` does that already.

Workers could share one copy of a model with `SharedArrayBuffer`, but that needs headers GitHub Pages
cannot send, and it does not work when `demo.html` is opened from a folder.

## The steps

1. **Done: the two slowest functions**, `meshHit()` and `haze()`
2. **Done: the whole ray tracer in the workers.** One call draws a strip of lines, so rays no longer go
   back and forth between the two languages
3. **Done: the JavaScript version is removed.** Rust was faster in Chrome, Firefox and WebKitGTK, and
   every pixel was the same. A browser without WebAssembly gets a message instead
4. **Done for Linux: the program.** Tauri instead of `silisium.py`: a window with the same page, and Rust
   behind it, in `app/`. The page prepares the scene with `comp()` and the program traces it, with one copy of each
   model for all cores. GitHub also tests it on Windows
5. **Started: what only the program can do.** Done: saving over the same file, recent files, double-clicking,
   models up to 5,000,000 triangles with a smaller copy for the website, a timeline, pictures up to 13,504 pixels, and rendering from the terminal with a hidden
   window. Left: the queue, MP4 and single pictures
6. **Done: the calculations on the page.** Effects, terrain, shapes, people and clothes, scatter, 3D text, simpler models,
   import, paint, `comp()`, and the filters on the finished picture. They are [up to 5.7 times faster](speed-test.md#the-calculations-on-the-page)
7. **Started: rendering from the terminal without a desktop.** Done: `comp()` is in `comp.rs`, and makes a scene ready from
   numbers and the world as JSON. The materials, objects and worlds are ready too: `library.rs` reads them from `data/library.json`. Left is what
   JavaScript still gathers for it: opening the scene file (`files.js`), loading pictures, asking for the models of bent
   shapes, terrain and the like (`made()`), putting people together (`smoothPeople()`), and the area a scatter covers
   (`spread()`). The calculations behind them are in Rust already

The website gets steps 1 to 3 and 6, and nothing in it waits for the program.

## What stays in JavaScript

- Buttons, panels, mouse and keyboard, and the quick preview on the graphics card
- Names, icons and colors in the menus, and loading pictures
- Small helpers that the page uses all the time, such as the camera and turning a point. Moving those would be slower,
  since going back and forth between the languages takes time too

The price is a larger file: `js/made/wasm.js` grew from 291 to 1,251 kB, or from 116 to 470 kB as it is sent when compressed.

## Decided on 30 December 2026

- **Sine and powers come from Rust**, so the picture is the same in every browser. `workers.test.js`
  compares with small pictures it has kept, instead of with JavaScript
- **Tauri replaces `silisium.py`** in step 4, since Windows comes with it. The price is a larger build,
  and the Flatpak must have the source of everything Tauri uses
