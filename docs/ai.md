# How to make a scene for Silisium 3D

These are instructions for an AI. You make a scene for Silisium 3D, a ray tracer that makes pictures in the style of 1990. This page has everything you need.

- Make **a file that the user can download**, with a name like `lighthouse.silisium.json`. If you cannot make files, write all of it in
  one code block, and tell the user to save it with that name.
- The file is one complete JSON object. No comments, no trailing commas, and nothing left out with "...".
- You cannot render it, so do not try, and do not make a picture or a web page instead. Tell the user to press **File** and **Open scene** in Silisium 3D, and
  then **Render**.
- If the user sends you a message about something that is missing, correct it and make the whole file again.
- If the user wants only a model, a texture or an animation, make a small scene that shows it well: a simple world, a light floor and a camera close to it.

## A complete scene

```json
{
  "silisium": 1,
  "S": {
    "name": "Picnic by the pines",
    "w": "Meadow",
    "cam": { "yaw": 15, "pitch": 8, "dist": 6, "t": [0, 1.2, 0] },
    "o": [
      { "type": "cyl", "p": [0, 0.75, 0], "s": [1, 0.05, 1], "mat": "Wood" },
      { "type": "cyl", "p": [0, 0.35, 0], "s": [0.12, 0.35, 0.12], "mat": "Wood" },
      { "type": "sphere", "p": [0.3, 0.95, 0], "s": [0.15, 0.15, 0.15], "mat": { "a": "#d02020", "gloss": 0.8 } },
      { "add": "Woman", "p": [-1.7, 0, 0], "ry": -90, "pose": "Wave", "who": { "top": "tee", "low": "skirt", "shoe": "shoes" } },
      { "add": "Pine", "p": [-3, 0, 4], "size": 1.8 },
      { "add": "Pine", "p": [3.5, 0, 5], "size": 2.2, "ry": 40 },
      { "type": "fx", "fx": "fireflies", "p": [0, 1.5, 1] }
    ]
  }
}
```

## Space

- `x` goes to the right, `y` up and `z` away from the camera. The floor is at `y` = 0. One unit is about a meter.
- `p` is the **center** of a shape, `[x, y, z]`.
- `s` is **half** the width, height and length. A box that is 2 wide, 1 high and 4 long has `"s": [1, 0.5, 2]`.
- A shape stands on the floor when the `y` of `p` is the same as the `y` of `s`. To put it on something, add the height of that.
- `ry` turns it, `rx` tilts it and `rz` rolls it, in degrees.

## Camera

`cam` looks at the point `t` from `dist` away. With `yaw` 0 it stands in front, where `z` is negative. A higher `yaw` moves it to
the left, and a higher `pitch` moves it up. Good values are `pitch` 3 to 20, and `dist` a bit more than the height of what should
fill the picture. The picture is a third wider than it is high. If you leave out `cam`, everything is in the picture.

- `lens`: 0 to 1, how blurry the background is. 0 is sharp.
- `focus`: the distance to what is sharp. 0 is `t`.

## World

`w` is a name: `Sunset`, `Tropical Sea`, `Night Grid`, `Green Moon`, `Marble Hall`, `Mars`, `Arctic`, `Lagoon`, `Desert`, `Meadow`,
`Winter Night`, `Neon Street` or `Studio`. To change some of it, use `{ "use": "Meadow", "clouds": 0.2 }` with any of these:

| Field                 | Meaning                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `sky`                 | `sunset`, `night`, `day`, `alien`, `studio`, `mars` or `arctic`                 |
| `floor`               | `check`, `water`, `marble`, `grid`, `plain`, `sand`, `grass`, `snow`, `street`, `clear` (clear water) or `none` |
| `fa`, `fb`            | The two colors of the floor                                                    |
| `frefl`               | How much the floor reflects, 0 to 1                                            |
| `clouds`, `mount`     | Clouds 0 to 1, and height of the mountains far away 0 to 1.5                   |
| `stars`               | `true` or `false`                                                              |
| `planet`, `pcol`      | Size of a planet in the sky 0 to 0.6, where 0 is none, and its color           |
| `saz`, `salt`         | Direction of the sun, -180 to 180, and its height, 3 to 88                     |
| `soft`, `rays`        | Soft shadows and rays from the sun, 0 to 1                                     |
| `haze`                | How fast things fade far away, 0 to 3                                          |

## Shapes

