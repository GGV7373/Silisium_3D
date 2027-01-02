"use strict";
// ---------- render ----------
let pic = null, // canvas with the finished image, or a finished video
  movie = null; // the video being made
// The address of a finished video. WebKitGTK, which the program uses on Linux, stops in the middle of a video that comes
// from a blob, so there it gets the video piece by piece
function videoURL(b) {
  if (!APP || !/Linux/.test(navigator.userAgent) || !window.MediaSource?.isTypeSupported(b.type)) return URL.createObjectURL(b);
  const m = new MediaSource();
  const fill = async () => {
    try {
      const to = m.addSourceBuffer(b.type);
      for (let i = 0; i < b.size; i += 4e6) {
        const d = await b.slice(i, i + 4e6).arrayBuffer();
        await new Promise((ok, no) => {
          to.onupdateend = ok;
          to.onerror = no;
          to.appendBuffer(d);
        });
      }
    } catch {
      // closed if somebody went back to the scene
      if (m.readyState == "open") say("The video is too large to play all of it here. Save video keeps everything.");
    }
    if (m.readyState == "open") m.endOfStream();
  };
  m.addEventListener("sourceopen", fill, { once: true });
  return URL.createObjectURL(m);
}
function stopRender(why) {
  job++;
  stopCrew();
  const m = movie;
  movie = null;
  if (m?.print && (m.parts || performance.now() - m.at > KEEP)) {
    why += " The finished pictures are kept, so Make video can go on from there.";
    keepFilm(m).then(() => m.stop());
  } else m?.stop();
  busy = false;
  fit();
  ui();
  touch();
  say(why);
}
// ---------- go on with a stopped video ----------
// The finished frames of a video are kept in the browser while it is made. So a crash costs a few pictures, and not all
// night. There is only room for one video, and a short one does not take the place of another
let KEEP = 20000; // milliseconds between each time
let keptPic = null; // the finished video that is kept too, until somebody saves it
const keptKeys = () => IDBKeyRange.bound("video", "video-\uffff"),
  forgetFilm = () => shelf("readwrite", (s) => s.delete(keptKeys())).catch(() => {});
