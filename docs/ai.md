# How to make a scene for Silisium 3D

These are instructions for an AI. You make a scene for Silisium 3D, a ray tracer that makes pictures in the style of 1990. This page has everything you need.

- Make **a file that the user can download**, with a name like `lighthouse.silisium.json`. If you cannot make files, write all of it in
  one code block, and tell the user to save it with that name.
- The file is one complete JSON object. No comments, no trailing commas, and nothing left out with "...".
- You cannot render it, so do not try, and do not make a picture or a web page instead. Tell the user to press **File** and **Open scene** in Silisium 3D, and
  then **Render**.
- If the user sends you a message about something that is missing, correct it and make the whole file again.
- If you can run programs and Silisium 3D is installed, check the scene yourself, see [Check the scene](#check-the-scene).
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
- **Nothing can be more than 100 meters** wide, high or long, since `s` stops at 50. This is also so for one `model`, and after `size`. What is larger is squeezed to 100 that way,
  and you are told when the scene is opened or [checked](#check-the-scene). Make a longer thing, such as a ship or a bridge, from several shapes or models after each other in a `group`, or make all of the scene smaller.
- `p` is within 200 meters of the middle of the scene, each way.
- A shape stands on the floor when the `y` of `p` is the same as the `y` of `s`. To put it on something, add the height of that.
- `"on": "Table"` finds that height by itself. Then the `y` of `p` is how far above it is, usually 0. See [Things on other things](#things-on-other-things).
- `"framed": [0.6, 0.5], "away": 35` finds `p` from where it should be in the picture. See [Places in the picture](#places-in-the-picture).
- `ry` turns it, `rx` tilts it and `rz` rolls it, in degrees.

## Camera

`cam` looks at the point `t` from `dist` away. With `yaw` 0 it stands in front, where `z` is negative. A higher `yaw` moves it to
the left, and a higher `pitch` moves it up. Good values are `pitch` 3 to 20, and `dist` a bit more than the height of what should
fill the picture. The picture is a third wider than it is high. If you leave out `cam`, everything is in the picture.

**Easiest is to look at something by its name**: `"cam": { "look": "Ship", "fill": 0.6, "yaw": 30, "pitch": 8 }`. Then `t` and `dist` are found by themselves, so it is in the middle
and takes 0.6 of the width or the height. `fill` is 0.05 to 1, and 0.7 without it. The name is the `n` you gave it, the name of a `group`, or that of a ready object or person, such as `Man`.
With a list, `"look": ["Man", "Ship"]`, all of them are in the picture. Leave out `t` and `dist` when you use it.

- `lens`: 0 to 1, how blurry the background is. 0 is sharp.
- `focus`: the distance to what is sharp. 0 is `t`.
- `dist` is 1.5 to 50. To come closer to something small, use a lower `fov`. To see something very large, use a higher one.
- `fov`: how wide the camera sees, 0.2 to 3, where 1 is normal. 2 is a wide lens, for a small room or a dramatic street. 0.5 is a long lens, which brings
  things far away closer together. Half the `fov` makes everything twice as large, so double `dist` to keep the same size:
  `"cam": { "yaw": 20, "pitch": 4, "dist": 14, "fov": 0.5, "t": [0, 1, 0] }`. In `film` it zooms: `[{ "sec": 0, "fov": 1 }, { "sec": 4, "fov": 0.5 }]`.

## World

`w` is a name: `Sunset`, `Tropical Sea`, `Night Grid`, `Green Moon`, `Marble Hall`, `Mars`, `Arctic`, `Lagoon`, `Desert`, `Meadow`,
`Winter Night`, `Neon Street`, `Neon Sunset`, `Color Fade` or `Studio`. To change some of it, use `{ "use": "Meadow", "clouds": 0.2 }` with any of these:

| Field                 | Meaning                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `sky`                 | `sunset`, `night`, `day`, `alien`, `studio`, `mars`, `arctic`, or `own` or `fade` with your own colors |
| `top`, `mid`, `low`   | The colors of the sky `own` straight up, a bit above the horizon and at it. In the sky `fade`: at the top, in the middle and at the bottom |
| `sunc`, `sunp`        | The color and strength of the sunlight in those two skies, where 1 is normal    |
| `floor`               | `check`, `water`, `marble`, `grid`, `plain`, `sand`, `grass`, `snow`, `street`, `clear` (clear water), `neon` (glowing lines all the way to the horizon) or `none` |
| `fa`, `fb`            | The two colors of the floor                                                    |
| `frefl`               | How much the floor reflects, 0 to 1                                            |
| `ft`                  | How large the tiles or the pattern of the floor are, 0.3 to 4, where about 1 is normal |
| `deep`                | How deep the water is on the floor `clear`, 0.1 to 20                          |
| `clouds`, `mount`     | Clouds 0 to 1, and height of the mountains far away 0 to 1.5                   |
| `city`                | A city all the way around, far away: how high the houses are, 0 to 1.5. 0 is none. The windows are lit under a dark sky |
| `stars`               | `true` or `false`                                                              |
| `planet`, `pcol`      | Size of a planet in the sky 0 to 0.6, where 0 is none, and its color           |
| `bars`, `ptop`        | Makes the planet a flat sun with so many stripes, 0 to 20, that goes from `pcol` at the bottom to `ptop` at the top |
| `paz`, `palt`         | Direction of the planet or striped sun, -180 to 180, where 0 is straight ahead, and its height, 0 to 60 |
| `saz`, `salt`         | Direction of the sun, -180 to 180, and its height, 3 to 88                     |
| `soft`, `rays`        | Soft shadows and rays from the sun, 0 to 1                                     |
| `haze`                | How fast things fade far away, 0 to 3                                          |
| `halo`                | How much the air around lamps glows, 0 to 1. 0 is off, see [Glow in the air](#glow-in-the-air) |

A new `floor` keeps the colors of the world, so give it `fa` and `fb` too, or the sand is green. These fit: `sand` `#e3c48f` and `#b48a55`, `grass` `#6d9c3f` and `#1f4a20`,
`snow` `#c9d8ec` and `#f8faff`, `street` `#4a4d57` and `#14151b` with `frefl` 0.6, `clear` `#ecd9a6` and `#16a0ae` with `frefl` 0.5, `neon` `#ff4fd8` and `#14062c`.

A city at night behind the scene: `"w": { "use": "Neon Street", "city": 0.8 }`. It stands in front of the mountains, and is highest in some directions, so try another `yaw` for the camera.

An evening as in old video games: `"w": { "use": "Neon Sunset", "bars": 9, "ptop": "#ffe14a", "fa": "#20e0ff" }`.

Empty space with a color fade, as in old computer graphics ads, is good behind a product or a logo. It has no floor, so things float:
`"w": { "use": "Color Fade", "top": "#10204a", "mid": "#3f7fc0", "low": "#e8f4ff" }`.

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

- In `turn`, `p` has up to 24 points from the bottom to the top: `[distance from the middle 0 to 1, height -1 to 1]`. `"smooth": false` gives sharp corners
  between them, and without it the line is soft.
- In `land`, `k` is `hills`, `mountains`, `dunes`, `island`, `canyon` or `flat`. `v` is a number that gives another variation, `n` the number of
  hills, 0.5 to 12, and `r` how rough it is, 0 to 1. The colors in `mat` are `a` low down, `b` on slopes and `c` on the tops.
  `rock` and `snow` are how high up, 0 to 1, rock and the color `c` start. With `snow` 1 there is none of `c`.
  `slope` lets it slope gently down to its edges, 0 to 1, where 1 is all the way from the middle. Without it the edges are steep, and hills in the background
  look like cliffs: `"land": { "k": "hills", "v": 3, "n": 4, "r": 0.5, "slope": 0.8 }`.
  You cannot know how high the ground is at one point, so give the terrain a name and use `on` for what stands there.

## Materials

`mat` is a name: `Chrome`, `Gold`, `Copper`, `Brushed steel`, `Glass`, `Crystal`, `Marble`, `Black marble`, `Wood`, `Granite`, `Plastic`,
`Checker`, `Stripes`, `Clouds`, `Water`, `Fire`, `Lava`, `Ice`, `Neon`, `Bark`, `Scales`, `Brick`, `Tiles`, `Rusty metal`, `Carbon`,
`Circuit board`, `Cotton`, `Denim`, `Knitted wool`, `Silk`, `Leaves`, `Lacquered wood`, `Brass`,
`Smoked glass`, `Leather`, `Carpet`, `Oil` or `Soap bubble`, and for screens `Green screen`, `Amber screen`, `Green chart`, `Amber chart` and `Ticker`. To change some of it, use `{ "use": "Neon", "a": "#30ff80" }`, or `{ "use": "Carpet", "a": "#2f5a48", "b": "#16302a" }` for a green carpet. For your
own, leave out `use`:

| Field           | Meaning                                                                                 |
| --------------- | --------------------------------------------------------------------------------------- |
| `a`, `b`        | The color, and the second color of a pattern. Always `#rrggbb`                          |
| `tex`           | The pattern: `plain`, `marble`, `wood`, `check`, `stripes`, `fade`, `brick`, `tiles`, `rust`, `carbon`, `circuit`, `weave`, `denim`, `knit`, `granite`, `clouds`, `water`, `fire` or `lava`, and `fans`, `burst` (rays of the sun), `steps` or `lines` (thin diamonds) as in the 1920s, and `text`, `chart` or `ticker` for a screen |
| `words`, `run`  | For a screen: what is on it, and how fast it moves, -50 to 50. See Screens              |
| `k`             | How small the pattern is, 0.05 to 20, where 1 is normal                                 |
| `refl`          | Reflection, 0 to 1. A mirror is 0.9                                                     |
| `gloss`         | Shine, 0 to 2                                                                           |
| `glass`         | How much you see through it, 0 to 1                                                     |
| `glow`          | How much it glows, 0 to 1. It does not light up other things, see `light`               |
| `flick`         | How much of the glow is dark, 0 to 1, as in a broken neon sign. It stands still. For a lamp that goes on and off, see `blink` |
| `bend`          | How much glass bends what is behind it, 1 to 3: none 1, water 1.33, glass 1.5, crystal 2.2 |
| `blur`          | Blurry reflections, 0 to 1                                                              |
| `oil`           | Colors of the rainbow that change with the angle, as on oil, soap and beetles, 0 to 1 |
| `bump`, `rise`  | `none`, `scratches`, `bark`, `scales` or `folds`, and how high it is, 0 to 1            |
| `shine`, `much` | Shine that is not the same everywhere: `none`, `wet`, `prints`, `worn` or `inlay`, and how much of it, 0 to 1, where 0.7 is normal |
| `cover`, `lay`  | What lies where the surface faces up: `none`, `snow`, `dust` (also dirt) or `moss`, and how much of it, 0 to 1, where 0.6 is normal |

For the style of the 1920s, take a dark color and gold: `"mat": { "tex": "fans", "a": "#0e3b3a", "b": "#d8a94a", "gloss": 0.8, "refl": 0.12 }`. One fan is 1 unit
wide, so use `k` 2 or 4 on small things, and sizes that fit a whole number of them.

`oil` works on any material: `"mat": { "use": "Chrome", "oil": 0.5 }` is steel that has been hot, and `Oil` on a flat `cyl` is a puddle under a car.

`shine` makes a thing look used, and works on any material:

```json
{ "silisium": 1, "S": { "name": "On the bar", "w": "Studio", "cam": { "look": ["Bar", "Box", "Glass", "Stone"], "fill": 1, "yaw": 20, "pitch": 28 }, "o": [
  { "type": "box", "n": "Bar", "p": [0, 0.5, 0], "s": [1.6, 0.5, 0.7], "mat": { "tex": "lines", "k": 2, "a": "#0e3b3a", "b": "#d8a94a", "gloss": 0.5, "refl": 0.05, "shine": "inlay", "much": 1 } },
  { "type": "cyl", "n": "Glass", "on": "Bar", "p": [0.9, 0, 0], "s": [0.2, 0.35, 0.2], "mat": { "use": "Glass", "shine": "prints", "much": 1, "k": 2 } },
  { "type": "box", "n": "Box", "on": "Bar", "p": [-0.9, 0, 0], "s": [0.3, 0.25, 0.25], "ry": 25, "mat": { "a": "#2f5a78", "gloss": 0.4, "shine": "worn", "k": 2 } },
  { "type": "sphere", "n": "Ball", "on": "Bar", "p": [0, 0, 0], "s": 0.35, "mat": { "use": "Chrome", "shine": "prints", "k": 2 } },
  { "type": "cyl", "n": "Stone", "p": [0, 0.05, -1.5], "s": [1.3, 0.05, 0.6], "mat": { "a": "#7a7672", "gloss": 0.1, "shine": "wet", "much": 1, "k": 2 } }
] } }
```

- `wet` is puddles on stone, asphalt and wood. `prints` is fingerprints and smears, and shows best on `Chrome`, `Glass` and dark things with `refl`. `worn` is bare metal where
  paint has gone, along the edges of a `box`, `cyl`, `cone` or model, and a few spots. `inlay` polishes color `b` of the pattern, as brass in wood, and does nothing with `plain`.
- `k` makes the spots smaller, also on a material without a pattern. On small things, use 2 to 4.

`cover` can also stand beside `add`, `group` or `type`, and then it lies on all of it: `{ "add": "Column", "cover": "moss", "lay": 0.7 }`. With 0.3 there is only a little on what is flat,
and with 1 it goes down on steep sides too. Nothing lies on walls that stand straight up. `k` makes the spots smaller. For something forsaken, take `"shine": "wet"` or `"worn"` in the same `mat`.

### Screens

`Green screen` and `Amber screen` show text, `Green chart` and `Amber chart` a curve over columns, and `Ticker` one line of words that goes by. Put them on a flat `box`, and they fill
each side of it.

```json
{ "silisium": 1, "S": { "name": "Control room", "w": "Studio", "cam": { "yaw": 0, "pitch": 5, "dist": 8, "t": [0, 1.8, 0] }, "o": [
  { "type": "box", "p": [-1.3, 2.4, 0], "s": [1.1, 0.9, 0.1], "mat": { "use": "Green screen", "words": "READY.\n> LOAD MARS\nFUEL 82%", "run": 0 } },
  { "type": "box", "p": [1.3, 2.4, 0], "s": [1.1, 0.9, 0.1], "mat": { "use": "Amber chart", "words": "gold", "run": 2 } },
  { "type": "box", "p": [0, 0.9, 0], "s": [2.4, 0.3, 0.1], "mat": { "use": "Ticker", "words": "GOLD 82.10 ▲0.40   STEEL 14.25 ▼1.10" } }
] } }
```

- `words` is at most 1,000 letters, and `\n` starts a new line. Short texts get large letters. All letters are capitals, and there are only those of English and the Nordic languages, numbers, `€`, `▲` and `▼`.
  Without `words` there is a list of what a computer does, or shares that do not exist. On a chart they only choose another curve.
- `run` is how many letters it moves in a second, and for text how many lines. 8 is normal for a ticker, and 0 stands still. It moves in an animation and in videos.
- `a` is the color behind and `b` the color of the letters. `k` makes it smaller, and repeats it. Anything else on a screen, such as a picture, is drawn as an SVG, see Draw a texture.

### Materials with a name

What you use more than once can be written once, in `mats` beside `o`, and then used by its name as the others. It can build on a ready one, or on one before it
in the list, and a shape can still change some of it. A name that is there already, such as `Gold`, is replaced in this scene.

```json
{ "silisium": 1, "S": { "name": "Two towers", "w": "Desert", "cam": { "yaw": 20, "pitch": 6, "dist": 9, "t": [0, 1.6, 0] },
  "mats": { "Wall": { "use": "Brick", "a": "#c9a06a", "k": 1.5 }, "Old wall": { "use": "Wall", "b": "#6a5a48" }, "Roof": { "a": "#2f6f8f", "gloss": 0.9 } }, "o": [
  { "type": "cyl", "p": [-1.3, 1.2, 0], "s": [0.8, 1.2, 0.8], "mat": "Wall" },
  { "type": "cone", "p": [-1.3, 2.9, 0], "s": [1, 0.5, 1], "mat": "Roof" },
  { "type": "cyl", "p": [1.3, 1, 0.5], "s": [0.8, 1, 0.8], "mat": "Old wall" },
  { "type": "cone", "p": [1.3, 2.5, 0.5], "s": [1, 0.5, 1], "mat": { "use": "Roof", "a": "#8f3f2f" } }
] } }
```

### Textures you draw

Draw your own texture as SVG, in `svg`. It is made into a picture of 256 × 256 pixels. With `px` it can be sharper, 512 or 1024:
`"mat": { "px": 1024, "svg": "..." }`. Use that only for what is large in the picture, such as a poster with small text, since it takes 4 or 16 times as much memory.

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

A lamp with `spot` shines only one way, in a circle of light so many degrees wide, 2 to 170: `{ "type": "cyl", "p": [2, 4, -2], "s": [0.15, 0.2, 0.15], "light": 4, "reach": 40, "lc": "#ffe0b0", "spot": 35, "to": [0, 1, 0] }`.
`to` is the place it shines at, and without it the light goes straight down. In a `group`, `to` is from the middle of the group, as `p` is. `"spot": { "wide": 35, "soft": 0.1 }` has a sharp edge, and 1 is very soft.
On a light wall `light` 1.5 is enough, and on something dark or far away 3 to 6. It shows best in a dark world, such as `Studio` or `Neon Street`. `"unseen": true` hides the lamp itself in the finished picture.

With `through`, the light goes through `blinds` or a `window` and draws their shadow: `"spot": { "wide": 40, "through": "blinds" }`. `none` is an ordinary spotlight. The stripes of blinds are
level when the lamp shines at a wall. Put the lamp 4 to 8 meters away, where a window would be, with `"unseen": true`, and let it shine past somebody at the wall behind them.

In a video, a lamp can have `blink`: `onoff` is on and off once a second, `pulse` goes slowly up and down, and `broken` flickers now and then as an old tube. `fast` is 0.1 to 10,
where 1 is normal: `{ "type": "cyl", "p": [0, 3, 0], "s": [0.05, 1, 0.05], "rz": 90, "light": 2, "mat": "Neon", "blink": "broken", "fast": 1.5 }`. A `group` with `blink` blinks as one, and
its parts that do not glow stay as they are.

### Flat lamps

A lamp with `panel` shines softly from a whole side, as a ceiling panel, a light box or a large screen. The side is `bottom`, `top`, `front`, `back`, `left` or `right`, and things get wide, soft shadows:

```json
{ "silisium": 1, "S": { "name": "Open office", "w": { "use": "Studio", "floor": "plain", "fa": "#4a5560", "frefl": 0.08 }, "cam": { "yaw": 16, "pitch": 8, "dist": 6.2, "t": [0.2, 1.3, 0.4] }, "o": [
  { "type": "box", "p": [0, 1.45, 2.6], "s": [3.6, 1.45, 0.1], "mat": { "a": "#c9c3b4", "gloss": 0.1, "refl": 0 } },
  { "type": "box", "p": [0, 2.95, 0.6], "s": [3.6, 0.05, 2.1], "mat": { "a": "#d8d4c8", "gloss": 0.1, "refl": 0 } },
  { "type": "box", "p": [-1.5, 2.88, 0.5], "s": [0.6, 0.02, 0.6], "light": 3, "panel": "bottom", "mat": { "a": "#f4f6ff", "glow": 1 } },
  { "type": "box", "p": [1.5, 2.88, 0.5], "s": [0.6, 0.02, 0.6], "light": 3, "panel": "bottom", "mat": { "a": "#f4f6ff", "glow": 1 } },
  { "add": "Desk", "p": [-0.7, 0, 0.6] },
  { "add": "Office chair", "p": [-0.7, 0, 1.6] },
  { "add": "Phone", "on": "Desk", "p": [-0.5, 0, 0.5] },
  { "add": "Coffee", "on": "Desk", "p": [-0.1, 0, 0.5] },
  { "type": "box", "p": [1.9, 1.2, 2.3], "s": [0.75, 0.45, 0.05], "light": 2, "lc": "#60ffa0", "panel": "front", "mat": { "a": "#58f08a", "glow": 1 } },
  { "add": "Woman", "p": [1.5, 0, 0.9], "ry": 160, "who": { "top": "long", "low": "long", "shoe": "shoes" } }
] } }
```

- Use a flat `box`. `light` is as strong as for an ordinary lamp straight ahead, and weaker to the sides. Nothing comes out of the back. A large one spreads its light, so give it a higher `light`, 3 to 8.
- `to` turns it so that side points at a place. It cannot have `spot` too. `blink`, `reach`, `lc`, `halo` and `unseen` work as for other lamps.
- It counts as one of the 8 lamps. Its soft shadows take longer to render than those of an ordinary lamp, so one large panel is better than many small ones.

### Glow in the air

`"halo"` in `w` gives every lamp a soft cloud of light around it, and every spotlight a beam, as in haze, smoke or rain. 0.3 is a little, 0.6 is much, and without it there is none:

```json
{ "silisium": 1, "S": { "name": "Street lamps in the haze", "w": { "use": "Neon Street", "halo": 0.6, "haze": 0.5 }, "cam": { "yaw": 15, "pitch": 4, "dist": 13, "t": [0, 2, 0] }, "o": [
  { "type": "cyl", "p": [-3, 1.6, 0], "s": [0.06, 1.6, 0.06], "mat": "Chrome" },
  { "type": "sphere", "p": [-3, 3.4, 0], "s": 0.2, "light": 1.5, "lc": "#ffb060", "mat": { "a": "#ffb060", "glow": 1 } },
  { "type": "cyl", "p": [2, 5, 1], "s": [0.15, 0.2, 0.15], "light": 5, "reach": 40, "lc": "#c0d8ff", "spot": 35, "to": [2, 0, 0] },
  { "add": "Man", "p": [2, 0, 0] }
] } }
```

- A higher `light` glows more, and a longer `reach` makes the cloud larger. Shapes in the way make shadows in it in the finished picture.
- It shows best in a dark world. It is not seen in mirrors or through glass, and makes the render slower.
- It has nothing to do with `haze`, which fades what is far away. Use both for a foggy night.

## Ready objects

`{ "add": "House", "p": [2, 0, 5], "size": 2, "ry": 30 }`. Here `p` is the middle of the **underside**, so `y` is 0 on the floor.
`size` is 1 if you leave it out. They have their own materials, and `colors` changes them, see [Colors on ready objects](#colors-on-ready-objects).

- Large: `Column` (4.6 high), `Portal` (4.7), `Room` (8.4 wide, 7 long and 4 high, open towards the camera), `Temple` (4.5), `Stairs` (1.5), `Podium` (0.7), `Obelisk` (4.5)
- Small, like toys. Use `size` 2 to 5 beside people: `House` (2 high), `Pine` (2.1), `Palm` (2.8), `Cactus` (1.8), `Mushroom` (1.2), `Mountain` (2.7),
  `Volcano` (3.8), `Campfire` (1.4), `Lighthouse` (3.1), `Windmill` (2.8), `Sailboat` (2.4), `Crystals` (1.8), `Waterfall` (2.5)
- Nature, in the right size beside people: `Bare tree` (6.5 high), `Bush` (0.9), `Grass tuft` (0.5), `Flowers` (0.4) and `Rock` (0.7 high, 1.4 wide). Put many out with `scat`, and turn and resize
  those you place yourself, since each kind is always the same
- Machine parts, in the right size beside people: `Panel` (1.2 wide and high), `Pipes` (1.4 wide and 2.6 high, with a valve), `Vent` (1.3 wide, 0.9 high), `Antenna` (a mast, 8.4 high), `Ladder` (4.2 high),
  `Landing leg` (1.5 high) and `Satellite dish` (3 high). `Panel`, `Pipes`, `Vent` and `Ladder` look towards the camera, with their back at `z` 0.05 to 0.25, for a wall behind them
- Machines as in films from around 1980, beige with orange, in the right size beside people: `Terminal` (1.4 high, with keys and green letters), `Tape reels` (a cabinet, 1.9 high), `Button panel` (1.2 wide, 0.8 high)
  and `Air vent` (1.2 wide, 0.8 high). The last two are for a wall, with their back at `z` 0.05 and 0.1. All of them look towards the camera
- Office, in the right size beside people: `Desk` (1.8 wide, 0.77 high), `Office chair` (seat 0.46 up, 1.2 high), `Phone`, `Screen` (0.4 high), `Desk lamp` (0.39 high), `Newspaper` and `Coffee` for the desk, and
  `Blinds` (1.4 wide, 1.6 high, hang them with `y` in `p`). They look towards the camera, and the drawers of `Desk` are behind it, so turn with `"ry": 180` what somebody behind the desk shall see. `Desk lamp` is one of the 8 lamps
- From the 1920s, in the right size beside people: `Lobby` (10 wide, 8 long and 5 high, open towards the camera, with its floor 0.01 up), `Elevator door` (2.4 wide, 2.9 high), `Clock` (1.2 wide, for a wall) and
  `Eagle` (2.1 high, for a pillar or a door). In `Lobby`, the wall at the back is at `z` 4, so `"p": [0, 0, 3.87]` fits `Elevator door`. It has 2 of the 8 lamps.
  `Stepped tower` is 8.7 high, as a toy. Use `size` 5 to 10 for a real one
- In the air: `Cloud` (floats 2.5 above `p`), `Floating shapes` (8 wide)

A place that people have left, with moss, rust, wet concrete and plants in front:

```json
{ "silisium": 1, "S": { "name": "The forsaken station", "w": { "use": "Meadow", "sky": "arctic", "mount": 0.6, "haze": 0.9, "fa": "#6d7a45", "fb": "#39452a" }, "cam": { "yaw": 16, "pitch": 5, "dist": 14, "t": [0.3, 3, 0] },
  "mats": { "Concrete": { "tex": "granite", "a": "#8f8b84", "b": "#67635d", "gloss": 0.15, "shine": "wet", "much": 0.8 } },
  "o": [
  { "group": "Tower", "n": "Tower", "p": [-1, 0, 3], "cover": "moss", "lay": 0.6, "of": [
    { "type": "box", "p": [0, 2.5, 0], "s": [1.8, 2.5, 1.5], "mat": "Concrete" },
    { "type": "box", "p": [0, 5.15, 0], "s": [2.1, 0.15, 1.8], "mat": "Concrete" },
    { "type": "box", "p": [0.9, 1, -1.5], "s": [0.5, 1, 0.06], "mat": { "a": "#4d5a58", "gloss": 0.4, "shine": "worn", "much": 1 } },
    { "add": "Ladder", "p": [-1.2, 1, -1.8] },
    { "add": "Vent", "p": [0.6, 3.5, -1.66] },
    { "add": "Pipes", "p": [-0.3, 0, -1.65] } ] },
  { "add": "Satellite dish", "on": "Tower", "p": [-1.9, 0, 3.2], "size": 0.8, "ry": 20, "cover": "dust", "lay": 0.5 },
  { "add": "Antenna", "p": [4.2, 0, 5] },
  { "add": "Panel", "p": [2.4, 0, 0.6], "rx": -12, "ry": 25, "cover": "moss" },
  { "add": "Bare tree", "p": [-5.5, 0, 2], "ry": 50 },
  { "add": "Rock", "p": [-2.9, 0, -2.5], "size": 1.2, "cover": "moss" },
  { "add": "Bush", "p": [3.7, 0, -1], "size": 1.3 },
  { "add": "Flowers", "p": [0.7, 0, -4.6], "size": 1.2 },
  { "type": "scat", "p": [0, 0, -1], "s": [8, 1, 5], "scat": { "num": 260, "size": 1.1, "vary": 0.6, "v": 5, "of": [{ "add": "Grass tuft" }] } }
] } }
```

Somebody who works late, with light through the blinds:

```json
{ "silisium": 1, "S": { "name": "After hours", "w": { "use": "Studio", "floor": "plain", "fa": "#3a2a22", "frefl": 0.05 }, "cam": { "yaw": -24, "pitch": 11, "dist": 4.2, "t": [0, 0.95, 0.4] }, "o": [
  { "type": "box", "p": [0, 1.5, 2.2], "s": [3.5, 1.5, 0.05], "mat": { "a": "#8f8674", "gloss": 0.1 } },
  { "add": "Blinds", "p": [-1.5, 0.95, 2.1] },
  { "add": "Desk" },
  { "add": "Office chair", "p": [0.1, 0, 0.95] },
  { "add": "Man", "p": [0.1, 0, 0.9], "pose": "Sit", "who": { "top": "long", "topC": "#dfe4ea", "low": "long", "lowC": "#23262e", "shoe": "shoes" } },
  { "add": "Screen", "on": "Desk", "p": [-0.55, 0, 0.1], "ry": 35 },
  { "add": "Desk lamp", "on": "Desk", "p": [0.6, 0, 0.05], "ry": 10 },
  { "add": "Phone", "on": "Desk", "p": [0.3, 0, -0.1], "ry": 180 },
  { "add": "Newspaper", "on": "Desk", "p": [-0.05, 0, -0.15], "ry": 8 },
  { "add": "Coffee", "on": "Desk", "p": [0.72, 0, -0.25] },
  { "type": "sphere", "p": [3.5, 2.6, -4], "s": 0.1, "unseen": true, "light": 3, "reach": 30, "lc": "#ffb070", "spot": { "wide": 45, "through": "blinds" }, "to": [0.3, 1.4, 2], "mat": { "a": "#ffb070", "glow": 1 } }
] } }
```

The lobby of a tower from the 1920s:

```json
{ "silisium": 1, "S": { "name": "The lobby", "w": { "use": "Studio", "floor": "plain", "fa": "#1d1c24" }, "cam": { "yaw": 10, "pitch": 5, "dist": 9, "t": [0.2, 1.9, 0] }, "o": [
  { "add": "Lobby" },
  { "add": "Elevator door", "p": [0, 0, 3.87] },
  { "add": "Clock", "p": [-3.25, 2.1, 3.94] },
  { "add": "Eagle", "p": [3.25, 0, 3.4], "ry": 10 },
  { "add": "Woman", "p": [-1.1, 0, 1], "ry": 150, "who": { "low": "gown", "lowC": "#7a1f2c", "shoe": "shoes" } }
] } }
```

A control room on an old spaceship:

```json
{ "silisium": 1, "S": { "name": "Control room", "w": { "use": "Studio", "floor": "plain", "fa": "#5a544a" }, "cam": { "yaw": -14, "pitch": 8, "dist": 4.6, "t": [0, 1.1, 0.4] }, "o": [
  { "type": "box", "p": [0, 1.4, 1.2], "s": [3.2, 1.4, 0.1], "mat": { "a": "#b5aa90", "gloss": 0.2, "shine": "worn", "much": 0.4 } },
  { "add": "Terminal", "p": [0, 0, 0.5] },
  { "add": "Tape reels", "p": [-1.35, 0, 0.8] },
  { "add": "Tape reels", "p": [-2.25, 0, 0.8] },
  { "add": "Button panel", "p": [1.35, 1, 1.05] },
  { "add": "Air vent", "p": [1.35, 0.1, 1] },
  { "add": "Woman", "p": [0.78, 0, 0], "ry": 205, "who": { "top": "long", "topC": "#c8b58a", "low": "long", "lowC": "#5b5340", "shoe": "shoes" } },
  { "type": "sphere", "p": [0.5, 2.7, -1], "s": 0.1, "unseen": true, "light": 1.2, "lc": "#ffd9a8", "reach": 10, "mat": { "a": "#ffd9a8", "glow": 1 } }
] } }
```

### Colors on ready objects

`mat` does nothing beside `add`. Use `colors`, with the names of the pieces:

```json
{ "silisium": 1, "S": { "name": "Autumn", "w": "Meadow", "cam": { "yaw": 12, "pitch": 9, "dist": 9, "t": [0, 1.3, 0] }, "o": [
  { "add": "House", "p": [-1.5, 0, 1], "size": 1.6, "colors": { "Walls": "#7d2b22", "Roof": "#3a3f46", "Door": "Gold" } },
  { "add": "Pine", "p": [1.7, 0, 1.5], "size": 1.5, "colors": { "Needles": "#b8641e" } },
  { "add": "Bush", "p": [1, 0, -1.6], "colors": { "Leaves": "#7a2a2c" } },
  { "add": "Pipes", "p": [3.4, 0, 0.5], "ry": -20, "colors": { "Pipes": "#2f5a78", "Wheel": { "a": "#e0b030", "gloss": 0.7 } } }
] } }
```

- A color changes only the color. Darker spots and the like become a shade of the new one, but what had another color, such as rust or the red stripes of `Lighthouse`, stays.
- The name of a material, such as `"Gold"` or one of your own, replaces all of the material. An object changes only what is in it, such as `a`, `b` and `gloss`, and can have `use`.
- People have `who` and `cloth` instead. What is in a `group` or one of your own `parts` has its colors on the shapes inside.

The pieces that have names:

- `Column`: `Stone`
- `Portal`: `Stone`
- `Room`: `Walls`, `Ceiling`, `Window`
- `Temple`: `Stone`
- `Stairs`: `Stone`
- `Podium`: `Stone`
- `Obelisk`: `Stone`, `Top`
- `Floating shapes`: `Gold`, `Chrome`
- `House`: `Walls`, `Roof`, `Door`, `Trim`, `Windows`, `Chimney`, `Bushes`, `Stone`, `Knob`
- `Pine`: `Needles`, `Trunk`
- `Palm`: `Leaves`, `Trunk`, `Coconuts`, `Sand`
- `Cactus`: `Cactus`, `Flower`, `Middle`, `Sand`, `Stones`
- `Mushroom`: `Caps`, `Stems`, `Grass`
- `Mountain`: `Peaks`, `Grass`, `Trees`
- `Volcano`: `Mountain`, `Fire`, `Sparks`, `Smoke`, `Stones`
- `Cloud`: `Cloud`
- `Campfire`: `Fire`, `Embers`, `Logs`, `Ends`, `Stones`, `Ash`
- `Lighthouse`: `Tower`, `Roof`, `Lamp`, `Glass`, `Metal`, `Railing`, `Door`, `Windows`, `Knob`, `Stones`
- `Windmill`: `Walls`, `Roof`, `Sails`, `Wood`, `Base`, `Trim`, `Windows`, `Knob`
- `Sailboat`: `Hull`, `Sail`, `Front sail`, `Deck`, `Trim`, `Windows`, `Flag`
- `Crystals`: `Ice`, `Violet`, `Neon`, `Stones`
- `Waterfall`: `Water`, `Foam`, `Plants`, `Stones`
- `Bare tree`: `Bare tree`
- `Bush`: `Twigs`, `Leaves`
- `Grass tuft`: `Grass`
- `Flowers`: `Stems`, `Petals`, `Middles`
- `Rock`: `Rock`
- `Panel`: `Plates`, `Dark`, `Button`, `Bolts`
- `Pipes`: `Pipes`, `Wheel`
- `Vent`: `Frame`, `Inside`, `Slats`
- `Antenna`: `Lamp`, `Mast`
- `Ladder`: `Ladder`
- `Landing leg`: `Leg`, `Piston`
- `Satellite dish`: `Dish`, `Mount`
- `Desk`: `Wood`, `Front`, `Edge`, `Feet`, `Leather`, `Handles`
- `Office chair`: `Leather`, `Base`, `Wheels`
- `Phone`: `Phone`, `Keys`, `Display`, `Receiver`, `Cord`
- `Screen`: `Case`, `Stand`, `Glass`, `Letters`, `Light`
- `Desk lamp`: `Brass`, `Shade`, `Lamp`
- `Newspaper`: `Paper`, `Ink`, `Photo`, `Town`
- `Coffee`: `Saucer`, `Cup`, `Coffee`
- `Blinds`: `Rails`, `Slats`, `Cords`
- `Lobby`: `Floor`, `Walls`, `Pillars`, `Gold`, `Sun`, `Lamps`, `Light`
- `Elevator door`: `Frame`, `Shaft`, `Left door`, `Right door`, `Left sun`, `Right sun`, `Dial`, `Marks`, `Gold`, `Buttons`
- `Clock`: `Rays`, `Face`, `Ring`, `Marks`, `Hands`
- `Stepped tower`: `Walls`, `Trim`, `Windows`, `Lit windows`, `Spire`
- `Eagle`: `Base`, `Eagle`, `Eyes`, `Gold`
- `Terminal`: `Desk`, `Hood`, `Back`, `Glass`, `Letters`, `Dark`, `Keys`, `Special keys`, `Slots`, `Stripe`, `Lights`
- `Tape reels`: `Foot`, `Cabinet`, `Panel`, `Reels`, `Tape`, `Hubs`, `Rollers`, `Buttons`, `Lights`, `Stripe`, `Slots`
- `Button panel`: `Plate`, `Dark`, `Buttons`, `Red buttons`, `Lit buttons`, `Knobs`, `Lines`, `Needles`, `Dials`, `Stripe`
- `Air vent`: `Frame`, `Inside`, `Slats`, `Bolts`, `Sign`, `Letters`

## Things on other things

Give something a name with `n`, and let others be `on` it. Then the height is right, also on terrain and on models:

```json
{ "silisium": 1, "S": { "name": "Lighthouse on a hill", "w": "Meadow", "cam": { "yaw": 15, "pitch": 9, "dist": 15, "t": [0, 2, 0] }, "o": [
  { "type": "land", "n": "Hill", "p": [0, 1, 6], "s": [9, 1.4, 7], "land": { "k": "hills", "v": 4, "n": 2, "r": 0.4 }, "mat": { "tex": "ground", "a": "#5d8f3f", "b": "#77706c", "c": "#a8c070", "rock": 0.6, "snow": 1 } },
  { "add": "Lighthouse", "on": "Hill", "p": [1.5, -0.1, 6], "size": 1.3 },
  { "type": "scat", "on": "Hill", "scat": { "num": 30, "size": 0.5, "vary": 0.4, "of": [{ "add": "Pine" }] } },
  { "type": "box", "n": "Table", "p": [-1, 0.5, -3], "s": [0.8, 0.5, 0.5], "mat": "Wood" },
  { "type": "box", "n": "Book", "on": "Table", "p": [-1.2, 0, -3], "s": [0.2, 0.05, 0.28], "ry": 20, "mat": { "a": "#a02030" } },
  { "type": "sphere", "on": "Book", "s": 0.12, "mat": "Gold" }
] } }
```

- `x` and `z` in `p` are as usual, and `y` is how far above it is. -0.1 is a little down in it, which is good for a house or a tree on a slope. Without `p` it is in the middle.
- Ready objects, people and groups have a name already, such as `House`, and `n` gives them another. If several have the same name, it is on the one that is below.
- It is on the highest surface there. So with `"on": "Room"` something is on top of the walls. Use the floor, without `on`, for what is inside.
- Both must be in the same list: both in `o`, or both in the `of` of one group. To `on` in `wear`, other rules apply, see [Clothes of your own](#clothes-of-your-own).
- A `scat` with `on` covers all of it, and needs no `p` and `s`.
- In a video it has the height from second 0. So put what should follow a moving thing in the same group as that.

## Places in the picture

`"framed": [0.25, 0.3], "away": 30` instead of `p` puts the middle of something at that place in the picture, 30 meters from the camera. `[0, 0]` is the top left corner,
`[1, 1]` the bottom right and `[0.5, 0.5]` the middle. It is good for what is in the air or far away, and for something near in a corner:

```json
{ "silisium": 1, "S": { "name": "Balloons over the lake", "w": "Lagoon", "cam": { "yaw": 20, "pitch": 6, "dist": 12, "t": [0, 2, 0] }, "o": [
  { "add": "Sailboat", "p": [0, 0, 0] },
  { "type": "sphere", "n": "Red balloon", "framed": [0.2, 0.25], "away": 20, "s": [1.2, 1.5, 1.2], "mat": { "a": "#c03030", "gloss": 0.3 } },
  { "type": "sphere", "n": "Far balloon", "framed": [0.8, 0.2], "away": 45, "s": [1.2, 1.5, 1.2], "mat": { "a": "#e0b030", "gloss": 0.3 } }
] } }
```

- The scene needs a `cam`, and it can use `look`, but not at something with `framed`. In a video it is the place at second 0.
- Without `away` it is as far away as the `dist` of the camera. A number below 0 or above 1 is outside the picture, which is good for something that is only partly in it.
- It is worked out once, when the scene is opened, and is an ordinary `p` after that. So it stays where it is if you move the camera in the program.
- It does not look for the ground. For what should stand on something, use `p` or `on`.
- Steps in `move` count from that place: `"move": [{ "sec": 3, "p": [0, 2, 0] }]` goes 2 meters up.
- It is only for what is in `o` of the scene, and not for what is inside a `group`. For a `row` or a `ring`, put it in a `group` and give `framed` to the group.

## Rows, circles and grids

Anything can have `row` or `ring`, so what is repeated exactly is written once: windows, columns, bolts, fence posts, chairs around a table.

```json
{ "silisium": 1, "S": { "name": "Round temple and a wall", "w": "Marble Hall", "cam": { "look": ["Columns", "Roof", "Wall"], "fill": 0.9, "yaw": 15, "pitch": 4 }, "o": [
  { "type": "cyl", "n": "Columns", "p": [0, 1.5, 0], "s": [0.15, 1.5, 0.15], "mat": "Marble", "ring": { "num": 12, "r": 2 } },
  { "type": "dome", "n": "Roof", "p": [0, 3.6, 0], "s": [2.3, 0.6, 2.3], "mat": "Gold" },
  { "add": "Woman", "p": [0, 0, 0], "ring": { "num": 3, "r": 0.7 }, "who": { "top": "long", "low": "gown", "shoe": "shoes" } },
  { "type": "box", "n": "Wall", "p": [6, 2, 2], "s": [2.5, 2, 0.2], "mat": "Brick" },
  { "type": "box", "p": [4.4, 0.9, 1.8], "s": [0.3, 0.4, 0.05], "mat": { "a": "#ffe0a0", "glow": 0.9 }, "row": { "num": [5, 3], "step": [[0.8, 0, 0], [0, 1.1, 0]] } }
] } }
```

- In `row`, `num` is how many, and `step` how far it is from one to the next, as `[x, y, z]`. The first is at `p`. For a grid, give two or three of both, as the windows above.
- In `ring`, `p` is the middle of the circle, and `r` how far out they are. The first is closest to the camera, and all look out. `"turn": false` lets all look the same way, and
  `"ry": 180` lets them look in, such as chairs around a table.
- With both, there is a ring at each place in the row, such as windows around a tower, floor by floor.
- The circle lies flat. For one that stands, such as bolts on a wheel, put it in a `group` with `"rx": 90`.
- Each one counts as a shape of its own, and a scene has room for 1,000. If it is made of several, put it in [`parts`](#parts-of-your-own) first. For hundreds of trees or stones use `scat`, which also puts them in no order.
- They can have `move`, and all do the same. With `on`, each one finds its own height.

## Parts of your own

What you need many times and is more than one shape can be made once, in `parts` beside `o`, and then placed with `add`, as the ready objects. Use it for windows, balconies, seats, engines and lamp posts.
It is stored once, and each copy counts as **one** shape however many it has, so there is room for hundreds.

```json
{ "silisium": 1, "S": { "name": "The office tower", "w": { "use": "Neon Street", "city": 0.6 }, "cam": { "look": "Tower", "fill": 0.85, "yaw": -32, "pitch": 4 },
  "mats": { "Stone": { "tex": "granite", "a": "#8a8078", "b": "#5f5750", "gloss": 0.3 } },
  "parts": {
    "Window": [
      { "type": "box", "p": [0, 0.5, 0], "s": [0.36, 0.45, 0.02], "mat": { "a": "#ffd890", "glow": 0.7 } },
      { "type": "box", "p": [0, 0.5, -0.04], "s": [0.02, 0.45, 0.03], "mat": "Brass" },
      { "type": "box", "p": [0, 0.02, -0.08], "s": [0.44, 0.04, 0.1], "mat": "Stone" },
      { "type": "box", "p": [0, 0.99, -0.05], "s": [0.44, 0.04, 0.07], "mat": "Stone" } ],
    "Floor": [
      { "add": "Window", "p": [-1.5, 0.3, -2.02], "row": { "num": 4, "step": [1, 0, 0] } },
      { "add": "Window", "p": [2.02, 0.3, -1.5], "ry": -90, "row": { "num": 4, "step": [0, 0, 1] } },
      { "type": "box", "p": [0, 0.08, 0], "s": [2.08, 0.08, 2.08], "mat": "Stone" } ] },
  "o": [
    { "group": "Tower", "of": [
      { "type": "box", "p": [0, 7, 0], "s": [2, 7, 2], "mat": { "use": "Stone", "a": "#4a4f5c", "b": "#3a3e49" } },
      { "add": "Floor", "p": [0, 0, 0], "row": { "num": 10, "step": [0, 1.4, 0] } } ] },
    { "type": "box", "p": [-7, 2.8, 4], "s": [2, 2.8, 2], "mat": "Stone" },
    { "add": "Floor", "p": [-7, 0, 4], "row": { "num": 4, "step": [0, 1.4, 0] } }
] } }
```

- Make the part around 0, 0, 0, as a `group`. That point comes to `p`, and `size`, `rx`, `ry` and `rz` turn and resize it from there. So put 0, 0, 0 where it is fastened, such as the back of a window.
- A part can have shapes, groups, models, ready objects, people, effects and other parts in it, up to 300 shapes in all, but not `scat`.
- Copies can have `row`, `ring`, `on`, `n` and `move`, and be in groups. What is inside a part stands still.
- All copies look the same. For another color, make another part. With `cover` or `blink` beside `add`, that copy becomes ordinary shapes, which count one by one, so for many it is better to
  write `cover` inside the part.
- Lamps and effects in a part shine in the first 100 copies, and a scene has room for 8 lamps. Use `glow` for lit windows.
- A name that is there already, such as `Column`, is replaced in this scene.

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
- Models with the same `points`, `faces` and `round` are stored once, so many equal ones cost little. Let only `p`, `size`, the angles and `mat` differ:
  `{ "type": "model", "p": [3, 0, 0], "size": 2, "mat": "Gold", "points": [the same], "faces": [the same] }`.

### Models from outlines

Many things need no list of faces. A `model` can have one of these instead of `points` and `faces`:

| Field  | What it makes                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| `flat` | A flat drawing that faces the camera, as a list of `[x, y]` around its edge. `deep` is how thick it is, 0.1 without it. For signs, walls with a gable, arrows, fins and gears |
| `pipe` | A pipe through the points `[x, y, z]`. `r` is its radius, or a list with one for each point. `"joined": true` joins the end to the start. For handrails, cables, frames and horns |
| `hull` | A skin over several outlines, each a list of `[x, y, z]`, such as the ribs of a ship. All have as many points. The first and the last can be a single point, a tip. For boats, cars, planes and bottles |
| `truss` | A lattice of thin bars between two points, `[[x, y, z], [x, y, z]]`. `wide` is how wide it is, 1 without it, or a list with one for each end, for a mast that gets narrower. For cranes, masts, towers, bridges and roofs of halls |

```json
{ "silisium": 1, "S": { "name": "By the harbor", "w": "Lagoon", "cam": { "look": ["Boat", "House"], "fill": 0.9, "yaw": 25, "pitch": 12 }, "o": [
  { "type": "model", "n": "Boat", "p": [0, 0, 0], "ry": 70, "mat": "Lacquered wood", "hull": [
    [[-0.5, 0.7, -1.6], [-0.35, 0, -1.5], [0.35, 0, -1.5], [0.5, 0.7, -1.6]],
    [[-0.8, 0.65, 0], [-0.5, -0.1, 0], [0.5, -0.1, 0], [0.8, 0.65, 0]],
    [[-0.5, 0.75, 1.2], [-0.25, 0, 1.1], [0.25, 0, 1.1], [0.5, 0.75, 1.2]],
    [[0, 1, 2.2]] ] },
  { "type": "model", "n": "Rail", "p": [0, 0, 0], "ry": 70, "r": 0.03, "mat": "Brass", "pipe": [[-0.5, 0.7, -1.5], [-0.5, 1.1, -1.5], [0.5, 1.1, -1.5], [0.5, 0.7, -1.5]] },
  { "type": "model", "n": "House", "p": [3.5, 0, 3], "deep": 2.5, "mat": "Brick", "flat": [[-1, 0], [1, 0], [1, 1.6], [0, 2.5], [-1, 1.6]] },
  { "type": "model", "p": [3.5, 1.5, 1.7], "deep": 0.06, "mat": "Gold", "flat": [[0, 0.3], [0.08, 0.1], [0.29, 0.09], [0.12, -0.04], [0.18, -0.24], [0, -0.12], [-0.18, -0.24], [-0.12, -0.04], [-0.29, 0.09], [-0.08, 0.1]] }
] } }
```

- A `truss` has 4 long bars, or 3 with `"sides": 3`. `r` is their radius, 4 % of `wide` without it, and the bars between them are a little thinner. `num` is how many parts it is split in, 1 to 200. Without it
  they are about as long as they are wide. All of it is one shape, such as a mast that is 20 meters tall:
  `{ "type": "model", "n": "Mast", "mat": "Brushed steel", "truss": [[0, 0, 0], [0, 20, 0]], "wide": [1.2, 0.5] }`.
- They have `p`, `size`, the angles, `mat` and `round` as other models. `round` 1 or 2 makes a hull soft, and a pipe with few points bend softly. It also gets a little thinner.
- Write an outline in order around the edge, and do not let it cross itself. Which way around does not matter, or where it starts. It closes by itself.
- An outline has no holes. For a wall with a window, use several boxes around the hole, or put a dark window in front.
- A list can have up to 200 points. A circle looks good with 24.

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

### Poses of your own

`pose` can also be an object with degrees for each joint. It starts from `use`, or `Stand` without it, and you write only the joints that differ:
`"pose": { "use": "Sit", "arm.r": { "forward": 90, "out": 10 }, "elbow.r": 40, "head": { "turn": 30 } }`

| Joint   | Words, and how far they go                                                                 |
| ------- | ------------------------------------------------------------------------------------------ |
| `head`  | `down` -50 to 60, where less than 0 looks up, `turn` -80 to 80, `lean` -40 to 40           |
| `chest` | `forward` -30 to 90, `turn` -60 to 60, `lean` -40 to 40                                    |
| `arm`   | `forward` -60 to 180, `out` to the side -20 to 175, `twist` -90 to 90                      |
| `elbow` | `bend` 0 to 150, `out` 0 to 130, `twist` -90 to 90                                         |
| `hand`  | `bend` -80 to 80, `side` -30 to 30, `twist` -90 to 90                                      |
| `leg`   | `forward` -45 to 130, `out` -20 to 85, `twist` -60 to 60                                   |
| `knee`  | `bend` 0 to 150                                                                            |
| `foot`  | `down` -30 to 60, `twist` -40 to 40                                                        |

- `.l` is the person's own left side and `.r` the right, as in `elbow.r`. Without them it is both, and both sides do the same as in a mirror. A person who faces the camera has the
  right arm to the left in the picture.
- More than 0 in `turn` and `lean` is towards the person's own right.
- A number alone is the first word: `"knee": 90` is `{ "bend": 90 }`. A joint you write gets 0 for the words you leave out.
- An elbow with `bend` brings the hand forward. With the arm `out` to the side, `out` in the elbow brings the hand up instead, as when somebody waves or shows their muscles.
- `twist` swings an arm or a leg that points ahead in towards the middle, and out with less than 0.
- The arms hang down at 0. Straight ahead is `forward` 90, straight up `forward` 180, and straight out `out` 90. The legs are the same.
- The lowest foot is always at the height of `p`. Somebody in the pose `Sit` has the seat 0.45 above that, so a chair with a seat at 0.45 fits a grown-up. Put the chair a little behind them.
- To lie on the back, give the person `"rx": 90` and `"p": [x, 0.13, z]`. The feet are then at `p`, and the head points away from the camera. On the stomach it is `"rx": -90`.

Some to start from: **think** `{ "elbow.r": 130, "arm.r": { "forward": 30 }, "head": { "down": 15 } }`, **bow** `{ "chest": { "forward": 50 }, "head": { "down": 20 } }`, **hold something
with both hands** `{ "arm": { "forward": 40 }, "elbow": 60 }`, **kick** `{ "leg.r": { "forward": 70 }, "arm": { "out": 50 } }`.

### Change pose in a video

Put `pose` in the steps of `move`, by name or with joints. The arms and legs go softly from one pose to the next:

```json
{ "silisium": 1, "S": { "name": "Gets up and waves", "w": "Meadow", "long": 7, "cam": { "yaw": 20, "pitch": 6, "dist": 4.5, "t": [0, 0.95, 0] }, "o": [
  { "type": "rbox", "p": [0, 0.22, 0.08], "s": [0.3, 0.22, 0.25], "edge": 0.2, "mat": "Wood" },
  { "add": "Man", "p": [0, 0, 0], "pose": "Sit", "who": { "top": "long", "low": "long", "shoe": "shoes" }, "move": [
    { "sec": 1 },
    { "sec": 1.6, "pose": { "use": "Sit", "chest": { "forward": 35 } } },
    { "sec": 2.6, "p": [0, 0, -0.45], "pose": "Stand" },
    { "sec": 3.4, "pose": { "arm.r": { "out": 85 }, "elbow.r": { "out": 50 } } },
    { "sec": 3.8, "pose": { "arm.r": { "out": 85 }, "elbow.r": { "out": 105 } } },
    { "sec": 4.2, "pose": { "arm.r": { "out": 85 }, "elbow.r": { "out": 50 } } },
    { "sec": 4.6, "pose": { "arm.r": { "out": 85 }, "elbow.r": { "out": 105 } } },
    { "sec": 5.6, "pose": "Stand" },
    { "sec": 6.5, "pose": { "chest": { "forward": 45 }, "head": { "down": 15 } } }
  ] }
] } }
```

- The person starts in the `pose` outside `move`. A step without `pose` keeps the one before, so a step with only `sec` makes them wait.
- Each pose starts from `use` or `Stand`, and not from the step before. Write all the joints that should stay bent.
- Calm movements take 0.6 to 1.2 seconds, quick ones 0.2 to 0.4. Something that is repeated all the time, such as waving, can have `again`. If it is only for a while, write its steps each time.
- In `Sit`, the feet are 0.45 in front of the hips. When somebody gets up, let `p` go that far ahead, so the feet stay where they are, and the other way when they sit down.
- A jump is a pose with bent knees, a step with a higher `y` in `p`, and bent knees again on the ground.
- Use either `act` or poses in `move` for a person, and not both. The clothes follow by themselves.

### Clothes of your own

There are two ways, and they work together. **First choice**: take the ready clothes, which always fit, and make them of something else with `cloth`. `top`, `low` and `shoe` in it are materials as
in `mat`, also with your own `svg` or a `logo`. A dress is `"low": "gown"`, and `skirt` is a short one.

**What is not there**, such as hats, capes, bags, belts, armor and wide skirts, goes in the list `wear`. Each is a shape, a `model`, or several shapes in `of`:

```json
{ "silisium": 1, "S": { "name": "Own clothes", "w": "Studio", "cam": { "yaw": 0, "pitch": 5, "dist": 4, "t": [0, 0.95, 0] }, "o": [
  { "add": "Man", "p": [-1.35, 0, 0], "ry": -15, "who": { "top": "long", "low": "long", "shoe": "shoes" }, "pose": { "arm.r": { "out": 35 }, "elbow.r": 100 },
    "cloth": { "low": "Denim", "top": { "svg": "<svg viewBox='0 0 256 256'><rect width='256' height='256' fill='#f0e8d8'/><path d='M0 32H256M0 96H256M0 160H256M0 224H256' stroke='#c02838' stroke-width='26'/></svg>" } },
    "wear": [{ "n": "Hat", "on": "hat", "size": 1.2, "up": 0.03, "of": [
      { "type": "cyl", "p": [0, 0.01, 0], "s": [0.17, 0.01, 0.17], "mat": { "a": "#20202a" } },
      { "type": "cyl", "p": [0, 0.12, 0], "s": [0.11, 0.11, 0.11], "mat": { "a": "#20202a" } },
      { "type": "cyl", "p": [0, 0.04, 0], "s": [0.114, 0.02, 0.114], "mat": { "a": "#b02030" } }] }] },
  { "add": "Woman", "p": [-0.45, 0, 0], "ry": 10, "who": { "top": "tee", "low": "none", "shoe": "shoes", "hair": "tail" },
    "cloth": { "top": { "a": "#f0f0f0", "logo": { "on": "front", "size": 0.5, "svg": "<svg viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#e03030'/></svg>" } } },
    "wear": [{ "n": "Skirt", "on": "low", "type": "turn", "s": [0.3, 0.25, 0.3], "mat": { "use": "Cotton", "a": "#2f5fa0" },
      "turn": { "smooth": true, "p": [[1, -1], [0.9, -0.5], [0.75, 0], [0.55, 0.6], [0.45, 1]] } }] },
  { "add": "Boy", "p": [0.45, 0, 0], "ry": 140, "who": { "top": "long", "low": "long", "shoe": "shoes" },
    "wear": [{ "n": "Backpack", "of": [
      { "type": "rbox", "p": [0, 1.25, 0.24], "s": [0.16, 0.22, 0.09], "edge": 0.5, "mat": { "a": "#2c7a50" } },
      { "type": "rbox", "p": [0, 1.16, 0.35], "s": [0.12, 0.09, 0.04], "edge": 0.5, "mat": { "a": "#e0a030" } }] }] },
  { "add": "Man", "p": [1.45, 0, 0], "ry": 150, "pose": "Run", "who": { "top": "long", "low": "long", "shoe": "shoes" },
    "wear": [{ "n": "Cape", "type": "model", "round": 2, "mat": { "use": "Silk", "a": "#a01828" },
      "points": [[-0.2, 1.47, 0.1], [0.2, 1.47, 0.1], [0.32, 0.9, 0.28], [-0.32, 0.9, 0.28], [0.42, 0.25, 0.38], [-0.42, 0.25, 0.38],
        [-0.2, 1.47, 0.13], [0.2, 1.47, 0.13], [0.32, 0.9, 0.31], [-0.32, 0.9, 0.31], [0.42, 0.25, 0.41], [-0.42, 0.25, 0.41]],
      "faces": [[0, 1, 2, 3], [3, 2, 4, 5], [6, 7, 8, 9], [9, 8, 10, 11], [0, 1, 7, 6], [5, 4, 10, 11], [0, 3, 9, 6], [3, 5, 11, 9], [1, 2, 8, 7], [2, 4, 10, 8]] },
      { "n": "Belt", "type": "tube", "p": [0, 0.99, -0.02], "s": [0.19, 0.03, 0.16], "edge": 0.1, "mat": "Gold" }] }
] } }
```

- **With `on`** it is put in place and made the right size by itself, so only its form matters. `on` is `hat` (on top of the head), `head` (around it, such as a helmet), `top`, `low`, `all` (the whole
  body) or `feet` (both shoes). Change it with `size`, where 1 is as it fits, and `up`, `ahead` and `side` in meters. A hat that sits too high needs a lower `up`.
- **Without `on`** it stays just where you make it, around a grown-up who stands straight at `[0, 0, 0]` and looks towards less `z`, with the arms down. Children get it smaller. Use it for bags, capes,
  belts and badges. The top of the head is at `y` 1.8, the eyes 1.67, the shoulders 1.45, the chest 1.3, the waist 1, the hands 0.8, the knees 0.5. The chest goes 0.19 to
  each side, back to `z` 0.11 and ahead to -0.17. The hands are at `x` 0.25 and -0.25.
- It follows the body in every pose and movement. Always make it for the straight body, and not for the pose.
- Leave 1 to 2 cm of air. If skin shows through, use `"looser": 0.15`.
- A `turn` is good for skirts, since it has many points up and down and bends well. Use `low` `none` under a skirt. Close to the hands, keep it narrower than 0.2 from the middle, or it follows the hands.
- Things with sleeves or legs are hard to make. Use the ready ones with `cloth` for shirts, sweaters, jackets, trousers and shorts.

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
- **How it gets there**: a step can have `how`. `soft` starts and stops softly at just this step, `straight` goes evenly, `drop` goes faster and faster until it
  hits, `bounce` falls and bounces three times, and `spring` goes a little too far and swings back:
  `"move": [{ "sec": 0.8, "p": [0, 0.3, 0], "how": "drop" }]`. It works for places, turns, poses, colors and `film`.
- **Repeat**: `"again": true` beside `move` lets the steps start over until the video ends, for wheels, waving and blinking lamps. Give the video a `long`:
  `{ "type": "cyl", "p": [0, 1, 0], "s": [1, 0.1, 1], "rz": 90, "again": true, "move": [{ "sec": 2, "rx": 360 }] }` turns once every 2 seconds. Let the last step be
  as the start, or a whole turn from it. If not, it jumps back. It starts softly the first time, and then goes evenly.
- **Wheels**: build a car with its front towards `z`, and give each wheel `"rz": 90`, so that it stands. Then it rolls forward when `rx` grows, by 360 × distance /
  (6.28 × radius). Turn the whole group with `ry`: 90 drives to the right in the picture, -90 to the left, 180 towards the camera and 0 away.
- Inside a group, `p` is from the middle of the group, also in `move`. So a wheel turns by itself, and follows the car.
- A shape or a model can also change its colors `a` and `b`, and its `glow`. Size cannot change.
- People can change pose: a step can have `pose`, see below. Or they can have `act`: `walk`, `run`, `wave`, `dance`, `jump` or `talk`, all the time. `fast` is 0.2 to 3, where 1 is normal. Those who walk and run go the way they look by themselves, 1.3
  and 3.4 meters a second for a grown-up, unless they have `move`.
- `film` is the camera at some seconds, with the same fields as `cam`. Leave it out for a camera that stands still.
- With `look`, the camera finds where the thing is at each of those seconds: `"film": [{ "sec": 0, "look": "Cart", "fill": 0.3, "yaw": 20 }, { "sec": 6, "fill": 0.7 }]` follows the cart and comes closer.
  It goes on in the next steps, until one has another `look`, or `t` or `dist`. Between the steps it goes straight, so give something that turns or bounces a step for each second.
- `long` is how many seconds the video is. Without it, it ends at the last step. 5 to 12 seconds is good.
- Each thing has steps of its own, so they do not have to happen at the same seconds. One thing can have 1,000, and each eighth of a turn needs one, or each 15 degrees for what turns around something else than its middle.
- Effects such as smoke and fire move by themselves. What is copied with `scat` or is inside `parts` cannot move.

Tell the user to press **Animate** in the app to see it, and then **Make video**. In the same window, **Contact sheet** gives 12 small pictures of it in one. If they send you that
picture, look at it from left to right and line by line, with the second on each, and correct what is wrong. If you can run the app yourself, this makes it:
`silisium-3d --sheet scene.silisium.json sheet.png`.

## Effects

`{ "type": "fx", "fx": "smoke", "p": [0, 1.5, 0] }`. `p` is the center. `s` is half the size, and you can leave it out for the usual size.

- Fire and action: `flames`, `embers`, `sparks`, `flash`, `explosion`, `fireball`, `blast`, `muzzle`, `tracers`, `shockwave`, `debris`, `splatter`, `welding`, `rocket`, `speed`, `hole`
- Nature: `smoke`, `curl` (thin smoke that curls), `fog`, `dust`, `motes` (dust in a beam of light), `steam`, `snow`, `rain`, `lightning`, `leaves`, `sand`, `splash`, `bubbles`, `underwater`, `fireflies`, `aurora`, `meteor`
- Magic and space: `magic`, `circle`, `portal`, `wisps`, `heal`, `poison`, `galaxy`, `warp`, `hologram`, `field`, `arcs`, `data`
- Show: `laser`, `beams`, `confetti`, `fireworks`, `papers` (sheets of paper in the air and on the floor)

Smoke from a cigar, a candle that went out, or a cup: `{ "type": "fx", "fx": "curl", "p": [0, 1.75, 0] }`. It starts at the middle of its underside, so with the usual size,
which is 1.5 high, `p` is 0.75 above what smokes. It is seen best in front of something dark.

A beam through a window in a dark room, with dust that floats in it: `{ "type": "fx", "fx": "motes", "p": [0, 1.8, 0], "rz": 30 }`. It comes from the top of its box, and `rz` 30
lets it come from the left. It does not light up anything, so put a lamp where it ends, or use a lamp with `spot` at the top of it.

A street after a parade, or a trading floor: `{ "type": "fx", "fx": "papers", "p": [0, 1.7, 0], "s": [5, 1.7, 4] }`. The sheets stay as large in a larger box.

To change an effect, write `fx` as an object, where `k` is its name. Then it must have `s` too:
`{ "type": "fx", "p": [0, 1.5, 0], "s": [0.7, 1.5, 0.7], "fx": { "k": "smoke", "a": "#303030", "b": "#707070", "n": 1.5 } }`. `a` and `b` are its colors, `n` how much there is of it,
0.1 to 4, `r` how large the dots are, 0.1 to 4, `s` how strong it is, 0 to 4, and `v` another variation, 1 to 999. 1 is normal, and what you leave out is as usual.

## Many copies

For a forest or a field of stones, use one `scat`. `p` and `s` are the area, `num` how many, `size` how large, `vary` how much they differ, 0 to 1, `v`
another variation, and `of` what is copied, standing at `[0, 0, 0]`. People cannot be copied like this.
`num` is up to 4,000, and all of them count as one shape. `"lean": true` tilts them with the ground, which is good for stones but not for trees.

```json
{ "silisium": 1, "S": { "name": "Forest", "w": "Winter Night", "cam": { "yaw": -10, "pitch": 6, "dist": 7, "t": [0, 1.5, 1] }, "o": [
  { "type": "scat", "p": [0, 0, 14], "s": [14, 1, 9], "scat": { "num": 80, "size": 1.5, "vary": 0.4, "v": 2, "of": [{ "add": "Pine" }] } },
  { "add": "House", "p": [0, 0, 2], "size": 1.6 },
  { "type": "sphere", "p": [-2.5, 0.4, -1], "s": [0.4, 0.4, 0.4], "light": 1, "lc": "#ffb060", "mat": { "a": "#ffd090", "glow": 1 } }
] } }
```

**Along a path, and off the road**: `along` has the points of a path instead of `s`, and `wide` is how many meters it is from side to side. `not` is the name of something the copies stay off,
or a list of names. Both are written beside `scat`, as `on` is:

```json
{ "silisium": 1, "S": { "name": "Road through the wood", "w": "Meadow", "cam": { "yaw": 0, "pitch": 14, "dist": 16, "t": [1, 0.5, 6] }, "o": [
  { "type": "box", "n": "Road", "p": [0, 0.02, 10], "s": [1.5, 0.02, 20], "mat": { "a": "#4a4d57", "gloss": 0.2 } },
  { "type": "scat", "n": "Trees", "p": [0, 0, 14], "s": [14, 1, 14], "not": "Road", "scat": { "num": 120, "size": 1.2, "vary": 0.4, "of": [{ "add": "Pine" }] } },
  { "type": "scat", "n": "Stones by the road", "along": [[2.1, 0, -6], [2.1, 0, 28]], "wide": 0.6, "scat": { "num": 60, "size": 0.25, "v": 3, "of": [{ "add": "Rock" }] } }
] } }
```

- The points are measured from `p`, which is the middle of the scene without it. A path is at most 100 meters, and has up to 100 points.
- Without `on`, the copies are as high as the path, so it can go up a ramp. With `on`, they stand on what is there.
- `not` keeps them from being over, under or at the side of it, seen from above. They never stand inside shapes, and two `scat` keep apart, also without `not`.
- What is in `not` must be in the same list, and cannot move.

## Check the scene

If you can run the program, this tells what is wrong in a scene, without making a picture:

```
silisium-3d --check scene.silisium.json
```

- **Wrong, and must be corrected** is names that are not there, models with faces that do not fit, what is over 100 meters, fields that do nothing beside `add` or `group`, and the like. Then the program ends with code 1, and otherwise with 0.
- **Look at this** is things that float above the floor, are inside something else, are under the floor, or are never in the picture. It can be as it should, such as a lamp
  in the air. Each has its name and the middle of it, so give things a name with `n`. What is in the same `group` is not compared with each other, and what moves is only
  checked for being in the picture.
- **What it costs on this computer** is how many shapes and triangles there are, how much memory a render takes, about how long, and what takes the most of it. If it is a thing that is
  small in the picture, make it simpler. For a video it is told for all of it.

A video that is made with `silisium-3d --render scene.silisium.json video.webm` and stopped goes on where it was when you run the same command again, if the scene is the same. Until it is ready, its pictures are in `video.webm.kept`.

Then make a small picture with `silisium-3d --draft scene.silisium.json picture.png`, and look at it. It is quick, since it has no smooth edges and no soft
shadows, and the scene stays as it is. `--render` instead of `--draft` makes the finished one.

If the user has the scene open in the program, it opens again by itself each time you save the file, seen from where the user left the camera. If you change `cam`, your
camera is used. So save the whole file each time, under the same name.

Without the program, this does the same through Firefox or Chrome, without a window. It needs [Node.js](https://nodejs.org) and a copy of
[the project](https://github.com/GGV7373/Silisium_3D), and is run in its folder:

```
node tools/render.js --draft scene.silisium.json picture.png
node tools/render.js --sheet scene.silisium.json sheet.png
node tools/render.js scene.silisium.json picture.png
```

It also tells what is wrong in the scene, as `--check` does, but not what floats or what the render costs.

## Picture settings

Beside `S` you can have `OUT`: `"OUT": { "size": "640x360", "bloom": 1 }`. `size` is `640x480`, `640x360` (wide), `640x274` (cinema), `512x512`,
`480x640` (high) or `390x844` (phone). It is the form of the picture, and `scale` makes it larger: 1, 2, 3, 4 or 6, where 2 is normal, so `640x480` becomes 1280 × 960. `bloom`, a halo around bright things, and `glint`, stars on highlights, are 0, 1 or 2. `look` is `none`, `bw`, `sepia`, `warm`, `cool` or
`bold`. `cols` is the number of colors: 256, 64, 32, 16, 8, 4, or 0 for all.

- `use` is a ready look, where light, color, grain and bloom fit together: `"OUT": { "use": "Tape machine" }`. `Corporate 1989` is clean and blue with stars on what shines, `Tape machine` is a
  warm old video, `After hours` is dark and cold with a low sun and strong halos, and `None` is no look. What you write beside it, or in `w`, goes before it: `{ "use": "After hours", "bloom": 1 }`.
- `tint` is a color over the whole picture, and `tinted` how much of it, 0 to 1: `"OUT": { "tint": "#20b0c0", "tinted": 0.3 }`. 0.2 to 0.4 gives a mood, and with 1 no other color is left.
- `corners` makes the corners dark, and `edges` lets red and blue come apart towards them, as in an old lens. Both are 0, 1 or 2: `"OUT": { "corners": 1, "edges": 1 }`.
- `retro` is `none`, `scan` (the lines of an old screen), `grain` (film grain) or `vhs` (a worn video tape).
- `flare` is circles from the sun and lamps that are in the picture: 0, 1 or 2, and 3 or 4 for the same from the sun only.
- `shade` is how exact soft shadows are: 0 is all of it, and 1 is faster, with fewer rays where the shadow is far away or seen in a mirror.
- In a video, `fps` is 12, 24, 30 or 60 pictures a second, and `move` blurs what moves: 0, 50 or 100.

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
- **A poster, book, label or sign**: draw all of it on a flat `box`, and write text with `text-anchor='middle'` and a font size of 30 or more, since the picture is small. For smaller text, add `"px": 1024`. The picture is square, so on a tall
  box it is pulled taller. Draw things lower to make up for it.
- **A screen or a neon sign**: for text, charts and a ticker, see Screens. For anything else, give the material `glow` 1, so that it shines in the dark.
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
- **Something that goes on and off**: a lamp with `blink`. For just the right moments, steps with `glow` 1 and 0. Two steps 0.1 seconds apart make it quick.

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
| Skin shows through the clothes | Use `looser`, or the ready clothes with `cloth`                                                        |
| The wrong arm moves            | `.l` and `.r` are the person's own sides, not those in the picture                                     |
| It is too dark                 | Add a lamp, or a higher `salt`                                                                          |
| The model has holes            | A side is missing, or two faces use different points where they should share them                       |
| A wheel tumbles                | It must have `rz` 90 and turn with `rx`, in a group that is turned with `ry`                             |
| The texture is upside down or pulled | Turn or change the drawing, or make the sides of the box more equal                                |

## If you get a scene to change

The user can send you a scene from the program. It has the same fields, and some more that the program made. Keep those you do not know.
`g` is the number of a group and `gn` its name, and all the shapes with the same number belong together. `film` is the
animation: `long` is its seconds, and `cam` has the camera at some of them. `at` in a shape is where it is at some seconds, and `hue` its colors. To make something
new move, use `move` as above. You do not have to change `film` for that.

## Before you answer

1. Does every shape stand on something? The `y` of `p` is the height under it plus the `y` of `s`.
2. Is `s` half the size, and not the whole size? And is no single shape or model over 100 meters?
3. Is the most important thing near `t`, and nothing large between it and the camera?
4. Are things in front of each other in a good way: something near, the main thing, and something far away?
5. Are there at most 1,000 shapes? A ready object is 1 to 40, a person about 16, and a copy of one of your `parts` is 1.
6. Does every number in `faces` have a point, counted from 0?
7. Is it one JSON object, with all brackets closed? If you can run code, check that it can be read as JSON.
