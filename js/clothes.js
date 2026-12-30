"use strict";
// ---------- clothes of one's own ----------
// Any model can be worn. It is an ordinary shape in the group of the person, with `worn`: how the person
// stood when it was put on, and where it was, both seen from the hips. From that every point of it is tied to
// the body near it, so it bends with the arms and legs and fits another age. Only the program has the buttons.
const MAX_WORN = 60000, // triangles
  BINDS = new Map(); // the clothes that were tied last
const round4 = (v) => Math.round(v * 1e4) / 1e4;
// how the pieces of a person stand, seen from the hips, as { M, f } for bonesOf()
function standOf(hips, by) {
  const T = flip3(rotOf(hips));
  return {
    f: round4(hips.s[1] / formOf(hips.who).at.hips.s[1]),
    M: Object.fromEntries(BODY.pieces.map((k) => [k, { R: mul3(T, rotOf(by.get(k))).map(round4), p: turn3(T, sub3(by.get(k).p, hips.p)).map(round4) }])),
  };
}
// what moves the points of each piece of the body: p in the model goes to A p + d
function bonesOf(w, M, f) {
  const { u, at } = formOf(w);
  return BODY.pieces.map((k) => {
    const q = at[k],
      A = mul3(M[k].R, q.A).map((v) => v * u * f),
      j = turn3(M[k].R, sub3(q.J, q.c)).map((v, i) => M[k].p[i] + v * f);
    return { A, d: sub3(j, turn3(A, q.j)) };
  });
}
// all the triangles of the body and the suit, and where their points are
let onBody;
function bodyPoints(w, B) {
  const D = bodyData(),
    V = formOf(w).V;
  onBody ||= { T: [...D.parts.tights, ...D.parts.skin], ids: [...new Set([...D.parts.tights, ...D.parts.skin])] };
  const P = new Float32Array(D.up.length * 3);
  for (const i of onBody.ids)
    for (let q = 0; q < 4; q++) {
      const g = D.bones[i * 8 + 4 + q] / 255;
      if (!g) continue;
      const { A, d } = B[D.bones[i * 8 + q]];
      for (let c = 0; c < 3; c++) P[i * 3 + c] += g * (A[c * 3] * V[i * 3] + A[c * 3 + 1] * V[i * 3 + 1] + A[c * 3 + 2] * V[i * 3 + 2] + d[c]);
    }
  return P;
}
// evens out the numbers in a, `n` for each point, between points that share a side
function blend(T, a, n, times) {
  for (; times--; ) {
    const s = new Float32Array(a.length),
      many = new Uint16Array(a.length / n);
    for (let t = 0; t < T.length; t++) {
      const i = T[t],
        j = T[t % 3 == 2 ? t - 2 : t + 1];
      for (let k = 0; k < n; k++) {
        s[i * n + k] += a[j * n + k];
        s[j * n + k] += a[i * n + k];
      }
      many[i]++;
      many[j]++;
    }
    for (let i = 0; i < many.length; i++) if (many[i]) for (let k = 0; k < n; k++) a[i * n + k] = (a[i * n + k] + s[i * n + k] / many[i]) / 2;
  }
  return a;
}
// Ties garment o to the body: { T: its points, W: how much each piece moves them, rest: where they are on the
// model, near and far: the four closest points of the body, and how much each counts }
function tied(o) {
  const { who, f, M, p, R, s, out = 0 } = o.worn,
    key = JSON.stringify([o.type, o.mesh, o.edge, o.turn, o.land, o.twist, o.curve, o.worn]);
  let Q = BINDS.get(key);
  if (Q) return Q;
  const D = made(o) || (o.type == "mesh" && MESH[o.mesh]),
    tris = D ? D.P : baseTris(o),
    ids = new Map(),
    X = [],
    T = new Uint32Array(tris.length / 3);
  for (let i = 0; i < T.length; i++) {
    const q = [0, 1, 2].map((k) => tris[i * 3 + k]),
      k = q.map((v) => Math.round(v * 1e4)).join();
    if (!ids.has(k)) {
      ids.set(k, X.length / 3);
      X.push(...turn3(R, q.map((v, c) => v * s[c])).map((v, c) => v + p[c]));
    }
    T[i] = ids.get(k);
  }
  const B = bonesOf(who, M, f),
    P = bodyPoints(who, B),
    N = outOf(onBody.T, P),
    bones = bodyData().bones,
    size = formOf(who).u * f, // 1 in the model
    n = X.length / 3,
    m = BODY.pieces.length,
    W = new Float32Array(n * m),
    near = new Uint32Array(n * 4),
    far = new Float32Array(n * 4),
    // the points of the body in boxes, so only those close by are looked at
    cell = size * 0.5,
    grid = new Map(),
    box = (a, b, c) => (a + 500) * 1e6 + (b + 500) * 1e3 + c + 500;
  for (const i of onBody.ids) {
    const k = box(...[0, 1, 2].map((c) => Math.floor(P[i * 3 + c] / cell)));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  for (let v = 0; v < n; v++) {
    const x = X.slice(v * 3, v * 3 + 3),
      at = x.map((q) => Math.floor(q / cell));
    let best = [];
    for (let r = 0; r < 40; r++) {
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++)
          for (let c = -r; c <= r; c += Math.abs(a) == r || Math.abs(b) == r ? 1 : 2 * r || 1)
            for (const i of grid.get(box(at[0] + a, at[1] + b, at[2] + c)) || []) {
              const d = (P[i * 3] - x[0]) ** 2 + (P[i * 3 + 1] - x[1]) ** 2 + (P[i * 3 + 2] - x[2]) ** 2;
              if (best.length < 4 || d < best[3][0]) {
                best.push([d, i]);
                best.sort((a, b) => a[0] - b[0]);
                best.length = Math.min(best.length, 4);
              }
            }
      if (best.length == 4 && best[3][0] <= (r * cell) ** 2) break;
    }
    if (!best.length) best = [[1, onBody.ids[0]]];
    const all = best.reduce((q, [d]) => q + 1 / (d + 1e-6), 0);
    best.forEach(([d, i], k) => {
      near[v * 4 + k] = i;
      const g = (far[v * 4 + k] = 1 / (d + 1e-6) / all);
      for (let q = 0; q < 4; q++) W[v * m + bones[i * 8 + q]] += (g * bones[i * 8 + 4 + q]) / 255;
    });
    // What is inside the body comes out, and what lies deeper stays below the rest of the cloth
    const [, i] = best[0],
      nn = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]],
      deep = dot3(sub3(x, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), nn) / size,
      skin = 0.06,
      soft = 0.05,
      to = deep < skin + soft ? skin + soft * Math.exp((deep - skin - soft) / soft) : deep;
    for (let c = 0; c < 3; c++) X[v * 3 + c] += nn[c] * (to - deep + out) * size;
  }
  blend(T, W, m, 6);
  const rest = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const A = new Array(9).fill(0),
      d = [0, 0, 0];
    let all = 0;
    for (let k = 0; k < m; k++) all += W[v * m + k];
    for (let k = 0; k < m; k++) {
      const g = (W[v * m + k] /= all || 1);
      if (!g) continue;
      for (let c = 0; c < 9; c++) A[c] += g * B[k].A[c];
      for (let c = 0; c < 3; c++) d[c] += g * B[k].d[c];
    }
    rest.set(solve3(A, sub3(X.slice(v * 3, v * 3 + 3), d)), v * 3);
  }
  const uv = o.type == "mesh" && !isBent(o) ? MESH[o.mesh].skin : null;
  Q = { key, T, W, rest, near, far, form: formOf(who), skin: uv && { pic: uv.pic, uv: uv.uv } };
  BINDS.set(key, Q);
  if (BINDS.size > 40) BINDS.delete(BINDS.keys().next().value);
  return Q;
}
// x where A x = b
function solve3(A, b) {
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
    [r, s, t] = [A.slice(0, 3), A.slice(3, 6), A.slice(6, 9)],
    st = cross(s, t),
    tr = cross(t, r),
    rs = cross(r, s),
    det = dot3(r, st);
  // twisted so much that it is flat: leave it where it is
  if (Math.abs(det) < 1e-12) return b;
  return [0, 1, 2].map((i) => (st[i] * b[0] + tr[i] * b[1] + rs[i] * b[2]) / det);
}
// the triangles of garment Q on person w, who stands as in M, seen from the hips
function wornOn(Q, w, M, f) {
  const F = formOf(w),
    B = bonesOf(w, M, f),
    m = BODY.pieces.length,
    n = Q.rest.length / 3,
    P = new Float32Array(n * 3),
    // how far another body is from the one it was tied to
    move = new Float32Array(n * 3);
  if (F != Q.form) {
    for (let v = 0; v < n; v++)
      for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) move[v * 3 + c] += Q.far[v * 4 + k] * (F.V[Q.near[v * 4 + k] * 3 + c] - Q.form.V[Q.near[v * 4 + k] * 3 + c]);
    blend(Q.T, move, 3, 4);
  }
  for (let v = 0; v < n; v++) {
    const [x, y, z] = [0, 1, 2].map((c) => Q.rest[v * 3 + c] + move[v * 3 + c]);
    for (let k = 0; k < m; k++) {
      const g = Q.W[v * m + k];
      if (g < 1e-4) continue;
      const { A, d } = B[k];
      for (let c = 0; c < 3; c++) P[v * 3 + c] += g * (A[c * 3] * x + A[c * 3 + 1] * y + A[c * 3 + 2] * z + d[c]);
    }
  }
  const out = new Array(Q.T.length * 3);
  Q.T.forEach((v, i) => {
    for (let c = 0; c < 3; c++) out[i * 3 + c] = P[v * 3 + c];
  });
  return out;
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
    },
  };
}
// ---------- putting on and taking off ----------
const wearers = () => S.o.filter((o) => o.who && o.limb && !o.limb.up),
  wornBy = (hips) => S.o.filter((o) => o.worn && o.g == hips.g);
