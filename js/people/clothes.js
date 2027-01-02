"use strict";
// ---------- clothes of one's own ----------
// Any model can be worn. It is an ordinary shape in the group of the person, with `worn`: how the person
// stood when it was put on, and where it was, both seen from the hips. From that every point of it is tied to
// the body near it, so it bends with the arms and legs and fits another age. Only the program has the buttons. The guide for
// those who make clothes is docs/clothes.md.
const MAX_WORN = 60000, // triangles
  BINDS = new Map(); // the clothes that were tied last
const round4 = (v) => Math.round(v * 1e4) / 1e4;
let bindN = 0;
// Ties garment o to the body it was put on: { key, id: its number for body_worn(), skin }
function tied(o) {
  const { who, f, M, p, R, s, out = 0, over = 0, fit } = o.worn,
    key = JSON.stringify([o.type, o.mesh, o.edge, o.turn, o.land, o.twist, o.curve, o.worn]);
  let Q = BINDS.get(key);
  if (Q) return Q;
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    uv = o.type == "mesh" && !isBent(o) ? MESH[o.mesh].skin : null,
    id = ++bindN;
  askBody("body_tie", [], [...whoLists(who), standList(M), F64.from(D ? D.P : baseTris(o)), [...p, ...R, ...s, out, over, isUnder(o) ? 1 : 0, fit?.on == "bust" ? 1 : 0]], [id, f]);
  Q = { key, id, skin: uv && { pic: uv.pic, uv: uv.uv } };
  BINDS.set(key, Q);
  if (BINDS.size > 40) {
    const [old] = BINDS.values();
    BINDS.delete(old.key);
    PEOPLE_RUST.body_untie(old.id);
  }
  return Q;
}
const canWear = (o) => !!o.worn && hasBody() && BODY.pieces.every((k) => o.worn.M[k]) && (o.type != "mesh" || !!MESH[o.mesh]);
function cleanWorn(q) {
  if (!q || typeof q != "object") return {};
  const nine = (a) => Array.from({ length: 9 }, (_, i) => num(a?.[i], -1.01, 1.01, i % 4 ? 0 : 1));
  return {
    worn: {
      n: String(q.n || "Clothes").slice(0, 30),
      set: Math.round(num(q.set, 1, 1e9, 1)),
      who: cleanWho(Object(q.who)),
      f: num(q.f, 0.01, 100, 1),
      M: Object.fromEntries(
        Object.entries(Object(q.M))
          .filter(([k]) => LIMB.test(k))
          .slice(0, 30)
          .map(([k, v]) => [k, { R: nine(v?.R), p: v3(v?.p, -200, 200, 0) }]),
      ),
      p: v3(q.p, -200, 200, 0),
      R: nine(q.R),
      s: v3(q.s, 1e-5, 200, 1),
      ...(q.out ? { out: num(q.out, 0, 2, 0) } : {}),
      ...(q.over ? { over: num(q.over, 0, 0.5, 0) } : {}),
      ...(q.raw && q.fit
        ? {
            raw: { p: v3(q.raw.p, -200, 200, 0), R: nine(q.raw.R), s: v3(q.raw.s, 1e-5, 200, 1) },
            fit: {
              on: Object.hasOwn(PLACES, q.fit.on) ? q.fit.on : "top",
              size: num(q.fit.size, 0.2, 5, 1),
              ...Object.fromEntries(["side", "up", "ahead"].map((k) => [k, num(q.fit[k], -5, 5, 0)])),
              ...Object.fromEntries(["turn", "tip"].map((k) => [k, num(q.fit[k], -360, 360, 0)])),
            },
          }
        : {}),
    },
  };
}
// ---------- putting on and taking off ----------
const wearers = () => S.o.filter((o) => o.who && o.limb && !o.limb.up),
  wornBy = (hips) => S.o.filter((o) => o.worn && o.g == hips.g);
