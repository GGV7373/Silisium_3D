# Tutorial: your first animation

Make a ball jump onto a podium and turn to gold, while the camera moves around it. It takes
seven short steps, and about ten minutes.

![Three pictures from the finished video: a pink ball on the floor, high in the air, and as gold on the podium](animate/result.jpg)

[Watch the finished video](animate/result.mp4). It is 3 seconds long.

**Before you start**

- You need [the app](https://ggv7373.github.io/Silisium_3D/#app). The browser version can show a finished animation, but not make one.
- New to Silisium 3D? Do the [first tutorial](tutorial.md) first.
- Do you have a scene you want to keep? Open the **File** tab and press **Save scene**. Then press **Factory reset** to get an empty one.

The yellow numbers in the pictures match the numbers in the steps. If something goes wrong,
press **Undo**.

**How it works.** You choose how things look at a few points in time, called *moments*. The app fills in
everything between them.

## 1. Make the scene

First open the **World** tab and press **Sunset**.

1. Press **Podium** in the row under the picture.
2. Press **Sphere**. It is yellow, which means it is selected. Open the **Texture** tab and press **Plastic**.
3. Open the **Shape** tab and type **-3** beside **Sideways**.

![A pink ball to the left of a podium](animate/1-scene.png)

The ball now waits on the floor beside the podium. This is how the video starts.

## 2. Add two moments

1. Press **Animate** at the top. The timeline opens under the picture.
2. Press **Add moment** two times.

![The timeline with two moments](animate/2-moments.png)

The small buttons **1** and **2** over the timeline are your moments: the start and the end. There are 3 seconds
between them. They look the same for now, so nothing moves yet.

## 3. Move the ball

1. Turn on **Record changes**.
2. Press **2** on the timeline to go to the end.
3. Select the ball if it is not yellow. Under **Place on**, choose **Podium 1**.
4. Press **Play**.

![The ball on the podium at moment 2](animate/3-move.png)

The ball glides to the podium. **1** and **2** are red now, because the selected shape has a place at both.

## 4. Move the camera

1. Press **2** again, so you are at the end.
2. Drag the sky or the floor to look from another side. Scroll to come closer.
3. Press **Use this view**.

![The podium from a new side, with Use this view marked](animate/4-camera.png)

Press **Play**. The camera now moves from the first view to the new one. If you forget
**Use this view**, the camera jumps back the next time you move on the timeline.

## 5. Make it jump

1. Drag the slider to the middle, near **1.5**.
2. Type **3** beside **Bottom** in the **Shape** tab.

![The ball high in the air, in the middle of the timeline](animate/5-jump.png)

You changed something between two moments, so the app made a new one there. The old
**2** is now **3**. Press **Play** to see the jump.

Is it too slow? Press **1**, and type a smaller number in **Seconds to the next**. Do the same at **2**.

## 6. Turn it to gold

1. Press **3** to go to the end.
2. Open the **Texture** tab.
3. Press **Gold**.

![The ball is gold at the last moment](animate/6-gold.png)

Press **Play**. The ball changes little by little on its way down.

You are done recording, so turn off **Record changes**. Otherwise the next thing you move
becomes a part of the video too.

## 7. Save the video

Press **Make video**, next to the other buttons of the timeline.

![The timeline with Make video marked](animate/7-video.png)

1. Set **Size** to **Tiny**. Try this first, because the app has to draw 24 pictures for each second.
2. Press **Start render** and wait.

![The render window with Tiny and Start render marked](animate/8-render.png)

**You made it!** The video plays when it is finished. Press **Save video** to keep it. You get a `.webm` file, which plays in
browsers and most video players. Happy with it? Make it again in a larger size.

Press **Back to scene** to go on, and **Save scene** in the **File** tab to keep the animation itself.

## If something is wrong

| Problem | Try this |
| --- | --- |
| Nothing moves | Was **Record changes** on when you moved the shape? Turn it on, go to the last moment and move it again |
| The whole scene changed, not only the end | You were at moment **1**. Press **Undo**, go to the last moment and try again |
| The camera does not move | Go to the last moment, look from another side and press **Use this view** |
| There is a moment you do not want | Press its number and then **Delete moment** |
| The video takes too long | Use **Tiny** size, and keep **Motion blur** off |

## What to try next

- **Softer movement.** Press **Make video** and set **Motion blur** to **Standard**. It only blurs the camera's
  movement, shows only in the finished video, and takes longer to render.
- **More moments.** Go to the end, press **Add moment** and let the ball jump down again.
- **Paint that appears.** Turn on **Record changes**, press **Paint** and paint on the ball at a later moment.
- **[People](people.md).** Add a person, open **Movement** under **Shape** and choose **Walk**, **Wave** or **Dance**. Somebody who walks
  also moves forward. Turn off **Move ahead** to keep them in the same place.
