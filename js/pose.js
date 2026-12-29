"use strict";
// ---------- choosing a pose for a GLB model ----------
// Draws triangles from glbTriangles() on a canvas, seen a little from the side. Quick
// and simple, since the model is not in the scene yet.
function drawModel(c, { pos, uv, surf }) {
  const x = c.getContext("2d"),
    { width: W, height: H } = c,
    im = x.createImageData(W, H),
    near = new Float32Array(W * H).fill(1e9),
    P = new Float32Array(pos.length),
    lo = [1e9, 1e9],
    hi = [-1e9, -1e9],
    [ca, sa, cb, sb] = [C(0.45), Si(0.45), C(0.15), Si(0.15)];
  for (let i = 0; i < pos.length; i += 3) {
    const z = pos[i + 2] * ca + pos[i] * sa;
    P[i] = pos[i] * ca - pos[i + 2] * sa;
    P[i + 1] = pos[i + 1] * cb + z * sb;
    P[i + 2] = z * cb - pos[i + 1] * sb;
    for (const k of [0, 1]) {
      lo[k] = Math.min(lo[k], P[i + k]);
      hi[k] = Math.max(hi[k], P[i + k]);
    }
  }
  const k = 0.92 * Math.min(W / (hi[0] - lo[0] || 1), H / (hi[1] - lo[1] || 1));
  for (let i = 0; i < P.length; i += 3) {
    P[i] = W / 2 + (P[i] - (lo[0] + hi[0]) / 2) * k;
    P[i + 1] = H / 2 - (P[i + 1] - (lo[1] + hi[1]) / 2) * k;
    P[i + 2] *= k;
  }
  surf.forEach(({ s, skin }, t) => {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = P.subarray(t * 9, t * 9 + 9),
      area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) return;
    // light from the upper left, on the side that is seen
    const n = [
        (by - ay) * (cz - az) - (bz - az) * (cy - ay),
        (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
        area,
      ],
      l = Math.hypot(...n) * (area > 0 ? -1 : 1),
      light = 0.45 + 0.55 * Math.max((-0.5 * n[0] - 0.6 * n[1] - 0.62 * n[2]) / l, 0);
    let col = s;
    if (skin) {
      const { width: w, height: h, data: d } = skin.im,
        at = (o, n) => {
          const v = (uv[t * 6 + o] + uv[t * 6 + 2 + o] + uv[t * 6 + 4 + o]) / 3;
          return Math.min(n - 1, Math.floor((v - Math.floor(v)) * n));
        },
        q = (at(1, h) * w + at(0, w)) * 4;
      if (d[q + 3] < skin.limit * 255) return;
      col = [0, 1, 2].map((i) => (s[i] * d[q + i]) / 255);
    }
    const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))),
      y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= x1; x++) {
        const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area,
          w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const z = az + v * (bz - az) + w * (cz - az),
          i = y * W + x;
        if (z >= near[i]) continue;
        near[i] = z;
        for (let j = 0; j < 3; j++) im.data[i * 4 + j] = col[j] * light * 255;
        im.data[i * 4 + 3] = 255;
      }
  });
  x.putImageData(im, 0, 0);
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
    ms.clear();
    solo = false;
    commit();
    panel();
    touch();
    say("The pose is changed.");
  } catch (e) {
    say(e.message);
  }
}
