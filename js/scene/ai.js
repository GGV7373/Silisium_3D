"use strict";
// ---------- scenes that an AI has written ----------
// An AI makes fewer mistakes with short names than with hundreds of numbers, so a scene file can also have:
//   "w": "Meadow"                      a world by its name, or { "use": "Meadow", … } to change some of it
//   "mat": "Gold"                      a material, or { "use": "Gold", … }
//   "mats": { "Hull": { "use": "Copper", … } }   materials of its own, which "mat": "Hull" uses
//   "parts": { "Window": [ … ] }       parts of its own, which { "add": "Window", "p": … } places, see OWN in scatter.js
//   { "type": "fx", "fx": "smoke" }    an effect with its usual size and colors
//   { "add": "Pine", "p": … }          a ready object or person, with p in the middle of its underside
//   { "type": "model", "points": …, "faces": … }   a model of its own, see written.rs
//   { "type": "model", "flat": … }     or from an outline, also as "pipe", "hull" or "truss", see drawn.rs
//   { "group": "Car", "of": [ … ] }    shapes that belong together
//   "mat": { "svg": "<svg …" }         a picture that is drawn with SVG, and the same in a logo
//   "move": [{ "sec": 2, "p": … }]     where it is at some seconds, and "act": "walk" for people
//   "how": "bounce"                    in such a step, how it gets there, see HOWS in film.js
//   "spot": 40, "to": [0, 1, 0]        a spotlight so many degrees wide, and the place it shines at
//   "row": { "num": 9, "step": [1, 0, 0] }, "ring": { "num": 8, "r": 2 }   many of it
//   "on": "Table"                      stands on what has that name, and the y of p is how far above it
//   "framed": [0.6, 0.5], "away": 35   at that place in the picture, so many meters from the camera
//   "along": [[0, 0, 0], [5, 0, 30]], "wide": 3, "not": "Road"   where the copies in a "scat" stand, and what they stay off
//   "panel": "bottom"                  a flat lamp that shines softly from all of that side
//   "blink": "broken"                  a lamp that goes on and off, see BLINKS in film.js, and "fast": 2
//   "again": true                      the steps in "move" start over until the video ends
//   "cam": { "look": "Ship", "fill": 0.6 }   the camera finds the place and distance by itself
//   "film": [{ "sec": 0, "yaw": … }]   the same for the camera, and "long": 6 for the length of the video
// easy() makes ordinary shapes of them before clean(). The AI reads about it in docs/ai.md.
// Changes scene S, and gives a list of what was wrong, in words that the AI can use to correct it
async function easy(S, out) {
  newFilm(S);
  const wrong = [],
    names = (list) => Object.keys(list).join(", "),
    // the name as it is written in the list, whether it has large or small letters
    find = (list, name, what) => {
      const k = Object.keys(list).find((k) => k.toLowerCase() == String(name).toLowerCase());
      if (k == null) wrong.push(`There is no ${what} "${name}". Use one of these: ${names(list)}.`);
      return k;
    },
    known = (q, k, list, what) => {
      if (q[k] != null) q[k] = find(list, q[k], what) ?? q[k];
    },
    colors = (q, keys) => {
      for (const k of keys) if (q[k] != null && !hx6(q[k])) wrong.push(`"${q[k]}" is not a color. Write it as #rrggbb.`);
    },
    // a name, or an object with `use` and what is different
    using = (q, list, what) => {
      const { use, ...more } = typeof q == "string" ? { use: q } : q || {};
      return use == null ? more : { ...list[find(list, use, what)], ...more };
    },
    mats = { ...MATS }, // and those the scene has made itself
    people = { Person: {}, ...PEOPLE },
    // where shapes are at each second: { secs, at(second) } gives { p, R }. And the colors of some: [{ sec, mat }]
    ways = new Map(),
    hues = new Map(),
    dyed = [], // pieces of people, and the materials their clothes get
    written = new Map(), // the models there are, by what was written: { id, mid, half }
    opened = new Map(), // what is ready and has models, see onceMore()
    named = [], // what has a name: { n, a }, with its shapes
    aims = new Map(), // the places that shapes point at
    blinking = [], // what was given a name in "blink"
    drawn = []; // pictures that are not ready yet
  // the last second of the video, where what goes again and again stops
  const until = (() => {
    const secs = (a) => (Array.isArray(a) ? a : []).flatMap((o) => [...(Array.isArray(o?.move) ? o.move : []).map((q) => q?.sec), ...secs(o?.of)]);
    return Math.max(S.film?.long || 0, ...[S.long, ...secs(S.o), ...(S.way || []).map((q) => q?.sec)].map((s) => num(s, 0, MAX_LONG, 0)));
  })();
  let stood = 0; // what scatters stand on gets names of its own, and clean() makes numbers of them
  let g = Math.max(0, ...S.o.map((o) => (o?.g > 0 ? o.g : 0)));
  // the steps in o.move, each with all that the one before had. Those that are far apart get more between them
  function wayOf(o, most = 45) {
    if (!Array.isArray(o.move)) return;
    const turns = ["rx", "ry", "rz"],
      step = (sec, q, was) => ({
        sec,
        how: q.how,
        p: [0, 1, 2].map((i) => num(q.p?.[i], -200, 200, was.p[i])),
        ...Object.fromEntries(turns.map((k) => [k, num(q[k], -1e5, 1e5, was[k])])),
      }),
      keys = [step(0, o, { p: [0, 0, 0], rx: 0, ry: 0, rz: 0 })];
    for (const q of stepsOf(o)) {
      const k = step(q.sec, q, keys.at(-1));
      if (q.sec - keys.at(-1).sec < SAME_TIME) k.sec = keys.pop().sec;
      keys.push(k);
    }
    return {
      fine: keys.some((k) => k.how),
      // a turn takes the shortest way from one moment to the next, so a whole one needs several
      secs: toEnd(o, between(keys, (a, b) => Math.max(...turns.map((k) => Math.abs(b[k] - a[k]))) / most)),
      at(s) {
        const i = Math.max(0, keys.findLastIndex((k) => k.sec <= s)),
          a = keys[i],
          b = keys[i + 1] || a,
          t = b == a ? 0 : ease(b.how, (s - a.sec) / (b.sec - a.sec)),
          mid = (p, q) => p + (q - p) * t;
        return { p: a.p.map((v, k) => mid(v, b.p[k])), R: rotOf(Object.fromEntries(turns.map((k) => [k, mid(a[k], b[k])]))) };
      },
    };
  }
  // the steps that have a second, in order
  function inTime(a, name) {
    const good = a.filter((q) => q?.sec >= 0 && q.sec <= 3600);
    if (good.length < a.length) wrong.push(`Each step in "${name}" needs "sec", the second it happens, 0 to 3600.`);
    for (const q of good) if (q.how != null) q.how = find(HOWS, q.how, "way to move");
    return good.sort((p, q) => p.sec - q.sec);
  }
  // The steps in o.move. With "again" they start over until the video ends. What turned all the way around goes on from
  // there, and what did not end as it started jumps back
  function stepsOf(o) {
    const a = inTime(o.move, "move"),
      long = a.at(-1)?.sec;
    if (!o.again || !a.length) return a;
    if (long < SAME_TIME * 2) return wrong.push(`What has "again" needs a last step after second ${SAME_TIME * 2}.`), a;
    const turns = ["rx", "ry", "rz"],
      { a: color, b, glow } = cleanMat(o.mat || {}),
      first = { p: v3(o.p, -200, 200, 0), ...Object.fromEntries(turns.map((k) => [k, num(o[k], -1e5, 1e5, 0)])), a: color, b, glow, pose: o.pose ?? "Stand" },
      end = a.reduce((was, q) => ({ ...was, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v != null)), p: was.p.map((v, i) => num(q.p?.[i], -200, 200, v)) }), first),
      around = turns.map((k) => 360 * Math.round((end[k] - first[k]) / 360)),
      turned = (q, n) => ({ ...q, ...Object.fromEntries(turns.flatMap((k, i) => (Number.isFinite(q[k]) ? [[k, q[k] + around[i] * n]] : []))) }),
      same = Object.keys(first).every((k) => JSON.stringify(turned(first, 1)[k]) == JSON.stringify(end[k])),
      out = [];
    // one with too many steps is told later, so it needs no more than that
    for (let n = 0; n * long < until && out.length <= MAX_KEYS; n++) {
      if (n && !same) out.push({ ...turned(first, n), sec: n * long + SAME_TIME * 1.01 });
      out.push(...a.map((q) => ({ ...turned(q, n), sec: n * long + q.sec })));
    }
    return out;
  }
  const toEnd = (o, secs) => (o.again && secs.at(-1) > until ? [...secs.filter((s) => s < until), until] : secs);
  const still = (q) => {
    // an angle that is left out is 0, or all of them would be lost
    const at = { p: q.p, R: rotOf({ rx: num(q.rx, -360, 360, 0), ry: num(q.ry, -360, 360, 0), rz: num(q.rz, -360, 360, 0) }) };
    return { secs: [], at: () => at };
  };
  // Tells once that shape q is larger than clean() lets it be, when it is k times as large as it says. A part keeps its
  // form as long as one of its sides has room, and it has more room after it is made larger
  const tight = new Set();
  function room(q, name, k = 1) {
    if (tight.has(q) || !Array.isArray(q.s)) return;
    const s = q.s.map((v) => (Number.isFinite(v) ? v * k : 0)),
      long = Math.max(...s),
      part = q.type == "part",
      most = part && k != 1 ? 200 : 50;
    if (part ? partSize({ ...q, s: s.map((v) => Math.min(v, most)) }) > partSize({ ...q, s }) * 0.999 : long < most * 1.001) return;
    tight.add(q);
    wrong.push(`"${name}" is ${no(long * 2)} meters, and it can be ${most * 2}. It is squeezed to that. Make it from several after each other, or make all of the scene smaller.`);
  }
  // Puts the shapes a, made around 0, 0, 0, where o says, and lets them move as o does
  function place(a, o) {
    const k = num(o.size, 0.01, 50, 1),
      called = (q) => q.n || o.n || o.add || o.group || q.type;
    // `size` stops at 50 too
    for (const q of a) for (const by of [1, o.size > 50 ? o.size : k]) room(q, called(q), by);
    const here = { p: v3(o.p, -200, 200, 0), R: rotOf({ rx: num(o.rx, -360, 360, 0), ry: num(o.ry, -360, 360, 0), rz: num(o.rz, -360, 360, 0) }) },
      // what is left out gets the same as in clean()
      middle = a.reduce((m, q) => (Object.assign(q, { p: v3(q.p, -200, 200, 0), s: v3(q.s, 1e-5, 50, 1) }), m.map((v, i) => v + q.p[i] / a.length)), [0, 0, 0]),
      // the middle goes straight from one moment to the next, so what goes around something needs more of them
      way = wayOf(o, Math.hypot(...middle) * k > 0.05 ? 15 : 45);
    for (const q of a) {
      const own = ways.get(q) || still({ ...q, p: [...q.p] }),
        on = (O, I) => ({ p: turn3(O.R, I.p).map((v, i) => v * k + O.p[i]), R: mul3(O.R, I.R) });
      if (way || ways.has(q)) ways.set(q, { fine: own.fine || way?.fine, secs: [...own.secs, ...(way?.secs || [])], at: (s) => on(way ? way.at(s) : here, own.at(s)) });
      const now = on(here, own.at(0));
      Object.assign(q, { p: now.p, s: q.s.map((v) => v * k) }, anglesOf(now.R));
    }
    return a;
  }
  // a model from points and faces. Its place is where the point 0, 0, 0 is
  function model(o) {
    const { points, faces, flat, deep, pipe, r, joined, hull, truss, wide, sides, num: parts, round, size, move, ...more } = o,
      n = o.n || "Model",
      // with outlines there are no faces to write
      own = flat != null || pipe != null || hull != null || truss != null,
      made = own && outlined(n, o);
    if (own && !made) return [];
    const P = (Array.isArray(points) ? points : []).flatMap((p) => [0, 1, 2].map((i) => (Number.isFinite(p?.[i]) ? p[i] : NaN))),
      F = (Array.isArray(faces) ? faces : []).filter(Array.isArray);
    if (!own && (!P.length || !F.length)) return wrong.push(`The model "${n}" needs "points" and "faces", or an outline in "flat", "pipe", "hull" or "truss".`), [];
    const { id, mid, half } = shared(n, ...(made || [P, F.flatMap((f) => [f.length, ...f.map((i) => (Number.isInteger(i) ? i : -1))])]), Math.round(num(round, 0, 4, 0)));
    return id ? place([{ ...more, type: "mesh", mesh: id, n, p: [...mid], s: [...half], rx: 0, ry: 0, rz: 0 }], o) : [];
  }
  // The points and corners of a model from outlines, or nothing if they cannot be used
  function outlined(n, { flat, deep = 0.1, pipe, r, joined, hull, truss, wide = 1, sides = 4, num: parts }) {
    const good = (a, most) => Array.isArray(a) && a.length <= most,
      place = (p, k) => Array.isArray(p) && p.length >= k && p.slice(0, k).every(Number.isFinite),
      near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6,
      // without points that are the same as the one before, or a last one that closes what is closed already
      apart = (a, around) => a.filter((p, i) => !(i && near(p, a[i - 1])) && !(around && i && i == a.length - 1 && near(p, a[0]))),
      no = (t) => void wrong.push(`The model "${n}" ${t}`),
      ask = (v, many, kind, x) => askRust("face_drawn", [F64, Int32Array], [v, Int32Array.from(many)], kind, x).map((a) => [...a]);
    if (flat != null) {
      if (!good(flat, MAX_OUTLINE) || !flat.every((p) => place(p, 2)) || !(deep > 0)) return no(`needs "flat" as a list of up to ${MAX_OUTLINE} points, [x, y], and "deep" over 0.`);
      const a = apart(flat.map(([x, y]) => [x, y, 0]), true);
      return a.length < 3 ? no('needs 3 or more different points in "flat".') : ask(a.flat(), [], 0, deep);
    }
    if (pipe != null) {
      const wide = (i) => (Array.isArray(r) ? r[i] : (r ?? 0.1));
      if (!good(pipe, MAX_OUTLINE) || !pipe.every((p, i) => place(p, 3) && wide(i) > 0)) return no(`needs "pipe" as a list of up to ${MAX_OUTLINE} points, [x, y, z], and "r" over 0, or one "r" for each point.`);
      const a = apart(pipe.map(([x, y, z], i) => [x, y, z, wide(i)]), joined === true);
      return a.length < (joined === true ? 3 : 2) ? no('needs 2 or more different points in "pipe", and 3 with "joined".') : ask(a.flat(), [], 1, +(joined === true));
    }
    if (truss != null) {
      const ends = [wide].flat(),
        [a, b = a] = ends;
      if (!good(truss, 2) || truss.length != 2 || !truss.every((p) => place(p, 3)) || near(...truss)) return no('needs "truss" as two different points, [x, y, z].');
      if (ends.length > 2 || !(a > 0 && b > 0)) return no('needs "wide" over 0, or a list with one for each end.');
      if (r != null && !(r > 0 && r <= Math.max(a, b) / 4)) return no('needs "r" over 0, and not more than a quarter of "wide".');
      if (sides != 3 && sides != 4) return no('can have 3 or 4 "sides".');
      if (parts != null && !(Number.isInteger(parts) && parts > 0 && parts <= MAX_TRUSS)) return no(`needs "num" as a whole number from 1 to ${MAX_TRUSS}.`);
      // without `num` the parts are about as long as they are wide
      const many = parts ?? cl(Math.round(Math.hypot(...truss[0].slice(0, 3).map((v, i) => v - truss[1][i])) / ((a + b) / 2)), 1, MAX_TRUSS);
      return ask([...truss.flatMap((p) => p.slice(0, 3)), a, b, r ?? Math.max(a, b) * 0.04], [sides], 3, many);
    }
    if (!good(hull, MAX_OUTLINE) || hull.length < 2 || !hull.every((a) => good(a, MAX_OUTLINE) && a.every((p) => place(p, 3)))) return no('needs "hull" as a list of 2 or more outlines, and each is a list of points, [x, y, z].');
    const many = hull.map((a) => a.length),
      most = Math.max(...many),
      bad = many.findIndex((m, i) => m != most && !(m == 1 && (!i || i == many.length - 1)));
    if (most < 3 || bad >= 0) return no(`needs as many points in each outline in "hull", 3 or more. Only the first and the last can be one point, a tip. ${bad < 0 ? "" : `Number ${bad}, counted from 0, has ${many[bad]} and not ${most}.`}`.trim());
    return ask(hull.flat().flatMap((p) => p.slice(0, 3)), many, 2, 0);
  }
  // Makes the model of points P and the corners of its faces F, where each has how many it has first, or finds the one that
  // is just like it. Without `id` it cannot be used
  function shared(n, P, F, round) {
    const key = JSON.stringify([P, F, round]);
    if (written.has(key)) return written.get(key);
    const [frame, q, bad] = askRust(
      "face_written",
      [F64, Uint32Array, Int32Array],
      [P, Int32Array.from(F)],
      round,
      MAX_FACED,
    );
    if (bad.length)
      wrong.push(`In the model "${n}", these faces do not have 3 or more different points that are in the list, counted from 0 to ${P.length / 3 - 1}: ${[...bad.slice(0, 20)].join(", ")}${bad.length > 20 ? " and more" : ""}. The first face is number 0.`);
    if (!frame.length) return wrong.push(`The model "${n}" has no faces that can be used, or more than ${MAX_FACED} triangles.`), {};
    const mid = [...frame.subarray(0, 3)],
      half = [...frame.subarray(3)],
      [v, , own] = askRust("face_tris", [F64, F64, Uint32Array], [q], ...half),
      id = addMesh(v);
    MESH[id].faces = own;
    lightFaces(MESH[id]);
    // one with wrong faces is made each time, so each name is told
    if (!bad.length) written.set(key, { id, mid, half });
    return { id, mid, half };
  }
  // the names and drawings in material m
  function material(m) {
    known(m, "tex", TX, "pattern");
    known(m, "bump", BUMPS, "bump");
    known(m, "shine", SHINES, "shine");
    known(m, "cover", COVERS, "cover");
    colors(m, ["a", "b", "c"]);
    if ((m.words != null || m.run != null) && !SCREENS.includes(m.tex)) wrong.push(`"words" and "run" in a material only work with "tex" ${SCREENS.map((k) => `"${k}"`).join(", ")}, or a ready screen such as "Ticker".`);
    else if (m.words != null && (typeof m.words != "string" || m.words.length > MAX_WORDS)) wrong.push(`"words" on a screen must be a text of up to ${MAX_WORDS} letters.`);
    if (m.svg != null) {
      m.tex = "image";
      if (m.px != null && m.px != TS && !FINER_PX.includes(m.px)) wrong.push(`"px" can be ${[TS, ...FINER_PX].join(", ")}, and not ${JSON.stringify(m.px)}.`);
      draw(m, FINER_PX.includes(m.px) ? m.px : TS, hx6(m.a, "#ffffff"));
    }
    if (m.logo?.svg != null) draw((m.logo = { ...m.logo }), LS);
    return m;
  }
  // draws q.svg, and puts the address of the picture in q.src
  function draw(q, size, back) {
    const text = q.svg;
    delete q.svg;
    drawn.push(
      drawSVG(text, size, back).then(
        (src) => (q.src = src),
        (e) => wrong.push(e.message),
      ),
    );
  }
  // a pose by its name, or in words, for person()
  function poseIn(q) {
    const own = Object(q) === q,
      name = own ? q.use : q,
      use = name == null ? "Stand" : (find(POSES, name, "pose") ?? "Stand");
    return own ? wordedPose({ ...q, use }, (t) => wrong.push(t)) : use;
  }
  const changes = (o) => Array.isArray(o.move) && o.move.some((q) => q?.pose != null);
  // Lets the person with the pieces a change between the poses in o.move. A step without one has that of the step before
  function pose(a, o, standing) {
    // copies, since a is moved to its place later, and gets clothes
    const body = copy(a),
      keys = [{ sec: 0, b: body }],
      bodies = new Map(); // those that come again are made once
    for (const q of stepsOf(o)) {
      const name = JSON.stringify(q.pose);
      if (q.pose != null && !bodies.has(name)) bodies.set(name, standing(q.pose));
      const k = { sec: q.sec, how: q.how, b: q.pose == null ? keys.at(-1).b : bodies.get(name) };
      if (q.sec - keys.at(-1).sec < SAME_TIME) k.sec = keys.pop().sec;
      keys.push(k);
    }
    const secs = keys.map((k) => k.sec),
      made = new Map(),
      extra = [],
      low = new Set(), // the steps where the feet would leave the floor on the way
      // As on the timeline, where arms and legs turn around their joints. The same pose before and after makes it even
      then = (s) => {
        if (made.has(s)) return made.get(s);
        const n = Math.max(0, secs.findLastIndex((v) => v <= s)),
          [A, B] = [keys[n].b, (keys[n + 1] || keys[n]).b],
          t = A == B ? 0 : ease(keys[n + 1].how, (s - secs[n]) / (secs[n + 1] - secs[n])),
          b = placesAt(body.map((q, i) => ({ ...q, at: { 0: stance(A[i]), 1: stance(A[i]), 2: stance(B[i]), 3: stance(B[i]) } })), t + 1).map((q) => ({ ...q, p: [...q.p] }));
        if (low.has(n)) move(b, 0, -lowest(b), 0);
        made.set(s, b);
        return b;
      };
    // the feet stay on the floor on the way too, such as when somebody gets up
    for (let n = keys.length - 1; n > 0; n--) {
      const [from, to] = [secs[n - 1], secs[n]],
        many = Math.min(5, Math.floor((to - from) / SAME_TIME / 1.01)),
        mid = Array.from({ length: Math.max(0, many - 1) }, (_, i) => from + ((to - from) * (i + 1)) / many);
      if (!mid.some((s) => Math.abs(lowest(then(s))) > 0.01)) continue;
      low.add(n - 1);
      extra.push(...mid);
    }
    made.clear();
    extra.push(...between(keys, () => 1).filter((s) => !secs.includes(s)));
    a.forEach((q, i) => ways.set(q, { fine: keys.some((k) => k.how), secs: toEnd(o, [...secs, ...extra].sort((p, q) => p - q)), at: (s) => ({ p: then(s)[i].p, R: rotOf(then(s)[i]) }) }));
  }
  // The shapes of something ready with models of its own, which are stored once however many there are of it
  function onceMore(n) {
    if (!opened.has(n)) opened.set(n, readSaved(PARTS[n].saved).o);
    return opened.get(n);
  }
  // Parts of its own, by their names in small letters. `of` is what was written, `made` the shapes of that around 0, 0, 0,
  // `id` its name in OWN and `mid` the middle of it there
  const own = new Map(Object.entries(Object(S.parts)).map(([n, q]) => [n.toLowerCase(), { n: n.slice(0, 30), of: [q].flat() }])),
    ownOf = (o) => (typeof o.add == "string" ? own.get(o.add.toLowerCase()) : undefined),
    making = []; // the parts that are being made now, each inside the one before
  let whole = 0; // over 0 where a part must be ordinary shapes, since a copy cannot have copies in it
  const split = (f) => {
    whole++;
    try {
      return f();
    } finally {
      whole--;
    }
  };
  // the shapes of part q, where o says. They are made again each time, since pictures in them load later
  function shapesOf(q, o) {
    if (making.includes(q)) return wrong.push(`The part "${q.n}" cannot be inside itself.`), [];
    making.push(q);
    const a = split(() => group({ ...o, group: q.n, of: copy(q.of) }));
    making.pop();
    return a;
  }
  function makePart(q) {
    if (q.made) return;
    const all = shapesOf(q, {});
    q.made = all.filter((o) => !isScat(o) && usable(o));
    if (q.made.length < all.length) wrong.push(`The part "${q.n}" cannot have "scat" in it.`);
    if (!q.made.length) return wrong.push(`The part "${q.n}" needs a list of shapes.`);
    if (q.made.length > MAX_KIT) wrong.push(`The part "${q.n}" has ${q.made.length} shapes, and there is room for ${MAX_KIT}.`);
    const a = bare(q.made.slice(0, MAX_KIT)),
      solid = a.filter((o) => o.type != "fx"),
      [lo, hi] = roomsOf(solid.length ? solid : a);
    q.mid = lo.map((v, k) => (v + hi[k]) / 2);
    // without colors so far, see the end of easy()
    q.id = newPart({ n: q.n, h: lo.map((v, k) => Math.max((hi[k] - v) / 2, 1e-3)), of: around(a, q.mid) });
  }
  const around = (a, mid) => a.map((o) => ({ ...o, p: o.p.map((v, k) => v - mid[k]) }));
  function placed(q, o) {
    if (changes(o) || o.act != null) wrong.push(`Only people can have "pose" and "act", and not "${q.n}".`);
    if (whole) return shapesOf(q, o);
    makePart(q);
    return q.id ? place([{ type: "part", part: q.id, p: [...q.mid], s: [...OWN[q.id].h], rx: 0, ry: 0, rz: 0 }], o) : [];
  }
  // The names of the pieces of the ready object n that can have another color. Those without a name of their own are in
  // `colors` in its file, by the color they have
  const pieces = (n, a) => [...new Set([...Object.keys(PARTS[n].colors || {}), ...a.map((q) => q.n).filter(Boolean)])];
  // c, as color `to` is instead of color `from`. What was a shade of it still is, and another color stays as it was
  function shade(c, from, to) {
    const [v, f, t] = [c, from, to].map(hex),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return dot(v, f) ** 2 < 0.96 * dot(v, v) * dot(f, f) || !dot(f, f) ? c : toHex(t.map((x) => (x * dot(v, f)) / dot(f, f)));
  }
  // Gives the pieces a of the ready object n other colors or materials: { "Leaves": "#7a2a2c", "Trunk": "Gold" }
  function dye(a, n, colors) {
    const names = pieces(n, a),
      was = a.map((q) => q.mat),
      such = `such as { "${names[0]}": "#7a2a2c" }`;
    if (Object(colors) !== colors || Array.isArray(colors)) return wrong.push(`"colors" of "${n}" needs names, ${such}. It has: ${names.join(", ")}.`);
    for (const [name, to] of Object.entries(colors)) {
      const k = names.find((k) => k.toLowerCase() == name.toLowerCase()),
        all = [PARTS[n].colors?.[k] ?? []].flat();
      if (!k) wrong.push(`"${n}" has no "${name}" that can have another color. It has: ${names.join(", ")}.`);
      else if (!(typeof to == "string" || (Object(to) === to && !Array.isArray(to)))) wrong.push(`"${k}" in "colors" of "${n}" needs a color, ${such}, or a material.`);
      else if (/^#/.test(to) && !hx6(to)) wrong.push(`"${to}" is not a color. Write it as #rrggbb.`);
      else
        a.forEach((q, i) => {
          const m = was[i];
          if (!(all.length ? all.includes(m.a) : q.n == k)) return;
          const from = all[0] || m.a;
          // one with several colors keeps the difference between them
          if (hx6(to)) q.mat = { ...m, a: m.a == from ? to : shade(m.a, from, to), ...(m.b ? { b: shade(m.b, from, to) } : {}) };
          else q.mat = material(typeof to == "string" || to.use != null ? using(to, mats, "material") : { ...m, ...copy(to) });
        });
    }
  }
  // Tells about what is written beside "add" or "group", and is not used there
  const PLACED = ["n", "p", "size", "rx", "ry", "rz", "on", "move", "again", "fast", "not"];
  function unused(o) {
    const own = ownOf(o),
      n = Object.keys(own ? {} : { ...PARTS, ...people }).find((k) => k.toLowerCase() == String(o.add).toLowerCase()),
      thing = o.add != null && Object.hasOwn(PARTS, n ?? "");
    if (o.add != null && !own && !n) return; // that is told already
    const here = [...PLACED, ...(o.add == null ? ["group", "of"] : thing ? ["add", "act", "colors"] : own ? ["add", "act"] : ["add", "act", "pose", "who", "cloth", "wear"])],
      beside = o.add == null ? `"group": "${o.group}"` : `"add": "${o.add}"`;
    for (const k of Object.keys(o)) {
      if (here.includes(k) || o[k] == null) continue;
      const instead = k == "s" ? 'Use "size".'
        : !["mat", "a", "b", "colors"].includes(k) ? ""
        : thing ? `Use "colors", such as { "${pieces(n, (PARTS[n].saved?.S || PARTS[n]).o)[0]}": "#7a2a2c" }.`
        : o.add == null || own ? "Give it to the shapes inside."
        : 'Use "who" for the colors of a person, and "cloth" for what the clothes are made of.';
      wrong.push(`"${k}" does nothing beside ${beside}. ${instead}`.trim());
    }
  }
  function ready(o) {
    const mine = ownOf(o);
    if (mine) return placed(mine, o);
    const n = find({ ...Object.fromEntries([...own.values()].map((q) => [q.n, q])), ...PARTS, ...people }, o.add, "object or person");
    if (!n) return [];
    g++;
    let a;
    if (Object.hasOwn(PARTS, n)) {
      a = PARTS[n].saved ? copy(onceMore(n)) : build(n, g);
      if (o.colors != null) dye(a, n, o.colors);
    } else if (!hasBody()) return [];
    else if (people[n].saved) a = readSaved(people[n].saved).o;
    else {
      const who = { ...people[n], ...o.who };
      for (const [k, list] of Object.entries({ hair: HAIR, top: TOPS, low: LOWS, shoe: SHOES, face: FACES })) known(who, k, list, k);
      colors(who, ["skin", "hairC", "topC", "lowC", "shoeC", "eyeC"]);
      const standing = (pose) => {
        const b = person(cleanWho(who), g, n, poseIn(pose));
        move(b, 0, -lowest(b), 0);
        return b;
      };
      a = standing(o.pose);
      if (changes(o) && o.act != null) wrong.push('Somebody with "act" cannot have "pose" in "move" too. Use one of them.');
      else if (changes(o)) pose(a, o, standing);
      // what the clothes are made of
      if (o.cloth != null) {
        const c = Object(o.cloth);
        for (const k in c) {
          if (!["top", "low", "shoe"].includes(k)) wrong.push(`"cloth" has "top", "low" and "shoe", and not "${k}".`);
          else if (a[0].who[k] == "none") wrong.push(`There is nothing that "cloth" can color, since "${k}" in "who" is "none".`);
          else {
            const mat = material({ gloss: 0.05, ...using(c[k], mats, "material") });
            for (const q of a) if (q.limb.k.split(".")[0] == { top: "chest", low: "hips", shoe: "foot" }[k]) dyed.push([q, mat]);
          }
        }
      }
      if (o.wear != null) a.push(...dress(a, o.wear));
    }
    if (changes(o) && !a.some((q) => q.who)) wrong.push(`Only people can have "pose" in "move", and not "${n}".`);
    if (o.act != null) {
      const k = find(ACTS, o.act, "movement"),
        hips = a.find((q) => q.who);
      if (!hips) wrong.push(`Only people can have "act", and not "${n}".`);
      else if (k) hips.act = { k, fast: num(o.fast, 0.2, 3, 1), go: true };
    }
    for (const q of a) {
      Object.assign(q, { g, gn: n });
      delete q.id; // clean() gives it a new one
    }
    return place(a, o);
  }
  // Clothes that are shapes of their own, on the person with the pieces a
  function dress(a, list) {
    const hips = a[0],
      B = bodyOf(hips.who),
      k = hipsHigh(B),
      // they are made around somebody who stands straight, whatever the pose is
      body = piecesOf(B, { p: B[0].c, R: ONE, f: 1, rel: relOf({ arm: [0, 0, 8] }) }),
      on = Object.fromEntries(Object.entries(PLACES).filter(([p]) => !/^(bust|hips)$/.test(p))),
      out = [];
    body[0].who = hips.who;
    move(body, 0, -lowest(body), 0);
    let layers = 0;
    (Array.isArray(list) ? list : [list]).forEach((q, i) => {
      if (!q || typeof q != "object") return;
      const { on: where, size, up, ahead, side, looser, n: name, ...more } = q,
        n = split(() => shapes([more.of ? { ...more, group: name || "Clothes" } : { ...more, n: name }])).filter((o) => o.type != "fx" && !isScat(o) && !o.limb && !o.land && usable(o)),
        place = where == null ? null : find(on, where, "place for clothes");
      if (!n.length) return wrong.push(`"wear" number ${i + 1} has no shapes that can be worn.`);
      if (place === undefined) return;
      for (const o of n) {
        ways.delete(o);
        Object.assign(o, { p: v3(o.p, -200, 200, 0), s: v3(o.s, 1e-5, 50, 1) });
        for (const r of ["rx", "ry", "rz"]) o[r] = num(o[r], -360, 360, 0);
        delete o.g;
      }
      if (n.reduce((s, o) => s + trisIn(o), 0) > MAX_WORN) return wrong.push(`"wear" number ${i + 1} has more than ${MAX_WORN} triangles.`);
      // without a place it stays where it is, as on a grown-up
      if (!place)
        for (const o of n) {
          o.p = o.p.map((v) => v * k);
          o.s = o.s.map((v) => v * k);
        }
      const wide = /^(top|low|all)$/.test(place);
      const label = tieOn(n, hips, body, place, i + 1, wide ? Math.min(3, layers) : 0, {
        size: num(size, 0.2, 5, 1),
        up: num(up, -5, 5, 0),
        ahead: num(ahead, -5, 5, 0),
        side: num(side, -5, 5, 0),
      });
      layers += wide;
      for (const o of n) {
        o.worn.n = name || label;
        if (looser) o.worn.out = num(looser, 0, 2, 0);
        o.p = [...hips.p];
      }
      out.push(...n);
    });
    return out;
  }
  function group(o) {
    const mine = ++g,
      a = shapes(Array.isArray(o.of) ? o.of : []),
      // the joints of a person belong to the group of that person
      bodies = new Set(a.filter((q) => q.limb).map((q) => q.g));
    for (const q of a) if (!bodies.has(q.g)) Object.assign(q, { g: mine, gn: String(o.group) });
    return place(a, o);
  }
  // the same as toEnd() for steps with colors
  function colorsToEnd(o, steps) {
    const i = steps.findIndex((q) => q.sec > until);
    if (!o.again || i < 1) return steps;
    return [...steps.slice(0, i), colorAt(steps[i - 1], steps[i], until)];
  }
  // the colors at second s, between the steps A and B
  function colorAt(A, B, s, how) {
    const t = ease(how, (s - A.sec) / (B.sec - A.sec)),
      color = (k) => toHex(mix3(hex(A.mat[k]), hex(B.mat[k]), t));
    return { sec: s, mat: { ...B.mat, a: color("a"), b: color("b"), glow: cl(A.mat.glow + (B.mat.glow - A.mat.glow) * t, 0, 1) } };
  }
  // colors go straight from one step to the next, so those that do not have more steps
  const colorsBetween = (a) =>
    a.flatMap((q, i) => {
      const b = a[i + 1];
      return b?.how && b.sec > q.sec ? [q, ...between([q, b], () => 1).slice(1, -1).map((s) => colorAt(q, b, s, b.how))] : [q];
    });
  // A lamp, or the lamps in a group, that blink as o.blink says
  function blink(a, o) {
    const k = find(BLINKS, o.blink, "way to blink");
    if (!k) return a;
    if (making.length) return wrong.push(`What is inside the part "${making[0].n}" cannot blink. Put "blink" beside "add" instead.`), a;
    if (!a.some((q) => q.light > 0 || q.mat?.glow > 0 || q.mats?.some((m) => m.glow > 0))) wrong.push('What has "blink" needs "light" or a material with "glow", or there is nothing to see.');
    for (const q of a) q.blink = { k, fast: o.fast };
    blinking.push(...a);
    return a;
  }
  // One of o for each place in its row and its ring. A row can also go in two or three directions
  function copies(o) {
    if (!o || typeof o != "object" || (o.row == null && o.ring == null)) return [o];
    const { row, ring, ...one } = o,
      c = v3(o.p, -200, 200, 0),
      steps = Array.isArray(row?.step?.[0]) ? row.step : [row?.step],
      nums = [row?.num].flat(),
      whole = (n) => Number.isInteger(n) && n > 0;
    if (row != null && !(nums.length <= 3 && nums.length == steps.length && nums.every(whole) && steps.every((q) => [0, 1, 2].every((i) => Number.isFinite(q?.[i])))))
      return wrong.push('"row" needs "num" and "step", such as { "num": 5, "step": [1, 0, 0] }, or { "num": [5, 3], "step": [[1, 0, 0], [0, 1, 0]] }.'), [one];
    if (ring != null && !(whole(ring.num) && Number.isFinite(ring.r))) return wrong.push('"ring" needs "num" and "r", such as { "num": 8, "r": 2 }.'), [one];
    const many = (row != null ? nums.reduce((a, b) => a * b) : 1) * (ring?.num ?? 1);
    if (many > MAX_SHAPES) return wrong.push(`${many} in "row" and "ring" are too many. There is room for ${MAX_SHAPES} shapes. Use "scat" for many copies.`), [one];
    let at = [[0, 0, 0]];
    if (row != null) nums.forEach((n, k) => (at = Array.from({ length: n }, (_, i) => at.map((p) => p.map((v, j) => v + steps[k][j] * i))).flat()));
    return at.flatMap((d) =>
      Array.from({ length: ring?.num ?? 1 }, (_, i) => {
        const a = ring ? (i * 360) / ring.num : 0,
          R = rotOf({ ry: a, rx: 0, rz: 0 }),
          turns = ring && ring.turn !== false,
          out = ring ? turn3(R, [0, 0, -ring.r]) : [0, 0, 0],
          // the movement turns with it too
          put = (p) => ((q) => c.map((v, k) => v + d[k] + out[k] + q[k]))(turns ? turn3(R, p.map((v, k) => v - c[k])) : p.map((v, k) => v - c[k])),
          was = num(o.ry, -360, 360, 0),
          more = turns ? ((((was + a + 180) % 360) + 360) % 360) - 180 - was : 0,
          q = copy(one);
        q.p = put(c);
        if (more) q.ry = was + more;
        let p = c;
        if (Array.isArray(q.move))
          for (const s of q.move) {
            if (s?.p) s.p = put((p = p.map((v, k) => num(s.p[k], -200, 200, v))));
            if (more && Number.isFinite(s?.ry)) s.ry += more;
          }
        return q;
      }),
    );
  }
  // what o is called in a message
  const whoIs = (o) => `"${o.n || o.group || o.add || o.type}"`;
  // Takes "framed" and "away" out of o, one of those in a list, and tells if they cannot be used. `top` is for the list of
  // the whole scene, since the others have places of their own
  function framedIn(o, top) {
    if (!o || typeof o != "object" || (o.framed == null && o.away == null)) return o;
    const { framed, away, ...more } = o,
      who = whoIs(o),
      plain = (t) => (wrong.push(t), more);
    if (framed == null) return plain(`"away" does nothing without "framed", in ${who}.`);
    if (!top) return plain(`${who} cannot have "framed", since it is inside something else. Give it to what is in "o" of the scene.`);
    if (!Array.isArray(framed) || framed.length != 2 || !framed.every((v) => v >= -1 && v <= 2)) return plain(`"framed" in ${who} needs two numbers, such as [0.6, 0.5]. [0, 0] is the top left corner of the picture, and [1, 1] the bottom right.`);
    if (away != null && !(away > 0 && away <= 400)) return plain(`"away" in ${who} is how many meters it is from the camera, more than 0 and up to 400.`);
    if (o.row != null || o.ring != null) return plain(`${who} cannot have "framed" beside "row" or "ring". Put it in a "group", and give "framed" to the group.`);
    if (o.on != null) return plain(`${who} cannot have both "framed" and "on".`);
    if (o.to != null && o.move != null) return plain(`${who} cannot have "framed" and "to" when it moves. Turn it with "rx" and "ry".`);
    if (o.p != null) wrong.push(`"p" does nothing beside "framed", in ${who}.`);
    delete more.p;
    return { ...more, framed, away };
  }
  // The shapes in the list a. What has `on` is put on the others in the same list
  function shapes(a, top) {
    const all = a
      .map((o) => framedIn(o, top))
      .flatMap(copies)
      .filter((o) => o && typeof o == "object")
      .map((o) => {
        const { on, framed, away, ...more } = o,
          stands = typeof on == "string",
          // it can only point at something when its place is known
          to = framed && o.add == null && o.group == null ? more.to : null;
        if (to != null) delete more.to;
        const e = { o, on: stands ? on : null, framed, away, to, a: partsOfOne(stands || framed ? more : o) };
        for (const n of new Set([o.add, o.group, o.n])) if (typeof n == "string") named.push({ n: n.toLowerCase(), a: e.a, as: n });
        return e;
      });
    for (const e of all) inPicture(e, all);
    for (const e of all) stand(e, all);
    for (const e of all) keepOff(e, all);
    return all.flatMap((e) => e.a);
  }
  // as in the finished scene, but without colors, which could have pictures that must load
  const bare = (a) => a.map((o, i) => cleanShape({ ...o, mat: {}, mats: null, light: 0 }, i)),
    boxOf = (a) => {
      const b = bare(a.filter((o) => usable(o) && !isScat(o))).map((o) => (o.type == "fx" ? roomOf(o) : bnds([o])));
      return [0, 1].map((k) => [0, 1, 2].map((i) => Math[k ? "max" : "min"](...b.map((q) => q[k][i]))));
    };
  // Puts e, one of those in `all`, on what e.on is the name of
  function stand(e, all) {
    if (e.on == null || !e.a.length) return;
    const { o, on } = e,
      here = new Set(all.filter((q) => q != e).flatMap((q) => q.a)),
      // several can have the same name, and then it is the one below
      under = [...new Set(named.filter((q) => q.n == on.toLowerCase()).flatMap((q) => q.a))].filter((q) => here.has(q) && q.type != "fx" && !isScat(q) && !q.worn && usable(q)),
      who = whoIs(o);
    e.on = null;
    if (!under.length) return wrong.push(`There is nothing called "${on}" beside ${who} that it can be on. Give one a name with "n", in the same list.`);
    // those below may stand on something too
    e.busy = true;
    for (const q of all.filter((q) => q.a.some((s) => under.includes(s)))) {
      if (q.busy) return wrong.push(`${who} and "${on}" cannot both be on each other.`);
      inPicture(q, all);
      stand(q, all);
    }
    e.busy = false;
    if (isScat(e.a[0])) {
      for (const q of under) q.id ??= "on " + ++stood;
      e.a[0].scat = { ...e.a[0].scat, on: under.map((q) => q.id) };
      return;
    }
    const box = boxOf(under),
      free = !Array.isArray(o.p),
      p = v3(o.p, -200, 200, 0),
      [x, z] = free ? [0, 2].map((i) => (box[0][i] + box[1][i]) / 2) : [p[0], p[2]],
      far = downIn(comp({ w: W0({ floor: "none" }), o: bare(under) }, true), [x, box[1][1] + 1, z]);
    if (far == null) wrong.push(`${who} is not above "${on}", which goes from x ${no(box[0][0])} to ${no(box[1][0])} and from z ${no(box[0][2])} to ${no(box[1][2])}.`);
    // what is ready has its underside at p, and the lowest point of anything else is where it stands
    const top = box[1][1] + 1 - (far ?? 1),
      by = [free ? x : 0, o.add != null && !ownOf(o) ? top : top + p[1] - boxOf(e.a)[0][1], free ? z : 0];
    shift(e.a, by);
  }
  // The copies of scatter e stay away from what has the names in "not"
  function keepOff(e, all) {
    const { not } = e.o;
    if (not == null || !e.a.length) return;
    if (!isScat(e.a[0])) return wrong.push(`"not" in ${whoIs(e.o)} does nothing. It is for a "scat", and keeps its copies off something.`);
    const here = new Set(all.filter((q) => q != e).flatMap((q) => q.a)),
      ids = [];
    for (const n of [not].flat().map(String)) {
      const a = named.filter((q) => q.n == n.toLowerCase()).flatMap((q) => q.a).filter((q) => here.has(q) && q.type != "fx" && !isScat(q) && !q.worn && usable(q));
      if (!a.length) wrong.push(`There is nothing solid called "${n}" beside ${whoIs(e.o)} that its copies can stay off. Give something a name with "n", in the same list.`);
      if (a.some((q) => ways.has(q))) wrong.push(`"${n}" moves, so copies cannot stay off it.`);
      for (const q of a) ids.push((q.id ??= "on " + ++stood));
    }
    e.a[0].scat = { ...e.a[0].scat, not: [...new Set(ids)] };
  }
  // The path in o.along, which is measured from p, becomes the area around it with the path across that
  function alongIn(o) {
    const { along, wide, ...more } = o,
      good = Array.isArray(along) && along.length > 1 && along.length <= MAX_PATH && along.every((p) => p?.length == 3 && p.every(Number.isFinite));
    if (o.type != "scat") return wrong.push(`"${along != null ? "along" : "wide"}" in ${whoIs(o)} does nothing. It is for a "scat".`), more;
    if (!good) return wrong.push(`"along" needs 2 to ${MAX_PATH} points, such as [[0, 0, 0], [5, 0, 30]], and "wide" is how wide the path is.`), more;
    if (wide != null && !(wide >= 0 && wide <= 200)) wrong.push('"wide" is how many meters the path is from side to side, 0 to 200.');
    if (o.s != null) wrong.push('"s" does nothing beside "along". Use "wide".');
    const w = num(wide, 0, 200, 2),
      ends = [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => f(...along.map((p) => p[k])))),
      mid = ends[0].map((v, k) => (v + ends[1][k]) / 2),
      s = ends[0].map((v, k) => (ends[1][k] - v) / 2 + (k == 1 ? 0.1 : Math.max(w / 2, 0.1)));
    const c = turn3(rotOf({ ry: num(o.ry, -360, 360, 0), rx: 0, rz: 0 }), mid);
    return { ...more, p: v3(o.p, -200, 200, 0).map((v, k) => v + c[k]), s, scat: { ...o.scat, along: along.map((p) => p.map((v, k) => (v - mid[k]) / s[k])), wide: w } };
  }
  // moves the shapes in a, and all of their movement
  function shift(a, by) {
    const moved = (q) => q.map((v, i) => v + by[i]);
    for (const q of a) {
      const way = ways.get(q);
      if (way) ways.set(q, { ...way, at: (s) => (({ p, R }) => ({ p: moved(p), R }))(way.at(s)) });
      q.p = moved(v3(q.p, -200, 200, 0));
      if (aims.has(q) && !way) aim(q, aims.get(q));
    }
  }
  // Puts e, one of those in `all`, where e.framed says in the picture, with its middle e.away meters from the camera
  let eye, // the camera at second 0, when something needs it
    aiming = false;
  function inPicture(e, all) {
    if (!e.framed || !e.a.length) return;
    const who = whoIs(e.o);
    if (aiming) {
      e.framed = null;
      return wrong.push(`The camera looks at ${who}, so its place cannot come from the picture. Give it "p" instead of "framed".`);
    }
    if (eye === undefined) {
      aiming = true;
      eye = firstCam(all);
      aiming = false;
      if (!eye) wrong.push('"framed" needs to know where the camera is. Give the scene a "cam".');
    }
    const at = e.framed;
    e.framed = null;
    if (!at || !eye) return;
    const c = eyeOf(eye),
      d = ray(c, at[0] * 2 - 1, 1 - at[1] * 2),
      place = c.e.map((v, i) => v + d[i] * (e.away ?? eye.dist)),
      box = boxOf(atSecond(e.a, 0)),
      // a scatter has no box
      mid = box.flat().every(Number.isFinite) ? midB(box) : v3(e.a[0].p, -200, 200, 0);
    if (place.some((v) => Math.abs(v) > 200)) wrong.push(`${who} is more than 200 meters from the middle of the scene. Use a smaller "away".`);
    shift(e.a, place.map((v, i) => v - mid[i]));
    if (e.to != null) aim(e.a[0], e.to);
  }
  // The camera at second 0, or nothing if the scene has none. What it looks at gets its place first
  function firstCam(all) {
    const step = S.way && inTime(S.way, "film")[0],
      keys = S.film?.cam;
    if (!step && secsOf(keys).length) return cleanCam(eyesAt(Object.fromEntries(Object.entries(keys).map(([s, c]) => [s, cleanCam(c)])), [0], cleanCam(S.cam))[0]);
    if (!step && !S.cam) return null;
    const c = { ...S.cam, ...step };
    if (step && step.look == null && (step.t || step.dist != null)) delete c.look;
    if (c.look == null) return cleanCam(c);
    const names = [c.look].flat().map((n) => String(n).toLowerCase()),
      there = new Set(named.filter((q) => names.includes(q.n)).flatMap((q) => q.a));
    for (const q of all.filter((q) => q.a.some((o) => there.has(o)))) {
      inPicture(q, all);
      stand(q, all);
    }
    return cleanCam(lookAt(c, 0, all.flatMap((q) => q.a)));
  }
  // points at a place, with the side that suits it
  function aim(o, to) {
    const d = v3(to, -200, 200, 0).map((v, i) => v - v3(o.p, -200, 200, 0)[i]);
    if (!Array.isArray(to) || Math.hypot(...d) < 1e-6) return wrong.push('"to" needs a place such as [0, 1, 0], and not the one where the shape is.');
    Object.assign(o, aimAngles(d, FX[o.fx?.k]?.aim || o.panel || "bottom"));
    aims.set(o, to);
  }
  // the shapes that o in a list becomes
  function partsOfOne(o) {
    // a saved one is an object already
    if (typeof o.blink == "string") {
      const { blink: k, ...more } = o;
      return blink(split(() => shapes([more])), { blink: k, fast: o.fast });
    }
    // it lies on all the parts of a group or something ready
    if (o.cover != null) {
      const { cover, lay, ...more } = o,
        k = find(COVERS, cover, "cover"),
        a = split(() => partsOfOne(more));
      if (k) for (const q of a) if (q.type != "fx") q.mat = { ...q.mat, cover: k, lay };
      return a;
    }
    if (o.again && !Array.isArray(o.move)) wrong.push('"again" repeats the steps in "move", and there are none.');
    if (Array.isArray(o.move) && (o.add != null || o.group != null) && o.move.some((q) => q?.a || q?.b || q?.glow != null))
      wrong.push('Only a shape or a model of its own can change color in "move", and not a group or something ready.');
    if (o.add != null || o.group != null) unused(o);
    if (o.add != null) return ready(o);
    if (o.group != null) return group(o);
    const own = o.type == "model";
    if (own) o.type = "mesh";
    known(o, "type", TY, "type");
    for (const k of own ? ["colors"] : ["colors", "size"]) if (o[k] != null) wrong.push(`"${k}" does nothing beside "type": "${o.type}". Use "${k == "size" ? "s" : "mat"}".`);
    if (o.type == null) wrong.push('A shape needs "type" or "add".');
    if (o.along != null || (o.wide != null && !(own && o.truss != null))) o = alongIn(o);
    if ([o.scat?.not].flat().some((n) => typeof n == "string" && !/^on \d+$/.test(n))) wrong.push('Write "not" beside "scat", and not inside it.');
    if (Number.isFinite(o.s)) o.s = [o.s, o.s, o.s];
    if (typeof o.fx == "string") {
      const k = find(FX, o.fx, "effect");
      if (!k) return [];
      o = { ...fxObj(k), id: o.id, ...o, fx: fx0(k) };
    }
    if (o.mat != null) {
      o.mat = material(using(o.mat, mats, "material"));
    }
    colors(o, ["lc"]);
    if (o.spot?.through != null) o.spot = { ...o.spot, through: find(THROUGH, o.spot.through, "thing for light to go through") };
    if (o.panel != null) {
      o.panel = find(SIDES, o.panel, "side for a flat lamp");
      if (o.spot != null) wrong.push('A lamp cannot have both "panel" and "spot". Only "panel" is used.');
    }
    if (o.to != null) {
      aim(o, o.to);
      delete o.to;
    }
    room(o, o.n || o.type);
    for (const k of ["scat", "melt"]) if (Array.isArray(o[k]?.of)) o[k].of = split(() => shapes(o[k].of));
    let way;
    if (own) {
      const [q] = model(o);
      if (!q) return [];
      [o, way] = [q, o];
    } else if ((way = wayOf(o))) {
      ways.set(o, way);
      way = { ...o };
      delete o.move;
    }
    if (way?.move && o.type != "fx") {
      let m = cleanMat(o.mat || {});
      const steps = stepsOf(way).map((q) => {
        colors(q, ["a", "b"]);
        return { sec: q.sec, how: q.how, mat: (m = { ...m, a: hx6(q.a, m.a), b: hx6(q.b, m.b), glow: num(q.glow, 0, 1, m.glow) }) };
      });
      if (way.move.some((q) => q?.a || q?.b || q?.glow != null)) hues.set(o, colorsToEnd(way, colorsBetween([{ sec: 0, mat: cleanMat(o.mat || {}) }, ...steps])));
    }
    return [o];
  }
  // One can build on those before it, and takes the place of a ready one with the same name
  for (const [n, q] of Object.entries(Object(S.mats))) {
    const own = using(q, mats, "material");
    mats[Object.keys(mats).find((k) => k.toLowerCase() == n.toLowerCase()) ?? n] = own;
  }
  delete S.mats; // each shape gets all of its material
  S.w = using(S.w, WORLDS, "world");
  // the light of a ready look, where the file says nothing else
  if (out?.use != null) {
    known(out, "use", STYLES, "look");
    S.w = { ...(Object.hasOwn(STYLES, out.use) ? STYLES[out.use].w : {}), ...S.w };
  }
  known(S.w, "sky", SKIES, "sky");
  known(S.w, "floor", FL, "floor");
  colors(S.w, ["fa", "fb", "pcol", "top", "mid", "low", "sunc"]);
  // also those that are not used, so their mistakes are told
  for (const q of own.values()) makePart(q);
  delete S.parts;
  S.o = shapes(S.o, true);
  if (S.o.length > MAX_SHAPES) wrong.push(`The scene has ${S.o.length} shapes, and there is room for ${MAX_SHAPES}. Ready objects are many shapes each. What is used many times can be in "parts", where each copy is one shape. Use "scat" for many copies without order.`);
  moments(S);
  await Promise.all(drawn);
  for (const [q, mat] of dyed) q.mat = cleanMat(mat);
  for (const q of own.values()) if (q.id) OWN[q.id].of = around(cleanPart(q.made), q.mid);
  const told = [...new Set(wrong)],
    // what each shape is called by whoever wrote the file, for troubles(). The outermost group comes last
    calls = new Map(named.flatMap((q) => q.a.map((o) => [o, q.as])));
  told.names = S.o.filter(usable).map((o) => calls.get(o));
  return told;

  // what cam() gives for camera c, in a picture as wide as the scene asks for
  function eyeOf(c) {
    const [w, h] = cleanOut(out || OUT).size.split("x");
    return cam(c, w / h);
  }
  // the shapes in a where they are at second s. Clothes are where the person is
  function atSecond(a, s) {
    return a.filter((o) => !o.worn).map((o) => (({ p, R }) => ({ ...o, p, ...anglesOf(R) }))((ways.get(o) || still({ ...o, p: v3(o.p, -200, 200, 0) })).at(s)));
  }
  // The camera c with the place and distance where what has the names in c.look fills as much of the picture as c.fill, at
  // second s. `all` is the shapes in the scene
  function lookAt(c, s, all = S.o) {
    const names = (Array.isArray(c.look) ? c.look : [c.look]).map(String),
      a = names.flatMap((n) => {
        const q = named.filter((q) => q.n == n.toLowerCase()).flatMap((q) => q.a.filter((o) => all.includes(o) && usable(o)));
        if (!q.length) wrong.push(`There is nothing called "${n}" for the camera to look at. Give something a name with "n".`);
        return q;
      }),
      there = bare(atSecond([...new Set(a)], s));
    if (!there.length) return c;
    const points = there.flatMap((o) => (isScat(o) ? worldLines(o) : wpts(o, o.type == "fx" ? LN.box : made(o)?.far || lines(o)))).flat(2),
      e = eyeOf({ ...cleanCam(c), t: [0, 0, 0] }),
      [[x, y, z, dist]] = askRust("film_frame", [F64], [points, [...e.R, ...e.U, ...e.f, e.h, e.v]], num(c.fill, 0.05, 1, 0.7));
    return { ...c, t: [x, y, z], dist };
  }
  // Makes an animation of all that moves, see film.js. S.way is the camera as it was written, see newFilm()
  function moments(S) {
    if (S.cam?.look != null) S.cam = { ...lookAt(S.cam, 0), look: S.cam.look, fill: S.cam.fill };
    const had = S.film,
      moving = S.o.filter((o) => ways.has(o) || hues.has(o));
    if (ways.size && [...ways.keys()].some((o) => !S.o.includes(o))) wrong.push('What is inside "parts", copied with "scat" or melted together cannot move.');
    if (!had && !S.way && !moving.length && !(S.long > 0) && !blinking.length && !S.o.some((o) => o.act) && !allIn(S.o).some(rolls)) return;
    const keys = had?.cam && typeof had.cam == "object" ? had.cam : {};
    if (S.way?.length) {
      let was = { ...S.cam };
      let film = inTime(S.way, "film").map((q) => {
        // a place or a distance of its own ends what it looked at before
        if (q.look == null && (q.t || q.dist != null)) delete was.look;
        was = { ...was, ...q };
        if (was.look != null) was = lookAt(was, q.sec);
        return { ...cleanCam(was), sec: q.sec, how: q.how };
      });
      film = film.filter((c, i) => !i || c.sec - film[i - 1].sec >= SAME_TIME);
      if (film.length) S.cam ||= cleanCam(film[0]);
      for (const k in keys) delete keys[k];
      // the camera also takes the shortest way around
      for (const s of between(film, (a, b) => Math.abs(b.yaw - a.yaw) / 90)) {
        const i = film.findLastIndex((c) => c.sec <= s),
          [a, b] = [film[i], film[i + 1]],
          t = b ? ease(b.how, (s - a.sec) / (b.sec - a.sec)) : 0,
          mid = (p, q) => p + (q - p) * t,
          c = !t ? a : { ...a, ...Object.fromEntries(["yaw", "pitch", "dist", "fov", "lens"].map((k) => [k, mid(a[k], b[k])])), focus: a.focus || b.focus ? mid(a.focus || a.dist, b.focus || b.dist) : 0, t: a.t.map((v, k) => mid(v, b.t[k])) };
        keys[secOf(s)] = cleanCam(c);
      }
    }
    // those that are almost at the same second are one
    const apart = (a, least) => [...new Set(a)].sort((p, q) => p - q).reduce((a, s) => (a.length && s - a.at(-1) < least ? a : [...a, s]), []),
      enough = (a) => {
        if (a.length > MAX_KEYS) wrong.push(`Something moves in ${a.length} steps, and there is room for ${MAX_KEYS}. Use fewer steps, and turn things fewer times around.`);
        return a.slice(0, MAX_KEYS).map(secOf);
      },
      ends = [...secsOf(keys), ...moving.flatMap((o) => [...(ways.get(o)?.secs || []), ...(hues.get(o) || []).map((q) => q.sec)])];
    S.film = { long: Math.max(num(S.long, 0, MAX_LONG, 0), had?.long || 0, ...ends) || 4, cam: keys };
    delete S.way;
    delete S.long;
    // pieces of a group move as one, so they need their places at the same seconds
    const together = Object.groupBy(moving.filter((o) => ways.has(o)), (o) => (o.g ? "g" + o.g : "o" + S.o.indexOf(o)));
    for (const a of Object.values(together)) {
      const stops = enough(apart([0, ...a.flatMap((o) => ways.get(o).secs)], a.some((o) => ways.get(o).fine) ? FINE_TIME / 2 : SAME_TIME));
      for (const o of a[0].g ? S.o.filter((o) => o.g == a[0].g && !o.worn) : a) {
        const way = ways.get(o) || still({ ...o, p: [...o.p] }),
          at = (s) => {
            const { p, R } = way.at(s);
            return { p, ...anglesOf(R) };
          };
        o.at = Object.fromEntries(stops.map((s) => [s, { ...at(s), twist: o.twist || 0, curve: o.curve || 0 }]));
        Object.assign(o, at(0));
      }
    }
    for (const [o, a] of hues) if (S.o.includes(o)) o.hue = Object.fromEntries(a.map((q) => [secOf(q.sec), hueOf(q)]));
  }
}
// What looks like a mistake in the scene S, though it can be meant: things that float, sit inside each other, are under the
// floor or never in the picture. `names` has what each shape is called, as easy() gives them
function troubles(names = []) {
  const solid = S.o.filter((o) => o.type != "fx" && !isScat(o) && !isRope(o) && !o.off && drawn(o)),
    things = units(solid),
    // what draws a person has the id of one of the pieces, and no group
    number = new Map(things.flatMap((n, i) => n.map((o) => [o.id, i]))),
    there = (o) => (isPart(o) ? partShapes(o).filter((q) => q.type != "fx") : [o]),
    K = comp({ ...S, o: solid.flatMap(there) }, false),
    out = [],
    many = new Map(), // how many times something like it has been said
    at = (n) => midB(bnds(n)).map((v) => +v.toFixed(1)).join(", "),
    name = (n) => `"${names[S.o.indexOf(n[0])] || n[0].gn || n[0].n || nameOf(n[0])}"`,
    say = (i, what, t = what) => {
      const k = name(things[i]) + what,
        n = (many.get(k) || 0) + 1;
      many.set(k, n);
      // a row of them is told once
      if (n < 4) out.push(`${name(things[i])} at [${at(things[i])}] ${t}`);
      else if (n == 4) out.push(() => `${many.get(k) - 3} more called ${name(things[i])} have the same fault.`);
    },
    pointsOf = (o) => wpts(o, made(o)?.far || (o.type == "mesh" ? lines(o) : LN[o.type] || LN.box)).flat(),
    // what moves is where it should be at some time, and that is not known here
    moves = (n) => n.some((o) => (o.at && Object.keys(o.at).length > 1) || o.act);
  if (!things.length) return out;
  // the places of each thing that are farthest out along each axis
  const ends = things.flatMap((n, i) =>
      n.filter((o) => !o.worn).flatMap(there).flatMap((o) => {
        const p = pointsOf(o);
        return [0, 1, 2].flatMap((k) => [p.reduce((a, b) => (b[k] < a[k] ? b : a)), p.reduce((a, b) => (b[k] > a[k] ? b : a))].map((q) => [i, k, ...q]));
      }),
    ),
    found = onPage(() => askIn(RS, "check", [F64], [Uint32Array.from(K.o, (o) => number.get(o.id)), ends.flat()], [sceneOf(K), things.length]))[0],
    floats = new Map(); // what touches each other floats together
  things.forEach((n, i) => {
    const [first, stands, gap, over, inside, of] = found.subarray(i * 6, i * 6 + 6),
      [lo, hi] = bnds(n);
    if (moves(n)) return;
    if (hi[1] < 0 && !["none", "clear", "water"].includes(S.w.floor)) return say(i, "is under the floor.");
    // a window or a picture can be half of its thickness in the wall
    if (inside > 0.8 && !moves(things[of])) say(i, "in", `is ${inside > 0.98 ? "completely" : Math.round(inside * 100) + " %"} inside ${name(things[of])} at [${at(things[of])}].`);
    if (stands || S.w.floor == "none" || n.every((o) => o.unseen) || ["Cloud", "Floating shapes"].includes(n[0].gn)) return;
    const was = floats.get(first);
    floats.set(first, { all: [...(was?.all || []), i], ...(!was || lo[1] < was.low ? { low: lo[1], i, gap, over } : { low: was.low, i: was.i, gap: was.gap, over: was.over }) });
  });
  for (const { all, i, gap, over } of floats.values())
    if (!all.some((k) => moves(things[k])))
      say(i, "up", `floats ${no(gap)} above ${over < 0 ? "the floor" : name(things[over])}${all.length > 1 ? `, together with ${all.length - 1} other things that it touches` : ""}.`);
  // where the camera is during the video, or the only one
  const long = filmLong(),
    secs = long ? Array.from({ length: 25 }, (_, i) => (long * i) / 24) : [0],
    [w, h] = wh(),
    eyes = eyesAt(S.film?.cam, secs, S.cam).map((c) => cam(c, w / h)),
    seen = new Set();
  secs.forEach((s, k) => {
    const now = long ? shapesAt(S.o, s) : S.o;
    things.forEach((n, i) => {
      if (seen.has(i)) return;
      const p = n.flatMap((o) => wpts(now[S.o.indexOf(o)], LN.box).flat()).map((p) => proj(eyes[k], p)),
        there = p.filter(Boolean);
      // it is not there if all of it is behind the camera, or on the same side of the picture
      if (there.length && ![0, 1].some((j) => there.every((q) => q[j] < -1) || there.every((q) => q[j] > 1))) seen.add(i);
    });
  });
  things.forEach((n, i) => seen.has(i) || say(i, long ? "is never in the picture." : "is outside the picture."));
  return out.map((t) => (typeof t == "string" ? t : t()));
}
// points in one outline of a model, and outlines in a hull
const MAX_OUTLINE = 200;
// parts in a truss
const MAX_TRUSS = 200;
// steps that are closer than this, in seconds, are the same one
const SAME_TIME = 0.1;
// and a step that bounces or the like is split in parts as long as this, but not in more than MOST_PARTS
const FINE_TIME = 1 / 24,
  MOST_PARTS = 48;
