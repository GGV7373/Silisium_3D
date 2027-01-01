# Tutorial: your first person

Dress somebody, choose their hair and their pose, and make them walk in a video. It takes six short steps, and
about ten minutes.

![Three pictures from the finished video: a woman in a yellow T-shirt walks over a green field](people/result.jpg)

[Watch the finished video](people/result.mp4). It is 4 seconds long.

**Before you start**

- You need [the app](https://ggv7373.github.io/Silisium_3D/#app). The browser version can show people, but not make them.
- New to Silisium 3D? Do the [first tutorial](tutorial.md) first.
- Do you have a scene you want to keep? Open the **File** tab and press **Save scene**. Then press **Factory reset** to get an empty one.

The yellow numbers in the pictures match the numbers in the steps. If something goes wrong,
press **Undo**.

## 1. Add a person

First open the **World** tab and press **Meadow**.

1. Press **People** at the top.
2. Press **Young woman** under the picture, or anybody else you like.

![The People tab, with the buttons marked](people/1-add.png)

You now see the person alone, without the rest of the scene. They wear plain underwear or a suit until you choose the clothes. Drag to look around, and scroll to come closer.

## 2. Choose the clothes

Open **Clothes** in the panel.

1. Set **Top** to **T-shirt**.
2. Press the color beside **Top color** and choose another one.
3. Set **Below** to **Trousers**.
4. Set **Shoes** to **Shoes**.

![A yellow T-shirt, trousers and shoes](people/2-clothes.png)

You can also put on [clothes you made yourself](clothes.md).

## 3. Change the age and the hair

1. Type **30** beside **Age**. People change from child to old as you move it.
2. Open **Face and hair**, and set **Hair** to **Curly**.
3. Choose a **Hair color**.

![The same person with curly red hair](people/3-face.png)

Skin, eyes, beard and glasses are in the same place.

## 4. Choose a pose

Open **Pose, arms and legs**.

1. Set **Ready pose** to **Cheer**.
2. Pull one of the dots in the picture to change it. The pink dots move the hands, the feet and the hips.

![The person with both arms in the air](people/4-pose.png)

For exact angles, choose a **Joint** and use the sliders below it.

Do you only want a picture? Press **Scene** at the top, then **Render** and **Start render**, and you are done.

## 5. Make them walk

1. Press **Scene** at the top to go back to your scene.
2. Press **Center** to come closer. Drag the sky a little to see the person from the side.
3. Open **Movement** under **Shape** and choose **Walk**.
4. Press **Play**.

![The person walks, with the timeline under the picture](people/5-walk.png)

You get a video of 4 seconds, and the camera goes along. The walk takes over from the pose, so the arms come down.

- **Speed, in %** makes them faster or slower.
- **Move ahead** makes them go forward. Turn it off, and they walk in the same place.
- Try **Run**, **Wave**, **Dance**, **Jump** or **Talk with the hands** too.

## 6. Save the video

1. Press **Make video**, next to the other buttons of the timeline.
2. Set **Size** to **Tiny** for a first try, and press **Start render**.
3. Press **Save video** when it is finished.

**You made it!** The [animation tutorial](animate.md#7-save-the-video) has pictures of this. Press **Save scene** in the
**File** tab to keep the scene itself.

## If something is wrong

| Problem | Try this |
| --- | --- |
| There is no **People** button | You are in the browser version. It is only in the app |
| The dots are gone | Turn on **Dots for pulling arms and legs** under **Pose, arms and legs** |
| The pose is gone | A movement takes over from it. Set **Movement** to **None**, press **People** at the top and choose the **Ready pose** again |
| They walk the wrong way | Select the person and change **Turn** under **Angle** |
| They walk out of the picture | Go to the last moment on the timeline, move the camera and press **Use this view** |

## What to try next

- **More people.** Add some more, and give each one a movement. With **Select multiple** they can all get the same one, and
  **Between each, in s** makes them start one after another.
- **Your own movement.** [Record it on the timeline](guide.md#change-colors-in-a-video) and save it for others.
- **Your own clothes.** [Make them in Blender](clothes.md#make-them-in-blender), or put any shape on somebody.
