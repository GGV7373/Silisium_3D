# Silisium 3D

A small 3D editor and ray tracer that runs in your browser and makes pictures
that look like computer graphics from the late 80s and early 90s: chrome
spheres, checkerboard floors, marble columns, big planets and sunsets.

"Silisium" is Norwegian for silicon.

![A chrome sphere, marble columns and a large planet at sunset](docs/render.png)

This picture is the ready-made scene **Chrome Ball**. To make it yourself, open
**File**, choose **Chrome Ball**, press **Render** and then **Start render**.

## Start

Open <https://ggv7373.github.io/Silisium_3D/>, press **Try demo**, or download the project and
open `index.html` in a browser. That is the home page, and `demo.html` is the 3D editor. There is nothing to install or build.

**On Windows** you can install it as a program of its own. Download
[silisium-3d-setup.exe](https://github.com/ggv7373/Silisium_3D/releases/latest/download/silisium-3d-setup.exe) and open it.
The file is not signed, so Windows may say that it protected your PC. Press **More info** and **Run anyway** if you
downloaded it from here.

**On Linux** you can install it as a program of its own, without a browser. Download
[silisium-3d.flatpak](https://github.com/ggv7373/Silisium_3D/releases/latest/download/silisium-3d.flatpak)
and open it in your software center, or run this in the folder where it is:

```
flatpak install silisium-3d.flatpak
```

Flatpak fetches the rest it needs by itself. Then open **Silisium 3D** from the app menu.
If Flatpak is missing, see [how to set it up](https://flatpak.org/setup/).

**To update**, press **Save scene** in the old version, close it, and install the new file the same way. It replaces the old
one. From version 1.2 the program tells you when there is a new version: it asks GitHub for the newest number when it starts.
From version 1.3.1 you only press **Update now** there, or **Look for a new version** under **File**.

**From version 1.3.3 on Linux**, your software center, such as Discover, finds new versions by itself. If you have an older
version, remove it once and install the new file, and keep the data when you are asked. Your scenes stay.

**Without Flatpak** you can build it from the project folder. Download the project, open a terminal in its
folder and run:

```
./silisium.sh --install
```

Then open **Silisium 3D** from the app menu, or run `./silisium.sh`. The first start takes a few minutes, since it
builds the program. That needs [Rust](https://rustup.rs) and WebKitGTK 4.1, and `gst-plugins-good` to make
videos. On Arch Linux:

```
sudo pacman -S --needed rust base-devel webkit2gtk-4.1 gst-plugins-good
```

Without them it opens in Firefox, Chrome or Chromium instead, and `./silisium.sh --browser` always
does. The program and each browser keep their own scenes, so use **Save scene** to bring them over. **Version 1.0 of
the program does too: save your scene there before you install a newer one.**

The website is the small version, with a part of the worlds, scenes, objects, effects, materials and render settings, and room
for 60 shapes. It opens and renders every scene. The program has everything below under
[What it can do](#what-it-can-do), room for 1,000 shapes, and also:

- **Projects**: a folder with your scenes and models, chosen when the program starts
- **Modeling**: edit the points, edges and faces of any shape. Extrude, inset, bevel, cut with a knife, mirror, round and
  sculpt with a brush, and give each face its own surface
- **Save as GLB or OBJ**, to use what you make in other programs
- **Paint** on shapes and models with a brush, and let colors change in a video
- **My models**: upload GLB, OBJ and STL files or save what you make, and use it again in every scene
- **Videos**, and **Animate** with a timeline: move shapes and the camera, and the program fills in what is between
- **Save scene** saves over the same file, and the **File** tab has your recent files. Ctrl+S works too
- Open a scene ending in `.silisium.json` by double-clicking it, or a GLB or STL model
- Models up to 5,000,000 triangles and 1 GB, and pictures up to 13,504 pixels
- Pictures and videos from the terminal, without a window. It still needs a desktop to be running:

```
flatpak run --filesystem=home io.github.ggv7373.silisium3d --render scene.json picture.png
flatpak run --filesystem=home io.github.ggv7373.silisium3d --draft scene.json picture.png   # small and quick, to see if it is right
flatpak run --filesystem=home io.github.ggv7373.silisium3d --sheet scene.json sheet.png     # 12 small pictures of its animation
flatpak run --filesystem=home io.github.ggv7373.silisium3d --check scene.json               # tells what is wrong in it
```

Without the app, `node tools/render.js scene.json picture.png` makes the picture through Firefox or Chrome, without a window or
a desktop. It can have `--draft` and `--sheet` too, and it needs [Node.js](https://nodejs.org) and a copy of this project.

A short tutorial shows you each step the first time. Press **Help** to start it
again or to see the keyboard shortcuts.

![The editor with top, side, front and 3D views](docs/editor.png)

## How fast it is

All the heavy work is written in Rust, which runs in the browser as WebAssembly. It used to be JavaScript, and this is
how much faster it got, with the same pictures:

| Job                                   | Times faster |
| ------------------------------------- | ------------ |
| Another pose of an imported model     | 5.7          |
| Scattering 400 copies on a hill       | 4.9          |
| 3D text                               | 3.7          |
| Smoke, fire and the other effects     | 3.6          |
| Importing a large GLB model           | 2.6          |
| Bloom around bright things            | 2.5          |
| Making a new person                   | 2.5          |
| Making a whole scene ready            | 2.5          |
| Ray tracing in Chrome                 | 1.7          |
| Ray tracing in Firefox                | 1.4          |

A few small jobs are about as quick as before, and only reducing the colors of a huge poster got slower, by about 10%.
The price is a larger download, 470 kB instead of 116 kB for the Rust code. All numbers, and how they were measured, are in the [speed test](docs/speed-test.md).

## Documentation

You can read it all [on the website](https://ggv7373.github.io/Silisium_3D/docs.html), or here:

- [Tutorial](docs/tutorial.md): build your first scene in seven steps, with pictures. Start here
- [Animation](docs/animate.md): make your first video in the app, with pictures
- [People](docs/people.md): dress somebody, pose them and make them walk, in the app
- [Modeling](docs/modeling.md): make your own model from a box and a ball, in the app, with pictures
- [User guide](docs/guide.md): everything you can do, from your first picture to shortcuts, exact control and
  fixes for common problems
- [Make clothes](docs/clothes.md) for the people in the app
- [Speed test](docs/speed-test.md): JavaScript against Rust
- [Developer guide](docs/developers.md): add your own materials, objects and effects,
  how the code works, and the scene file format

## What it can do

This is the whole program. The website has less.

- Shapes, ready-made objects such as columns and temples, and your own 3D
  models
- Top, side, front and 3D views, with snapping, aiming, grouping and undo
- **People** you can edit in a tab of their own: age, body, face, hair, clothes and pose
- **Layers** to sort a crowded scene, with hiding and locking while you work. Hidden things come back in the render
- **Terrain**: hills, mountains, dunes, islands and canyons, with automatic grass, rock and snow. Raise and lower it with the mouse
- **Scatter** thousands of trees or rocks as one object. They follow the terrain, and you can paint where they grow
- **Melt together** simple shapes, so they flow softly over in each other
- **Normal maps**: a simplified model keeps its details in the light
- **Bend** and **Twist** for shapes and small models
- A camera you can walk, fly and turn, and arrows for moving shapes in 3D
- A **Small world** of houses, trees, mountains, a volcano and more
- Particle **Effects** such as smoke, fire, a water splash, fireworks, a portal, a force field, northern lights, a magic circle, lightning and snow,
  which also show up in mirrors
- Chrome, brushed steel, glass, crystal, marble, water, ice, glowing fire and lava and other materials, or
  your own images. Save the ones you make under **My materials**
- **Cloth**: cotton, denim, knitted wool and silk, with soft folds
- **Logos and marks** of your own on top of any surface, on the side you choose
- **Bumps**: scratches, bark, scales and folds on any shape
- **Background blur** like a real camera, focused where you choose
- Lamps: any shape or effect can light up what is around it, smoke too, with the **Light** slider
- **Bloom**, a soft halo around bright and glowing things, one of the choices you get
  when you press **Render**
- **Lens flare** from the sun and lamps, and **star glints** on chrome
- **Bullet holes** where you click, and **Neon flicker** for signs that look half broken
- **Looks** for the whole picture: black and white, sepia, warm, cool and strong contrast
- **Retro filters** for the finished picture: scan lines, film grain and VHS tape
- **Saved cameras**, so you can switch between several shots of one scene
- **Animations**: every shape and the camera have keys of their own on the timeline, and a video can have motion blur if you like
- **Haze** in the World tab makes far shapes fade like the floor does, as much as you like
- Ready-made worlds, with adjustable sky, planet, sun, floor and camera
- Ray-traced shadows with sharp or soft edges, reflections and refraction, drawn on all processor cores
- PNG or JPEG images up to 13,504 pixels wide, in 256 colors down to 4 or in full
  color, drawn sharp or with chunky pixels
- Scenes are remembered in the browser, can be saved as files and can be added to each
  other

## Files you can import

Drag a file onto the picture, or press **Own file**.

| File           | What you get                                                    |
| -------------- | --------------------------------------------------------------- |
| `.glb`         | A 3D model with its textures, colors and glow, in the pose you choose |
| `.obj`         | A 3D model. Add its `.mtl` and image files at the same time to get colors and textures |
| `.stl`         | A 3D model in marble; choose another material under **Texture** |
| Images         | A texture on the shape you drop it on, or a standing picture    |
| `.json`        | A scene saved from Silisium 3D                                  |

Models can have up to 1,000,000 triangles and be up to 200 MB on the website, and more in the program.

A GLB or OBJ model with colors is split into parts, one for each texture and main color, usually 16 at most. To change one
color, select the model, press its part under **Parts** and pick a new color under
**Texture**. If a GLB model has animations, you choose a pose from them; they are not
played. Export GLB files without Draco or Meshopt compression.

## How the code is organized

There is no framework, and nothing to build unless you change the Rust code in `rust/`. `index.html` is the home page, and `docs.html` shows the files in `docs/`. `demo.html` is the editor: it loads the files in `js/` in
order, and they share one scope, so the page also works when opened as a file.
Each file name says what it does. The people, objects and scenes are files in [models/](models), and you can add your own.

Texture patterns, bumps, floor types, copies, normal maps, lamps and particles exist twice: in `rust/src/` for the final
image and in `js/draw/webgl.js` for the preview. If you change one, change the other.

The [developer guide](docs/developers.md) explains the rest.

## Publishing

Every push to `main` runs the tests and publishes the site to GitHub Pages, using
[.github/workflows/pages.yml](.github/workflows/pages.yml). In a new copy of the
project, first choose **GitHub Actions** as the source under **Settings > Pages**.

## Browser support

Tested in Firefox and Chrome. It should work in any modern browser with WebAssembly. The smooth
live preview needs WebGL2. Without it, the preview is slower and coarser.

## License

[MIT](LICENSE)
