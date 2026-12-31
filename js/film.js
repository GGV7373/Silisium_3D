"use strict";
// ---------- camera flight: a video through the saved cameras ----------
const FPS = 24;
// When the video reaches each camera, in seconds. A camera with `gap` has its own time to the next
const timesOf = (cams, leg) => cams.reduce((T, c, i) => (T.push(i ? T[i - 1] + (cams[i - 1].gap || leg) : 0), T), []);
// Gives the camera at any second. The way is a smooth curve that never goes past a saved camera, and
// starts and stops gently.
function pathOf(cams, leg) {
  const keys = ["yaw", "pitch", "dist", "fov", "lens", "focus"],
    T = timesOf(cams, leg),
    a = cams.map((c) => [
      ...keys.map((k) => (k == "focus" ? c.focus || c.dist : c[k] || 0)),
      ...c.t,
    ]);
  // turn the short way around
  for (let i = 1; i < a.length; i++)
    a[i][0] = a[i - 1][0] + ((((a[i][0] - a[i - 1][0] + 180) % 360) + 360) % 360) - 180;
  // speed at camera i, for each second
  const speed = (i, k) => {
    if (!i || i == a.length - 1) return 0;
    const p = (a[i][k] - a[i - 1][k]) / (T[i] - T[i - 1]),
      q = (a[i + 1][k] - a[i][k]) / (T[i + 1] - T[i]);
    return p * q > 0 ? (2 * p * q) / (p + q) : 0;
  };
  return (s) => {
    const i = cl(T.findLastIndex((v) => v <= s), 0, a.length - 2),
      far = T[i + 1] - T[i],
      t = cl((s - T[i]) / far, 0, 1),
      v = a[i].map((p, k) => {
        const q = a[i + 1][k];
        return (
          p +
          (q - p) * t * t * (3 - 2 * t) +
          speed(i, k) * far * t * (1 - t) * (1 - t) -
          speed(i + 1, k) * far * t * t * (1 - t)
        );
      });
    return { ...Object.fromEntries(keys.map((k, j) => [k, v[j]])), t: v.slice(6) };
  };
}
// the cameras of every frame, with n frames for each second
function flight(cams, n, leg = 1) {
  const at = pathOf(cams, leg);
  return Array.from({ length: Math.floor(timesOf(cams, leg).at(-1) * n + 1e-6) + 1 }, (_, f) => at(f / n));
}
const filmCams = () => flight(S.cams, FPS, OUT.leg),
  filmTimes = () => timesOf(S.cams, OUT.leg);