| `type`   | Shape                                                                                       |
| -------- | ------------------------------------------------------------------------------------------- |
| `sphere` | Ball, or an egg if the sizes in `s` differ                                                   |
| `box`    | Box                                                                                         |
| `rbox`   | Box with round edges. `edge` is how round, 0.02 to 1                                        |
| `cyl`    | Cylinder that stands up                                                                     |
| `cone`   | Cone with the tip up                                                                        |
| `pyr`    | Pyramid with four sides                                                                     |
| `octa`   | Diamond                                                                                     |
| `torus`  | Ring that lies down, such as `"s": [1, 0.2, 1]`. With `"rx": 90` it stands up and faces the camera |
| `tube`   | Pipe that stands up. `edge` is how thick the wall is, 0.02 to 1                             |
| `dome`   | Half ball with the flat side down                                                           |
| `turn`   | A shape made on a lathe, such as a vase. See below                                          |
| `land`   | Terrain. See below                                                                          |

Every shape can also have `twist` and `curve`, which twist and bend it in degrees.

```json
{ "silisium": 1, "S": { "name": "Vase in the mountains", "w": "Arctic", "cam": { "yaw": 5, "pitch": 6, "dist": 4, "t": [0, 1.2, 0] }, "o": [
  { "type": "turn", "p": [0, 1, 0], "s": [0.6, 1, 0.6], "mat": "Copper",
    "turn": { "smooth": true, "p": [[0, -1], [0.5, -1], [1, -0.2], [0.4, 0.6], [0.6, 1]] } },
  { "type": "land", "p": [0, 2, 25], "s": [20, 2, 10], "land": { "k": "mountains", "v": 3, "n": 4, "r": 0.5 },
    "mat": { "tex": "ground", "a": "#55803f", "b": "#77706c", "c": "#f7faff", "rock": 0.32, "snow": 0.6 } }
] } }
```

- In `turn`, `p` has up to 24 points from the bottom to the top: `[distance from the middle 0 to 1, height -1 to 1]`.
- In `land`, `k` is `hills`, `mountains`, `dunes`, `island`, `canyon` or `flat`. `v` is a number that gives another variation, `n` the number of
  hills, 0.5 to 12, and `r` how rough it is, 0 to 1. The colors in `mat` are `a` low down, `b` on slopes and `c` on the tops.
  You cannot know how high the ground is at one point, so put things a little down in it instead of above it.

## Materials

`mat` is a name: `Chrome`, `Gold`, `Copper`, `Brushed steel`, `Glass`, `Crystal`, `Marble`, `Black marble`, `Wood`, `Granite`, `Plastic`,
`Checker`, `Stripes`, `Clouds`, `Water`, `Fire`, `Lava`, `Ice`, `Neon`, `Bark`, `Scales`, `Brick`, `Tiles`, `Rusty metal`, `Carbon`,
`Circuit board`, `Cotton`, `Denim`, `Knitted wool`, `Silk` or `Leaves`. To change some of it, use `{ "use": "Neon", "a": "#30ff80" }`. For your
own, leave out `use`:

| Field           | Meaning                                                                                 |
| --------------- | --------------------------------------------------------------------------------------- |
| `a`, `b`        | The color, and the second color of a pattern. Always `#rrggbb`                          |
| `tex`           | The pattern: `plain`, `marble`, `wood`, `check`, `stripes`, `fade`, `brick`, `tiles`, `rust`, `carbon`, `circuit`, `weave`, `denim`, `knit`, `granite`, `clouds`, `water`, `fire` or `lava` |
| `k`             | How small the pattern is, 0.05 to 20, where 1 is normal                                 |
| `refl`          | Reflection, 0 to 1. A mirror is 0.9                                                     |
| `gloss`         | Shine, 0 to 2                                                                           |
| `glass`         | How much you see through it, 0 to 1                                                     |
| `glow`          | How much it glows, 0 to 1. It does not light up other things, see `light`               |
| `blur`          | Blurry reflections, 0 to 1                                                              |
| `bump`, `rise`  | `none`, `scratches`, `bark`, `scales` or `folds`, and how high it is, 0 to 1            |

### Textures you draw

Draw your own texture as SVG, in `svg`. It is made into a picture of 256 × 256 pixels.

