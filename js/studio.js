"use strict";
// ---------- the People tab ----------
// Shows one person of the scene alone in a studio, with a camera of its own. It is the same person as in the scene,
// so there is nothing to bring over, and undo and saving work as always. Only in the program.
// the camera and the world that the views show. A render and saved files always have those of the scene
const eye = () => studio?.cam || S.cam,
  sight = () => studio?.w || S.w;
// the hips of those who can be edited. Two people in one group cannot, since nobody knows whose arm it is
const everyone = () => wearers().filter((o) => o.g && !locked(o) && personIn(S.o.filter((q) => q.g == o.g)));
// Finds who is shown: the selected one, the one from before, or anybody. Then only that person is selected
function studioWho() {
  const all = everyone(),
    now = cur()?.g,
    hips = all.find((o) => o.g == now) || all.find((o) => o.g == studio.g) || all[0],
    key = S.id + " " + hips?.g;
  if (!hips || now != hips.g) {
    plainPick();
    sel = hips?.id ?? null;
  }
  if (key == studio.key) return hips;
  // somebody else: the camera goes in front of them
  const a = hips ? limbsOf(hips) : [],
    B = hips ? bnds(a) : [[-1, 0, -1], [1, 3, 1]],
    R = hips ? rotOf(hips) : ONE,
    h = Math.max(...B[1].map((v, i) => v - B[0][i])),
    onFloor = !hips || Math.abs(B[0][1]) < 0.1;
  Object.assign(studio, {
    key,
    g: hips?.g || 0,
    cam: CAM({ yaw: (Math.atan2(R[2], R[8]) * 180) / PI, pitch: 5, dist: cl(h * 1.4, 2, 40), t: midB(B) }),
    // somebody on a hill has no floor here, or they would hang in the air
    w: W0({ ...WORLDS.Studio, ...(onFloor ? {} : { floor: "none" }) }),
  });
  touch();
  return hips;
}
function studioUI() {
  const P = $("fpeople"),
    hips = studioWho();
  P.replaceChildren();
  P.sy = [];
  P.sync = null;
  if (!hips) return P.append(el("p", { textContent: "There is nobody in the scene yet. Press one of the people under the picture to add them." }));
  const all = everyone();
  pick(
    P,
    "Person",
    Object.fromEntries(all.map((o, i) => [o.id, i + 1 + ". " + (o.gn || "Person")])),
    () => hips.id,
    (v) => select(+v),
  );
  if (!hasBody()) return P.append(el("p", { textContent: "The people are still loading." }));
  personUI(P, limbsOf(hips));
}
// goes to the People tab, or back to the scene
function showPeople(on) {
  if (busy || !!studio == on) return;
  if (shown) leave();
  endPart();
  commit();
  if (on) {
    // tools of the scene
    if (shoot) holeB.click();
    if (brush) setBrush();
    if (turning) turnB.click();
    if (wire) wb.click();
    if (timeOn) showTime(false);
    multi = false;
    studio = { g: 0, was: layout };
    layout = "p";
    openS.add("Clothes");
    $("add").replaceChildren(...Object.keys(PEOPLE).map(personB));
  } else {
    layout = studio.was;
    studio = null;
    showSet("Basic");
  }
  fit();
  panel();
  touch();
  say0();
}
$("rooms").hidden = !IN_APP;
$("toscene").onclick = () => showPeople(false);
$("topeople").onclick = () => showPeople(true);
