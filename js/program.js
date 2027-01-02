"use strict";
// ---------- what only the program does ----------
// The program in app/ shows this same page, and then APP calls its Rust code. Nothing here is used on
// the website. app/src/draw.rs draws, and app/src/files.rs opens and saves.
const call = (name, body, headers) => APP.invoke(name, body, { headers });
// ---------- drawing with all cores and one copy of each model ----------
let runs = 0, // pictures that have been started
  modelNo = 0; // models that have been moved
const THERE = new Map(); // the models that are there, by M.I: their number, and the last picture that used them
let loose = []; // the numbers of those that cannot be used again
// Does fill() with an RS that writes down what it is told, for play() in draw.rs: a list of numbers,
// where each step has its kind first. `n` is how many models there are already
function tape(n, fill) {
  const old = [RS, SENT, sent],
    out = [],
    put = (...a) => void out.push(new Uint8Array(Float64Array.from(a).buffer));
  let next,
    pics = 0;
  for (const id of loose) put(3, id);
  loose = [];
  for (const [I, q] of THERE)
    if (q.run < runs - 4) {
      put(3, q.id);
      THERE.delete(I);
    }
  SENT = new WeakMap();
  RS = {
    put(a) {
      put(0, a.byteLength);
      out.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), new Uint8Array(-a.byteLength & 7));
    },
    // the number of model M if it is there, or else mesh() comes next
    known(M) {
      const q = THERE.get(M.I);
      if (q) {
        q.run = runs;
        put(2, q.id);
        return n++;
      }
      next = ++modelNo;
      // one whose picture is still loading is moved again later
      if (M.pic && !M.pic.px) loose.push(next);
      else THERE.set(M.I, { id: next, run: runs });
    },
    mesh(...a) {
      put(1, next, ...a);
      return n++;
    },
    pic(w, h) {
      put(4, w, h);
      return pics++;
    },
    scene: (i) => put(5, i),
    noise: () => put(6),
  };
  try {
    fill();
  } finally {
    [RS, SENT, sent] = old;
  }
  const all = new Uint8Array(out.reduce((s, a) => s + a.length, 0));
  let at = 0;
  for (const a of out) {
    all.set(a, at);
    at += a.length;
  }
  return all;
}
// Stand-ins for n workers, see crewRender(). They share one picture in the program
function appCrew(n) {
  const run = ++runs,
    frames = new Map(), // those that are on their way or there
    crew = [];
  let start, // when the scene is there
    J,
    kept = 0; // models for the whole video
  const work = async (w, m) => {
    if (m.G) {
      J ??= m;
      start ??= call(
        "begin",
        tape(0, () => {
          toRust(m.G);
          RS.noise();
          m.meshes?.forEach(modelToRust);
          kept = m.meshes?.length || 0;
          if (m.K) sceneToRust(m.K, 0);
        }),
        { run: "" + run },
      );
      return start;
    }
    const f = (w.f = Math.floor(m.y0 / J.H));
    if (m.K && !frames.has(f)) {
      const t = tape(kept, () => sceneToRust(m.K, 0)),
        from = Math.min(...crew.map((w) => w.f));
      frames.set(f, start.then(() => call("frame", t, { run: "" + run, frame: "" + f, from: "" + from })));
      for (const k of frames.keys()) if (k < from) frames.delete(k);
    }
    await start;
    await frames.get(f);
    const b = await call("strip", workNumbers(J, m.y0, m.y1), { run: "" + run, frame: "" + f }),
      p = J.W * (m.y1 - m.y0) * 4;
    w.onmessage?.({ data: { y0: m.y0, d: new Uint8ClampedArray(b, 0, p), hot: new Uint8Array(b, p) } });
  };
  for (let i = 0; i < n; i++)
    crew.push({
      f: 0,
      postMessage(m) {
        work(this, m).catch((e) => this.onerror?.({ preventDefault() {}, message: e }));
      },
      terminate() {
        this.onmessage = this.onerror = null;
        // the scene may still be on its way
        if (this == crew[0]) (start || Promise.resolve()).catch(() => {}).then(() => APP.invoke("stop", { run }));
      },
    });
  return crew;
}
// ---------- files ----------
const PATHS = new Map(), // where each opened scene is saved, by S.id
  baseOf = (p) => p.split(/[\\/]/).pop();
// ---------- a scene file that another program changes ----------
// An AI or an editor can save the file of the scene that is open. Then it is opened again by itself
const STAMPS = new Map(), // what each file was when it was read or saved here, see stamp_of() in files.rs
  fileStamp = (path) => APP.invoke("stamp", { path }).catch(() => null);
