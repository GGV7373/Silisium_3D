# Tutorial: make your own model

Turn a plain box into an old TV, and a ball into a little creature. You cut, pull, round, color and sculpt, in seven short steps.
It takes about 15 minutes.

![An old TV in wood with a glowing pink screen, beside a pink head with ears](modeling/result.jpg)

**Before you start**

- You need [the app](https://ggv7373.github.io/Silisium_3D/#app). The browser version can show models you have made, but not
  change their points, edges and faces.
- New to Silisium 3D? Do the [first tutorial](tutorial.md) first.
- Do you have a scene you want to keep? Open the **File** tab and press **Save scene**. Then press **Factory reset** to get an empty one.

The yellow numbers in the pictures match the numbers in the steps. If something goes wrong, press **Undo**.

**Three words**

- A **face** is one flat side of a shape. A box has six
- An **edge** is the line where two faces meet
- A **point** is a corner

## 1. Start with a box

First open the **World** tab and press **Sunset**.

1. Press **3D** under the picture, so you only see one view.
2. Press **Box**.
3. Open the **Shape** tab. Type **3** beside **Width** and **1.6** beside **Length**.
4. Open **Texture** and press **Wood**.
5. Press **Center** under the picture to come closer.
6. Go back to **Shape** and press **Edit points, edges and faces**. The Tab key does the same after a click on the box.

![A wide wooden box, with the buttons marked](modeling/1-box.png)

## 2. Cut the front with the knife

The TV needs a screen to the left and a panel to the right.

1. Press **Knife**, or K.
2. Press the mouse button a little above the box, to the right of the middle.
3. Drag straight down and let go below the box.
4. Press Esc **once** to put the knife away.

![A red line goes down across the front of the box](modeling/2-knife.png)

The line must go all the way across the face, so start and stop outside the box. If you press Esc twice, you stop editing. Press Tab to go on.

## 3. Make the screen

1. Press **Faces**.
2. Click the large part of the front. It turns yellow.
3. Press **Inset**, or I. You get a smaller face with a frame around it.
4. Type **0.2** beside **How wide**.
5. Press **Extrude**, or X, and type **-0.15** beside **How far**. Less than 0 goes in, and more than 0 comes out.

![The screen has sunk into the front of the box](modeling/3-screen.png)

## 4. Round the edges

Real things are never perfectly sharp. A small rounding catches the light, and the model looks real at once.

1. Press **Edges**.
2. Press **All**.
3. Press **Bevel**, or V. It is further down in the panel.
4. Type **0.05** beside **How wide**.
5. Type **3** beside **How round**.

![The rounded edges are marked, and the two settings](modeling/4-bevel.png)

Do this before you color the faces, as here. Then the new, round edges are wood like the rest.

## 5. Give each part its own surface

1. Press **Faces** and click the screen.
2. Press **Surface for these faces**. The **Texture** tab opens.
3. Press **Neon**. Only the screen gets it.
4. Click the panel to the right of the screen.
5. Press **Brushed steel**.

![A pink screen and a steel panel, with the buttons marked](modeling/5-surfaces.png)

For another color, scroll down to the settings under **The selected face**. **Same as the rest** makes it wood again.

Go back to **Shape** and press **Done** at the bottom when you are happy with the TV.

## 6. Sculpt a little creature

First press **Sphere**, and then **Plastic** under **Texture**. Under **Shape**, type **2.5** beside **Sideways** and **-2** beside
**Depth**, so it stands beside the TV. Press **Center**, and then **Edit points, edges and faces**.

1. Set **Mirror** to **Left and right**. What you do on one side is done on the other side too.
2. Press **Lower** under **Sculpt**.
3. Set **Brush size** to **0.25** and **Brush strength** to **0.2**.
4. Hold the mouse button down where one eye should be, for about a second. You get both eyes.
5. Press **Raise**, and hold in the middle for a nose.
6. Set **Brush size** to **0.4**, and hold at the top of one side for the ears.
7. Press **Even out** and drag over anything that got too sharp.

![A ball with eyes, a nose and ears, and the ring of the brush](modeling/6-sculpt.png)

Press Esc to put the brush away, and then **Done**. Yours will look different, and that is the idea.

## 7. Make a picture, and keep your model

1. Click the sky so nothing is selected, and press **Center**. Drag the sky to look around, and scroll to come closer.
2. Press **Render** and then **Start render**.

**You made it!** There are three ways to keep what you made:

- **Save scene** in the **File** tab keeps all of it, and you can go on later
- [**My models**](guide.md#my-models) keeps the TV, so you can add it to any scene
- **Save for other programs** at the bottom of **Shape** makes a [GLB or OBJ file](guide.md#use-a-model-in-other-programs)

## If something is wrong

| Problem | Try this |
| --- | --- |
| There is no **Edit points, edges and faces** | You are in the browser version, or more than one shape is selected. In a group, press a piece under **Parts** first. People, effects and scattered copies cannot be edited |
| The knife does not cut | Start and stop outside the face. The line must go from one edge to another |
| The brush says there are no points | The shape has too few faces. Press **Divide** or **Smooth** a few times first. A ball has enough from the start |
| The brush is slow | The model has very many faces. Use fewer **How many times** when you divide |
| **Bevel** does nothing | The edge needs a face on both sides. Press **Fill holes** first |
| I clicked the wrong thing | Click again, or press **None**. Hold Ctrl and click to select more |
| I cannot see the back | Drag with the right mouse button, or drag beside the shape |
| The box lost its own settings | It became a model when you changed it. **Undo** brings the box back |

## What to try next

- **A foot for the TV.** Turn the view so you see the underside. Inset it, and extrude it out a little.
- **A tunnel.** Select the front and the back of a box, press **Inset** and then **Bridge**.
- **A house.** Select an edge at the top of a box and press **Loop cut**. Then select only the new edge on the top, and pull it up to a roof.
- **Something round.** Press **Smooth** on any model. Edges you have made **Sharp** stay as they are.
- **Everything else.** The [user guide](guide.md#working-with-shapes) has all the tools, and the [shortcuts](guide.md#shortcuts).
