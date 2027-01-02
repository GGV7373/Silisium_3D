"use strict";
// ---------- an animation: a length in seconds, and what moves in it ----------
// S.film is { long, cam }, and it is not there in a scene without an animation. Everything that moves has keys of its own,
// by their second: `cam` has the camera at some of them, { "0": camera, "2.5": camera }, and a shape has `at` with its
// places and `hue` with its colors. rust/src/ready/film.rs works out what is between them.
const FPS = 24, // pictures for each second where nothing else is chosen
  LONG = 5, // seconds in a new animation
  CAM_KEYS = ["yaw", "pitch", "dist", "fov", "lens", "focus"];
const secsOf = (keys) => Object.keys(keys || {}).map(Number).sort((a, b) => a - b),
  secOf = (s) => +s.toFixed(3),
  filmLong = () => S.film?.long || 0;
// The cameras at the seconds in `at`. Without keys the camera stands still
function eyesAt(keys, at, still) {
  const T = secsOf(keys);
  if (!T.length) return at.map(() => still);
  const v = T.flatMap((s) => CAM_KEYS.map((k) => (k == "focus" ? keys[s].focus || keys[s].dist : keys[s][k] || 0)).concat(keys[s].t)),
    [d] = askRust("film_eyes", [F64], [T, v, at]);
  return at.map((_, i) => ({ ...Object.fromEntries(CAM_KEYS.map((k, j) => [k, d[i * 9 + j]])), t: Array.from(d.subarray(i * 9 + 6, i * 9 + 9)) }));
}
// How a step can get where it goes. ease() gives how far it has come after a part t of the time
const HOWS = { soft: 1, straight: 1, drop: 1, bounce: 1, spring: 1 },
  ease = (how, t) => (how ? askRust("film_ease", [F64], [how], t)[0][0] : t);
// the camera of every picture from one second to another, with n for each second
const flight = (f, n, from = 0, to = f.long, still) => eyesAt(f.cam, Array.from({ length: Math.floor((to - from) * n + 1e-6) + 1 }, (_, i) => from + i / n), still);
// The same for a render: each camera has the one it moves to while the shutter is open.
function filmShots(f, n, move, a, from, to, still) {
  const half = flight(f, n * 2, from, to, still), // two steps for each picture
    out = [];
  for (let i = 0; i < half.length; i += 2) {
    const c = cam(half[i], a),
      to = cam(half[Math.min(i + move / 50, half.length - 1)], a);
    // a camera that stands still needs no extra rays
    out.push(JSON.stringify(c) == JSON.stringify(to) ? c : { ...c, to });
  }
  return out;
}
// A flight through some saved cameras, with `leg` seconds from one to the next
const flyOver = (cams, leg = 3) => ({ long: (cams.length - 1) * leg, cam: Object.fromEntries(cams.map(({ n, ...c }, i) => [i * leg, copy(c)])) });
// Older scenes had a saved camera for every moment, and `at` and `hue` had the numbers of the cameras. This gives scene q
// an animation instead. `leg` is the time to the next camera where it has no `gap` of its own.
// The cameras that somebody gave a name stay, and so do all of them if nothing else moved
function newFilm(q, leg) {
  const way = Array.isArray(q?.film) && q.film; // the camera as an AI writes it, see moments() in ai.js
  if (!q || typeof q != "object" || (q.film && !way)) return q;
  const cams = Array.isArray(q.cams) ? q.cams.slice(0, MAX_CAMS) : [],
    shapes = Array.isArray(q.o) ? q.o.filter((o) => o && typeof o == "object") : [],
    T = cams.reduce((T, c, i) => (T.push(i ? secOf(T[i - 1] + num(cams[i - 1]?.gap, 0.1, 60, num(leg, 1, 10, 3))) : 0), T), []),
    made = cams.some((c) => c?.gap) || shapes.some((o) => o.at || o.hue || o.act);
  for (const o of shapes)
    for (const k of ["at", "hue"]) {
      if (!o[k]) continue;
      o[k] = Object.fromEntries(Object.entries(Object(o[k])).flatMap(([i, v]) => (T.length > 1 && T[i] != null ? [[T[i], v]] : [])));
      if (!Object.keys(o[k]).length) delete o[k];
    }
  delete q.film;
  if (way) q.way = way;
  if (T.length > 1) {
    q.film = { long: T.at(-1), cam: Object.fromEntries(cams.map((c, i) => [T[i], c])) };
    if (made) q.cams = cams.filter((c) => !/^(Camera|Cam|Moment)? ?\d*$/.test(String(c?.n ?? "")));
  } else if (way) q.film = { long: 0, cam: {} };
  return q;
}
// ---------- shapes that move ----------
// A shape that moves has `at`: where it is at some seconds.
const STANCE = ["p", "rx", "ry", "rz", "twist", "curve"],
  stance = (o) => copy(Object.fromEntries(STANCE.map((k) => [k, o[k] || 0]))),
  moves = (o) => !!o.at && Object.keys(o.at).length > 1;
