"use strict";
// ---------- render ----------
let pic = null, // canvas with the finished image, or a finished video
  movie = null; // the video being made
function stopRender(why) {
  job++;
  stopCrew();
  movie?.stop();
  movie = null;
  busy = false;
  fit();
  ui();
  touch();
  say(why);
}
// `film` makes a video through the saved cameras instead of one picture. `area` draws only
// a part: its left, top, right and bottom edge, from 0 to 1.
async function render(film, area) {
  if (busy) return stopRender("Render cancelled.");
  leave();
  clearTimeout(fine);
  cancelAnimationFrame(fast);
  busy = true;
  fit();
  glc.className = "now off";
  const me = ++job,
    { sharp, scale, aa, smart, deep, cols, dither, bloom, flare, glint, look, retro } = OUT,
    bare = !film && OUT.back == "clear",
    [W, H] = wh().map((v) => (sharp ? v * scale : v)),
    px = sharp ? 1 : scale,
    cs = film ? filmShots(S.cams, OUT.leg, OUT.move, W / H) : [cam(S.cam, W / H)],
    [X0, Y0, X1, Y1] = (area || [0, 0, 1, 1]).map((v, i) =>
      (i < 2 ? Math.floor : Math.ceil)(v * (i % 2 ? H : W)),
    ),
    w = X1 - X0,
    h = Y1 - Y0,
    all = H * (cs.length - 1) + Y1, // the frames of a video are numbered as one tall picture
    lines = all - Y0,
    shots = new Map(), // the frames being drawn
    z = document.createElement("canvas"),
    t0 = performance.now();
  // twice as far away as what the camera looks at
  if (smart) for (const c of cs) c.smart = c.focus * 2;
  // the scene of frame f, if shapes move
  const moving = film && S.o.some(moves);
  let sceneNow = -1;
  const setScene = (f) => {
    if (!moving || sceneNow == f) return;
    sceneNow = f;
    K = comp({ ...S, o: shapesAt(S.o, f / (OUT.leg * FPS), S.cams.length) }, true);
  };
  K = comp(S, true);
  setScene(0);
  // ponytail: not while shapes move, since one that is far away may come close
  if (OUT.far && !moving) K = lighter(K, cs, H);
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
  if (film) {
    say("Starting the video.");
    try {
      const m = await encoder(z.width, z.height, (e) => {
        if (me == job) stopRender("The video could not be made. " + e.message);
      });
      if (me != job) return m.stop();
      movie = m;
    } catch (e) {
      if (me == job) stopRender(e.message);
      return;
    }
  }
  let turn = 0; // the next frame to finish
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
      const s = ((performance.now() - t0) / 1000) * (all / n - 1);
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
  let y = 0,
    ready = 0;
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
    jobData = { G, MD: deep, W, H, cs, sharp, aa, from: Y0, to: all };
  if (moving) jobData.meshes = meshes.map(slimMesh);
  else jobData.K = forWorker(K);
  if (!crewRender(jobData, strip, alone, moving && sceneAt)) alone();
  else if (!film) progress(0);
  // the same on one core, if workers cannot be used
  function alone() {
    shots.clear();
    y = turn * H + Y0;
    go();
  }
  function go(cen = new Map()) {
    if (me != job) return;
    const t = performance.now(),
      y0 = y % H,
      f = Math.floor(y / H),
      { im } = shot(f);
    let n = 0;
    MD = deep;
    setScene(f);
    while (y0 + n < Y1 && performance.now() - t < 24) {
      const l = y0 + n++;
      sharp ? crisp(im, W, H, cs[f], l, cen, aa) : rows(im, W, H, cs[f], l, l + 1, aa);
    }
    y += n;
    if (!film) cx.putImageData(im, 0, 0, X0, y0, w, n);
    if (y < all) {
      cx.fillStyle = "#fff";
      if (!film) cx.fillRect(X0, y, w, 1);
      progress(y - Y0);
      setTimeout(go, 0, y % H ? cen : undefined);
    }
    drawn(f, n);
  }
  function finish(im, f) {
    if (bloom) addBloom(im, im.hot, bloom);
    if (glint || flare) setScene(f);
    if (glint) addGlints(im, im.hot, cs[f], glint);
    if (flare) addFlare(im, cs[f], flare > 2 ? flare - 2 : flare, flare > 2);
    // the filters are for a whole screen, so they would show around the shapes
    if (bare) unmix(im.data);
    if (look != "none") addLook(im.data, look);
    if (!bare && retro != "none") addRetro(im, retro, f);
    if (area) {
      // bloom and retro filters are measured from the whole picture, but the colors are
      // chosen for the part
      cx.putImageData(im, 0, 0, X0, Y0, w, h);
      im = cx.getImageData(X0, Y0, w, h);
    }
    if (cols) quant(im, cols, dither);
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
      if (f == cs.length - 1)
        movie.end().then(
          (b) => {
            if (me != job) return;
            movie = null;
            pic = b;
            done(
              el("video", { controls: true, loop: true, muted: true, autoplay: true }),
              URL.createObjectURL(b),
            );
          },
          (e) => {
            if (me == job) stopRender("The video could not be made. " + e.message);
          },
        );
      return;
    }
    z.toBlob((b) => {
      pic = z;
      const r = new FileReader();
      r.onload = () => {
        if (me == job) done(new Image(), r.result);
      };
      r.readAsDataURL(b);
    }, "image/png");
  }
  // shows the finished picture or video
  function done(i, src) {
    busy = false;
    shown = true;
    i.id = "res";
    if (film) i.setAttribute("aria-label", "Finished video");
    else i.alt = "Finished render";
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
        w * px +
        " × " +
        h * px +
        ", " +
        (film ? cs.length + " frames, " : "") +
        (cols || "all") +
        " colors.",
    );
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
// Averages of 2r + 1 values along each line. The result is turned on its side, so
// running it twice blurs both ways.
function blurLines(a, w, h, r) {
  const o = new Float32Array(a.length),
    n = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++)
    for (let c = 0; c < 3; c++) {
      const at = (x) => (x < 0 || x >= w ? 0 : a[(y * w + x) * 3 + c]);
      let s = 0;
      for (let x = 0; x < r; x++) s += at(x);
      for (let x = 0; x < w; x++) {
        s += at(x + r) - at(x - r - 1);
        o[(x * h + y) * 3 + c] = s * n;
      }
    }
  return o;
}
// Soft halo around the pixels marked in `hot`, worked out in a small copy of the
// picture so it looks the same and stays quick at every size.
function addBloom(im, hot, power) {
  const { width: W, height: H, data: d } = im,
    s = Math.max(1, Math.round(Math.max(W, H) / 320)),
    w = Math.ceil(W / s),
    h = Math.ceil(H / s);
  let a = new Float32Array(w * h * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const q = hot[y * W + x] / (65025 * s * s);
      if (!q) continue;
      const i = (y * W + x) * 4,
        k = (((y / s) | 0) * w + ((x / s) | 0)) * 3;
      for (let c = 0; c < 3; c++) a[k + c] += d[i + c] * q;
    }
  const blur = (r) => {
    for (let i = 0; i < 3; i++) a = blurLines(blurLines(a, w, h, r), h, w, r);
    return a;
  };
  // a tight halo and a wide one
  const near = blur(2),
    wide = blur(8),
    sum = near.map((v, i) => (v * 0.6 + wide[i] * 0.9) * power);
  for (let y = 0; y < H; y++) {
    const v = cl((y + 0.5) / s - 0.5, 0, h - 1),
      j = v | 0,
      fy = v - j,
      j1 = Math.min(j + 1, h - 1);
    for (let x = 0; x < W; x++) {
      const u = cl((x + 0.5) / s - 0.5, 0, w - 1),
        i = u | 0,
        fx = u - i,
        i1 = Math.min(i + 1, w - 1),
        k = (y * W + x) * 4;
      let top = 0;
      for (let c = 0; c < 3; c++) {
        const g =
          (sum[(j * w + i) * 3 + c] * (1 - fx) + sum[(j * w + i1) * 3 + c] * fx) * (1 - fy) +
          (sum[(j1 * w + i) * 3 + c] * (1 - fx) + sum[(j1 * w + i1) * 3 + c] * fx) * fy;
        d[k + c] = 255 - (255 - d[k + c]) * (1 - Math.min(g, 1));
        top = Math.max(top, g);
      }
      if (d[k + 3] < 255) d[k + 3] = 255 - (255 - d[k + 3]) * (1 - Math.min(top, 1));
    }
  }
}
// divides the colors by how solid they are, as picture files want them; see dot()
function unmix(d) {
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] && d[i + 3] < 255) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * 255) / d[i + 3];
}
// lightens pixel k with color c, from 0 to 1, without going past white
function lighten(d, k, c, a) {
  for (let i = 0; i < 3; i++) d[k + i] = 255 - (255 - d[k + i]) * (1 - Math.min(c[i] * a, 1));
  // light in front of nothing
  if (d[k + 3] < 255) d[k + 3] = 255 - (255 - d[k + 3]) * (1 - Math.min(Math.max(...c) * a, 1));
}
// calls f(place in the data, x, y) for the pixels up to r from X, Y; x and y go from -1 to 1
function around({ width: W, height: H }, X, Y, r, f) {
  for (let y = Math.max(Math.ceil(Y - r), 0); y <= Math.min(Y + r, H - 1); y++)
    for (let x = Math.max(Math.ceil(X - r), 0); x <= Math.min(X + r, W - 1); x++)
      f((y * W + x) * 4, (x - X) / r, (y - Y) / r);
}
// Lens flare from the sun and the lamps that camera c can see: a glow with rays, and
// circles on the line through the middle of the picture.
function addFlare(im, c, power, onlySun) {
  const { width: W, height: H, data: d } = im,
    lights = (onlySun ? [] : K.lamps.filter((l) => !l.unseen)).map((l) => ({ ...l, far: Math.hypot(...l.p.map((v, i) => v - c.e[i])) })),
    [sx, sy, sz] = K.sun,
    turn = (Math.atan2(sx, sz) / (2 * PI) + 1) % 1;
  // not behind the mountains or the planet
  if (sy > K.mt[Math.round(turn * 2048)] && !(K.pr > 0.01 && sx * K.P[0] + sy * K.P[1] + sz * K.P[2] > K.pc))
    lights.push({ p: K.sun.map((v, i) => c.e[i] + v * 1e4), c: K.sc.map((v) => v * 4), far: 1e4, sun: true });
  for (const L of lights) {
    const at = proj(c, L.p),
      top = Math.max(...L.c);
    if (!at || top <= 0) continue;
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
    const col = L.c.map((v) => v / top),
      X = (u * W) / 2,
      Y = (-v * H) / 2,
      put = (t, r, f) => around(im, W / 2 + X * t - 0.5, H / 2 + Y * t - 0.5, r * H, f);
    put(1, 0.42, (k, x, y) => {
      const r = Math.hypot(x, y);
      if (r >= 1) return;
      const a = Math.atan2(y, x),
        rays = 0.6 + 0.4 * C(a * 6 + 0.5) * C(a * 10);
      lighten(d, k, col, s * (0.35 * (1 - r) ** 3 * rays + 0.9 * cl(1 - r * 7, 0, 1) ** 1.5));
    });
    // place on the line (1 is the light, -1 the opposite side), size, strength and tint
    for (const [t, r, a, tint] of [
      [0.62, 0.035, 0.3, [1, 0.75, 0.4]],
      [0.4, 0.07, 0.16, [0.5, 1, 0.6]],
      [0.18, 0.022, 0.35, [0.5, 0.8, 1]],
      [-0.22, 0.045, 0.24, [1, 0.5, 0.4]],
      [-0.45, 0.1, 0.13, [0.4, 0.7, 1]],
      [-0.72, 0.03, 0.32, [0.8, 0.5, 1]],
      [-1.05, 0.17, 0.12, [0.5, 1, 0.8]],
    ]) {
      const e = tint.map((v, i) => v * (0.4 + 0.6 * col[i]));
      put(t, r, (k, x, y) => {
        const q = Math.hypot(x, y);
        // evenly filled, with a brighter edge
        lighten(d, k, e, s * a * (0.55 + 0.6 * q ** 8) * cl((1 - q) * r * H * 0.6, 0, 1));
      });
    }
  }
}
// Four-pointed stars on the highlights of shiny shapes. `hot` marks what shines.
function addGlints(im, hot, c, power) {
  const { width: W, height: H, data: d } = im,
    done = new Uint8Array(W * H),
    spots = [];
  for (let i = 0; i < hot.length; i++) {
    if (hot[i] < 100 || done[i]) continue;
    // all shining pixels that touch each other are one highlight
    const a = [i];
    done[i] = 1;
    for (let j = 0; j < a.length; j++) {
      const x = a[j] % W;
      for (const k of [x ? a[j] - 1 : -1, x < W - 1 ? a[j] + 1 : -1, a[j] - W, a[j] + W])
        if (hot[k] >= 100 && !done[k]) {
          done[k] = 1;
          a.push(k);
        }
    }
    const mx = a.reduce((s, k) => s + (k % W), 0) / a.length,
      my = a.reduce((s, k) => s + ((k / W) | 0), 0) / a.length,
      far = (k) => (k % W - mx) ** 2 + (((k / W) | 0) - my) ** 2,
      k = a.reduce((b, k) => (far(k) < far(b) ? k : b)),
      x = k % W,
      y = (k / W) | 0;
    // only on something shiny, not on glowing shapes or sparks
    if (!findHit(...c.e, ...ray(c, ((x + 0.5) / W) * 2 - 1, 1 - ((y + 0.5) / H) * 2)) || hI < 0) continue;
    const M = hO.m;
    if (M.gloss >= 0.8 && M.refl >= 0.1 && !M.glow) spots.push({ x, y, n: a.length });
  }
  spots.sort((p, q) => q.n - p.n);
  for (const { x, y, n } of spots.slice(0, 24)) {
    // larger highlights get larger stars
    const r = H * 0.045 * power ** 0.5 * cl(0.5 + Math.sqrt(n) / (H * 0.02), 0.5, 2);
    around(im, x, y, r, (k, u, v) => {
      const a = Math.abs(u),
        b = Math.abs(v),
        l = Math.max(a, b),
        w = (0.7 + 0.05 * r * (1 - l) ** 2) / r; // thin tips, at least a pixel wide
      lighten(d, k, [1, 1, 1], (1 - l) ** 1.5 * cl(1.5 - Math.min(a, b) / w, 0, 1) + 0.5 * cl(1 - Math.hypot(u, v) * 3, 0, 1) ** 2);
    });
  }
}
// Changes the colors of the finished picture, see `look` in OPT
function addLook(d, kind) {
  const [R, G, B] = { sepia: [1.12, 0.96, 0.74], warm: [1.12, 1, 0.82], cool: [0.85, 1, 1.14] }[kind] || [1, 1, 1],
    gray = kind == "bw" || kind == "sepia";
  for (let i = 0; i < d.length; i += 4) {
    if (gray) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (kind == "bold")
      for (let c = i; c < i + 3; c++) {
        const v = d[c] / 255;
        d[c] = 255 * v * v * (3 - 2 * v);
      }
    d[i] *= R;
    d[i + 1] *= G;
    d[i + 2] *= B;
  }
}
// Scan lines, film grain or VHS on the finished picture. Everything is measured from
// the size of the picture. The noise only depends on the number of the frame in a video.
function addRetro(im, kind, frame = 0) {
  const { width: W, height: H, data: d } = im,
    lines = Math.max(2, Math.round(H / 240)),
    dark = (y) => y % lines >= lines / 2;
  let seed = 7 + frame * 7919;
  const q = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  if (kind == "scan") {
    for (let y = 0; y < H; y++) {
      const k = dark(y) ? 0.62 : 1.08;
      for (let i = y * W * 4; i < (y + 1) * W * 4; i++) if (i % 4 != 3) d[i] *= k;
    }
    return;
  }
  if (kind == "grain") {
    const s = Math.max(1, Math.round(H / 480)),
      row = new Float32Array(Math.ceil(W / s));
    for (let y = 0; y < H; y++) {
      if (y % s == 0) for (let x = 0; x < row.length; x++) row[x] = (q() + q() - 1) * 26;
      for (let x = 0; x < W; x++)
        for (let c = 0; c < 3; c++) d[(y * W + x) * 4 + c] += row[(x / s) | 0];
    }
    return;
  }
  // VHS: sharp enough brightness, but smeared colors that sit too far right, lines
  // that wobble, and a torn strip at the bottom
  const smear = Math.max(1, Math.round(W / 80)),
    Y = new Float32Array(W),
    A = new Float32Array(W + 1), // running sums of the two color channels
    B = new Float32Array(W + 1),
    torn = H * 0.965;
  let wob = 0;
  for (let y = 0; y < H; y++) {
    const o = y * W * 4,
      tear = y > torn;
    for (let x = 0; x < W; x++) {
      const i = o + x * 4;
      Y[x] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      A[x + 1] = A[x] + d[i] - Y[x];
      B[x + 1] = B[x] + d[i + 2] - Y[x];
    }
    if (y % lines == 0)
      wob = Math.round(
        (Si((y / H) * 19) * 0.8 + (q() - 0.5) * (tear ? 26 : 1.6)) * (W / 640) +
          (tear ? ((y - torn) / (H - torn)) * W * 0.05 : 0),
      );
    const k = dark(y) ? 0.9 : 1.02;
    // white streaks where the tape is worn
    let streak = 0;
    for (let x = 0; x < W; x++) {
      const at = cl(x + wob, 0, W - 1),
        l = Math.max(at - smear * 2, 0),
        r = Math.max(Math.min(at + 1, W), l + 1),
        a = ((A[r] - A[l]) / (r - l)) * 0.95,
        b = ((B[r] - B[l]) / (r - l)) * 0.95;
      if (q() < (tear ? 0.02 : 0.00002) * (640 / W)) streak = Math.round(W * 0.03 * q());
      const v =
          ((Y[at] + Y[Math.max(at - 1, 0)]) / 2) * k * 0.94 +
          10 +
          (q() - 0.5) * 14 +
          (streak-- > 0 ? 110 : 0),
        i = o + x * 4;
      d[i] = v + a;
      d[i + 1] = v - (0.299 * a + 0.114 * b) / 0.587;
      d[i + 2] = v + b;
    }
  }
}
function quant(im, n, dither) {
  const d = im.data,
    N = im.width * im.height,
    W = im.width,
    hist = new Uint32Array(32768),
    used = [], // the colors in hist, in the order they turn up
    v = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const k =
      ((d[i * 4] >> 3) << 10) |
      ((d[i * 4 + 1] >> 3) << 5) |
      (d[i * 4 + 2] >> 3);
    if (!hist[k]++) used.push(k);
  }
  const mk = (a) => {
    let lo = [31, 31, 31],
      hi = [0, 0, 0],
      c = 0;
    for (const p of a) {
      c += p[3];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], p[i]);
        hi[i] = Math.max(hi[i], p[i]);
      }
    }
    const e = hi.map((v, i) => v - lo[i]),
      ch = e.indexOf(Math.max(...e));
    return { a, c, ch, s: e[ch] * Math.sqrt(c) };
  };
  const bx = [
    mk(used.map((k) => [k >> 10, (k >> 5) & 31, k & 31, hist[k]])),
  ];
  while (bx.length < n) {
    let i = 0;
    bx.forEach((b, j) => {
      if (b.s > bx[i].s) i = j;
    });
    const b = bx[i];
    if (!b.s) break;
    b.a.sort((p, q) => p[b.ch] - q[b.ch]);
    let s = 0,
      j = 0;
    while (j < b.a.length - 1 && s + b.a[j][3] <= b.c / 2) s += b.a[j++][3];
    j = Math.max(1, j);
    bx.splice(i, 1, mk(b.a.slice(0, j)), mk(b.a.slice(j)));
  }
  const pal = bx.map((b) =>
      [0, 1, 2].map((i) =>
        Math.min(
          255,
          (b.a.reduce((s, p) => s + p[i] * p[3], 0) / b.c) * 8.2258,
        ),
      ),
    ),
    cache = new Int16Array(32768).fill(-1),
    er = new Float32Array((W + 2) * 3);
  let nx = new Float32Array((W + 2) * 3),
    cu = er;
  for (let y = 0; y < im.height; y++) {
    nx.fill(0);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        e = (x + 1) * 3;
      for (let c = 0; c < 3; c++) v[c] = cl(d[i + c] + cu[e + c], 0, 255);
      const k = ((v[0] >> 3) << 10) | ((v[1] >> 3) << 5) | (v[2] >> 3);
      let b = cache[k];
      if (b < 0) {
        let m = 1e9;
        pal.forEach((p, j) => {
          const q =
            (p[0] - v[0]) ** 2 + (p[1] - v[1]) ** 2 * 1.6 + (p[2] - v[2]) ** 2;
          if (q < m) {
            m = q;
            b = j;
          }
        });
        cache[k] = b;
      }
      for (let c = 0; c < 3; c++) {
        const q = pal[b][c],
          f = cl(v[c] - q, -40, 40) / 16;
        d[i + c] = q;
        if (!dither) continue;
        cu[e + 3 + c] += f * 7;
        nx[e - 3 + c] += f * 3;
        nx[e + c] += f * 5;
        nx[e + 3 + c] += f;
      }
    }
    [cu, nx] = [nx, cu];
  }
}
