# Scenes with an AI

Claude, or another AI that can read web pages, can make a scene for you. You get a file, open it in Silisium 3D and render it
yourself.

1. Open the Claude app and write this, with your own idea at the end:

   ```
   Read https://ggv7373.github.io/Silisium_3D/docs/ai.md and make a scene file for me: a lighthouse on an island at night
   ```

2. Download the file you get. Its name ends in `.json`.
3. In Silisium 3D, open **File** and press **Open scene**, or drag the file onto the picture.
4. Look around, change what you like, and press **Render**.

If something is wrong with the file, the line under the picture says what. Send that text to the AI, and it can make a better file.
You can also ask for changes, such as *make the tower higher*.

If the AI cannot open the page, give it the file `docs/ai.md` from the project instead.

## For the AI

You make a scene for Silisium 3D, a ray tracer that makes pictures in the style of 1990. This page has everything you need.

- Make **a file that the user can download**, with a name like `lighthouse.silisium.json`. If you cannot make files, write all of it in
  one code block, and tell the user to save it with that name.
- The file is one complete JSON object. No comments, no trailing commas, and nothing left out with "...".
- You cannot render it, so do not try, and do not make a picture or a web page instead. Tell the user to press **File** and **Open scene** in Silisium 3D, and
  then **Render**.
- If the user sends you a message about something that is missing, correct it and make the whole file again.

### A complete scene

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

### Space

- `x` goes to the right, `y` up and `z` away from the camera. The floor is at `y` = 0. One unit is about a meter.
- `p` is the **center** of a shape, `[x, y, z]`.
- `s` is **half** the width, height and length. A box that is 2 wide, 1 high and 4 long has `"s": [1, 0.5, 2]`.
- A shape stands on the floor when the `y` of `p` is the same as the `y` of `s`. To put it on something, add the height of that.
- `ry` turns it, `rx` tilts it and `rz` rolls it, in degrees.

### Camera

`cam` looks at the point `t` from `dist` away. With `yaw` 0 it stands in front, where `z` is negative. A higher `yaw` moves it to
the left, and a higher `pitch` moves it up. Good values are `pitch` 3 to 20, and `dist` a bit more than the height of what should
fill the picture. The picture is a third wider than it is high. If you leave out `cam`, everything is in the picture.

- `lens`: 0 to 1, how blurry the background is. 0 is sharp.
- `focus`: the distance to what is sharp. 0 is `t`.

### World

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

### Shapes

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

### Materials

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

### Lamps

Any shape can be a lamp: give it `"light"` from 0 to 16, where 1.5 is a normal lamp, and a `mat` with `glow` 1. `lc` is the color of the
light and `reach` how far it shines, 1 to 200. Use 8 lamps at most. The sky gives light too, also at night.

### Ready objects

`{ "add": "House", "p": [2, 0, 5], "size": 2, "ry": 30 }`. Here `p` is the middle of the **underside**, so `y` is 0 on the floor.
`size` is 1 if you leave it out. They have their own materials.

- Large: `Column` (4.6 high), `Portal` (4.7), `Room` (8.4 wide, 7 long and 4 high, open towards the camera), `Temple` (4.5), `Stairs` (1.5), `Podium` (0.7), `Obelisk` (4.5)
- Small, like toys. Use `size` 2 to 5 beside people: `House` (2 high), `Pine` (2.1), `Palm` (2.8), `Cactus` (1.8), `Mushroom` (1.2), `Mountain` (2.7),
  `Volcano` (3.8), `Campfire` (1.4), `Lighthouse` (3.1), `Windmill` (2.8), `Sailboat` (2.4), `Crystals` (1.8), `Waterfall` (2.5)
- In the air: `Cloud` (floats 2.5 above `p`), `Floating shapes` (8 wide)

### People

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

### Effects

`{ "type": "fx", "fx": "smoke", "p": [0, 1.5, 0] }`. `p` is the center. `s` is half the size, and you can leave it out for the usual size.

- Fire and action: `flames`, `embers`, `sparks`, `flash`, `explosion`, `fireball`, `blast`, `muzzle`, `tracers`, `shockwave`, `debris`, `splatter`, `welding`, `rocket`, `speed`, `hole`
- Nature: `smoke`, `fog`, `dust`, `steam`, `snow`, `rain`, `lightning`, `leaves`, `sand`, `splash`, `bubbles`, `underwater`, `fireflies`, `aurora`, `meteor`
- Magic and space: `magic`, `circle`, `portal`, `wisps`, `heal`, `poison`, `galaxy`, `warp`, `hologram`, `field`, `arcs`, `data`
- Show: `laser`, `beams`, `confetti`, `fireworks`

### Many copies

For a forest or a field of stones, use one `scat`. `p` and `s` are the area, `num` how many, `size` how large, `vary` how much they differ, 0 to 1, `v`
another variation, and `of` what is copied, standing at `[0, 0, 0]`. People cannot be copied like this.

```json
{ "silisium": 1, "S": { "name": "Forest", "w": "Winter Night", "cam": { "yaw": -10, "pitch": 6, "dist": 7, "t": [0, 1.5, 1] }, "o": [
  { "type": "scat", "p": [0, 0, 14], "s": [14, 1, 9], "scat": { "num": 80, "size": 1.5, "vary": 0.4, "v": 2, "of": [{ "add": "Pine" }] } },
  { "add": "House", "p": [0, 0, 2], "size": 1.6 },
  { "type": "sphere", "p": [-2.5, 0.4, -1], "s": [0.4, 0.4, 0.4], "light": 1, "lc": "#ffb060", "mat": { "a": "#ffd090", "glow": 1 } }
] } }
```

### Picture settings

Beside `S` you can have `OUT`: `"OUT": { "size": "640x360", "bloom": 1 }`. `size` is `640x480`, `640x360` (wide), `640x274` (cinema), `512x512` or
`480x640` (high). `bloom`, a halo around bright things, and `glint`, stars on highlights, are 0, 1 or 2. `look` is `none`, `bw`, `sepia`, `warm`, `cool` or
`bold`. `cols` is the number of colors: 256, 64, 32, 16, 8, 4, or 0 for all.

### Before you answer

1. Does every shape stand on something? The `y` of `p` is the height under it plus the `y` of `s`.
2. Is `s` half the size, and not the whole size?
3. Is the most important thing near `t`, and nothing large between it and the camera?
4. Are things in front of each other in a good way: something near, the main thing, and something far away?
5. Are there at most 1,000 shapes? A ready object is 5 to 40, and a person about 16.
6. Is it one JSON object, with all brackets closed? If you can run code, check that it can be read as JSON.