let looking = false,
  lastStamp = null, // what the file was the last time, since it may still be on its way
  toldOf = null; // the change that the user knows about
// after the scene is saved in the file
async function savedIn(path) {
  camWritten = JSON.stringify(S.cam);
  STAMPS.set(path, await fileStamp(path));
}
async function lookAtFile() {
  const path = PATHS.get(S.id);
  if (!path) $("again").hidden = true;
  if (looking || !path || busy || shown || dr || timeOn || studio || placing || document.querySelector("dialog[open]")) return;
  looking = true;
  try {
    const now = await fileStamp(path),
      { id } = S,
      was = STAMPS.get(path);
    if (!now || PATHS.get(id) != path || busy || dr) return;
    if (!was) STAMPS.set(path, now);
    if (!was || now == was) return void ($("again").hidden = true);
    if (now != lastStamp) return void (lastStamp = now);
    // what the user has done is not thrown away
    if (unsaved()) {
      $("again").hidden = false;
      if (toldOf != now) say(baseOf(path) + " was changed by another program, and you have changes that are not saved. To use the file instead, press Open the changed file in the File tab.");
      toldOf = now;
      return;
    }
    await openAgain(path, now);
  } finally {
    looking = false;
  }
}
// Opens the file of the scene again. You see it from the same place, unless the camera in the file is another one
async function openAgain(path, now) {
  const { cam, id } = S,
    was = camWritten,
    add = $("addto").checked;
  // one that cannot be read is told about once
  STAMPS.set(path, now);
  $("again").hidden = true;
  $("addto").checked = false;
  try {
    await openPath(path);
  } finally {
    $("addto").checked = add;
  }
  if (S.id == id) return;
  if (camWritten == was) {
    for (const k of ORBIT) S.cam[k] = cam[k];
    settle();
  }
  // it says so itself if something is wrong in the file
  if (!/ But /.test($("stat").textContent)) say(baseOf(path) + " was changed by another program, so it is opened again. Undo brings back the scene from before.");
}
// Asks where to put a file, and gives the path, or null
async function saveAs(name, data) {
  try {
    const p = await call("save_as", new Uint8Array(await new Blob([data]).arrayBuffer()), { name: encodeURIComponent(name) });
    say(p ? "Saved " + baseOf(p) + "." : "Nothing was saved.");
    return p;
  } catch (e) {
    say("The file was not saved. " + e);
    return null;
  }
}
// saves the scene over its file, or asks for a new one
async function saveScene(asNew) {
  commit();
  const { id } = S,
    path = PATHS.get(id),
    text = sceneText(),
    large = shapesIn(comp(S)).some((o) => o.mesh?.n > WEB_TRI) ? " It has a model that is too large for the website. For that, press Save a copy for the website." : "";
  if (path && !asNew)
    try {
      await call("save", new TextEncoder().encode(text), { path: encodeURIComponent(path) });
      keptNow();
      store();
      await savedIn(path);
      return say("Saved " + baseOf(path) + "." + large);
    } catch (e) {
      return say("The scene was not saved. " + e);
    }
  let p;
  if (project && !asNew)
    try {
      p = await toProject("scenes", fn() + ".silisium.json", text);
      say("Saved " + baseOf(p) + " in the project.");
    } catch (e) {
      return say("The scene was not saved. " + e);
    }
  else p = await saveAs(fn() + ".silisium.json", text);
  if (!p) return;
  PATHS.set(id, p);
  if (S.id == id) keptNow();
  await savedIn(p);
  store();
  projectUI();
  if (large) say("Saved " + baseOf(p) + "." + large);
  showRecent();
}
// a copy of the scene where every model is small enough for the website
async function saveWeb() {
  if (busy) return;
  commit();
  const old = S.o,
    size = (o) => MESH[o.mesh].n;
  if (!allIn(S.o).some((o) => o.type == "mesh" && size(o) > WEB_TRI))
    return say("The website can open this scene as it is, so press Save scene.");
  say("Making the models smaller. This can take some minutes …");
  await new Promise((r) => setTimeout(r, 30));
  if (busy || S.o != old) return say("The scene changed, so no copy was made.");
  const made = [],
    parts = { ...OWN };
  let text;
  try {
    S.o = copy(old);
    // a part never changes, so these are others with the same names
    for (const k in OWN) OWN[k] = copy(OWN[k]);
    for (const o of new Set(allIn(S.o)))
      if (o.type == "mesh" && size(o) > WEB_TRI) {
        simplify([o], WEB_TRI / size(o), true);
        made.push(o.mesh);
        if (size(o) > WEB_TRI) throw Error((o.n || "A model") + " cannot be made small enough.");
      }
    text = sceneText();
  } catch (e) {
    return say("No copy was made. " + (e.message || e));
  } finally {
    S.o = old;
    Object.assign(OWN, parts);
    for (const id of made) delete MESH[id];
  }
  await saveAs(fn() + "-website.silisium.json", text);
}
// `near` has the files that may belong to an OBJ model
async function openPath(path, near = []) {
  try {
    // from before it is read, so a change after that is seen
    const now = await fileStamp(path),
      file = async (p) => new File([await APP.invoke("read", { path: p })], baseOf(p)),
      f = await file(path),
      more = /\.obj$/i.test(path) ? await Promise.all(near.filter((p) => /\.(mtl|png|jpe?g|webp|bmp)$/i.test(p)).map(file)) : [],
      { id } = S,
      add = $("addto").checked;
    // a scene among the models is something to add, and one of the project is not
    if (/\.json$/i.test(path) && near.length) $("addto").checked = true;
    else if (project?.scenes.includes(path)) $("addto").checked = false;
    try {
      await take(f, null, [f, ...more]);
    } finally {
      $("addto").checked = add;
    }
    // models are added to the scene that is there
    if (S.id != id) {
      PATHS.set(S.id, path);
      STAMPS.set(path, now);
      keptNow();
      store();
      projectUI();
    }
  } catch (e) {
    say("Could not open " + baseOf(path) + ". " + e);
  }
  showRecent();
}
// the files the program was started with, or that were double-clicked while it was open
async function openWaiting() {
  const a = await APP.invoke("waiting");
  for (const p of a) await openPath(p);
  return a.length;
}
async function showRecent() {
  const a = await APP.invoke("recent"),
    here = PATHS.get(S.id);
  $("recent").replaceChildren(
    ...a.filter((p) => p != here).map((p) => el("button", { textContent: baseOf(p), title: p, onclick: async () => ($("addto").checked || (await mayLeave())) && openPath(p) })),
  );
  $("recenth").hidden = !$("recent").children.length;
}
// silisium-3d --check: tells what is wrong in the scene, and closes the program
async function checkOnly() {
  try {
    const [path] = await APP.invoke("waiting"),
      text = new TextDecoder().decode(await APP.invoke("read", { path }));
    let j;
    try {
      j = JSON.parse(text);
    } catch (e) {
      throw "The file is not complete JSON. " + e.message;
    }
    const wrong = await openScene(j, baseOf(path)),
      maybe = troubles(wrong.names),
      costs = S.o.length ? [["A picture", null], ...(S.film ? [["The video", []]] : [])] : [],
      cost = [],
      list = (title, a) => (a.length ? [title, ...a.map((t) => "- " + t)] : []);
    for (const [n, film] of costs) cost.push(`${n}: ${costText(await costOf(film, undefined, wrong.names))}`);
    await APP.invoke("rendered", {
      said: [...list("Wrong, and must be corrected:", wrong), ...list("Look at this. It can be as it should:", maybe), ...(wrong.length || maybe.length ? [] : ["Nothing is wrong."]), ...list("What it costs on this computer:", cost)].join("\n"),
      bad: wrong.length > 0,
    });
  } catch (e) {
    await APP.invoke("rendered", { error: String(e?.message || e) });
  }
}
// The frames of a video that is not finished, in a file beside where it will be. Each part is the length of a text, the
// text, and the frames. The last part can be cut off, so one that goes on writes all of it again
function fileKeeper() {
  let there = null; // what was in the file
  return {
    async about() {
      if (there) return there;
      const b = await call("kept"),
        v = new DataView(b),
        frames = [];
      let q = null;
      for (let at = 0; at + 4 <= b.byteLength; ) {
        const start = at + 4 + v.getUint32(at, true);
        if (start > b.byteLength) break;
        const { sizes, ...about } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, at + 4, start - at - 4)));
        at = start + sizes.reduce((s, [n]) => s + n, 0);
        if (at > b.byteLength) break;
        let from = start;
        for (const [n, key] of sizes) frames.push({ d: new Uint8Array(b, from, n), key: !!key }), (from += n);
        q = about;
      }
      return (there = q && { ...q, frames });
    },
    all: async () => ({ frames: there.frames, parts: 0, kept: 0 }),
    async put(number, part, about) {
      const text = new TextEncoder().encode(JSON.stringify({ ...about, sizes: part.map((f) => [f.d.length, +f.key]) })),
        size = new Uint8Array(4);
      new DataView(size.buffer).setUint32(0, text.length, true);
      await call("keep", new Uint8Array(await new Blob([size, text, ...part.map((f) => f.d)]).arrayBuffer()), { number: "" + number });
    },
  };
}
// silisium-3d --render, --draft and --sheet: draws the scene, or a contact sheet of its animation, and closes the program
async function renderOnly(path, how) {
  if (how == "--check") return checkOnly();
  try {
    await openWaiting();
    if (!PATHS.get(S.id)) throw $("stat").textContent;
    // one that was stopped goes on by itself
    keeper = fileKeeper();
    const b = await renderAs(path, how);
    // crewRender() goes on without the program if that fails, and then nobody would find out
    if (noCrew) throw "The program could not draw, so the page did.";
    await call("rendered", new Uint8Array(await b.arrayBuffer()));
  } catch (e) {
    await APP.invoke("rendered", { error: String(e?.message || e) });
  }
}
// is version a, such as v1.10, newer than b?
function newer(a, b) {
  const [p, q] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((p[i] || 0) != (q[i] || 0)) return (p[i] || 0) > (q[i] || 0);
  return false;
}
// Tells when there is a newer program. `asked` is true when the user wants to know, and then there is always an answer
async function askNew(asked) {
  try {
    const r = await fetch("https://api.github.com/repos/GGV7373/Silisium_3D/releases/latest");
    if (!r.ok) throw Error("GitHub answered " + r.status);
    const { tag_name: v } = await r.json(),
      now = await APP.invoke("version");
    if (!/^v\d+(\.\d+){0,2}$/.test(v)) throw Error("GitHub gave no version");
    if (!newer(v, now)) {
      if (asked) say("You have the newest version, " + now + ".");
      return;
    }
    if (!asked && localStorage.getItem("silisium-new") == v) return;
    const can = await APP.invoke("can_update");
    $("newv").textContent = v.slice(1);
    $("newup").hidden = !can;
    $("newget").hidden = can;
    $("newhow").textContent = can ? "Your scenes and projects stay as they are." : "You run it from the source. Get the new source and start it again, or download the program.";
    $("newup").onclick = update;
    $("newno").onclick = () => {
      $("new").hidden = true;
      try {
        localStorage.setItem("silisium-new", v);
      } catch {}
    };
    $("new").hidden = false;
  } catch (e) {
    if (asked) say("Could not look for a new version. " + e.message);
  }
}
async function update() {
  if (busy) return say("Wait until the render is finished.");
  if (!(await mayLeave())) return;
  store();
  $("newup").disabled = true;
  $("newhow").textContent = "Downloading the new version …";
  try {
    const file = await APP.invoke("update");
    $("newhow").textContent = "Press Install in the window that opened, and then start Silisium 3D again. If no window opened, run this in a terminal: flatpak install " + file +
      // an installation from before the releases were signed never checks them, and then Flatpak refuses to look for new ones
      ". Did you first install version 1.3.2 or older? Then remove Silisium 3D once before you press Install, and keep its data. After that, your software center finds new versions by itself.";
  } catch (e) {
    $("newhow").textContent = "It was not updated. " + e;
    $("newget").hidden = false;
  }
  $("newup").disabled = false;
}
async function startProgram() {
  loadBody();
  $("saveas").hidden = $("saveweb").hidden = $("newask").hidden = false;
  $("newask").onclick = () => askNew(true);
  $("saveas").onclick = () => saveScene(true);
  $("saveweb").onclick = saveWeb;
  $("savejson").onclick = () => saveScene();
  $("again").onclick = async () => {
    const path = PATHS.get(S.id);
    if (path && !busy) openAgain(path, await fileStamp(path));
  };
  $("open").onclick = (e) => {
    e.preventDefault();
    chooseScene();
  };
  const out = await APP.invoke("rendering");
  if (out) return renderOnly(...out);
  askNew();
  projectUI();
  // the scene from last time may not be saved. One that nobody has changed needs no question
  const at = localStorage.getItem("silisium-at"),
    look = (o) => JSON.stringify(o.map((q) => [q.type, q.p, q.s, q.mat.a]));
  if (at) PATHS.set(S.id, at);
  if (localStorage.getItem("silisium-kept") == "1") keptNow();
  else if (look(S.o) != look(DEMO["Chrome Ball"]().o)) KEPT.set(S.id, "from last time");
  const files = await openWaiting();
  showRecent();
  if (!files) showProjects();
  setInterval(lookAtFile, 1000);
}