let wearer = 0; // the hips of the person that clothes are for
// where clothes go, as a test of a point on the body, see bodyData(), and which side decides the size
const PLACES = {
  top: ["Upper body", (D, i) => D.up[i] > 0.02 && D.up[i] < 1.02 && D.arm[i] < 0.3, 1],
  low: ["Lower body", (D, i) => D.arm[i] < 0 && D.up[i] < 0.22 && D.leg[i] < 1.9, 1],
  all: ["Whole body", (D, i) => D.up[i] < 1.02 && D.leg[i] < 1.9, 1],
  head: ["Head", (D, i) => D.up[i] > 1.25 && D.arm[i] < 0, 0],
  feet: ["Feet", (D, i) => D.leg[i] > 1.85, 2],
};
// Gives the shapes n the size and place of a part of the body, and turns them the same way
function fitTo(n, hips, k) {
  const [, on, side] = PLACES[k],
    by = new Map(limbsOf(hips).map((o) => [o.limb.k, o])),
    { M, f } = standOf(hips, by),
    P = bodyPoints(hips.who, bonesOf(hips.who, M, f)),
    D = bodyData(),
    R = rotOf(hips),
    H = headOf(R),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  // measured straight ahead of the person
  turnBy(n, midB(bnds(n)), flip3(headOf(rotOf(n[0]))));
  for (const i of onBody.ids)
    if (on(D, i))
      turn3(flip3(H), turn3(R, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])).forEach((v, c) => {
        lo[c] = Math.min(lo[c], v);
        hi[c] = Math.max(hi[c], v);
      });
  const b = bnds(n),
    big = ((hi[side] - lo[side]) / (b[1][side] - b[0][side] || 1)) * 1.04,
    c = midB(b),
    to = turn3(H, midB([lo, hi])).map((v, i) => v + hips.p[i]);
  for (const o of n) {
    o.p = o.p.map((v, i) => c[i] + (v - c[i]) * big);
    o.s = o.s.map((v) => v * big);
  }
  turnBy(n, c, H);
  move(n, ...to.map((v, i) => v - c[i]));
}
const trisIn = (o) => (made(o)?.P || (o.type == "mesh" ? MESH[o.mesh].P : baseTris(o))).length / 9;
function putOn(n, hips) {
  if (n.reduce((s, o) => s + trisIn(o), 0) > MAX_WORN) return say(`Clothes can have at most ${MAX_WORN.toLocaleString("en")} triangles. Use Simplify under Shape first.`);
  const by = new Map(limbsOf(hips).map((o) => [o.limb.k, o]));
  if (!BODY.pieces.every((k) => by.has(k))) return say("Something is missing on this person, so they cannot wear it.");
  const { M, f } = standOf(hips, by),
    T = flip3(rotOf(hips)),
    name = ((n.length > 1 && n[0].gn) || n[0].n || nameOf(n[0])).slice(0, 30),
    set = Math.max(0, ...S.o.map((o) => o.worn?.set || 0)) + 1;
  for (const o of n) {
    delete o.at;
    o.worn = { n: name, set, who: copy(hips.who), f, M: copy(M), p: turn3(T, sub3(o.p, hips.p)).map(round4), R: mul3(T, rotOf(o)).map(round4), s: [...o.s] };
    Object.assign(o, { g: hips.g, gn: hips.gn, l: hips.l });
  }
  plainPick();
  sel = hips.id;
  openS.add("Clothes");
  settle();
  say(name + " is on. It follows the body now. You find it under Clothes.");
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
  if (!APP || !hasBody() || n.some((o) => o.limb || o.worn || o.type == "fx" || isScat(o) || o.land)) return;
  const who = wearers();
  if (!who.length) return;
  if (!who.some((o) => o.id == wearer)) wearer = who.at(-1).id;
  const D = sec(F, "Wear", "Wear as clothes"),
    hips = () => who.find((o) => o.id == wearer);
  D.append(el("p", { textContent: "Choose where it goes, move and size it until it fits, and put it on. If it has its arms out, give the person the pose Arms out first." }));
  pick(D, "Person", Object.fromEntries(who.map((o, i) => [o.id, i + 1 + ". " + (o.gn || "Person")])), () => wearer, (v) => (wearer = +v), true);
  pick(D, "Fit to", { "": "Choose …", ...Object.fromEntries(Object.entries(PLACES).map(([k, [t]]) => [k, t])) }, () => "", (k) => k && fitTo(n, hips(), k));
  D.append(el("button", { textContent: "Put on", className: "hot", onclick: () => busy || putOn(n, hips()) }));
}
// what a person wears, in the panel
function closetUI(D, hips) {
  D.append(h2("Your own clothes"));
  for (const a of Object.values(Object.groupBy(wornBy(hips), (o) => o.worn.set))) {
    const { n } = a[0].worn;
    D.append(
      el("p", { textContent: n }),
      el(
        "div",
        { className: "two" },
        el("button", { textContent: "Take off", onclick: () => busy || takeOff(a, hips) }),
        el("button", { textContent: "Save to My clothes", onclick: () => busy || keepCloth(n, a) }),
      ),
    );
    slider(D, "Looser", 0, 1, 0.02, () => a[0].worn.out || 0, (v) => a.forEach((o) => (o.worn.out = cl(v, 0, 2))));
  }
  if (closet.length) {
    pick(D, "My clothes", { "": "Choose …", ...Object.fromEntries(closet.map((n) => ["c " + n, n])) }, () => "", (k) => k && wearSaved(k.slice(2), hips));
    pick(D, "Delete", { "": "Choose …", ...Object.fromEntries(closet.map((n) => ["c " + n, n])) }, () => "", (k) => k && dropCloth(k.slice(2)), true);
  }
  D.append(
    el("button", {
      textContent: "Upload clothes",
      onclick() {
        if (busy) return;
        wearer = hips.id;
        wardrobe.click();
      },
    }),
    el("p", { textContent: "Any model can be clothes: a jacket, a hat or something you made here. Select it and open Wear as clothes under Shape." }),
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
