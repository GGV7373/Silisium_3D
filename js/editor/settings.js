"use strict";
// ---------- settings ----------
// What the user likes: how good the preview is, and how the mouse and the keys work. It is kept on this
// computer and is not a part of the scene, so the finished picture is the same for everyone.
// ADD A SETTING: a line here, with its standard value first in `d`, and use SET.name where it matters.
// It is text, also for numbers. They are written as "1.0", since JavaScript would put a plain 1 first in the list.
const PREFS = {
  px: { t: "Preview", n: "Pixels", d: "auto", o: { auto: "Automatic", 0.5: "Half, fastest", "1.0": "Normal", 1.5: "High", "2.0": "Very high", "3.0": "Highest, for a strong graphics card" } },
  far: { n: "Large models", d: "std", o: { full: "All details", std: "Simpler far away", low: "Much simpler, faster" } },
  still: { n: "When nothing moves", d: "std", o: { off: "Keep the quick picture", low: "Ray traced, simple", std: "Ray traced", high: "Ray traced, best" } },
  wait: { n: "Ray trace after", d: "450", o: { 150: "0.15 seconds", 450: "0.45 seconds", 1000: "1 second", 2500: "2.5 seconds" } },
  cores: { t: "Speed", n: "Processor cores", d: "all", o: { all: "All but one, fastest", half: "Half of them", few: "A quarter, quiet" } },
  turn: { t: "Mouse and keys", n: "Turning the view", d: "1.0", o: { 0.5: "Slow", "1.0": "Normal", 1.75: "Fast" } },
  flip: { n: "Up and down", d: "1.0", o: { "1.0": "Normal", "-1": "The other way" } },
  zoom: { n: "Zoom", d: "1.0", o: { 0.5: "Slow", "1.0": "Normal", "2.0": "Fast" } },
  walk: { n: "Walking", d: "1.0", o: { 0.4: "Slow", "1.0": "Normal", "2.0": "Fast" } },
  grid: { n: "Snap and arrow keys", d: "0.25", o: { 0.1: "0.1 units", 0.25: "0.25 units", 0.5: "0.5 units", "1.0": "1 unit" } },
  deg: { n: "Turn in steps of", d: "15", o: { 5: "5 degrees", 15: "15 degrees", 30: "30 degrees", 45: "45 degrees" } },
  ping: { t: "When a picture or video is finished", n: "Sound", d: "off", o: { off: "Off", on: "On" } },
};
const SET = {};
// takes the settings in q, and the standard value for those that are missing or unknown
function useSettings(q) {
  for (const k in PREFS) SET[k] = Object.hasOwn(PREFS[k].o, q?.[k]) ? String(q[k]) : PREFS[k].d;
}
try {
  useSettings(JSON.parse(localStorage.getItem("silisium-set")));
} catch {
  useSettings();
}
// rays for the picture that comes when nothing moves: smooth edges and reflections
const STILL = { low: { aa: 1, MD: 1 }, std: { aa: 2, MD: 3 }, high: { aa: 4, MD: 5 } };
function keepSettings() {
  try {
    localStorage.setItem("silisium-set", JSON.stringify(SET));
  } catch {}
  if (!busy) fit();
  // touch() would close a finished picture
  if (!busy && !shown) touch();
  $("setpx").textContent = `The 3D view has ${glc.width} × ${glc.height} pixels while you move.`;
}
function settingsUI() {
  const F = $("fset");
  F.replaceChildren();
  for (const k in PREFS) {
    const { t, n, o } = PREFS[k];
    if (t) F.append(h2(t));
    if (k == "px") F.append(el("p", { id: "setpx" }));
    pick(F, n, o, () => SET[k], (v) => {
      SET[k] = v;
      keepSettings();
    }, true);
  }
  keepSettings();
}
function openSettings() {
  settingsUI();
  $("prefs").showModal();
}
// two soft notes
function ping() {
  if (SET.ping != "on") return;
  try {
    const a = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = a.createOscillator(),
        v = a.createGain(),
        t = a.currentTime + i * 0.16;
      o.frequency.value = f;
      v.gain.setValueAtTime(0.15, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(v).connect(a.destination);
      o.start(t);
      o.stop(t + 0.5);
      if (i) o.onended = () => a.close();
    });
  } catch {}
}
