"use strict";
// ---------- choosing a pose for a GLB model ----------
// Draws triangles from glbTriangles() on a canvas, seen a little from the side. Quick
// and simple, since the model is not in the scene yet.
function drawModel(c, { R }) {
  const { width: W, height: H } = c,
    [px] = askIn(R, "tris_draw", [Uint8ClampedArray], [], [W, H]);
  c.getContext("2d").putImageData(new ImageData(px, W, H), 0, 0);
}
// Asks which pose of model G to add. Gives the triangles in that pose, or null if the
// user cancels.
// `now` is the pose it has already, { a: animation, at: moment from 0 to 1 }.
function choosePose(G, images, anims, now) {
  const D = $("pose"),
    list = el("select", { id: "posea" }),
    time = el("input", { type: "range", id: "poset", min: 0, max: 1, step: 0.002, value: 0 }),
    sec = el("span"),
    row = el(
      "div",
      { className: "f" },
      el("label", { htmlFor: "poset", textContent: "Moment" }),
      time,
      sec,
    ),
    model = () => {
      const a = anims[list.value],
        t = a && a.from + (a.to - a.from) * time.value;
      row.hidden = !a || a.to <= a.from;
      sec.textContent = a ? (t - a.from).toFixed(2) + " s" : "";
      return glbTriangles(a ? glbPose(G, a, t) : G, images);
    };
  list.append(
    el("option", { value: "", textContent: "As in the file" }),
    ...anims.map((a, i) => el("option", { value: i, textContent: a.name })),
  );
  $("posef").replaceChildren(
    el(
      "div",
      { className: "f w" },
      el("label", { htmlFor: "posea", textContent: "Pose" }),
      list,
    ),
    row,
  );
  if (now) {
    if (anims[now.a]) list.value = now.a;
    time.value = now.at;
  }
  $("poseok").textContent = now ? "Change pose" : "Add model";
  let T = model(),
    wait = 0;
  drawModel($("posec"), T);
  const show = () => {
    cancelAnimationFrame(wait);
    wait = requestAnimationFrame(() => drawModel($("posec"), (T = model())));
  };
  list.onchange = () => {
    time.value = 0;
    show();
  };
  time.oninput = show;
  D.returnValue = "";
  D.showModal();
  return new Promise((done, fail) => {
    D.onclose = () => {
      cancelAnimationFrame(wait);
      try {
        // the last change may not be drawn yet
        done(D.returnValue == "ok" ? { ...model(), pose: { a: list.value === "" ? -1 : +list.value, at: +time.value } } : null);
      } catch (e) {
        fail(e);
      }
    };
  });
}
// ---------- another pose for a model in the scene ----------
// The file is needed for that, so the newest ones are kept in IndexedDB, by their
// fingerprint. If it is gone, or the scene is from another computer, the user picks it again.
const KEEP_GLB = 10;
async function printOf(buf) {
  // only on https and localhost in some browsers; without it the length has to do
  const h = await crypto.subtle?.digest("SHA-1", buf).catch(() => null);
  return h ? Array.from(new Uint8Array(h), (v) => v.toString(16).padStart(2, "0")).join("") : "n" + buf.byteLength;
}
async function keepGLB(buf) {
  const f = await printOf(buf);
  try {
    const list = ((await shelf("readonly", (s) => s.get("glbs"))) || []).filter((k) => k != f);
    list.push(f);
    const old = list.splice(0, Math.max(0, list.length - KEEP_GLB));
    await shelf("readwrite", (s) => {
      for (const k of old) s.delete("glb " + k);
      s.put(buf, "glb " + f);
      return s.put(list, "glbs");
    });
  } catch {} // no room: then the file is asked for
  return f;
}
// the file of a model, or null if it is not here
const oldGLB = (f) => shelf("readonly", (s) => s.get("glb " + f)).catch(() => null);
// Gives the pieces `old` of a model the shapes of the new parts `a`. What was done with the
// old pieces is kept: where they stand, their size and turn, surface, lamp and layer.
function newPose(old, a) {
  const first = old.reduce((p, q) => (Math.hypot(...q.glb.s) > Math.hypot(...p.glb.s) ? q : p)),
    R = rotOf(first),
    f = first.s.map((v, i) => v / first.glb.s[i]);
  return a.map((o) => {
    // the old piece with the most similar surface in the file
    const far = (q) => (q.glb.t == o.glb.t ? 0 : 9) + Math.hypot(...q.glb.c.map((v, i) => v - o.glb.c[i])),
      q = old.reduce((p, r) => (far(r) < far(p) ? r : p)),
      d = o.p.map((v, i) => (v - first.glb.p[i]) * f[i]),
      k = { ...copy(q), mesh: o.mesh, glb: { ...o.glb, f: q.glb.f } };
    delete k.at; // places at the cameras are for the old pieces
    k.p = first.p.map((v, i) => v + R[i * 3] * d[0] + R[i * 3 + 1] * d[1] + R[i * 3 + 2] * d[2]);
    k.s = o.s.map((v, i) => v * f[i]);
    k.rx = first.rx;
    k.ry = first.ry;
    k.rz = first.rz;
    if (o.g) return Object.assign(k, { g: q.g || o.g, gn: q.gn || o.gn });
    return k;
  });
}
// `buf` is the file, if the user had to pick it
async function changePose(n, buf) {
  const old = n.filter((o) => o.glb),
    { f, k, from, a, at } = old[0].glb;
  buf ||= await oldGLB(f);
  if (!buf) {
    const i = el("input", { type: "file", accept: ".glb" });
    i.onchange = () => i.files[0]?.arrayBuffer().then((b) => changePose(n, b));
    say("Choose the file of " + old[0].n + " again.");
    return i.click();
  }
  try {
    if ((await printOf(buf)) != f) throw Error("That is not the file this model came from.");
    const parts = await readGLB(buf, old[0].n, (G, im, an) => choosePose(G, im, an, { a, at }), { k, from });
    if (!parts) return say("The pose is the same as before.");
    if (busy) throw Error("Wait until the render is finished.");
    // it may have been deleted or changed while the window was open
    if (!old.every((o) => S.o.includes(o))) throw Error("The model is not there any more.");
    if (S.o.length - old.length + parts.length > MAX_SHAPES) throw Error("There is no room for more shapes.");
    keepGLB(buf);
    const now = newPose(old, parts);
    for (const o of now) o.id = nid++;
    const i = S.o.indexOf(old[0]);
    S.o = S.o.filter((o) => !old.includes(o));
    S.o.splice(i, 0, ...now);
    sel = now[0].id;
    plainPick();
    settle();
    say("The pose is changed.");
  } catch (e) {
    say(e.message);
  }
}
