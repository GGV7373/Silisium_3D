# Developer guide

Plain JavaScript, with no framework or dependencies, and nothing to build unless you change the Rust code. For how to use the
program, see the [user guide](guide.md).

- [Get started](#get-started)
- [Add your own content](#add-your-own-content): easy, one entry in a list
- [How it works](#how-it-works)
- [Change the engine](#change-the-engine)
- [Scene files](#scene-files)

## Get started

Open `demo.html` in a browser, edit a file in `js/` and reload.

Most tests only need [Node.js](https://nodejs.org). GitHub uses version 24.

```
node tests/run.js
node tests/run.js --all
```

The first runs only the tests that fit the files you have changed since the last push. The second runs all of them. Each
can also be run by itself, such as `node tests/data.test.js`.

`cargo test` needs [Rust](https://rustup.rs). By itself it is `cargo test --manifest-path rust/Cargo.toml`.

| Test              | What it checks                                                            |
| ----------------- | ------------------------------------------------------------------------- |
| `data.test.js`    | Every sky, world, material, object, effect and scene is filled in correctly |
| `glb.test.js`     | GLB and OBJ import: colors, textures, glow, poses, placement and error messages           |
| `workers.test.js` | Workers draw the same pixels as the page. Also copies, terrain kinds, melted shapes, normal maps, lamps, glass, blurry reflections, bumps, background blur, model textures, aiming, bending, terrain, scatter, shadows, haze, bloom, lens flare, star glints, bullet holes, neon flicker, retro filters the camera flight and motion blur |
| `rope.test.js`    | Tying ropes, what hangs from them, dragging, undo, files and videos |
| `browser.test.js` | The preview looks like the ray tracer: every pattern, bump, floor and shape type. Also the buttons, mouse, keyboard, sliders and a render |
| `render.test.js`  | `tools/render.js` draws the same picture as the page, and tells what is wrong in a scene. Also skipped without a browser |
| `docs.test.js`    | The website can show every page in `docs/`, and the links in them lead somewhere |
| `cargo test`      | The Rust code by itself. Also that everybody under 18 wears the suit and has the body of a child |

`browser.test.js` opens the page in Firefox or Chrome, without a window and with an empty profile
of its own. It is skipped if there is no browser, or if the browser has no WebGL2 for the preview.
The checks are in `tests/page.js`, which runs inside the page. If you add a pattern, bump, floor or
shape type, it is compared by itself. For anything else that both renderers draw, add a line to
`cases` there. Layers, camera flights and opening files are not tested in the browser.

[tools/browser.js](../tools/browser.js) finds and starts the browser. [tools/render.js](../tools/render.js) uses it too, and renders a scene file
from the terminal without the program, see [Check the scene](ai.md#check-the-scene).

Every push to `main` runs the tests and publishes the site if they pass.

## The program

`app/` is the same page in a window of its own, made with [Tauri](https://tauri.app). `./silisium.sh` builds and opens it.

| File               | What it does                                                          |
| ------------------ | --------------------------------------------------------------------- |
| `app/build.rs`     | Copies the page into the program                                      |
| `app/src/main.rs`  | The window, `--render`, `--draft`, `--sheet` and `--check`, and one window at a time |
| `app/src/draw.rs`  | Draws strips on all cores, with one copy of each model                |
| `app/src/files.rs` | Opens and saves files, remembers the recent ones, and sees when one is changed |
| `js/program.js`    | What the page does with them. `APP` is only there in the program      |

`appCrew()` gives `crewRender()` stand-ins for workers. The scene is written by the same `sceneToRust()`, but `tape()`
puts it in one list of bytes, which `play()` in `draw.rs` reads. A new step must be added in both.

`lookAtFile()` asks once a second if another program has changed the file of the scene, and `openAgain()` opens it. Every new
way to save a scene must call `savedIn()`, or the program thinks that somebody else did it.

After building it, `node tests/program.test.js` makes a picture and a video with it, and compares the picture with the
website's. It needs a desktop, or `xvfb-run`.

The Flatpak is made from the `flatpak` folder by `.github/workflows/flatpak.yml`, which also
installs it and runs that test. Push a tag such
as `v1.1` to publish it as a release. The download link in the README always gives the newest one.

Flatpak and Discover look for new versions at `https://ggv7373.github.io/Silisium_3D/flatpak`. `pages.yml` puts the
newest release there with `flatpak/repo.sh`, which signs it with the secret `FLATPAK_KEY`, a GPG key without a password.
**Keep a copy of that key.** With another key, everybody must remove the program and install it again.

## Add your own content

Each of these is one entry in a list, and gets its own button. Run
`node tests/data.test.js` afterwards.

Materials, worlds and skies are in [data/library.json](../data/library.json), which both JavaScript
and Rust read. Objects, people and scenes are files in [models/](../models). A page opened from a folder cannot read a JSON file, so after a change in either, run:

```
node data/build.js
```

That makes `js/made/library.js`, which belongs in the commit. The test fails if you forget it.

### A material

In `materials`. What you leave out gets the value in `material`, just above the list. The fields are
explained under `mat` in [Scene files](#scene-files).

```json
"Red glass": { "a": "#ff3b3b", "refl": 0.12, "glass": 0.8, "gloss": 1 },
```

The patterns are the keys of `patterns` in the same file, and the bumps those of `bumps`.

### A model

Each file in `models/` gets its own button, with the file name as its name:

| Folder               | Where the button is           |
| -------------------- | ----------------------------- |
| `models/objects`     | Basic                         |
| `models/small-world` | Small world                   |
| `models/machines`    | Machines, only in the program |
| `models/office`      | Office, only in the program   |
| `models/deco`        | Deco, only in the program     |
| `models/people`      | People, only in the program   |
| `models/scenes`      | Ready-made scenes, under File |

The easy way is to make it in the program. Open a project, select the model and press
**Save to the project**, or press **Save scene** under **File** for a whole scene. Then put the `.silisium.json` file in the right folder. It can have 3D models
and paint in it. You can also open the files that are there and change them, but `button`, `colors` and `order` are not saved again,
so copy them over from the old file.

Or write it by hand, like `Street Lamp.silisium.json`:

```json
{ "silisium": 1, "order": 23,
"button": { "icon": "<path d=\"M14 25V8M10 25h8M11 3h6v5h-6z\"/>" },
"S": { "name": "Street Lamp", "o": [
  { "type": "cyl", "p": [0, 0.05, 0], "s": [0.2, 0.05, 0.2], "mat": { "a": "#26262c" } },
  { "type": "cyl", "p": [0, 1.1, 0], "s": [0.05, 1, 0.05], "mat": { "a": "#26262c" } },
  { "type": "sphere", "p": [0, 2.3, 0], "s": [0.2, 0.2, 0.2], "mat": { "a": "#ffe27a", "glow": 1 } }
] } }
```

- `p` is the center and `s` **half** the size, as in [Scene files](#scene-files), where the other fields are too.
- `order` sorts the buttons. Files without it come last.
- `button` is only for objects. Without it, the file is used just as it was saved. It can have:
  - `icon`: SVG on a 28 x 28 grid.
  - `stretch: true` makes the Height slider stretch the middle and keep the ends.
  - `wide: true` gives separate Width and Length sliders, even with round pieces.
  - `air: true` puts the button under Effects, and the object around the camera's target.
  - `say` is a tip that is shown when the object is added.
- `colors` is beside `button`, and has names for the pieces without `n`, so a scene file can give them other colors: `"colors": { "Walls": "#f3e6cd" }`. The
  color is the `a` they have now, or a list of several. `data.test.js` tells if a piece has no name, or if [ai.md](ai.md#colors-on-ready-objects) does not have it.
- A person can also be only `who`, the choices that differ from `WHO` in `people.js`. See `models/people/Girl.json`.
- The trees and plants that are models, the machine parts, the office and the deco things are made by [data/parts.js](../data/parts.js). Change them there, and run `node data/parts.js` and then `node data/build.js`.
- The website shows only the ones that are listed in `js/web.js`.

The clothes in `examples/clothes/` are cut out of the bodies in `models/people/body.js` by
[rust/examples/clothes.rs](../rust/examples/clothes.rs). For a new garment, add a line to `garments()` there, and run
`cargo run --release --manifest-path rust/Cargo.toml --example clothes`.

### A world or sky

In `worlds`. Settings you leave out get the value in `world`.

```json
"Desert Night": { "sky": "night", "floor": "plain", "fa": "#8a6a4a", "fb": "#5a4030", "frefl": 0 },
```

| Setting                 | Meaning                                                         |
| ----------------------- | --------------------------------------------------------------- |
| `sky`, `floor`          | A key in `skies` and in `floors`                                |
| `top`, `mid`, `low`     | For the sky `own`: colors straight up, a bit above the horizon and at it. For `fade`: at the top, in the middle and at the bottom |
| `sunc`, `sunp`          | For the skies `own` and `fade`: sun color, and strength from 0 to 3          |
| `clouds`, `stars`       | Clouds from 0 to 1, and stars on or off                         |
| `mount`                 | Mountain height, 0 to 1.5                                       |
| `planet`, `pcol`        | Planet size, where 0 is no planet, and its color                |
| `city`                  | Height of a city far away, 0 to 1.5, see `city()` in `rust/src/picture/sky.rs` |
| `bars`, `ptop`          | Stripes that make the planet a sun, 0 for none, and the color at its top |
| `paz`, `palt`           | Planet direction, -180 to 180, and height, 0 to 60              |
| `saz`, `salt`           | Sun direction, -180 to 180, and height, 3 to 88                 |
| `fa`, `fb`, `frefl`     | Both floor colors, and its reflection from 0 to 1               |
| `ft`, `deep`            | Tile size, and how deep clear water is                          |
| `refl`, `shad`          | Reflections on shapes and floor, and shadows                    |
| `soft`, `rays`          | How soft shadow edges are, and light rays from the sun, 0 to 1  |
| `halo`                  | How much the air around lamps glows, 0 to 1                     |
| `haze`                  | How fast shapes fade with distance, 0 to 3. The floor always fades as if this is 1 or more |

A new sky goes in `skies`. Use its key as `sky` in a world. `n` is the name in the menu, and `r` the colors
from the horizon (0) to straight up (1), lowest first. `amb` is the light in shadows and `sun` the
sunlight, both as red, green and blue where 1 is full. `cloud` is the cloud color, and `m1` and `m2` the
foot and top of the mountains.

### A kind of terrain

It is in two files: the name and colors in `LANDS` in [js/shapes/land.js](../js/shapes/land.js), and the shape in
[rust/src/models/land.rs](../rust/src/models/land.rs). The fields are explained above both lists. This would be terrain with steps:

1. Add an entry to `LANDS`:

   ```js
   steps: {
     n: "Steps",
     tall: 0.15, // compared to the width
     mat: ["#6b9c48", "#7d7464", "#f4f8ff", 0.5, 0.9], // low, slopes, tops, rock from, snow from
   },
   ```

2. Write a function in `land.rs` that gives the height at each place. Any height is fine, since the top is moved to 1:

   ```rust
   fn steps(q: &Spot) -> f64 {
       (q.f(q.u, q.w, 3) * 8.0).floor() / 8.0
   }
   ```

3. Add it to `KINDS` in `land.rs`, with the same name as in `LANDS`, and make the number in `[Kind; 7]` one higher:

   ```rust
   Kind { name: "steps", up: steps, edge: 4.0, flat: false },
   ```

4. Run `node rust/build.js`, see [Rust](#rust), and then the tests.

### An effect

You can make many effects without code, see [Make your own effect](guide.md#make-your-own-effect).
To add one for everyone, or one that needs its own shape, use code. It is in two files: the name, icon and colors in `FX`
in [js/shapes/effects.js](../js/shapes/effects.js), and the particles in [rust/src/models/effects.rs](../rust/src/models/effects.rs). This is one of
the simplest there:

1. An entry in `FX`:

   ```js
   embers: {
     n: "Embers",
     kind: "Nature", // one of KINDS
     icon: '<circle cx="8" cy="20" r="2"/><circle cx="14" cy="12" r="2"/>', // on a 28 x 28 grid
     size: [2, 3, 2],
     a: "#ffd23c",
     b: "#ff3808",
     num: 60, // steps at normal amount
   },
   ```

2. A function in `effects.rs` that adds the particles:

   ```rust
   fn embers(add: &mut Add, n: f64, q: &impl Fn() -> f64, a: V3, b: V3) {
       for _ in to(n) {
           let p = at(q() * 2.0 - 1.0, q() * 2.0 - 1.0, q() * 2.0 - 1.0);
           add.dot(p, 0.02 + 0.02 * q(), mix(a, b, q()), 0.8, GLOW);
       }
   }
   ```

3. A line in `make()` in `effects.rs`, with the same name as in `FX`:

   ```rust
   "embers" => embers(add, n, q, a, b),
   ```

4. Run `node rust/build.js`, see [Rust](#rust), and then the tests.

- `add.dot(place, radius, color, strength, kind)` takes places from -1 to 1 inside the box.
- The kinds are `SOFT` (cloudy), `GLOW` (adds light), `HARD` (solid disc) and `BUBBLE`.
- Use `q()` for all random numbers. The same settings must always give the same picture.
- `wide: true` in `FX` is for weather that covers the scene.
- `aim: "right"` is for effects that fly to the right instead of up, so **Aim at** turns them
  the right way.
- `span: true` stretches the effect between two selected shapes. It must also have `aim: "right"`.

A new choice under **Movement** for own effects is a name in `MOVES` in `effects.js`, and what it does in `movement()` in
`effects.rs`.

### A tutorial step

In `TOUR` in [js/editor/tutorial.js](../js/editor/tutorial.js). The fields are explained above the list.

## How it works

### The files

`demo.html` loads the files in `js/` in order as classic scripts, because browsers block modules on
pages opened from a folder.

The files are sorted in folders. Their names are all different, so the rest of this guide uses only the name.
A new file goes in the folder that fits, and in `demo.html`. The tests find it by themselves.

**`js/`, where it starts**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `utils.js`      | Short math names, colors and noise                                   |
| `web.js`        | What the website has. The program has everything. Move something to the website by adding its name here |
| `program.js`    | What only the program does: drawing on all cores, files, `--render`, `--draft`, `--sheet` and `--check` |
| `main.js`       | Starts everything                                                    |

**`js/scene/`, what a scene is, and its files**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `scenes.js`     | Gives the lists in the library their names, builds the objects and scenes from `models/`, and has the scene `S` and the image settings `OUT` |
| `comp.js`       | `comp()` prepares the scene for drawing: it gathers the pictures and models, and `comp.rs` does the rest. Also aiming and the camera |
| `files.js`      | Opening, saving and checking files                                   |
| `project.js`    | Only for the program: projects, which are folders. `app/src/projects.rs` reads and writes them |
| `ai.js`         | `easy()`, which understands the short names, models, drawings, movements, poses and clothes an AI writes in a scene file. Poses in words are `WORDED` in `moves.js`. `written.rs` makes the models |
| `film.js`       | Animations: asking `film.rs` where everything is at a second, playing it, making the video file, and `newFilm()` for older scenes |
| `history.js`    | Undo, saving in the browser and the selection                        |

**`js/shapes/`, what it is made of**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `build.js`      | Shapes made from settings, bent or twisted, through `shapes.rs`. Also mirroring and rows |
| `mesh.js`       | Models, and reading OBJ and STL files with `tris.rs` |
| `glb.js`        | Reading GLB files with `glb.rs`, and their pictures. Saving GLB and OBJ files with `save.rs` |
| `pose.js`       | The window that asks which pose to import                            |
| `land.js`       | Terrain: the names and colors of the kinds, and painting on top of them. `land.rs` makes the shape |
| `melt.js`       | Shapes that flow over in each other                                  |
| `cut.js`        | Cutting shapes with each other, faces with shared points, and models with fewer triangles |
| `detail.js`     | Simpler models far away, and normal maps, through `detail.rs` |
| `text.js`       | 3D text: draws the letters, and `text.rs` makes a model of them |
| `scatter.js`    | Many copies as one object, and parts that are stored once. `scatter.rs` finds where they stand |
| `paint.js`      | Paint: a grid of colors around each shape, `o.paint`, and colors that change on the way, `o.hue`. Bodies and clothes look it up where they were at rest, `mesh.rest` |
| `effects.js`    | The names, icons and colors of the particle effects. `effects.rs` makes the particles |
| `rope.js`       | Ropes and strings: the buttons and the panel, and gathering the shapes for `tied.rs`. They are made in the program only, and shown on the website too |

**`js/people/`, people and clothes**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `people.js`     | Who a person is, `who`. `people.rs` gives the body from `body.js` for that age and size, `bodyOf()` makes the pieces, and `limb` joins them |
| `figure.js`     | Draws people, through `figure.rs`. Start at `smoothPeople()` |
| `moves.js`      | Poses, and movements such as walking. `ACTS` has the ready ones, and `shapesAt()` in `film.js` uses them |
| `rig.js`        | Changing people in the program: `pull()` moves a joint, and `personUI()` has the buttons |
| `clothes.js`    | Models that are worn, and their buttons. `clothes.rs` finds the place, size and arm angle, and ties them to the closest points of a body |
| `models/people/body.js` | The bodies of people, made by `data/people.js` from MakeHuman (CC0). What the suit covers is left out. Grown-ups in underwear show the suit as skin, moved in to the body |

**`js/draw/`, making the picture**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `rust.js`       | Starts the Rust code, moves scenes to it, and draws and finds shapes on the page |
| `webgl.js`      | The quick preview on the graphics card                               |
| `workers.js`    | Spreads the final render over the processor cores                    |
| `render.js`     | The Render button, and what is done to the finished picture through `post.rs`: bloom, lens flare, star glints, looks, retro filters, colors |

**`js/editor/`, buttons, mouse and keyboard**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `panel.js`      | The tabs and the image settings                                      |
| `toolbar.js`    | The buttons under the picture                                        |
| `viewport.js`   | Views, wireframes, arrows, rings and preview timing                  |
| `settings.js`   | The Settings window: the preview, the mouse and the keys. Kept on the computer, not in the scene |
| `layers.js`     | The list of layers and shapes, hiding and locking                    |
| `timeline.js`   | The timeline: a row of keys for the camera and for each thing that moves. Only the program has the button for it |
| `input.js`      | Mouse, touch and keyboard                                            |
| `edit.js`       | Selecting and moving points, edges and faces of one shape            |
| `brush.js`      | Painting terrain, and where copies stand                             |
| `studio.js`     | The People tab: one person of the scene alone. The views use `eye()` and `sight()` for the camera and world, so the scene keeps its own |
| `tutorial.js`   | The tutorial                                                         |

**`js/made/`, made by a script. Do not change or read them**

| File            | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `library.js`    | Patterns, shape types, materials and worlds, and all of `models/`. Made by `data/build.js` |
| `wasm.js`       | The Rust code as WebAssembly. Made by `rust/build.js`                |

All files share one scope. Two top-level `const`s with the same name stop the page from
working, so search before you name something.

### Short names

| Name      | Meaning                                                                     |
| --------- | --------------------------------------------------------------------------- |
| `S`       | The scene being edited: `name`, `w` (world), `cam`, `cams` (saved) and `o` (shapes) |
| `K`       | The scene made ready for drawing by `comp(S)`                               |
| `OUT`     | The image settings                                                          |
| `MESH`    | Imported models, by id                                                      |
| `sel`, `selO()` | The id of the selected shape, and all selected shapes as a list       |
| `$`, `el` | Find an element by id, and make a new one                                   |
| `cl`      | Keep a number between two limits                                            |
| `C`, `Si` | `Math.cos` and `Math.sin`                                                   |

`findHit()` finds what a ray hits, and gives its answer in global variables. The next call overwrites them, so
copy what you need first: `hT` distance, `hI` place in `K.o` (-1 nothing, -2 the floor), `hO` the shape, `hx` `hy` `hz`
which way the surface faces, and `lx` `lz` the place on the shape. For a copy, `hO` is made on the spot, and is not in `K.o`.

x is sideways, y is up and z points away from the viewer. The floor is at y = 0.

### From change to picture

```
edit S  →  change()  →  touch()    new preview on the next frame
                     →  commit()   undo step and saving, 400 ms later
```

`touch()` calls `comp()` and draws with WebGL. After 450 ms without changes, `refine()`
replaces that with a ray-traced preview, drawn by the workers in the size it has on the screen. Without WebGL2, a coarse ray-traced picture is
used right away.

`render()` hands out strips of the picture to the workers, then adds bloom, star glints, lens flare,
the look and the retro filter, then limits the colors. If workers fail, `crewRender()` draws the rest on the page itself.

For a video, `render([from, to])` does the same with one camera for each frame between those seconds, from `flight()`. The
workers see the frames as one tall picture, so no core has to wait between them. Finished frames
go to the browser's `VideoEncoder` in order, and `webm()` puts the result in a file. With motion blur, `filmShots()` gives each camera a `to`,
and `look()` in `camera.rs` spreads its rays between the two.

When you change `S` in code, call `change()` afterwards. For something that is one
finished step, call `settle()` instead. It also gives the sliders their new values.

### Bend, twist and terrain

`made(o)` in `build.js` turns a bent or twisted shape, or a terrain, into a model. `objC()`
then hands it on as a normal `mesh`, so the ray tracer, workers and preview need nothing
special. Only the settings are saved, and the last 200 models are kept in `MADE`.

Terrain with a kind has a model of its own from `land.rs`. All terrain has the same triangles, so
the tree is made once and only the boxes in it change. That takes a few milliseconds, which is
quick enough to paint on.

### Animations

`S.film` has the length in seconds and the keys of the camera, and a shape has keys in `at` and `hue`, all by their second. Nothing has to do with the saved
cameras. `shapesAt(n, s)` gives the shapes at second `s`: `film.rs` works out the places, `huesAt()` the colors, `actedAt()` movements such as walking, and
`ropesAt()` what hangs. In the timeline, `record()` is called by `commit()` and gives a key to what was changed.

Scenes from before had a saved camera for each step, with `at` by the number of the camera. `newFilm()` changes them when they are opened, so they
play as before.

### Ropes

`tidyRopes()` lets ropes and what hangs from them come to rest after a change. `commit()` and `touch()` call it. `rope.ok` is a stamp of
everything that decides how they hang, so nothing is worked out again, and undo and opening a file change nothing. What is being
dragged is held still. In a video, `ropesAt()` works out the whole film once, from the pose at rest in `hung`, and keeps it in `HUNG_FILMS`.

`tied.rs` finds the ends of the ropes and puts everything where it should be, and `rope.rs` has the physics. There a rope is a chain of points and what hangs is a stiff body. Each step is an implicit one, solved with Newton's method for
everything at once. Simpler ways shake when a thin string holds a heavy thing. Ropes do not hit other shapes, only the floor.

### Scatter

A shape of type `scat` only has settings and the shapes to copy. `spread()` finds where the copies
stand, always the same for the same settings and surroundings, and keeps the last results. Then:

- `comp()` puts one entry in `K.sets` for each scatter: the places in `at`, a tree over the copies,
  and `kit`, the shapes that are copied, made ready like the scene itself
- `hit()` and `shade()` in `trace.rs` move the ray into the place of a copy, instead of making
  shapes for every copy
- `webgl.js` draws them with instancing, and with `rough()` models if they have many triangles

`comp({ w, o, all })` needs `all`, every shape in the scene, when `o` leaves some out. Otherwise the
copies would move when something is hidden.

### Parts

A shape of type `part` only has the name of its part, in `part`, and its place. The shapes it is made of are in `OWN`, once
for all copies. `layParts()` finds the places of all with the same part, and from there they are one entry in
`K.sets`, as a scatter. There `ids` has the shape that each copy belongs to, so `findHit()` can tell which one was hit.

What is in `OWN` never changes, so undo only needs the name. `partShapes()` gives ordinary shapes for one copy, for what
cannot use a part: a GLB file, a scatter, or **Make separate shapes**. A copy cannot have copies in it, so a part
inside another is made into ordinary shapes by `easy()`. For lists of everything in a scene, use `allIn(S.o)`, which has what is inside parts and scatters too.

### Simpler models and normal maps

`lighter()` replaces models that are far from every camera with simpler ones, where no corner moves
more than a third of a pixel. `simplify()` makes a normal map with `nmBake()` before it drops the old
model. Each triangle has its own part of the picture, found from its number, so it needs no texture
coordinates.

### Faces with shared points

Models are loose triangles. To change one by hand, `facesOf()` in `cut.js` gives its faces, where a point is one thing that
all the faces around it share. For other shapes `faces.rs` finds them: flat parts become one face, and the other triangles
become squares two and two where that looks right. `wearFaces()` makes the shape a model with the faces you give it.
Such a model keeps them in `faces`, one list that only Rust reads, see `Faces::pack()`. A model never changes, so make a new
one for each change, and undo works as usual. The limit is 50,000 triangles.

`edit.js` has the mouse, the drawing and the buttons for changing them, and `edit.rs` finds what is under the pointer and
moves the points. While something is dragged, each step starts from how the shape was when the button was pressed.

`Faces::e` has the edges that are chosen to be sharp or soft. `facing()` tells how the corners there face, and `lightFaces()` gives that
to a model. A tool that gives points other numbers, or divides edges, must take `e` along.

With a mirror, `Move` in `edit.rs` moves both sides. Tools get both sides of the selection from `withTwins()`, or go through `both()` in
`tools.rs` if they make one thing of all they get, such as Bridge.

Each face has a number for its surface: 0 is `mat` of the shape, and the others are in its list `mats`. The tools keep the number
of a face and give it to the new faces beside it. To draw such a shape, `surfacesOf()` in `build.js` makes one shape of each surface, with
the light of the whole model, and `comp()` gets those.

The knife and the brushes are in `HANDS` in `edit.js`. While one is on, the mouse uses it instead of selecting.

A new tool is a function in `tools.rs`, one in `wasm.rs` that `askRust()` can call, and an entry beside `EXTRUDE` and `LOOP` in
`edit.js`. `useTool()` does the rest: the undo step, the selection, and doing it again when a setting changes.

### Textures on models

`readGLB()`, and `readOBJ()` with `readMTL()`, give `partsOf()` a list of triangles and their
surfaces. It makes one part per texture. The picture and its coordinates belong to the model in
`MESH`, not to the material, so undo steps stay small and copies share it. `Mesh::hit()` finds the
place in the picture and goes on through clear pixels. In
`webgl.js` this is pattern number 11.

### Poses

`glbPose()` gives a copy of an opened GLB where the nodes are as they are at one moment of an
animation. `glbTriangles()` then works as usual, with bones and shape keys. The pose becomes
plain triangles, so nothing about bones is kept in the scene. Each piece has `glb`: the fingerprint
of the file (`f`), how the model was placed (`k`, `from`, `p`, `s`), its color in the file (`c`, `t`)
and the pose (`a`, `at`). `changePose()` reads the file again from IndexedDB, or asks for it, and
`newPose()` gives the new pieces the place and surface of the old ones.

### Workers

A page opened from a folder may not load worker files, so `workerCode()` builds the
worker from the text of functions already on the page. This has three consequences:

- A function that moves scenes to Rust must be listed in `fns`, and a constant in `data`.
  Variables go in the `let` line. `tests/workers.test.js` finds what is missing.
- Values in `data` must survive `JSON.stringify`.
- `K` is copied to each worker, so it cannot hold functions or page elements.

Every worker has its own copy of the models and pictures. `copyBytes()` adds up their size, and
`crewSize()` starts fewer workers if all the copies together would be larger than `COPY_ROOM`, but
at least two. The browser uses about twice as much memory as that while it copies. Workers get the
corners (`I`) and the way they face (`N`) as 16-bit whole numbers, and `Mesh::hit()` reads those.

### Rust

The ray tracer is in `rust/src/`, for the workers and the page. `rust.js` connects them:
`drawHere()` draws on the page, `findHit()` finds what a ray hits, and `onPage()` is for the rest.
What comes next is in [the plan](rust.md).

Other calculations go through `askRust()`, which has a copy of the Rust code to itself. It gives lists of numbers to a
function in `wasm.rs`, and gets lists back. `js/shapes/cut.js` with `cut.rs` is a short example to copy. People and opened files
keep a copy of their own, since the body and the file stay in it.

The files are sorted in folders. Their names are all different, and `lib.rs` lets them use each other without the folder, such
as `crate::trace`. A new file goes in the list in `lib.rs`.

**`rust/src/`**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `lib.rs`     | Short math names and what the other files share                            |
| `wasm.rs`    | What the workers and the page call                                         |

**`ready/`, makes a scene ready to draw, also in an animation**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `comp.rs`    | `comp()`: makes shapes, materials, logos, lamps, effects and the world ready, from the numbers that `tell()` in `comp.js` writes |
| `prepare.rs` | The slow parts of that: the tree over the shapes, the colors of the sky and the mountains |
| `film.rs`    | Where the camera and shapes are between their keys                         |
| `check.rs`   | What floats or sits inside something else, for `troubles()` in `ai.js`     |
| `library.rs` | Reads `data/library.json`, for rendering without the page later. Not in the WebAssembly |

**`picture/`, what a ray hits and the finished picture**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `scene.rs`   | The scene as the ray tracer has it. Writes it for `sceneFromRust()` and reads it from `sceneToRust()`, both in `rust.js`, and finds shapes in its tree |
| `store.rs`   | Keeps the models, pictures and scenes that are moved to Rust               |
| `camera.rs`  | From rays to pixels, with smooth edges, background blur and motion blur    |
| `trace.rs`   | What a ray hits, light, shadows, floors and water                          |
| `surface.rs` | Patterns, logos and bumps                                                  |
| `sky.rs`     | The sky and noise                                                          |
| `mesh.rs`    | Rays and models, and normal maps                                           |
| `dust.rs`    | Particles                                                                  |
| `post.rs`    | Bloom, lens flare, star glints, looks, retro filters and fewer colors, on the finished picture |

**`models/`, what a scene is made of**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `shapes.rs`  | Shapes as triangles, bend and twist                                        |
| `build.rs`   | Makes triangles ready for the rays: which way corners face, sharp edges, and boxes inside boxes. `meshOf()` in `mesh.js` calls it |
| `effects.rs` | The particles of each effect                                               |
| `land.rs`    | The kinds of terrain                                                       |
| `melt.rs`    | The surface of shapes that melt together, for `melt.js`                    |
| `text.rs`    | Finds the edges of drawn letters and makes a model of them                 |
| `screen.rs`  | Letters, charts and the ticker for screens, as a picture that `surface.rs` puts on a shape |
| `scatter.rs` | Where the copies of a scatter stand                                        |
| `paint.rs`   | Packs the cells of paint, and mixes two paintings in a video, for `paint.js` |
| `detail.rs`  | Simpler models, which of them is enough for a picture or a whole video, and baking and packing normal maps                         |
| `cut.rs`     | Cuts shapes with each other, and makes models with fewer triangles, for `cut.js` |
| `drawn.rs`   | Models from outlines: a thickness, a pipe, a hull and a truss, for `ai.js` |
| `rope.rs`    | The physics of ropes and what hangs from them, and how a rope looks        |
| `tied.rs`    | The ends of ropes, the stamp, and where all is after the physics           |

**`files/`, models from files and for other programs**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `tris.rs`    | Triangles from a file, sorted into parts, and reading OBJ and STL          |
| `glb.rs`     | Reads GLB files, with poses, bones and shape keys                          |
| `save.rs`    | Writes GLB and OBJ files for other programs                                |
| `written.rs` | Models that an AI wrote as points and faces. Turns faces that look the wrong way |

**`body/`, people and clothes**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `people.rs`  | The body for an age and a size, and how it bends. Children always wear the suit |
| `figure.rs`  | Cuts out skin, clothes and hair once for each person                       |
| `clothes.rs` | Fits clothes to a body and ties them to it                                 |

**`editing/`, changing a model by hand**

| File         | What it does                                                               |
| ------------ | -------------------------------------------------------------------------- |
| `edit.rs`    | Selecting points, edges and faces in a view or beside others, and moving them, for `edit.js` |
| `tools.rs`   | Tools that give a model more faces, such as Extrude, Inset, Loop cut, Bridge, Divide and Smooth, filling holes and joining points, for `edit.js` |
| `faces.rs`   | Faces with 3 or more corners that share their points, for changing a model by hand |
| `bevel.rs`   | Cutting off edges, straight or round, for `edit.js` |
| `knife.rs`   | Cutting faces along a line in the picture, for `edit.js` |
| `sculpt.rs`  | Raising, lowering and evening out a model with a brush, for `edit.js` |

`workers.test.js` compares pictures with small ones in `tests/pictures.json`. If you change how something looks, run
`node tests/workers.test.js --keep` and commit the file.

- The scene is one long list of numbers. A new setting must be added in the same place in
  `sceneToRust()` and `Scene::read()`.
- A new pattern, bump, floor or shape type goes in `RUST_LISTS` in `rust.js`, and in the same place in
  `scene.rs`. Then the compiler tells you where the rest is missing.
- A new field in `data/library.json` must be added in `library.rs`. `cargo test` in `rust` finds what is missing.
- The models and the last 8 scenes stay in Rust, so do not change `K` after it is used. Only the floor may be taken away.

After a change, install [Rust](https://rustup.rs) if you do not have it, and run:

```
rustup target add wasm32-unknown-unknown
node rust/build.js
```

That makes `js/made/wasm.js`, which belongs in the commit. Then nobody else needs Rust, and the page still
opens from a folder. The test fails if you forget it.

## Change the engine

`TX`, `BUMPS`, `TY`, `FL`, `FLOOR0` and `W0` are `patterns`, `bumps`, `shapes`, `floors`, `floorColors` and `world` in
`data/library.json`.

The final image and the preview are separate programs that must look alike. **What you
change in `rust/src/` must usually also be changed in `webgl.js`.** New names also go in the lists, see [Rust](#rust).

| To add                | Change these                                                             |
| --------------------- | ------------------------------------------------------------------------ |
| A texture pattern     | `TX`, `tex()` in `surface.rs`, and in `webgl.js` both `tex()` and the pattern numbers in `draw()` |
| A bump pattern        | `BUMPS`, `height()` in `surface.rs`, and `hgt()` in `webgl.js`, which uses the order of the list |
| A floor               | `FL`, `FLOOR0`, `floor()` in `trace.rs`, and in `webgl.js` both `flo()` and `FI`                 |
| A shape type          | `TY`, `loc()` in `trace.rs`, `TRI` in `build.js`, `LN` in `viewport.js`, `IC` in `toolbar.js` |
| A particle kind       | The constants in `effects.js`, `haze()` in `dust.rs`, and `FP` in `webgl.js` |
| A world setting       | `W0`, `comp.rs`, `scene.rs`, `sceneFromRust()` and `sceneToRust()` in `rust.js`, `worldUI()` in `panel.js`, and usually a uniform in `webgl.js` |
| A shape or material setting | `clean()` in `files.js`, `tell()` in `comp.js` for a shape, `comp.rs`, `scene.rs`, `sceneFromRust()` and `sceneToRust()` in `rust.js`, and `shapeUI()` or `materialUI()` in `panel.js` |
| An image setting      | `OUT` and `OPT` in `scenes.js`, `panel()`, `render()`, and `post.rs` if it changes the picture |

Watch out for these:

- **`clean()` drops everything it does not know.** A shape or material setting missing
  there works until the page is reloaded, and is then lost. World settings are read from
  `W0` automatically, but numbers are limited to -360 to 360.
- **Hidden shapes are still in `S.o`.** The editing views use `inView()`, and the final render uses `S.o`.
- **Old scenes must look the same.** Give a new setting a standard value that means off.
- **New shape types go last in `TY`.** The preview uses the order of the list: 0 is a
  sphere, 2 a cylinder, 3 a cone and 6 a ring.
- **`LAMPS` is 8** because each lamp costs one shadow ray per hit. A flat lamp costs 8, or 32 where it is half hidden.
- **Soft shadows look for a way around first.** `reaches()` in `trace.rs` puts a cone around all the rays to a lamp. If nothing is in it, or one shape
  covers all of it, no rays are sent. This never changes a pixel. `shade` in `OUT` does: it sends fewer rays, see `quick`.
- **The time of a moving screen is `S.now`.** `sceneAfter()` in `film.js` sets it for each picture, and `clock` is the time in the 3D view.
- Comments starting with `shortcut:` or `ponytail:` mark deliberate shortcuts and what to do if they
  become a problem.

Ideas for what to build are in [TODO.md](../TODO.md).

## Scene files

A saved scene is a JSON file, so you can write or generate one yourself. `clean()` fills
in everything you leave out. The short names that an AI can use, such as `"w": "Meadow"`, are in [the instructions for it](ai.md), and
`easy()` in `js/scene/ai.js` makes ordinary shapes of them. If you add a material, object, effect or anything else with a name, add it
there too. `browser.test.js` finds what is missing. This is a complete file:

```json
{
  "silisium": 1,
  "S": {
    "name": "from code",
    "w": { "sky": "night", "floor": "grid", "fa": "#25d0c4", "fb": "#0a0d24" },
    "cam": { "yaw": 10, "pitch": 8, "dist": 9, "t": [0, 1, 0] },
    "o": [
      {
        "type": "sphere",
        "p": [0, 1, 0],
        "s": [1, 1, 1],
        "mat": { "tex": "plain", "a": "#e6edff", "refl": 0.86, "gloss": 1 }
      },
      { "type": "fx", "p": [0, 3, 0], "s": [0.7, 1, 0.7], "fx": { "k": "smoke" } }
    ]
  }
}
```

Only the list `S.o` is required, and it may hold up to 1,000 shapes. In `cam`, `lens` (0 to 1) is
the background blur and `focus` the distance to what is sharp, where 0 means `dist`. Saved cameras go in
`S.cams`: up to 100, each like `cam` with a name in `n`. An animation is `S.film`: `{ "long": 5, "cam": { "0": …, "5": … } }`, where `cam` can be empty. Layers go in `S.layers`: up to 50, each with
`id` (1 or more), `n` (name), `off` (`true` if hidden while editing) and `lock` (`true` if its
shapes cannot be selected). `S.lay` is the id of the
layer that new shapes go in.

| Field of a shape | Meaning                                                              |
| ---------------- | -------------------------------------------------------------------- |
| `type`           | A key in `TY`                                                        |
| `p`              | Center, `[x, y, z]`                                                  |
| `s`              | **Half** the width, height and length                                |
| `ry`, `rx`, `rz` | Turn, tilt and roll in degrees                                       |
| `twist`, `curve` | Twist and bend in degrees, up to 1080 and 360 either way             |
| `land`           | For terrain: `v` (variation), `n` (hills, 0.5 to 12), `k` (a key in `LANDS`), `r` (roughness, 0 to 1), `slope` (how far in from the edges it slopes gently, 0 to 1, or nothing for steep edges) and `h` (what is painted, in base64) |
| `scat`           | For scatter: `num`, `size`, `vary` (0 to 1), `v` (pattern), `lean`, `on` (the `id` of each shape they stand on, or empty for the floor), `of` (the shapes to copy, with 0, 0, 0 in the middle of their underside) and `mask` (painted, in base64). On the floor, `p` and `s` are the area. `along` has the points of a path they stand along, where -1 to 1 goes across `p` and `s`, and `wide` its width in meters. `not` has the `id` of each shape they stay off |
| `part`           | For parts: the name of one in the `own` list beside `S`, where each has `n` (what it is called), `of` (its shapes, with 0, 0, 0 in the middle) and `h` (half its size). `s` is `h` times how large this copy is |
| `rope`           | For ropes: see the top of `rope.js`. `a` and `b` are the ends, such as `{ "on": 3, "at": [0, 1, 0] }` for the top of the shape with `id` 3. Without `line` it finds out how to hang |
| `hung`           | What hangs from a rope: `b` is a number that is the same for all its shapes, and `w` its weight in kg |
| `melt`           | For melted shapes: `of` (the shapes, around the middle), `b` (half the size of the box they fill), `soft` (0 to 1), `fine` (16 to 96) and `own` (small shapes get narrower joints, off in older scenes) |
| `edge`           | How thick a tube is, or how round the edges of a round box are, 0.02 to 1 |
| `turn`           | For a turned shape: `p`, up to 24 points `[out, up]` that fill 0 to 1 and -1 to 1, and `smooth` |
| `light`          | Lamp strength, 0 to 16                                               |
| `unseen`         | `true` for a lamp that shines but is not in finished pictures         |
| `lc`, `reach`    | Lamp color, if not that of the shape, and how far it shines, 1 to 200 |
| `panel`          | For a flat lamp: the side that shines, `top`, `front`, `back`, `right`, `left` or `bottom`. It has no `spot` then |
| `glb`            | The file and pose a model came from. See Poses |
| `limb`, `who`    | For the pieces of a person, see the top of `people.js` |
| `at`             | Where it is at some seconds of the animation: `{ "0": { p, rx, ry, rz, twist, curve }, "2.5": … }`. `hue` has its colors in the same way |
| `mat`            | `tex`, `a`, `b`, `refl`, `glass`, `gloss`, `k` (density), `glow`, `flick` (how much of the glow is dark, 0 to 1), `oil` (colors of a thin film, 0 to 1), `words` and `run` (what is on a screen, and how fast it moves, -50 to 50), `bend` (1 to 3) `blur` (of reflections, 0 to 1), `bump` (a key in `BUMPS`), `rise` (its height, 0 to 1), `shine` (a key in `SHINES`, if it is not the same everywhere) `much` (of that, 0 to 1), `cover` (a key in `COVERS`, what lies on top) and `lay` (how much of it, 0 to 1). An image has `tex: "image"` and `src` with a `data:image/` address. `logo` is a picture on top: `src`, `on` (`front`, `back`, `right`, `left`, `top` or `bottom`), `size` (0.05 to 3, where 1 fills the shortest way across), `x` and `y` (-1 to 1) and `turn` |
| `g`, `gn`        | Group number and name. Shapes with the same number belong together   |
| `l`, `off`       | The id of its layer, and `true` if it is hidden while editing        |
| `clear`          | `true` if haze does not touch it                                     |
| `fx`             | For effects: `k` (a key in `FX`), colors `a` and `b`, `n` (amount), `r` (dot size), `s` (strength) and `v` (variation). `own` also has `m` (a key in `MOVES`), `d` (a key in `DOTS`), `t` (tail, 0 to 1), `g` (fall, -1 to 1) and `w` (spread, 0 to 1) |
| `mesh`, `n`      | For models: the id in the `mesh` list, and a name                    |
| `mats`           | For models: up to 255 more surfaces like `mat`, for faces with a surface of their own. The faces tell which one they use, see `f` below |

Give shapes an `id` if a scatter stands on them or a rope is tied to them.

Beside `S` there can be `OUT`, the render settings, such as `"OUT": { "size": "640x360", "bloom": 1 }`.
The keys and values are in `OUT` and `OPT` in `scenes.js`. What you leave out gets the standard
value. Without `OUT`, the settings of the person who opens the file stay.

Colors must be written as `#rrggbb`. Shapes with an unknown type are left out, and other
bad values are replaced with standard ones.

Models are stored beside `S`, as `"mesh": { "m1": { "d": [x, y, z], "q": "…" } }`. `d` is
half the size of the model, scaled so the longest side is 1. `q` is the corners in base64:
nine 16-bit whole numbers per triangle, where 32767 is the edge of the model.

A model with a texture also has `u`, `k` and `t`. `u` is the place in the picture for each
corner, in base64: six 16-bit whole numbers per triangle, where 32767 is `k` times the width or
height, counted from the top left. `t` is a `data:image/` address, or the id of another model
in the same file that has the same picture. The shape shows it when `mat.tex` is `"own"`.

A model made from faces with shared points has `f`, in base64. All numbers are 32 bits. First how many points, how many faces, and
a sum: 1 if there is a picture, 2 if some edges are chosen to be sharp or soft, and 4 if some faces have a surface of their own.
Then the points, how many corners each face has, the point at each corner, and the places in the picture. With 2 in the sum comes how many
edges there are, and two numbers for each: its points, where the lowest comes first and is doubled, with 1 more if the edge
is sharp. With 4 comes the surface of each face: 0 is `mat`, and 1 is the first in `mats`. If `f` does not fit the triangles in `q`, it is left out.

A model with a normal map has `n`: two bytes per pixel in base64, see `nmPack()`.

### What the browser stores

| Key in `localStorage` | Content                                    |
| --------------------- | ------------------------------------------ |
| `silisium`            | The scene, its models and the image settings |
| `silisium-v`          | The chosen view                            |
| `silisium-fx`         | My effects: a list of `{ n, o }`, name and effect shapes |
| `silisium-mat`        | My materials: a list of `{ n, m }`, name and `mat` |
| `silisium-t`          | Set when the tutorial is finished or declined |

A scene that does not fit there, over about 5 MB, goes in IndexedDB instead: database `silisium`,
store `s`, key `scene`. Then `silisium` only says `{"big":1}`. See `store()` in `history.js`.

To start over as a new user, delete all of them and reload. That also deletes My effects and
My materials.