// Where they are kept. renderOnly() in program.js has a file instead
let keeper = {
  // { print, codec, n: how many frames }
  about: () => shelf("readonly", (s) => s.get("video")),
  // the frames, and how many parts they are in. `kept` is how many of them need not be put there again
  async all() {
    const parts = await shelf("readonly", (s) => s.getAll(IDBKeyRange.bound("video-", "video-\uffff"))),
      frames = parts.flat();
    return { frames, parts: parts.length, kept: frames.length };
  },
  // part number 0 takes the place of what was there
  put: (number, part, about) =>
    shelf("readwrite", (s) => {
      if (!number) s.delete(keptKeys());
      s.put(part, "video-" + String(number).padStart(6, "0"));
      return s.put(about, "video");
    }),
};
// A short text that is the same only if the video will be, also after the scene is opened again
function filmPrint([from = 0, to = filmLong()]) {
  const q = clean(copy({ ...S, o: shapesAt(S.o, 0) })),
    still = Object.keys(S.film?.cam || {}).length ? null : ORBIT.map((k) => S.cam[k]);
  for (const k of ["id", "lay", "layers", "cam", "cams", "name"]) delete q[k];
  const text = JSON.stringify([q, still, cleanOut(OUT), from, to, usedMesh(), usedPaint(), usedOwn(), WASM.length]);
  let [a, b] = [1, 2];
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677) ^ (a >>> 15);
  }
  return [text.length, a >>> 0, b >>> 0].join("-");
}
// Keeps the frames of movie m that are new since the last time. One waits for the one before it
const keepFilm = (m) => (m.keeping = Promise.resolve(m.keeping).then(() => keepNew(m)));
async function keepNew(m) {
  m.at = performance.now();
  try {
    await m.flush();
    const all = m.frames.length;
    await keeper.put(m.parts, m.frames.slice(m.kept, all), { print: m.print, codec: m.codec, n: all });
    m.kept = all;
    m.parts++;
  } catch (e) {
    // the video itself goes on
    console.warn("The pictures could not be kept.", e);
  }
}
// how many frames are kept of the video from film[0] to film[1], or 0
async function keptFrames(film) {
  const q = await keeper.about().catch(() => null);
  return q && q.print == filmPrint(film) ? q.n : 0;
}
// A contact sheet: small pictures from an animation beside each other, with the second each one shows. It gets them as
// encoder() does
const SHEET = [4, 3]; // beside and above each other
function sheetOf(w, h, secs) {
  const [cols, rows] = SHEET,
    gap = Math.ceil(w / 60),
    canvas = el("canvas", { width: cols * (w + gap) + gap, height: rows * (h + gap) + gap }),
    x = canvas.getContext("2d"),
    size = Math.round(Math.max(w / 20, 10));
  let n = 0;
  x.fillStyle = "#101014";
  x.fillRect(0, 0, canvas.width, canvas.height);
  return {
    canvas,
    add(pic) {
      const [a, b] = [gap + (n % cols) * (w + gap), gap + Math.floor(n / cols) * (h + gap)],
        text = secs[n++].toFixed(1) + " s";
      x.drawImage(pic, a, b);
      x.font = `bold ${size}px sans-serif`;
      x.fillStyle = "#000000a0";
      x.fillRect(a, b + h - size * 1.6, x.measureText(text).width + size, size * 1.6);
      x.fillStyle = "#fff";
      x.fillText(text, a + size / 2, b + h - size * 0.5);
    },
    stop() {},
  };
}
// `film` makes a video of the animation instead of one picture, or of a part of it: [from, to] in seconds. `area` draws only
// a part: its left, top, right and bottom edge, from 0 to 1. `sheet` makes a contact sheet of the animation and no video.
// `on` goes on with the video that is kept, see keptFrames(). `draft` makes a small and quick one, see DRAFT. It is never
// kept, so it does not take the place of a long video
const DRAFT = { sharp: true, scale: 1, aa: 1 }; // instead of what is in OUT
async function render(film, area, sheet, on, draft) {
  if (busy) return stopRender("Render cancelled.");
  if (allIn(S.o).some((o) => o.limb) && !hasBody()) {
    await loadBody();
    if (busy) return; // Render was pressed twice
  }
  asked++; // the cost is not worked out any more
  leave();
  clearTimeout(fine);
  cancelAnimationFrame(fast);
  busy = true;
  fit();
  glc.className = "now off";
  const me = ++job,
    cost = on || draft ? null : told,
    { sharp, scale, aa, smart, shade, deep, cols, dither, bloom, flare, glint, look, tint, tinted, corners, edges, retro } = draft ? { ...OUT, ...DRAFT } : OUT,
    scene = draft ? { ...S, w: { ...S.w, soft: 0 } } : S, // soft shadows take long
    bare = !film && OUT.back == "clear",
    [W, H] = wh().map((v) => (sheet ? Math.round(v / 2) : sharp ? v * scale : v)),
    px = sharp || sheet ? 1 : scale,
    [from, to] = film ? [film[0] ?? 0, film[1] ?? filmLong()] : [],
    // from the first moment to the last
    fps = sheet ? (SHEET[0] * SHEET[1] - 1) / Math.max(to - from, 0.1) : OUT.fps,
    cs = film ? filmShots(S.film, fps, sheet ? 0 : OUT.move, W / H, from, sheet ? Math.max(to, from + 0.1) : to, S.cam) : [cam(S.cam, W / H)],
    [X0, Y0, X1, Y1] = (area || [0, 0, 1, 1]).map((v, i) =>
      (i < 2 ? Math.floor : Math.ceil)(v * (i % 2 ? H : W)),
    ),
    w = X1 - X0,
    h = Y1 - Y0,
    all = H * (cs.length - 1) + Y1, // the frames of a video are numbered as one tall picture
    shots = new Map(), // the frames being drawn
    z = document.createElement("canvas"),
    t0 = performance.now();
  // twice as far away as what the camera looks at
  if (smart) for (const c of cs) c.smart = c.focus * 2;
  if (shade) for (const c of cs) c.quick = c.focus * 2;
  // the scene of frame f, if shapes move
  const moving = film && filmMoves();
  let sceneNow = -1,
    simpler = (K) => K; // see lighterFilm()
  const setScene = (f) => {
    if (!moving || sceneNow == f) return;
    sceneNow = f;
    K = comp(sceneAfter(scene, from + f / fps), true);
    K = simpler(K);
  };
  K = comp(scene, true);
  setScene(0);
  if (OUT.far && !moving) K = lighter(K, cs, H);
  // What moves may come close, so it stays as it is. Only the program does this
  else if (OUT.far && IN_APP) {
    simpler = lighterFilm(K, cs, H, new Set(S.o.filter((o) => moves(o) || o.act || isRope(o)).map((o) => o.id)));
    K = simpler(K);
  }
  K.bare = z.bare = bare;
  z.width = w * px;
  z.height = h * px;
  cv.width = W;
  cv.height = H;
  cx.fillStyle = "#000";
  cx.fillRect(0, 0, W, H);
  if (area) {
    cs[0].xs = [X0, X1];
    // the quick picture, darker, shows where the part belongs
    if (GLS?.ok) {
      GLS.draw(K, cs[0]);
      cx.globalAlpha = 0.4;
      cx.drawImage(glc, 0, 0, W, H);
      cx.globalAlpha = 1;
    }
  }
  overlay();
  ui();
  let turn = 0; // the next frame to finish
  if (sheet) movie = sheetOf(W, H, cs.map((_, i) => from + i / fps));
  else if (film) {
    say("Starting the video.");
    try {
      const print = draft ? null : filmPrint([from, to]);
      let old = null;
      if (on) {
        const q = await keeper.about();
        if (q?.print != print) throw Error("The pictures that were kept belong to another video.");
        old = { ...(await keeper.all()), codec: q.codec };
        turn = old.frames.length;
      }
      const m = await encoder(z.width, z.height, fps, (e) => {
        if (me == job) stopRender("The video could not be made. " + e.message);
      }, old);
      if (me != job) return m.stop();
      movie = Object.assign(m, { print, kept: old?.kept || 0, parts: old?.parts || 0, at: performance.now() });
    } catch (e) {
      if (me == job) stopRender(e.message);
      return;
    }
  }
  const top = turn * H + Y0, // the first line that is not there yet
    lines = all - top;
  const shot = (f) => {
      if (!shots.has(f)) {
        const im = new ImageData(W, H);
        im.hot = new Uint8Array(W * H);
        shots.set(f, { im, left: h });
      }
      return shots.get(f);
    },
    // n more lines of frame f are drawn
    drawn = (f, n) => {
      shot(f).left -= n;
      while (me == job && shots.get(turn)?.left == 0) {
        finish(shots.get(turn).im, turn);
        shots.delete(turn++);
      }
    },
    progress = (n) => {
      const few =
        crew.length && crew.length < cores()
          ? " Large scene: using " + crew.length + " of " + cores() + " cores to save memory."
          : "";
      if (!film) return say("Rendering line " + n + " of " + h + (few && "." + few));
      const s = ((performance.now() - t0) / 1000) * (lines / n - 1);
      say(
        "Frame " +
          Math.min(turn + 1, cs.length) +
          " of " +
          cs.length +
          ". About " +
          (s < 90 ? Math.ceil(s) + " seconds" : Math.round(s / 60) + " minutes") +
          " left." +
          few,
      );
    };
  let ready = 0;
  const strip = (y0, d, h) => {
    if (me != job) return;
    const f = Math.floor(y0 / H),
      { im } = shot(f),
      n = d.length / W / 4;
    y0 %= H;
    im.data.set(d, y0 * W * 4);
    im.hot.set(h, y0 * W);
    ready += n;
    if (ready < lines) progress(ready);
    if (!film) {
      cx.putImageData(im, 0, 0, X0, y0, w, n);
      cx.fillStyle = "#fff";
      if (y0 + n < Y1 && !im.data[((y0 + n) * W + X0) * 4 + 3]) cx.fillRect(X0, y0 + n, w, 1);
    }
    drawn(f, n);
  };
  const meshes = moving ? meshesOf(K) : [],
    sceneAt = (f) => {
      setScene(f);
      return pack(K, meshes);
    },
    jobData = { G, MD: deep, W, H, cs, sharp, aa, from: top, to: all };
  if (moving) jobData.meshes = meshes.map(slimMesh);
  else jobData.K = forWorker(K);
  // all of them can be there, if it was closed before the video was saved
  if (film && turn == cs.length) endFilm();
  else crewRender(jobData, strip, moving && sceneAt);
  if (!film) progress(0);
  function finish(im, f) {
    roomy = true;
    if (bloom) addBloom(im, im.hot, bloom);
    if (glint || flare) setScene(f);
    if (glint) addGlints(im, im.hot, cs[f], glint);
    if (flare) addFlare(im, cs[f], flare > 2 ? flare - 2 : flare, flare > 2);
    // the filters are for a whole screen, so they would show around the shapes
    if (bare) unmix(im.data);
    if (look != "none") addLook(im.data, look);
    if (tinted) addTint(im.data, tint, tinted);
    if (!bare && edges) addEdges(im, edges);
    if (!bare && corners) addCorners(im, corners);
    if (!bare && retro != "none") addRetro(im, retro, f);
    if (area) {
      // bloom and retro filters are measured from the whole picture, but the colors are
      // chosen for the part
      cx.putImageData(im, 0, 0, X0, Y0, w, h);
      im = cx.getImageData(X0, Y0, w, h);
    }
    if (cols) quant(im, cols, dither);
    roomy = false;
    letGo();
    cx.putImageData(im, X0, Y0);
    const q = z.getContext("2d");
    q.imageSmoothingEnabled = false;
    q.drawImage(cv, X0, Y0, w, h, 0, 0, w * px, h * px);
    if (film) {
      try {
        movie.add(z);
      } catch (e) {
        return stopRender("The video could not be made. " + e.message);
      }
      if (f < cs.length - 1) {
        if (movie.print && performance.now() - movie.at > KEEP) keepFilm(movie);
        return;
      }
      if (sheet) {
        const { canvas } = movie;
        movie = null;
        return show(canvas);
      }
      return endFilm();
    }
    show(z);
  }
  async function endFilm() {
    const m = movie;
    try {
      // until somebody saves it
      if (m.parts && m.kept < cs.length) await keepFilm(m);
      const b = await m.end();
      if (me != job) return;
      movie = null;
      pic = b;
      if (m.parts) keptPic = b;
      done(el("video", { controls: true, loop: true, muted: true, autoplay: true }), videoURL(b));
    } catch (e) {
      if (me == job) stopRender("The video could not be made. " + e.message);
    }
  }
  function show(canvas) {
    canvas.toBlob((b) => {
      if (me != job) return;
      if (!b) return stopRender("There was not enough memory for the picture. Choose a smaller size.");
      pic = canvas;
      done(new Image(), URL.createObjectURL(b));
    }, "image/png");
  }
  // shows the finished picture or video
  function done(i, src) {
    busy = false;
    // the next time it is known better. What is over at once says little
    const all = performance.now() - t0;
    if (cost && !area && !sheet && all > 1000 && !(film && cost.ready > all * 0.8)) {
      const real = cl((all - 200 - (film ? 0 : cost.ready)) / cost.work, pace() / 4, pace() * 4);
      try {
        localStorage.setItem("silisium-pace", (pace() + real) / 2);
      } catch {}
    }
    shown = true;
    ping();
    i.id = "res";
    if (film && !sheet) i.setAttribute("aria-label", "Finished video");
    else i.alt = sheet ? "Finished contact sheet" : "Finished render";
    // it is wider than the other pictures
    if (sheet) i.style.objectFit = "contain";
    i.src = src;
    if (area)
      Object.assign(i.style, {
        left: (X0 / W) * 100 + "%",
        top: (Y0 / H) * 100 + "%",
        width: (w / W) * 100 + "%",
        height: (h / H) * 100 + "%",
      });
    if (bare) i.classList.add("bare");
    view.append(i);
    ui();
    say(
      "Finished in " +
        ((performance.now() - t0) / 1000).toFixed(1) +
        " seconds. " +
        (sheet ? pic.width : w * px) +
        " × " +
        (sheet ? pic.height : h * px) +
        ", " +
        (film ? cs.length + " frames, " : "") +
        (cols || "all") +
        " colors.",
    );
  }
}
// Renders the scene for the terminal, and gives the file that belongs in path: a picture, or a video if it ends with .webm.
// `how` is --render, --draft or --sheet. Used by program.js and tools/render.js
async function renderAs(path, how) {
  const sheet = how == "--sheet",
    draft = how == "--draft",
    film = sheet || /\.webm$/i.test(path);
  if (film && !S.film) throw "There is no animation in the scene.";
  if (/\.jpe?g$/i.test(path)) OUT.type = "image/jpeg";
  else if (/\.png$/i.test(path)) OUT.type = "image/png";
  // the pictures in the materials load by themselves. One that is broken is not waited for
  comp(S, true);
  for (let i = 0; i < 200 && ([...IMGS.values()].some((q) => !q.d) || [...PICS.values()].some((q) => !q.px)); i++) await new Promise((r) => setTimeout(r, 50));
  await render(film && [], null, sheet, film && !sheet && !draft && !!(await keptFrames([])), draft);
  while (busy) await new Promise((r) => setTimeout(r, 50));
  if (!shown) throw $("stat").textContent;
  return pic instanceof Blob ? pic : new Promise((r) => pic.toBlob(r, OUT.type, 0.95));
}
// ---------- what a render costs ----------
// Small pieces of the real picture are drawn here, and the time they take tells how long all of it will take. `pace` is how
// that compares with a render on all cores. It is corrected after each render, since computers differ
const PIECES = [10, 6], // beside and above each other
  PIECE = 24; // pixels wide and high. In smaller ones the edges take too much of the time