let wearer = 0; // the hips of the person that clothes are for
// where clothes go. is_there() in rust/src/body/clothes.rs knows which points of the body that is
const PLACES = {
  top: "Upper body",
  low: "Lower body",
  all: "Whole body",
  hat: "On top of the head",
  head: "Around the head",
  feet: "Feet",
  // underwear, only for grown-ups
  bust: "Bra",
  hips: "Hips",
};
const isUnder = (o) => /^(bust|hips)$/.test(o.worn?.fit?.on);
// The place that a model is for, from its name, or else from how wide and deep it is
const WORDS = [
  ["bust", /\bbh\b|\bbra\b|bralette/i],
  ["hips", /boxer|brief|truse|underpants|trunks/i],
  ["head", /helmet|hood\b|mask|glasses|goggle|wig|scarf/i],
  ["hat", /hat\b|cap\b|beanie|crown|beret/i],
  ["feet", /shoe|boot|sneaker|sock|sandal|slipper/i],
  ["low", /pant|trouser|jean|shorts\b|skirt|legging/i],
  ["all", /dress|suit|robe|gown|coat|overall|costume|armou?r|kimono/i],
  ["top", /shirt|jacket|top\b|hoodie|sweater|jumper|vest|blouse|tee\b/i],
];
function guessPlace(n) {
  const name = n.flatMap((o) => [o.n, o.gn]).join(" "),
    known = WORDS.find(([, q]) => q.test(name));
  if (known) return known[0];
  const b = bnds(n),
    [w, h, d] = [0, 1, 2].map((k) => b[1][k] - b[0][k] || 1e-6);
  if (d / w > 0.75) return h < 0.6 * Math.max(w, d) ? "feet" : "hat";
  return h / w > 1.7 ? "low" : "top";
}
// the points of the shapes n in the world
const pointsOf = (n) =>
  n.flatMap((o) => {
    const P = made(o)?.P || (o.type == "mesh" ? MESH[o.mesh].P : baseTris(o)),
      R = rotOf(o),
      out = [],
      // enough to know the size, also of a large model
      step = 3 * Math.max(1, Math.floor(P.length / 9000));
    for (let i = 0; i < P.length; i += step) out.push(turn3(R, [0, 1, 2].map((k) => P[i + k] * o.s[k])).map((v, k) => v + o.p[k]));
    return out;
  });
