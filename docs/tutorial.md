# Tutorial: your first scene

Build this picture from an empty scene, in seven short steps. You do not need to know
anything about 3D. It works the same in the browser and in the app. Where they differ, the step says so.

![The finished picture: a chrome ball and a neon ring between two marble columns](tutorial/result.jpg)

**Before you start**

1. On a computer, open the [browser version](https://ggv7373.github.io/Silisium_3D/demo.html), or start the app and make
   a project. If a welcome card shows up, press **No thanks**.
2. Already have a scene you like? Open the **File** tab and press **Save scene**.
3. In the **File** tab, press **Factory reset** to get an empty scene.

The yellow numbers in the pictures match the numbers in the steps. If something goes wrong,
press **Undo**. The pictures are from the app, so in the browser you see fewer buttons.

## 1. Choose a world

The world is the sky and the floor. A dark one makes the neon stand out later.

1. Open the **World** tab.
2. Press **Night Grid**.

![The World tab with Night Grid marked](tutorial/1-world.png)

You see the same scene four times: in 3D, and from the top, front and side.

## 2. Put a ball on a podium

1. Press **Podium** in the row under the picture.
2. Press **Sphere**. It is now yellow, which means it is selected.
3. In the panel on the right, find **Size** and type **2** beside **Width**.
4. Just above, under **Place on**, choose **Podium 1**.

![The ball on the podium, with the buttons and settings marked](tutorial/2-ball.png)

**Place on** saves you from lining things up by hand.

## 3. Make it chrome

1. Open the **Texture** tab.
2. Press **Chrome**.

![The Texture tab with Chrome marked](tutorial/3-chrome.png)

The ball now mirrors everything around it. That is why it gets more interesting with each
thing you add.

## 4. Add two columns

1. Press **Column**.
2. In the **Top** view, drag the column close to the podium, a little behind it. Up is
   further away.
3. Remember the number beside **Sideways** in the panel, then press **Duplicate**.
4. Give the new column the same number with a minus in front. Here it is **-2.22**.

![Two columns beside the podium, with the steps marked](tutorial/4-columns.png)

Now they stand equally far from the ball.

## 5. Light it with neon

1. Press **Ring**. Under **Place on**, choose **Sphere 1**.
2. Open the **Texture** tab and press **Neon**.
3. Scroll down, open **Light from this shape** and type **1** beside **Light**.

![The neon ring lights up the columns](tutorial/5-light.png)

The columns turn pink. **Neon** only makes the ring look bright. **Light** makes it shine on
other things.

## 6. Find a good angle

1. Press **3D** to see only the 3D view.
2. Drag the floor or the sky to look around. Scroll to zoom.

![The 3D view from a new angle](tutorial/6-camera.png)

Stop for a moment, and the preview gets sharper and shows real reflections.

## 7. Make the picture

Press the red **Render** button at the top.

1. In the app, set **Bloom** to **Soft**. This gives the neon its halo. The browser version does not
   have **Bloom**, so go straight to step 2 there. Your picture is the same, only without the halo.
2. Press **Start render** and wait a few seconds.

![The render window with Start render marked](tutorial/7-render.png)

**In the app**, set **Bloom** to **Soft** first. It gives the neon a halo, as in the picture at the top of this page. The browser
version does not have **Bloom**, so your picture is the same there, only without the halo.

**You made it!** Press **Save image** to keep the picture. Press **Back to scene** to go on
building, and **Save scene** in the **File** tab to keep the scene itself.

## What to try next

Three of these are short recipes in the [user guide](guide.md#recipes), and need the app. **An old game look**
works in the browser too: press **Render**, set **Detail** to **Chunky pixels** and **Colors** to **16**.

| | |
| --- | --- |
| ![A campfire with sparks at night](tutorial/try-fire.jpg)<br>**A campfire that burns** | ![Pine trees on a green hill in the sea](tutorial/try-forest.jpg)<br>**A forest on a hill** |
| ![A glass pyramid that looks like an old video](tutorial/try-vhs.jpg)<br>**A worn video tape** | ![The Chrome Ball scene in big pixels and 16 colors](tutorial/try-chunky.png)<br>**An old game look** |

You can also [bring in your own 3D models](guide.md#your-own-files), in the browser and in the app. In the
app you can [make a video](guide.md#recipes) that flies through your scene, and [make your own models](modeling.md).