```json
{ "silisium": 1, "S": { "name": "Signs", "w": "Studio", "cam": { "yaw": 15, "pitch": 8, "dist": 5, "t": [0, 1, 0] }, "o": [
  { "type": "box", "p": [-1.1, 1, 0], "s": [0.9, 0.9, 0.9], "mat": { "gloss": 0.3,
    "svg": "<svg viewBox='0 0 256 256'><rect width='256' height='256' fill='#b5854a'/><path d='M0 0L256 256M256 0L0 256' stroke='#7a5228' stroke-width='22'/><rect x='10' y='10' width='236' height='236' fill='none' stroke='#8d6233' stroke-width='20'/></svg>" } },
  { "type": "sphere", "p": [1.1, 0.9, 0], "s": [0.9, 0.9, 0.9], "mat": { "use": "Plastic", "a": "#2050c0",
    "logo": { "on": "front", "size": 0.8, "svg": "<svg viewBox='0 0 100 100'><path d='M50 5L61 38H96L68 59L79 92L50 72L21 92L32 59L4 38H39Z' fill='#ffd030'/></svg>" } } }
] } }
```

- `svg` in `mat` covers the whole shape. Each side of a box gets all of the picture. On a ball and a cylinder it goes once around, with the left
  and right edges meeting behind, so let them fit together. A model gets it from the side each face looks. `k` 2 repeats it twice.
- `svg` in `logo` is one picture on top of the material, and where you draw nothing the material shows. `on` is the side: `front`, `back`, `left`, `right`,
  `top` or `bottom`. `size` is 0.05 to 3, where 1 fills the side, `x` and `y` move it, -1 to 1, and `turn` is in degrees.
- Use `'` and not `"` inside the SVG, and write it on one line. Use shapes, paths, gradients, patterns and text, but no links to other files and no HTML.

## Lamps

Any shape can be a lamp: give it `"light"` from 0 to 16, where 1.5 is a normal lamp, and a `mat` with `glow` 1. `lc` is the color of the
light and `reach` how far it shines, 1 to 200. Use 8 lamps at most. The sky gives light too, also at night.

## Ready objects

`{ "add": "House", "p": [2, 0, 5], "size": 2, "ry": 30 }`. Here `p` is the middle of the **underside**, so `y` is 0 on the floor.
`size` is 1 if you leave it out. They have their own materials.

- Large: `Column` (4.6 high), `Portal` (4.7), `Room` (8.4 wide, 7 long and 4 high, open towards the camera), `Temple` (4.5), `Stairs` (1.5), `Podium` (0.7), `Obelisk` (4.5)
- Small, like toys. Use `size` 2 to 5 beside people: `House` (2 high), `Pine` (2.1), `Palm` (2.8), `Cactus` (1.8), `Mushroom` (1.2), `Mountain` (2.7),
  `Volcano` (3.8), `Campfire` (1.4), `Lighthouse` (3.1), `Windmill` (2.8), `Sailboat` (2.4), `Crystals` (1.8), `Waterfall` (2.5)
- In the air: `Cloud` (floats 2.5 above `p`), `Floating shapes` (8 wide)

## Models of your own

Use shapes first, since they are smooth and hard to get wrong. Most things are best as some shapes in a group. Make a `model` for what
shapes cannot be: a hull, a wing, a car body, a roof, a leaf.

```json
{ "silisium": 1, "S": { "name": "Boat", "w": "Lagoon", "cam": { "yaw": 35, "pitch": 14, "dist": 7, "t": [0, 0.7, 0] }, "o": [
  { "group": "Boat", "p": [0, -0.1, 0], "ry": 20, "of": [
    { "type": "model", "n": "Hull", "mat": "Wood", "round": 1,
      "points": [[-0.6, 0.7, -1.4], [0.6, 0.7, -1.4], [0.7, 0.7, 0.6], [0, 0.9, 2], [-0.7, 0.7, 0.6], [-0.4, 0, -1.2], [0.4, 0, -1.2], [0.4, 0, 0.5], [0, 0.1, 1.5], [-0.4, 0, 0.5]],
      "faces": [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [0, 1, 6, 5], [1, 2, 7, 6], [2, 3, 8, 7], [3, 4, 9, 8], [4, 0, 5, 9]] },
    { "type": "cyl", "p": [0, 1.7, 0.2], "s": [0.05, 1.2, 0.05], "mat": "Wood" },
    { "type": "model", "n": "Sail", "mat": { "a": "#f4ead8" }, "p": [0, 0, 0.1],
      "points": [[0, 1, 0], [0, 2.8, 0], [0, 1, -1.3], [0.06, 1, 0], [0.06, 2.8, 0], [0.06, 1, -1.3]],
      "faces": [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]] }
  ] }
] } }
```

