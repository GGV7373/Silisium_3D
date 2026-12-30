# To do

⭐ = most important. The size of each job is in brackets.

## Rust

Strict types, fewer mistakes and more speed. The numbers are in the [speed test](docs/speed-test.md).

- [ ] ⭐ **Better particle method**: skip groups of particles at once, in `haze()`. About 1.2 times faster over all, and it moves on to Rust later (small)
- [ ] ⭐ **Ray tracer in Rust**: everything in `workerCode()`, as WebAssembly for the website and the Linux program. It must draw the same pixels as today, so `workers.test.js` compares the two (large)
- [ ] **Building it**: `pages.yml` and `flatpak.yml` have to make the WebAssembly file, and it must still work when `index.html` is opened from a folder (medium)
- [ ] **Measure again**: whole scenes in Chrome, Firefox and the Linux program, before the JavaScript version is removed (small)


