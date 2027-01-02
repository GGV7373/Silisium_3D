"use strict";
// ---------- 3D text ----------
// The letters are drawn as a picture, and the edges found in it become a model. So any
// font and any language works, and the scene file does not need the font.
const WORD_PX = 160, // height of the letters in that picture
  WORD_FONTS = { Michroma: "Wide", "IBM Plex Sans": "Plain", serif: "Classic", monospace: "Typewriter" };
// Triangles for the letters in a picture of w x h numbers, where over 0.5 is solid and the outermost lines are empty.
// They are `deep` thick, with edges cut off by `cut`. Everything is in pixels, with y up. See rust/src/models/text.rs
const letterTris = (f, w, h, deep, cut) => askRust("letters", [F64], [f], w, h, deep, cut)[0];
// a model of a word, ready for insert()
async function wordShape(text, font, edges) {
  const css = `600 ${WORD_PX}px "${font}", sans-serif`.replace(/"(serif|monospace)", sans-serif/, "$1");
  try {
    await document.fonts.load(css, text);
  } catch {} // then it is drawn with another one
  const c = el("canvas"),
    x = c.getContext("2d", { willReadFrequently: true });
  x.font = css;
  const m = x.measureText(text),
    [l, r, up, down] = [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent].map((v) => Math.ceil(v) + 2),
    w = l + r,
    h = up + down;
  if (!(w > 4 && h > 4)) throw Error("There is nothing to see in that text.");
  if (w > 12000) throw Error("That text is too long. Use fewer letters.");
  c.width = w;
  c.height = h;
  x.font = css;
  x.fillText(text, l, up);
  const d = x.getImageData(0, 0, w, h).data,
    v = letterTris(Float32Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] / 255), w, h, WORD_PX * 0.25, edges ? WORD_PX * 0.02 : 0);
  if (!v.length) throw Error("There is nothing to see in that text.");
  const id = addMesh(v),
    { dim } = MESH[id],
    // one unit high, but not wider than the picture
    k = Math.min(0.5 / dim[1], 3.2 / dim[0]),
    s = dim.map((q) => q * k),
    o = O("mesh", [0, s[1], 0], s, "Chrome");
  o.mesh = id;
  o.n = text.slice(0, 40);
  return o;
}