// quaternions, [x, y, z, w], from a rotation as in rotOf() and back
function quatOf(R) {
  const [a, b, c, d, e, f, g, h, i] = R,
    q =
      a + e + i > 0
        ? [h - f, c - g, d - b, 1 + a + e + i]
        : a > e && a > i
          ? [1 + a - e - i, b + d, c + g, h - f]
          : e > i
            ? [b + d, 1 + e - a - i, f + h, c - g]
            : [c + g, f + h, 1 + i - a - e, d - b],
    l = Math.hypot(...q);
  return q.map((v) => v / l);
}
const matOf = ([x, y, z, w]) => [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ],
  mul3 = (A, B) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j])),
  flip3 = (A) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => A[j * 3 + i])),
  turn3 = (A, v) => [0, 1, 2].map((i) => A[i * 3] * v[0] + A[i * 3 + 1] * v[1] + A[i * 3 + 2] * v[2]);
// a part t of the shortest turn R, from 0 to 1
function partTurn(R, t) {
  let [x, y, z, w] = quatOf(R);
  const s = Math.hypot(x, y, z),
    a = Math.atan2(s, Math.abs(w)) * t,
    k = s < 1e-9 ? 0 : (Si(a) / s) * (w < 0 ? -1 : 1);
  return matOf([x * k, y * k, z * k, C(a)]);
}
// The shapes n after s seconds, in an animation that is `long`
function shapesAt(n, s, long = filmLong()) {
  return ropesAt(n, huesAt(movedAt(n, s), s), s, long);
}
// only where they are, and without what hangs from ropes
function movedAt(n, s) {
  const a = placesAt(n, s);
  return n.some((o) => o.act) ? actedAt(a, s) : a;
}
// Groups turn as one, and the pieces of people stay together at their joints
function placesAt(n, s) {
  if (!n.some(moves)) return n;
  const sets = Object.values(Object.groupBy(n.filter(moves), (o) => (o.g ? "g" + o.g : "o" + o.id))),
    v = [sets.length];
  for (const a of sets) {
    const lead = a.filter((o) => o.limb && !o.limb.up),
      // with two people in one group nobody knows whose arm it is
      body = lead.length == 1,
      there = new Map();
    v.push(a.length, body ? a.indexOf(lead[0]) : -1);
    a.forEach((o, i) => {
      const T = secsOf(o.at);
      v.push(o.limb ? 1 : 0, (body && o.limb && there.get(o.limb.up)) ?? -1, ...(o.limb ? o.limb.j.map((j, k) => j * o.s[k]) : [0, 0, 0]), T.length);
      for (const t of T) {
        const q = o.at[t];
        v.push(t, ...q.p, q.ry || 0, q.rx || 0, q.rz || 0, q.twist || 0, q.curve || 0);
      }
      if (o.limb) there.set(o.limb.k, i);
    });
  }
  const [d] = askRust("film_places", [F64], [v], s),
    to = new Map();
  sets.flat().forEach((o, i) => {
    const [x, y, z, ry, rx, rz, twist, curve] = d.subarray(i * 8, i * 8 + 8);
    to.set(o, { ...o, p: [x, y, z], ry, rx, rz, twist, curve });
  });
  return n.map((o) => to.get(o) || o);
}
// ---------- lamps that blink ----------
// A shape can have `blink`: { k, fast }, one of these and how fast, where 1 is normal. It only shows while the animation
// plays and in videos, and never changes the shape itself, so the timeline does not use it
const BLINKS = { onoff: "On and off", pulse: "Slow pulse", broken: "Broken tube" },
  cleanBlink = (q) => (Object.hasOwn(BLINKS, q?.k) ? { blink: { k: q.k, fast: num(q.fast, 0.1, 10, 1) } } : {});
