# Speed test: JavaScript, Rust, C and C++

Measured on 30 December 2026, before deciding whether to move the ray tracer to another language.
The job is in [TODO.md](../TODO.md).

**In short:** C, C++ and Rust are about equally fast, and all clearly faster than JavaScript. Rust is
the choice, since it has strict types, finds memory mistakes and also runs on the website.

Today everything heavy is in Rust. The ray tracer became 1.4 to 1.7 times faster in browsers, and [the other
calculations](#the-calculations-on-the-page) up to 5.7 times.

## The two slowest functions

`haze()` draws particles and `meshHit()` finds where a ray hits a 3D model. In the slow scenes they
take up to half of the time each. All versions got the same rays, taken from Wizard Ruins, Northern
Lights, Chrome Chess and Mars Launch. The numbers say how many times faster than the JavaScript of that time.

| Version                      | Particles, same method | Particles, better method | 3D models, same method |
| ---------------------------- | ---------------------- | ------------------------ | ---------------------- |
| JavaScript                   | 1                      | 2.1–3.0                  | 1                      |
| Rust as WebAssembly          | 3.2–3.5                | 7.5–11                   | 1.3–2.5                |
| Rust                         | 3.3–3.7                | 7.7–12                   | 1.6–3.3                |
| C                            | 3.2–3.7                | 8.4–11                   | 1.6–3.3                |
| C++                          | 3.4–4.0                | 8.4–12                   | 1.7–3.2                |

The better method puts groups of particles in larger balls, so a ray can skip many at once.
The order stays the same, so the picture does too.

Every answer was exactly the same as in JavaScript. Only C with `-ffp-contract=fast` was not: 38 rays
changed between hitting and missing a model.

## Whole scenes

All 12 ready-made scenes at 256 × 192, with only these functions replaced. No pixel changed.

| Change                                         | All scenes together | Best scene (Volcano Storm) |
| ---------------------------------------------- | ------------------- | -------------------------- |
| Better particle method, in JavaScript          | 1.18                | 1.64                       |
| Better particle method, in WebAssembly         | 1.18                | 1.59                       |
| Both functions in WebAssembly                  | 1.31                | 1.86                       |

The best scene for particles in WebAssembly was Wizard Ruins, with 1.67. The rest of the ray tracer was
still JavaScript, and each ray had to go back and forth. The whole ray tracer in Rust is
under [In the program](#in-the-program).

## In the program

The whole ray tracer is now in Rust in the workers. The same 12 scenes at 160 × 120 in Node, on one
core, the best of 3 runs. No pixel is different.

| Scene            | Times faster |
| ---------------- | ------------ |
| Wizard Ruins     | 3.27         |
| Volcano Storm    | 2.74         |
| Sunny Room       | 2.70         |
| Northern Lights  | 2.57         |
| Glass Island     | 2.51         |
| Neon Rain        | 2.40         |
| Night Office     | 1.99         |
| Chrome Ball      | 1.93         |
| Empty Scene      | 1.87         |
| Sunset Harbor    | 1.86         |
| Mars Launch      | 1.69         |
| Chrome Chess     | 1.49         |
| **All together** | **2.22**     |

With only `meshHit()` and `haze()` in Rust it was 1.34 all together.

### In browsers

The same scenes and size on Linux, on one core of another computer, the best of 3 runs. This was measured before the
JavaScript version was removed. No pixel is different in any of them.

| Scene            | Chrome 159 | Firefox 162 | WebKitGTK 2.54 |
| ---------------- | ---------- | ----------- | -------------- |
| Wizard Ruins     | 2.20       | 2.23        | 2.12           |
| Northern Lights  | 2.03       | 1.90        | 1.95           |
| Neon Rain        | 1.98       | 1.55        | 1.64           |
| Volcano Storm    | 1.86       | 1.77        | 1.62           |
| Sunny Room       | 1.58       | 1.26        | 1.40           |
| Glass Island     | 1.48       | 1.38        | 1.21           |
| Mars Launch      | 1.44       | 1.01        | 1.51           |
| Sunset Harbor    | 1.43       | 1.00        | 1.50           |
| Chrome Ball      | 1.42       | 1.23        | 1.21           |
| Night Office     | 1.32       | 1.27        | 1.08           |
| Chrome Chess     | 1.31       | 0.88        | 1.40           |
| Empty Scene      | 1.24       | 1.24        | 2.53           |
| **All together** | **1.68**   | **1.39**    | **1.64**       |

## On the page

Small pictures and normal maps, in Node on one core, the best of 3 runs. Every pixel is the same.

| Job                                              | JavaScript | Rust   | Times faster |
| ------------------------------------------------ | ---------- | ------ | ------------ |
| The buttons of all materials                     | 243 ms     | 164 ms | 1.48         |
| The buttons of all ready-made scenes             | 3306 ms    | 744 ms | 4.45         |
| A normal map, from 44,700 to 2,234 triangles      | 2405 ms    | 739 ms | 3.25         |

### Finding what a ray hits

With one ray for each scene, moving the scene to Rust takes longer than the ray. So this is not quicker, but
it is still well under one frame. The middle column is with the models there already.

| Job                                          | JavaScript | Rust   | Rust, the first time |
| -------------------------------------------- | ---------- | ------ | -------------------- |
| Mouse move over terrain and 30 rocks         | 0.2 ms     | 0.3 ms | 4.1 ms               |
| Mouse move over 2,000 copies                 | 0.3 ms     | 1.2 ms | 5.2 ms               |
| Mouse move over a model of 405,000 triangles | 0.2 ms     | 0.2 ms | 6.4 ms               |
| Placing 2,000 copies among 30 rocks          | 19 ms      | 22 ms  | 75 ms                |

### The coarse view

What is shown while something moves, if there is no graphics card: 213 × 160 with no reflections.

| Scene        | JavaScript | Rust   | Times faster |
| ------------ | ---------- | ------ | ------------ |
| Wizard Ruins | 494 ms     | 109 ms | 4.5          |
| Chrome Ball  | 52 ms      | 36 ms  | 1.4          |

## The calculations on the page

After the ray tracer, everything else that is slow was moved too. JavaScript and Rust did the same work on the same
computer. Higher is better in the last column.

| Job                                         | JavaScript | Rust    | Times faster |
| ------------------------------------------- | ---------- | ------- | ------------ |
| Another pose of a GLB model, 240,000 triangles | 311 ms  | 54 ms   | 5.7          |
| Scatter 400 copies on a hill                | 6.2 ms     | 1.3 ms  | 4.9          |
| Corners for cutting, 15,000 triangles       | 3.0 ms     | 0.6 ms  | 5.2          |
| 3D text                                     | 5.3 ms     | 1.4 ms  | 3.7          |
| All effects                                 | 86.8 ms    | 23.9 ms | 3.6          |
| Import OBJ, 80,000 triangles                | 116 ms     | 39 ms   | 3.0          |
| Import GLB, 240,000 triangles               | 1080 ms    | 411 ms  | 2.6          |
| A new person                                | 159.5 ms   | 64.5 ms | 2.5          |
| Put on a shirt                              | 106.8 ms   | 45.4 ms | 2.4          |
| Shapes, bent and twisted                    | 100.5 ms   | 52.9 ms | 1.9          |
| Paint that changes in a video, each frame   | 9.8 ms     | 4.4 ms  | 2.2          |
| Pack the paint after a stroke               | 2.1 ms     | 1.3 ms  | 1.7          |
| A simpler model                             | 4.0 ms     | 2.2 ms  | 1.8          |
| A new pose for a person                     | 12.7 ms    | 8.1 ms  | 1.6          |
| All kinds of terrain                        | 25.9 ms    | 21.6 ms | 1.2          |
| Import STL, 100,000 triangles               | 3.9 ms     | 3.4 ms  | 1.1          |
| Unpack paint                                | 1.1 ms     | 1.2 ms  | 0.9          |
| A model of 19,800 triangles made ready      | 19.1 ms    | 18.5 ms | 1.0          |
| A normal map                                | 457 ms     | 455 ms  | 1.0          |

The last two were mostly in Rust before, so there was little left to win.

### Making a scene ready

`comp()` prepares a scene before it is drawn. Here all effects, terrain and scatters in it are new.

| Scene            | JavaScript | Rust    | Times faster |
| ---------------- | ---------- | ------- | ------------ |
| Empty Scene      | 0.13 ms    | 0.02 ms | 8.2          |
| Glass Island     | 0.15 ms    | 0.03 ms | 4.4          |
| Night Office     | 0.15 ms    | 0.04 ms | 3.9          |
| Wizard Ruins     | 5.20 ms    | 1.72 ms | 3.0          |
| Sunny Room       | 0.19 ms    | 0.07 ms | 2.6          |
| Chrome Ball      | 0.21 ms    | 0.08 ms | 2.6          |
| Volcano Storm    | 2.24 ms    | 0.87 ms | 2.6          |
| Northern Lights  | 6.14 ms    | 2.40 ms | 2.6          |
| Mars Launch      | 0.83 ms    | 0.38 ms | 2.2          |
| Neon Rain        | 2.97 ms    | 1.45 ms | 2.0          |
| Sunset Harbor    | 0.85 ms    | 0.61 ms | 1.4          |
| Chrome Chess     | 0.22 ms    | 0.18 ms | 1.2          |
| **All together** | **19.3 ms** | **7.9 ms** | **2.5**  |

Part of the win in the small scenes is that the colors of the sky are now kept until the sky changes.

Later all of `comp()` moved to Rust, so a scene can be made ready without a page. That part was quick in JavaScript, and the
scene now has to go back and forth, so it takes a little longer when nothing in it is new: 0.13 ms instead of 0.08 ms with 60
shapes, 0.45 instead of 0.33 ms for Neon Rain, and 1.6 instead of 1.3 ms with 1,000 shapes. The shapes are sent as numbers. As
JSON it took 4.8 ms with 1,000 shapes. The numbers in the scene are the same as before, down to the last digits.

### Filters on the finished picture

The picture is 1920 × 1440. It is copied to Rust and back for each filter, which takes about 2 ms and is counted here.
Every pixel is the same as before.

| Filter                     | JavaScript | Rust    | Times faster |
| -------------------------- | ---------- | ------- | ------------ |
| Look: strong contrast      | 36.7 ms    | 4.9 ms  | 7.4          |
| Scan lines                 | 16.7 ms    | 4.0 ms  | 4.2          |
| Star glints                | 30.8 ms    | 8.5 ms  | 3.6          |
| Look: warm or cool         | 14.8 ms    | 4.9 ms  | 3.0          |
| Clear background           | 24.8 ms    | 8.9 ms  | 2.8          |
| Look: sepia                | 23.3 ms    | 8.7 ms  | 2.7          |
| Bloom                      | 85.7 ms    | 34.6 ms | 2.5          |
| Film grain                 | 22.7 ms    | 10.0 ms | 2.3          |
| Look: black and white      | 19.7 ms    | 8.8 ms  | 2.2          |
| Lens flare                 | 134.7 ms   | 65.9 ms | 2.0          |
| VHS tape                   | 65.2 ms    | 41.7 ms | 1.6          |
| 256 colors                 | 119.2 ms   | 79.8 ms | 1.5          |
| 16 colors                  | 63.9 ms    | 45.3 ms | 1.4          |

In the largest posters of the app, 13,504 × 10,128, it was timed once: a look takes half the time and VHS a quarter less.
Bloom takes the same time, and 256 colors about 10% longer (4.6 seconds instead of 4.2). The copy needs about 850 MB more
memory while the picture is finished.

One picture takes seconds to render, so this is hardly seen there. In a video it is saved for every frame.

### What it costs

| | Before | After |
| --- | --- | --- |
| `js/made/wasm.js` | 291 kB | 1,251 kB |
| The same, compressed with gzip | 116 kB | 470 kB |
| Opening the page in Firefox, from the same computer | 313 ms | 313 ms |

On a slow connection the first visit takes a little longer.

### How this part was measured

- Intel Core i5-12400F, Linux, Node 26.13, Rust 1.99, on one core
- Old and new took turns, with 4 runs each to warm up. The numbers are the middle of 15 runs, or 10 for GLB files and 11
  for opening the page
- The results are the same apart from rounding. In an OBJ file, a triangle with a color exactly between two parts can go
  to the other part

## How it was done

This is about the tests of the ray tracer, not the calculations on the page.


- One core, one version at a time. The functions: the middle of 7 runs after 2 to warm up. Whole
  scenes: the middle of 3 runs after 1
- Windows 11, Node 24.22, Rust 1.99, GCC 16.2. Compiled with `-O3`, and `-ffp-contract=off` for C and
  C++. The table shows builds for any 64-bit Intel or AMD processor
- Node has the same engine as Chrome. Firefox and the Linux program have others, so they will differ
- The table under "In the program" is from the finished code. The other tables are from tests before it
- Differences below about 15% in whole scenes can be chance
