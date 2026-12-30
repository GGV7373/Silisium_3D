# Speed test: JavaScript, Rust, C and C++

Measured on 30 December 2026, before deciding whether to move the ray tracer to another language.
The job is in [TODO.md](../TODO.md).

**In short:** C, C++ and Rust are about equally fast, and all clearly faster than JavaScript. Rust is
the choice, since it has strict types, finds memory mistakes and also runs on the website.

## The two slowest functions

`haze()` draws particles and `meshHit()` finds where a ray hits a 3D model. In the slow scenes they
take up to half of the time each. All versions got the same rays, taken from Wizard Ruins, Northern
Lights, Chrome Chess and Mars Launch. The numbers say how many times faster than today's JavaScript.

| Version                      | Particles, same method | Particles, better method | 3D models, same method |
| ---------------------------- | ---------------------- | ------------------------ | ---------------------- |
| JavaScript                   | 1 (today)              | 2.1–3.0                  | 1 (today)              |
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

## How it was done

- One core, one version at a time. The functions: the middle of 7 runs after 2 to warm up. Whole
  scenes: the middle of 3 runs after 1
- Windows 11, Node 24.22, Rust 1.99, GCC 16.2. Compiled with `-O3`, and `-ffp-contract=off` for C and
  C++. The table shows builds for any 64-bit Intel or AMD processor
- Node has the same engine as Chrome. Firefox and the Linux program have others, so they will differ
- The table under "In the program" is from the finished code. The other tables are from tests before it
- Differences below about 15% in whole scenes can be chance
