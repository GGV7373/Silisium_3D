"use strict";
// ---------- changing a person ----------
// the hips of the only person in n, or undefined
function personIn(n) {
  const a = n.filter((o) => o.who && o.limb && !o.limb.up);
  return a.length == 1 ? a[0] : undefined;
}
const limbsOf = (hips) => S.o.filter((o) => o.limb && o.g == hips.g),
  // the height of the lowest point of the pieces a
  lowest = (a) =>
    Math.min(
      ...a.map((o) => {
        const q = [3, 4, 5].map((k) => rotOf(o)[k] * o.s[k - 3]);
        return o.p[1] - (o.type == "box" ? q.reduce((s, v) => s + Math.abs(v), 0) : Math.hypot(...q));
      }),
    );
// Changes how a person looks. The pose, the places in videos and surfaces of its own stay
function changePerson(hips, change) {
  const old = limbsOf(hips),
    by = byPiece(old),
    was = { ...hips.who },
    A = bodyOf(was),
    w = { ...was, ...change },
    B = bodyOf(w),
    f = sizeOf(hips, A),
    matA = new Map(A.map((q) => [q.k, JSON.stringify(q.mat)])),
    // the same pose, with the feet at the same height
    again = (get) => {
      const pose = poseOf(A, f, get),
        a = piecesOf(B, pose),
        up = lowest(old.map((o) => ({ ...o, ...get(o.limb.k) }))) - lowest(a);
      for (const o of a) o.p[1] += up;
      return a;
    },
    now = again((k) => by.get(k)),
    times = [...new Set(old.flatMap((o) => Object.keys(o.at || {})))],
    later = times.map((i) => again((k) => by.has(k) && { ...stance(by.get(k)), ...by.get(k).at?.[i] })),
    { g, gn, l, off, act } = hips;
  now.forEach((o, n) => {
    const q = by.get(o.limb.k);
    if (q && matA.get(o.limb.k) == JSON.stringify(o.mat)) o.mat = q.mat;
    Object.assign(o, { g, gn, l }, off && { off });
    for (const k of ["light", "lc", "reach", "unseen", "clear", "paint", "hue"]) if (q?.[k]) o[k] = q[k];
    if (times.length) o.at = Object.fromEntries(times.map((i, t) => [i, stance(later[t][n])]));
  });
  now[0].who = w;
  if (act) now[0].act = act;
  // the panel holds on to the shapes that are there, so they change in place
  const done = now.map((o) => {
    const q = by.get(o.limb.k);
    if (!q) return o;
    const { id } = q;
    for (const k in q) delete q[k];
    return Object.assign(q, o, { id });
  });
  S.o = S.o.filter((o) => o == hips || !old.includes(o));
  S.o.splice(S.o.indexOf(hips), 1, ...done);
  if (!cur()) sel = hips.id;
}
// moves the pieces of a person to a pose of body B
function standAs(hips, B, pose) {
  const by = byPiece(limbsOf(hips));
  for (const { limb, p, rx, ry, rz } of piecesOf(B, pose)) Object.assign(by.get(limb.k) || {}, { p, rx, ry, rz });
}
// Puts the joints in `rel` in another turn. With `floor` the lowest point stays at its height
function posePerson(hips, rel, floor) {
  const a = limbsOf(hips),
    by = byPiece(a),
    B = bodyOf(hips.who),
    pose = poseOf(B, sizeOf(hips, B), (k) => by.get(k)),
    y = lowest(a);
  standAs(hips, B, { ...pose, rel: floor ? rel : { ...pose.rel, ...rel } });
  if (floor) move(a, 0, y - lowest(a), 0);
}
// ---------- the rig: pulling hands, feet and joints in the picture ----------
let rigOn = true;
const jointAt = (o) => turn3(rotOf(o), o.limb.j.map((v, i) => v * o.s[i])).map((v, i) => o.p[i] + v),
  // where the dot for piece o is: on its joint, but the upper body and the head are pulled at the top
  dotAt = (o) => (/^(chest|head)$/.test(o.limb.k) ? turn3(rotOf(o), [0, o.s[1] * (o.limb.k == "head" ? 1.1 : 0.75), 0]).map((v, i) => o.p[i] + v) : jointAt(o));