- `points` are `[x, y, z]` in meters from `p`, so a model whose lowest `y` is 0 stands on the floor when the `y` of `p` is 0. It has no `s`, but it can have `size`.
- `faces` are the corners of each face, as numbers in `points`, where the first is 0. A face has 3 or more corners, in order around it, and is best with 4. Which
  way around does not matter.
- Faces that meet must use the same points, and a solid thing must be closed on all sides, or you see into it. Give thin things, such as sails, some thickness.
- `round` is how many times it is made softer, 0 to 4. With 0 the edges stay as they are. With 2, a box becomes almost a ball, so a few
  points are enough for something soft. It also gets a little smaller.
- A model has one material. Use one model for each color.

`group` keeps shapes together: `of` is a list of anything here, also people and other groups, placed around `[0, 0, 0]`. Then the whole group has `p`, `size`, `ry`, `rx` and `rz`, like a
ready object, and can move as one.

## People

`"add"` can be `Man`, `Woman`, `Young man`, `Young woman`, `Old man`, `Old woman`, `Boy` or `Girl`. They face the camera, and `p` is the floor under
them. `"ry": 90` makes them look to the left in the picture, -90 to the right, and 180 away. `pose` is `Stand`, `Walk, left foot`,
`Walk, right foot`, `Run`, `Sit`, `Kneel`, `Wave`, `Point ahead`, `Cheer` or `Arms out`. In `who` you choose what differs:

| Field                             | Values                                                          |
| --------------------------------- | --------------------------------------------------------------- |
| `age`                             | 3 to 100                                                        |
| `tall`, `wide`                    | 0.8 to 1.2, and 0.7 to 1.6                                      |
| `hair`                            | `short`, `long`, `bun`, `tail`, `curly`, `thin` or `none`       |
| `top`                             | `none`, `tank`, `tee` or `long`                                 |
| `low`                             | `none`, `long`, `shorts`, `skirt` or `gown`                     |
| `shoe`                            | `none` or `shoes`                                               |
| `face`                            | `none`, `beard`, `glasses` or `both`                            |
| `skin`, `hairC`, `eyeC`           | Colors of skin, hair and eyes                                   |
| `topC`, `lowC`, `shoeC`           | Colors of the clothes                                           |

Give everybody `top`, `low` and `shoe`, or they stand in underwear.

## Animations

Give `move` to a shape, a model, a group, a ready object or a person. It is a list of steps, and `sec` is the second it gets there:

```json
{ "silisium": 1, "S": { "name": "Cart on the road", "w": "Meadow", "long": 8,
  "film": [{ "sec": 0, "yaw": 20, "pitch": 8, "dist": 9, "t": [0, 1, 0] }, { "sec": 8, "yaw": -20, "dist": 7 }], "o": [
  { "group": "Cart", "p": [-4, 0, 0], "ry": 90, "move": [{ "sec": 1 }, { "sec": 6, "p": [4, 0, 0] }], "of": [
    { "type": "rbox", "p": [0, 0.8, 0], "s": [0.6, 0.25, 1.2], "edge": 0.3, "mat": "Wood" },
    { "type": "cyl", "p": [-0.7, 0.45, -0.7], "s": [0.45, 0.1, 0.45], "rz": 90, "mat": "Checker", "move": [{ "sec": 1 }, { "sec": 6, "rx": 1019 }] },
    { "type": "cyl", "p": [0.7, 0.45, -0.7], "s": [0.45, 0.1, 0.45], "rz": 90, "mat": "Checker", "move": [{ "sec": 1 }, { "sec": 6, "rx": 1019 }] },
    { "type": "cyl", "p": [-0.7, 0.45, 0.7], "s": [0.45, 0.1, 0.45], "rz": 90, "mat": "Checker", "move": [{ "sec": 1 }, { "sec": 6, "rx": 1019 }] },
    { "type": "cyl", "p": [0.7, 0.45, 0.7], "s": [0.45, 0.1, 0.45], "rz": 90, "mat": "Checker", "move": [{ "sec": 1 }, { "sec": 6, "rx": 1019 }] }
  ] },
  { "add": "Man", "p": [3, 0, 3], "ry": 90, "act": "walk", "who": { "top": "long", "low": "long", "shoe": "shoes" } },
  { "type": "sphere", "p": [0, 3, 2], "s": [0.3, 0.3, 0.3], "mat": { "a": "#ff3020", "glow": 1 }, "move": [{ "sec": 4, "a": "#30ff60" }, { "sec": 8, "a": "#ff3020" }] }
] } }
```

