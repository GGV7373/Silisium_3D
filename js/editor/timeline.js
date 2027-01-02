"use strict";
// ---------- the timeline: shapes, colors and the camera, each with keys of their own ----------
// A key is how something is at one second, see film.js. Each thing that moves has a row with its keys, and the camera has one
// too, so to move a shape has nothing to do with cameras. Only the program has the button that opens this, but the website
// shows and plays everything that is made here.
let timeOn = false,
  recording = false,
  when = 0, // the second that is shown
  sliding = false,
  ownStep = false, // the timeline itself changes the keys, so nothing is recorded
  keyOn = null, // the key that was chosen: { row, s }
  home = null, // the camera when the timeline was opened
  rowsAre = "";
const SNAP = 0.1, // seconds between the places a key can be dragged to
  longNow = () => filmLong() || LONG,
  // the animation, which is made when the first thing is put in it
  filmNow = () => (S.film ||= { long: LONG, cam: {} }),
  sameSec = (a, b) => Math.abs(a - b) < 0.02;
function showWhen(s) {
  $("timeat").value = s;
  $("timenow").textContent = s.toFixed(1) + " s";
  $("rows").style.setProperty("--now", s / longNow());
}
// ---------- rows and keys ----------
// What is in the animation: { id, name, of: its shapes }. The camera comes first, and has no shapes
function rowsOf() {
  const a = [{ id: "cam", name: "Camera", of: [] }],
    had = new Map();
  for (const o of S.o) {
    const id = o.g ? "g" + o.g : "o" + o.id;
    if (had.has(id)) had.get(id).of.push(o);
    else had.set(id, { id, name: (o.g && o.gn) || nameOf(o), of: [o] });
  }
  return [...a, ...[...had.values()].filter((r) => r.of.some((o) => o.at || hasHue(o) || o.act))];
}
// the lists of keys in a row, as [what has it, its name there]
const listsIn = (r) => (r.id == "cam" ? (S.film ? [[S.film, "cam"]] : []) : r.of.flatMap((o) => ["at", "hue"].filter((k) => o[k]).map((k) => [o, k]))),
  keysIn = (r) => [...new Set(listsIn(r).flatMap(([o, k]) => secsOf(o[k])))].sort((a, b) => a - b),
  rowNamed = (id) => rowsOf().find((r) => r.id == id),
  rowOfSel = () => rowsOf().find((r) => r.of.includes(cur()));
