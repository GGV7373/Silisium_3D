# User guide

> **The website is the small version.** The app has everything in this guide. On the website some things are missing:
> videos, most worlds, scenes, objects, effects and materials, looks and filters for the picture, and the tools for
> modeling, cutting, melting, simplifying, scattering, rows and painting. It has room for 60 shapes, and the app for 1,000. It still opens
> and renders every scene, and **Get the app** there tells you more.

- **New to 3D?** Follow the [tutorial with pictures](tutorial.md), then try the
  [recipes](#recipes). That is all you need to begin.
- **Used 3D programs before?** Go to [Shortcuts](#shortcuts),
  [Exact control](#exact-control) and [Image settings](#image-settings).
- **Something wrong?** See [Problems and fixes](#problems-and-fixes).
- **Want to change the code?** See the [developer guide](developers.md).

## Your first picture

Open the [browser version](https://ggv7373.github.io/Silisium_3D/demo.html), where there is nothing to install, or start the app.

1. **Add a shape.** Press **Box** in the row under the picture.
2. **Move it.** The yellow shape is the selected one. Drag it.
3. **Give it a surface.** Open the **Texture** tab and press a ball, such as
   **Chrome**.
4. **Choose a world.** Open the **World** tab and press a picture. This changes the
   sky and floor, not your shapes.
5. **Make the picture.** Press the red **Render** button. Choose how the picture should
   look, or go straight to **Start render**, and wait.
6. **Keep it.** Press **Save image**, or **Back to scene** to go on working.

Made a mistake? Press **Undo**. It remembers the last 60 changes.

To follow the same steps on the screen, press **Help** and **Start the tutorial**.

## Words you will meet

| Word      | Meaning                                                           |
| --------- | ----------------------------------------------------------------- |
| Scene     | Everything you are building: shapes, world and camera             |
| Render    | To make the finished picture. It takes longer but looks best      |
| Preview   | The quick picture you see while you work                          |
| Texture   | The surface of a shape: its color, pattern and shine              |
| Group     | Several shapes that move as one, such as a column                 |
| Wireframe | Shapes drawn only as lines                                        |

## The screen

- **The picture** shows the scene in 3D, with the top, front and side beside it. The buttons
  below it switch between all four views and just one. **Only selected** hides everything else in
  the top, front and side views.
- **The row under the picture** adds things. Its pages are **Basic**, **Small world** and **Effects**. The app has **Office**, **Deco** and **Machines** too, and it
  also has **My effects**, **My models** and **Project**. **Search** looks through
  all of them, and in the app you can choose one kind of effects beside it. On a phone, both are under **Effects**.
- **The panel** has five tabs:
  - **Shape**: position, size and angle of what you selected
  - **Layers**: a list of [layers](#layers-and-hiding) with everything in the scene
  - **Texture**: surfaces and light
  - **World**: sky, planet, sun, floor and camera
  - **File**: saving and opening scenes, and ready-made scenes
- **Render** opens the [image settings](#image-settings) before it starts

## Looking around in 3D

| To do this         | Mouse                               | Touch               |
| ------------------ | ----------------------------------- | ------------------- |
| Look around        | Drag the background                 | Drag the background |
| Zoom               | Scroll                              | Pinch               |
| Slide sideways     | Drag with the middle button or Shift | Drag with two fingers |
| Turn on the spot   | Drag with the right button          |                     |
| Walk               | W A S D, or the arrow buttons       | The arrow buttons   |
| Center on a shape  | Double-click it, or press F         | Press **Center**    |

Moving the camera is not an undo step, so Undo never throws away your view.

## Working with shapes

**Select.** Click a shape in the picture or in the list under **Layers**. To select
several, hold Ctrl and click, or turn on **Select multiple**.

**Move.** In the 3D view, drag a shape to slide it along the floor. Drag one of its
three arrows to move it in only that direction. The green arrow lifts it.

**Turn.** Press **Turn** under the picture, or T, to get three rings in the 3D view instead of the
arrows. Drag the red ring to turn around X (sideways), the green around Y (up) and the blue around
Z (depth). It works for shapes, groups and effects, in steps of 15 degrees. Hold Alt for single
degrees. For exact numbers, use **Turn**, **Tilt** and **Roll** under **Angle**. Press **Turn**
again to get the arrows back.

**Resize.** Drag the yellow squares in the top, side or front view, or use the sliders
under **Shape**.

**Stack.** Use **Place on** to put a shape on top of another one, and
**Place on floor** to put it back down.

**Aim.** Under **Angle**, choose which side should point under **Point with**, and then a
shape under **Aim at**. A cone, flame or laser points with its **Top**, and most 3D models
with their **Front**. It turns once, so aim again if you move something. A group turns as
one, and its first piece decides which side is which.

**Bend and twist.** Under **Angle**, **Bend** curves a shape to the right and **Twist** turns
its top around. The bottom stays in place, so use **Turn** to choose which way it bends.
Patterns do not follow the bend. This works on one shape at a time. For a group, press a
piece under **Parts** first.

**Terrain.** Press **Terrain** under **Basic**, and choose a **Kind**: hills, mountains, dunes, an
island, a canyon, flat with hills, or flat to paint on.

- **Hills** sets how many there are, and **Roughness** goes from soft to rugged
- **Variation** gives you another landscape, and **Height** makes it steeper
- **Soft edges** lets it slope gently down to the ground around it, so hills in the background do not look like cliffs
- **Automatic grass, rock and snow** colors it by height and slope. Change the colors, and how high
  up the rock and snow start, under **Texture**

An island looks best with **Clear water** under **World**, **Floor**.

**Paint the terrain.** Press **Raise**, **Lower**, **Smooth** or **Level** under **Shape**, and hold
the mouse button down on the terrain in the 3D view or the top view. The ring shows how large the
brush is. Drag outside the terrain, or use the right mouse button, to turn the view. Press Esc to
stop. **Remove the painting** brings back the terrain as it was.

**3D text.** Press **Text** under **Basic** and type a word. It becomes chrome letters, and you can
give them any other surface. **Length** makes them thicker. To change the word, delete it and add a
new one.

**Holes and windows.** Put one shape through another. Select the one that should get the hole, hold
Ctrl and select the other, and press **Cut the first with the others** under **Shape**. The other
one disappears and leaves its shape behind. The first one can be a group, such as **Room**. Models
work best if they are closed. After a cut the shape is a model, so its own settings, such as the
rounding of a box, cannot be changed any more.

**Points, edges and faces, in the app.** The [modeling tutorial](modeling.md) shows it step by step, with pictures. Click a shape and press Tab, or **Edit points, edges and faces** under
**Shape**. In a group, press a piece under **Parts** first.

1. Choose **Points**, **Edges** or **Faces**, and click one in the picture. Hold Ctrl and click for more.
2. Drag one of the arrows, or drag what you selected. Press **Turn** for the rings.
3. Press Esc or **Done** when you are finished.

- **A box around many.** Hold Ctrl and drag, or press **Drag a box** first. In the 3D view you get only what you can see,
  unless **Select through the shape** is on. The side views always select through the shape
- **All**, **None** and **Opposite** change the whole selection. Ctrl+A and Ctrl+I do the same as **All** and **Opposite**
- **Loop** or L selects the whole row that the selection is a part of. Start with one edge, or with two points or two faces
  beside each other. It follows edges straight on and faces with four corners, and goes around a lid
- **Connected** selects everything that hangs together with the selection. **More** and **Less** make it grow and shrink
- **Size.** Drag the yellow squares in the side views, or use the sliders under **Shape**

**Extrude.** Select one or more faces and press **Extrude**, or X. They are pulled out, and get new sides around
them. **How far** sets the distance, and less than 0 makes a dent. You can change it until you
do something else, and then drag the arrows or press **Extrude again**. With several faces, **Each face by itself** pulls them
apart instead of together.

**Inset.** Select one or more faces and press **Inset**, or I. They get smaller, with a rim around them that is equally wide on
all sides. **How wide** sets the rim. For a window, inset a wall and extrude the face in, with **How far** less than 0. For a
chimney, inset the top and extrude it out.

**Delete and fill.** **Delete faces** or the Delete key takes away what you selected. If you delete points or edges, the
faces around them go too. **Fill holes** closes the shape again, with one new face for each hole. If you select something beside a
hole first, only that one is filled.

**Join points.** Select two or more points and press **Join in one point**, or J. They meet in the middle: the four points on top
of a box become the tip of a pyramid. **Join close points** joins only those that are closer to each other than **How close**.
Press **All** first to clean up a whole model, such as one where you have moved points on top of each other.

**Loop cut.** Select one edge and press **Loop cut**, or C. The cut goes across that edge and all the way around the shape, and
the new edges are selected. Set **How many**, and **Slide** them toward one of the ends. Then move them, make the loop smaller
with **Size**, or press **Faces** and extrude the new parts. The cut follows faces with four corners and stops at others, such as the
triangles of a pyramid or the lid of a cylinder.

**Bridge.** Select two faces that do not touch and press **Bridge**. They are taken away, and new faces go from one to the other.
Inset the front and the back of a wall first, and you get a tunnel through it. You can also press **Edges** and select the edges
around two holes, or one edge beside each of them.

**Divide and Smooth.** Select one or more faces and press **Divide** to make smaller ones of them. **Smooth** does the same with the
whole model and rounds it, so a box becomes nearly a ball. **How many times** makes more faces, and stops before there are too many.

**Soft move.** Turn on **Points nearby come along**, and what you drag, turn or resize pulls the points around it along, less the
farther away they are. **How far away** sets how many come along. Divide the faces first, so there is something to pull.

**Mirror.** Choose **Left and right**, **Up and down** or **Front and back** under **Mirror**, and work on one half only. What you
move, and every tool you use, is done on the other side too, which is shown in orange. The directions are those of the shape, also
when it is turned. What is in the middle stays there, and the two sides never go through each other. Parts that are not the same on both
sides change only where you work. To make the other half of something that is not there yet, use **Half the work** under
[Recipes](#recipes) instead.

**Sharp and soft edges.** Select one or more edges and press **Sharp** or **Soft** under **Light on the edges**. The light breaks at a
sharp edge and goes evenly over a soft one, and the shape itself stays the same. **Automatic** goes back to how it was: sharp where
the faces meet at a clear angle. **Smooth** does not round edges that you have made sharp, so a box with a sharp top gets a flat lid. Your
choices go away if you bend, cut or simplify the model.

**Bevel.** Real things have no perfectly sharp edges, and a small cut along them catches the light. Select one or more edges and press
**Bevel**, or V. With faces selected it takes all the edges of them. **How wide** sets the cut, and **How round** gives it more
faces, so the edge becomes round. It stops before the cuts meet. Edges around a hole stay as they are.

**Knife.** Press **Knife**, or K, and drag a line in the picture. Every face you can see that the line goes all the way across is cut in two,
and the new edges are selected. A line that passes close to a corner goes through it. Turn on **Select through the shape** to
cut what is behind too. The knife stays on until you press Esc, and the right mouse button turns the view.

**A surface for each face.** Press **Faces**, select some, and press a ready-made surface under **Texture**. Only those faces get it. Or press
**Give them their own surface** there and set the color, reflection and the rest yourself. **Same as the rest** takes it away again. New
faces look like the ones they come from. Outside **Edit**, the surface settings change all of the shape except
those faces. Their surfaces go away if you cut, melt or simplify the model, but not if you bend it.

**Sculpt.** Press **Raise**, **Lower** or **Even out** under **Sculpt**, and hold the mouse button down on the shape. **Brush size** and
**Brush strength** work as on the terrain. The brush moves points that are there already, so press **Divide** or **Smooth** a few
times first. It works with **Mirror** too, for faces and animals. Press Esc to stop.

**Turn around** makes the selected faces look the other way, for models where some of them are inside out.

When you move something, the shape becomes a model, so its own settings, such as the rounding of a box, cannot be changed any
more. **Undo** brings them back. Models can have up to 50,000 triangles here.

**Fewer triangles.** Select a model and open **Simplify** at the bottom of **Shape**. Choose how much
to keep and press **Simplify**. With **Keep the details in the light** on, the model also gets a
normal map: light and reflections behave as if the small details were still there. The outline is
still simpler. It works for up to about 40,000 triangles after simplifying. Undo and try again if it
lost too much.

**Melt shapes together.** Select two or more simple shapes, such as a ball and a cylinder, and press
**Melt together** under **Shape**. They flow over in each other, so a shoulder looks like a shoulder.
**Softness** sets how wide the joints are, and **Detail** makes the surface finer. The result has the
surface of the shape you selected first. **Take apart** gives you the shapes back. Models and bent
shapes cannot melt.

**Turned shapes.** Press **Turned shape** under **Basic**, and choose a vase, a goblet, a chess
piece or a bowl under **Start from**. Then drag the points of the outline, which is spun around the
line in the middle. Press beside the outline to add a point. For something hollow, draw up along
the outside and down again on the inside. Turn off **Soft curves** for straight pieces.

**Tube, half ball and round box.** **Wall** sets how thick a tube is, and **Rounding** how round
the edges of a box are.

**Ropes and strings, in the app.** They hang, bend and swing by themselves. Select something and press under **Basic**:

- **One thing**, then **Rope** or **String**: it hangs from what is above it, such as a ceiling or a branch, or from the air
- **Two things**: if one is right above the other, the lower one hangs from the upper one. Otherwise the rope hangs between them
- **A rope and one thing**: the thing hangs from the rope, like clothes on a line
- **The same thing again**: it gets one more rope. Two ropes and a board make a swing
- **Nothing**: a loose rope

Drag what hangs and let go to see it swing, or press **Show it swing** under **Shape**. Select the rope to change **Length**,
**Thickness** and **Stretch**. Under each end, **Tie it in the picture** lets you click the exact place, and **Let it loose** and
**Hold it here** do what they say. Select what hangs to set its **Weight**: a heavy thing pulls a line further down. Use
**Hold it still** to stop it from hanging.

In a video, things swing when what they are tied to moves, and **Wind in videos** makes them blow. What a rope holds does not need
keys on the timeline. To move the end of a rope in a video, tie it to a shape and move that. Ropes stop at the floor, but go
straight through other shapes.

**Scatter.** Select a rock, a tree or anything else, open **Scatter** at the bottom of
**Shape**, and choose what to cover under **Scatter over**. All the copies are one object that is
selected right away, and you can change it whenever you like:

- **Copies**: how many, up to 4,000. You get fewer if there is no room
- **Size** and **Smaller ones**: how large they are, and how much smaller some of them can be
- **Pattern**: other places for them
- **Lean with the slope**: tilts copies with the ground. Good for rocks and crystals, less so
  for trees
- **Let them grow** and **Clear away**: paint where they stand. Press **Clear all** first to start
  from nothing
- **Move them to** and **Copy this instead**: other ground, or another thing to copy
- **Make separate shapes**: when you want to move a single copy

Copies follow what they stand on, also when you change or paint the terrain. They are not placed on
very steep sides or inside other shapes. The side views show them as simple boxes, and the quick
preview uses simpler shapes when there are many. The finished picture has every detail. Lamps and
effects are only shown in the first 100 copies.

**Group.** Select several shapes and press **Group**. Objects such as columns and
houses are already groups. To change one piece, press it under **Parts**. The button
**Back to the whole …** selects the group again.

## People

This is only in the app. The [people tutorial](people.md) shows it step by step, with pictures. Press **People** at the top to see one person alone, without the rest of the scene.

- Choose who to edit under **Person**, or press somebody under the picture to add them.
- Change age, body, height, face, hair and **Clothes**. You can also put on [clothes of your own](clothes.md).
- Pull the dots to pose arms, legs and head, or choose a **Ready pose**.
- Drag to look around, and scroll to come closer.

Press **Scene** to go back. The person is already changed there.

**Make them walk.** In the scene, select somebody, open **Movement** under **Shape** and choose **Walk**, **Run**, **Wave**,
**Dance**, **Jump** or **Talk with the hands**. If the scene has no video yet, you get one of 4 seconds, and the camera goes along.

- **Speed, in %** makes the movement faster or slower, and **Starts at, in s** lets them wait first
- **Move ahead** makes those who walk or run go forward. Turn it off to keep them in the same place
- The movement takes over from the pose. After **None** they stop in the middle of a step, so choose a **Ready pose** again

You can also [record your own movements](#change-colors-in-a-video).

## Layers and hiding

Layers keep a crowded scene in order. They are in the list under **Layers**, and every scene
starts with one.

**Add to a crowded scene.**

1. Press **New layer** and give it a name, such as Effects.
2. Press **Only this layer**. Everything else is hidden, so you have a clean space.
3. Add shapes and effects. They go in the layer marked with red.
4. Press **Show everything**, or just **Render**.

**Hidden things always come back when you render**, in pictures and in videos. They are only
hidden while you work. Their light and shadows are hidden too, so the preview may look different.

- **The eye** beside a layer or a shape hides it or shows it again. Hidden shapes cannot be
  selected. The button **Hide** and the
  key **H** hide what you have selected
- **The padlock** beside a layer locks it. You still see its shapes, but cannot select, move or
  delete them by mistake, and presses go through to what is behind. Lock a finished background
  first. New shapes cannot go in a locked layer
- **Lock the others** locks every layer except the marked one. Press it again, now **Unlock all**,
  to open them
- **Press a layer** to open it and make it the one that new things go in
- **Layer** at the bottom of the tab moves what you selected to another layer. You see it when at least
  two are unlocked
- **Duplicate** and **Scatter** put what they make in the marked layer
- **Move layer up** and **Move layer down** change the order of the list. The picture stays the same
- **Delete layer** keeps the shapes and moves them to the layer next to it

## Your own sky

Under **World**, open **Sky, clouds, mountains and city** and set **Type** to **My own**. It starts with
the colors you had. Change the color at the **Top**, in the **Middle** and at the **Horizon**, the
color of the **Sunlight** and the **Sun strength**. A dark sky gives less light on everything, so
gunfire, lamps and neon stand out more.

**Color fade** is the same without a horizon: the colors go from the **Top** to the **Bottom** of the picture. Use it with the floor **None**, or
choose the world **Color Fade**, for something that floats in empty space.

For a sun with stripes, as in old video games, choose the world **Neon Sunset**, or open **Planet** and turn up **Stripes, as a sun**. Its floor,
**Neon grid**, has lines that go all the way to the horizon.

## Floors and rooms

**Sand**, **Grass**, **Snow** and **Wet street** are under **World**, **Floor**. They get fitting
colors when you choose them, and **Tile size** makes them coarser or finer. A wet street has puddles
that mirror lamps and neon signs. Try the world **Neon Street** with a few **Neon** shapes.

**Clear water** lets you see what stands in it. **Color** is the bottom, **Color 2** the water, and
**Depth of water** sets how far down the bottom is. Move shapes below the floor to put them under water.
Waves bend what you see, and there is foam around everything that breaks the surface. The view you
edit in has no foam and bends nothing, so press **Render** to see it. Try the world **Lagoon**.

**Room** under **Basic** has walls, a ceiling and a window, and is open on the side you look in from.
For sunlight through the window, set **Direction** under **World**, **Sun** to about 20. The
ready-made scene **Sunny Room** shows how it looks. The view you edit in only shows shadows on the
floor, so press **Render** to see the light in the room.

## Surfaces

Press a ready-made surface under **Texture**, then adjust it:

| Slider       | What it does                                                     |
| ------------ | ---------------------------------------------------------------- |
| Density      | Makes the pattern finer. Shown for everything except Solid without a Bump |
| Reflection   | How much of a mirror the shape is. Chrome has 0.86               |
| Blurry reflection | Makes the reflection blurry, like brushed metal. 0 is a mirror. Only shows if there is some Reflection |
| Bump         | Scratches, bark, scales or soft folds, as in cloth. **Density** makes them finer and **Bump height** makes them deeper. The outline of the shape stays smooth |
| Transparency | Lets you see through it. Glass has 0.85                          |
| Bend light   | How strongly see-through shapes bend what is behind them. 1 is none, water 1.33, glass 1.5, crystal 2.2 |
| Gloss        | The strength of the bright highlight                             |
| Glow         | Makes the shape look lit from inside, but does not light others  |
| Light        | Turns the shape into a lamp that lights up what is around it     |
| Invisible in the render | The lamp still shines, but you only see the shape while you work |

**Copy surface from**, at the bottom, gives the selection the same surface as another shape.

To keep a surface, select the shape, write a name under **My materials** and press **Save to My
materials**. It is then there in every scene. Press **×** to delete one. They are kept in this
browser only.

**Cotton**, **Denim**, **Knitted wool** and **Silk** look like cloth. Set **Pattern** to **Woven
cloth**, **Denim** or **Knitted** for other colors. **Density** makes the threads finer, and the
**Soft folds** under **Bump** are the wrinkles.

**Screens, in the app.** The materials **Green screen**, **Amber screen**, **Green chart**, **Amber chart** and **Ticker** turn a flat box into an old screen. Write what is on it
under **Texture**, in **Text on the screen**. Short texts get large letters, and with no text it finds something itself. **Movement**, or **Lines a second** for text, sets how fast it
goes by. It moves when you press **Play** under **Animate**, and in videos.

### Logos and marks

Select a shape and press **Choose logo** under **Texture**. The picture goes on top of the surface and
keeps its proportions. Use a PNG, WebP or SVG with a clear background, or the background comes along.
On cloth the threads show through, as if it were printed.

Under **Logo or mark** you choose the **Side** of the shape, the size, the place and the turn. The
logo stays when you press another surface. Each shape has room for one, stored at 512 × 512 pixels.

### Paint with a brush

In the app, press **Paint** at the top, choose a color and drag over anything in the picture. **Brush size**, **Strength** and
**Soft edge** change the brush, and **Erase** takes paint away again. Press Esc to stop. Every stroke can be undone.

Paint lies on top of the surface, so painted chrome still shines. It is about as sharp as a thick marker, so use a picture or
a logo for small letters. Terrain, copies from **Scatter** and effects cannot be painted. The website shows the paint too.

### Your own picture as the surface

To use your own picture, drag an image file onto a shape. It is cropped to a square
and stored at 256 × 256 pixels. An image dropped on the background becomes a standing
picture instead.

## Effects

Smoke, flames, lightning, snow and the others are found under **Effects**. Press one, then point in
the picture: the effect follows the pointer and stands on whatever is under it, a shape or the
floor. Click to place it. On a touch screen, tap the place. Point at the sky to hang it in the air.
In the front and side views the depth stays the same.

You can still drag to look around before you click. Press Esc, or anything outside the picture, to
leave the effect where it started: on top of the selected shape, or in a free spot on the floor.
Weather and other wide effects cover the scene, so they need no placing.

To move an effect later, select it and press **Place in the picture** under **Shape**.

Effects have their own settings in the **Shape** tab, not under Texture:

- **Amount**: how many particles
- **Dot size**: how large each one is
- **Strength**: how clearly they show
- **Variation**: another random version of the same effect
- **Light**: lets the effect light up the scene. **Light reach** is how far it goes, and **Light has
  its own color** lets you choose another color than that of the shape

**Muzzle flash**, **Tracers**, **Splatter**, **Fireball**, **Fire blast**, **Steam jet**, **Welding
sparks**, **Speed lines** and **Meteor** fly to the right, and **Rocket flame** points down. Turn them under
**Angle**, with the rings of the **Turn** button, or use **Aim at** there to point them at something. Splatter is blood at first; change the
colors for slime or paint.

**Warp stars** are lines straight ahead, so look along them: from the front they all come from one
point. **Galaxy** starts on the floor. Make it large and move it far up and away.

**Electric arcs** can jump between two shapes: select both, then press the button. If you move the
shapes, delete the arcs and add them again.

**Bullet holes** is a tool. Press it, then click a shape in any view to make a hole there. Press it
again or Esc to stop. The holes are grouped with the shape, so they follow it. To change just one
of them, press it under **Parts**.

**Force field** goes around something: put it in the same place and make it larger. **Amount** gives
smaller hexagons. **Northern lights** belongs far away, so move it back with **Depth**.
**Underwater** looks best in a blue world with no floor. **Floating shapes** are real chrome shapes
in a group, so you change them under **Texture**.

**Oil and soap colors** is a slider under **Texture**, **More surface settings**. It gives colors of the rainbow that change with the angle you
see them from. The materials **Oil** and **Soap bubble** use it.

**Neon flicker** is a slider under **Texture**. It makes parts of a glowing shape go dark, like a
broken sign. Which parts depends on where the shape is, so move it a little to change them.

**Spotlight**, under **Light** in the app, lets a lamp shine only one way, from its underside. Set the width and how soft the edge is, and use **Aim at** in the
**Shape** tab to point it at something. Turn up **Light**, since a spotlight looks best when it is strong and the rest is dark.

**Flat lamp**, under **Light** in the app, lets a lamp shine softly from one whole side, as a ceiling panel or a large screen. Choose the side, and use a flat box. Shadows get wide
and soft in the finished picture. Turn up **Light** for a large one, since it spreads over more.

**Shines through** lets the light of a spotlight go through **Blinds** or a **Window**, so it draws stripes or panes on the wall, as in an old detective film.

**Blinking**, under **Light** in the app, lets a lamp or a sign go on and off, pulse slowly, or flicker as a broken tube. A group blinks as one. It shows when you press
**Play** under **Animate**, and in videos. In a picture the lamp is on.

**Flash** is a star from every side, so it does not have to be turned toward the camera.

### Make your own effect

1. Under **Effects**, press **Own effect** and click where it should be.
2. Under **Shape**, choose **Movement**, such as Bursts out or Spirals up, and **Dots**: glowing,
   smoke, solid or bubbles.
3. Adjust **Spread**, **Tail** and **Fall**. Below zero, **Fall** makes the dots rise.
4. Choose the colors, give it a name and press **Save to My effects**.

You can save any effect, also the ready-made ones after you have changed them. To save several as
one, such as an explosion with smoke, press **Select multiple**, select them and save. They
come back as a group.

Your effects are under **My effects**, in every scene. Press **×** to delete one. They are kept in
this browser only. To move them to another computer, add them to a scene, save the scene, open it
there and save them again.

## Recipes

**Classic chrome ball.** Open **File** and choose **Chrome Ball**. Press **Render** and then
**Start render**.

**A lamp in the dark.**

1. Choose the world **Night Grid**. Under **World > Sun**, set **Height** to 3.
2. Add a sphere and choose **Neon** under **Texture**.
3. Open **Light from this shape** and turn up **Light** until the floor around it is lit. Turn on
   **Invisible in the render** if you only want the light, not the ball.
4. Press **Render**, set **Bloom** to **Soft** and press **Start render**.

**A campfire that burns.**

1. Under **Small world**, add **Campfire**.
2. Under **Texture**, open **Light from this shape** and turn up **Light**. The glowing pieces share the light.
3. Keep it selected and add **Sparks** from **Effects**.

**A battle.**

1. Add **Muzzle flash** and click the end of the barrel. Turn up its **Light**.
2. Add **Tracers** and choose the target under **Angle > Aim at**. Do the same with the flash.
3. Where the shots hit, add **Explosion**, **Shockwave** and **Flying debris** in the same place.
4. Press **Render**, set **Bloom** to **Soft** and press **Start render**.

**Soft shadows.** Under **World**, turn up **Soft shadows**, just below **Shadows**. Edges stay
sharp close to the shape and get blurry further away. While you move things the preview
shows sharp shadows; stop for a moment to see the soft ones.

**A deep landscape.** Add **Mountain** a few times and move them far away with **Depth**. Turn
up **Haze** under **World**, so they fade toward the horizon. If something far away should stay
clear, such as a planet, select it and turn on **No haze on this shape** under **Texture**.

**A forest on a hill.**

1. Under **Basic**, add **Terrain**. Set **Width** and **Length** to 10.
2. Under **Small world**, add **Pine**. Set **Size**, **All** to 0.6.
3. Open **Scatter** and choose the terrain under **Scatter over**.
4. Set **Copies** to 200. Press **Clear away** and paint a clearing.

**A modern look.** Press **Render** and set **Colors** to **All**. Under **More render
settings**, set **Smooth edges** to **Extra smooth**.

**A worn video tape.** Press **Render**, set **Retro filter** to **VHS tape** and **Bloom** to
**Soft**, then press **Start render**.

**Lens flare.** Press **Render** and turn on **Lens flare**. It needs the sun or a lamp in view, and
nothing in front of it. Choose **only from the sun** if many lamps make too many circles. The sun is often behind you, so change its **Direction** under
**World > Sun** until it is in the picture.

**The timeline, in the app.** The [animation tutorial](animate.md) shows it step by step, with pictures. Press **Animate** at the top, next to
**Render**. The camera and each thing that moves have a row of their own. The small squares in a row are keys: how it is at that second.

1. Place everything as it should be at the start, and type how many seconds it should take beside **Length**.
2. Drag the slider to another second, and move or turn a shape. It gets a key there, and goes there from where it was before.
3. Drag a key to another second to make that thing quicker or slower. Nothing else changes. The arrow keys do the same.
4. Look from another side and press **Use this view** to give the camera a key. Without any, it stands still.
5. Press **Play** to see it.

Press a key to go there, and **Delete key** to take it away. **Add key** keeps what is selected as it is, so it waits until that second. Turn
**Record changes** off before you change the scene without making it a part of the animation. What moves already still gets keys.
**Stand still in the animation**, under **Shape**, takes the movement away from what you selected.
A shape cannot change size on the way. The website plays these scenes too, but does not have the timeline.

**Make video** opens a window where you choose which seconds to draw, how many pictures there are in each second, and **Motion blur**, which only
follows the camera. Try a short part in **Tiny** size first.

**Contact sheet**, in the same window, makes 12 small pictures from the first second to the last in one picture, with the time on each. It is done in a moment, so use it to check
the movement before you make the whole video.

Saved cameras, under **World > Camera**, are only views to come back to. Older scenes had one for every step of an animation. When you open such a scene, the steps
become keys, and only the cameras you gave a name stay in the list.

### Change colors in a video

Colors can change on the way, in the app. Something can get greener and greener, or go from red to blue:

1. Press **Animate**.
2. Drag the slider to a later second.
3. Select the shape, open **Texture** and choose another color. Shine, glass and glow can change too.
4. Or press **Paint** and paint on it there. The paint comes little by little from the key before.

Press **Play** to see it.

**Saved movements, in the app.** Record someone on the timeline, open **Movement** under **Shape**, give the movement a name
and press **Save to My movements**. It is then in the list for everybody, in every scene.
Select several with **Select multiple** to give them all the same movement at once. **Between each** makes them start
one after another, and **Again and again** repeats it.

**Light rays.** Turn up **Light rays** under **World**, and turn the sun so that something stands in
front of it: a window, columns or a tree. You see them best in a dark room with
the camera inside, and only in the finished picture and in the preview when you stop moving. They make the render slower.

**Glow around lamps.** Turn up **Glow around lamps** under **World** to give lamps a soft cloud of light, as on a foggy
night, and spotlights a beam. It works best in a dark world. It makes the render slower.

**A ring of columns.** Under **Basic**, add **Column**. Under **Shape**, open **Rows and circles**,
choose **A circle**, set **How many** to 12 and press **Make the circle**. They are all selected, so
press **Group** to keep them together.

**Half the work.** Build the left half of a gate or a robot and select it. Open **Mirror** under
**Shape** and press **To the right**.

**A camera flight, in the app.**

1. Look around until you like the view, and press **Animate** at the top.
2. Drag the slider to another second, move the camera and press **Use this view**. Do it again for as many views as you like.
3. Press **Play** to see it. Drag the keys of the camera to change when it gets there.
4. Press **Make video**, choose **Tiny** size for a first try and press **Start render**.
5. Press **Save video**. You get a `.webm` file, which plays in browsers and most video players.

Do you have saved cameras already? Press **Fly through these cameras** under **World > Camera**. On the website, save the cameras under **World > Camera** and press **Preview flight** to see it there.

Set **Motion blur** in the window that **Make video** opens to **Standard** for the soft movement of a real film camera. **Strong**
smears twice as far. It only shows in the finished video, not in the preview, and a fast
flight can take about six times as long to render. Fast movement blurs the most, and pictures are never affected.

There are 24 pictures for each second unless you choose something else, and each one takes about as long as a render. The status line shows how much time is left. You can use
other tabs meanwhile, but keep the page open.

**An old game look.** Press **Render** and set **Detail** to **Chunky pixels** and **Colors** to
**16**.

## Your own files

Drag a file onto the picture, or press **Own file**.

| File           | Good to know                                                         |
| -------------- | -------------------------------------------------------------------- |
| `.glb`         | Keeps textures, colors and glow. Split into parts by texture and color, usually 16 at most. Export without Draco or Meshopt compression |
| `.obj`         | Needs its `.mtl` and image files to get colors, see below            |
| `.stl`         | Arrives in marble                                                    |
| Images         | Become a texture, or a standing picture                              |
| `.json`        | A saved scene. It replaces the one you have open, unless you [add it](#putting-scenes-together) |

A model can have up to 1,000,000 triangles and be up to 200 MB. In the app, on Windows and Linux, it is 5,000,000 and 1 GB, and **Save a copy for
the website** under **File** makes the models small enough for the website. It is scaled to 2.4 units
at its longest. `.gltf` files do not work, so export as `.glb` instead.

**OBJ models** keep their colors in other files. Select the `.obj`, the `.mtl` and all the
images, and drag them in together, or choose them together under **Own file**. Drag the files
themselves, not the folder. Colors saved on the points in the `.obj` are read too. Without any
colors the model arrives in marble. `.tga` images cannot be read, so save them as PNG first.

**Poses.** If a `.glb` model has animations, a window opens where you choose one under
**Pose**. Drag **Moment** to stop the movement where you like it. **As in the file** gives the
model as it was saved, often with its arms straight out. Press **Change pose** under **Shape**
to choose another one later. The model keeps its place, size, color and lamps, but not its bullet
holes or places in a video. The ten newest models are kept in the browser. For older ones, or on
another computer, you are asked for the file again.

A textured model has the pattern **From model** under **Texture**. **Color** tints it, and
white leaves it as it is. If you give the model another surface, choose **From model** again
to get the texture back. Leaves and fences with holes in their texture work too. Models you
imported before textures were supported must be imported again.

If a shape is selected, **Own file** puts an image on that shape.

### Projects

The app starts with a window where you choose a project. A project is a folder with your scenes in `scenes` and your models in
`models`. New ones are made in **Documents/Silisium 3D**, or press **Another place**.

- **Save scene** saves in the project. **New scene** and the list of scenes are under **File**.
- Under the picture, **Project** has the models. Press **Add files**, or put GLB, OBJ and STL files in the folder `models` yourself
  and press **Look for new files** under **File**.
- If the scene you have open is not saved, you are asked if you want to save it. A scene without a file is saved in the project that opens.
- **Open a scene file** opens one `.json` file from anywhere, without a project.
- If another program saves the file of the scene you have open, such as an AI or a text editor, the app opens it again by itself. You see it from
  the same place, and **Undo** brings back the scene from before. If you have changes that are not saved, nothing happens until you press
  **Open the changed file** under **File**.
- To move everything to another computer, copy the folder and choose **Open a folder** there.

**×** only takes a project off the list. The folder stays.

### My models

In the app, **My models** under the picture is your own library, for every scene:

- Press **Upload** to add a GLB, OBJ or STL file, or a scene from Silisium. Several at once is fine.
- Select anything you made, open **Save to My models** at the bottom of **Shape**, give it a name and press the button.

Press a model to add it, and **×** to delete it. Its places in a video are not saved. The library is kept on this computer only, so to move
something to another one, use **Save scene**.

### Use a model in other programs

In the app, select anything you made, open **Save for other programs** at the bottom of **Shape**, and give the file a name.

- **Save as GLB** is for Blender, game engines and most 3D viewers. It keeps colors, shine, glass, glow, images and the textures that came with a model
- **Save as OBJ** keeps the faces with four or more corners, which is best for going on with the modelling somewhere else. It has one color for
  each part, and no textures

Faces with a surface of their own become a part each. Patterns such as wood and marble, bumps, paint and logos are not in the files, only the color of the shape. Effects, lamps and movement are not
there either. A scatter and parts become ordinary copies. The model stands in the middle of the floor in the file, and it can have up to 1,000,000
triangles.

## Saving your work

The browser remembers the scene by itself, on this computer and in this browser only.
Clearing the browser data deletes it. Large models are fine too, as long as the disk has room.

Press **Save scene** under **File** to keep a scene for good or move it to another
computer. The render settings are saved with it, so the picture looks the same for everyone who
opens the file. They replace the settings you had, and **Undo** does not bring those back.
Files from older versions have no render settings, so yours stay.

**Save image** saves only the picture, which cannot be edited again.

### Starting over

Press **Factory reset** under **File** to remove all shapes and saved cameras and get an empty
sky with no floor. The view, world and render settings go back to standard too. **Undo**
brings the old scene back, but not your render settings.

### Putting scenes together

Turn on **Add to my scene instead of replacing it** under **File**, and **Keep the original place when
adding** if the parts belong together, then open a scene file
or press a ready-made scene. Its shapes are placed to the right of yours and selected, so
you can drag them into place. Press **Center** to see them. Your own world, camera,
saved cameras and render settings stay as they are. One **Undo** removes everything that was added.

## Shortcuts

| Key                     | Action                                                  |
| ----------------------- | ------------------------------------------------------- |
| R                       | Render. Then press Enter to start right away            |
| Esc                     | Stop rendering, or go back to the scene                 |
| F                       | Center on the selection, or on the whole scene          |
| T                       | Rings for turning, or arrows for moving                 |
| Tab                     | Edit points, edges and faces, after a click in the picture. In the app |
| Ctrl+A, Ctrl+I          | While you edit: select everything, or the opposite      |
| B                       | While you edit: drag a box around what to select        |
| C                       | While you edit: cut all the way around, across the selected edge |
| I                       | While you edit: a rim inside the selected faces         |
| K                       | While you edit: the knife, to draw a cut                |
| V                       | While you edit: cut the selected edges off (bevel)      |
| X                       | While you edit: extrude the selected faces              |
| H                       | Hide the selection until you render                     |
| 1 to 5                  | Four views, 3D, top, front, side                        |
| W A S D                 | Move the camera. Hold Shift to go faster                |
| E, Q                    | Camera up, down                                         |
| Arrows                  | Move the selection 0.25 units                           |
| Alt+arrows              | Move it 0.05 units                                      |
| Shift+up, Shift+down    | Lift, lower                                             |
| Ctrl+click              | Add to or remove from the selection                     |
| Ctrl+D                  | Duplicate                                               |
| Ctrl+S                  | Save the scene, in the app. Ctrl+Shift+S saves a new file |
| Ctrl+Z                  | Undo                                                    |
| Ctrl+Y, Ctrl+Shift+Z    | Redo                                                    |
| Delete, Backspace       | Delete. While you edit, only what is selected there     |
| ?                       | Help                                                    |

On a Mac, Cmd works like Ctrl for undo, redo and duplicate.

## Exact control

- **Type numbers.** The box beside each slider takes exact values, and most go up to
  four times past the end of the slider.
- **Units.** One square in the side views is one unit when you are zoomed in, and five
  when you zoom out. The red line is the floor.
- **Snapping.** Shapes snap to the edges and centers of other shapes and to a grid of
  0.25 units. Hold Alt while dragging to move freely, or turn off **Snap**.
- **Line up.** Select several shapes and choose **Line up** under **Shape**, such as **Tops**. The one
  you selected first stays, and the others move.
- **Lift by dragging.** Hold Shift while you drag a selected shape in the 3D view.
- **Uneven shapes.** Turn off **Keep the shape round** to make an egg or a flat disc.
  **Lock proportions** changes all three sizes together.
- **Camera.** **World > Camera** has **Lens**, where low values zoom in like a telephoto
  lens and high values are wide-angle, and **Aim height**.
- **Background blur.** Under **World > Camera**, turn up **Background blur** to make
  things out of focus blurry. **Focus on selected shape** decides what stays sharp, or set
  **Focus distance** yourself. Until you do, the point the camera is aimed at is sharp.
  While you move things everything looks sharp; stop for a moment to see the blur.
- **Saved cameras.** Press **Save this camera** under **World > Camera** to keep the
  current view, and give it a name. **Show** goes back to it. They are saved with the
  scene, up to 100 of them.

## Settings

Press **Settings** at the top. What you choose is kept on this computer and works in every scene. It is not saved in the scene
file, and the finished picture stays the same. For the picture itself, see [Image settings](#image-settings).

| Setting             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| Pixels              | How sharp the 3D view is. **Automatic** uses fewer pixels if the graphics card is slow. The line above tells how many there are |
| Large models        | Simpler models far away make the view quicker. **All details** is best if something looks rough |
| When nothing moves  | How good the ray-traced preview is. **Keep the quick picture** turns it off, which saves power |
| Ray trace after     | How long it waits after you stop                                    |
| Processor cores     | Use fewer if the computer gets hot or other programs are slow. A render takes longer then |
| Turning the view, Zoom, Walking | How fast the camera moves                               |
| Up and down         | Turns the other way when you drag up or down                        |
| Snap and arrow keys | The size of the grid that shapes snap to, and of one step with the arrow keys |
| Turn in steps of    | For the rings of the **Turn** button                                |
| Sound               | Two soft notes when a picture or a video is finished                |

**Standard settings** puts all of it back. **Factory reset** under **File** does not change these.

## Image settings

Press **Render** to see these. They are remembered until next time, and saved in the scene
file. **File type** is beside
**Save image** when the picture is finished.

| Setting      | Notes                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| Shape        | Landscape, widescreen, cinema, square, portrait or phone                 |
| Size         | Multiplies the shape by 1, 2, 3, 4 or 6. Double size has four times the pixels |
| Detail       | **Sharp** draws every pixel. **Chunky pixels** draws a small picture and enlarges it, which is also much faster |
| Colors       | From 256 down to 4 colors chosen to fit the picture, or all of them      |
| Background   | **Transparent** leaves out the sky and the floor, for a logo or a website. It is always saved as PNG |
| Look         | Black and white, sepia, warm, cool or strong contrast. Can be combined with a retro filter |
| Ready look   | Sets colors, tint, bloom, glints, corners, edges, the retro filter and the light of the world in one go: **Corporate 1989**, **Tape machine** or **After hours**. You can change all of it afterwards. **Normal** takes all of it away again. **My own** is shown when you have changed something |
| Color tint   | Colors the whole picture, from 0, which is off, to 1, where only **Tint color** is left |
| Bloom        | A halo around glowing and very bright things                             |
| Lens flare   | Circles and a glow from the sun and lamps that are in the picture        |
| Star glints  | Small stars on the highlights of shiny shapes, such as chrome and gold   |
| Dark corners | Less light towards the corners, as from an old lens                        |
| Color edges  | Red and blue come a little apart towards the corners, as from an old lens |
| Retro filter | Scan lines like an old screen, film grain, or a worn VHS tape            |
| File type    | PNG keeps every pixel exact. JPEG gives smaller files                    |
| Speed        | **Smart** uses fewer rays where the picture is even or blurry, and on soft shadows and blurry reflections far away. Very small details can get lost |
| Soft shadows | **Faster** uses fewer rays for soft shadows far away and in mirrors, also without **Smart**. Shadows can get a little grainy there. Only in the app |
| Models far away | **Simpler, not visible** draws large models with fewer triangles where nobody can see it. In the app this also helps videos where something moves: what stands still gets simpler |
| Smooth edges | Extra rays along the edges. **Off** is fastest, **Smoothest** is slow     |
| Reflections  | How many times light bounces. **Off** leaves out mirrors and glass. Raise it for glass and mirrors facing each other |
| Dithering    | Mixes dots of nearby colors to hide bands when colors are limited        |

Looks, the color tint, bloom, lens flare, star glints, dark corners, color edges, retro filters, limited colors and dithering only show in the finished picture.

When you stop moving things, the preview is replaced after half a second with a
ray-traced one. That one shows real shadows and reflections, so wait for it before you
judge the light.

A **Transparent** picture keeps its smooth edges, smoke and glow. Mirrors and glass still show the
world around them, and shadows on the floor are gone with the floor. Dark corners, color edges, retro filters and videos do not
use it.

### Draft

Press **Render** and then **Draft** for a small and quick picture, to see if everything is in the right place. It is in
**Tiny** size, without smooth edges and soft shadows. Your scene and your settings stay as they are. **Make video** has
it too, and a draft never takes the place of a stopped video that you can go on with.

### Render just one part

To test one thing, such as a helmet, you do not have to wait for the whole picture.

1. Press **Render** and then **Only a part**.
2. Drag a box around it in the 3D view. The part is drawn as soon as you let go.

It has the same size and quality as in the whole picture. Press Esc, or click once, to cancel.
**Save image** saves only the part. Bloom from things outside the box is missing, and limited
colors are chosen for the part alone, so they can differ a little.

### Go on with a stopped video

A video that takes a long time is kept piece by piece while it is made. If you stop it, close the window or
lose the power, open the same scene and press **Make video** again. Then there is a button,
**Go on from picture 120**. It is there only if the scene, the settings and the length are as they were. Of
what was made last, up to about half a minute can be lost. The next long video takes the place of the old
one.

### What a render costs

The window that **Render** and **Make video** open tells how many shapes and triangles there are, how much
memory it takes, about how long, and what takes the most time. It is worked out again when you change a
setting. The time is a guess from small pieces of the picture, and it gets better after the first renders on
your computer.

### What makes a render slow

Large sizes, **Extra smooth** edges, glass, blurry reflections, background blur, facing mirrors, many lamps and dense effects
all cost time. Test with **Tiny** size or **Only a part**, and go up at the end.

### Limits

- Only the 8 strongest lamps shine. Their light reaches 20 units, unless you change **Light reach**.
- Lamps light up smoke and other effects, but shapes do not cast lamp shadows on them.
- Textures on models are at most 1024 pixels wide, or 512 if a model has more than three.
  Shine is the same all over a part, and bump textures are not used.
- A scene can hold 1,000 shapes in the app. On the website you can add shapes until there are 60. A house with six pieces counts as six, also when you
  duplicate it. A scatter counts as one, however many copies it has. In a scene that an AI or you have written, a [part](ai.md#parts-of-your-own) counts as one for each copy, whatever it is made of.
- Models with more than 10,000 triangles cannot be bent or twisted.

## Problems and fixes

| Problem                                    | Try this                                                  |
| ------------------------------------------ | --------------------------------------------------------- |
| I cannot see my shape                      | Select it in the list under **Layers** and press F        |
| There are no yellow squares                | They only show for one shape that is not tilted, rolled, bent, twisted or turned to a slanted angle. Use the sliders under **Size** |
| The bloom does not show                    | Start a render. It also needs something that glows or is very bright |
| My lamp does nothing                       | Use **Light**, not **Glow**. In a bright world, lower the sun |
| Glass or mirrors look flat inside          | Set **Reflections** to **Extra deep** under **More render settings** |
| The colors have bands or dots              | Set **Colors** to **All**                                 |
| A new surface changed the whole object     | Undo, press the piece under **Parts** and choose the surface again |
| An effect ignores the Texture tab          | Its colors are in the **Shape** tab                       |
| "The scene is too large for the browser to remember" | Use **Save scene**. The disk is full, or the window is private |
| "This GLB is compressed"                   | Export it again without Draco or Meshopt compression      |
| The model has too many triangles           | The limit for a file is 1,000,000 on the website and 5,000,000 in the app. Simplify it in another program first, such as with Decimate in Blender |
| "This browser cannot make videos"          | Use a new version of Chrome, Edge or Firefox on a computer |
| The preview is coarse                      | The browser lacks WebGL2 or has it turned off. The final render is not affected |