- It starts at second 0 where the shape is. A step can have `p`, `rx`, `ry` and `rz`, and what you leave out stays as in the step before. To let something
  wait, give a step with only `sec`. Everything starts and stops softly.
- Turns can be more than 360. `rz` is done first, then `rx` and then `ry`, whichever order you write them in.
- **Wheels**: build a car with its front towards `z`, and give each wheel `"rz": 90`, so that it stands. Then it rolls forward when `rx` grows, by 360 × distance /
  (6.28 × radius). Turn the whole group with `ry`: 90 drives to the right in the picture, -90 to the left, 180 towards the camera and 0 away.
- Inside a group, `p` is from the middle of the group, also in `move`. So a wheel turns by itself, and follows the car.
- A shape or a model can also change its colors `a` and `b`, and its `glow`. Size cannot change.
- People can have `act`: `walk`, `run`, `wave`, `dance`, `jump` or `talk`, all the time. `fast` is 0.2 to 3, where 1 is normal. Those who walk and run go the way they look by themselves, 1.3
  and 3.4 meters a second for a grown-up, unless they have `move`.
- `film` is the camera at some seconds, with the same fields as `cam`. Leave it out for a camera that stands still.
- `long` is how many seconds the video is. Without it, it ends at the last step. 5 to 12 seconds is good.
- There can be 100 different moments, and each eighth of a turn needs one, or each 15 degrees for what turns around something else than its middle. Let things happen at the same seconds.
- Effects such as smoke and fire move by themselves. What is copied with `scat` cannot move.

Tell the user to press **Animate** in the app to see it, and then **Make video**.

## Effects

`{ "type": "fx", "fx": "smoke", "p": [0, 1.5, 0] }`. `p` is the center. `s` is half the size, and you can leave it out for the usual size.

- Fire and action: `flames`, `embers`, `sparks`, `flash`, `explosion`, `fireball`, `blast`, `muzzle`, `tracers`, `shockwave`, `debris`, `splatter`, `welding`, `rocket`, `speed`, `hole`
- Nature: `smoke`, `fog`, `dust`, `steam`, `snow`, `rain`, `lightning`, `leaves`, `sand`, `splash`, `bubbles`, `underwater`, `fireflies`, `aurora`, `meteor`
- Magic and space: `magic`, `circle`, `portal`, `wisps`, `heal`, `poison`, `galaxy`, `warp`, `hologram`, `field`, `arcs`, `data`
- Show: `laser`, `beams`, `confetti`, `fireworks`

## Many copies

For a forest or a field of stones, use one `scat`. `p` and `s` are the area, `num` how many, `size` how large, `vary` how much they differ, 0 to 1, `v`
another variation, and `of` what is copied, standing at `[0, 0, 0]`. People cannot be copied like this.

```json
{ "silisium": 1, "S": { "name": "Forest", "w": "Winter Night", "cam": { "yaw": -10, "pitch": 6, "dist": 7, "t": [0, 1.5, 1] }, "o": [
  { "type": "scat", "p": [0, 0, 14], "s": [14, 1, 9], "scat": { "num": 80, "size": 1.5, "vary": 0.4, "v": 2, "of": [{ "add": "Pine" }] } },
  { "add": "House", "p": [0, 0, 2], "size": 1.6 },
  { "type": "sphere", "p": [-2.5, 0.4, -1], "s": [0.4, 0.4, 0.4], "light": 1, "lc": "#ffb060", "mat": { "a": "#ffd090", "glow": 1 } }
] } }
```

## Picture settings

Beside `S` you can have `OUT`: `"OUT": { "size": "640x360", "bloom": 1 }`. `size` is `640x480`, `640x360` (wide), `640x274` (cinema), `512x512` or
`480x640` (high). `bloom`, a halo around bright things, and `glint`, stars on highlights, are 0, 1 or 2. `look` is `none`, `bw`, `sepia`, `warm`, `cool` or
`bold`. `cols` is the number of colors: 256, 64, 32, 16, 8, 4, or 0 for all.

## How to do it

Work in this order: choose the main thing and its real size, build it around `[0, 0, 0]` in a `group`, put it in the world, add two or three things that tell where it
is, and aim the camera last. Use real sizes in meters:

| Thing            | Size                                   | Thing             | Size                              |
| ---------------- | -------------------------------------- | ----------------- | --------------------------------- |
| Grown-up         | 1.75 high                              | Car               | 1.8 wide, 1.5 high, 4.3 long      |
| Chair            | Seat 0.45 up, back 0.9 up              | Wheel of a car    | Radius 0.33, 0.2 thick            |
| Table            | 0.75 high, top 0.04 thick              | Street lamp       | 5 high                            |
| Door             | 0.9 wide, 2.1 high, 0.05 thick         | House             | 8 wide, 3 high for each floor     |
| Cup              | 0.1 high                               | Tree              | 5 to 15 high                      |

