"use strict";
const fn = () =>
  (S.name || "silisium").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() ||
  "silisium";
let dl = null;
const dlp = Promise.resolve(self.claude?.use?.("downloads"))
  .then((d) => (dl = d || null))
  .catch(() => {});
async function save(name, data) {
  if (!self.claude?.use) {
    const u = URL.createObjectURL(
        data instanceof Blob
          ? data
          : new Blob([data], { type: "application/json" }),
      ),
      a = el("a", { href: u, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
    return say(name + " downloaded.");
  }
  if (!dl) {
    say("Preparing to save …");
    await Promise.race([dlp, new Promise((r) => setTimeout(r, 4000))]);
  }
  if (!dl)
    return say(
      name.endsWith("png")
        ? "Cannot save directly here. Long-press or right-click the image to save it."
        : "Saving is not available in this view.",
    );
  try {
    await dl.save({ filename: name, data });
    say(name + " saved.");
  } catch (e) {
    say(
      e?.code == "declined"
        ? "Saving was cancelled."
        : name.endsWith("png")
          ? "Could not save. Long-press or right-click the image instead."
          : "Could not save the file.",
    );
  }
}
$("savepng").onclick = () => blob && save(fn() + ".png", blob);
$("savejson").onclick = () =>
  save(fn() + ".json", JSON.stringify({ silisium: 1, S, mesh: usedMesh() }));
const num = (v, a, b, d) => (Number.isFinite(v) ? cl(v, a, b) : d),
  hx6 = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
// group names in scenes saved by the old Norwegian version
const OLD_GN = { "S\u00f8yle": "Column", Trapp: "Stairs", Gruppe: "Group" };
function clean(q) {
  const w = W0(),
    c = CAM();
  for (const k in w) {
    const v = q.w?.[k];
    if (typeof v != typeof w[k]) continue;
    w[k] =
      typeof v == "number"
        ? num(v, -360, 360, w[k])
        : k == "sky"
          ? SKIES[v]
            ? v
            : w[k]
          : k == "floor"
            ? FL[v]
              ? v
              : w[k]
            : typeof v == "string"
              ? hx6(v, w[k])
              : v;
  }
  w.planet = cl(w.planet, 0, 0.6);
  w.ft = Math.max(w.ft, 0.1);
  for (const k of ["yaw", "pitch", "dist", "fov"])
    c[k] = num(q.cam?.[k], -1e4, 1e4, c[k]);
  c.dist = cl(c.dist, 1.5, 50);
  c.fov = cl(c.fov, 0.2, 3);
  const v3 = (a, l, h, d) => [0, 1, 2].map((i) => num(a?.[i], l, h, d));
  c.t = v3(q.cam?.t, -100, 100, 1);
  return {
    name: String(q.name || "scene").slice(0, 60),
    w,
    cam: c,
    o: q.o
      .slice(0, 200)
      .filter((o) => TY[o.type] && (o.type != "mesh" || MESH[o.mesh]))
      .map((o, i) => {
        const M = o.mat || {};
        return {
          id: i + 1,
          type: o.type,
          ...(o.type == "mesh"
            ? { mesh: o.mesh, n: String(o.n || "Model").slice(0, 40) }
            : {}),
          ...(Number.isInteger(o.g) && o.g > 0
            ? {
                g: o.g,
                gn: String(OLD_GN[o.gn] || o.gn || "Group").slice(0, 30),
              }
            : {}),
          p: v3(o.p, -200, 200, 0),
          s: v3(o.s, 0.02, 50, 1),
          ry: num(o.ry, -360, 360, 0),
          rx: num(o.rx, -360, 360, 0),
          mat: Object.assign(
            {
              tex: TX[M.tex] ? M.tex : "plain",
              a: hx6(M.a, "#cccccc"),
              b: hx6(M.b, "#444444"),
              refl: num(M.refl, 0, 1, 0),
              glass: num(M.glass, 0, 1, 0),
              gloss: num(M.gloss, 0, 2, 0.5),
              k: num(M.k, 0.05, 20, 1),
            },
            /^data:image\//.test(M.src) ? { src: M.src } : {},
          ),
        };
      }),
  };
}
function meshes(m, S) {
  const map = {};
  for (const k in m || {}) {
    const d = m[k].d,
      q = un64(m[k].q);
    if (
      !Array.isArray(d) ||
      d.length != 3 ||
      !d.every((v) => v > 0) ||
      q.length % 18 ||
      q.length > 18 * 80000
    )
      continue;
    let id = k;
    if (MESH[k]) {
      let i = 1;
      while (MESH["m" + i]) i++;
      id = "m" + i;
    }
    meshOf(id, q, d);
    map[k] = id;
  }
  for (const o of S?.o || [])
    if (o.type == "mesh")
      o.mesh = Object.hasOwn(map, o.mesh) ? map[o.mesh] : null;
}
function picture(f, o) {
  const u = URL.createObjectURL(f),
    i = new Image();
  i.onload = () => {
    const c = el("canvas", { width: 128, height: 128 }),
      x = c.getContext("2d");
    let n;
    if (o) {
      n = S.o.filter((q) => q.id == o.id || (!solo && o.g && q.g == o.g));
      const s = Math.min(i.width, i.height);
      x.drawImage(
        i,
        (i.width - s) / 2,
        (i.height - s) / 2,
        s,
        s,
        0,
        0,
        128,
        128,
      );
    } else {
      x.drawImage(i, 0, 0, 128, 128);
      const [X, Z] = spot(),
        a = i.width / i.height,
        h = a > 1 ? 1.2 / a : 1.2,
        p = O("box", [X, h, Z], [h * a, h, 0.06], "Plastic");
      S.o.push(p);
      n = [p];
    }
    URL.revokeObjectURL(u);
    for (const q of n)
      Object.assign(q.mat, {
        tex: "image",
        src: c.toDataURL("image/jpeg", 0.88),
        k: 1,
        refl: Math.min(q.mat.refl, 0.15),
        glass: 0,
      });
    sel = n[0].id;
    ms.clear();
    panel();
    commit();
    touch();
    say(
      o
        ? "The image is now on the shape."
        : "The image stands as a panel in the scene.",
    );
  };
  i.onerror = () => {
    URL.revokeObjectURL(u);
    say("Could not read that image.");
  };
  i.src = u;
}
async function take(f, on) {
  if (busy) return say("Wait until the render is finished.");
  if (shown) leave();
  const x = f.name.split(".").pop().toLowerCase();
  try {
    if (x == "json") {
      const j = JSON.parse(await f.text());
      if (!Array.isArray(j?.S?.o))
        throw Error("That file is not a Silisium scene.");
      meshes(j.mesh, j.S);
      load(clean(j.S));
      commit();
      panel();
      touch();
      return say("Opened " + f.name + ".");
    }
    if (x == "obj" || x == "stl") {
      if (f.size > 60e6)
        throw Error("The file is too large. The limit is 60 MB.");
      say("Reading " + f.name + " …");
      await new Promise((r) => setTimeout(r, 30));
      const v =
        x == "obj" ? readOBJ(await f.text()) : readSTL(await f.arrayBuffer());
      const id = addMesh(v),
        d = MESH[id].dim,
        [X, Z] = spot(),
        o = O(
          "mesh",
          [X, d[1] * 1.2, Z],
          d.map((q) => q * 1.2),
          "Marble",
        );
      o.mesh = id;
      o.n = f.name.replace(/\.\w+$/, "").slice(0, 40);
      S.o.push(o);
      sel = o.id;
      ms.clear();
      solo = false;
      focus();
      tab = "form";
      commit();
      panel();
      touch();
      return say(f.name + " added, " + MESH[id].n + " triangles.");
    }
    if (f.type.startsWith("image/"))
      return picture(
        f,
        S.o.find((o) => o.id == on),
      );
    throw Error(
      "Can open images, OBJ, STL and Silisium scenes, but not ." + x + ".",
    );
  } catch (e) {
    say(
      e instanceof SyntaxError
        ? "That file is not a Silisium scene."
        : e.message || "Could not read the file.",
    );
  }
}
$("open").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) take(f);
};
$("img").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  cur() ? picture(f, cur()) : say("Select a shape first.");
};
addEventListener("dragover", (e) => {
  if (![...e.dataTransfer.types].includes("Files")) return;
  e.preventDefault();
  view.classList.add("drop");
});
addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) view.classList.remove("drop");
});
addEventListener("drop", (e) => {
  e.preventDefault();
  view.classList.remove("drop");
  const f = e.dataTransfer.files[0];
  if (!f) return;
  const v = paneOf(e);
  take(f, v ? at(e, v) : null);
});