// the shapes n with the light they have after s seconds. A group blinks as one
const blinksAt = (n, s) =>
  n.map((o) => {
    if (!o.blink) return o;
    const on = askRust("film_blink", [F64], [o.blink.k], s * o.blink.fast, o.g || o.id)[0][0],
      dim = (m) => ({ ...m, glow: (m.glow || 0) * on });
    return { ...o, light: o.light * on, mat: dim(o.mat), ...(o.mats ? { mats: o.mats.map(dim) } : {}) };
  });
// does something other than the camera change in a video?
const filmMoves = () => S.o.some((o) => moves(o) || o.act || hasHue(o) || o.blink || isRope(o)) || allIn(S.o).some(rolls),
  // what there is to draw after s seconds
  sceneAfter = (q, s) => ({ ...q, now: s, o: blinksAt(shapesAt(S.o, s), s) });
// Shows the flight in the 3D view. Any click or key stops it, see input.js.
let stopFlight = () => {};
function playFlight(from = 0, f = S.film) {
  if (busy || !f) return;
  stopFlight();
  commit(); // nothing may be saved while the camera is on its way
  if (shown) leave();
  if (!persp()) {
    layout = "p";
    fit();
    ui();
  }
  const n = OUT.fps,
    old = S.cam,
    a = flight(f, n, 0, f.long, old),
    shapes = S.o,
    t0 = performance.now() - from * 1000;
  let id = 0;
  flying = true;
  stopFlight = () => {
    cancelAnimationFrame(id);
    stopFlight = () => {};
    flying = false;
    S.cam = old;
    S.o = shapes;
    clock = 0;
    showWhen(when);
    touch();
    say0();
  };
  say("Playing. Click or press a key to stop.");
  (function go() {
    const i = Math.floor(((performance.now() - t0) / 1000) * n);
    if (i >= a.length) return stopFlight();
    S.cam = a[i];
    S.o = blinksAt(shapesAt(shapes, i / n, f.long), i / n);
    clock = i / n;
    showWhen(i / n);
    touch();
    id = requestAnimationFrame(go);
  })();
}
// Turns pictures into a video. add(canvas) must get the frames in order. `old` is the start of a stopped one, see keepFilm()
async function encoder(width, height, fps, fail, old) {
  const wrong = "This browser cannot make videos. Try a new version of Chrome, Edge or Firefox. On Linux, the program needs the package gst-plugins-good.";
  if (!window.VideoEncoder) throw Error(wrong);
  let conf = null;
  for (const codec of old ? [old.codec] : ["vp09.00.61.08", "vp09.00.10.08", "vp8"]) {
    const c = { codec, width, height, framerate: fps, bitrate: width * height * fps * 0.25 };
    if (await VideoEncoder.isConfigSupported(c).then((r) => r.supported, () => false)) {
      conf = c;
      break;
    }
  }
  if (!conf) throw Error(wrong);
  const frames = old?.frames || [],
    enc = new VideoEncoder({
      output(c) {
        const d = new Uint8Array(c.byteLength);
        c.copyTo(d);
        frames.push({ d, key: c.type == "key" });
      },
      error: fail,
    });
  enc.configure(conf);
  let n = frames.length,
    fresh = true; // the first one builds on nothing
  return {
    codec: conf.codec,
    frames,
    // the encoder holds some frames back. Now they come
    flush: () => enc.flush().then(() => (fresh = true)),
    add(canvas) {
      const f = new VideoFrame(canvas, { timestamp: (n * 1e6) / fps, duration: 1e6 / fps });
      enc.encode(f, { keyFrame: n++ % (fps * 2) == 0 || fresh });
      fresh = false;
      f.close();
    },
    async end() {
      await enc.flush();
      enc.close();
      return new Blob(webm(frames, width, height, conf.codec, fps), { type: `video/webm; codecs="${conf.codec}"` });
    },
    stop() {
      if (enc.state != "closed") enc.close();
    },
  };
}
// Puts encoded frames in a WebM file, as a list of byte arrays. Frame: { d: bytes, key }.
// The first one must be a key frame.
function webm(frames, width, height, codec, fps = FPS) {
  const text = new TextEncoder(),
    size = (a) => a.reduce((s, v) => s + v.length, 0),
    big = (v, float) => {
      const b = new DataView(new ArrayBuffer(8));
      float ? b.setFloat64(0, v) : b.setBigUint64(0, BigInt(v));
      return new Uint8Array(b.buffer);
    },
    // one element: id, length and content. Whole numbers always take 8 bytes.
    node = (id, ...p) => {
      const a = p
          .flat(Infinity)
          .map((v) => (typeof v == "number" ? big(v) : typeof v == "string" ? text.encode(v) : v)),
        n = big(size(a));
      n[0] = 1; // "the length has 8 bytes"
      return [Uint8Array.from(id.match(/../g), (h) => parseInt(h, 16)), n, ...a];
    },
    ms = (i) => Math.round((i * 1000) / fps),
    groups = []; // a key frame and the ones that build on it
  frames.forEach((f, i) => {
    if (f.key) groups.push([]);
    groups.at(-1).push(i);
  });
  const info = node(
      "1549a966",
      node("2ad7b1", 1e6), // times are in milliseconds
      node("4489", big(ms(frames.length), true)),
      node("4d80", "Silisium 3D"),
      node("5741", "Silisium 3D"),
    ),
    tracks = node(
      "1654ae6b",
      node(
        "ae",
        node("d7", 1),
        node("73c5", 1),
        node("83", 1), // video
        node("9c", 0),
        node("86", codec == "vp8" ? "V_VP8" : "V_VP9"),
        node("23e383", Math.round(1e9 / fps)),
        node("e0", node("b0", width), node("ba", height)),
      ),
    ),
    clusters = groups.map((g) =>
      node(
        "1f43b675",
        node("e7", ms(g[0])),
        g.map((i) => {
          const t = ms(i) - ms(g[0]);
          return node("a3", Uint8Array.of(0x81, t >> 8, t & 255, frames[i].key ? 128 : 0), frames[i].d);
        }),
      ),
    ),
    // where each group starts, so players can jump
    cues = (at) =>
      node(
        "1c53bb6b",
        groups.map((g, i) => {
          const p = at;
          at += size(clusters[i]);
          return node("bb", node("b3", ms(g[0])), node("b7", node("f7", 1), node("f1", p)));
        }),
      ),
    head = size(info) + size(tracks) + size(cues(0));
  return [
    ...node(
      "1a45dfa3",
      node("4286", 1),
      node("42f7", 1),
      node("42f2", 4),
      node("42f3", 8),
      node("4282", "webm"),
      node("4287", 4),
      node("4285", 2),
    ),
    ...node("18538067", info, tracks, cues(head), clusters),
  ];
}