// One undo step for a change of the keys, and then the scene as it is at this second
function changeKeys(f) {
  commit();
  f();
  ownStep = true;
  seek(when);
  settle();
  ownStep = false;
}
// Moves the keys of a row at second a to second b, and gives true if there was room
function moveKey(r, a, b) {
  b = secOf(cl(b, 0, longNow()));
  if (a == b || keysIn(r).some((s) => s != a && sameSec(s, b))) return false;
  for (const [o, k] of listsIn(r)) {
    if (!(a in o[k])) continue;
    const { [a]: q, ...more } = o[k];
    o[k] = { ...more, [b]: q };
  }
  return true;
}
function dropKey(r, s) {
  for (const [o, k] of listsIn(r)) {
    if (!(s in o[k])) continue;
    const { [s]: q, ...more } = o[k],
      left = Object.values(more);
    o[k] = more;
    // one place is no movement, so it just stands there
    if (k == "cam" || left.length > 1) continue;
    delete o[k];
    if (k == "at") Object.assign(o, copy(left[0] || q));
    else wearHue(o, left[0] || q);
  }
}
function wearHue(o, { paint, ...mat }) {
  Object.assign(o.mat, mat);
  if (paint) o.paint = paint;
  else delete o.paint;
}
// Shows second s. This is no change of the scene, so there is no undo step
function seek(s) {
  if (busy) return;
  when = cl(s, 0, longNow());
  if (S.film) {
    // 0 is what the camera looks at
    const [c] = eyesAt(S.film.cam, [when], S.cam);
    S.cam = { ...S.cam, ...c, focus: Math.abs(c.focus - c.dist) < 1e-6 ? 0 : c.focus };
    S.o = shapesAt(S.o, when);
  }
  showWhen(when);
  touch();
}
function seekDone() {
  sliding = false;
  mark();
  store();
  panel();
  ui();
}
function goTo(s) {
  commit();
  seek(s);
  seekDone();
}
// ---------- recording ----------
// Puts q in the keys k of shape o at this second. Something that had no keys was as `old` from the start
function putKey(o, k, q, old) {
  const s = secOf(when);
  if (!o[k] && !s) return; // what does not move can be put somewhere else
  const had = { ...(o[k] || { 0: old }) },
    near = secsOf(had).find((t) => sameSec(t, s));
  had[near ?? s] = q;
  if (secsOf(had).length > MAX_KEYS) return say("There is no room for more keys, so this is not recorded.");
  filmNow();
  o[k] = had;
}
// Keeps the colors and paint that were changed. A shape that already changes color does that without recording
// too, or the change would be gone when the slider moves
function recordHues(old) {
  const now = (o) => JSON.stringify(hueOf(o));
  for (const o of S.o) {
    const q = old.get(o.id);
    if (q && o.type != "fx" && !isCopy(o) && (recording || hasHue(o)) && now(o) != now(q)) putKey(o, "hue", hueOf(o), hueOf(q));
  }
}
// Keeps the shapes that were changed since the last undo step at this second, see commit()
function record() {
  const was = JSON.parse(last);
  if (ownStep || was.id != S.id) return;
  const old = new Map(was.o.map((o) => [o.id, o])),
    same = (a, b) => JSON.stringify(a) == JSON.stringify(b);
  recordHues(old);
  if (!timeOn) return;
  // someone who gets another age is changed at all the keys already, see changePerson(), and a movement such as walking is no key
  const other = new Set(S.o.filter((o) => o.who && !(same(o.who, old.get(o.id)?.who) && same(o.act, old.get(o.id)?.act))).map((o) => o.g)),
    // a new size or model may move the middle, but that is no movement
    moved = S.o.filter((o) => {
      const q = old.get(o.id);
      // the physics moves ropes and what hangs from them. What moves already is always recorded
      return q && (recording || o.at) && !o.worn && !o.hung && !isRope(o) && !other.has(o.g) && !same(stance(o), stance(q)) && (o.at || (same(o.s, q.s) && o.mesh == q.mesh));
    });
  if (moved.length) keyShapes(moved, old);
}
// gives some shapes a key here, with all that has to move together with them
function keyShapes(a, old) {
  const people = new Set(a.filter((o) => o.limb && (when || o.at)).map((o) => o.g)),
    groups = new Set(a.map((o) => o.g).filter(Boolean));
  for (const o of S.o) {
    const q = old.get(o.id);
    // a person needs all the joints, and the pieces of a group that move have their keys at the same seconds
    if (q && !o.worn && (a.includes(o) || (o.limb && people.has(o.g)) || (o.at && groups.has(o.g)))) putKey(o, "at", stance(o), stance(q));
  }
}
function showTime(on) {
  if (!on && timeOn) {
    commit();
    // what was in the middle of a swing comes to rest, which is no undo step
    timeOn = false;
    tidyRopes();
    mark();
  }
  timeOn = on;
  $("timerec").checked = recording = on;
  $("animate").setAttribute("aria-pressed", on);
  keyOn = null;
  if (on) {
    home = copy(S.cam);
    goTo(when);
    if (!S.film) say("Drag the slider to another second, and move something. It goes there by itself when you press Play.");
  }
  fit();
  panel();
  touch();
}
// ---------- what it looks like ----------
function timeUI() {
  $("animate").disabled = busy;
  $("time").hidden = !timeOn || busy || shown || !!part;
  if (!timeOn || !S) return;
  const end = longNow(),
    rows = rowsOf(),
    mine = rowOfSel();
  when = Math.min(when, end);
  $("timeat").max = end;
  $("timeplay").disabled = $("timevideo").disabled = !S.film;
  if (document.activeElement != $("timelong")) $("timelong").value = end;
  if (keyOn && !keysIn(rows.find((r) => r.id == keyOn.row) || { of: [] }).includes(keyOn.s)) keyOn = null;
  $("timedel").disabled = !keyOn;
  $("timekey").disabled = !selO().some((o) => !o.worn && !o.hung && !isRope(o));
  showWhen(when);
  // the buttons stay when nothing is new, or they would lose the focus
  const are = JSON.stringify([end, mine?.id, keyOn, rows.map((r) => [r.id, r.name, keysIn(r), r.of.find((o) => o.act)?.act.k])]);
  if (are == rowsAre) return;
  rowsAre = are;
  const here = $("rows").contains(document.activeElement);
  $("rows").replaceChildren(...rows.map((r) => rowB(r, r.id == mine?.id, end)));
  if (here) $("rows").querySelector("[aria-pressed=true]")?.focus();
}
function rowB(r, on, end) {
  const act = r.of.find((o) => o.act)?.act,
    lane = el("div", { className: "lane" }),
    name = el("button", { textContent: r.name, title: r.name, className: on ? "on" : "", onclick: () => pickRow(r) });
  if (act) lane.append(el("span", { className: "act", textContent: act.k == "own" ? act.own.n : ACTS[act.k].n || act.k }));
  for (const s of keysIn(r)) {
    if (s > end + 0.01) continue; // it is there again when the animation gets longer
    const b = el("button", { className: "key", title: s + " s" }),
      chosen = keyOn?.row == r.id && keyOn.s == s;
    b.setAttribute("aria-label", `${r.name}, key at ${s} seconds`);
    b.setAttribute("aria-pressed", chosen);
    b.style.left = (s / end) * 100 + "%";
    holdKey(b, lane, r, s);
    lane.append(b);
  }
  const d = el("div", { className: "track" }, name, lane);
  d.dataset.row = r.id;
  return d;
}
function pickRow(r) {
  if (busy || !r.of.length) return;
  // somebody may have pressed Undo since the row was made
  const o = rowNamed(r.id)?.of.find((o) => pickable(o));
  if (!o) return;
  plainPick();
  sel = o.id;
  panel();
  overlay();
}
function toKey(r, s) {
  pickRow(r);
  keyOn = { row: r.id, s };
  goTo(s);
}
// choosing a key, dragging it to another second, and the same with the arrow keys
function holdKey(b, lane, r, s) {
  const shift = (to) => {
    let ok;
    changeKeys(() => {
      ok = moveKey(rowNamed(r.id), s, to);
      if (ok) {
        keyOn = { row: r.id, s: secOf(cl(to, 0, longNow())) };
        when = keyOn.s;
      }
    });
    if (!ok) say("There is a key there already.");
  };
  let from = null,
    to = s;
  b.onpointerdown = (e) => {
    if (e.button || busy) return;
    from = e.clientX;
    b.setPointerCapture(e.pointerId);
  };
  b.onpointermove = (e) => {
    if (from == null || Math.abs(e.clientX - from) < 4 && to == s) return;
    to = secOf(cl(Math.round((s + ((e.clientX - from) / lane.clientWidth) * longNow()) / SNAP) * SNAP, 0, longNow()));
    b.style.left = (to / longNow()) * 100 + "%";
    b.title = to + " s";
  };
  b.onpointercancel = () => {
    from = null;
    to = s;
    b.style.left = (s / longNow()) * 100 + "%";
  };
  b.onclick = () => {
    const far = to != s;
    from = null;
    if (!far) return toKey(r, s);
    const t = to;
    to = s;
    b.style.left = (s / longNow()) * 100 + "%";
    shift(t);
  };
  b.onkeydown = (e) => {
    const way = { ArrowLeft: -SNAP, ArrowRight: SNAP }[e.key];
    if (!way && e.key != "Delete" && e.key != "Backspace") return;
    // or the shape would be moved or deleted
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (way) return shift(s + way);
    keyOn = { row: r.id, s };
    $("timedel").onclick();
  };
}
// ---------- buttons ----------
$("timeat").oninput = () => {
  const s = +$("timeat").value; // commit() puts the slider back
  if (!sliding) commit();
  sliding = true;
  keyOn = null;
  seek(s);
};
$("timeat").onchange = seekDone;
$("timeplay").onclick = () => playFlight(when > longNow() - 0.05 ? 0 : when);
$("timerec").onchange = () => {
  commit();
  recording = $("timerec").checked;
  say(recording ? "Move, turn, color or paint something, and it gets a key at this second." : "Now only what moves already gets new keys.");
};
$("timevideo").onclick = () => busy || askRender(true);
// what is selected stays as it is now until this second
$("timekey").onclick = () => {
  const a = selO().filter((o) => !o.worn && !o.hung && !isRope(o));
  if (busy || !a.length) return;
  changeKeys(() => {
    const old = new Map(S.o.map((o) => [o.id, o]));
    filmNow();
    for (const o of a) if (!o.at) o.at = { 0: stance(o) };
    keyShapes(a, old);
    for (const o of a) if (hasHue(o)) putKey(o, "hue", hueOf(o));
  });
  const r = rowOfSel();
  if (r) keyOn = { row: r.id, s: keysIn(r).find((s) => sameSec(s, when)) };
  ui();
  say(when ? "Key added. It is like this at " + when.toFixed(1) + " s." : "Key added. Go to another second and move it.");
};
$("timeview").onclick = () => {
  if (busy) return;
  commit();
  const f = filmNow(),
    s = secsOf(f.cam).find((t) => sameSec(t, when)) ?? secOf(when),
    first = s && !secsOf(f.cam).length;
  // it comes from where it was when the timeline was opened
  if (first) f.cam[0] = copy(home);
  f.cam[s] = copy(S.cam);
  keyOn = { row: "cam", s };
  settle();
  say(first ? "The camera moves to this view." : "The camera is here at " + when.toFixed(1) + " s.");
};
$("timedel").onclick = () => {
  const k = keyOn;
  if (busy || !k) return;
  changeKeys(() => {
    dropKey(rowNamed(k.row), k.s);
    keyOn = null;
  });
  say("Key deleted. Undo brings it back.");
};
$("timelong").onchange = () => {
  const v = +$("timelong").value;
  if (busy || !(v > 0)) return ui();
  changeKeys(() => {
    filmNow().long = secOf(cl(v, 0.5, MAX_LONG));
    when = Math.min(when, S.film.long);
  });
};
