# To do

⭐ = most important. The size of each job is in brackets.

## Rust

Strict types, fewer mistakes and more speed. What goes where and in which order is in
[the plan](docs/rust.md), and the numbers are in the [speed test](docs/speed-test.md).

- [x] **The rest of `comp()` in Rust**, which rendering without a desktop needs (medium)
- [ ] **What `comp()` is told by JavaScript, in Rust too**: open a scene file, load pictures, and ask for bent shapes, terrain, people and scatter. See step 7 in [the plan](docs/rust.md#the-steps) (large)

## The program

- [ ] ⭐ **Windows**: GitHub builds and tests it. Someone must try it on a real computer (small)
- [ ] **A queue of renders**, MP4 and single pictures (large)
- [ ] **Render from the terminal without a desktop**, when the last job under [Rust](#rust) is done (medium)

## Tests

- [ ] **`browser.test.js` on Windows**: it does not find the browser by itself, cannot close it, and two checks of the smoke fail (small)

## Add for the app only

- [ ] ⭐ **Add a 3d modeler in the app**, for making models from scratch, and for cutting, melting and simplifying. Users have asked for it. The parts are under [The modeler](#the-modeler) (large)
- [ ] **Add clothes simple physics** to the app, for making clothes move realistically (large)
- [ ] **Make a better renderer that is faster and has more settings** (large) 

## The modeler

Users have asked for general modelling tools: select points, edges and faces, extrude, loop cut and so on, to edit a
single object. Cut, mirror, bend, twist, melt and simplify are there already, but they work on whole shapes.

Faces with shared points are ready in `rust/src/faces.rs`, and all of this builds on them. Selecting and moving is in `rust/src/edit.rs` and `js/edit.js`, and
tools such as Extrude and Loop cut are in `rust/src/tools.rs`.

**First, since the rest needs it**

- [x] ⭐ **Edit one shape**: a button and the Tab key. Simple shapes become a model first, as they do after a cut (medium)
- [x] ⭐ **Select points, edges and faces**: click, Ctrl and click, drag a box, all, none and the opposite (medium)
- [x] ⭐ **Move, turn and resize** what is selected, with the arrows, rings and snapping that are there. Undo for each step (medium)

**What users asked for**

- [x] ⭐ **Extrude** faces (medium)
- [x] ⭐ **Loop cut**, which also needs to slide into place (medium)

**More of the same kind**

- [x] **Delete, and fill a hole** with a new face (small)
- [x] **Inset**: a smaller face inside a face, for windows and panels (small)
- [x] **Join points** that are in the same place or selected (small)
- [x] **Select a loop**, everything connected, or more and less around it (small)
- [ ] **Bevel** edges, so they catch the light (large)
- [ ] **Knife**: draw a cut across faces (large)
- [x] **Bridge** two holes or edges with new faces (medium)
- [x] **Divide** faces into smaller ones, and **Smooth** the whole model with more faces (medium)
- [x] **Soft move**: points nearby come along, less the farther away they are (small)
- [ ] **Mirror while you edit**, so both halves change (medium)
- [ ] **A surface for each face**: give the selected faces their own color or material (medium)
- [ ] **Sharp or soft edges** that you choose. It is automatic today (small)
- [x] **Turn faces around** that point the wrong way (small)
- [ ] **Sculpt** with a brush, as on the terrain: raise, lower, smooth (large)
- [x] **Save a model as GLB or OBJ**, to use it in other programs (medium)

**Decide first**: what happens to the texture, paint and normal map of a model that is edited, and how many triangles it can
have. Imported models are only triangles. Most of them become squares again, but where they do not, a loop cut stops.

## Mabye later, if there is time
- [ ] **Simple way for an AI to help you** with making models, textures, animations and scenes (large)
- [ ] **Make use of folders and projects** in the app, for organizing models, textures, animations and scenes that you make you self (medium)