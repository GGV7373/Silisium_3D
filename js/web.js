"use strict";
// ---------- what the website has ----------
// The program has everything. The website still opens, shows and renders every scene, but only has the
// buttons for what is listed here. MOVE SOMETHING TO THE WEBSITE: add its name to the list.
const WEB = {
  worlds: ["Sunset", "Tropical Sea", "Night Grid", "Studio"],
  demos: ["Chrome Ball", "Glass Island", "Sunny Room", "Empty Scene"],
  parts: ["Column", "Portal", "Stairs", "Podium", "House", "Pine", "Palm", "Cloud"],
  fx: ["smoke", "fog", "snow", "rain", "flames", "sparks"],
  mats: ["Chrome", "Gold", "Glass", "Marble", "Wood", "Plastic", "Checker", "Neon"],
  // the choices for each image setting. Those that are not here have none
  out: { size: Object.keys(SIZES), scale: ["1", "2", "3"], cols: Object.keys(OPT.cols), aa: ["1", "2"], type: Object.keys(OPT.type) },
  shapes: 60, // that can be in a scene before nothing more can be added
};
// tests/browser.test.js turns everything on, to try it without the program
const FULL = !!APP || !!globalThis.EVERYTHING,
  onWeb = (k, n) => FULL || WEB[k].includes(n),
  only = (k, o) => Object.entries(o).filter(([n]) => onWeb(k, n));
// The choices for image setting k. One that came with a scene stays there, so it can be turned off
function choices(k, opt = OPT[k]) {
  if (FULL) return opt;
  const a = Object.entries(opt),
    now = String(OUT[k]),
    b = a.filter(([n]) => WEB.out[k]?.includes(n));
  if (b.some(([n]) => n == now)) return Object.fromEntries(b);
  return Object.fromEntries(a.filter(([n]) => n == now || (b.length ? WEB.out[k].includes(n) : n == String(OUT0[k]))));
}
const hasChoice = (k) => Object.keys(choices(k)).length > 1;
const toApp = () => {
  tab = "app";
  ui();
  $("panel").scrollIntoView({ block: "nearest" });
};
// a button that tells how many more there are in the program, or nothing there
function moreB(k, all, what) {
  const n = Object.keys(all).length - only(k, all).length;
  return n ? [el("button", { className: "more", textContent: `${n} more ${what} in the app`, onclick: toApp })] : [];
}
// the name at the top goes to the home page, which the program does not have
if (!FULL) Object.assign($("home"), { href: "index.html", title: "Home page" });
$("appb").hidden = FULL;
$("tabs").classList.toggle("web", !FULL);
$("webmax").textContent = WEB.shapes;
