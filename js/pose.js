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
function choosePose(G, images, anims) {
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
        done(D.returnValue == "ok" ? model() : null);
      } catch (e) {
        fail(e);
      }
    };
  });
}