// Puts the garment a in its place on the person, from `raw`, how it was, and `fit`, the choices. The person can
// stand in any pose: the garment is tied to a body that stands straight, with the arms where its sleeves are
function refit(a, hips) {
  const { fit } = a[0].worn,
    who = copy(hips.who),
    way = rotOf({ rx: fit.tip, ry: fit.turn, rz: 0 }),
    n = a.map((o) => {
      const { p, R, s } = o.worn.raw,
        q = { ...o, p: turn3(way, p), s: [...s], ...anglesOf(mul3(way, R)) };
      delete q.worn;
      return q;
    }),
    stand = (deg) => {
      const b = piecesOf(bodyOf(who), { p: bodyOf(who)[0].c, R: ONE, f: 1, rel: relOf({ arm: [0, 0, deg] }) });
      b[0].who = who;
      return standOf(b[0], byPiece(b));
    };
  let { M, f } = stand(8);
  const [q] = askBody("body_fit", [F64], [...whoLists(who), standList(M), F64.from(pointsOf(n).flat()), fit.on], [f, fit.size, fit.side, fit.up, fit.ahead]),
    [big, ...at] = q,
    put = (p) => p.map((v, i) => at[i + 3] + (v - at[i]) * big);
  // the arms are where the sleeves are
  if (at[6] >= 0) ({ M, f } = stand(at[6]));
  a.forEach((o, i) => {
    Object.assign(o.worn, { who, M, f, p: put(n[i].p).map(round4), R: rotOf(n[i]).map(round4), s: n[i].s.map((v) => v * big) });
  });
}
const trisIn = (o) => (made(o)?.P || (o.type == "mesh" ? MESH[o.mesh].P : baseTris(o))).length / 9;
// Ties the shapes n to a person, as garment number `set` with `layers` below it. `body` is the pieces of the person, and
// they are where the shapes are around them. `fit` is where and how large, if not the usual. See putOn() for `on`
function tieOn(n, hips, body, on, set, layers, more) {
  const at = body.find((o) => o.who),
    { M, f } = standOf(at, byPiece(body)),
    T = flip3(rotOf(at)),
    c = midB(bnds(n)),
    name = ((n.length > 1 && n[0].gn) || n[0].n || nameOf(n[0])).slice(0, 30);
  n.forEach((o, i) => {
    delete o.at;
    o.worn = {
      n: name,
      set,
      who: copy(hips.who),
      f,
      M: copy(M),
      p: turn3(T, sub3(o.p, at.p)).map(round4),
      R: mul3(T, rotOf(o)).map(round4),
      s: [...o.s],
      // so what is worn below does not show through
      ...({ bust: { out: 0.08 }, hips: { out: 0.01 } }[on] || {}),
      // edges and waistbands come after the cloth in the file, and lie on top of it. So do clothes on those below
      ...(i || layers ? { over: Math.min(i, 4) * 0.012 + layers * 0.1 } : {}),
      ...(on ? { raw: { p: sub3(o.p, c), R: rotOf(o), s: [...o.s] }, fit: { on, size: 1, side: 0, up: 0, ahead: 0, turn: 0, tip: 0, ...more } } : {}),
    };
    Object.assign(o, { g: hips.g, gn: hips.gn, l: hips.l });
  });
  if (on) refit(n, hips);
  return name;
}
// Puts the shapes n on a person. `on` is a key in PLACES, or null to tie them just as they stand now
function putOn(n, hips, on = guessPlace(n)) {
  if (n.reduce((s, o) => s + trisIn(o), 0) > MAX_WORN) return say(`Clothes can have at most ${MAX_WORN.toLocaleString("en")} triangles. Use Simplify under Shape first.`);
  const by = byPiece(limbsOf(hips));
  if (!BODY.pieces.every((k) => by.has(k))) return say("Something is missing on this person, so they cannot wear it.");
  if (/^(bust|hips)$/.test(on) && !grown(hips.who)) return say("Underwear is only for grown-ups. Everybody younger wears the suit.");
  const set = Math.max(0, ...S.o.map((o) => o.worn?.set || 0)) + 1,
    layers = /^(top|low|all)$/.test(on) ? Math.min(3, new Set(wornBy(hips).map((o) => o.worn.set)).size) : 0,
    name = tieOn(n, hips, limbsOf(hips), on, set, layers);
  plainPick();
  sel = hips.id;
  openS.add("Clothes");
  openS.add("cloth" + set);
  settle();
  say(name + (on ? " is on: " + PLACES[on].toLowerCase() + ". Change where and how large under Clothes in the People tab." : " is on, just as it stood."));
  return true;
}
function takeOff(a, hips) {
  const g = newG(),
    R = rotOf(hips);
  for (const o of a) {
    const { p, R: Q, s, n } = o.worn;
    Object.assign(o, anglesOf(mul3(R, Q)), { p: turn3(R, p).map((v, i) => v + hips.p[i]), s: [...s] });
    delete o.worn;
    delete o.g;
    delete o.gn;
    if (a.length > 1) Object.assign(o, { g, gn: n });
  }
  // beside the person, and not inside
  move(a, bnds(limbsOf(hips))[1][0] - bnds(a)[0][0] + 0.2, 0, 0);
  plainPick();
  sel = a[0].id;
  settle();
  say("It is beside the person now. Undo puts it back on.");
}
// for a model that somebody could wear
function wearUI(F, n) {
  if (!FULL || !hasBody() || n.some((o) => o.limb || o.worn || o.type == "fx" || isCopy(o) || o.land)) return;
  const who = wearers();
  if (!who.length) return;
  if (!who.some((o) => o.id == wearer)) wearer = who.at(-1).id;
  const D = sec(F, "Wear", "Wear as clothes"),
    hips = () => who.find((o) => o.id == wearer);
  if (who.length > 1) pick(D, "Person", Object.fromEntries(who.map((o, i) => [o.id, i + 1 + ". " + (o.gn || "Person")])), () => wearer, (v) => (wearer = +v), true);
  D.append(
    el("button", { textContent: "Put on", className: "hot", onclick: () => busy || putOn(n, hips()) }),
    el("p", { textContent: "It finds its place by itself. If you have placed it on the body already, it can also stay just there:" }),
    el("button", { textContent: "Put on as it stands", onclick: () => busy || putOn(n, hips(), null) }),
  );
}
// Adds a model with add(), which puts it in the scene, and lets the person wear it
async function addWorn(hips, add) {
  const there = new Set(S.o),
    scene = S.id;
  await add();
  const n = S.o.filter((o) => !there.has(o) && o.type != "fx" && !isCopy(o));
  // something else may have been opened, or it was not a model
  if (S.id != scene || !n.length || !S.o.includes(hips)) return;
  putOn(n, hips);
}
// The body of a person as a model, to make clothes around in another program
async function saveBody(hips) {
  const b = piecesOf(bodyOf(hips.who), { p: bodyOf(hips.who)[0].c, R: ONE, f: 1, rel: relOf({ arm: [0, 0, 45] }) });
  b[0].who = hips.who;
  const { M, f } = standOf(b[0], byPiece(b));
  await saveAs("body.obj", textOf(askBody("body_obj", [Uint8Array], [...whoLists(hips.who), standList(M)], [f, ...b[0].p])[0]));
}
// what a person wears, in the panel
function closetUI(D, hips) {
  D.append(h2("Your own clothes"));
  for (const a of Object.values(Object.groupBy(wornBy(hips), (o) => o.worn.set))) {
    const { n, set, fit } = a[0].worn,
      C = sec(D, "cloth" + set, n),
      all = (k) => (v) => {
        for (const o of a) o.worn.fit[k] = v;
        refit(a, hips);
      };
    if (fit) {
      pick(C, "Place", PLACES, () => fit.on, all("on"));
      slider(C, "Size, in %", 50, 200, 1, () => Math.round(a[0].worn.fit.size * 100), (v) => all("size")(cl(v / 100, 0.2, 5)));
      slider(C, "Up", -0.5, 0.5, 0.005, () => a[0].worn.fit.up, all("up"));
      slider(C, "Ahead", -0.5, 0.5, 0.005, () => a[0].worn.fit.ahead, all("ahead"));
      slider(C, "Sideways", -0.5, 0.5, 0.005, () => a[0].worn.fit.side, all("side"));
      const turn = (k, d) => () => {
        if (busy) return;
        all(k)((a[0].worn.fit[k] + d) % 360);
        settle();
      };
      C.append(el("div", { className: "two" }, el("button", { textContent: "Turn it around", onclick: turn("turn", 90) }), el("button", { textContent: "Tip it over", onclick: turn("tip", 90) })));
    }
    slider(C, "Looser", 0, 1, 0.02, () => a[0].worn.out || 0, (v) => a.forEach((o) => (o.worn.out = cl(v, 0, 2))));
    C.append(
      el(
        "div",
        { className: "two" },
        el("button", { textContent: "Take off", onclick: () => busy || takeOff(a, hips) }),
        el("button", { textContent: "Save to My clothes", onclick: () => busy || keepCloth(n, a) }),
      ),
    );
  }
  D.append(
    el("button", {
      textContent: "Upload clothes",
      className: "hot",
      onclick() {
        if (busy) return;
        wearer = hips.id;
        wardrobe.click();
      },
    }),
  );
  const list = (a) => ({ "": "Choose …", ...Object.fromEntries(a.map((n) => ["c " + n, plainName(n)])) }),
    files = project ? project.models.filter((p) => /\.(glb|obj|stl)$/i.test(p)) : [];
  if (files.length) pick(D, "From the project", list(files), () => "", (k) => k && addWorn(hips, () => openPath(k.slice(2), project.models)));
  if (closet.length) {
    const own = { "": "Choose …", ...Object.fromEntries(closet.map((n) => ["c " + n, n])) };
    pick(D, "My clothes", own, () => "", (k) => k && wearSaved(k.slice(2), hips));
    pick(D, "Delete", own, () => "", (k) => k && dropCloth(k.slice(2)), true);
  }
  const G = sec(D, "Sew", "Make your own clothes");
  G.append(
    el("p", { textContent: "Any model can be clothes. Make them around this body in a program such as Blender, save them as GLB, and press Upload clothes. You can also paint them here: press Paint at the top." }),
    el("button", { textContent: "Save this body as a model", onclick: () => busy || saveBody(hips) }),
    el("p", {}, el("a", { href: "https://github.com/GGV7373/Silisium_3D/blob/main/docs/clothes.md", textContent: "Read how to make clothes" })),
  );
}
async function keepCloth(name, a) {
  if (closet.includes(name) && !confirm("Replace " + name + " in My clothes?")) return;
  if (!(await shelve("cloth ", name, copy(a)))) return;
  panel();
  say(name + " is saved. Anybody can wear it, in every scene.");
}
async function wearSaved(name, hips) {
  const a = await unshelve("cloth ", name);
  if (!a || busy || !S.o.includes(hips) || !canAdd(a.length)) return;
  const set = Math.max(0, ...S.o.map((o) => o.worn?.set || 0)) + 1;
  for (const o of a) {
    if (!o.worn) continue;
    o.id = nid++;
    o.worn.set = set;
    S.o.push(Object.assign(o, { g: hips.g, gn: hips.gn, l: hips.l, p: [...hips.p] }));
  }
  settle();
  say(name + " is on.");
}
async function dropCloth(name) {
  if (!confirm("Delete " + name + " from My clothes? People who wear it keep it.")) return;
  await shelf("readwrite", (s) => s.delete("cloth " + name)).catch(() => {});
  await findModels();
  panel();
  say(name + " deleted from My clothes.");
}
