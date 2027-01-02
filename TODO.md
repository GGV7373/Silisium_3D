# To do

⭐ = most important. The size of each job is in brackets.

## Before version 1.4

No other new features go in 1.4. They go under [Later](#later).

- [ ] ⭐ **Windows**: GitHub builds and tests it. Someone must try it on a real computer (small)
- [ ] **`browser.test.js` on Windows**: it does not find the browser by itself, cannot close it, and two checks of the smoke fail (small)
- [ ] ⭐ **Time for `browser.test.js`**: it gives up after 90 seconds, and now needs more on a slow computer (small)
- [ ] ⭐ **Old scenes**: open some from 1.3.5 and see that they look the same (small)
- [ ] **Titles on the picture**: a company name, date or logo, also in videos (medium)

## Later

### Rust

Strict types, fewer mistakes and more speed. What goes where and in which order is in
[the plan](docs/rust.md), and the numbers are in the [speed test](docs/speed-test.md).

- [ ] **What `comp()` is told by JavaScript, in Rust too**: open a scene file, load pictures, and ask for bent shapes, terrain, people and scatter. See step 7 in [the plan](docs/rust.md#the-steps) (large)

### The program

- [ ] **A queue of renders**, MP4 and single pictures (large)
- [ ] **Render from the terminal without a desktop**, when the last job under [Rust](#rust) is done (medium)

### Add for the app only

- [ ] **Add clothes simple physics** to the app, for making clothes move realistically (large)
- [ ] **Make a better renderer that is faster and has more settings** (large) 

### Better scenes and AI help

**Easier scene files**

- [ ] **Mirror and cuts in the scene file**, for windows, fences and machines (medium)

**Animation**

- [ ] **Change size in a video** (medium)
- [ ] **Wind in trees and grass**, also for what is scattered (large)

**Looks**

- [ ] **Bumps from a drawing**, for panels, rivets and seams (medium)
- [ ] **Waves and whitecaps** on the open sea (medium)

### Big models

**Easier to make**

- [ ] **Build in several files**: a ship can use `engine.silisium.json`, so one part can be changed without writing all of it again (medium)
- [ ] **Surface details**: fill a surface with small panels, pipes and vents, with a number for another variation (medium)
- [ ] **Fasten parts to each other**: `"to": "Hull", "side": "top"` (medium)

**Easier to render**

- [ ] **Render on the graphics card** (large)

### Looks and atmosphere

**Effects**

- [ ] **Rain on glass**, with drops that run down (medium)

**Finish**

- [ ] **Old print**: dots, slightly misplaced colors and paper (medium)
- [ ] **Fades and cuts** between cameras (medium)

### Maybe, if there is time

- [ ] **Make use of folders and projects** in the app, for organizing models, textures, animations and scenes that you make you self (medium)

## Done in 1.4

### Tests

- [x] ⭐ **`workers.test.js` with two cores**: the check of workers that fail stops with `false == true` when the computer has only two. Let the test choose the number itself (small)
- [x] ⭐ **One command for the tests**: `node tests/run.js` runs only what fits the changed files, and `--all` runs all. One line for each that passes, and the error for one that fails (small)

### Better scenes and AI help

**Help the AI see and check its work**

- [x] ⭐ **Check a scene from the terminal**: `--check scene.json` lists what is wrong, and also finds things that float, sit inside each other or are outside the picture (medium)
- [x] ⭐ **Contact sheet of a video**: 12 small pictures in one file, to check the movement without a full render (small)
- [x] ⭐ **Render from the terminal through a browser**: a small script that opens the page, renders a scene file and saves the picture, until the program can do it without a desktop (small)
- [x] **Open again when the file changes**: the app shows the new scene by itself when an AI or an editor saves it, and keeps the camera (medium)
- [x] **`fov` in `docs/ai.md`**: it works already, but the guide does not mention it (small)

**Easier scene files**

- [x] ⭐ **Put things on other things**: `"on": "Table"` or `"on": "Hill"`, so the height is found by itself (medium)
- [x] ⭐ **Aim the camera by name**: `"look": "Ship", "fill": 0.6`, instead of guessing `dist` and `t` (medium)
- [x] ⭐ **Place by the picture**: `"framed": [0.6, 0.5], "away": 35` puts a thing at that place in the picture, so many meters from the camera. `[0, 0]` is the top left corner. It is worked out once, when the scene is opened, and saved as an ordinary `p`. Not `at`, which is where a shape is in an animation, and not `seen`, which looks like the opposite of `unseen` (medium)
- [x] ⭐ **Colors on ready objects**: `{ "add": "Bush", "colors": { "Leaves": "#7a2a2c" } }`. Today `mat` beside `add` is ignored without a word, so also warn about fields that do nothing (medium)
- [x] **Scatter along a path, and keep away**: `"along": [[0, 0, 0], [5, 0, 30]], "wide": 3`, and `"not": "Road"` (medium)
- [x] **Own materials by name**: written once and used many times (small)

**Animation**

- [x] **Choose how a step moves**: soft, straight, drop, bounce or spring (small)
- [x] **Repeat**: `"again": true`, for wheels, waving and blinking lamps (small)

**Looks**

- [x] ⭐ **Color tint** over the whole picture, with a color and a strength (small)
- [x] **Sharper drawn textures**: 512 or 1024 instead of 256 (small)
- [x] **Snow, dust or moss on top** of any shape, only where it faces up (medium)
- [x] **Softer edges on terrain**: `land` goes down so steeply at its edges that hills in the background look like cliffs. Let them slope gently to the ground, as a choice, so old scenes look the same (medium)

**Ready objects**

- [x] **Nature**: bare tree, grass tuft, bush, rock and flowers (medium)
- [x] **Machine parts**: panel, pipe, vent, antenna, ladder, landing leg and satellite dish (medium)

### Big models

**Easier to make**

- [x] ⭐ **Own parts**: make `"Window"` once, then place it exactly with `"add": "Window"`. Stored once and drawn many times, as in Scatter, and each copy counts as one shape (large)
- [x] ⭐ **Rows, circles and grids**: `"row": { "num": 20, "step": [2, 0, 0] }`, for windows, columns, bolts and ribs (medium)
- [x] ⭐ **Models from outlines**: a flat drawing with a thickness, a pipe along a path, and a hull between several outlines. No lists of faces (medium)
- [x] ⭐ **Warn when a large model is squeezed**: a shape or model over 100 meters long is cut down to 100 without a word, since `s` stops at 50. Say it when the scene is opened and in `--check`, or allow larger ones (small)
- [x] **Lattice**: a truss between two points, and a mast, as one shape. `"truss": [[0, 0, 0], [0, 20, 0]], "wide": 1.2` (medium)

**Easier to render**

- [x] ⭐ **Store equal models once**: today each `model` in an AI file is stored by itself, also when two are the same (small)
- [x] ⭐ **Show the cost before a render**: shapes, triangles, memory and about how long it takes, and what costs the most (medium)
- [x] ⭐ **Continue a stopped video**: save the finished frames, so a crash does not cost the whole night (medium)
- [x] ⭐ **Draft render**: one button, and `--draft` in the terminal. Small picture, no edge smoothing and no soft shadows, without changing the scene. Soft shadows took 60 % of the time in a large scene (small)
- [x] **Faster soft shadows**: fewer rays where the shadow is even or far away, also without "Smart" (medium)
- [x] **Simpler far-away models in videos too**: today it is off when shapes move, but what stands still could use it (medium)

### Looks and atmosphere

**Light**

- [x] ⭐ **Spotlight**: a lamp with a direction, a width and a soft edge. Today lamps shine in every direction (medium)
- [x] ⭐ **Light through blinds and windows**: a pattern in front of a lamp, so it draws stripes on the wall (medium)
- [x] ⭐ **Glow in haze**: lamps get a soft cloud of light around them when the air is hazy (medium)
- [x] **Flat lamps**: ceiling panels and screens that light softly over a whole surface (medium)
- [x] **Blinking lamps**: on, off, slow pulse or broken tube, in videos (small)

**Skies**

- [x] ⭐ **City at night**: a skyline far away with lit windows, as a choice beside mountains (medium)
- [x] **Sun with stripes** and a grid to the horizon (small)
- [x] **Empty space with a color fade**, as in old computer graphics ads (small)

**Surfaces**

- [x] ⭐ **Shine that differs over a surface**: wet spots, fingerprints, worn edges and polished inlays (medium)
- [x] **Deco patterns**: fans, sunbursts, steps and thin gold lines (small)
- [x] **Lacquered wood, brass, smoked glass, leather and carpet** as materials (small)
- [x] **Screens**: green or amber text, charts and a ticker that moves (medium)
- [x] **Oil and soap colors** that change with the angle (small)

**Effects**

- [x] **Paper in the air**, for a trading floor or an empty street (small)
- [x] **Thin smoke that curls**, from a cigar or a cup (small)
- [x] **Dust in a beam of light** (small)

**Finish**

- [x] ⭐ **Ready looks**: one button sets light, color, grain and bloom together, such as "Corporate 1989", "Tape machine" and "After hours" (medium)
- [x] **Dark corners** and **color edges**, as from an old lens (small)

**Ready objects**

- [x] **Office**: desk, chair, phone, screen, desk lamp, newspaper, coffee and blinds (medium)
- [x] **Deco**: lobby, elevator door, clock, stepped tower and eagle (medium)
- [x] **Cassette futurism**: terminal, tape reels, button panel and vent (medium)
