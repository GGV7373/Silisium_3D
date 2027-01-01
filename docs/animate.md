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

**How it works.** You go to a second, and put things where they should be then. The app fills in
everything between. Each thing that moves has its own row on the timeline, and so does the camera.

## 1. Make the scene

First open the **World** tab and press **Sunset**.

1. Press **Podium** in the row under the picture.
2. Press **Sphere**. It is yellow, which means it is selected. Open the **Texture** tab and press **Plastic**.
3. Open the **Shape** tab and type **-3** beside **Sideways**.

![A pink ball to the left of a podium](animate/1-scene.png)

The ball now waits on the floor beside the podium. This is how the video starts.

## 2. Open the timeline

Press **Animate** at the top. The timeline opens under the picture:

1. The slider chooses which second you see.
2. **Record changes** is on. What you move now becomes a part of the animation.

![The timeline under the picture](animate/2-timeline.png)

Type **3** beside **Length**, so the animation is 3 seconds long.

## 3. Move the ball

1. Drag the slider all the way to the right, to the end.
2. Select the ball if it is not yellow. Under **Place on**, choose **Podium 1**.
3. Press **Play**.

![The ball on the podium at the end](animate/3-move.png)

The ball glides to the podium. It has got a row of its own with two small squares, called *keys*: where it
starts, and where it is at the end.

## 4. Move the camera

1. Stay at the end. Drag the sky or the floor to look from another side, and scroll to come closer. Then press **Use this view**.
2. The camera has two keys in its own row now.

![The podium from a new side, with the keys of the camera](animate/4-camera.png)

Press **Play**. The camera now moves from the first view to the new one. If you forget
**Use this view**, the camera jumps back the next time you move the slider.

## 5. Make it jump

1. Drag the slider to the middle, near **1.5**.
2. Type **3** beside **Bottom** in the **Shape** tab.
3. The ball gets a key in the middle.

![The ball high in the air, in the middle of the timeline](animate/5-jump.png)

Press **Play** to see the jump. Should it jump sooner? Drag the key to the left. Only the ball changes, and the
camera moves as before.

## 6. Turn it to gold

1. Go to the end again. You can press the last key in the row of the ball.
2. Open the **Texture** tab.
3. Press **Gold**.

![The ball is gold at the end](animate/6-gold.png)

Press **Play**. The ball turns to gold little by little.

## 7. Save the video

Press **Make video**, next to the other buttons of the timeline.

![The timeline with Make video marked](animate/7-video.png)

1. Set **Size** to **Tiny**. Try this first, because the app has to draw 24 pictures for each second. With **From second** and
   **To second** you can also try only a part.
2. Press **Start render** and wait.

![The render window with Tiny and Start render marked](animate/8-render.png)

**You made it!** The video plays when it is finished. Press **Save video** to keep it. You get a `.webm` file, which plays in
browsers and most video players. Happy with it? Make it again in a larger size.

Press **Back to scene** to go on, and **Save scene** in the **File** tab to keep the animation itself.

## If something is wrong

| Problem | Try this |
| --- | --- |
| Nothing moves | Was the slider at another second than 0 when you moved the shape, and **Record changes** on? |
| The start changed, not the end | You were at second 0. Press **Undo**, drag the slider to the end and try again |
| The camera does not move | Go to the end, look from another side and press **Use this view** |
| There is a key you do not want | Press it and then **Delete key** |
| It moves too early | Go to the second where it should start, select it and press **Add key**. It waits until then |
| The video takes too long | Use **Tiny** size, and keep **Motion blur** off |

## What to try next

- **Softer movement.** Press **Make video** and set **Motion blur** to **Standard**. It only blurs the camera's
  movement, shows only in the finished video, and takes longer to render.
- **Go on.** Make **Length** larger, drag the slider further and let the ball jump down again.
- **Paint that appears.** Drag the slider to a later second, press **Paint** and paint on the ball.
- **Something that swings.** Hang a lamp in a rope and move what it hangs from. See **Ropes and strings** in the [guide](guide.md).
- **[People](people.md).** Add a person, open **Movement** under **Shape** and choose **Walk**, **Wave** or **Dance**. Somebody who walks
  also moves forward. Turn off **Move ahead** to keep them in the same place.