// the person whose dots are shown, if any
function rigged() {
  if (!APP || !rigOn || !hasBody() || brush || turning || placing || busy || shown || multi) return;
  const g = cur()?.limb && cur().g,
    hips = g && S.o.find((o) => o.g == g && o.who);
  return hips && !pinned(hips) && BODY.pieces.every((k) => S.o.some((o) => o.g == g && o.limb?.k == k)) ? hips : undefined;
}
// Moves the dot of piece k to `to`, from where the pieces `was` were when the pulling began
function pull(hips, was, k, to) {
  const by = byPiece(was),
    B = bodyOf(hips.who),
    bend = Object.fromEntries(B.map((q) => [q.k, q.bend || ONE])),
    pose = poseOf(B, sizeOf(by.get("hips"), B), (n) => by.get(n)),
    J = (n) => jointAt(by.get(n)),
    turnOf = (n) => rotOf(by.get(n)),
    unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1)),
    plus = (a, d, x) => a.map((v, i) => v + d[i] * x),
    rel = (n, up, T) => (pose.rel[n] = mul3(flip3(mul3(up, bend[n])), T)),
    // an arm or a leg that reaches for p: the two long pieces turn, and the elbow or knee bends the way it did
    reach = (d, arm, p, start, up) => {
      const [a, b, c] = (arm ? ["arm.", "fore.", "hand."] : ["thigh.", "shin.", "foot."]).map((n) => n + d),
        [X, Y, Z] = [J(a), J(b), J(c)],
        [l1, l2] = [Math.hypot(...sub3(Y, X)), Math.hypot(...sub3(Z, Y))],
        v = sub3(p, start),
        far = cl(Math.hypot(...v), Math.abs(l1 - l2) + 0.05 * l1, (l1 + l2) * 0.999),
        dir = unit(v),
        old = unit(sub3(Z, X)),
        body = turnOf("hips"),
        front = turn3(body, [0, 0, arm ? 1 : -1]),
        side = sub3(sub3(Y, X), old.map((q) => q * dot3(sub3(Y, X), old))),
        // almost straight: elbows bend back and knees ahead
        mix = Math.hypot(...side) > 0.08 * l1 ? turn3(turnTo(old, dir), side) : front,
        pole = unit(sub3(mix, dir.map((q) => q * dot3(mix, dir)))),
        x = (l1 * l1 - l2 * l2 + far * far) / (2 * far),
        y = Math.sqrt(Math.max(l1 * l1 - x * x, 0)),
        E = plus(plus(start, dir, x), pole, y),
        W = plus(start, dir, far),
        Ta = mul3(turnTo(sub3(Y, X), sub3(E, start)), turnOf(a)),
        Tb = mul3(turnTo(sub3(Z, Y), sub3(W, E)), turnOf(b));
      rel(a, up, Ta);
      rel(b, Ta, Tb);
      // a foot stays flat
      if (!arm) rel(c, Tb, turnOf(c));
    },
    [n, d] = k.split(".");
  if (n == "hips") {
    // the feet stay where they are
    const move = sub3(to, dotAt(by.get("hips")));
    pose.p = pose.p.map((v, i) => v + move[i]);
    for (const d of ["l", "r"]) reach(d, false, J("foot." + d), plus(J("thigh." + d), move, 1), turnOf("hips"));
  } else if (n == "hand" || n == "foot") reach(d, n == "hand", to, J((n == "hand" ? "arm." : "thigh.") + d), turnOf(n == "hand" ? "chest" : "hips"));
  else {
    // the piece above an elbow or knee points there; the upper body and the head turn around their own joint
    const q = { fore: "arm." + d, shin: "thigh." + d }[n] || k,
      up = by.get(q).limb.up;
    rel(q, turnOf(up), mul3(turnTo(sub3(dotAt(by.get(k)), J(q)), sub3(to, J(q))), turnOf(q)));
  }
  standAs(hips, B, pose);
}
// the dots in pixels: { k, at }
function rigDots() {
  const hips = persp() && rigged(),
    g = hips && handles(hips.p);
  if (!g) return [];
  return limbsOf(hips)
    .filter((o) => /^(hips|chest|head|fore|hand|shin|foot)/.test(o.limb.k))
    .map((o) => ({ k: o.limb.k, p: dotAt(o), at: g.px(dotAt(o)) }))
    .filter((q) => q.at);
}
function dotUnder(e) {
  const r = ov.getBoundingClientRect(),
    far = (q) => Math.hypot(q.at[0] - e.clientX + r.left, q.at[1] - e.clientY + r.top);
  return rigDots()
    .filter((q) => far(q) < (e.pointerType == "touch" ? 22 : 11))
    .sort((a, b) => far(a) - far(b))[0];
}
// shortcut: the dots are only in the 3D view, add them to the side views if people miss them there
function drawRig() {
  const k = ov.width / (ov.clientWidth || ov.width);
  for (const { at, k: name } of rigDots()) {
    const big = /^(hand|foot|hips)/.test(name);
    ox.beginPath();
    ox.arc(at[0] * k, at[1] * k, (big ? 7 : 5) * k, 0, 7);
    ox.fillStyle = big ? "#ff7ad9" : "#ffffff";
    ox.fill();
    ox.lineWidth = 2 * k;
    ox.strokeStyle = "#1b0f2e";
    ox.stroke();
  }
}
// ---------- the editor, only in the program ----------
let jointNow = "arm.l";
let apart = 0.3; // seconds between those who start one after another
// the movement of one person, or of everyone in `who`
function actUI(F, who) {
  const A = sec(F, "Act", "Movement"),
    [hips] = who,
    mine = myMoves(),
    act = hips.act,
    own = act?.k == "own" && act.own,
    now = own ? "my " + own.n : act?.k || "",
    button = (textContent, onclick) => A.append(el("button", { textContent, onclick })),
    save = (m) => {
      keepMove(m);
      panel();
    },
    all = (f) => {
      who.forEach((o, i) => o.act && f(o.act, i));
      actNow();
    };
  pick(
    A,
    who.length > 1 ? "For all " + who.length : "Movement",
    {
      "": "None",
      ...Object.fromEntries(Object.entries(ACTS).map(([k, q]) => [k, q.n])),
      ...Object.fromEntries([...mine, ...(own ? [own] : [])].map((q) => ["my " + q.n, q.n + " (mine)"])),
    },
    () => now,
    (k) => {
      const m = k.startsWith("my ") && (mine.find((q) => "my " + q.n == k) || own);
      for (const o of who) startAct(o, k, m);
      all((q, i) => i && (q.from = (q.from || 0) + i * apart));
      showTime(true);
    },
  );
  if (act) {
    slider(A, "Speed, in %", 20, 300, 5, () => Math.round((hips.act?.fast || 1) * 100), (v) => all((q) => (q.fast = cl(v / 100, 0.2, 3))));
    slider(A, "Starts at, in s", 0, 60, 0.1, () => hips.act?.from || 0, (v) => all((q, i) => (q.from = cl(v, 0, 1e4) + (who.length > 1 ? i * apart : 0))));
    if (who.length > 1)
      slider(A, "Between each, in s", 0, 3, 0.1, () => apart, (v) => {
        apart = cl(v, 0, 60);
        const first = hips.act?.from || 0;
        all((q, i) => (q.from = first + i * apart));
      });
    if (own) check(A, "Again and again", () => hips.act?.loop, (v) => all((q) => q.own && (q.loop = v)));
    if (own ? own.keys.some((k) => Math.hypot(...k.p) > 0.05) : ACTS[act.k].go) check(A, "Move ahead", () => hips.act?.go, (v) => all((q) => (q.go = v)));
    button("Play", () => playFlight(0));
    if (!own) return;
    if (!mine.some((q) => q.n == own.n)) return button("Save to My movements", () => save(own));
    button("Delete from My movements", () => {
      if (!confirm("Delete " + own.n + " from My movements? People who use it keep it.")) return;
      if (storeMoves(mine.filter((q) => q.n != own.n))) say(own.n + " deleted from My movements.");
      panel();
    });
  } else if (who.length == 1) {
    if (!limbsOf(hips).some(moves))
      return A.append(el("p", { textContent: "To make your own, press Animate and record some poses. Then you can save the movement here, and use it for others." }));
    const n = el("input", { type: "text", maxLength: 30, value: "My movement", id: "moven" });
    field(A, "Name", n);
    button("Save to My movements", () => {
      const name = n.value.trim();
      if (!name) return say("Give the movement a name first.");
      commit();
      const m = moveOf(hips, name);
      if (!m) return say("Record this person at two moments or more first.");
      save(m);
    });
  }
}
// in the Shape tab: the movement, and the way to the People tab
function whoUI(F, n) {
  const all = n.filter((o) => o.who && !o.limb?.up);
  if (!hasBody() || !all.length) return;
  if (all.length == 1) F.append(el("button", { textContent: "Edit this person", className: "hot", style: "margin-top:12px", onclick: () => showPeople(true) }));
  actUI(F, all);
}
// in the People tab
function personUI(F, n) {
  if (!hasBody()) return;
  const hips = personIn(n);
  if (!hips) return;
  const w = () => hips.who,
    set = (k) => (v) => changePerson(hips, { [k]: v }),
    menu = (h, l, k, opt) => pick(h, l, opt, () => w()[k], set(k)),
    paint = (h, l, k) => color(h, l, () => w()[k], set(k)),
    // `x` is 100 for what is shown in %
    size = (h, l, k, lo, hi, x, min, max) => slider(h, l, lo, hi, 1, () => Math.round(w()[k] * x), (v) => set(k)(cl(v / x, min, max)));
  size(F, "Age", "age", 3, 95, 1, 3, 100);
  menu(F, "Body", "sex", { m: "Boy or man", f: "Girl or woman" });
  size(F, "Height, in %", "tall", 80, 120, 100, 0.8, 1.2);
  size(F, "Width, in %", "wide", 70, 160, 100, 0.7, 1.6);
  const L = sec(F, "Face", "Face and hair");
  paint(L, "Skin", "skin");
  paint(L, "Eyes", "eyeC");
  menu(L, "Hair", "hair", HAIR);
  color(L, "Hair color", () => hairOf(w()), set("hairC"));
  menu(L, "Beard and glasses", "face", FACES);
  const D = sec(F, "Clothes");
  D.append(el("p", { textContent: "Grown-ups wear plain underwear under their clothes, and children a plain suit. Choose the clothes here." }));
  menu(D, "Top", "top", TOPS);
  paint(D, "Top color", "topC");
  menu(D, "Below", "low", LOWS);
  paint(D, "Color below", "lowC");
  menu(D, "Shoes", "shoe", SHOES);
  paint(D, "Shoe color", "shoeC");
  closetUI(D, hips);
  const P = sec(F, "Pose", "Pose, arms and legs");
  pick(P, "Ready pose", { "": "Choose …", ...Object.fromEntries(Object.keys(POSES).map((k) => [k, k])) }, () => "", (k) => k && posePerson(hips, relOf(POSES[k]), true));
  check(P, "Dots for pulling arms and legs", () => rigOn, (v) => {
    rigOn = v;
    overlay();
  });
  size(P, "Close the hands, in %", "grip", 0, 100, 100, 0, 1);
  const opt = {};
  for (const [k, [name]] of Object.entries(JOINTS))
    if (/^(head|chest)$/.test(k)) opt[k] = name;
    else for (const [d, side] of [["l", "Left "], ["r", "Right "]]) opt[k + "." + d] = side + name;
  // the piece that was clicked, if it can be moved
  const hit = cur()?.limb?.k;
  if (hit != personUI.hit && opt[hit]) jointNow = hit;
  personUI.hit = hit;
  pick(P, "Joint", opt, () => jointNow, (v) => (jointNow = v), true);
  const angles = () => {
    const by = byPiece(limbsOf(hips));
    return easyAngles(poseOf(bodyOf(w()), 1, (k) => by.get(k)).rel[jointNow] || ONE);
  };
  for (const [k, name, from, to, way, side] of JOINTS[jointNow.split(".")[0]].slice(1)) {
    const e = way * (side && jointNow.endsWith(".r") ? -1 : 1);
    slider(P, name, from, to, 1, () => Math.round(angles()[k] * e) + 0, (v) => posePerson(hips, { [jointNow]: rotOf({ ...angles(), [k]: v * e }) }));
  }
}
const personB = (n) =>
  ib(n, '<circle cx="14" cy="6" r="4"/><path d="M8 26l2-9-3 1 2-7h10l2 7-3-1 2 9M14 18v8"/>', () => {
    if (busy) return;
    if (!hasBody()) return say("The people are still loading. Try again in a moment.");
    if (PEOPLE[n].saved) return placeModel(n, readSaved(PEOPLE[n].saved).o);
    // another skin for each one, which can be changed
    const a = person({ ...PEOPLE[n], skin: SKINS[S.o.filter((o) => o.who).length % SKINS.length] }, newG(), n),
      [X, Z] = spot(bnds(a));
    move(a, X, -lowest(a), Z);
    if (!insert(a)) return;
    for (const k of ["Act", "Clothes", "Pose"]) openS.add(k);
    panel();
    say(n + " added. Pull the dots to pose them. " + (studio ? "Choose their clothes in the panel." : "Press Edit this person under Shape for clothes and more."));
  });
