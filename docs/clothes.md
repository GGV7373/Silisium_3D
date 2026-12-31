# Make your own clothes

People in the app can wear any 3D model. The clothes find their place by themselves, and bend with the arms and legs.
This works in the app for Windows and Linux. The website shows clothes, but cannot put them on.

## Put on clothes you already have

1. Press **People** at the top, choose a **Person**, and open **Clothes**.
2. Press **Upload clothes** and choose a **GLB**, **OBJ** or **STL** file. It is put on at once.
3. If something is wrong, open the garment in the list:

| It looks like this | Do this |
| --- | --- |
| It is on the wrong part of the body | Choose another **Place** |
| It is back to front | Press **Turn it around** twice |
| It lies down | Press **Tip it over** |
| It is too small, or sits too low | Change **Size** and **Up** |
| Skin shows through | Pull **Looser** up a little |

4. Press **Save to My clothes** to use it on others, in every scene.

You can also select any shape in the scene, open **Wear as clothes**, and press **Put on**. A cone makes a fine party hat.
**Put on as it stands** keeps the shape just where you placed it, such as a badge or a backpack.

## Make them in Blender

Any 3D program works. In [Blender](https://www.blender.org), which is free:

1. In Silisium 3D, press **People** at the top and choose a **Person**. Open **Clothes > Make your own clothes** and press **Save this body as a model**.
2. In Blender, choose **File > Import > Wavefront (.obj)** and open `body.obj`. The arms point halfway down.
3. Make the garment around the body. A quick way to a shirt:
   - Select the body, press Tab, and select the faces that the shirt should cover.
   - Press Shift+D and then Esc to copy them, and then P and **Selection** to make them their own object.
   - Select the new object, press Tab, A and then Alt+S, and move the mouse to make it a little wider than the body.
4. Give it a material and a color or a picture, if you want.
5. Select only the garment, not the body. Choose **File > Export > glTF 2.0 (.glb)**, and turn on **Selected Objects** under **Include**.
6. Name the file after what it is, such as `red-shirt.glb`, and upload it.

## What makes clothes fit well

- **A good name.** The name tells where it belongs: *hat, cap, crown* go on top of the head. *Helmet, mask, glasses, scarf*
  go around it. *Shirt, jacket, sweater, hoodie* go on the upper body, *trousers, jeans, shorts, skirt* on the lower,
  *boxer, brief, truse* on the hips, *bra, bh* on the chest,
  *dress, coat, suit, costume* on all of it, and *shoes, boots, socks* on the feet. Without such a word, the shape decides.
- **Standing up, and facing the same way as the body you saved.**
- **Sleeves on both sides, at the same angle.** They can point down, out or anything between. The app sees where they are.
- **A little air.** About 1 cm between body and cloth is enough.
- **Enough triangles at the elbows and knees**, or the cloth bends in hard corners.
- **At most 60,000 triangles** for one garment. A few thousand is quicker. **Simplify** under **Shape** makes a model smaller.
- **Open at the neck, the hands and the waist.** Faces that close the holes would go through the body.

## Paint them

Press **Paint** at the top, choose a color and drag over the cloth. The paint stays in place when the person moves. In
a video the colors can change too, see **Change colors** in the [guide](guide.md#change-colors-in-a-video).

## Good to know

- Clothes follow the body. They do not swing or fall like real cloth, and a skirt does not fold when somebody sits.
- Shorts, crop tops and short dresses keep their length. Anything else is made as long as its part of the body.
- What is put on last lies on top. Put on the trousers last to tuck in the shirt.
- Put shoes, trousers and shirts on as separate garments, so each finds its own place.
- Bras, briefs and boxers are only for grown-ups. Everybody younger keeps the suit.
- Only use models that you have made, or that you are allowed to use.
