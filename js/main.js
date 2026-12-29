"use strict";
// ---------- start ----------
function start() {
  try {
    const v = localStorage.getItem("silisium-v");
    if (VN[v]) layout = v;
  } catch {}
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem("silisium"));
  } catch {}
  try {
    if (s) meshes(s.mesh, s.S);
    load(s?.S?.o ? clean(s.S) : DEMO["Chrome Ball"]());
  } catch {
    load(DEMO["Chrome Ball"]());
  }
  OUT = cleanOut(s?.OUT);
  mark();
  fit();
  panel();
  mats();
  worlds();
  demos();
  touch();
  say0();
  try {
    if (!s && !localStorage.getItem("silisium-t")) tourOffer();
  } catch {}
  new ResizeObserver(() => {
    fit();
    overlay();
  }).observe($("stage"));
  addEventListener("resize", () => {
    fit();
    overlay();
  });
}
start();
