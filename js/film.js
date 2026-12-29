"use strict";
// ---------- camera flight: a video through the saved cameras ----------
const FPS = 24;
// The cameras of every frame, `n` frames from each saved camera to the next. The way is
// a smooth curve that never goes past a saved camera, and starts and stops gently.
function flight(cams, n) {
  const keys = ["yaw", "pitch", "dist", "fov", "lens", "focus"],
    a = cams.map((c) => [
      ...keys.map((k) => (k == "focus" ? c.focus || c.dist : c[k] || 0)),
      ...c.t,
    ]),
    out = [];
  // turn the short way around
  for (let i = 1; i < a.length; i++)
    a[i][0] = a[i - 1][0] + ((((a[i][0] - a[i - 1][0] + 180) % 360) + 360) % 360) - 180;
  // speed at camera i
  const speed = (i, k) => {
    if (!i || i == a.length - 1) return 0;
    const p = a[i][k] - a[i - 1][k],
      q = a[i + 1][k] - a[i][k];
    return p * q > 0 ? (2 * p * q) / (p + q) : 0;
  };
  for (let f = 0; f <= n * (a.length - 1); f++) {
    const i = Math.min(Math.floor(f / n), a.length - 2),
      t = f / n - i,
      v = a[i].map((p, k) => {
        const q = a[i + 1][k];
        return (
          p +
          (q - p) * t * t * (3 - 2 * t) +
          speed(i, k) * t * (1 - t) * (1 - t) -
          speed(i + 1, k) * t * t * (1 - t)
        );
      });
    out.push({ ...Object.fromEntries(keys.map((k, j) => [k, v[j]])), t: v.slice(6) });
  }
  return out;
}
const filmCams = () => flight(S.cams, OUT.leg * FPS);
// The same for a render: each camera has the one it moves to while the shutter is open.
function filmShots(cams, leg, move, a) {
  const half = flight(cams, leg * FPS * 2), // two steps for each frame
    out = [];
  for (let i = 0; i < half.length; i += 2) {
    const c = cam(half[i], a),
      to = cam(half[Math.min(i + move / 50, half.length - 1)], a);
    // a camera that stands still needs no extra rays
    out.push(JSON.stringify(c) == JSON.stringify(to) ? c : { ...c, to });
  }
  return out;
}
// Shows the flight in the 3D view. Any click or key stops it, see input.js.
let stopFlight = () => {};
function playFlight() {
  if (busy) return;
  stopFlight();
  commit(); // nothing may be saved while the camera is on its way
  if (shown) leave();
  if (!persp()) {
    layout = "p";
    fit();
    ui();
  }
  const a = filmCams(),
    old = S.cam,
    t0 = performance.now();
  let id = 0;
  stopFlight = () => {
    cancelAnimationFrame(id);
    stopFlight = () => {};
    S.cam = old;
    touch();
    say0();
  };
  say("Showing the flight. Click or press a key to stop.");
  (function go() {
    const i = Math.floor(((performance.now() - t0) / 1000) * FPS);
    if (i >= a.length) return stopFlight();
    S.cam = a[i];
    touch();
    id = requestAnimationFrame(go);
  })();
}
// Turns pictures into a video. add(canvas) must get the frames in order.
async function encoder(width, height, fail) {
  const wrong = "This browser cannot make videos. Try a new version of Chrome, Edge or Firefox.";
  if (!window.VideoEncoder) throw Error(wrong);
  let conf = null;
  for (const codec of ["vp09.00.61.08", "vp09.00.10.08", "vp8"]) {
    const c = { codec, width, height, framerate: FPS, bitrate: width * height * FPS * 0.25 };
    if (await VideoEncoder.isConfigSupported(c).then((r) => r.supported, () => false)) {
      conf = c;
      break;
    }
  }
  if (!conf) throw Error(wrong);
  const frames = [],
    enc = new VideoEncoder({
      output(c) {
        const d = new Uint8Array(c.byteLength);
        c.copyTo(d);
        frames.push({ d, key: c.type == "key" });
      },
      error: fail,
    });
  enc.configure(conf);
  let n = 0;
  return {
    add(canvas) {
      const f = new VideoFrame(canvas, { timestamp: (n * 1e6) / FPS, duration: 1e6 / FPS });
      enc.encode(f, { keyFrame: n++ % (FPS * 2) == 0 });
      f.close();
    },
    async end() {
      await enc.flush();
      enc.close();
      return new Blob(webm(frames, width, height, conf.codec), { type: "video/webm" });
    },
    stop() {
      if (enc.state != "closed") enc.close();
    },
  };
}
// Puts encoded frames in a WebM file, as a list of byte arrays. Frame: { d: bytes, key }.
// The first one must be a key frame.
function webm(frames, width, height, codec) {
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
    ms = (i) => Math.round((i * 1000) / FPS),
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
        node("23e383", Math.round(1e9 / FPS)),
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
