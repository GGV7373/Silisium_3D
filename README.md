# Silisium 3D

A small 3D editor and ray tracer that runs in your browser and makes pictures
that look like computer graphics from the late 80s and early 90s: chrome
spheres, checkerboard floors, marble columns, big planets and sunsets.

"Silisium" is Norwegian for silicon.

![A chrome sphere, marble columns and a large planet at sunset](docs/render.png)

This picture is the ready-made scene **Chrome Ball**. To make it yourself, open
**File**, choose **Chrome Ball** and press **Render**. Then move things around and
make it your own.

## Start

Download or clone the project and open `index.html` in a browser. There is
nothing to install or build.

1. Press a shape or object under the picture to add it.
2. Drag it to move it. Drag the yellow squares to resize it.
3. Pick a surface under **Texture** and a world under **World**.
4. Press **Render**, then **Save image**.

Press **Help** in the program for all the keyboard shortcuts.

![The editor with top, side, front and 3D views](docs/editor.png)

## What it can do

- Shapes, ready-made objects such as columns and temples, and your own OBJ and
  STL models (up to 80,000 triangles)
- Top, side, front and 3D views, with snapping, grouping and undo
- Chrome, glass, marble, wood and other materials, or your own images
- Ready-made worlds, with adjustable sky, planet, sun, floor and camera
- Ray-traced shadows, reflections and refraction
- PNG images in 256, 64 or 16 dithered colors, or in full color
- Scenes are remembered in the browser and can be saved as files

Under **File**, _Detail_ sets how the picture is drawn. _Sharp_ calculates every
pixel. _Chunky pixels_ draws 2 × 2 blocks and looks older.

## Add your own

Each of these gets its own button when you reload the page.

### A world

Add an entry to `WORLDS` in [js/worlds.js](js/worlds.js). Settings you leave out
use the standard value. All the settings are explained in `W0` in the same file.

```js
"Pink Sea": { sky: "sunset", floor: "water", fa: "#d070a0", fb: "#402050", planet: 0.3 },
```

For new sky colors, add an entry to `SKIES` in the same file and use its key as
`sky`.

### An object

Add an entry to `PARTS` in [js/objects.js](js/objects.js). An object is built from
basic shapes. `at` is sideways, height of the underside above the floor, and
depth. `size` is width, height and length.

```js
Table: {
  icon: '<path d="M3 9h22v3H3zM6 12v12M22 12v12"/>',
  mat: "Wood",
  pieces: [
    { type: "box", at: [0, 1.2, 0], size: [2.4, 0.15, 1.4] },
    { type: "cyl", at: [0, 0, 0], size: [0.3, 1.2, 0.3], mat: "Chrome" },
  ],
},
```

The shape types are `sphere`, `box`, `cyl`, `cone`, `pyr`, `octa` and `torus`.
Pieces can also have `turn`, `tilt` and `roll` in degrees.

### A material or scene

Add a line to `MATS` in [js/objects.js](js/objects.js), or an entry to `DEMO` in
[js/scenes.js](js/scenes.js).

### Check your changes

With [Node.js](https://nodejs.org) installed, this finds misspelled names, bad
colors and missing values:

```sh
node tests/data.test.js
```

## How the code is organized

There is no framework and no build step. The scripts are loaded in order by
`index.html` and share one scope, so the page also works when opened as a file.

| File              | Contents                                 |
| ----------------- | ---------------------------------------- |
| `js/utils.js`     | Math helpers and noise                   |
| `js/worlds.js`    | Skies, floors and worlds                 |
| `js/objects.js`   | Shapes, materials and ready-made objects |
| `js/scenes.js`    | Ready-made scenes and image sizes        |
| `js/mesh.js`      | OBJ and STL models                       |
| `js/raytracer.js` | Ray tracer, textures and camera          |
| `js/webgl.js`     | Live preview on the graphics card        |
| `js/viewport.js`  | The four views and wireframe             |
| `js/render.js`    | Final render and color reduction         |
| `js/history.js`   | Undo, autosave and selection             |
| `js/panel.js`     | Side panel                               |
| `js/toolbar.js`   | Buttons                                  |
| `js/files.js`     | Opening and saving files                 |
| `js/input.js`     | Mouse, touch and keyboard                |
| `js/main.js`      | Startup                                  |

Texture patterns and floor types exist twice: in `js/raytracer.js` for the final
image and in `js/webgl.js` for the preview. If you change one, change the other.

## Browser support

Tested in Chrome at desktop and phone sizes. Not yet tested on a real iPhone.
The live preview uses WebGL2. Without it, the program shows a slower, coarser
preview.

The page loads two fonts from Google Fonts. Without a connection it uses the
system font.

## License

[MIT](LICENSE)
