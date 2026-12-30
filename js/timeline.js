"use strict";
// ---------- the timeline: moving shapes and the camera without thinking of cameras ----------
// A moment is a saved camera, and shapes have their places there in `at`, see film.js. So the website
// shows and renders everything that is made here, but only the program has the button that opens it.
let timeOn = false,
  recording = false,
  when = 0, // the second that is shown
  sliding = false,
  marksAre = "";
// the moment at second s, or -1
const momentAt = (s) => filmTimes().findIndex((v) => Math.abs(v - s) < 0.02);
function showWhen(s) {
  $("timeat").value = s;
  $("timenow").textContent = s.toFixed(1) + " of " + (filmTimes().at(-1) || 0).toFixed(1) + " s";
}
// the places in `at` belong to the numbers of the cameras, so they move with them
function renumber(f) {
  for (const o of S.o)
    if (o.at) {
      o.at = Object.fromEntries(Object.entries(o.at).flatMap(([k, q]) => (f(+k) < 0 ? [] : [[f(+k), q]])));
      if (!Object.keys(o.at).length) delete o.at;
    }
}
function dropCam(i) {
  S.cams.splice(i, 1);
  renumber((k) => (k == i ? -1 : k > i ? k - 1 : k));
}
// Makes a moment at second s with camera c, and gives its number. At the end it makes the video longer
function addMoment(s, c) {
  const T = filmTimes(),
    n = S.cams.length;
  // never the name of one that is there
  let k = n + 1;
  while (S.cams.some((q) => q.n == "Camera " + k)) k++;
  const m = { n: "Camera " + k, ...copy(c) };
  if (!n || s >= T[n - 1] - 0.02) {
    S.cams.push(m);
    when = filmTimes()[n];
    return n;
  }
  const i = T.findIndex((v) => v > s),
    part = (v) => +v.toFixed(3);
  S.cams[i - 1].gap = part(s - T[i - 1]);
  S.cams.splice(i, 0, { ...m, gap: part(T[i] - s) });
  renumber((k) => (k >= i ? k + 1 : k));
  return i;
}
// the camera at second s, as the video has it
function viewAt(s) {
  const i = momentAt(s);
  if (i >= 0) {
    const { n, gap, ...c } = copy(S.cams[i]);
    return c;
  }
  const c = pathOf(S.cams, OUT.leg)(s);
  // 0 is what the camera looks at
  return { ...S.cam, ...c, focus: Math.abs(c.focus - c.dist) < 1e-6 ? 0 : c.focus };
}
// Shows second s. This is no change of the scene, so there is no undo step
function seek(s) {
  const T = filmTimes();
  if (busy || !T.length) return;
  when = cl(s, 0, T.at(-1));
  S.cam = viewAt(when);
  S.o = shapesAt(S.o, when, T);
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
// Keeps the shapes that were moved since the last undo step at this moment, see commit()
function record() {
  const was = JSON.parse(last);
  // when a moment is deleted, shapes go to their places without being moved by anyone
  if (was.id != S.id || !S.cams.length || was.cams.length != S.cams.length) return;
  const old = new Map(was.o.map((o) => [o.id, o])),
    same = (a, b) => JSON.stringify(a) == JSON.stringify(b),
    // someone who gets another age is changed at all the moments already, see changePerson()
    other = new Set(S.o.filter((o) => o.who && !same(o.who, old.get(o.id)?.who)).map((o) => o.g)),
    // a new size or model may move the middle, but that is no movement
    moved = S.o.filter((o) => {
      const q = old.get(o.id);
      return q && !o.worn && !other.has(o.g) && !same(stance(o), stance(q)) && (o.at || (same(o.s, q.s) && o.mesh == q.mesh));
    });
  if (!moved.length) return;
  let i = momentAt(when);
  if (i < 0) {
    if (S.cams.length >= MAX_CAMS) return say("There is no room for more moments, so this is not recorded.");
    i = addMoment(when, viewAt(when));
  }
  // what stands still can be put somewhere else at the start
  const people = new Set(moved.filter((o) => o.limb && (i || o.at)).map((o) => o.g)),
    // a person needs all the joints at the same moments
    now = S.o.filter((o) => (moved.includes(o) && (i || o.at)) || (o.limb && people.has(o.g) && old.has(o.id)));
  if (!now.length) return;
  const T = filmTimes(),
    // pieces of a group that move share their stops, so all of them need a place there
    groups = new Set(now.map((o) => o.g).filter(Boolean)),
    all = S.o.filter((o) => now.includes(o) || (o.at && groups.has(o.g))),
    before = i && new Map(shapesAt(S.o, T[i - 1], T).map((o) => [o.id, o]));
  for (const o of all) {
    if (i && !o.at?.[i - 1]) o.at = { ...o.at, [i - 1]: stance(o.at ? before.get(o.id) : old.get(o.id)) };
    o.at = { ...o.at, [i]: stance(o) };
  }
}
function showTime(on) {
  timeOn = on;
  if (!on) $("timerec").checked = recording = false;
  $("animate").setAttribute("aria-pressed", on);
  if (on && S.cams.length) goTo(when);
  fit();
  ui();
  touch();
  if (on && !S.cams.length) say("Press Add moment to keep how it is now. Then add one more, and move something while it records.");
}
function timeUI() {
  $("animate").disabled = busy;
  $("time").hidden = !timeOn || busy || shown || !!part;
  if (!timeOn || !S) return;
  const T = filmTimes(),
    end = T.at(-1) || 0;
  when = Math.min(when, end);
  const i = momentAt(when),
    o = cur();
  $("timeat").max = end;
  $("timeat").disabled = $("timeplay").disabled = T.length < 2;
  $("timerec").disabled = !T.length;
  $("timeadd").disabled = T.length >= MAX_CAMS || (i >= 0 && i < T.length - 1);
  $("timeview").disabled = $("timedel").disabled = i < 0;
  $("timegapl").hidden = i < 0 || i == T.length - 1;
  if (document.activeElement != $("timegap")) $("timegap").value = S.cams[i]?.gap || OUT.leg;
  showWhen(when);
  // the buttons stay when nothing is new, or they would lose the focus
  const are = JSON.stringify([T, i, Object.keys(o?.at || {}), S.cams.map((c) => c.n)]);
  if (are == marksAre) return;
  marksAre = are;
  const here = $("marks").contains(document.activeElement);
  $("marks").replaceChildren(
    ...T.map((s, k) => {
      const has = !!o?.at?.[k],
        b = el("button", { textContent: k + 1, title: S.cams[k].n + ", " + s.toFixed(1) + " s", className: has ? "has" : "", onclick: () => goTo(s) });
      b.setAttribute("aria-label", "Moment " + (k + 1) + ", " + s.toFixed(1) + " seconds" + (has ? ", the selected shape has a place here" : ""));
      b.setAttribute("aria-pressed", k == i);
      b.style.left = (end ? (s / end) * 100 : 0) + "%";
      return b;
    }),
  );
  if (here) $("marks").children[i]?.focus();
}
$("timeat").oninput = () => {
  const s = +$("timeat").value; // commit() puts the slider back
  if (!sliding) commit();
  sliding = true;
  seek(s);
};
$("timeat").onchange = seekDone;
$("timeplay").onclick = () => playFlight(when > filmTimes().at(-1) - 0.05 ? 0 : when);
$("timerec").onchange = () => {
  commit();
  recording = $("timerec").checked;
  say(recording ? "Move or turn shapes, and their places are kept at this moment." : "Movement is not recorded now.");
};
$("timeadd").onclick = () => {
  commit();
  const i = addMoment(when, S.cam);
  settle();
  say("Moment " + (i + 1) + " is at " + when.toFixed(1) + " s, with the view you have now.");
};
$("timeview").onclick = () => {
  commit();
  const i = momentAt(when);
  if (i < 0) return;
  const { n, gap } = S.cams[i];
  S.cams[i] = { n, ...(gap ? { gap } : {}), ...copy(S.cam) };
  settle();
  say("The camera is here at moment " + (i + 1) + ".");
};
$("timedel").onclick = () => {
  commit();
  const i = momentAt(when),
    T = filmTimes();
  if (i < 0) return;
  // those after it keep their time
  if (i && i < T.length - 1) S.cams[i - 1].gap = cl(+(T[i + 1] - T[i - 1]).toFixed(3), 0.1, 60);
  dropCam(i);
  if (S.cams.length) S.o = shapesAt(S.o, Math.min(when, filmTimes().at(-1)), filmTimes());
  settle();
  say("Moment deleted. Undo brings it back.");
};
$("timegap").onchange = () => {
  const i = momentAt(when),
    v = +$("timegap").value;
  if (i < 0 || !(v > 0)) return ui();
  S.cams[i].gap = cl(v, 0.1, 60);
  settle();
};