### Build something from shapes

Split it into parts, and ask which shape each part is. Parts that are joined should go a little into each other, or there is a gap.

- **Table**: a flat `rbox` and four thin `cyl`. **Chair**: the same and a back. **Lamp**: a `cyl`, a `cone` and a glowing `sphere`. **Cup**: a `tube`, a thin `cyl` as the bottom, and a `torus` with `rx` 90 as the handle.
- **Car**: one long `rbox`, a shorter one on top in dark `Glass`, four `cyl` with `rz` 90, and small `sphere` lights. **Rocket**: a `turn`. **Robot**: `rbox`, `sphere` joints and `cyl`.
- **Snowman, animal or cloud**: `sphere` in different sizes that go into each other. **Bottle, vase, glass, chess piece or bell**: a `turn`.

```json
{ "silisium": 1, "S": { "name": "Desk", "w": { "use": "Studio", "floor": "plain", "fa": "#8a7f74", "fb": "#8a7f74" }, "cam": { "yaw": 25, "pitch": 18, "dist": 3.2, "t": [0, 0.7, 0] }, "o": [
  { "group": "Table", "of": [
    { "type": "rbox", "p": [0, 0.73, 0], "s": [0.8, 0.02, 0.4], "edge": 0.5, "mat": "Wood" },
    { "type": "cyl", "p": [-0.7, 0.36, -0.3], "s": [0.03, 0.36, 0.03], "mat": "Brushed steel" },
    { "type": "cyl", "p": [0.7, 0.36, -0.3], "s": [0.03, 0.36, 0.03], "mat": "Brushed steel" },
    { "type": "cyl", "p": [-0.7, 0.36, 0.3], "s": [0.03, 0.36, 0.03], "mat": "Brushed steel" },
    { "type": "cyl", "p": [0.7, 0.36, 0.3], "s": [0.03, 0.36, 0.03], "mat": "Brushed steel" }
  ] },
  { "group": "Cup", "p": [0.3, 0.75, -0.1], "ry": 30, "of": [
    { "type": "tube", "p": [0, 0.05, 0], "s": [0.04, 0.05, 0.04], "edge": 0.15, "mat": { "a": "#e04030", "gloss": 1 } },
    { "type": "cyl", "p": [0, 0.04, 0], "s": [0.035, 0.035, 0.035], "mat": { "a": "#3a2012" } },
    { "type": "torus", "p": [0.045, 0.05, 0], "s": [0.03, 0.006, 0.03], "rx": 90, "mat": { "a": "#e04030", "gloss": 1 } }
  ] },
  { "group": "Lamp", "p": [-0.45, 0.75, 0.1], "of": [
    { "type": "cyl", "p": [0, 0.01, 0], "s": [0.09, 0.01, 0.09], "mat": "Gold" },
    { "type": "cyl", "p": [0, 0.2, 0], "s": [0.01, 0.2, 0.01], "mat": "Gold" },
    { "type": "sphere", "p": [0, 0.36, 0], "s": [0.04, 0.04, 0.04], "light": 0.6, "lc": "#ffc070", "reach": 3, "mat": { "a": "#ffe0a0", "glow": 1 } },
    { "type": "cone", "p": [0, 0.45, 0], "s": [0.14, 0.09, 0.14], "mat": { "a": "#2f6f60" } }
  ] }
] } }
```

### Make a model

A flat outline that gets a thickness makes most things: a wing, a sign, an arrow, a fin, a gable.

1. Write the corners of the front in order, `n` points with the same `z`.
2. Write the same corners again with another `z`. They get the numbers `n` to `2n - 1`.
3. The faces are the front `[0, 1, …, n-1]`, the back `[n, …, 2n-1]`, and for each side `i`: `[i, i+1, n+i+1, n+i]`, where the last one goes back to 0.

To make it narrower at one end, move the second outline closer together, as on a car body, a roof or a boat. For more than two outlines, join each with the next one and put a face
only on the first and the last. For something soft, such as a fish, a stone or a pillow, use few points and `round` 2.

