"use strict";
// ---------- scenes that an AI has written ----------
// An AI makes fewer mistakes with short names than with hundreds of numbers, so a scene file can also have:
//   "w": "Meadow"                      a world by its name, or { "use": "Meadow", … } to change some of it
//   "mat": "Gold"                      a material, or { "use": "Gold", … }
//   { "type": "fx", "fx": "smoke" }    an effect with its usual size and colors
//   { "add": "Pine", "p": … }          a ready object or person, with p in the middle of its underside
// easy() makes ordinary shapes of them before clean(). The AI reads about it in docs/ai.md.
// Changes scene S, and gives a list of what was wrong, in words that the AI can use to correct it
function easy(S) {
  const wrong = [],
    names = (list) => Object.keys(list).join(", "),
    // the name as it is written in the list, whether it has large or small letters
    find = (list, name, what) => {
      const k = Object.keys(list).find((k) => k.toLowerCase() == String(name).toLowerCase());
      if (k == null) wrong.push(`There is no ${what} "${name}". Use one of these: ${names(list)}.`);
      return k;
    },
    known = (q, k, list, what) => {
      if (q[k] != null) q[k] = find(list, q[k], what) ?? q[k];
    },
    colors = (q, keys) => {
      for (const k of keys) if (q[k] != null && !hx6(q[k])) wrong.push(`"${q[k]}" is not a color. Write it as #rrggbb.`);
    },
    // a name, or an object with `use` and what is different
    using = (q, list, what) => {
      const { use, ...more } = typeof q == "string" ? { use: q } : q || {};
      return use == null ? more : { ...list[find(list, use, what)], ...more };
    },
    people = { Person: {}, ...PEOPLE };
  let g = Math.max(0, ...S.o.map((o) => (o?.g > 0 ? o.g : 0)));
  function ready(o) {
    const n = find({ ...PARTS, ...people }, o.add, "object or person");
    if (!n) return [];
    g++;
    let a;
    if (Object.hasOwn(PARTS, n)) a = PARTS[n].saved ? readSaved(PARTS[n].saved).o : build(n, g);
    else if (!hasBody()) return [];
    else if (people[n].saved) a = readSaved(people[n].saved).o;
    else {
      const who = { ...people[n], ...o.who };
      for (const [k, list] of Object.entries({ hair: HAIR, top: TOPS, low: LOWS, shoe: SHOES, face: FACES })) known(who, k, list, k);
      colors(who, ["skin", "hairC", "topC", "lowC", "shoeC", "eyeC"]);
      a = person(cleanWho(who), g, n, o.pose == null ? "Stand" : (find(POSES, o.pose, "pose") ?? "Stand"));
      move(a, 0, -lowest(a), 0);
    }
    const p = v3(o.p, -200, 200, 0),
      k = num(o.size, 0.01, 50, 1),
      R = rotOf({ rx: num(o.rx, -360, 360, 0), ry: num(o.ry, -360, 360, 0), rz: num(o.rz, -360, 360, 0) });
    for (const q of a) {
      q.p = turn3(R, q.p).map((v, i) => v * k + p[i]);
      q.s = q.s.map((v) => v * k);
      Object.assign(q, anglesOf(mul3(R, rotOf(q))), { g, gn: n });
      delete q.id; // clean() gives it a new one
    }
    return a;
  }
  const shapes = (a) =>
    a.flatMap((o) => {
      if (!o || typeof o != "object") return [];
      if (o.add != null) return ready(o);
      known(o, "type", TY, "type");
      if (o.type == null) wrong.push('A shape needs "type" or "add".');
      if (Number.isFinite(o.s)) o.s = [o.s, o.s, o.s];
      if (typeof o.fx == "string") {
        const k = find(FX, o.fx, "effect");
        if (!k) return [];
        o = { ...fxObj(k), id: o.id, ...o, fx: fx0(k) };
      }
      if (o.mat != null) {
        o.mat = using(o.mat, MATS, "material");
        known(o.mat, "tex", TX, "pattern");
        known(o.mat, "bump", BUMPS, "bump");
        colors(o.mat, ["a", "b", "c"]);
      }
      colors(o, ["lc"]);
      for (const k of ["scat", "melt"]) if (Array.isArray(o[k]?.of)) o[k].of = shapes(o[k].of);
      return [o];
    });
  S.w = using(S.w, WORLDS, "world");
  known(S.w, "sky", SKIES, "sky");
  known(S.w, "floor", FL, "floor");
  colors(S.w, ["fa", "fb", "pcol", "top", "mid", "low", "sunc"]);
  S.o = shapes(S.o);
  if (S.o.length > MAX_SHAPES) wrong.push(`The scene has ${S.o.length} shapes, and there is room for ${MAX_SHAPES}. Ready objects are many shapes each. Use "scat" for many copies.`);
  return [...new Set(wrong)];
}