// the seconds of the steps a, with more between two where parts(one, next) is more than 1, or where the next has a `how`
const between = (a, parts) =>
  a.flatMap((q, i) => {
    const b = a[i + 1],
      far = b ? b.sec - q.sec : 0;
    if (b?.how) {
      const many = Math.ceil(parts(q, b)),
        n = Math.max(1, Math.min(Math.floor(far / FINE_TIME), b.how == "straight" ? many : Math.max(MOST_PARTS, many * 3))),
        secs = Array.from({ length: n }, (_, j) => q.sec + (far * j) / n);
      // the first and the last part of a movement are soft, see film.rs, so they are short here
      return b.how == "straight" && far > 4 * FINE_TIME ? [...secs, q.sec + FINE_TIME, b.sec - FINE_TIME].sort((p, q) => p - q) : secs;
    }
    const // no closer than two steps can be
      n = b ? Math.max(1, Math.min(Math.ceil(parts(q, b)), Math.floor((b.sec - q.sec) / SAME_TIME / 1.01))) : 1;
    return Array.from({ length: n }, (_, j) => (j ? q.sec + ((b.sec - q.sec) * j) / n : q.sec));
  });
// A picture of an SVG drawing, size pixels wide and high, as a data: address. It is shown as a picture, so nothing in it
// can run or fetch anything. Without the color `back` it stays clear where nothing is drawn
async function drawSVG(text, size, back) {
  const D = new DOMParser().parseFromString(String(text).replace(/<svg(?![^>]*\sxmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"'), "image/svg+xml"),
    q = D.documentElement,
    bad = D.querySelector("parsererror");
  if (bad || q.localName != "svg") throw Error("An SVG picture cannot be read: " + (bad ? bad.textContent.replace(/\s+/g, " ").slice(0, 160) : "it does not start with <svg>."));
  const [w, h] = ["width", "height"].map((k) => parseFloat(q.getAttribute(k)) || size);
  if (!q.hasAttribute("viewBox")) q.setAttribute("viewBox", `0 0 ${w} ${h}`);
  q.setAttribute("width", size);
  q.setAttribute("height", size);
  const i = new Image(),
    c = el("canvas", { width: size, height: size }),
    x = c.getContext("2d");
  try {
    i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(q));
    await i.decode();
    if (back) {
      x.fillStyle = back;
      x.fillRect(0, 0, size, size);
    }
    x.drawImage(i, 0, 0, size, size);
    return back ? c.toDataURL("image/jpeg", 0.9) : c.toDataURL("image/webp", 0.9);
  } catch {
    throw Error("An SVG picture cannot be drawn. Use only shapes, paths, gradients and text in it.");
  }
}