```json
{ "silisium": 1, "S": { "name": "Arrow and stone", "w": "Desert", "cam": { "yaw": -25, "pitch": 12, "dist": 5.5, "t": [0, 1, 0] }, "o": [
  { "type": "model", "n": "Arrow", "p": [-1, 0.2, 0], "mat": { "a": "#e0a020", "gloss": 0.7 },
    "points": [[-0.9, 0.6, -0.15], [0.1, 0.6, -0.15], [0.1, 0.2, -0.15], [1, 1, -0.15], [0.1, 1.8, -0.15], [0.1, 1.4, -0.15], [-0.9, 1.4, -0.15],
      [-0.9, 0.6, 0.15], [0.1, 0.6, 0.15], [0.1, 0.2, 0.15], [1, 1, 0.15], [0.1, 1.8, 0.15], [0.1, 1.4, 0.15], [-0.9, 1.4, 0.15]],
    "faces": [[0, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12, 13], [0, 1, 8, 7], [1, 2, 9, 8], [2, 3, 10, 9], [3, 4, 11, 10], [4, 5, 12, 11], [5, 6, 13, 12], [6, 0, 7, 13]] },
  { "type": "model", "n": "Stone", "p": [1.5, -0.1, 0.3], "round": 2, "mat": "Granite",
    "points": [[-1, 0, -0.8], [0.9, 0, -0.9], [1.1, 0, 0.8], [-0.8, 0, 1], [-0.7, 1.2, -0.5], [0.5, 1.5, -0.6], [0.8, 1.1, 0.6], [-0.6, 1.4, 0.5]],
    "faces": [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] }
] } }
```

### Draw a texture

- **That repeats**, such as tiles, cloth or a wall: what goes out on the right must come in on the left, and the same for the top and the bottom. A `pattern` in the SVG, with a size
  that 256 can be divided by, does that by itself. Then choose how small it is with `k`.
- **A poster, book, label or sign**: draw all of it on a flat `box`, and write text with `text-anchor='middle'` and a font size of 30 or more, since the picture is small. The picture is square, so on a tall
  box it is pulled taller. Draw things lower to make up for it.
- **A screen or a neon sign**: give the material `glow` 1, so that it shines in the dark.
- **Something worn**: draw the clean surface first, and then many small spots and lines on top with `opacity` 0.1 to 0.4.
- Look in the list of materials first. Wood, brick, marble, rust and cloth are there already, and look better from close by than a drawing.

```json
{ "silisium": 1, "S": { "name": "Poster and tiles", "w": "Studio", "cam": { "yaw": 0, "pitch": 4, "dist": 5, "t": [0, 1.4, 0] }, "o": [
  { "type": "box", "p": [0, 1.5, 1], "s": [3, 1.5, 0.1], "mat": { "k": 2, "gloss": 0.8, "refl": 0.1,
    "svg": "<svg viewBox='0 0 256 256'><defs><pattern id='t' width='64' height='64' patternUnits='userSpaceOnUse'><rect width='64' height='64' fill='#e8e0d0'/><rect x='3' y='3' width='58' height='58' rx='4' fill='#3d7f86'/><circle cx='32' cy='32' r='14' fill='#e8b84a'/></pattern></defs><rect width='256' height='256' fill='url(#t)'/></svg>" } },
  { "type": "box", "p": [0, 1.5, 0.85], "s": [0.7, 1, 0.02], "mat": { "gloss": 0.2,
    "svg": "<svg viewBox='0 0 256 256'><defs><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='#201848'/><stop offset='1' stop-color='#f06040'/></linearGradient></defs><rect width='256' height='256' fill='url(#g)'/><ellipse cx='128' cy='120' rx='62' ry='43' fill='#ffd860'/><path d='M0 190L70 130L120 180L180 120L256 190V256H0Z' fill='#181030'/><text x='128' y='52' font-size='40' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='#fff'>MARS</text><text x='128' y='236' font-size='30' font-family='sans-serif' text-anchor='middle' fill='#ffd860'>1990</text></svg>" } }
] } }
```

### Make it move

- **Turn around something else than the middle**, such as a door, an arm or a planet: put it in a `group` whose `p` is the hinge, and give the parts a `p` beside 0, 0, 0. Then turn the group.
- **Bounce or swing**: movement is even through the steps between the first and the last, so a throw needs steps at 0, 0.75, 1, 0.75 and 0 of the height, with the same time between each.
- **Go around a corner**: a step before the corner, and one after it with the new `p` and `ry`.
- **One after another**: give the first a step with only `sec` where it should wait.
- **The camera around something**: `film` with `yaw` 0 at the start and 360 at the end. **Closer**: a smaller `dist`. **Follow something**: change `t` as much as it moves.
- **Something that goes on and off**: steps with `glow` 1 and 0. Two steps 0.1 seconds apart make it quick.

