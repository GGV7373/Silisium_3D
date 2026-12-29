"use strict";
// ---------- the list of layers and shapes ----------
const EYE =
  '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 14q11-14 22 0q-11 14-22 0z"/><circle cx="14" cy="14" r="3.5"/>';
// a button that shows if q, a shape or a layer, can be seen
function eyeB(name, off, f) {
  const t = (off ? "Show " : "Hide ") + name,
    b = el("button", { className: "eye", title: t, onclick: f });
  b.setAttribute("aria-label", t);
  b.innerHTML = EYE + (off ? '<path d="M5 24L23 4"/>' : "") + "</svg>";
  return b;
}
function lockB(l) {
  const t = (l.lock ? "Unlock " : "Lock ") + l.n,
    b = el("button", {
      className: "eye",
      title: t,
      onclick() {
        l.lock ? delete l.lock : (l.lock = true);
        layersDone();
        say(l.n + (l.lock ? " is locked. Its shapes cannot be selected or moved." : " is unlocked."));
      },
    });
  b.setAttribute("aria-label", t);
  b.innerHTML =
    '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
    (l.lock
      ? '<path fill="currentColor" d="M6 13h16v11H6z"/><path d="M9 13V9a5 5 0 0 1 10 0v4"/>'
      : '<path d="M6 13h16v11H6zM9 13V7a5 5 0 0 1 10 0"/>') +
    "</svg>";
  return b;
}
// true if the chosen layer is the only one that is not locked
const alone = () => S.layers.every((l) => !l.lock == (l == layNow()));
const unpick = () => {
  sel = null;
  solo = false;
  ms.clear();
};
function hide(a, off) {
  for (const q of a) off ? (q.off = true) : delete q.off;
  layersDone();
}
function layersDone() {
  if (!selO().every(pickable)) unpick();
  commit();
  panel();
  touch();
}
const wholeOf = (o) => (o.g ? S.o.filter((q) => q.g == o.g) : [o]);
let lastSel = null;
function list() {
  const n = new Set(selO()),
    on = (o) => n.has(o) || (!!o.g && [...n].some((q) => q.g == o.g)),
    now = layNow(),
    rows = new Map(S.layers.map((l) => [l, []])),
    L = $("list"),
    top = L.scrollTop;
  for (const r of rowsL()) rows.get(layerOf(r[0])).push(r);
  L.replaceChildren(
    ...S.layers.flatMap((l) => {
      const a = rows.get(l),
        b = el(
          "button",
          {
            onclick() {
              S.lay = l.id;
              commit();
              panel();
              say("New shapes and effects now go in " + l.n + ".");
            },
          },
          el("span", { textContent: l.n }),
          el("small", { textContent: a.length }),
        ),
        // only the chosen layer and the ones with something selected are open
        open = l == now || a.some(([o]) => on(o));
      b.setAttribute("aria-current", l == now);
      b.setAttribute("aria-expanded", open);
      return [
        el(
          "div",
          { className: "lay" + (l.off ? " off" : "") },
          eyeB(l.n, l.off, () => hide([l], !l.off)),
          lockB(l),
          b,
        ),
        ...(open ? a : []).map(([o, t]) => {
          const s = el("button", { textContent: t });
          s.setAttribute("aria-pressed", on(o));
          s.disabled = !pickable(o);
          s.onclick = () => {
            select(o.id);
            if (!multi) {
              focus();
              overlay();
            }
          };
          const e = eyeB(t, o.off, () => hide(wholeOf(o), !o.off));
          e.disabled = !!l.off;
          return el("div", { className: seen(o) ? "" : "off" }, e, s);
        }),
      ];
    }),
  );
  L.scrollTop = top;
  // bring a shape that was picked in the scene into sight
  const p = sel != lastSel && L.querySelector('[aria-pressed="true"]');
  lastSel = sel;
  if (p) {
    const r = p.getBoundingClientRect(),
      q = L.getBoundingClientRect();
    if (r.top < q.top || r.bottom > q.bottom) L.scrollTop += r.top - q.top - L.clientHeight / 2;
  }
  $("layn").value = now.n;
  $("laydel").disabled = S.layers.length < 2 || !!now.lock;
  $("laynew").disabled = S.layers.length >= MAX_LAYERS;
  $("layonly").disabled = S.layers.every((l) => !l.off == (l == now));
  $("layup").disabled = now == S.layers[0];
  $("laydown").disabled = now == S.layers.at(-1);
  $("laylock").disabled = S.layers.length < 2;
  $("laylock").textContent = S.layers.length > 1 && alone() ? "Unlock all" : "Lock the others";
  $("layall").disabled = ![...S.layers, ...S.o].some((q) => q.off);
}
// the menu that moves the selection to another layer
function layerUI(F, n) {
  const open = S.layers.filter((l) => !l.lock);
  if (!n.length || solo || open.length < 2) return;
  const opt = {};
  for (const l of open) opt[l.id] = l.n;
  pick(F, "Layer", opt, () => layerOf(n[0]).id, (v) => {
    for (const o of n) o.l = +v;
    const off = !seen(n[0]);
    if (off) unpick();
    say("Moved to " + opt[v] + (off ? ", which is hidden." : "."));
  });
}
$("laynew").onclick = () => {
  const id = Math.max(...S.layers.map((l) => l.id)) + 1;
  S.layers.push({ id, n: "Layer " + id });
  S.lay = id;
  layersDone();
  say("Layer " + id + " added. New shapes and effects go here. Press Only this layer for a clean view.");
};
$("laydel").onclick = () => {
  const l = layNow(),
    a = S.o.filter((o) => layerOf(o) == l),
    i = S.layers.indexOf(l),
    to = S.layers[i ? i - 1 : 1];
  for (const o of a) o.l = to.id;
  S.layers.splice(i, 1);
  S.lay = to.id;
  layersDone();
  say(l.n + " deleted." + (a.length ? " Its shapes are now in " + to.n + "." : ""));
};
$("layonly").onclick = () => {
  const l = layNow();
  delete l.off;
  hide(S.layers.filter((q) => q != l), true);
  say("Only " + l.n + " is shown. The rest comes back when you render.");
};
$("layall").onclick = () => {
  hide([...S.layers, ...S.o], false);
  say("Everything is shown.");
};
// move the chosen layer d places down the list
const shiftLayer = (d) => {
  const l = layNow(),
    i = S.layers.indexOf(l);
  if (!S.layers[i + d]) return;
  S.layers.splice(i, 1);
  S.layers.splice(i + d, 0, l);
  S.lay = l.id;
  layersDone();
  $("list").querySelector('[aria-current="true"]').scrollIntoView({ block: "nearest" });
};
$("layup").onclick = () => shiftLayer(-1);
$("laydown").onclick = () => shiftLayer(1);
$("laylock").onclick = () => {
  const now = layNow(),
    all = alone();
  for (const l of S.layers) all || l == now ? delete l.lock : (l.lock = true);
  layersDone();
  say(all ? "All layers are unlocked." : "Only shapes in " + now.n + " can be selected and moved.");
};
$("layn").oninput = (e) => {
  const l = layNow();
  l.n = e.target.value.trim() || "Layer";
  $("list").querySelector('[aria-current="true"] span').textContent = l.n;
  later();
};
$("hide").onclick = () => {
  const n = selO();
  if (!n.length) return;
  hide(solo ? wholeOf(n[0]) : n, true);
  say("Hidden while you work. It comes back when you render. Press the eye in the list to show it.");
};