let told = null, // the cost that is shown, until the render is finished
  asked = 0; // goes up when another one is wanted
const pace = () => {
  const v = +localStorage.getItem("silisium-pace");
  return v > 0 ? v : 1 / cores();
};
// The cost of a picture or a video, see render(). `go` is asked between the pieces if it should go on, and then the answer
// is null if it should not. `names` is what each shape is called, see troubles()
async function costOf(film, go = () => true, names = []) {
  if (allIn(S.o).some((o) => o.limb) && !hasBody()) await loadBody();
  const { sharp, scale, aa, deep, fps, smart, shade } = OUT,
    [W, H] = wh().map((v) => (sharp ? v * scale : v)),
    a = W / H,
    cs = film ? filmShots(S.film, fps, OUT.move, a, film[0] ?? 0, film[1] ?? filmLong(), S.cam) : [cam(S.cam, a)],
    // a video is tried at three moments
    at = film ? [1, 3, 5].map((k) => Math.floor((cs.length * k) / 6)) : [0],
    moving = film && filmMoves(),
    named = (id) => {
      const o = S.o.find((o) => o.id == id);
      return o ? names[S.o.indexOf(o)] || (o.g && o.gn) || o.n || nameOf(o) : "something";
    },
    time = new Map(),
    tris = new Map(),
    add = (m, k, v) => m.set(k, (m.get(k) || 0) + v),
    // the largest two, with their part of the whole
    most = (m) => {
      const all = [...m.values()].reduce((a, b) => a + b, 0);
      return [...m].sort((p, q) => q[1] - p[1]).slice(0, 2).map(([n, v]) => [n, v / all]).filter(([, v]) => v > 0.1);
    };
  let K,
    made = 0,
    spent = 0,
    done = 0;
  const pieces = at.flatMap((f) => Array.from({ length: PIECES[0] * PIECES[1] }, (_, i) => [f, i]));
  let was = -1;
  for (const [f, i] of pieces) {
    // a large scene gets fewer of them, but some at each moment
    if (done > 12 && spent / 1500 > (at.indexOf(f) + 1) / at.length) continue;
    if (was != f) {
      const t = performance.now(),
        s = (film?.[0] ?? 0) + f / fps;
      // the first time it also makes what is kept for later
      if (!K) comp(S, true);
      if (!K || moving) K = comp(moving ? sceneAfter(S, s) : S, true);
      made += performance.now() - t;
      was = f;
    }
    // in an order that covers all of the picture early
    const k = (i * 17) % (PIECES[0] * PIECES[1]),
      u = ((k % PIECES[0]) + 0.5) / PIECES[0],
      v = (Math.floor(k / PIECES[0]) + 0.5) / PIECES[1],
      x = Math.round(cl(u * W - PIECE / 2, 0, W - PIECE)),
      y = Math.round(cl(v * H - PIECE / 2, 0, H - PIECE)),
      c = { ...cs[f], xs: [x, x + PIECE] };
    if (smart) c.smart = c.focus * 2;
    if (shade) c.quick = c.focus * 2;
    const slot = onPage(() => sceneOf(K)), // moving it there does not count
      t = performance.now();
    drawHere({ K, W, H, cs: [c], MD: deep, sharp, aa }, y, y + PIECE);
    const ms = performance.now() - t,
      [, j, set] = onPage(() => new F64(RS.memory.buffer, RS.find(slot, K.fl != "none", ...c.e, ...ray(c, u * 2 - 1, 1 - v * 2)), 3));
    add(time, j == -2 ? "the floor" : j < 0 ? "the sky" : `"${named(set < 0 ? K.o[j].id : K.sets[set].id)}"`, ms);
    spent += ms;
    done++;
    // the page answers in between. setTimeout() would be slow in a hidden window
    if (done % 4 == 0)
      await new Promise((r) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => (port1.close(), r());
        port2.postMessage(0);
      });
    if (!go()) return null;
  }
  const meshes = new Set(),
    count = (M, id) => {
      if (!M || meshes.has(M)) return;
      meshes.add(M);
      add(tris, `"${named(id)}"`, M.n || M.I.length / 9);
    };
  for (const o of K.o) count(o.mesh, o.id);
  for (const q of K.sets) for (const o of q.kit.o) count(o.mesh, q.id);
  const copies = copyBytes([...meshes], shapesIn(K)),
    px = W * H,
    // one core's time for all pictures, and then making the scene ready for each
    work = (spent / done / PIECE ** 2) * px * cs.length,
    // and what is done to each finished picture
    ready = (moving ? (made / at.length) * cs.length : made) + px * cs.length * 1e-4;
  return {
    shapes: S.o.length,
    tris: [...tris.values()].reduce((a, b) => a + b, 0),
    // the program has one copy of the models, and the website one for each worker. Then there is the picture, a few times
    bytes: copies * (APP ? 2 : 1 + crewSize(copies, cores())) + px * 5 * (film ? 4 : 2) + px * 4 * (sharp ? 2 : 1 + scale ** 2),
    work,
    ready,
    // the pictures of a video are finished while the next ones are drawn
    secs: (film ? Math.max(work * pace(), ready) : work * pace() + ready) / 1000 + 0.2,
    pictures: cs.length,
    slow: most(time),
    large: most(tris),
  };
}
function costText(q) {
  const long = (s) => (s < 1.5 ? "1 second" : s < 90 ? Math.round(s) + " seconds" : s < 5400 ? Math.round(s / 60) + " minutes" : (s / 3600).toFixed(1) + " hours"),
    list = (a) => a.map(([n, v]) => `${n} (${Math.round(v * 100)} %)`).join(" and "),
    many = (n, t) => n.toLocaleString("en") + " " + t + (n == 1 ? "" : "s");
  return (
    `${many(q.shapes, "shape")} and ${many(q.tris, "triangle")}. It takes about ${long(q.secs)} and ${Math.max(1, Math.round(q.bytes / 1e6)).toLocaleString("en")} MB of memory.` +
    (q.slow.length ? ` Most of the time goes to ${list(q.slow)}.` : "") +
    (q.large.length ? ` Most triangles are in ${list(q.large)}.` : "")
  );
}
// Shows it in the window before a render, again when a setting changes
async function showCost() {
  const me = ++asked,
    on = () => me == asked && $("rend").open && !busy;
  told = null;
  $("goon").hidden = true;
  $("cost").textContent = "Working out how long it takes …";
  await new Promise((r) => setTimeout(r, 150)); // a slider moves many times
  if (!on()) return;
  const n = film ? await keptFrames(film) : 0;
  if (!on()) return;
  $("goon").hidden = !n;
  $("goon").textContent = `Go on from picture ${n}`;
  try {
    const q = await costOf(film, on);
    if (!q) return;
    told = q;
    $("cost").textContent = costText(q);
  } catch (e) {
    console.warn(e);
    if (on()) $("cost").textContent = "";
  }
}
// ---------- render just one part ----------
let part = null; // the sheet to draw a box on, while choosing a part
function endPart() {
  if (!part) return;
  part.remove();
  layout = part.was;
  part = null;
  fit();
  ui();
  touch();
}
function askPart() {
  if (busy) return;
  if (shown) leave();
  endPart();
  const box = el("div"),
    P = (part = el("div", { id: "part", was: layout }, box));
  let a = null,
    r = null;
  const at = (e) => {
    const q = P.getBoundingClientRect();
    return [
      cl((e.clientX - q.left) / q.width, 0, 1),
      cl((e.clientY - q.top) / q.height, 0, 1),
    ];
  };
  P.onpointerdown = (e) => {
    e.stopPropagation(); // the camera stays still
    if (e.button || a) return;
    P.setPointerCapture(e.pointerId);
    a = at(e);
  };
  P.onpointermove = (e) => {
    if (!a) return;
    const b = at(e);
    r = [0, 1].map((i) => Math.min(a[i], b[i])).concat([0, 1].map((i) => Math.max(a[i], b[i])));
    box.style.cssText = `left:${r[0] * 100}%;top:${r[1] * 100}%;width:${(r[2] - r[0]) * 100}%;height:${(r[3] - r[1]) * 100}%`;
  };
  P.onpointerup = () => {
    if (!a) return;
    endPart();
    if (r && r[2] - r[0] > 0.02 && r[3] - r[1] > 0.02) render(false, r);
    else say("Nothing was rendered. Drag a box to render a part.");
  };
  P.onpointercancel = endPart;
  // the box is drawn on the 3D view, which has the same shape as the picture
  layout = "p";
  view.append(P);
  fit();
  ui();
  touch();
  say("Drag a box around the part to render. Press Esc or click once to cancel.");
}
function leave() {
  shown = false;
  URL.revokeObjectURL($("res")?.src);
  $("res")?.remove();
  fit();
  ui();
}
// ---------- what is done to the finished picture ----------
// rust/src/picture/post.rs does the work. Here is what needs the scene: which lights and highlights the camera sees
const paintOn = (name, d, lists, ...numbers) => void askRust(name, [d], [d, ...lists], ...numbers);
// soft halo around the pixels marked in `hot`
const addBloom = (im, hot, power) => paintOn("bloom", im.data, [hot], im.width, power);
// divides the colors by how solid they are, as picture files want them; see dot() in camera.rs
const unmix = (d) => paintOn("unmix", d, []);
// Lens flare from the sun and the lamps that camera c can see: a glow with rays, and
// circles on the line through the middle of the picture.
function addFlare(im, c, power, onlySun) {
  const { width: W, height: H } = im,
    seen = [],
    lights = (onlySun ? [] : K.lamps.filter((l) => !l.unseen && !l.flat[0])).map((l) => ({ ...l, far: Math.hypot(...l.p.map((v, i) => v - c.e[i])) })),
    [sx, sy, sz] = K.sun,
    turn = (Math.atan2(sx, sz) / (2 * PI) + 1) % 1;
  // not behind the mountains or the planet
  if (sy > K.mt[Math.round(turn * 2048)] && !(K.pr > 0.01 && sx * K.P[0] + sy * K.P[1] + sz * K.P[2] > K.pc))
    lights.push({ p: K.sun.map((v, i) => c.e[i] + v * 1e4), c: K.sc.map((v) => v * 4), far: 1e4, sun: true });
  for (const L of lights) {
    const at = proj(c, L.p),
      top = Math.max(...L.c);
    if (!at || top <= 0) continue;
    // a spotlight that shines another way
    if (L.tan) {
      const [x, y, z] = [0, 1, 2].map((k) => L.p.reduce((s, v, i) => s + (v - c.e[i]) * L.r[i * 3 + k], 0));
      if (y <= 0 || Math.hypot(x, z) > y * L.tan) continue;
    }
    // several rays, so it fades when the light goes behind something in a video
    let see = 0;
    for (let i = 0; i < 9; i++) {
      const q = L.p.map((v, k) => (v - c.e[k]) / L.far + (i ? 0.006 * (C(i * 0.785) * c.R[k] + Si(i * 0.785) * c.U[k]) : 0)),
        l = Math.hypot(...q);
      findHit(...c.e, ...q.map((v) => v / l));
      if (hT >= L.far * 0.99 || (hI >= 0 && hO.lit)) see += 1 / 9;
    }
    const [u, v] = at,
      s = power * see * Math.min(top / 4, 1) * cl((1.3 - Math.max(Math.abs(u), Math.abs(v))) / 0.3, 0, 1) * (L.sun ? 1 : 1 / (1 + (L.far / 25) ** 2));
    if (s < 0.01) continue;
    seen.push((u * W) / 2, (-v * H) / 2, s, ...L.c.map((v) => v / top));
  }
  if (seen.length) paintOn("flare", im.data, [seen], W);
}
// Four-pointed stars on the highlights of shiny shapes. `hot` marks what shines.
function addGlints(im, hot, c, power) {
  const { width: W, height: H } = im,
    [found] = askRust("highlights", [F64], [hot], W),
    spots = [];
  for (let i = 0; i < found.length; i += 2) {
    const [k, n] = found.subarray(i, i + 2),
      x = k % W,
      y = (k / W) | 0;
    // only on something shiny, not on glowing shapes or sparks
    if (!findHit(...c.e, ...ray(c, ((x + 0.5) / W) * 2 - 1, 1 - ((y + 0.5) / H) * 2)) || hI < 0) continue;
    const M = hO.m;
    if (M.gloss >= 0.8 && M.refl >= 0.1 && !M.glow) spots.push({ x, y, n });
  }
  spots.sort((p, q) => q.n - p.n);
  // larger highlights get larger stars
  const size = (n) => H * 0.045 * power ** 0.5 * cl(0.5 + Math.sqrt(n) / (H * 0.02), 0.5, 2),
    stars = spots.slice(0, 24).flatMap(({ x, y, n }) => [x, y, size(n)]);
  if (stars.length) paintOn("stars", im.data, [stars], W);
}
// Changes the colors of the finished picture, see `look` in OPT
const addLook = (d, kind) => paintOn("looks", d, [kind]);
// Colors the whole picture with #rrggbb, where power 1 leaves no other color
const addTint = (d, color, power) => paintOn("tint", d, [], ...hex(color), power);
// An old lens: colors that come apart towards the corners, and corners that are dark
// shortcut: a part of a picture gets a thin edge in other colors, since nothing is drawn around it
const addEdges = (im, power) => paintOn("color_edges", im.data, [], im.width, power * 0.004);
const addCorners = (im, power) => paintOn("dark_corners", im.data, [], im.width, power * 0.4);
// Scan lines, film grain or VHS. The noise only depends on the number of the frame in a video
const addRetro = (im, kind, frame = 0) => paintOn("retro", im.data, [kind], im.width, frame);
// leaves only n colors
const quant = (im, n, dither) => paintOn("fewer_colors", im.data, [], im.width, n, +dither);