```json
{ "silisium": 1, "S": { "name": "Door, ball and planet", "w": "Marble Hall", "long": 6, "cam": { "yaw": 0, "pitch": 10, "dist": 8, "t": [0, 1.3, 0] }, "o": [
  { "group": "Door", "p": [-3, 0, 0], "move": [{ "sec": 1 }, { "sec": 3, "ry": 80 }], "of": [
    { "type": "box", "p": [0.45, 1.05, 0], "s": [0.45, 1.05, 0.025], "mat": "Wood" },
    { "type": "sphere", "p": [0.82, 1, -0.06], "s": [0.04, 0.04, 0.04], "mat": "Gold" }
  ] },
  { "type": "sphere", "p": [0, 0.3, 0], "s": [0.3, 0.3, 0.3], "mat": { "a": "#e03020", "gloss": 1 }, "move": [
    { "sec": 0.25, "p": [0, 1.8, 0] }, { "sec": 0.5, "p": [0, 2.3, 0] }, { "sec": 0.75, "p": [0, 1.8, 0] }, { "sec": 1, "p": [0, 0.3, 0] },
    { "sec": 1.25, "p": [0, 1.2, 0] }, { "sec": 1.5, "p": [0, 1.5, 0] }, { "sec": 1.75, "p": [0, 1.2, 0] }, { "sec": 2, "p": [0, 0.3, 0] }] },
  { "type": "sphere", "p": [2.6, 1.6, 0], "s": [0.5, 0.5, 0.5], "mat": "Gold" },
  { "group": "Planet", "p": [2.6, 1.6, 0], "move": [{ "sec": 6, "ry": 360 }], "of": [
    { "type": "sphere", "p": [1.1, 0, 0], "s": [0.15, 0.15, 0.15], "mat": { "a": "#3070d0" } }
  ] }
] } }
```

### Make a good picture

- **Night with lamps**: `Winter Night`, `Neon Street` or `Night Grid`, and two or three lamps in warm colors. Give a lamp a shape that is seen, such as a bulb.
- **Inside**: the ready object `Room`, or boxes as walls. Put a lamp inside, since little light from the sky gets in.
- **Evening**: `Sunset`, or `salt` 5 to 12 in any world. Long shadows make things look large.
- **Large things**: a low camera with `pitch` 2 to 5, and a person beside them. **Small things**: `dist` 2 to 3, and `lens` 0.3 to blur the background.
- **Glass and chrome** need something to reflect: a sky with clouds, a `check` floor, or shapes in color around them.
- Use two or three main colors. Not everything should be shiny: `gloss` 0.2 for stone and cloth, 0.8 for plastic, and `refl` only for metal, glass and polished things.

### If something looks wrong

| What the user says             | What it usually is                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| It floats, or is in the ground | The `y` of `p` is not the height under it plus the `y` of `s`. Inside a group, count from the group      |
| It is twice as large           | `s` is half the size                                                                                   |
| I cannot see it                | The camera is inside something, or `t` is not at it. Use a larger `dist`                               |
| It faces the wrong way         | Turn it 180 with `ry`. People and ready objects face the camera                                          |
| It is too dark                 | Add a lamp, or a higher `salt`                                                                          |
| The model has holes            | A side is missing, or two faces use different points where they should share them                       |
| A wheel tumbles                | It must have `rz` 90 and turn with `rx`, in a group that is turned with `ry`                             |
| The texture is upside down or pulled | Turn or change the drawing, or make the sides of the box more equal                                |

## If you get a scene to change

The user can send you a scene from the program. It has the same fields, and some more that the program made. Keep those you do not know.
`g` is the number of a group and `gn` its name, and all the shapes with the same number belong together. `cams` are the moments of a video, and `at` in a
shape is where it is at each of them. To make something new move, use `move` as above. You do not have to change `cams` for that.

## Before you answer

1. Does every shape stand on something? The `y` of `p` is the height under it plus the `y` of `s`.
2. Is `s` half the size, and not the whole size?
3. Is the most important thing near `t`, and nothing large between it and the camera?
4. Are things in front of each other in a good way: something near, the main thing, and something far away?
5. Are there at most 1,000 shapes? A ready object is 5 to 40, and a person about 16.
6. Does every number in `faces` have a point, counted from 0?
7. Is it one JSON object, with all brackets closed? If you can run code, check that it can be read as JSON.
