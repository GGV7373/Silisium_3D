# To do

⭐ = most important. The size of each job is in brackets.

## Rust

Strict types, fewer mistakes and more speed. What goes where and in which order is in
[the plan](docs/rust.md), and the numbers are in the [speed test](docs/speed-test.md).

- [ ] **The rest of `comp()` in Rust**, which rendering without a desktop needs. The slow parts are there already (medium)

## The program

- [ ] ⭐ **Windows**: GitHub builds and tests it. Someone must try it on a real computer (small)
- [ ] **A queue of renders**, MP4 and single pictures (large)
- [ ] **Render from the terminal without a desktop**, when all of `comp()` is in Rust (large)

## Tests

- [ ] **`browser.test.js` on Windows**: it does not find the browser by itself, cannot close it, and two checks of the smoke fail (small)

## Add for the app only

- [ ] **Add a 3d modeler in the app**, for making models from scratch, and for cutting, melting and simplifying (large)
- [ ] **Add clothes simple physics** to the app, for making clothes move realistically (large)
- [ ] **Make a better renderer that is faster and has more settings** (large) 

## Mabye later, if there is time
- [ ] **Let an AI help with more**: models, textures and animations. It can make scenes already, see [the guide](docs/ai.md) (large)
- [ ] **Make use of folders and projects** in the app, for organizing models, textures, animations and scenes that you make you self (medium)