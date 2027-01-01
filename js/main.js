"use strict";
// ---------- start ----------
async function start() {
  try {
    startPage();
  } catch {
    $("nogl").hidden = false;
    $("nogl").textContent = "This browser cannot run WebAssembly, which draws the pictures. Use a newer one, or turn it on in its settings.";
    return;
  }
  try {
    const v = localStorage.getItem("silisium-v");
    if (VN[v]) layout = v;
  } catch {}
  let s = null,
    lost = false;
  try {
    s = await stowed();
  } catch {
    lost = true;
  }
  try {
    if (s) meshes(s.mesh, s.S, s.paint, s.own);
    load(s?.S?.o ? clean(newFilm(s.S, s.OUT?.leg)) : DEMO["Chrome Ball"]());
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
  if (lost) say("The browser could not open the scene from last time.");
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
  if (APP) startProgram();
}
start();