// The same for a render: each camera has the one it moves to while the shutter is open.
function filmShots(cams, leg, move, a) {
  const half = flight(cams, FPS * 2, leg), // two steps for each frame
    out = [];
  for (let i = 0; i < half.length; i += 2) {
    const c = cam(half[i], a),
      to = cam(half[Math.min(i + move / 50, half.length - 1)], a);
    // a camera that stands still needs no extra rays
    out.push(JSON.stringify(c) == JSON.stringify(to) ? c : { ...c, to });
  }
  return out;
}
// ---------- shapes that move ----------
// A shape that moves has `at`: where it stands at each saved camera, by the number of the
// camera. Those without a place use the ones before and after.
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
// The shapes n after s seconds, where camera i is reached at T[i]. Groups turn as one.
function shapesAt(n, s, T) {
  const a = huesAt(placesAt(n, s, T), s, T);
  return n.some((o) => o.act) ? actedAt(a, s) : a;
}
function placesAt(n, s, T) {
  if (!n.some(moves)) return n;
  const sets = Object.groupBy(n, (o) => (moves(o) ? (o.g ? "g" + o.g : "o" + o.id) : "still")),
    to = new Map();
  for (const k in sets) {
    if (k == "still") continue;
    const a = sets[k],
      // the cameras where one of them has a place
      stops = [...new Set(a.flatMap((o) => Object.keys(o.at).map(Number)))].filter((i) => i < T.length).sort((p, q) => p - q);
    if (!stops.length) continue;
    const j = Math.max(0, stops.findLastIndex((i) => T[i] <= s)),
      i0 = stops[j],
      i1 = stops[Math.min(j + 1, stops.length - 1)],
      x = i1 > i0 ? cl((s - T[i0]) / (T[i1] - T[i0]), 0, 1) : 0,
      // starts and stops gently, and keeps its speed at the stops between
      m0 = j ? 1 : 0,
      m1 = j + 1 < stops.length - 1 ? 1 : 0,
      t = x * x * (3 - 2 * x) + m0 * x * (1 - x) * (1 - x) - m1 * x * x * (1 - x),
      // a piece without a place at that camera stands where it did at the one before
      place = (o, i) => o.at[Object.keys(o.at).map(Number).filter((q) => q <= i).sort((p, q) => q - p)[0] ?? Object.keys(o.at)[0]],
      A = a.map((o) => place(o, i0)),
      B = a.map((o) => place(o, i1)),
      mid = (l) => [0, 1, 2].map((k) => l.reduce((n, q) => n + q.p[k], 0) / l.length),
      ca = mid(A),
      cb = mid(B),
      RA = A.map(rotOf),
      RB = B.map(rotOf),
      // people have joints, see people.js; the hips lead. With two in one group nobody knows whose arm it is
      lead = a.filter((o) => o.limb && !o.limb.up),
      body = lead.length == 1 && new Map(),
      h = body ? a.indexOf(lead[0]) : 0,
      // the turn of the first piece is the turn of them all
      all = mul3(RB[h], flip3(RA[h])),
      now = partTurn(all, t);
    a.forEach((o, i) => {
      const off = A[i].p.map((v, k) => v - ca[k]),
        far = turn3(all, off),
        here = turn3(now, off),
        own = partTurn(mul3(flip3(mul3(all, RA[i])), RB[i]), t),
        lean = (k) => A[i][k] + (B[i][k] - A[i][k]) * t;
      const q = {
        ...o,
        // the way of the middle, the turn around it, and what this piece does by itself
        p: here.map((v, k) => ca[k] + (cb[k] - ca[k]) * t + v + (B[i].p[k] - cb[k] - far[k]) * t),
        ...anglesOf(mul3(mul3(now, RA[i]), own)),
        twist: lean("twist"),
        curve: lean("curve"),
      };
      to.set(o, q);
      if (!body || !o.limb) return;
      const u = body.get(o.limb.up);
      if (u) {
        // it turns around its joint, so arms and legs keep their length
        const j = o.limb.j.map((v, k) => v * o.s[k]),
          [RP, RQ] = [RA[u.i], RB[u.i]],
          r0 = mul3(flip3(RP), RA[i]),
          R = mul3(u.R, mul3(r0, partTurn(mul3(flip3(r0), mul3(flip3(RQ), RB[i])), t))),
          // where the joint is on the piece it hangs on
          on = (P, R, U, V) => turn3(flip3(U), turn3(R, j).map((v, k) => P[i].p[k] + v - V[u.i].p[k])),
          j0 = on(A, RA[i], RP, A),
          j1 = on(B, RB[i], RQ, B),
          w = turn3(u.R, j0.map((v, k) => v + (j1[k] - v) * t)),
          e = turn3(R, j);
        q.p = u.p.map((v, k) => v + w[k] - e[k]);
        Object.assign(q, anglesOf(R));
        body.set(o.limb.k, { i, p: q.p, R });
      } else body.set(o.limb.k, { i, p: q.p, R: rotOf(q) });
    });
  }
  return n.map((o) => to.get(o) || o);
}
// Shows the flight in the 3D view. Any click or key stops it, see input.js.
let stopFlight = () => {};
function playFlight(from = 0) {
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
    T = filmTimes(),
    old = S.cam,
    shapes = S.o,
    t0 = performance.now() - from * 1000;
  let id = 0;
  stopFlight = () => {
    cancelAnimationFrame(id);
    stopFlight = () => {};
    S.cam = old;
    S.o = shapes;
    showWhen(when);
    touch();
    say0();
  };
  say("Showing the flight. Click or press a key to stop.");
  (function go() {
    const i = Math.floor(((performance.now() - t0) / 1000) * FPS);
    if (i >= a.length) return stopFlight();
    S.cam = a[i];
    S.o = shapesAt(shapes, i / FPS, T);
    showWhen(i / FPS);
    touch();
    id = requestAnimationFrame(go);
  })();
}
// Turns pictures into a video. add(canvas) must get the frames in order.
async function encoder(width, height, fail) {
  const wrong = "This browser cannot make videos. Try a new version of Chrome, Edge or Firefox. On Linux, the program needs the package gst-plugins-good.";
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
      return new Blob(webm(frames, width, height, conf.codec), { type: `video/webm; codecs="${conf.codec}"` });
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
