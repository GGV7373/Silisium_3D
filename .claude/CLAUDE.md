# Silisium 3D

Retro 3D program in the browser, and as a Tauri app in `app/`. Plain JavaScript with no
dependencies, and a ray tracer in Rust that is compiled to WebAssembly.

## Do not read these files
They are huge or generated. Leave them out of searches and diffs.
- `js/made/wasm.js`: made by `node rust/build.js`
- `js/made/library.js`: made by `node data/build.js`
- `models/people/body.js`: made by `data/people.js`
- `tests/pictures.json`: made by `node tests/workers.test.js --keep`

Use `git diff --stat` first, then diff only the files you need.

## Search, do not read all of it
Find the heading with `grep -n "^#"`, and read only that part.
- `docs/developers.md`: what each file does, and "Change the engine"
- `docs/ai.md`: the format of scene files
- `docs/guide.md`: for users
- `tests/page.js`: what the browser test checks

## Where things are
`js/` is sorted in folders, and no two files have the same name. Order in `demo.html` matters.
- `js/`: where it starts: `main.js`, `utils.js`, `web.js`, and `program.js` for the app
- `js/scene/`: what a scene is, opening and saving, animation, undo
- `js/shapes/`: models, terrain, text, cutting, paint, effects, ropes
- `js/people/`: people, movements and clothes
- `js/draw/`: the preview, the workers and the Render button
- `js/editor/`: panel, toolbar, mouse, keyboard, timeline
- `js/made/`: made by a script

`rust/src/` is sorted too, and a file is still called `crate::trace` in the code.
- `ready/`: makes a scene ready to draw, and animation
- `picture/`: rays, surfaces, sky, and the filters on the finished picture
- `models/`: shapes, terrain, effects, text, ropes
- `files/`: GLB, OBJ and STL
- `body/`: people and clothes
- `editing/`: points, edges and faces

`examples/` has files to try in the program. Nothing is built from them.

Start here:
- `js/scene/ai.js`: the short names in scene files, `easy()`
- `js/scene/comp.js` and `rust/src/ready/comp.rs`: make a scene ready to draw
- `js/draw/rust.js` and `rust/src/picture/scene.rs`: move a scene to Rust
- `rust/src/picture/trace.rs`, `surface.rs`, `sky.rs`: the final picture
- `js/draw/webgl.js`: the quick preview
- `js/scene/files.js`: `clean()`, when a scene is opened
- `js/editor/panel.js`: buttons and sliders
- `data/library.json`: materials, worlds and skies
- `data/parts.js`: plants and machine parts
- `models/`: ready objects, people and scenes

## Rules
- What changes in `rust/src/` must usually also change in `js/draw/webgl.js`.
- A new setting must be in `clean()`, or it is lost when the page is reloaded.
- Old scenes must look the same. A new setting has a default that means off.
- All JS files share one scope. Search before you name something at the top level.
- Add new names and settings for scene files to `docs/ai.md`.
- A new JS file goes in the folder that fits, in `demo.html`, and in the table in `docs/developers.md`.
- A new Rust file goes in the folder that fits, in the list in `rust/src/lib.rs`, and in the table in `docs/developers.md`.
- Commit the generated files together with the change that made them.

## After a change
| Changed | Run |
| --- | --- |
| `data/library.json`, `models/` | `node data/build.js`, `node tests/data.test.js` |
| `data/parts.js` | `node data/parts.js`, then the line above |
| `rust/src/` | `node rust/build.js`, `cargo test --manifest-path rust/Cargo.toml`, `node tests/workers.test.js` |
| How something looks, on purpose | `node tests/workers.test.js --keep` |
| Buttons, preview, `js/scene/ai.js` | `node tests/browser.test.js` |
| GLB or OBJ | `node tests/glb.test.js` |
| Ropes | `node tests/rope.test.js` |
| `docs/` | `node tests/docs.test.js` |

`node tests/run.js` runs the tests that fit what is changed. Run `node tests/run.js --all` once before the last push.

## How to work
- Do one job from `TODO.md` at a time. Check it off in the same commit.
- Work on `beta-branch`. Do not push to `main`.
- Write code comments, docs and commits in short, plain English, as in the rest of the project.
- Stop and ask if a job turns out to be much larger than its size in `TODO.md`.