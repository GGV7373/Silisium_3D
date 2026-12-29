"use strict";
// ---------- start ----------
function start(d) {
  try {
    const v = localStorage.getItem("silisium-v");
    if (VN[v]) layout = v;
  } catch {}
  let s = d?.S ? d : null;
  if (!s)
    try {
      s = JSON.parse(localStorage.getItem("silisium"));
    } catch {}
  try {
    if (s) meshes(s.mesh, s.S);
    load(s?.S?.o ? clean(s.S) : DEMO["Chrome Ball"]());
  } catch {
    load(DEMO["Chrome Ball"]());
  }
  if (s?.OUT && SIZES[s.OUT.size])
    OUT = { size: s.OUT.size, cols: +s.OUT.cols || 0 };
  last = pack();
  fit();
  panel();
  mats();
  touch();
  say0();
  new ResizeObserver(() => {
    fit();
    overlay();
  }).observe($("stage"));
  addEventListener("resize", () => {
    fit();
    overlay();
  });
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ S, OUT, mesh: usedMesh() }));
hot?.ready ? hot.ready(start) : start(hot?.data);
