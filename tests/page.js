"use strict";
// Runs inside the page, see browser.test.js
(async () => {
  const log = [],
    bad = [],
    check = (ok, text) => ok || bad.push(text),
    wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    until = async (f, ms = 20000) => {
      for (const t = Date.now(); Date.now() - t < ms; await wait(30)) if (f()) return true;
      return false;
    },
    say = (ok, text) => fetch("/", { method: "POST", body: JSON.stringify({ ok, text }) });
  try {
    // ---------- the preview looks like the ray tracer ----------
    const pic2 = el("canvas", { width: 320, height: 240 }),
      W = 160,
      H = 120,
      LIMIT = [4, 25], // for the average and the largest difference, from 0 to 255
      N = 8, // compared in squares of N x N pixels, since edges are drawn differently
      flat = { refl: 0, glass: 0, blur: 0, gloss: 0.4 },
      quiet = { refl: false, shad: false, clouds: 0, stars: false },
      pic = el("canvas", { width: W, height: H }).getContext("2d", { willReadFrequently: true });
    // the average and the largest difference between them, from 0 to 255
    function differ(w, o, view) {
      load({ name: "test", w: W0({ ...quiet, ...w }), cam: CAM({ yaw: 0, pitch: 12, dist: 7, t: [0, 1.2, 0], ...view }), o });
      K = comp(S);
      const c = cam(S.cam, W / H),
        a = drawHere({ K, W, H, cs: [c], MD: 2, aa: 2 }, 0, H);
      glc.width = W;
      glc.height = H;
      GLS.draw(K, c);
      GLS.sharp();
      GLS.draw(K, c);
      pic.drawImage(glc, 0, 0);
      const b = pic.getImageData(0, 0, W, H).data;
      let sum = 0,
        top = 0;
      for (let y = 0; y < H; y += N)
        for (let x = 0; x < W; x += N)
          for (let k = 0; k < 3; k++) {
            let d = 0;
            for (let j = 0; j < N; j++)
              for (let i = 0; i < N; i++) {
                const q = ((y + j) * W + x + i) * 4 + k;
                d += a.data[q] - b[q];
              }
            d = Math.abs(d) / N / N;
            sum += d;
            top = Math.max(top, d);
          }
      return [sum / ((W * H * 3) / N / N), top];
    }
    const three = (m) => [
        O("sphere", [-2.1, 1, 0], [0.95, 0.95, 0.95], m, 20),
        O("box", [0, 1, 0], [0.8, 0.8, 0.8], m, 30),
        O("cyl", [2.1, 1, 0], [0.8, 1, 0.8], m, 10),
      ],
      mat = (q) => ({ ...MATS.Plastic, ...flat, a: "#e0b040", b: "#204080", ...q }),
      cases = {};
    for (const tex in TX) if (tex != "image" && tex != "own") cases["pattern " + tex] = [{}, three(mat({ tex }))];
    // large letters, since those of a full screen are smaller than a pixel here
    cases["pattern text"] = [{}, three(mat({ tex: "text", words: "READY.\n> LOAD MARS\nFUEL 82%" }))];
    for (const bump in BUMPS) cases["bump " + bump] = [{}, three(mat({ bump }))];
    for (const floor in FL) cases["floor " + floor] = [{ floor }, three(mat())];
    for (const type in TY)
      if (!["mesh", "fx", "land", "scat", "melt", "rope", "part"].includes(type)) cases["shape " + type] = [{}, [O(type, [0, 1.2, 0], [1.2, 1, 0.9], mat(), 25, 15)]];
    cases["under clear water"] = [{ sky: "day", floor: "clear", ...FLOOR0.clear, refl: false }, three(mat()).map((o) => ({ ...o, p: [o.p[0], -0.4, o.p[2]] }))];
    cases["a city far away"] = [{ sky: "night", floor: "none", city: 1 }, []];
    cases["sky with no floor"] = [{ floor: "none", mount: 1, planet: 0.5, paz: 0, palt: 4 }, []];
    // the preview has no shapes in its reflections, so the floor must not mirror the ball
    cases.mirror = [{ refl: true, frefl: 0 }, [O("sphere", [0, 1.5, 0], [1, 1, 1], "Chrome")]];
    cases["blurry mirror with no floor"] = [{ refl: true, floor: "none" }, [O("sphere", [0, 1.5, 0], [1, 1, 1], "Brushed steel")]];
    cases.glow = [{ sky: "night" }, three(mat({ glow: 0.8 }))];
    const spot = { ...O("sphere", [0.5, 4, -2], [0.1, 0.1, 0.1], "Neon"), light: 4, lc: "#ffe0a0", reach: 40, spot: { wide: 40, soft: 0.4 }, rx: 30, rz: 8 };
    for (const through of ["blinds", "window"]) cases["light through " + through] = [{ sky: "night" }, [...three(mat()), { ...spot, spot: { wide: 60, soft: 0.2, through } }]];
    cases["spotlight"] = [{ sky: "night" }, [...three(mat()), spot]];
    const sheet = { ...O("box", [0.5, 3.4, -1.6], [1.2, 0.03, 0.8], "Neon"), light: 3, lc: "#ffe0a0", panel: "bottom", rx: 20, rz: 8 };
    cases["flat lamp"] = [{ sky: "night" }, [...three(mat({ gloss: 1 })), sheet]];
    cases["flat lamp from the side"] = [{ sky: "night" }, [...three(mat()), { ...O("box", [-4.5, 1.2, 0], [0.05, 1, 1.5], "Neon"), light: 4, panel: "right" }]];
    cases["flat lamp in the haze"] = [{ sky: "night", halo: 0.6, floor: "none" }, [sheet]];
    cases["glow around a lamp"] = [{ sky: "night", halo: 0.6 }, [...three(mat()), { ...O("sphere", [0.8, 2.6, -1], [0.2, 0.2, 0.2], mat()), light: 1 }]];
    cases["beam in the haze"] = [{ sky: "night", halo: 0.6 }, [...three(mat()), spot]];
    cases["beam through blinds"] = [{ sky: "night", halo: 0.6, floor: "none" }, [{ ...spot, spot: { wide: 60, soft: 0.2, through: "blinds" } }]];
    cases["oil"] = [{}, three(mat({ oil: 1, a: "#101014" }))];
    for (const shine in SHINES) if (shine != "none") cases["shine " + shine] = [{}, three(mat({ shine, much: 1, tex: "lines", a: "#701818", b: "#d8a94a", refl: 0.1 }))];
    for (const cover in COVERS) if (cover != "none") cases["under " + cover] = [{}, three(mat({ cover, lay: 0.7, a: "#9a9590", refl: 0.1 }))];
    cases["neon flicker"] = [{ sky: "night" }, three(mat({ glow: 1, flick: 0.5 }))];
    cases.haze = [{ haze: 3 }, three(mat())];
    cases.lamp = [{ sky: "night" }, [...three(mat()), { ...O("sphere", [0.8, 2.6, -1], [0.2, 0.2, 0.2], mat()), light: 1 }]];
    cases["lamp settings"] = [{ sky: "night" }, [...three(mat()), { ...O("sphere", [0.8, 2.6, -1], [0.2, 0.2, 0.2], mat()), light: 2, lc: "#ff2040", reach: 7 }]];
    cases["sky with a fade"] = [{ sky: "fade", top: "#102030", mid: "#a03060", low: "#ffd080", floor: "none" }, three(mat())];
    cases["own sky"] = [{ sky: "own", top: "#102030", mid: "#a03060", low: "#ffd080", sunc: "#80ffc0", sunp: 1.6 }, three(mat())];
    // copies, terrain, a melted shape and a normal map
    const kit = [O("box", [0, 0.4, 0], [0.3, 0.4, 0.3], mat({ tex: "stripes" }), 20), O("sphere", [0, 0.9, 0], [0.3, 0.2, 0.3], mat())];
    cases.copies = [{}, [{ ...O("scat", [0, 0, 1], [3, 1, 2], mat()), scat: { ...SCAT(), num: 12, of: kit, size: 1.4 } }]];
    {
      const part = newPart({ n: "Kit", h: [0.5, 0.55, 0.5], of: kit.map((o) => ({ ...o, p: [o.p[0], o.p[1] - 0.55, o.p[2]] })) }),
        one = (x, f, ry, rx) => ({ ...O("part", [x, 1, 0], OWN[part].h.map((v) => v * f), mat(), ry, rx), part });
      cases.parts = [{}, [one(-1.5, 1.4, 20, 0), one(0, 0.8, 70, 30), one(1.5, 1.7, -30, 0)]];
    }
    for (const k in LANDS) cases["terrain " + k] = [{ sky: "day", salt: 60 }, [{ ...O("land", [0, 0.7, 1], [3, 0.7, 2.5], groundMat(k), 20), land: { k, v: 2, n: 2, r: 0.3 } }]];
    cases.melted = [{}, [melted([O("sphere", [-0.7, 1.2, 0], [0.8, 0.8, 0.8], mat()), O("cyl", [0.6, 1.2, 0], [0.5, 0.9, 0.5], mat(), 0, 30)])]];
    {
      const o = melted([O("torus", [0, 1.2, 0], [1.2, 0.3, 1.2], mat(), 0, 60), O("sphere", [0, 1.2, 0], [0.8, 0.8, 0.8], mat())]),
        M = made(o);
      wearTris(o, Array.from(M.P, (v, i) => v * o.s[i % 3]), null);
      o.type = "mesh";
      delete o.melt;
      simplify([o], 0.15, true);
      check(MESH[o.mesh].nm, "no normal map");
      cases["normal map"] = [{}, [o]];
    }
    cases["bent shape"] = [{}, [{ ...O("box", [0, 1.4, 0], [0.5, 1.3, 0.5], mat()), twist: 90, curve: 40 }]];
    // a logo with clear corners, on cloth and on what mirrors and lets light through
    const art = el("canvas", { width: 512, height: 512 }),
      ax = art.getContext("2d");
    ax.fillStyle = "#e02020";
    ax.arc(256, 256, 250, 0, 7);
    ax.fill();
    ax.fillStyle = "#20c040";
    ax.fillRect(256, 60, 120, 160);
    const logo = { src: art.toDataURL(), on: "front", size: 0.8, x: 0.1, y: 0.1, turn: 30 };
    check(await until(() => image(logo.src, LS)), "the logo does not load");
    cases.logo = [{}, three(mat({ logo }))];
    for (const tex of CLOTH) cases["logo on " + tex] = [{}, three(mat({ tex, logo }))];
    // paint, on a ball, on a long box that is turned, and on chrome and glass
    const painted = (o, ...at) => {
      stroke = { paint: new Map() };
      brush = { tool: "paint" };
      for (const [c, size, on] of at) {
        Object.assign(PB, { c, size, force: 1, soft: 0.4 });
        blot(o, on);
      }
      paintEnd();
      stroke = brush = null;
      return o;
    };
    cases.paint = [{}, [
      painted(O("sphere", [-1.6, 1.2, 0], [1, 1, 1], mat({})), ["#d9302a", 0.6, [0, 0, -1]], ["#2f9fd9", 0.4, [0.5, 0.5, -0.7]]),
      painted({ ...O("box", [1.2, 1, 0], [1.4, 0.8, 0.3], mat({})), ry: 25 }, ["#2fa84f", 0.5, [0.4, 0, -1]], ["#f5d327", 0.3, [-0.6, 0.6, -1]]),
    ]];
    cases["paint on chrome and glass"] = [{ refl: true, floor: "none" }, [painted(O("sphere", [-1.2, 1.4, 0], [1, 1, 1], MATS.Chrome), ["#d9302a", 0.7, [0, 0, -1]]), painted(O("box", [1.2, 1.4, 0], [0.9, 0.9, 0.9], { ...MATS.Glass, refl: 0 }), ["#2fa84f", 0.7, [0, 0, -1]])]];
    cases["logo on chrome"] = [{ refl: true, floor: "none" }, [O("box", [0, 1.5, 0], [1, 1, 1], { ...MATS.Chrome, logo })]];
    cases["plain glass"] = [{ floor: "none" }, [O("box", [0, 1.5, 0], [1, 1, 1], { ...MATS.Glass, refl: 0 })]];
    cases["logo on glass"] = [{ floor: "none" }, [O("box", [0, 1.5, 0], [1, 1, 1], { ...MATS.Glass, refl: 0, logo: { ...logo, size: 1 } })]];
    for (const k of ["smoke", "sparks", "confetti", "bubbles"]) cases["effect " + k] = [{}, [fxObj(k)]];
    if (GLS?.ok) {
      const all = Object.entries(cases).map(([n, q]) => [n, ...differ(...q)]);
      // the preview of clear water has no foam and does not bend light, and that of glass shows no inside, so they may differ more
      for (const [n, mean, top] of all) check(mean < LIMIT[0] && top < (/clear|glass/.test(n) ? 70 : LIMIT[1]), `The preview differs from the ray tracer: ${n}, ${mean.toFixed(1)} on average and ${top.toFixed(0)} at most`);
      all.sort((p, q) => q[2] - p[2]);
      log.push(`Preview compared for ${all.length} things. Largest difference: ` + all.slice(0, 3).map(([n, m, t]) => `${n} ${m.toFixed(1)}/${t.toFixed(0)}`).join(", "));
    } else log.push("SKIPPED: this browser has no WebGL2, so the preview is not compared.");

    // ---------- the interface ----------
    window.confirm = () => true;
    view.setPointerCapture = () => {}; // made up pointers cannot be captured
    const press = (text, box = document) => {
        const b = [...box.querySelectorAll("button")].find((b) => b.textContent.trim() == text);
        if (!b) throw Error(`no button "${text}"`);
        b.click();
      },
      point = (type, [x, y], more) =>
        view.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: y, ...more })),
      key = (k, more) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...more })),
      // where point p of the scene is on the screen, in the 3D view
      where = (p) => {
        const [u, v] = proj(cc(), p),
          r = view.getBoundingClientRect();
        return [r.left + ((u + 1) / 2) * r.width, r.top + ((1 - v) / 2) * r.height];
      },
      click = (p) => {
        point("pointerdown", p);
        point("pointerup", p);
      },
      fresh = (o) => {
        load({ name: "test", w: W0(quiet), cam: CAM({ yaw: 0, pitch: 10, dist: 9, t: [0, 1, 0] }), o });
        mark();
        un.length = re.length = 0;
        panel();
      };
    press("3D", $("vb"));
    // every button that adds something
    for (const set of ["Basic", "Small world", "Machines", "Effects"]) {
      press(set, $("sets"));
      for (const b of [...$("add").children]) {
        const n = b.textContent;
        if (n == "Own file" || n == "Text" || n == "Bullet holes") continue;
        fresh([]);
        b.click();
        check(S.o.length > 0, `"${n}" adds nothing`);
        check(selO().length == S.o.length, `"${n}" is not selected`);
        check(un.length == 1, `"${n}" is not one undo step`);
      }
    }
    // selecting, moving and undoing
    const two = () => fresh([O("box", [-2, 1, 0], [1, 1, 1], "Marble"), O("sphere", [2, 1, 0], [1, 1, 1], "Gold")]);
    two();
    click(where([2, 1, 0]));
    check(cur() == S.o[1], "a click does not select the sphere");
    const from = where([2, 1, -0.6]);
    point("pointerdown", from);
    point("pointermove", [from[0] - 30, from[1]]);
    point("pointermove", [from[0] - 60, from[1]]);
    point("pointerup", [from[0] - 60, from[1]]);
    check(S.o[1].p[0] < 1.8 && S.o[0].p[0] == -2, "dragging does not move just the sphere");
    $("undo").click();
    check(S.o[1].p[0] == 2, "undo does not move it back");
    $("redo").click();
    check(S.o[1].p[0] < 1.8, "redo does nothing");
    key("Delete");
    check(S.o.length == 1, "Delete does not delete");
    // the rings turn a shape around x, y and z, and a group as one piece
    for (const group of [false, true])
      for (const i of [0, 1, 2]) {
        two();
        if (group) for (const o of S.o) o.g = 1;
        S.cam.yaw = 35;
        S.cam.pitch = 30;
        sel = S.o[0].id;
        if (!turning) key("t");
        const m = pivot(selO()),
          before = copy(S.o),
          r = view.getBoundingClientRect(),
          all = rings()[i],
          // 45 degrees along the near side, from where no other ring is close
          k0 = all.findIndex(
            (q, k) =>
              k + 12 < all.length &&
              all.slice(k, k + 13).every((p) => p.near) &&
              ringUnder({ clientX: r.left + q.p[0], clientY: r.top + q.p[1] })?.i == i,
          ),
          go = all.slice(k0, k0 + 13).map((q) => [r.left + q.p[0], r.top + q.p[1]]);
        point("pointerdown", go[0]);
        for (const q of go) point("pointermove", q);
        point("pointerup", go.at(-1));
        const want = before.slice(0, group ? 2 : 1);
        spinBy(want, m, i, 45);
        check(
          want.every((o, k) => ["rx", "ry", "rz"].every((a) => Math.abs(o[a] - S.o[k][a]) < 1e-6) && o.p.every((v, j) => Math.abs(v - S.o[k].p[j]) < 1e-6)),
          `the ring ${"XYZ"[i]} does not turn ${group ? "a group" : "a shape"} 45 degrees: ` + JSON.stringify(S.o.map((o) => [o.rx, o.ry, o.rz])) + $("stat").textContent,
        );
        check(un.length == 1, "turning is not one undo step");
      }
    key("t");
    check(!turning && !rings().length && arrows().length, "T does not bring the arrows back");
    // a logo: put on, kept when the surface changes, saved and opened, and removed
    {
      two();
      const f = new DataTransfer();
      f.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><rect width="80" height="20" fill="red"/></svg>'], "logo.svg", { type: "image/svg+xml" }));
      sel = S.o[0].id;
      panel();
      $("logo").files = f.files;
      $("logo").dispatchEvent(new Event("change"));
      check(await until(() => S.o[0].mat.logo), "choosing a logo does nothing");
      check(un.length == 1 && !S.o[1].mat.logo, "a logo is not one undo step on one shape");
      wear(MATS.Denim);
      S.o[0].mat.logo.x = 0.25;
      const m = clean(copy(S)).o[0].mat;
      check(m.tex == "denim" && JSON.stringify(m.logo) == JSON.stringify(S.o[0].mat.logo), "the logo is not saved as it is");
      check(await until(() => image(m.logo.src, LS)), "the saved logo does not load");
      const d = image(m.logo.src, LS),
        a = (x, y) => d[(y * LS + x) * 4 + 3];
      check(a(256, 256) > 250 && a(20, 256) > 250 && !a(256, 100) && !a(256, 400), "the logo lost its shape or clear parts");
      check(!cleanMat({ logo: { src: "https://example.com/x.png" } }).logo, "a logo from the net is let in");
      panel();
      press("Remove logo", $("ft"));
      check(!S.o[0].mat.logo && S.o[0].mat.tex == "denim", "the logo is not removed");
    }
    // bullet holes
    two();
    press("Effects", $("sets"));
    press("Bullet holes", $("add"));
    click(where([-2, 1, -1]));
    click(where([-2.3, 1.3, -1]));
    check(S.o.length == 4 && S.o[3].fx?.k == "hole" && S.o[3].g == S.o[0].g, "no bullet holes in the box");
    key("Escape");
    click(where([2, 1, 0]));
    check(S.o.length == 4, "Esc does not stop the bullet holes");
    // an effect follows the pointer, and a click places it
    // whole pixels are up to 0.3 apart in depth, since the camera looks along the floor
    const near3 = (o, p) => p.every((v, i) => Math.abs(bnds([o]).reduce((s, b) => s + b[i], 0) / 2 - (i == 1 ? o.s[1] : 0) - v) < (i == 1 ? 0.05 : 0.35));
    two();
    sel = null;
    press("Smoke", $("add"));
    const start = S.o[2].p.slice();
    point("pointermove", where([-2, 2, 0]));
    check(near3(S.o[2], [-2, 2, 0]), "the smoke is not on top of the box: " + S.o[2].p);
    point("pointermove", where([0, 0, -2]));
    check(near3(S.o[2], [0, 0, -2]), "the smoke is not on the floor: " + S.o[2].p);
    view.dispatchEvent(new PointerEvent("pointerleave"));
    check(S.o[2].p.every((v, i) => v == start[i]), "the smoke does not go back when the pointer leaves");
    commit();
    point("pointermove", where([1, 0, -2]));
    commit(); // as after zooming on the way
    click(where([0, 0, -2]));
    check(near3(S.o[2], [0, 0, -2]) && cur() == S.o[2] && !placing, "a click does not place the smoke");
    check(un.length == 1, "placing is not one undo step");
    press("Place in the picture");
    point("pointermove", where([-2, 2, 0]));
    key("Escape");
    check(near3(S.o[2], [0, 0, -2]) && !placing && un.length == 1, "Esc does not put the smoke back");
    press("Place in the picture");
    click(where([-2, 2, 0]));
    check(near3(S.o[2], [-2, 2, 0]) && un.length == 2, "the smoke cannot be placed again");
    $("undo").click();
    check(S.o.length == 3 && near3(S.o[2], [0, 0, -2]), "undo does not put the smoke back");
    $("undo").click();
    check(S.o.length == 2, "undo does not take the smoke away");
    two();
    press("Snow", $("add"));
    check(!placing, "snow follows the pointer");
    // electric arcs between two shapes
    two();
    sel = S.o[0].id;
    ms.add(S.o[1].id);
    press("Electric arcs", $("add"));
    check(Math.abs(S.o[2]?.s[0] - 2) < 1e-6, "the arcs do not reach both shapes");
    // the four views: a press in each one finds the shape there
    two();
    $("vb").querySelector('[data-l="q"]').click();
    for (const v of ["t", "f", "s", "p"]) {
      sel = null;
      const [a, b] = AX[v] || [],
        r = v != "p" && OC[v].getBoundingClientRect(),
        k = r && r.height / 2 / OV.s,
        q = v == "p" ? null : [r.left + r.width / 2 + ([-2, 1, 0][a] - OV.c[a]) * k, r.top + r.height / 2 - ([-2, 1, 0][b] - OV.c[b]) * k];
      if (q) {
        check(paneOf({ clientX: q[0], clientY: q[1] }) == v, "the wrong view is under the pointer: " + v);
        click(q);
      } else {
        const g = ov.getBoundingClientRect(),
          [x, y] = proj(cc(), [-2, 1, 0]);
        click([g.left + ((x + 1) / 2) * g.width, g.top + ((1 - y) / 2) * g.height]);
      }
      check(cur() && (v == "s" || cur() == S.o[0]), "a click selects nothing in view " + v);
    }
    // only what is selected can be pressed in the side views
    sel = S.o[1].id;
    onlyB.click();
    {
      const r = OC.f.getBoundingClientRect(),
        k = r.height / 2 / OV.s;
      click([r.left + r.width / 2 + (-2 - OV.c[0]) * k, r.top + r.height / 2 - (1 - OV.c[1]) * k]);
      check(cur() != S.o[0], "a shape that is not shown was selected");
    }
    onlyB.click();
    press("3D", $("vb"));
    // the search and the kinds of effects
    $("look").value = "colu";
    $("look").oninput();
    check($("add").children.length == 1 && $("add").textContent == "Column", "the search does not find Column");
    press("Effects", $("sets"));
    const every = $("add").children.length;
    $("kind").value = "Magic";
    $("kind").onchange();
    check($("add").children.length > 3 && $("add").children.length < every / 2, "the kinds of effects do not work");
    $("kind").value = "";
    $("kind").onchange();
    check($("add").children.length == every && !$("look").value, "the effects do not come back");
    // adding a scene in its original place
    two();
    $("stay").checked = true;
    addScene(clean({ o: [O("box", [3, 1, 4], [1, 1, 1], "Gold")] }), "Test");
    check(S.o.length == 3 && S.o[2].p[0] == 3 && S.o[2].p[2] == 4, "the scene is not in its original place");
    $("stay").checked = false;
    // a lamp that shines but is not in the finished picture
    two();
    Object.assign(S.o[1], { light: 1, unseen: true });
    check(comp(S).o.length == 2 && comp(S, true).o.length == 1 && comp(S, true).lamps.length == 1, "the lamp is not invisible");
    check(clean(copy(S)).o[1].unseen === true, "an invisible lamp is lost when saving");
    // mirror, line up, rows and circles
    two();
    sel = S.o[0].id;
    panel();
    press("To the left");
    check(S.o.length == 3 && Math.abs(S.o[2].p[0] + 4) < 1e-6, "no mirror image to the left");
    check(cur() == S.o[2] && un.length == 1, "the mirror image is not selected, or not one undo step");
    two();
    sel = S.o[0].id;
    ms.add(S.o[1].id);
    S.o[1].p[1] = 3;
    panel();
    const line = [...$("ff").querySelectorAll("select")].find((s) => s.querySelector('[value="1,1"]'));
    line.value = "1,1";
    line.dispatchEvent(new Event("change"));
    check(Math.abs(S.o[1].p[1] - 1) < 1e-6 && S.o[0].p[1] == 1, "the tops are not lined up");
    fresh(build("Column", 1));
    ARR.ring = true;
    ARR.num = 12;
    panel();
    press("Make the circle");
    check(S.o.length == 60 && new Set(S.o.map((o) => o.g)).size == 12 && selO().length == 60, "no ring of 12 columns");
    press("Group");
    check(new Set(S.o.map((o) => o.g)).size == 1, "the ring cannot be grouped");
    // the outline of a turned shape: move, add and remove a point, with mouse and keys
    fresh([O("turn", [0, 1, 0], [0.6, 1, 0.6], "Marble")]);
    sel = S.o[0].id;
    panel();
    {
      const svg = document.querySelector(".turn svg"),
        dot = (i) => svg.querySelectorAll("circle")[i],
        n = S.o[0].turn.p.length,
        go = (type, x, y) => {
          const q = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
          svg.dispatchEvent(new PointerEvent(type, { clientX: q.x, clientY: q.y, pointerId: 1, bubbles: true, cancelable: true }));
        },
        key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })),
        // a made-up pointer cannot be captured
        grab = svg.setPointerCapture;
      svg.setPointerCapture = () => {};
      svg.scrollIntoView();
      go("pointerdown", 1, 0.1);
      go("pointermove", 1.25, 0.1);
      svg.onlostpointercapture();
      check(S.o[0].turn.p.length == n && Math.abs(S.o[0].s[0] - 0.75) < 0.02, "dragging a point does not make the shape wider: " + S.o[0].s);
      go("pointerdown", 1.2, -1.2);
      svg.onlostpointercapture();
      check(S.o[0].turn.p.length == n + 1 && svg.querySelectorAll("circle").length == n + 1, "no new point");
      key("Delete");
      check(S.o.length == 1 && S.o[0].turn.p.length == n, "Delete does not remove the point only");
      dot(2).focus();
      const was = S.o[0].turn.p[3][0],
        x = S.o[0].p[0];
      dot(3).focus();
      key("ArrowRight");
      check(S.o[0].turn.p[3][0] > was && S.o[0].p[0] == x, "the arrow keys do not move the point");
      svg.setPointerCapture = grab;
    }
    // your own sky starts as the sky that was there
    two();
    tab = "world";
    panel();
    {
      const pickSky = [...document.querySelectorAll("select")].find((s) => s.querySelector('[value="arctic"]'));
      pickSky.value = "own";
      pickSky.dispatchEvent(new Event("change"));
      check(S.w.sky == "own" && S.w.top == "#080a33" && S.w.low == "#ffad6b" && S.w.sunp == 1, "your own sky does not start as the old one");
    }
    tab = "form";
    panel();
    // 3D text
    fresh([]);
    press("Basic", $("sets"));
    press("Text", $("add"));
    check($("word").open, "Text does not open its window");
    $("wordt").value = "Bo i";
    $("wordf").requestSubmit();
    check(await until(() => S.o.length == 1), "no text was added");
    {
      const [o] = S.o,
        M = MESH[o.mesh];
      check(o.n == "Bo i" && M.n > 200 && o.s[0] > o.s[1] && o.s[1] > o.s[2], `odd text: ${o.n}, ${M.n} triangles, ${o.s}`);
      K = comp({ w: W0({ floor: "none" }), o: [o] });
      // along the middle: the letters, the holes in them and the space between
      let turns = 0,
        was = false;
      for (let i = 0; i <= 400; i++) {
        const on = findHit(o.p[0] + (i / 200 - 1) * o.s[0] * 1.01, o.p[1] - o.s[1] * 0.35, -20, 0, 0, 1);
        if (on != was) turns++;
        was = on;
      }
      check(turns >= 8 && turns % 2 == 0, "the letters are not separate: " + turns);
    }
    // scatter: one object that follows the terrain, and can be changed, painted and split up
    fresh([]);
    press("Terrain", $("add"));
    check(S.o[0].land.k == "hills" && S.o[0].mat.tex == "ground", "new terrain has no kind or no ground colors");
    Object.assign(S.o[0], { p: [0, 0.5, 0], s: [4, 0.5, 4] });
    S.o[0].land.v = 3;
    const choose = (box, text, value) => {
        const s = [...box.querySelectorAll(".f")].find((f) => f.textContent.startsWith(text)).querySelector("select");
        s.value = value ?? [...s.options].at(-1).value;
        s.dispatchEvent(new Event("change"));
      },
      slide = (box, text, v) => {
        const i = [...box.querySelectorAll(".f")].find((f) => f.textContent.startsWith(text)).querySelector("input");
        i.value = v;
        i.dispatchEvent(new Event("input"));
      };
    panel();
    choose($("ff"), "Kind", "dunes");
    check(S.o[0].land.k == "dunes" && Math.abs(bnd(S.o[0])[0][1]) < 1e-6, "the kind of terrain does not change, or it leaves the floor");
    slide($("ff"), "Roughness", 0.8);
    check(S.o[0].land.r == 0.8, "Roughness does nothing");
    {
      // how high it is close to the edge
      const edge = () => Math.max(...Array.from({ length: 41 }, (_, i) => landY(landHeights(S.o[0].land), i / 20 - 1, 0.95))) + 1,
        was = edge();
      check(!("slope" in clean(copy(S)).o[0].land), "old terrain gets soft edges");
      slide($("ff"), "Soft edges", 1);
      check(edge() < was * 0.1 && clean(copy(S)).o[0].land.slope == 1, "the edges are not soft, or it is lost when saving: " + [was, edge()]);
      slide($("ff"), "Soft edges", 0);
      check(edge() == was, "the edges are not as before");
    }
    const rocks = build("Pine", 2);
    for (const q of rocks) q.p = [q.p[0] * 0.3 + 20, q.p[1] * 0.3, q.p[2] * 0.3];
    for (const q of rocks) q.s = q.s.map((v) => v * 0.3);
    S.o.push(...rocks);
    sel = rocks[0].id;
    panel();
    commit();
    un.length = 0;
    choose($("ff"), "Scatter over", S.o[0].id);
    commit();
    {
      const q = cur(),
        L = () => spread(q);
      check(isScat(q) && S.o.length == 2 + rocks.length && un.length == 1, "scatter is not one object and one undo step");
      check(pinned(q) && L().n == 40, "wrong number of copies: " + L().n);
      const y = L().at[1];
      slide($("ff"), "Copies", 90);
      check(L().n > 60 && $("ff").textContent.includes(L().n + " copies"), "Copies does nothing");
      S.o[0].s[1] *= 2;
      S.o[0].p[1] *= 2;
      check(Math.abs(L().at[1] - y) > 1e-3, "the copies do not follow the terrain");
      // a click on a copy selects them all, and a drag does not move them
      const top = [0, 1, 2].map((k) => L().at[k]);
      S.cam.pitch = 50;
      sel = null;
      click(where([top[0], top[1] + 0.25 * L().at[3], top[2]]));
      check(cur() == q, "a click does not select the copies");
      check(!arrows().length && !canSize([q]), "copies on terrain have handles");
      // the preview draws them, also when they are many
      const seen = () => {
        GLS.draw(quick(inView()), cam(S.cam, 4 / 3));
        const g = pic2.getContext("2d");
        g.drawImage(glc, 0, 0, 320, 240);
        return g.getImageData(0, 0, 320, 240).data;
      };
      if (GLS?.ok) {
        const a = seen();
        q.off = true;
        const b = seen();
        delete q.off;
        q.scat.num = 1000;
        const c = seen(),
          off = (p, r) => p.reduce((s, v, i) => s + (Math.abs(v - r[i]) > 20), 0);
        check(off(a, b) > 300 && off(c, a) > 300, `the preview does not show the copies: ${off(a, b)}, ${off(c, a)}`);
        q.scat.num = 90;
      }
      // saved and opened again, with new ids
      S.o.reverse();
      const k = clean(copy(S)),
        z = k.o.find(isScat);
      check(k.o.find((o) => o.id == z.scat.on[0])?.type == "land" && z.scat.of.length == rocks.length, "a saved scatter loses its terrain");
      check(spread(z, k.o).n == L().n, "a saved scatter looks different");
      S.o.reverse();
      // painting away and back
      const all = L().n;
      sel = q.id;
      panel();
      press("Clear away");
      BR.size = 2;
      const [x, z0] = [0, 0],
        spot = where([x, S.o[0].p[1], z0]);
      point("pointermove", spot);
      check(brushAt && brushRing().length == 49, "the brush does not show");
      point("pointerdown", spot);
      point("pointerup", spot);
      check(L().n < all && q.scat.mask, "nothing is cleared away");
      press("Let them grow");
      BR.size = 3; // the edge of the brush is soft
      point("pointerdown", spot);
      point("pointerup", spot);
      check(L().n == all, `they do not grow back: ${L().n} of ${all}`);
      key("Escape");
      check(!brush, "Esc does not stop the brush");
      press("Clear all");
      check(L().n == 0, "Clear all leaves copies");
      press("Fill all");
      check(L().n == all, "Fill all does not bring them back");
      // on the floor when the terrain is deleted
      sel = S.o[0].id;
      del();
      check(!pinned(q) && L().n > 0 && Math.abs(L().at[1]) < 1e-9, "the copies do not land on the floor");
      sel = q.id;
      q.scat.num = 5;
      panel();
      press("Make separate shapes");
      check(!S.o.some(isScat) && S.o.length == rocks.length * 6, "the copies are not separate");
    }
    // raising and lowering terrain
    fresh([]);
    press("Terrain", $("add"));
    Object.assign(S.o[0], { p: [0, 0.5, 0], s: [4, 0.5, 4], land: { k: "plain", v: 1, n: 3, r: 0.5 } });
    S.cam.pitch = 45;
    commit();
    un.length = 0;
    panel();
    press("Raise");
    {
      const at = where([0, 0.05, 0]),
        high = () => landY(landHeights(S.o[0].land), 0, 0),
        y = high();
      point("pointerdown", at);
      check(await until(() => high() > y + 0.6, 4000), "the terrain does not rise while the button is down");
      point("pointerup", at);
      const up = high();
      check(up > y + 0.5 && un.length == 1, "raising is not one undo step");
      check(clean(copy(S)).o[0].land.h == S.o[0].land.h, "the painting is lost when saving");
      press("Lower");
      const p2 = where([0, S.o[0].p[1] + up * S.o[0].s[1], 0]);
      point("pointerdown", p2);
      point("pointerup", p2);
      check(high() < up, "the terrain is not lowered");
      press("Remove the painting");
      check(!S.o[0].land.h && Math.abs(high() - y) < 1e-6, "the painting is not removed");
      key("Escape");
    }
    // the picture that comes when nothing changes has every pixel, or it would look grainy
    touch();
    check((await until(() => glc.className == "off")) && cv.width == ov.width && cv.height == ov.height, "the still preview is grainy or missing");
    fit();
    check(glc.width >= ov.width * (dense ? 2 / Math.min(devicePixelRatio, 2) : 1) - 1, "the moving preview has too few pixels");
    check(!noCrew, "the workers do not draw the still preview");
    // ---------- settings ----------
    {
      const was = { ...SET },
        set = (n, v) => {
          const i = [...$("fset").querySelectorAll("label")].find((l) => l.textContent == n).control;
          i.value = v;
          i.dispatchEvent(new Event("change"));
        };
      $("setb").click();
      check($("prefs").open && $("fset").querySelector("select").options[0].value == "auto", "the settings do not open, or are in the wrong order");
      for (const k in PREFS) check(Object.hasOwn(PREFS[k].o, PREFS[k].d), "the standard value is not a choice: " + k);
      set("Pixels", "0.5");
      const few = glc.width;
      set("Pixels", "2.0");
      check(Math.abs(glc.width - few * 4) < 5 && $("setpx").textContent.includes(glc.width + " × "), "the preview does not get the pixels that are chosen");
      check(await until(() => glc.className == "off" && cv.width == glc.width), "the still preview does not get them");
      const all = cores();
      set("Processor cores", "few");
      check(cores() <= all && cores() >= Math.min(all, 2), "wrong number of cores");
      set("When nothing moves", "off");
      await new Promise((r) => setTimeout(r, 900));
      check(glc.className == "now", "the still preview cannot be turned off");
      set("Large models", "full");
      set("Snap and arrow keys", "1.0");
      check(JSON.parse(localStorage.getItem("silisium-set")).grid == "1.0", "the settings are not kept");
      useSettings({ px: "nonsense", grid: "0.5" });
      check(SET.px == "auto" && SET.grid == "0.5", "a setting that is unknown is not put right");
      $("setstd").click();
      check(Object.keys(PREFS).every((k) => SET[k] == PREFS[k].d), "the standard settings do not come back");
      $("prefs").close();
      useSettings(was);
      keepSettings();
    }
    // the graphics card is lost for a moment
    const lose = glc.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (lose) {
      lose.loseContext();
      check(await until(() => !GLS.ok && !$("nogl").hidden), "nothing tells that the graphics card is lost");
      // until it is back, a coarse picture while something moves
      touch();
      check(await until(() => cv.width == Math.round(wh()[0] / 3), 2000), "no coarse view without the graphics card");
      check(new Set(cx.getImageData(0, 0, cv.width, cv.height).data).size > 20, "the coarse view is empty");
      await wait(50);
      lose.restoreContext();
      // Firefox may need many seconds to compile the shaders again
      check(await until(() => GLS?.ok && $("nogl").hidden, 45000), "the graphics card does not come back");
      touch();
      check(await until(() => glc.className == "off"), "no still preview after the graphics card came back");
    }
    // melting
    fresh([O("sphere", [-0.6, 1, 0], [0.7, 0.7, 0.7], "Gold"), O("cyl", [0.5, 1, 0], [0.4, 0.8, 0.4], "Marble")]);
    sel = S.o[0].id;
    ms.add(S.o[1].id);
    panel();
    press("Melt together");
    check(S.o.length == 1 && S.o[0].type == "melt" && S.o[0].mat.a == MATS.Gold.a && un.length == 1, "the shapes do not melt");
    check(clean(copy(S)).o[0]?.melt.of.length == 2, "a melted shape is lost when saving");
    check(clean(copy(S)).o[0]?.melt.own, "a melted shape gets wider joints when saving");
    delete S.o[0].melt.own;
    check(!("own" in clean(copy(S)).o[0].melt), "an older melted shape changes when opened");
    panel();
    slide($("ff"), "Softness", 0.5);
    check(S.o[0].melt.soft == 0.5 && S.o[0].melt.own, "the softness slider does not work");
    press("Take apart");
    check(S.o.length == 2 && S.o[1].type == "cyl" && Math.abs(S.o[1].p[0] - 0.5) < 1e-6 && Math.abs(S.o[1].s[1] - 0.8) < 1e-6, "the shapes do not come apart");
    // cutting a hole, and making the result simpler
    fresh([O("box", [0, 1, 0], [1, 1, 1], "Marble"), O("sphere", [0, 1, -1], [0.7, 0.7, 0.7], "Gold")]);
    sel = S.o[0].id;
    ms.add(S.o[1].id);
    panel();
    press("Cut the first with the others");
    check(S.o.length == 1 && S.o[0].type == "mesh" && S.o[0].mat.tex == "marble" && un.length == 1, "the box is not cut");
    {
      const n = MESH[S.o[0].mesh].n;
      keepTri = 30;
      press("Simplify");
      check(await until(() => MESH[S.o[0].mesh].n < n * 0.4), "Simplify does nothing");
      $("undo").click();
      $("undo").click();
      check(S.o.length == 2 && S.o[0].type == "box", "undo does not bring the shapes back");
    }
    // points, edges and faces
    {
      const near = (a, b, far = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < far),
        box = () => fresh([O("box", [0, 1, 0], [1, 1, 1], "Marble"), O("sphere", [4, 1, 0], [0.5, 0.5, 0.5], "Gold")]),
        pull = (a, b, more) => {
          point("pointerdown", a, more);
          point("pointermove", mix3([...a, 0], [...b, 0], 0.5).slice(0, 2), more);
          point("pointermove", b, more);
          point("pointerup", b, more);
        },
        // the world places of what is selected
        on = () => {
          const a = editPlaces()[0];
          return Array.from({ length: a.length / 3 }, (_, i) => Array.from(a.subarray(i * 3, i * 3 + 3)));
        },
        start = () => {
          box();
          sel = S.o[0].id;
          panel();
          press("Edit points, edges and faces", $("ff"));
        };
      if (turning) key("t");
      start();
      check(edited() == S.o[0] && S.o[0].type == "box" && !un.length, "editing changes the shape before anything is moved");
      click(where([1, 2, -1]));
      check(edit.on.size == 1 && near(on()[0], [1, 2, -1]), "a click does not select the corner");
      click(where([-1, 2, -1]));
      check(edit.on.size == 1 && near(on()[0], [-1, 2, -1]), "a click does not select another corner");
      point("pointerdown", where([1, 2, -1]), { ctrlKey: true });
      point("pointerup", where([1, 2, -1]), { ctrlKey: true });
      check(edit.on.size == 2, "Ctrl and click does not select more");
      // the green arrow lifts them
      {
        const { a, b } = arrows().find((q) => q.i == 1),
          r = ov.getBoundingClientRect(),
          at = [0, 1].map((i) => [r.left, r.top][i] + a[i] + (b[i] - a[i]) * 0.8);
        pull(at, [at[0], at[1] - 40]);
      }
      const high = on().map((p) => p[1]);
      check(S.o[0].type == "mesh" && high.length == 2 && high[0] > 2.1 && Math.abs(high[0] - high[1]) < 1e-3, "the arrow does not lift the points: " + high);
      check(un.length == 1 && Object.keys(MESH).filter((k) => MESH[k].faces).length < 40, "a drag is not one step, or leaves models behind");
      check(Math.abs(bnd(S.o[0])[0][1]) < 1e-3 && near(S.o[1].p, [4, 1, 0]), "something else moved");
      $("undo").click();
      check(S.o[0].type == "box" && edited() && edit.on.size == 2 && [-1, 1].every((x) => on().some((p) => near(p, [x, 2, -1]))), "undo does not bring the box back, or forgets the selection");
      $("redo").click();
      check(S.o[0].type == "mesh" && on()[0][1] > 2.1, "redo does not lift them again");
      const kept = clean(copy(S)).o[0];
      check(kept.mesh == S.o[0].mesh && usedMesh()[kept.mesh].f, "the faces are not saved");
      key("Delete");
      check(S.o.length == 2 && edit.q[1] < 6 && S.o[0].type == "mesh", "Delete does not take away just the points that are selected");
      // the other kinds
      start();
      press("Faces", $("ff"));
      click(where([0, 1, -1]));
      check(edit.on.size == 1 && on().length == 4 && on().every((p) => Math.abs(p[2] + 1) < 0.01), "a click does not select the front");
      // not in the middle, where the arrow towards the camera is
      pull(where([0.5, 0.4, -1]), where([1.3, 0.4, -1]));
      check(on().every((p) => p[0] > -0.9) && un.length == 1, "a face cannot be dragged");
      $("undo").click();
      slide($("ff"), "Width", 1);
      check(Math.abs(editBox()[1][0] - 0.5) < 1e-3 && Math.abs(bnd(S.o[0])[1][0] - 1) < 1e-3, "the face does not get smaller");
      commit();
      key("t");
      {
        const r = ov.getBoundingClientRect(),
          q = rings()[2].filter((q) => q.near && q.p),
          [a, b] = [q[2], q[14]].map(({ p }) => [r.left + p[0], r.top + p[1]]);
        pull(a, b);
        check(on().some((p) => Math.abs(Math.abs(p[0]) - 0.5) > 0.05) && on().every((p) => Math.abs(p[2] + 1) < 1e-3), "a ring does not turn the face");
      }
      key("t");
      press("Edges", $("ff"));
      check(edit.on.size == 4, "the edges of the face are not selected");
      press("None", $("ff"));
      click(where([0, 2, -1]));
      check(edit.on.size == 1 || edit.on.size == 0, "too many edges are selected");
      press("All", $("ff"));
      check(edit.on.size == 12, "All does not select the edges");
      press("Opposite", $("ff"));
      check(edit.on.size == 0, "Opposite does nothing");
      // extrude: the front comes out, further with the slider, and Undo knows what was selected
      start();
      key("x");
      check(S.o[0].type == "box" && !un.length, "nothing is extruded without a face");
      press("Faces", $("ff"));
      click(where([0, 1, -1]));
      const face = [...edit.on];
      press("Extrude", $("ff"));
      const out = (z) => on().length == 4 && on().every((p) => Math.abs(p[2] - z) < 1e-3),
        counts = () => [...edit.q.subarray(0, 2)].join();
      check(out(-1.5) && counts() == "12,10" && un.length == 1, "Extrude does not pull the face out: " + counts());
      slide($("ff"), "How far", 1);
      check(out(-2) && counts() == "12,10" && Math.abs(bnd(S.o[0])[1][2] - 1) < 1e-3, "How far starts from the wrong place");
      slide($("ff"), "How far", 0);
      check(S.o[0].type == "box" && counts() == "8,6", "extruding by 0 leaves faces behind");
      slide($("ff"), "How far", -0.5);
      check(out(-0.5) && Math.abs(bnd(S.o[0])[0][2] + 1) < 1e-3, "Extrude does not go in");
      commit();
      press("Extrude again", $("ff"));
      check(out(-0.01) || out(0), "it does not go further in: " + JSON.stringify(on()));
      check(counts() == "16,14", "Extrude again gives " + counts());
      $("undo").click();
      check(counts() == "12,10" && out(-0.5) && edit.on.size == 1, "undo forgets the selected face");
      while (un.length) $("undo").click();
      check(S.o[0].type == "box" && edit.kind == 2 && [...edit.on].join() == face.join(), "undo does not go back to the box");
      click(where([0, 1, -1]));
      key("x");
      editNudge(edited(), [0.25, 0, 0]);
      panel();
      check(![...$("ff").querySelectorAll("label")].some((l) => l.textContent == "How far"), "How far is there after something else");
      // two faces together and apart
      start();
      press("Faces", $("ff"));
      click(where([0, 1, -1]));
      edit.through = true;
      const two6 = [...edit.on, [...Array(6).keys()].find((i) => !edit.on.has(i) && (chosen([i]), on().every((p) => p[1] > 1.9)))];
      chosen(two6);
      PUSH.far = 0.5;
      key("x");
      check(counts() == "14,12", "two faces do not stay together: " + counts());
      const apart = [...$("ff").querySelectorAll("label")].find((l) => l.textContent == "Each face by itself");
      apart.click();
      check(counts() == "16,14", "two faces do not come apart: " + counts());
      PUSH.each = false;
      // a window: inset, and then in
      start();
      press("Faces", $("ff"));
      click(where([0, 1, -1]));
      press("Inset", $("ff"));
      const wide = () => {
        const [a, b] = editBox();
        return [b[0] - a[0], b[1] - a[1], a[2], b[2]];
      };
      check(near(wide(), [1.5, 1.5, -1, -1], 1e-3) && counts() == "12,10" && un.length == 1, "Inset gives " + wide());
      slide($("ff"), "How wide", 0.5);
      check(near(wide(), [1, 1, -1, -1], 1e-3) && counts() == "12,10", "How wide gives " + wide());
      commit();
      PUSH.far = -0.5;
      key("x");
      check(near(wide(), [1, 1, -0.5, -0.5], 1e-3) && counts() == "16,14", "the window does not go in: " + wide());
      PUSH.far = 0.5;
      press("All", $("ff"));
      const steps = un.length;
      key("i");
      check(un.length == steps && counts() == "16,14", "a shape without a border is changed");
      // take a face away, and close the hole again
      start();
      check(![...$("ff").querySelectorAll("button")].some((b) => b.textContent == "Fill holes"), "a box has holes");
      press("Faces", $("ff"));
      click(where([0, 1, -1]));
      press("Delete faces", $("ff"));
      check(counts() == "8,5" && !edit.on.size && S.o.length == 2, "the face is not deleted: " + counts());
      press("Fill holes", $("ff"));
      check(counts() == "8,6" && out(-1) && edit.on.size == 1, "the hole is not filled: " + counts());
      $("undo").click();
      $("undo").click();
      check(S.o[0].type == "box" && un.length == 0, "deleting and filling are not one step each");
      press("All", $("ff"));
      $("del").click();
      check(S.o.length == 2 && S.o[0].type == "box", "everything in the shape is deleted");
      // loop cut: across an upright edge, all the way around
      start();
      key("c");
      check(S.o[0].type == "box" && !un.length, "something is cut without an edge");
      press("Edges", $("ff"));
      click(where([1, 1, -1]));
      check(edit.on.size == 1 && on().length == 2 && on().every((p) => near([p[0], p[2]], [1, -1])), "a click does not select the upright edge");
      press("Loop cut", $("ff"));
      const level = (...h) => on().length == h.length * 4 && on().every((p) => h.some((v) => Math.abs(p[1] - v) < 1e-3));
      check(level(1) && counts() == "12,10" && edit.on.size == 4 && un.length == 1, "the cut does not go around the middle: " + counts());
      slide($("ff"), "Slide", 0.5);
      check((level(1.5) || level(0.5)) && counts() == "12,10", "the cut does not slide: " + JSON.stringify(on()));
      slide($("ff"), "Slide", 0);
      slide($("ff"), "How many", 3);
      check(level(0.5, 1, 1.5) && counts() == "20,18", "three cuts are not even: " + JSON.stringify(on()));
      commit();
      const B = bnd(S.o[0]);
      check(near(B[0], [-1, 0, -1], 1e-3) && near(B[1], [1, 2, 1], 1e-3), "a cut changes the size of the shape");
      while (un.length) $("undo").click();
      check(S.o[0].type == "box" && edit.kind == 1 && edit.on.size == 1, "undo after a cut forgets the edge");
      // the cut again: one of its edges gives the loop, and two faces beside each other the row they are in
      start();
      setKind(1);
      click(where([1, 1, -1]));
      key("l");
      check(edit.on.size == 1, "a loop goes around the corners of a box");
      CUT.many = 1;
      key("c");
      const ring = [...edit.on];
      chosen([ring[0]]);
      key("l");
      check(edit.on.size == 4 && ring.every((i) => edit.on.has(i)), "L selects " + [...edit.on]);
      press("More", $("ff"));
      check(edit.on.size == 12, "More selects " + edit.on.size);
      press("Less", $("ff"));
      check(edit.on.size == 4, "Less leaves " + edit.on.size);
      press("Connected", $("ff"));
      check(edit.on.size == 20, "Connected selects " + edit.on.size);
      check(un.length == 1, "selecting more is an undo step");
      // the top of a box in one point, and then only close points
      start();
      const top4 = () => chosen([...Array(edit.look.N).keys()].filter((i) => editPlaces(Int32Array.from([i]))[0][1] > 1.9));
      top4();
      key("j");
      check(counts() == "5,5" && edit.on.size == 1 && near(on()[0], [0, 2, 0], 1e-3) && un.length == 1, "joining the top gives " + counts() + " " + JSON.stringify(on()));
      $("undo").click();
      check(S.o[0].type == "box" && edit.on.size == 4, "undo after joining forgets the points");
      MEET.near = 0.1;
      press("Join close points", $("ff"));
      check(S.o[0].type == "box" && !un.length, "points far apart are joined");
      slide($("ff"), "How close", 1.9);
      check(S.o[0].type == "box", "the slider joins before the button is pressed");
      MEET.near = 2.01;
      press("Join close points", $("ff"));
      check(edit.look.N == 6 && edit.on.size == 2, "the top does not become a ridge: " + counts());
      slide($("ff"), "How close", 0.5);
      check(edit.look.N == 8 && edit.on.size == 4, "fewer are not let go again: " + counts());
      MEET.near = 0.1;
      press("All", $("ff"));
      key("j");
      check(edit.look.N == 8, "the whole shape is one point");
      // turned around, and back
      start();
      setKind(2);
      click(where([0, 1, -1]));
      const before = edit.q.join();
      press("Turn around", $("ff"));
      check(counts() == "8,6" && edit.q.join() != before && !edit.look.open.length && un.length == 1, "the face is not turned around");
      press("Turn around", $("ff"));
      check(edit.q.join() == before, "the face is not turned back");
      // smaller faces, and a smooth model
      start();
      setKind(2);
      click(where([0, 1, -1]));
      press("Divide", $("ff"));
      check(counts() == "13,9" && edit.on.size == 4 && un.length == 1, "Divide gives " + counts());
      slide($("ff"), "How many times", 3);
      check(edit.on.size == 64 && edit.q[1] == 69, "three times gives " + counts());
      commit();
      // a soft move: the middle comes out, the points beside it less, and the sliders find the way back
      setKind(0);
      const mid0 = [...Array(edit.look.N).keys()].find((i) => near(Array.from(editPlaces(Int32Array.from([i]))[0]), [0, 1, -1], 1e-3)),
        depth = () => Array.from(editPlaces(Int32Array.from(Array(edit.look.N).keys()))[0]).filter((v, i) => i % 3 == 2),
        still = depth();
      chosen([mid0]);
      [...$("ff").querySelectorAll("label")].find((l) => l.textContent == "Points nearby come along").click();
      check(SOFT.on, "Soft move cannot be turned on");
      slide($("ff"), "How far away", 0.8);
      for (const v of [-1.2, -1.6, -2]) slide($("ff"), "Depth", v);
      const moved = depth().map((v, i) => still[i] - v);
      check(Math.abs(Math.max(...moved) - 1) < 1e-3 && moved.filter((v) => v > 0.999).length == 1 && moved.filter((v) => v > 0.01 && v < 0.99).length > 20, "the points nearby do not come along: " + Math.max(...moved));
      commit();
      slide($("ff"), "Depth", -1);
      check(depth().every((v, i) => Math.abs(v - still[i]) < 1e-3), "the points nearby do not go back");
      commit();
      SOFT.on = false;
      start();
      press("Smooth", $("ff"));
      check(counts() == "26,24" && un.length == 1 && !edit.on.size, "Smooth gives " + counts());
      slide($("ff"), "How many times", 2);
      check(counts() == "98,96", "twice as smooth gives " + counts());
      slide($("ff"), "How many times", 4);
      check(counts() == "1538,1536" && bnd(S.o[0])[1][0] < 0.9, "four times as smooth gives " + counts());
      commit();
      check(un.length == 2, "the slider is not one step");
      while (un.length) $("undo").click();
      check(S.o[0].type == "box", "undo does not bring the box back after Smooth");
      // sharp and soft edges: the light changes, but not the shape, and it is saved
      start();
      press("Edges", $("ff"));
      click(where([1, 1, -1]));
      const light = () => MESH[S.o[0].mesh].N.join();
      press("Sharp", $("ff"));
      const hard = light(),
        pressed = (t) => [...$("ff").querySelectorAll("button")].find((b) => b.textContent == t).getAttribute("aria-pressed");
      check(counts() == "8,6" && edit.on.size == 1 && un.length == 1 && pressed("Sharp") == "true" && pressed("Soft") == "false", "the edge is not sharp");
      press("Soft", $("ff"));
      const soft = light();
      check(soft != hard && counts() == "8,6" && pressed("Soft") == "true", "the edge is not soft");
      // 23170 is straight between the front and the side
      check(soft.split(",").filter((v) => Math.abs(Math.abs(v) - 23170) < 9).length >= 8, "the light does not go over the soft edge");
      {
        const text = JSON.parse(sceneText()),
          old = MESH[S.o[0].mesh];
        meshes(text.mesh, text.S, text.paint);
        const again = MESH[text.S.o[0].mesh];
        check(again != old && again.N.join() == soft && again.faces.join() == old.faces.join(), "a soft edge is not saved");
        check(MESH[flipMesh(S.o[0].mesh)].N.join() != soft && MESH[flipMesh(S.o[0].mesh)].N.filter((v) => Math.abs(Math.abs(v) - 23170) < 9).length >= 8, "a soft edge is lost in a mirror");
      }
      editNudge(edited(), [0.2, 0, 0]);
      check(pressed("Soft") == "true" && light() != hard, "a soft edge is lost when it is moved");
      $("undo").click();
      press("Automatic", $("ff"));
      check(pressed("Automatic") == "true" && light() == hard, "the edge is not as it was");
      // a mirror: one corner is dragged, and the one on the other side does the same the other way around
      start();
      choose($("ff"), "Mirror", "x");
      click(where([1, 2, -1]));
      check(edit.on.size == 1 && edit.twins.size == 1, "the corner on the other side is not shown");
      const places = () => {
          const a = editPlaces(Int32Array.from(Array(edit.look.N).keys()))[0];
          return Array.from({ length: a.length / 3 }, (_, i) => Array.from(a.subarray(i * 3, i * 3 + 3)));
        },
        has = (...p) => places().some((q) => near(q, p, 1e-3)),
        even = () => places().every(([x, y, z]) => has(-x, y, z));
      slide($("ff"), "Sideways", 0.5);
      slide($("ff"), "Height", 2.5);
      check(has(0.5, 2.5, -1) && has(-0.5, 2.5, -1) && even(), "the other side does not follow: " + JSON.stringify(places()));
      slide($("ff"), "Sideways", -3);
      check(even() && places().filter((p) => Math.abs(p[0]) < 0.01).length == 2, "the corners go through each other");
      commit();
      while (un.length) $("undo").click();
      check(S.o[0].type == "box" && edit.on.size == 1, "undo does not bring the box back after a mirror");
      // both selected: they go apart, and another slider does not bring them back
      chosen([...edit.on, ...edit.twins]);
      slide($("ff"), "Sideways", 0.4);
      slide($("ff"), "Height", 2.2);
      check(has(1.4, 2.2, -1) && has(-1.4, 2.2, -1), "two corners do not go apart: " + JSON.stringify(places()));
      commit();
      // the tools: extrude one side, and the other comes too
      start();
      setKind(2);
      const side6 = [...Array(6).keys()].find((i) => (chosen([i]), on().every((p) => Math.abs(p[0] - 1) < 1e-3)));
      chosen([side6]);
      check(edit.twinFaces.size == 1, "the face on the other side is not shown");
      PUSH.far = 0.5;
      key("x");
      check(counts() == "16,14" && even() && edit.on.size == 1 && Math.abs(bnd(S.o[0])[0][0] + 1.5) < 1e-3, "Extrude works on one side: " + counts());
      press("Delete faces", $("ff"));
      check(counts() == "16,12" && even(), "Delete works on one side: " + counts());
      press("Fill holes", $("ff"));
      check(counts() == "16,14" && !edit.look.open.length, "the holes are not filled: " + counts());
      choose($("ff"), "Mirror", "off");
      check(!edit.twins.size && !edit.twinFaces.size, "the mirror is still on");
      {
        // bevel: the edges around the top, and then round
        start();
        setKind(2);
        const top6 = [...Array(6).keys()].find((i) => (chosen([i]), on().every((p) => p[1] > 1.9)));
        chosen([top6]);
        key("v");
        check(counts() == "12,10" && edit.on.size == 4 && !edit.look.open.length && un.length == 1, "Bevel gives " + counts());
        slide($("ff"), "How round", 3);
        check(counts() == "20,18" && edit.on.size == 12 && !edit.look.open.length, "a round bevel gives " + counts());
        slide($("ff"), "How wide", 50);
        check(!edit.look.open.length && editBox()[1][1] < 2.01, "a wide bevel goes wrong");
        commit();
        while (un.length) $("undo").click();
        check(S.o[0].type == "box", "undo does not bring the box back after Bevel");
        // the knife: across the front only, not far enough, and through the shape
        const cutAt = (x, y0, y1) => pull(where([x, y0, -1]), where([x, y1, -1]));
        start();
        S.cam.pitch = 0;
        key("k");
        check(edit.hand == "knife", "K does not take the knife");
        cutAt(0.3, 2.4, 1);
        check(S.o[0].type == "box" && !un.length, "half a cut changes the box");
        cutAt(0.3, 2.4, -0.3);
        check(counts() == "10,7" && edit.kind == 1 && edit.on.size == 1 && un.length == 1 && on().every((p) => Math.abs(p[0] - 0.3) < 0.02), "the knife gives " + counts());
        cutAt(-0.3, 2.4, -0.3);
        check(counts() == "12,8" && un.length == 2, "a second cut gives " + counts());
        key("Escape");
        check(edited() && !edit.hand, "Esc does not put the knife away first");
        start();
        S.cam.pitch = 0;
        MIRROR.way = "x";
        key("k");
        cutAt(0.3, 2.4, -0.3);
        check(counts() == "12,8" && edit.on.size == 2, "the knife in a mirror gives " + counts());
        MIRROR.way = "off";
        setHand();
        // a surface for the top, which is saved, follows the tools and goes into the files
        start();
        chosen([]);
        setKind(2);
        chosen([top6]);
        const red = { ...copy(S.o[0].mat), tex: "plain", a: "#ff0000" },
          looks = () => comp(S).o.filter((o) => o.id == S.o[0].id).map((o) => o.mesh.n + ":" + o.m.a.map((v) => +v.toFixed(2)).join()),
          plain = S.o[0].mat.a;
        wear(red);
        check(S.o[0].mat.a == plain && S.o[0].mats.length == 1 && S.o[0].mats[0].a == "#ff0000" && un.length == 1, "the face has no surface of its own");
        check(looks().length == 2 && looks()[0].startsWith("10:") && looks()[1].startsWith("2:") && looks()[0].slice(3) != looks()[1].slice(2), "the surfaces are not drawn: " + looks().join(" "));
        key("x");
        check(looks()[1].startsWith("10:") && edit.look.own.filter(Boolean).length == 5, "the sides of an extruded face look different: " + looks().join(" "));
        tab = "tex";
        panel();
        check([...$("ft").querySelectorAll("button")].some((b) => b.textContent == "Same as the rest"), "the Texture tab does not show the face");
        slide($("ft"), "Reflection", 0.77);
        check(S.o[0].mats[0].refl == 0.77 && S.o[0].mat.refl != 0.77, "the Texture tab changes the whole shape");
        commit();
        {
          const text = JSON.parse(sceneText()),
            old = MESH[S.o[0].mesh];
          meshes(text.mesh, text.S, text.paint);
          const q = cleanShape(text.S.o[0]);
          check(q.mats[0].refl == 0.77 && MESH[q.mesh] != old && MESH[q.mesh].faces.join() == old.faces.join(), "a surface is not saved");
          const obj = new TextDecoder().decode(await modelFile("x", [S.o[0]], "obj")),
            glb = new TextDecoder("latin1").decode(await modelFile("x", [S.o[0]], "glb"));
          check(obj.match(/^o /gm).length == 2 && /^v \S+ \S+ \S+ 1 0 0$/m.test(obj) && (glb.match(/baseColorFactor/g) || []).length == 2, "the files have only one surface");
          S.o[0].twist = 40;
          check(looks().length == 2, "a twisted shape loses its surfaces: " + looks().join(" "));
          S.o[0].twist = 0;
        }
        press("Same as the rest", $("ft"));
        check(looks().length == 2 && edit.look.own.filter(Boolean).length == 4, "one face does not go back");
        pickAll();
        press("Same as the rest", $("ft"));
        check(looks().length == 1 && !S.o[0].mats, "the surfaces are still there");
        tab = "form";
        panel();
        // sculpting: a hill on a box with many faces, and one step back
        start();
        press("Raise", $("ff"));
        click(where([0.3, 1.3, -1]));
        check(!un.length && /no points/i.test($("stat").textContent), "a brush without points says nothing");
        setHand();
        setKind(2);
        pickAll();
        press("Divide", $("ff"));
        slide($("ff"), "How many times", 4);
        commit();
        const flat6 = un.length,
          nose = () => bnd(S.o[0])[0][2];
        press("Raise", $("ff"));
        CLAY.size = 0.5;
        click(where([0.1, 1.2, -1]));
        const high = nose();
        check(high < -1.01 && un.length == flat6 + 1, "the brush does not raise anything: " + high);
        press("Even out", $("ff"));
        click(where([0.1, 1.2, high]));
        check(nose() > high, "the brush does not make it softer");
        press("Lower", $("ff"));
        check(edit.hand == "lower" && Object.keys(MESH).length < 400, "too many models are kept");
        setHand();
        while (un.length) $("undo").click();
      }
      // a tunnel: a smaller face in the front and the back, and a bridge between them
      start();
      setKind(2);
      const ends = [...Array(6).keys()].filter((i) => (chosen([i]), on().every((p) => Math.abs(Math.abs(p[2]) - 1) < 1e-3) && Math.abs(editBox()[1][2] - editBox()[0][2]) < 1e-3));
      chosen(ends);
      RIM.each = true;
      RIM.wide = 0.5;
      key("i");
      RIM.each = false;
      press("Bridge", $("ff"));
      check(ends.length == 2 && counts() == "16,16" && edit.on.size == 4 && !edit.look.open.length && un.length == 2, "the tunnel gives " + counts());
      $("undo").click();
      chosen([ends[0], [...Array(edit.q[1]).keys()].find((i) => i > 5)]);
      press("Bridge", $("ff"));
      check(counts() == "16,14", "a bridge between faces that touch gives " + counts());
      RIM.wide = 0.25;
      // a pyramid has triangles on the sides
      fresh([O("octa", [0, 1, 0], [1, 1, 1], "Marble")]);
      setEdit(true);
      setKind(1);
      chosen([0]);
      key("c");
      check(S.o[0].type == "octa" && !un.length, "a shape without faces to follow is changed");
      // a box, where the back is hidden, and through the shape
      start();
      S.cam.pitch = 0;
      // the page can scroll when the panel changes, so the places are found again each time
      const boxed = () => pull(where([-1.6, 2.7, -1]), where([1.6, -0.4, -1]), { ctrlKey: true });
      boxed();
      const front = edit.on.size;
      edit.through = true;
      boxed();
      check(front == 4 && edit.on.size == 8 && !edit.rect, `a box selects ${front} and ${edit.on.size} points`);
      check(!un.length, "selecting is an undo step");
      // the side views: a click takes the nearest, and a drag moves it
      press("Four views", $("vb"));
      start();
      OV.c = [0, 1, 0];
      OV.s = 2.5;
      touch();
      await wait(60);
      const flat = (x, y) => {
        const r = OC.f.getBoundingClientRect(),
          k = r.height / 2 / OV.s;
        return [r.left + r.width / 2 + x * k, r.top + r.height / 2 - (y - 1) * k];
      };
      click(flat(1, 2));
      check(edit.on.size == 1 && near(on()[0], [1, 2, -1]), "a click in the front view selects " + JSON.stringify(on()));
      pull(flat(1, 2), flat(1.5, 2.5), { altKey: true });
      check(near(on()[0], [1.5, 2.5, -1], 0.05), "a drag in the front view goes to " + JSON.stringify(on()) + [flat(1, 2), flat(1.5, 2.5)].join(" to "));
      press("3D", $("vb"));
      // paint and movement stay where they were
      start();
      const o = S.o[0];
      Object.assign(o, { at: { 0: { p: [0, 1, 0], rx: 0, ry: 0, rz: 0 }, 1: { p: [3, 1, 0], rx: 0, ry: 90, rz: 0 } }, paint: newPaint({ ...blankPaint(o), z: packCells(blankPaint(o).px) }) });
      const was = PAINT[o.paint];
      click(where([1, 2, -1]));
      editNudge(edited(), [1, 0, 0]);
      const now = PAINT[S.o[0].paint],
        side = (P, q) => q.p[0] + (P.c[0] - P.h[0]) * q.s[0];
      check(S.o[0].p[0] == 0.5 && Math.abs(side(now, S.o[0]) - side(was, { p: [0], s: [1] })) < 1e-3, "the paint moves");
      // turned 90 degrees, x points the other way along z
      check(near(S.o[0].at[0].p, [0.5, 1, 0]) && near(S.o[0].at[1].p, [3, 1, -0.5]), "the movement is lost: " + JSON.stringify(S.o[0].at));
      // the keyboard: Tab after a press in the picture, and Esc
      box();
      click(where([0, 1, -1]));
      key("Tab");
      check(edited() == S.o[0], "Tab does not start editing");
      key("a", { ctrlKey: true });
      check(edit.on.size == 8, "Ctrl+A does not select all points");
      key("ArrowUp", { shiftKey: true });
      check(Math.abs(bnd(S.o[0])[0][1] - 0.25) < 1e-3, "the arrow keys do not move the points");
      key("Escape");
      check(!edit && S.o.length == 2, "Esc does not stop editing");
      key("Tab");
      check(edited(), "Tab does not start it again");
      select(S.o[1].id);
      check(!edited(), "editing goes on with another shape");
      $("undo").focus();
      point("pointerdown", where([0, 1, -1]));
      point("pointerup", where([0, 1, -1]));
      if (edit) setEdit(false);
    }
    // files for other programs, and back again
    {
      const c = el("canvas", { width: 4, height: 4 }),
        x = c.getContext("2d"),
        keep = save,
        files = [];
      x.fillStyle = "#00ff00";
      x.fillRect(0, 0, 4, 2);
      fresh([O("box", [3, 1, 2], [1, 1, 1], "Plastic"), O("sphere", [6, 1, 2], [1, 1, 1], "Plastic")]);
      // see-through at the bottom, in a format that not all programs read
      const webp = c.toDataURL("image/webp"),
        id = addMesh([0, 0, 0, 0, 1, 0, 1, 0, 0], [0, 1, 0, 0, 1, 1], webp),
        leaf = O("mesh", [0, 1, 0], MESH[id].dim.slice(), "Plastic");
      Object.assign(leaf, { mesh: id, n: "Leaf" });
      Object.assign(leaf.mat, { tex: "own", a: "#ffffff" });
      S.o.push(leaf);
      Object.assign(S.o[0].mat, { tex: "image", src: c.toDataURL("image/png") });
      Object.assign(S.o[1].mat, { tex: "plain", a: "#ff0000", glass: 0.5, refl: 0.3, gloss: 0.8, glow: 0 });
      check(await until(() => MESH[id].pic.px), "the texture is not read");
      sel = S.o[0].id;
      ms.clear();
      for (const o of S.o) ms.add(o.id);
      panel();
      save = (name, b) => files.push([name, b]);
      const click = (t) => [...$("ff").querySelectorAll("button")].find((b) => b.textContent == t).click();
      $("filen").value = "my: model";
      click("Save as GLB");
      check(await until(() => files.length == 1), "no GLB: " + $("stat").textContent);
      check(files[0][0] == "my model.glb", "the file is called " + files[0][0]);
      const back = await readGLB(await files[0][1].arrayBuffer(), "x");
      check(back.length == 3 && back.filter((o) => o.mat.tex == "own").length == 2, "the GLB has " + back.length + " parts");
      const ball = back.find((o) => o.mat.tex == "plain").mat;
      check(ball.a == "#ff0000" && ball.glass == 0.5 && ball.refl == 0.3 && ball.gloss == 0.8, "the surface is now " + JSON.stringify(ball));
      const tri = back.find((o) => MESH[o.mesh].n == 1);
      check(tri && /webp/.test(MESH[tri.mesh].pic.src) && Math.abs(tri.s[0] / tri.s[1] - 1) < 1e-3, "the holes in the leaf are gone");
      // a scatter has all its copies, and a shape changed by hand its faces
      fresh([O("box", [0, 1, 0], [1, 1, 1], "Plastic")]);
      setEdit(true);
      setKind(2);
      chosen([0]);
      divideFaces();
      setEdit(false);
      const scat = newScat([S.o[0]], null);
      scat.scat.num = 5;
      const n = spread(scat).n,
        text = async (a) => new TextDecoder().decode(await modelFile("x", a, "obj")),
        lines = (t, k) => t.split("\n").filter((l) => l.startsWith(k)).length,
        one = await text([S.o[0]]);
      check(lines(one, "f ") == 9 && lines(one, "v ") == 13, "the OBJ has " + lines(one, "f ") + " faces");
      check(readOBJ(one).n == 22, "the OBJ cannot be read: " + readOBJ(one).n);
      check(n > 1 && lines(await text([scat]), "f ") == 9 * n, "not all the copies are in the file");
      check(openGLB((await modelFile("x", [scat], "glb")).buffer) && !S.o[0].off, "a scatter cannot be saved as GLB");
      // a person is the body that is drawn, not the pieces. Triangles without a size do not come back
      await loadBody();
      fresh(person(PEOPLE.Woman, 1, "Woman"));
      const drawn = smoothPeople(S.o),
        body = openGLB((await modelFile("x", S.o, "glb")).buffer);
      check(drawn.length && drawn[0] != S.o[0] && glbTriangles(body, {}).n / drawn.reduce((s, o) => s + trisIn(o), 0) > 0.999, `a person is not saved as drawn: ${drawn.length} of ${S.o.length} shapes, ${glbTriangles(body, {}).n} of ${drawn.reduce((s, o) => s + trisIn(o), 0)} triangles`);
      save = keep;
    }
    // a scene that is too large for localStorage goes to IndexedDB, and back again
    two();
    S.junk = "x".repeat(12e6);
    store();
    check(await until(() => localStorage.getItem("silisium") == BIG), "a large scene is not kept");
    check((await stowed())?.S.junk?.length == 12e6, "a large scene cannot be read back");
    delete S.junk;
    store();
    check((await stowed())?.S.o.length == 2 && localStorage.getItem("silisium") != BIG, "a small scene is not kept after a large one");
    check(await until(() => !saving), "still saving");
    // every slider and menu in the panel can be changed
    fresh([O("box", [0, 1, 0], [1, 1, 1], "Neon")]);
    for (const id of ["ff", "ft", "fw"]) {
      const count = $(id).querySelectorAll("input[type=range]").length;
      check(count > 3, `no sliders in ${id}`);
      for (let i = 0; i < count; i++) {
        const s = $(id).querySelectorAll("input[type=range]")[i];
        if (!s) continue;
        s.value = (+s.min + +s.max) / 2;
        s.dispatchEvent(new Event("input", { bubbles: true }));
        s.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    check(S.o[0].mat.flick == 0.5 && S.o[0].mat.refl == 0.5, "the sliders do not change the material");
    commit();
    check(JSON.stringify(clean(copy(S)).o[0].mat) == JSON.stringify(cleanMat(S.o[0].mat)), "a material setting is lost when saving");
    // a finished picture
    two();
    Object.assign(OUT, { scale: 1, size: "320x240", bloom: 1, flare: 1, glint: 1, retro: "vhs" });
    $("render").click();
    check($("rend").open, "Render does not open the window");
    $("go").click();
    check(await until(() => $("res")?.complete && $("res").naturalWidth == 320), "the render does not finish");
    $("back").click();
    check(!$("res") && !shown, "Back to scene does nothing");
    await wait(600); // the ray-traced preview
    // the whole way from the settings to the pixels: a red tint leaves only red
    const pixels = async (more) => {
      const old = { ...OUT };
      Object.assign(OUT, { bloom: 0, flare: 0, glint: 0, retro: "none", cols: 0 }, more);
      render();
      check(await until(() => $("res")?.complete && $("res").naturalWidth == 320), "the render does not finish: " + JSON.stringify(more));
      const x = el("canvas", { width: 320, height: 240 }).getContext("2d");
      x.drawImage($("res"), 0, 0);
      $("back").click();
      OUT = old;
      return x.getImageData(0, 0, 320, 240).data;
    };
    const tinted = await pixels({ tint: "#ff0000", tinted: 1 });
    check(tinted.some((v, i) => i % 4 == 0 && v > 60) && tinted.every((v, i) => i % 4 == 0 || i % 4 == 3 || !v), "the tint is not in the picture");
    // dark corners and color edges change the corners, and not the middle
    const [plain, lens] = [await pixels({}), await pixels({ corners: 2, edges: 2 })],
      bright = (d, x, y) => { let s = 0; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) for (let c = 0; c < 3; c++) s += d[((y + j) * 320 + x + i) * 4 + c]; return s; };
    check(bright(lens, 0, 0) < bright(plain, 0, 0) * 0.6 && Math.abs(bright(lens, 150, 110) / bright(plain, 150, 110) - 1) < 0.05, "the corners are not dark, or the middle is");
    // a transparent picture
    Object.assign(OUT, { back: "clear", flare: 0 });
    // without workers the page draws the same itself
    const shots = [];
    for (noCrew of [true, false]) {
      render();
      check(await until(() => $("res")?.complete && $("res").naturalWidth == 320), "the render does not finish, workers: " + !noCrew);
      const x = el("canvas", { width: 320, height: 240 }).getContext("2d");
      x.drawImage($("res"), 0, 0);
      shots.push(x.getImageData(0, 0, 320, 240).data.join());
      $("back").click();
    }
    check(shots[0] == shots[1], "the page and the workers draw different pictures");
    noCrew = true;
    touch();
    check((await until(() => glc.className == "off")) && cv.width == wh()[0], "no still preview without workers");
    noCrew = false;
    render();
    check(await until(() => $("res")?.complete && $("res").naturalWidth == 320), "the transparent render does not finish");
    const q = pic2.getContext("2d");
    q.clearRect(0, 0, 320, 240);
    q.drawImage($("res"), 0, 0);
    const [sky, box] = [[4, 4], [100, 120]].map(([x, y]) => q.getImageData(x, y, 1, 1).data[3]);
    check(sky < 40 && box == 255, `the background is not transparent: ${sky}, ${box}`);
    $("back").click();
    // a shape under clear water can be selected
    two();
    S.w = W0({ floor: "clear", ...FLOOR0.clear });
    S.o[1].p[1] = -0.9;
    touch();
    sel = S.o[0].id;
    click(where([2, -0.9, 0]));
    check(cur() == S.o[1], "a click does not select a shape under water");
    // what an AI is told in docs/ai.md is true, and a scene it writes opens
    {
      const AI_GUIDE = await (await fetch("docs/ai.md")).text(),
        told = new Set([...AI_GUIDE.replace(/```.*?```/gs, "").matchAll(/`([^`]+)`/g)].map((m) => m[1])),
        lists = { WORLDS, MATS, PARTS, PEOPLE, POSES, FX, THROUGH, SKIES, FL, TX, TY, BUMPS, SHINES, COVERS, HAIR, TOPS, LOWS, SHOES, FACES, ACTS, WORDED, PLACES, HOWS, BLINKS, STYLES },
        // those that only the panel can make
        not = ["own", "image", "ground", "mesh", "fx", "melt", "scat", "rope", "part", "plain", "bust", "hips"];
      for (const [n, list] of Object.entries(lists)) for (const k in list) check(told.has(k) || not.includes(k), `docs/ai.md does not have ${k} in ${n}`);
      const blocks = [...AI_GUIDE.matchAll(/```json\n(.*?)```/gs)].map((m) => m[1]);
      check(blocks.length > 2, "no scenes in docs/ai.md");
      for (const b of blocks) {
        $("stat").textContent = "";
        await take(new File([b], "ai.silisium.json"));
        check($("stat").textContent == "Opened ai.silisium.json.", "a scene in docs/ai.md is wrong: " + $("stat").textContent);
        // where a wheel touches the ground, it stands still
        if (S.name == "Cart on the road") {
          const at = (s) => shapesAt(S.o, s).find((o) => o.type == "cyl"),
            [A, B] = [at(3.5), at(3.502)],
            low = turn3(flip3(rotOf(A)), [0, -0.45, 0]),
            ground = (o) => turn3(rotOf(o), low).map((v, i) => v + o.p[i]),
            slip = Math.hypot(...sub3(ground(B), ground(A))) / Math.hypot(...sub3(B.p, A.p));
          check(slip < 0.1 && Math.abs(rotOf(A)[1]) + Math.abs(rotOf(A)[4]) < 0.01, "the wheels in docs/ai.md do not roll: " + slip);
        }
        if (S.name == "Door, ball and planet") {
          // at the worst places, halfway between two keys
          const T = secsOf(S.o.find((o) => o.gn == "Planet").at),
            far = T.slice(1).map((s, i) => Math.hypot(...sub3(shapesAt(S.o, (s + T[i]) / 2).find((o) => o.gn == "Planet").p, [2.6, 1.6, 0])));
          check(T.length > 5, "the planet has no keys: " + T);
          check(far.every((d) => Math.abs(d - 1.1) < 0.02), "the planet does not go in a circle: " + far);
        }
        check(S.name == JSON.parse(b).S.name && S.o.length > 1 && S.o.every((o) => o.p.every(Number.isFinite)), "wrong scene from docs/ai.md");
      }
      const open = (o, more) => openScene({ S: { o, ...more } }, "test"),
        side = (g) => bnds(S.o.filter((o) => o.gn == g));
      check(!(await open([{ add: "man", p: [2, 1, 3], ry: 90, size: 2 }, { add: "Pine", p: [-4, 0, 0], size: 3 }, { type: "FX", fx: "Smoke" }], { w: "mars" })).length, "small letters are not understood");
      const hips = S.o.find((o) => o.who),
        nose = turn3(rotOf(hips), [0, 0, -1]);
      check(nose[0] < -0.9, "ry 90 does not look to the left: " + nose);
      check(Math.abs(lowest(limbsOf(hips)) - 1) < 0.01 && Math.abs(hips.p[0] - 2) < 0.1, "the person is in the wrong place");
      check(Math.abs(side("Pine")[0][1]) < 0.01 && Math.abs(side("Pine")[1][1] - 6.4) < 0.3, "the tree has the wrong size " + side("Pine"));
      check(S.w.sky == "mars" && S.cam.dist > 5 && S.o.at(-1).s[1] == FX.smoke.size[1] / 2, "the world, camera or effect is wrong");
      const wrong = await open([{ type: "cube" }, { add: "Horse" }, { type: "box", mat: "Cheese" }, { type: "box", mat: { a: "red" } }, null], { w: "Moon" });
      for (const t of ["cube", "Horse", "Cheese", "red", "Moon"]) check(wrong.some((w) => w.includes(`"${t}"`)), "nothing is said about " + t);
      check(S.o.length == 2, "the good shapes are not there");
      {
        // ready objects with other colors, and what does nothing beside them
        const mats = (n) => S.o.filter((o) => o.gn == n).map((o) => o.mat),
          has = (n, a) => mats(n).filter((m) => m.a == a).length;
        check(!(await open([{ add: "House", colors: { walls: "#c4452f", Roof: "#2040a0", Door: "Gold" } }, { add: "Bush", p: [3, 0, 0], colors: { Leaves: "#7a2a2c" } }, { add: "Pipes", p: [5, 0, 0], colors: { Pipes: "#2040a0", Wheel: { gloss: 0.9 } } }, { add: "Bush", p: [7, 0, 0] }])).length, "colors are not understood");
        check(has("House", "#c4452f") == 2 && has("House", "#2040a0") == 2 && has("House", MATS.Gold.a) == 2, "the house has the wrong colors: " + mats("House").map((m) => m.a));
        const [twigs, leaves, , usual] = mats("Bush");
        check(twigs.a == "#54412f" && leaves.a == "#7a2a2c" && hex(leaves.b)[0] > hex(leaves.b)[1] * 2 && usual.a == "#5f7a35", "the bush has the wrong colors: " + JSON.stringify([twigs.a, leaves.a, leaves.b, usual.a]));
        check(mats("Pipes")[0].a == "#2040a0" && mats("Pipes")[0].b == "#7c4526" && mats("Pipes")[1].a == "#a03226" && mats("Pipes")[1].gloss == 0.9, "the rust has another color, or the wheel");
        const odd = await open([{ add: "Bush", mat: "Gold", s: 2 }, { add: "Bush", colors: { Leafs: "#7a2a2c", Twigs: "#12" } }, { add: "Bush", colors: "#7a2a2c" }, { add: "Man", colors: { Hair: "#7a2a2c" } }, { group: "G", mat: "Gold", of: [{ type: "box", size: 2 }] }]);
        for (const t of ['"mat" does nothing beside "add": "Bush"', '"s" does nothing', 'no "Leafs"', '"#12" is not', "needs names", '"who"', 'beside "group"', '"size" does nothing']) check(odd.some((w) => w.includes(t)), `nothing is said about ${t}: ${odd}`);
        check(odd.length == 8, "too much is said about colors: " + odd);
      }
      await take(new File(['{ "S": { "o": [{ "add": "Horse" }] } }'], "horse.json"));
      check(/missing.*"Horse"/.test($("stat").textContent), "the user is not told what is missing");
      // a model of its own: the place is where 0, 0, 0 is, and faces with points that are not there are told
      const P = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [0, 2, 0]],
        F = [[0, 1, 2, 3], [0, 4, 1], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
        about = (a, b, d = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < d);
      check(!(await open([{ type: "model", n: "Roof", p: [3, 1, 0], size: 2, points: P, faces: F, mat: "Brick" }])).length, "a model is not understood");
      check(S.o[0].type == "mesh" && S.o[0].mat.tex == "brick" && about(S.o[0].p, [3, 3, 0]) && about(S.o[0].s, [2, 2, 2]) && MESH[S.o[0].mesh].n == 6 && MESH[S.o[0].mesh].faces, "the model is wrong");
      check((await open([{ type: "model", n: "Roof", points: P, faces: [...F, [0, 1, 9]] }])).some((w) => /"Roof".*: 5\./.test(w)) && S.o.length == 1, "a wrong face is not told");
      check((await open([{ type: "model" }, { type: "model", points: [null], faces: [[0, 1, 2], null, ["a"]] }])).length == 3 && !S.o.length, "a broken model is not told");
      // what is over 100 meters is squeezed, and that is told once for each
      check(!(await open([{ type: "box", s: [50, 1, 1] }])).length, "something that is 100 meters is too large");
      const large = await open([{ type: "box", n: "Wall", s: [60, 1, 1] }, { type: "model", n: "Hull", size: 60, points: P, faces: F }, { group: "Ship", size: 3, of: [{ type: "box", n: "Deck", s: [30, 1, 1] }, { type: "box", n: "Mast" }] }]);
      check(large.length == 3 && ["Wall", "Hull", "Deck"].every((n, i) => large[i].includes(`"${n}" is ${[120, 120, 180][i]} meters`)), "what is squeezed is not told: " + large);
      // models that are written the same are one, and each has its own place, size and material
      check(!(await open([0, 1, 2].map((i) => ({ type: "model", n: "Roof " + i, p: [i * 3, 0, 0], size: i + 1, points: P, faces: i < 2 ? F : F.slice(1), mat: ["Gold", "Wood", "Brick"][i] })))).length, "equal models are not understood");
      check(S.o[0].mesh == S.o[1].mesh && S.o[0].mesh != S.o[2].mesh && Object.keys(JSON.parse(sceneText()).mesh).length == 2, "equal models are not stored once: " + S.o.map((o) => o.mesh));
      check(about(S.o[0].p, [0, 1, 0]) && about(S.o[1].p, [3, 2, 0]) && about(S.o[1].s, [2, 2, 2]) && S.o[1].n == "Roof 1" && S.o[1].mat.tex == "wood" && S.o[0].mat.tex == "plain", "equal models have the same place or material");
      check((await open([1, 2].map((i) => ({ type: "model", n: "Bad " + i, points: P, faces: [...F, [0, 1, 9]] })))).length == 2, "a wrong face in two equal models is told once");
      // the model is still there after saving, also beside one in the file
      await open([{ type: "model", points: P, faces: F }]);
      const kept = JSON.parse(sceneText());
      kept.S.o.push({ group: "Two", p: [5, 0, 0], of: [{ ...kept.S.o[0] }, { type: "model", points: P, faces: F.slice(1), round: 1 }] });
      check(!(await openScene(kept, "test")).length && S.o.length == 3 && S.o.every((o) => MESH[o.mesh]) && new Set(S.o.map((o) => o.mesh)).size == 2, "models in a file and new ones are mixed up");
      // a shape in a group may leave out the angles it does not need
      check(!(await open([{ group: "Cup", of: [{ type: "torus", p: [0, 1, 0], rx: 90 }, { type: "box", p: [1, 1, 0], rz: 30 }] }])).length, "a group is not understood");
      check(Math.abs(S.o[0].rx - 90) < 0.01 && Math.abs(S.o[1].rz - 30) < 0.01, "shapes in a group lose their angles " + S.o.map((o) => [o.rx, o.ry, o.rz]));
      // the button for ropes hangs up what is selected
      await open([{ type: "box", p: [0, 4, 0], s: [1, 0.1, 1] }, { type: "sphere", p: [0, 1, 0], s: [0.3, 0.3, 0.3] }]);
      select(S.o[1].id);
      addRope(ROPE);
      check(S.o.length == 3 && S.o[1].hung && cur() == S.o[2] && /Second end/.test($("ff").textContent), "the rope is not tied: " + $("stat").textContent);
      select(S.o[1].id);
      check(/Hangs from a rope/.test($("ff").textContent), "what hangs has no settings for it");
      showSwing(null, [2, 0]);
      check(await until(() => Math.abs(S.o[1].p[0]) > 0.1, 4000), "it does not swing");
      stopFlight();
      check(about(S.o[1].p, [0, 1, 0]), "it is not back after the swing " + S.o[1].p);
      // poses and clothes of its own
      {
        const w = { top: "long", low: "long", shoe: "shoes" },
          piece = (k) => S.o.find((o) => o.limb?.k == k),
          hangsDown = (k) => turn3(rotOf(piece(k)), [0, -1, 0]);
        check(!(await open([{ add: "Man", who: w, pose: { arm: { out: 90 }, "arm.r": { forward: 90 }, "knee.l": 90, head: { turn: 80 } } }])).length, "a pose of its own is not understood");
        // people look towards less z, so their right is at less x
        check(about(hangsDown("arm.r"), [0, 0, -1], 0.1) && about(hangsDown("arm.l"), [1, 0, 0], 0.1) && hangsDown("shin.l")[2] > 0.9 && hangsDown("shin.r")[1] < -0.9, "the pose is wrong " + hangsDown("arm.r") + " " + hangsDown("arm.l") + " " + hangsDown("shin.l"));
        check(turn3(rotOf(piece("head")), [0, 0, -1])[0] < -0.9 && Math.abs(lowest(limbsOf(piece("hips")))) < 0.01, "the head turns the wrong way, or the feet are not on the floor");
        await open([{ add: "Man", pose: { arm: { out: 90 }, elbow: { out: 90 } } }]);
        check(hangsDown("fore.r")[1] > 0.95 && hangsDown("fore.l")[1] > 0.95, "the hands do not go up");
        await open([{ add: "Man", pose: { use: "Sit", "elbow.r": 90 } }]);
        check(hangsDown("thigh.l")[2] < -0.9, "a pose does not start from the one in use");
        const bad = await open([{ add: "Man", who: { ...w, low: "none" }, pose: { tail: 9, arm: { sideways: 9 }, "head.l": 3 }, cloth: { low: "Denim", sock: "Gold" }, wear: [{ on: "tail", type: "box" }, { on: "bust", type: "box" }, { type: "cube" }, null] }]);
        for (const t of ["tail", "sideways", "head.l", "sock", "low", "bust", "cube"]) check(bad.some((b) => b.includes(`"${t}"`)), "nothing is said about " + t);
        check(!S.o.some((o) => o.worn), "wrong clothes are put on");
        check(
          !(await open([{ add: "Boy", p: [3, 0, 2], ry: 90, size: 2, pose: "Run", who: w, cloth: { top: { svg: "<svg viewBox='0 0 2 2'><rect width='2' height='2' fill='red'/></svg>" } }, wear: [{ n: "Bag", type: "box", p: [0, 1.25, 0.25], s: [0.15, 0.2, 0.08] }, { on: "hat", type: "cone", s: [0.1, 0.1, 0.1] }], move: [{ sec: 2, p: [6, 0, 2] }] }])).length,
          "clothes of its own are not understood",
        );
        check(piece("chest").mat.tex == "image" && piece("hips").mat.tex != "image", "the cloth is not on the top");
        const worn = () => S.o.filter((o) => o.worn),
          drawnAt = () => smoothPeople(S.o).filter((o) => o.type == "flesh" && worn().some((q) => q.id == o.id)).map((o) => o.p),
          [bag, cone] = drawnAt();
        check(worn().length == 2 && worn().every((o) => !o.at && canWear(o)) && worn()[0].worn.n == "Bag" && worn()[1].worn.fit.on == "hat", "the clothes are wrong");
        // it looks to less x, so the back is at more
        check(bag && bag[0] > piece("chest").p[0] + 0.1 && Math.hypot(...sub3(bag, piece("chest").p)) < 0.9 && cone[1] > piece("head").p[1], "the bag is not on the back, or the hat not on the head " + bag + " " + cone);
        const there = drawnAt();
        await openScene(JSON.parse(sceneText()), "test");
        check(JSON.stringify(there.map((p) => p.map((v) => v.toFixed(3)))) == JSON.stringify(drawnAt().map((p) => p.map((v) => v.toFixed(3)))), "the clothes are somewhere else after saving");
        S.o = shapesAt(S.o, 2);
        check(Math.abs(drawnAt()[0][0] - there[0][0] - 3) < 0.05, "the clothes do not follow");
      }
      // somebody who changes pose on the way
      {
        const w = { top: "long", low: "long", shoe: "shoes" },
          at = (s, k) => shapesAt(S.o, s).find((o) => o.limb?.k == k),
          down = (s, k) => turn3(rotOf(at(s, k)), [0, -1, 0]),
          // how far apart two pieces are where they meet
          gap = (s, k) => {
            const q = at(s, k),
              u = at(s, q.limb.up),
              first = S.o.find((o) => o.limb?.k == k),
              up = S.o.find((o) => o.limb?.k == q.limb.up),
              joint = (o) => turn3(rotOf(o), o.limb.j.map((v, i) => v * o.s[i])).map((v, i) => v + o.p[i]),
              seen = (o, b) => turn3(flip3(rotOf(b)), sub3(joint(o), b.p));
            return Math.hypot(...sub3(seen(q, u), seen(first, up)));
          };
        check(!(await open([{ add: "Man", p: [1, 0, 0], pose: "Sit", who: w, wear: [{ on: "hat", type: "cone" }], move: [{ sec: 1 }, { sec: 2, p: [3, 0, 0], ry: 90, pose: "Stand" }, { sec: 3, pose: { "arm.r": { forward: 90 } } }] }, { type: "box" }])).length, "poses in a video are not understood");
        check(Math.abs(down(1, "thigh.l")[1]) < 0.2 && down(2, "thigh.l")[1] < -0.9 && down(3, "arm.r")[0] < -0.95, "the poses are wrong: " + [down(1, "thigh.l"), down(2, "thigh.l"), down(3, "arm.r")].join(" / "));
        check(Math.abs(at(0, "hips").p[0] - 1) < 0.1 && Math.abs(at(1, "hips").p[0] - 1) < 0.1 && Math.abs(at(3, "hips").p[0] - 3) < 0.1 && at(1, "hips").p[1] < at(2, "hips").p[1] - 0.3, "the person is in the wrong place");
        for (const s of [0.5, 1.3, 1.5, 1.8, 2.5])
          for (const k of ["shin.l", "hand.r", "head"]) check(gap(s, k) < 0.01, `${k} comes loose after ${s} seconds: ${gap(s, k)}`);
        for (let s = 0; s <= 3; s += 0.1) {
          const low = lowest(shapesAt(S.o, s).filter((o) => o.limb));
          check(Math.abs(low) < 0.025, `the feet are ${low} over the floor after ${s} seconds`);
        }
        const bad = await open([{ add: "Man", act: "walk", move: [{ sec: 1, pose: "Sit" }] }, { add: "Pine", move: [{ sec: 1, pose: "Sit" }] }, { add: "Man", move: [{ sec: 1, pose: "Fly" }] }]);
        for (const t of ["act", "Pine", "Fly"]) check(bad.some((b) => b.includes(`"${t}"`)), "nothing is said about " + t);
      }
      // parts of its own: each copy is one shape at just the place that is written
      {
        const Window = [{ type: "box", p: [0, 1, 0], s: [0.5, 1, 0.1], mat: { svg: "<svg viewBox='0 0 2 2'><rect width='2' height='2' fill='#ff0000'/></svg>" } }, { type: "sphere", n: "Knob", p: [0.3, 1, -0.2], s: 0.1, mat: "Brass" }],
          parts = { Window, Floor: [{ add: "window", p: [-1, 0, 0] }, { add: "Window", p: [1, 0, 0] }, { add: "Pine", p: [0, 0, 2] }] },
          room = [
            { add: "window", p: [3, 2, 1], row: { num: 300, step: [0, 0, 0.1] } },
            { add: "Window", n: "Big", p: [0, 0, 0], size: 2, ry: 90, move: [{ sec: 2, p: [0, 5, 0] }] },
            { add: "Floor", p: [-9, 0, 0] },
            { type: "box", n: "Table", p: [20, 0.5, 0], s: [1, 0.5, 1] },
            { add: "Window", on: "Table" },
            { type: "sphere", on: "Big", p: [0, 0, 0], s: 0.1 },
            { add: "Window", p: [30, 0, 0], cover: "moss" },
            { type: "scat", p: [0, 0, 30], scat: { num: 3, of: [{ add: "Window" }] } },
          ];
        let wrong = await open(room, { parts, cam: { look: "Big" } });
        check(!wrong.length, "parts are not understood: " + wrong);
        const a = S.o.filter(isPart),
          near = (p, q) => about(p, q, 0.001);
        check(a.length == 303 && S.o.length == 308 && Object.keys(usedOwn()).length == 2, `each part is not one shape: ${a.length} of ${S.o.length}`);
        const at = (o) => partShapes(o).map((q) => q.p);
        check(near(at(a[0])[0], [3, 3, 1]) && near(at(a[0])[1], [3.3, 3, 0.8]) && near(at(a[299])[0], [3, 3, 30.9]), "a part is in the wrong place " + at(a[0]));
        check(near(at(a[300])[1], [-0.4, 2, -0.6]) && near(at({ ...a[300], ...shapesAt(S.o, 2)[300] })[0], [0, 7, 0]), "a part is turned or moved wrong " + at(a[300]));
        check(near(at(a[302])[0], [20, 2, 0]) && Math.abs(S.o[304].p[1] - 4.1) < 0.01, "parts on things are at the wrong height " + [at(a[302])[0], S.o[304].p]);
        const floor = partShapes(a[301]);
        check(floor.length > 4 && near(floor[0].p, [-10, 1, 0]) && near(floor[2].p, [-8, 1, 0]), "a part in a part is wrong");
        check(a.every((o) => insideOf(o).filter((q) => q.mat.svg || (q.mat.tex == "image" && !q.mat.src)).length == 0) && insideOf(a[0])[0].mat.src, "a drawing in a part is lost");
        check(S.o[306].mat.cover == "moss" && insideOf(S.o.at(-1)).length == 2, "a part with moss, or one that is scattered, is not ordinary shapes");
        // saved and opened again, and the same after undo
        const text = sceneText(),
          places = JSON.stringify(a.slice(0, 302).map(at));
        // in the window, twice in the floor, and in those that are ordinary shapes
        check(text.split("data:image").length - 1 <= 5, "a part is stored many times: " + text.split("data:image").length);
        for (const k in OWN) if (usedOwn()[k]) OWN[k] = { ...OWN[k], of: [] }; // the file has all of it
        await openScene(JSON.parse(text), "test");
        check(S.o.length == 308 && JSON.stringify(S.o.filter(isPart).slice(0, 302).map(at)) == places && nameOf(S.o[0]) == "Window", "a saved part is not as before");
        commit();
        select(S.o[0].id);
        press("Make separate shapes", $("ff"));
        check(S.o.length == 309 && S.o.filter(isPart).length == 302 && selO().length == 2 && near(S.o[0].p, [3, 3, 1]), "a part cannot be taken apart");
        $("undo").click();
        check(S.o.length == 308 && S.o.filter(isPart).length == 303, "undo does not bring a part back");
        check(openGLB((await modelFile("x", [S.o[0]], "glb")).buffer), "a part cannot be saved as GLB");
        await open([{ add: "Window", p: [0, 0, 0] }, { add: "Window", p: [0, 3, 0] }], { parts });
        check(troubles().some((t) => /"Window" at .* floats/.test(t)) && !troubles().some((t) => /is under|completely/.test(t)), "a part that floats is not told: " + troubles());
        wrong = await open([{ add: "A", p: [0, 0, 0] }, { add: "Windw" }, { type: "box" }], { parts: { A: [{ type: "box" }, { add: "B" }], B: [{ add: "A" }, { type: "cone", move: [{ sec: 1, p: [0, 1, 0] }] }], C: [] } });
        for (const t of ["inside itself", "cannot move", '"C" needs', '"Windw"']) check(wrong.some((b) => b.includes(t)), `nothing is said about ${t}: ${wrong}`);
      }
      // materials by name: one that builds on another, one that takes the place of a ready one, and one that is changed where it is used
      check(
        !(await open(
          [{ type: "box", mat: "hull" }, { type: "box", mat: { use: "Old hull", gloss: 0.3 } }, { type: "box", mat: "Gold" }, { group: "G", of: [{ type: "scat", scat: { num: 2, of: [{ type: "box", mat: "Hull" }] } }] }, { add: "Man", who: { top: "tee", low: "long", shoe: "shoes" }, cloth: { top: "Hull" } }],
          { mats: { Hull: { use: "Copper", a: "#112233" }, "Old hull": { use: "Hull", tex: "rust" }, gold: { a: "#00ff00" } } },
        )).length,
        "materials with a name are not understood",
      );
      const [hull, worn, gold, kit] = S.o;
      check(hull.mat.a == "#112233" && hull.mat.refl == MATS.Copper.refl && worn.mat.a == "#112233" && worn.mat.tex == "rust" && worn.mat.gloss == 0.3 && hull.mat.gloss == MATS.Copper.gloss, "a material with a name is wrong " + JSON.stringify([hull.mat, worn.mat]));
      check(gold.mat.a == "#00ff00" && kit.scat.of[0].mat.a == "#112233" && S.o.some((o) => o.limb?.k == "chest" && o.mat.a == "#112233") && !S.mats, "a material with a name is not used everywhere");
      check(MATS.Gold.a == "#ffbd33" && !(await open([{ type: "box", mat: "Gold" }])).length && S.o[0].mat.a == "#ffbd33", "the next scene has the materials of the one before");
      check((await open([{ type: "box", mat: "Hull" }], { mats: { Deck: { use: "Cheese" } } })).length == 2, "a wrong name in mats is not told");
      // drawings
      const svg = "<svg viewBox='0 0 2 2'><rect width='1' height='2' fill='#ff0000'/></svg>",
        pixel = async (src, x) => { const i = new Image(); i.src = src; await i.decode(); const c = el("canvas", { width: i.width, height: i.height }).getContext("2d"); c.drawImage(i, 0, 0); return [...c.getImageData(i.width * x, 9, 1, 1).data]; };
      check(!(await open([{ type: "box", mat: { svg, a: "#0000ff", logo: { svg, on: "top" } } }])).length, "an SVG picture is not understood");
      const M = S.o[0].mat;
      check(M.tex == "image" && about(await pixel(M.src, 0.2), [255, 0, 0, 255], 9) && about(await pixel(M.src, 0.8), [0, 0, 255, 255], 9), "the SVG picture is wrong");
      check(M.logo.on == "top" && (await pixel(M.logo.src, 0.2))[3] == 255 && (await pixel(M.logo.src, 0.8))[3] == 0, "the logo is not clear where nothing is drawn");
      // a sun with stripes, where the sky shows through, and a grid that does not fade away
      {
        check(!(await open([{ type: "box" }], { w: { use: "Neon Sunset", bars: 6.2 } })).length && S.w.bars == 6 && S.w.floor == "neon", "a striped sun is not understood");
        check(clean({ o: [] }).w.city == 0 && clean({ o: [], w: { city: 9 } }).w.city == 1.5, "an old scene gets a city");
        check(clean({ o: [] }).w.bars == 0 && clean({ o: [], w: { bars: 99 } }).w.bars == 20, "an old scene gets stripes");
        const up = (w) => {
            const K = comp({ ...S, w: { ...S.w, ...w }, o: [] }, true), d = skyHere(K, 1024, 256, 512), a = [];
            for (let y = 0; y < 256; y++) a.push([...d.slice((y * 1024 + 512) * 4, (y * 1024 + 512) * 4 + 3)]);
            return a;
          },
          [sun, sky, planet] = [up({}), up({ planet: 0 }), up({ bars: 0 })],
          same = sun.map((c, i) => about(c, sky[i], 1)),
          size = planet.filter((c, i) => !about(c, sky[i], 1)).length;
        let gaps = 0;
        for (let i = 1; i < 256; i++) gaps += same[i - 1] && !same[i];
        check(size > 20 && gaps >= 3 && gaps <= 7, `the sun has ${gaps} stripes of sky in ${size} lines`);
      }
      // sharper ones, in the finished picture and the preview
      {
        const lines = "<svg viewBox='0 0 512 512'><rect width='512' height='512' fill='#fff'/><path d='" + Array.from({ length: 256 }, (_, i) => `M${i * 2 + 0.5} 0V512`).join("") + "' stroke='#000'/></svg>",
          jumps = async (px) => {
            const bad = await open([{ type: "box", mat: { svg: lines, px } }]), m = S.o[0].mat;
            while (!comp(S).o[0].m.img) await new Promise((r) => setTimeout(r, 20));
            const d = comp(S).o[0].m.img, n = Math.sqrt(d.length / 4);
            let k = 0;
            for (let x = 1; x < n; x++) k += Math.abs(d[x * 4] - d[x * 4 - 4]) > 100;
            GLS.draw(comp(S), cam(S.cam, 4 / 3));
            drawHere({ K: comp(S), W: 8, H: 8, cs: [cam(S.cam, 1)], MD: 2, aa: 1 }, 0, 8);
            return [bad.length, n, k, clean(copy(S)).o[0].mat.px];
          },
          [usual, sharp, odd] = [await jumps(), await jumps(512), await jumps(700)];
        check(usual[0] == 0 && usual[1] == 256 && usual[2] < 20 && !usual[3], "a drawn texture is not as before: " + usual);
        check(sharp[0] == 0 && sharp[1] == 512 && sharp[2] > 400 && sharp[3] == 512, "a drawn texture is not sharper: " + sharp);
        check(odd[0] == 1 && odd[1] == 256, "a wrong px is not told: " + odd);
      }
      check((await open([{ type: "box", mat: { svg: "<svg><rect></svg>" } }])).some((w) => /SVG/.test(w)), "a broken SVG is not told");
      // a car that drives two meters to the right while its wheel turns twice, and a camera that goes around
      check(
        !(await open(
          [
            { group: "Car", p: [0, 0, 5], ry: 90, size: 2, move: [{ sec: 2, p: [2, 0, 5] }], of: [{ type: "box", p: [0, 1, 0] }, { type: "cyl", p: [0, 0, 1], move: [{ sec: 2, rx: 720 }] }] },
            { type: "sphere", mat: { a: "#000000" }, move: [{ sec: 4, a: "#ffffff" }] },
            { add: "Man", p: [0, 0, 9], act: "Run" },
          ],
          { film: [{ sec: 0, yaw: 0, dist: 5 }, { sec: 4, yaw: 360 }], long: 5 },
        )).length,
        "an animation is not understood",
      );
      const end = filmLong(),
        then = (s) => shapesAt(S.o, s);
      check(Math.abs(end - 5) < 0.01, "the video is not 5 seconds: " + end);
      check(about(then(0)[0].p, [0, 2, 5]) && about(then(1)[0].p, [1, 2, 5], 0.1) && about(then(2)[0].p, [2, 2, 5]) && about(then(5)[0].p, [2, 2, 5]), "the group does not move right " + then(1)[0].p);
      check(about(then(0)[1].p, [2, 0, 5]) && about(then(2)[1].p, [4, 0, 5]), "the wheel does not follow " + then(2)[1].p);
      const spin = Array.from({ length: 41 }, (_, i) => rotOf(then(i / 20)[1])),
        turned = spin.slice(1).reduce((n, R, i) => n + 2 * Math.acos(cl(Math.abs(quatOf(mul3(flip3(spin[i]), R))[3]), 0, 1)), 0);
      check(Math.abs(turned - 4 * Math.PI) < 0.1, "the wheel turns " + turned / 2 / Math.PI + " times");
      check(Math.abs(hex(then(2)[2].mat.a)[0] - 0.5) < 0.05 || then(2)[2].mat.a == "#808080", "the color does not change " + then(2)[2].mat.a);
      check(then(3).find((o) => o.who).p[2] < then(0).find((o) => o.who).p[2] - 5, "nobody runs");
      const round = flight(S.film, FPS).map((c) => c.yaw);
      check(Math.abs(Math.abs(round.at(-1) - round[0]) - 360) < 1, "the camera does not go around: " + round.at(-1));
      // the lens of the camera, and half of it makes things twice as large
      const wide = (fov) => proj(cam({ ...S.cam, fov }, 4 / 3), [1, 1, 0])[0] - proj(cam({ ...S.cam, fov }, 4 / 3), [0, 1, 0])[0],
        had = copy(S);
      check(!(await open([{ type: "box" }], { cam: { yaw: 0, pitch: 0, dist: 6, fov: 0.5, t: [0, 1, 0] }, film: [{ sec: 0, fov: 1 }, { sec: 4, fov: 0.5 }] })).length && S.cam.fov == 0.5, "fov is not understood: " + S.cam.fov);
      check(Math.abs(wide(0.5) / wide(1) - 2) < 1e-6, "half the fov does not make things twice as large");
      check(flight(S.film, FPS)[0].fov == 1 && flight(S.film, FPS).at(-1).fov == 0.5, "the camera does not zoom in a video");
      // how a step gets there, for places, groups, colors, poses and the camera
      {
        const to = (how, more) => ({ sec: 2, how, ...more }),
          all = Object.keys(HOWS);
        check(
          !(await open(
            [
              ...all.map((how, i) => ({ type: "box", p: [0, 0, i * 3], mat: { glow: 0 }, move: [{ sec: 1 }, to(how, { p: [4, 0, i * 3], glow: 1 }), { sec: 3 }] })),
              { group: "G", p: [0, 0, -5], move: [to("Drop", { p: [4, 0, -5], ry: 90 })], of: [{ type: "box", p: [1, 0, 0] }] },
              { add: "Man", p: [-5, 0, 0], who: { top: "tee", low: "long", shoe: "shoes" }, move: [to("bounce", { pose: "Cheer" })] },
            ],
            { film: [{ sec: 0, dist: 10 }, { sec: 2, dist: 20, how: "drop" }], long: 4 },
          )).length,
          "how is not understood",
        );
        const was = [0.1, 0.25, 0.5, 0.8].map((t) => [t, shapesAt(S.o, 1 + t), shapesAt(S.o, t * 2)]);
        for (const [t, a, b] of was) {
          all.forEach((how, i) => {
            check(Math.abs(a[i].p[0] / 4 - ease(how, t)) < 0.03, `${how} is at ${a[i].p[0] / 4} after ${t}`);
            check(Math.abs(a[i].mat.glow - cl(ease(how, t), 0, 1)) < 0.03, `${how} glows ${a[i].mat.glow} after ${t}`);
          });
          const e = t * t, c = Math.cos(e * Math.PI / 2), s = Math.sin(e * Math.PI / 2);
          check(about(b[all.length].p, [4 * e + c, 0, -5 - s], 0.03), "a group does not drop: " + b[all.length].p);
        }
        check(Math.abs(flight(S.film, 10)[10].dist - 12.5) < 0.1, "the camera does not drop: " + flight(S.film, 10)[10].dist);
        check(S.o.every((o) => shapesAt([o], 2)[0].p.every((v, i) => Math.abs(v - shapesAt([o], 3.5)[0].p[i]) < 0.02)), "something is not there in time");
        check((await open([{ type: "box", move: [{ sec: 1, how: "fly" }] }])).some((w) => w.includes("fly")), "a wrong how is not told");
      }
      // a spotlight that points at something, and dust that flies there
      {
        check(
          !(await open([
            { type: "cyl", p: [3, 4, 0], light: 2, spot: 30, to: [0, 1, 0] },
            { group: "Stand", p: [5, 0, 0], ry: 90, of: [{ type: "cyl", p: [0, 3, 0], light: 2, spot: { wide: 500, soft: 0 }, to: [0, 0, 3] }] },
            { type: "sphere", light: 2 },
          ])).length,
          "a spotlight is not understood",
        );
        const [a, b, c] = S.o,
          down = (o) => { const R = rotOf(o); return [-R[1], -R[4], -R[7]]; };
        check(a.spot.wide == 30 && a.spot.soft == 0.3 && b.spot.wide == 170 && b.spot.soft == 0 && !c.spot, "the spotlight has other settings");
        check(about(down(a), [-Math.SQRT1_2, -Math.SQRT1_2, 0], 0.01), "the spotlight points at " + down(a));
        check(about(down(b), [Math.SQRT1_2, -Math.SQRT1_2, 0], 0.01), "a spotlight in a group points at " + down(b));
        check(!(await open([{ type: "box", light: 1, spot: { wide: 40, through: "Blinds" } }])).length && S.o[0].spot.through == "blinds" && S.o[0].spot.soft == 0.1 && comp(S).lamps[0].through == 1, "blinds are not understood");
        check((await open([{ type: "box", light: 1, spot: { wide: 40, through: "cheese" } }])).length == 1 && !S.o[0].spot.through, "a wrong thing for the light to go through is not told");
        check((await open([{ type: "box", light: 1, spot: 30, to: "x" }])).length == 1, "a wrong place to point at is not told");
        // a flat lamp: its side points at the place, it is kept, and it is no spotlight
        check(!(await open([{ type: "box", p: [3, 4, 0], s: [0.5, 0.1, 0.5], light: 2, panel: "Front", to: [0, 1, 0] }])).length && clean(JSON.parse(JSON.stringify(S))).o[0].panel == "front", "a flat lamp is not understood");
        {
          const [l] = comp(S).lamps;
          check(about([-l.r[1], -l.r[4], -l.r[7]], [-Math.SQRT1_2, -Math.SQRT1_2, 0], 0.01) && about(l.flat, [0.5, 0.1]), "a flat lamp points another way");
        }
        check((await open([{ type: "box", light: 1, panel: "bottom", spot: 30 }])).length == 1 && S.o[0].panel && !S.o[0].spot, "a flat lamp is a spotlight too");
        check((await open([{ type: "box", light: 1, panel: "under" }])).length == 1 && !S.o[0].panel, "a wrong side is not told");
        const made = (light) => comp({ ...S, o: [{ ...a, light, reach: 100 }], w: W0({ floor: "plain", fa: "#202020", refl: false }) }, true),
          [on, off] = [made(2), made(0)],
          // how much the lamp adds on the floor at x, seen from above
          floor = (x) => {
            const [p, q] = [on, off].map((K) => drawHere({ K, W: 1, H: 1, cs: [cam({ yaw: 0, pitch: 80, dist: 2, t: [x, 0, 0], fov: 0.01 }, 1)], MD: 1, aa: 1 }, 0, 1).data[1]);
            return p - q;
          };
        check(floor(-1) > 20 && floor(3) == 0 && floor(8) == 0, `the lamp adds ${[floor(-1), floor(3), floor(8)]} in and beside its light`);
      }
      // things on other things, also on terrain and in groups, and whatever order they are in
      {
        const low = (i) => bnds([S.o[i]])[0][1];
        check(
          !(await open([
            { type: "sphere", on: "book", s: 0.1 },
            { type: "box", n: "Book", on: "Table", p: [3, 0, 0], s: [0.2, 0.05, 0.2] },
            { type: "cyl", n: "Table", p: [3, 0.5, 0], s: [1, 0.5, 1] },
            { type: "box", on: "Table", p: [3.5, 0.2, 0], s: [0.1, 0.1, 0.1], rz: 45 },
            { type: "box", n: "Table", p: [-5, 1, 0], s: [1, 1, 1] },
            { type: "sphere", on: "Table", p: [-5, 0, 0], s: 0.2, move: [{ sec: 2, p: [-5, 1, 0] }] },
            { type: "sphere", on: "Table", p: [3, 0, 0.6], s: 0.1, light: 2, spot: 30, to: [0, 1.1, 0.6] },
          ])).length,
          "things on other things are not understood",
        );
        check(about([low(0), low(1), low(3), low(5)], [1.1, 1, 1.2, 2], 0.01) && about(S.o[0].p, [3, 1.2, 0]), "things are at the wrong height: " + [low(0), low(1), low(3), low(5)]);
        check(Math.abs(shapesAt(S.o, 2)[5].p[1] - 3.2) < 0.01, "what is on something does not move from there");
        check(-rotOf(S.o[6])[1] < -0.99, "a lamp on something points the wrong way");
        check(!(await open([{ type: "land", n: "Hill", p: [0, 1, 0], s: [8, 2, 8], land: { k: "hills", v: 4, n: 2, r: 0.4 } }, ...[-3, 0, 3].map((x) => ({ add: "Man", on: "Hill", p: [x, 0, 1] })), { type: "scat", on: "Hill", scat: { num: 9, of: [{ type: "cone" }] } }])).length, "things on terrain are not understood");
        const hill = made(S.o[0]) && S.o[0];
        K = comp({ ...S, o: [hill] });
        for (const x of [-3, 0, 3]) {
          findHit(x, 50, 1, 0, -1, 0);
          const feet = lowest(S.o.filter((o) => o.limb && Math.abs(o.p[0] - x) < 1));
          check(Math.abs(feet - (50 - hT)) < 0.01, `a man on a hill at ${x} is at ${feet} and not ${50 - hT}`);
        }
        check(S.o.at(-1).scat.on[0] == hill.id && spread(S.o.at(-1)).n == 9, "a scatter does not stand on the hill");
        check(!(await open([{ type: "box", p: [9, 0, 0] }, { group: "Set", p: [0, 2, 0], size: 2, of: [{ type: "box", n: "Desk", p: [0, 1, 0] }, { type: "box", n: "Cup", on: "Desk", s: 0.1 }] }])).length && Math.abs(low(2) - 6) < 0.01, "things on others in a group are wrong: " + low(2));
        const bad = await open([{ type: "box", n: "A", on: "Nothing" }, { type: "box", n: "B", on: "C" }, { type: "box", n: "C", on: "B" }, { type: "box", on: "A", p: [50, 0, 0] }]);
        check(bad.length == 3 && /"Nothing"/.test(bad.join()) && /not above "A"/.test(bad.join()) && S.o.length == 4, "what has nothing to be on is not told: " + bad);
      }
      // the camera looks at something by its name, also when it moves
      {
        const things = [{ type: "box", n: "Ship", p: [8, 2, 5], s: [3, 0.5, 1], move: [{ sec: 4, p: [-8, 2, 5] }] }, { add: "Man", p: [0, 0, 0] }, { type: "sphere", p: [0, 9, 0] }],
          // where shape o is in the picture that camera c gives: the largest of its width and height, and its middle
          seen = (o, c, a = 4 / 3) => {
            const p = wpts(o, LN.box).flat().map((p) => proj(cam(c, a), p)),
              [x, y] = [0, 1].map((i) => [Math.min(...p.map((q) => q[i])), Math.max(...p.map((q) => q[i]))]);
            return { size: Math.max(x[1] - x[0], y[1] - y[0]) / 2, mid: Math.hypot(x[0] + x[1], y[0] + y[1]) / 2 };
          },
          good = (q, fill) => Math.abs(q.size - fill) < 0.04 && q.mid < 0.1;
        check(!(await open(things, { cam: { look: "ship", fill: 0.6, yaw: 30, pitch: 10 } })).length && S.cam.yaw == 30 && good(seen(S.o[0], S.cam), 0.6), "the camera does not look at the ship: " + JSON.stringify([S.cam, seen(S.o[0], S.cam)]));
        await openScene({ S: { o: things, cam: { look: "Ship", fill: 0.6 } }, OUT: { size: "480x640" } }, "test");
        check(good(seen(S.o[0], S.cam, 3 / 4), 0.6), "the camera does not know how wide the picture is");
        OUT = { ...OUT0 };
        await open(things, { film: [{ sec: 0, look: "Ship", fill: 0.4 }, { sec: 2, yaw: 40 }, { sec: 4, fill: 0.8 }, { sec: 5, dist: 9 }, { sec: 6, look: ["Man", "Ship"] }] });
        for (const [s, fill] of [[0, 0.4], [2, 0.4], [4, 0.8]]) check(good(seen(shapesAt(S.o, s)[0], S.film.cam[s]), fill), "the camera does not follow the ship at second " + s);
        check(S.film.cam[5].dist == 9 && about(S.film.cam[5].t, S.film.cam[4].t), "a distance does not end what the camera looks at");
        check(shapesAt(S.o, 6).filter((o) => o.type != "sphere" || o.limb).every((o) => o.p.every(Number.isFinite) && proj(cam(S.film.cam[6], 4 / 3), o.p)?.every((v) => Math.abs(v) < 0.75)), "the camera does not show both");
        check((await open(things, { cam: { look: "Cow" } })).length == 1, "nothing is said about a name that is not there");
      }
      // copies along a path, and off a road
      {
        const of = [{ type: "box", p: [0, 0.1, 0], s: 0.1 }],
          road = { type: "box", n: "Road", p: [0, 0.02, 0], s: [1, 0.02, 20] },
          row = { type: "scat", along: [[-5, 0, 0], [5, 0, 10]], wide: 2, scat: { num: 20, of } },
          off = ([x, z]) => Math.abs(z - x - 5) / Math.SQRT2;
        check(!(await open([row, road, { ...row, along: [[0, 0, 0], [6, 0, 0]], p: [0, 3, -9], ry: 90, not: ["road"] }, { group: "G", p: [0, 0, 40], size: 2, of: [{ ...row, not: "Post" }, { type: "box", n: "Post", s: 0.2 }] }])).length, "a path is not understood");
        const [a, , b, c] = S.o;
        check(spread(a).n == 20 && spread(a).spots.every((p) => off(p) <= 1.01), "copies are not along the path: " + spread(a).spots);
        check(b.scat.not[0] == S.o[1].id && Math.abs(pathOf(b)[1][2] + 15) < 0.01 && Math.abs(pathOf(b)[1][1] - 3) < 0.01, "a path that is turned goes to " + pathOf(b));
        check(c.scat.not[0] == S.o[4].id && about(pathOf(c)[0], [-10, 0, 40]) && about(pathOf(c)[1], [10, 0, 60]), "a path in a group goes to " + pathOf(c));
        const again = clean(copy(S));
        check(JSON.stringify(again.o.map((o) => o.scat)) == JSON.stringify(S.o.map((o) => o.scat)), "a path is not saved as it was");
        check(!(await open([{ type: "scat", p: [0, 0, 0], s: [5, 1, 5], not: "Road", scat: { num: 60, of } }, road])).length && spread(S.o[0]).spots.every(([x, , r]) => Math.abs(x) >= 1 + r * 0.9), "copies are on the road");
        for (const [o, what] of [
          [{ type: "box", along: [[0, 0, 0], [1, 0, 0]] }, /for a "scat"/],
          [{ type: "box", not: "Road" }, /for a "scat"/],
          [{ ...row, along: [[0, 0, 0]] }, /2 to 100 points/],
          [{ ...row, along: [[0, 0, 0], [150, 0, 0]] }, /it can be 100/],
          [{ ...row, s: [1, 1, 1] }, /"s" does nothing/],
          [{ ...row, not: "River" }, /nothing solid called "River"/],
          [{ ...row, scat: { ...row.scat, not: "Road" } }, /beside "scat"/],
        ]) {
          const bad = await open([o, road]);
          check(bad.length == 1 && what.test(bad[0]), `${what} is not told: ` + bad);
        }
      }
      // things at a place in the picture
      {
        const at = (o, c = S.cam, a = 4 / 3) => {
            const e = cam(c, a),
              m = midB(bnds([o].flat()));
            return [...proj(e, m).slice(0, 2).map((v, i) => (i ? 1 - v : 1 + v) / 2), Math.hypot(...m.map((v, i) => v - e.e[i]))];
          },
          view = { yaw: 30, pitch: 10, dist: 12, t: [1, 2, 3] },
          box = { type: "box", s: [0.3, 0.2, 0.3] },
          good = (q, to, what) => check(about(q, to, 0.02), `${what} is at ${q} and not ${to}`);
        check(!(await open([{ ...box, framed: [0.6, 0.5], away: 35 }, { ...box, framed: [0, 0], away: 9 }, { ...box, framed: [0.5, 0.5] }, { add: "Pine", framed: [0.2, 0.7], away: 20 }], { cam: view })).length, "places in the picture are not understood");
        good(at(S.o[0]), [0.6, 0.5, 35], "a box");
        good(at(S.o[1]), [0, 0, 9], "a box in the corner");
        good(S.o[2].p, view.t, "a box in the middle");
        good(at(S.o.slice(3)), [0.2, 0.7, 20], "a tree");
        check(S.o.every((o) => !("framed" in o) && !("away" in o)), "framed is saved");
        // another form of the picture, a camera that looks at something, and something on what is framed
        await openScene({ S: { o: [{ ...box, framed: [0.9, 0.1], away: 15 }], cam: view }, OUT: { size: "480x640" } }, "test");
        good(at(S.o[0], S.cam, 3 / 4), [0.9, 0.1, 15], "a box in a high picture");
        OUT = { ...OUT0 };
        check(!(await open([{ type: "sphere", on: "Table", s: 0.1 }, { ...box, n: "Table", framed: [0.3, 0.6], away: 10 }, { ...box, n: "Cup", on: "Desk" }, { ...box, n: "Desk", p: [4, 1, 0] }], { cam: { look: "Cup", fill: 0.2, yaw: 10 } })).length, "framed does not work beside look and on");
        good(at(S.o[1]), [0.3, 0.6, 10], "a table");
        good(S.o[0].p, S.o[1].p.map((v, i) => v + (i == 1 ? 0.3 : 0)), "a ball on a table");
        // in a video, and a lamp that points at something
        check(!(await open([{ ...box, framed: [0.4, 0.4], away: 8, move: [{ sec: 2, p: [0, 2, 0] }] }, { type: "sphere", s: 0.1, light: 1, spot: 30, framed: [0.5, 0.1], away: 6, to: [0, 0, 0] }], { cam: view, film: [{ sec: 0, yaw: -40 }, { sec: 3, yaw: 0 }] })).length, "framed is not understood in a video");
        good(at(shapesAt(S.o, 0)[0], S.film.cam[0]), [0.4, 0.4, 8], "a box that moves");
        good(shapesAt(S.o, 2)[0].p, shapesAt(S.o, 0)[0].p.map((v, i) => v + (i == 1 ? 2 : 0)), "a box that has moved");
        const R = rotOf(S.o[1]), far = Math.hypot(...S.o[1].p);
        good([-R[1], -R[4], -R[7]], S.o[1].p.map((v) => -v / far), "the light of a framed lamp");
        // what is wrong
        for (const [o, more, what] of [
          [{ ...box, framed: [0.5, 0.5] }, {}, /Give the scene a "cam"/],
          [{ ...box, n: "Ship", framed: [0.5, 0.5] }, { cam: { look: "Ship" } }, /The camera looks at "Ship"/],
          [{ ...box, framed: [60, 50] }, { cam: view }, /needs two numbers/],
          [{ ...box, framed: [0.5, 0.5], away: -2 }, { cam: view }, /"away" in "box"/],
          [{ ...box, away: 5 }, { cam: view }, /nothing without "framed"/],
          [{ ...box, framed: [0.5, 0.5], p: [1, 0, 0] }, { cam: view }, /"p" does nothing/],
          [[{ ...box, n: "Table" }, { ...box, framed: [0.5, 0.5], on: "Table" }], { cam: view }, /both "framed" and "on"/],
          [{ ...box, framed: [0.5, 0.5], away: 300 }, { cam: view }, /more than 200 meters/],
          [{ ...box, framed: [0.5, 0.5], row: { num: 2, step: [1, 0, 0] } }, { cam: view }, /beside "row"/],
          [{ group: "Set", of: [{ ...box, framed: [0.5, 0.5] }] }, { cam: view }, /inside something else/],
        ]) {
          const bad = await open([o].flat(), more);
          check(bad.length == 1 && what.test(bad[0]) && S.o.length, `${what} is not told: ` + bad);
        }
      }
      // rows, grids and rings
      {
        check(!(await open([{ type: "box", p: [1, 2, 3], s: 0.1, row: { num: 4, step: [2, 0, 0.5] } }])).length && S.o.length == 4 && about(S.o[0].p, [1, 2, 3]) && about(S.o[3].p, [7, 2, 4.5]), "a row is wrong");
        check(!(await open([{ type: "box", s: 0.1, row: { num: [3, 2], step: [[1, 0, 0], [0, 2, 0]] } }])).length && S.o.length == 6 && new Set(S.o.map((o) => o.p + "")).size == 6 && about(S.o[5].p, [2, 2, 0]), "a grid is wrong");
        const out = (o) => turn3(rotOf(o), [0, 0, -1]);
        check(!(await open([{ type: "box", p: [5, 1, 0], s: 0.1, ring: { num: 4, r: 2 }, move: [{ sec: 2, p: [5, 1, -1] }] }])).length && S.o.length == 4 && about(S.o[0].p, [5, 1, -2]), "a ring is wrong");
        for (const o of S.o) check(about(out(o), o.p.map((v, i) => (v - [5, 1, 0][i]) / 2)) && about(shapesAt([o], 2)[0].p, o.p.map((v, i) => v + out(o)[i])), "one in a ring does not look or move out: " + [o.p, out(o)]);
        await open([{ add: "Man", ry: 180, ring: { num: 3, r: 2 } }, { type: "box", ring: { num: 3, r: 2, turn: false } }]);
        check(S.o.filter((o) => o.who).every((o) => out(o)[0] * o.p[0] + out(o)[2] * o.p[2] < -1.7) && new Set(S.o.filter((o) => o.limb).map((o) => o.g)).size == 3 && S.o.slice(-3).every((o) => !o.ry), "people in a ring do not look in");
        check(!(await open([{ type: "box", p: [0, 1, 0], s: [1, 1, 1], ring: { num: 6, r: 3 }, row: { num: 2, step: [0, 4, 0] } }, { type: "pyr", n: "Hill", s: [4, 2, 4], p: [20, 2, 0] }, { type: "sphere", on: "Hill", p: [20, 0, 0], s: 0.1, row: { num: 3, step: [1, 0, 0] } }])).length && S.o.length == 16, "a ring in a row is not understood");
        check(about(S.o.slice(-3).map((o) => o.p[1]), [4.1, 3.1, 2.1]), "a row does not stand on a hill: " + S.o.slice(-3).map((o) => o.p[1]));
        const bad = await open([{ type: "box", row: 5 }, { type: "box", row: { num: [2, 2], step: [1, 0, 0] } }, { type: "box", ring: { num: 3 } }, { type: "box", row: { num: 5000, step: [1, 0, 0] } }]);
        check(bad.length == 3 && S.o.length == 4, "a wrong row is not told: " + bad);
      }
      // what looks like a mistake
      {
        const told = async (o, more) => troubles((await open(o, { w: "Studio", cam: { yaw: 0, pitch: 8, dist: 8, t: [0, 1, 0] }, ...more })).names),
          table = { type: "box", n: "Table", p: [0, 0.5, 0], s: [1, 0.5, 0.6] },
          dressed = { top: "tee", low: "long", shoe: "shoes" };
        const good = await told([table, { type: "sphere", on: "Table", s: 0.1 }, { add: "Man", p: [2, 0, 0], who: dressed }, { add: "Woman", on: "Table", p: [0.4, 0, 0], who: dressed, wear: [{ on: "hat", type: "cyl", s: [0.1, 0.05, 0.1] }] }, { add: "House", p: [-3, 0, 2] }, { type: "fx", fx: "fire" in FX ? "fire" : "flames", p: [0, 3, 0] }]);
        check(!good.length, "a good scene has faults: " + good);
        const bad = await told([table, { type: "cyl", n: "Cup", p: [0.3, 1.4, 0], s: 0.1 }, { type: "sphere", n: "Coin", p: [-0.5, 0.6, 0], s: 0.1 }, { add: "Pine", p: [40, 0, 0] }, { type: "box", n: "Rock", p: [1, -3, 0] }, { add: "Man", p: [2, 0.5, 0] }]);
        for (const t of [/^"Cup" at \[0.3, 1.4, 0\] floats 0.3 above "Table"/, /^"Coin".* completely inside "Table"/, /^"Pine".*outside the picture/, /^"Rock".*under the floor/, /^"Man".*floats 0.5 above the floor/]) check(bad.some((q) => t.test(q)), `${t} is not told: ` + bad);
        check(!bad.some((t) => /^"Table"/.test(t)), "the table has faults: " + bad);
        const row = await told([{ type: "box", n: "Lamp", p: [-2, 2, 0], s: 0.1, row: { num: 9, step: [0.5, 0, 0] } }]);
        check(row.length == 4 && row[3].startsWith("6 more"), "a row is not told once: " + row);
        check(!(await told([{ type: "box", p: [0, 2, 0] }], { w: "Color Fade" })).length, "something floats in empty space");
        check(!(await told([{ type: "box", p: [30, 1, 0], move: [{ sec: 2, p: [0, 1, 0] }] }])).length, "what comes into the picture is told");
      }
      // ready looks, in a file and in the panel
      {
        const old = { ...OUT },
          scene = (out, w) => openScene({ S: { o: [{ type: "box" }], w }, OUT: out }, "test");
        check(!(await scene({ use: "tape machine", bloom: 2 }, { use: "Meadow", haze: 0.1 })).length, "a ready look is not understood");
        check(OUT.retro == "vhs" && OUT.look == "warm" && OUT.bloom == 2 && S.w.soft == 0.6 && S.w.haze == 0.1 && S.w.floor == "grass", "a ready look has other settings: " + JSON.stringify([OUT, S.w]));
        for (const [n, q] of Object.entries(STYLES)) {
          const all = cleanOut({ use: n });
          check(Object.entries(q.out).every(([k, v]) => all[k] === v) && Object.keys(q.out).every((k) => STYLED.includes(k)), "a setting in the look " + n + " is not there");
          const w = clean({ o: [], w: { ...W0(), ...q.w } }).w;
          check(Object.entries(q.w).every(([k, v]) => w[k] === v), "the light in the look " + n + " is wrong");
        }
        check((await scene({ use: "Cheese" })).length == 1, "a wrong look is not told");
        await scene({}, { use: "Studio" });
        const before = JSON.stringify(S.w);
        commit();
        panel();
        const menu = () => [...document.querySelectorAll("select")].find((q) => [...q.options].some((o) => o.value == "After hours"));
        check(!!menu() == !!FULL, "the menu with looks is in the wrong place");
        if (menu()) {
          const choose = (v) => {
            const q = menu();
            q.value = v;
            q.onchange();
          };
          OUT.size = "512x512";
          choose("After hours");
          check(OUT.bloom == 2 && OUT.size == "512x512" && S.w.salt == 8, "the menu does not set the look");
          check(menu().value == "After hours", "the menu does not show the look");
          choose("Tape machine");
          choose("None");
          check(STYLED.every((k) => OUT[k] === OUT0[k]) && OUT.size == "512x512", "a look leaves something behind");
          check(JSON.stringify(S.w) == before, "Normal does not give the old light back");
          check(menu().value == "None" && menu().selectedOptions[0].textContent == "Normal", "the menu does not show Normal");
          OUT.bloom = 1;
          panel();
          check(menu().value == "", "the menu shows a look that was changed");
          commit();
          choose("After hours");
          commit();
          step(un, re);
          check(JSON.stringify(S.w) == before, "the old light does not come back");
        }
        OUT = old;
        fit();
      }
      // nature and what has a page of its own is made of models, which are stored once however many there are
      for (const n of ["Bare tree", "Bush", "Grass tuft", "Flowers", "Rock", ...Object.keys(PARTS).filter((n) => PARTS[n].page)]) {
        const bad = await open([{ add: n, p: [3, 0, 1], size: 2 }, { add: n, p: [-3, 0, 0], ry: 40 }]),
          half = S.o.length / 2,
          [lo, hi] = bnds(S.o.slice(0, half));
        check(!bad.length && half >= 1 && S.o.slice(0, half).every((o, i) => (o.type != "mesh" || MESH[o.mesh]) && o.mesh == S.o[i + half].mesh && o.g == S.o[0].g) && S.o[0].g != S.o[half].g, n + " is not ready: " + bad);
        check(Math.abs(lo[1]) < 0.06 && hi[1] > (PARTS[n].page == "Office" ? 0.02 : 0.7) && Math.abs((lo[0] + hi[0]) / 2 - 3) < 1.5, n + " does not stand where it should: " + [lo, hi]);
      }
      // moss on all the parts of something ready, and on a shape
      check(!(await open([{ add: "Column", cover: "Moss" }, { type: "box", cover: "snow", lay: 0.9, mat: "Gold" }, { type: "box", mat: { use: "Gold", cover: "dust" } }])).length && S.o.slice(0, -2).every((o) => o.mat.cover == "moss" && o.mat.lay == 0.6 && o.mat.tex == "marble") && S.o.at(-2).mat.lay == 0.9 && S.o.at(-2).mat.a == MATS.Gold.a && S.o.at(-1).mat.cover == "dust", "nothing lies on top");
      check((await open([{ type: "box", cover: "mud" }])).some((t) => t.includes('"mud"')), "a wrong cover is not told");
      // what a picture costs: what is large in it takes time, and what is a model has the triangles
      {
        await open([{ type: "box", p: [0, 1, 0], s: [30, 30, 0.1], mat: "Chrome" }, { type: "model", n: "Thing", flat: [[0, 0], [1, 0], [0, 1]], p: [0, 0, 3] }]);
        const q = await costOf(null);
        check(q.shapes == 2 && q.tris == 8 && q.slow.some(([n]) => n == '"Box"') && q.large[0][0] == '"Thing"' && q.secs > 0 && q.bytes > 1e5, "the cost is wrong: " + JSON.stringify(q));
        check((await costOf(null, () => false)) === null, "it does not stop");
      }
      // models from outlines
      {
        const model = (q) => ({ type: "model", n: "Thing", ...q }),
          gable = [[-1, 0], [1, 0], [1, 1], [0, 2], [-1, 1]],
          ring = (z, r = 1) => [[-r, -r, z], [r, -r, z], [r, r, z], [-r, r, z]];
        check(!(await open([model({ flat: gable, deep: 3, p: [5, 0, 0] }), model({ flat: [...gable, gable[0]], deep: 3 }), model({ pipe: [[0, 0, 0], [0, 2, 0], [0, 2, 0], [2, 2, 0]], r: 0.1 }), model({ pipe: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 0, 0]], joined: true }), model({ hull: [ring(0), ring(2), [[0, 0, 4]]], size: 2, round: 1 })])).length && S.o.length == 5, "models from outlines are not understood");
        check(about(S.o[0].p, [5, 1, 0]) && about(S.o[0].s, [1, 1, 1.5]) && MESH[S.o[0].mesh].faces && S.o[0].mesh == S.o[1].mesh, "a flat drawing is wrong: " + [S.o[0].p, S.o[0].s]);
        check(about(S.o[2].p, [0.95, 1.05, 0], 0.03) && about(S.o[2].s, [1.05, 1.05, 0.1], 0.03), "a pipe is wrong: " + [S.o[2].p, S.o[2].s]);
        const bad = [{ flat: [[0, 0], [1, 1]] }, { flat: gable, deep: -1 }, { flat: "x" }, { pipe: [[0, 0, 0]] }, { pipe: [[0, 0, 0], [0, 0, 0]] }, { pipe: [[0, 0, 0], [1, 0, 0]], r: [0.1] }, { hull: [ring(0)] }, { hull: [ring(0), ring(1).slice(1)] }, { hull: [ring(0), [[0, 0, 1]], ring(2)] }];
        // a truss is one shape, as tall and wide as it says, and can be seen through
        check(!(await open([model({ truss: [[0, 0, 0], [0, 20, 0]], wide: 1.2, p: [3, 0, 0] }), model({ truss: [[-4, 3, 0], [4, 3, 0]], wide: [1, 0.4], sides: 3, r: 0.05, num: 5 })])).length && S.o.length == 2, "a truss is not understood");
        check(about(S.o[0].p, [3, 10, 0]) && about(S.o[0].s, [0.6, 10, 0.6], 0.01) && Math.abs(S.o[1].s[0] - 4) < 0.01, "a truss is wrong: " + [S.o[0].p, S.o[0].s, S.o[1].s]);
        K = comp(S);
        const through = Array.from({ length: 400 }, (_, i) => findHit(2.45 + (i % 20) * 0.058, 8 + i * 0.01, -9, 0, 0, 1)).filter(Boolean).length / 400;
        check(through > 0.1 && through < 0.8, "the bars of a truss are not there, or there is nothing between them: " + through);
        const line = [[0, 0, 0], [0, 2, 0]];
        bad.push({ truss: line.slice(1) }, { truss: [line[0], line[0]] }, { truss: "x" }, { truss: line, wide: 0 }, { truss: line, wide: [1, 1, 1] }, { truss: line, r: 1 }, { truss: line, sides: 5 }, { truss: line, num: 0.5 });
        for (const q of bad) check((await open([model(q)])).some((t) => t.includes('"Thing"')) && !S.o.length, "a wrong outline is not told: " + JSON.stringify(q));
      }
      // lamps that blink, alone and as a group
      {
        check(
          !(await open(
            [
              { type: "sphere", light: 2, mat: { glow: 1 }, blink: "OnOff", fast: 2 },
              { group: "Sign", blink: "broken", of: [{ type: "box", light: 1, mat: "Neon" }, { type: "box", mat: "Wood" }] },
              { type: "sphere", light: 2, mat: { glow: 1 } },
            ],
            { long: 20 },
          )).length,
          "blink is not understood",
        );
        const lit = (s) => blinksAt(shapesAt(S.o, s), s),
          [on, off] = [lit(0.1), lit(0.3)],
          was = JSON.stringify(S.o),
          sign = Array.from({ length: 200 }, (_, i) => lit(i / 10));
        check(on[0].light == 2 && on[0].mat.glow == 1 && off[0].light == 0 && off[0].mat.glow == 0, "a lamp does not go on and off");
        check(sign.some((n) => n[1].light < 0.5) && sign.some((n) => n[1].light == 1) && sign.every((n) => Math.abs(n[1].mat.glow / MATS.Neon.glow - n[1].light) < 1e-9 && n[2].mat.glow == 0), "a sign does not flicker as one");
        check(off[3].light == 2 && off[3] == S.o[3] && JSON.stringify(S.o) == was, "a lamp that does not blink is changed, or the scene is");
        check(comp({ ...S, o: off }, true).lamps.length == comp({ ...S, o: on }, true).lamps.length - 1, "a lamp that is off still shines");
        // on the timeline the lamp is as it was made, or it would be saved as it is there
        when = 0.3;
        S.o = shapesAt(S.o, when);
        check(S.o[0].light == 2, "the timeline turns a lamp off");
        when = 0;
        const back = clean(JSON.parse(JSON.stringify(S)));
        check(back.o[0].blink.k == "onoff" && back.o[0].blink.fast == 2 && back.o[1].blink.fast == 1 && !back.o[3].blink && !cleanBlink({ k: "toString" }).blink, "blinking is not saved");
        check((await open([{ type: "box", blink: "fly", mat: "Neon" }, { type: "box", blink: "pulse" }])).length == 2, "a wrong blink is not told");
      }
      // steps that start over: a wheel that goes on, a ball up and down, a lamp that blinks, something that jumps back, and somebody who waves
      check(
        !(await open(
          [
            { type: "cyl", again: true, move: [{ sec: 2, rx: 360 }] },
            { type: "sphere", p: [5, 1, 0], again: true, move: [{ sec: 1, p: [5, 3, 0] }, { sec: 2, p: [5, 1, 0] }] },
            { type: "box", p: [0, 0, 5], mat: { glow: 0 }, again: true, move: [{ sec: 0.5, glow: 1 }, { sec: 1, glow: 0 }] },
            { group: "Jump", p: [0, 0, 9], again: true, move: [{ sec: 2, p: [4, 0, 9] }], of: [{ type: "box" }] },
            { add: "Man", p: [-5, 0, 0], who: { top: "tee", low: "long", shoe: "shoes" }, again: true, move: [{ sec: 1, pose: "Wave" }, { sec: 2, pose: "Stand" }] },
          ],
          { long: 7 },
        )).length,
        "again is not understood",
      );
      const at7 = (s) => shapesAt(S.o, s),
        hand = (s) => at7(s).find((o) => o.limb?.k == "hand.r").p[1],
        facing = (s) => turn3(rotOf(at7(s)[0]), [0, 1, 0]);
      check(Math.abs(filmLong() - 7) < 1e-6 && S.o.every((o) => [...secsOf(o.at), ...secsOf(o.hue)].every((s) => s <= 7)), "what goes again makes the video longer: " + filmLong());
      check([2.5, 4.5].every((s) => about(facing(s), [0, 0, 1], 0.1)) && about(facing(7), [0, -1, 0], 0.02), "the wheel does not go on: " + [2.5, 4.5, 7].map(facing).join(" "));
      check([1, 3, 5, 7].every((s) => Math.abs(at7(s)[1].p[1] - 3) < 0.01) && [2, 4, 6].every((s) => Math.abs(at7(s)[1].p[1] - 1) < 0.01), "the ball does not go up and down all the time");
      check([0.5, 3.5, 6.5].every((s) => Math.abs(at7(s)[2].mat.glow - 1) < 0.01) && [1, 4, 7].every((s) => at7(s)[2].mat.glow < 0.01), "the lamp does not blink all the time");
      check(Math.abs(at7(4)[3].p[0] - 4) < 0.02 && at7(4.2)[3].p[0] < 0.3 && Math.abs(at7(7)[3].p[0] - 2) < 0.2, "the box does not jump back: " + [4, 4.2, 7].map((s) => at7(s)[3].p[0]));
      check(hand(3) > hand(2) + 0.4 && Math.abs(hand(3) - hand(5)) < 0.01 && Math.abs(hand(2) - hand(6)) < 0.01, "nobody waves again: " + [2, 3, 5, 6].map(hand));
      check((await open([{ type: "box", again: true }, { type: "box", again: true, move: [{ sec: 0 }] }])).length == 2, "again without steps is not told");
      load(had);
      // a new movement in a scene that has a video keeps what moved already
      const before = copy(S.o[0].at),
        again = JSON.parse(sceneText());
      again.S.o[2].move = [{ sec: 1.37, p: [0, 9, 0] }];
      await openScene(again, "test");
      check(about(then(2)[0].p, [2, 2, 5]) && about(then(2)[1].p, [4, 0, 5]) && about(then(1.37)[2].p, [0, 9, 0]) && Object.keys(before).length == Object.keys(S.o[0].at).length, "the old video is changed");
      // a file that was saved opens just as before
      load(DEMO["Neon Rain"]());
      const was = JSON.parse(sceneText());
      check(!(await openScene(JSON.parse(sceneText()), "test")).length && JSON.stringify([S.o.length, S.w, S.cam]) == JSON.stringify([was.S.o.length, was.S.w, was.S.cam]), "a saved scene is changed");
    }
    fresh([]);
    // a model with an animation, which gets another pose afterwards
    fresh([]);
    {
      const nums = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 4, 0]),
        view1 = (byteOffset, byteLength) => ({ buffer: 0, byteOffset, byteLength }),
        acc = (bufferView, count, type) => ({ bufferView, componentType: 5126, count, type }),
        json = {
          scenes: [{ nodes: [0] }],
          nodes: [{ mesh: 0 }],
          meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
          accessors: [acc(0, 3, "VEC3"), acc(1, 2, "SCALAR"), acc(2, 2, "VEC3")],
          bufferViews: [view1(0, 36), view1(36, 8), view1(44, 24)],
          buffers: [{ byteLength: 68 }],
          animations: [{ name: "Up", channels: [{ sampler: 0, target: { node: 0, path: "translation" } }], samplers: [{ input: 1, output: 2 }] }],
        },
        text = JSON.stringify(json),
        head = new TextEncoder().encode(text.padEnd(Math.ceil(text.length / 4) * 4)),
        ints = (...a) => new Uint32Array(a),
        file = new File([ints(0x46546c67, 2, 28 + head.length + 68, head.length, 0x4e4f534a), head, ints(68, 0x004e4942), nums], "bird.glb");
      take(file);
      check(await until(() => $("pose").open), "no window for the pose");
      $("poseok").click();
      check(await until(() => S.o.length == 1), "the model is not added");
      const y = S.o[0].p[1];
      S.o[0].mat.a = "#123456";
      press("Change pose");
      check(await until(() => $("pose").open), "the kept file does not open");
      $("posea").value = "0";
      $("posea").onchange();
      $("poset").value = 1;
      $("poset").oninput();
      $("poseok").click();
      check(await until(() => S.o[0].p[1] > y + 1), "the pose does not change: " + $("stat").textContent);
      check(S.o.length == 1 && S.o[0].mat.a == "#123456" && S.o[0].glb.at == 1, "the changes to the model are lost");
      press("Change pose");
      check(await until(() => $("pose").open), "the window does not open again");
      check($("posea").value == "0" && $("poset").value == 1, "the pose it has is not shown");
      $("poseno").click();
      await wait(50);
    }
    // people: the program has this in the panel, and here it is opened by hand
    {
      await loadBody();
      fresh(person(PEOPLE.Boy, 1, "Boy"));
      sel = S.o[0].id;
      const hips = S.o[0],
        F = el("div", { id: "fp" }),
        limb = (k) => S.o.find((o) => o.limb.k == k),
        set = (name, v) => {
          const i = [...F.querySelectorAll(".f")].find((q) => q.textContent.startsWith(name)).querySelector("input,select");
          i.value = v;
          (i.onchange || i.oninput)();
        },
        near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) < 1e-5);
      document.body.append(F);
      personUI(F, S.o);
      const small = bnds(S.o)[1][1];
      set("Ready pose", "Wave");
      set("Joint", "arm.r");
      F.replaceChildren();
      personUI(F, S.o);
      set("Forward", 30);
      limb("hand.r").mat.a = "#123456";
      const hand = limb("hand.r").p[1],
        turn = poseOf(bodyOf(hips.who), 1, limb).rel["arm.r"];
      check(hand > limb("chest").p[1], "the hand is not up when waving");
      check(Math.abs(easyAngles(turn).rx - 30) < 1e-4, "the slider does not turn the arm: " + JSON.stringify(easyAngles(turn)));
      set("Age", 40);
      check(S.o[0] == hips && hips.who.age == 40 && bnds(S.o)[1][1] > small * 1.2, "the person does not grow");
      check(Math.abs(bnds(S.o)[0][1]) < 5e-3, "the feet leave the floor: " + bnds(S.o)[0][1]);
      check(near(poseOf(bodyOf(hips.who), 1, limb).rel["arm.r"], turn) && limb("hand.r").mat.a == "#123456", "the pose or a surface is lost");
      check(smoothPeople(S.o).some((o) => o.type == "flesh"), "the body is not drawn");
      check(limbAt(limb("hips"), limb("shin.l").p).limb.k == "shin.l", "the wrong piece is found");
      // pulling a hand and the hips: they get there, arms and legs keep their length, and the feet stay
      {
        const was = copy(S.o),
          feet = jointAt(limb("foot.l")),
          to = jointAt(limb("hand.l")).map((v, i) => v + [0.1, 0.25, -0.1][i]),
          len = () => Math.hypot(...sub3(jointAt(limb("fore.l")), jointAt(limb("hand.l")))),
          long = len();
        pull(hips, was, "hand.l", to);
        check(near(jointAt(limb("hand.l")).map((v) => v / 100), to.map((v) => v / 100)) && Math.abs(len() - long) < 1e-5, "the hand does not follow: " + jointAt(limb("hand.l")) + " / " + to);
        pull(hips, was, "hips", jointAt(limb("hips")).map((v, i) => v - (i == 1) * 0.2));
        check(near(jointAt(limb("foot.l")), feet), "the feet move with the hips");
        for (const o of was) Object.assign(S.o.find((q) => q.id == o.id), o);
      }
      set("Below", "gown");
      check(smoothPeople(S.o).some((o) => o.mat.a == hips.mat.a && o.type == "flesh") && hips.mat.a == hips.who.lowC && limb("hips") == hips, "the clothes do not change");
      // on the timeline all the joints are kept, and then another age changes them all
      S.cams = [];
      commit();
      delete S.film;
      when = 0;
      showTime(true);
      goTo(2);
      posePerson(personIn(S.o), relOf(POSES.Cheer), true);
      commit();
      check(S.o.every((o) => o.at?.[0] && o.at[2]), "not all the joints are recorded");
      changePerson(personIn(S.o), { age: 70 });
      commit();
      check(!S.cams.length && S.o.every((o) => Object.keys(o.at).length == 2 && near(o.at[2].p, o.p)), "another age breaks the movement");
      // a ready movement
      startAct(S.o[0], "walk");
      check(S.o[0].act && S.o[0].act.k == "walk", "the movement does not start");
      // a movement of one's own, for someone smaller who stands elsewhere
      {
        const hips = S.o[0],
          m = moveOf(hips, "Cheer up");
        check(m?.keys.length == 2 && m.keys[1].s > 0, "the movement is not saved");
        const a = person(PEOPLE.Boy, newG(), "Boy");
        move(a, 3, 0, 0);
        toLayer(a);
        for (const o of a) o.id = nid++;
        S.o.push(...a);
        when = 0;
        startAct(a[0], "own", m);
        const walk = hips.act;
        delete hips.act; // walking moves the arms too
        const end = shapesAt(S.o, filmLong()),
          turns = (g, w) => {
            const by = new Map(end.filter((o) => o.g == g).map((o) => [o.limb.k, o])),
              B = bodyOf(w);
            return poseOf(B, 1, (k) => by.get(k)).rel["arm.l"];
          };
        check(turns(hips.g, hips.who).every((v, i) => Math.abs(v - turns(a[0].g, a[0].who)[i]) < 0.02), "someone else does not get the same movement");
        hips.act = walk;
        check(cleanAct(JSON.parse(JSON.stringify(a[0].act))).act.own.keys.length == 2 && !cleanAct({ k: "own", own: { keys: [{}] } }).act, "a movement is not cleaned");
        // a shirt of one's own: put on a grown-up, it bends with the arm and also fits a child
        {
          const part = smoothPeople(person({ ...WHO(), top: "tee" }, 1, "x")).find((o) => o.type == "flesh" && o.limb.k == "chest");
          check(part?.flesh.P.length > 900, "no cloth to try");
          const id = addMesh(Array.from(part.flesh.P, (v, i) => v * part.s[i % 3])),
            shirt = O("mesh", [0, 1, 0], MESH[id].dim.map((v) => v * 0.4), "Marble"),
            size = (l) => {
              const o = l.find((o) => o.id == shirt.id);
              return Math.max(...o.s);
            };
          Object.assign(shirt, { mesh: id, n: "Shirt", id: nid++ });
          toLayer([shirt]);
          S.o.push(shirt);
          putOn([shirt], hips);
          check(shirt.worn?.fit?.on == "top" && shirt.g == hips.g, "it is not on, or in the wrong place");
          {
            // it is as large as the shirt it was made from, and the arms are down again
            const at = (l) => bnds([l.find((o) => o.id == shirt.id && o.type == "flesh")].map((o) => ({ ...o, worn: undefined })))[1][1];
            const y = at(smoothPeople(S.o));
            shirt.worn.fit.up = 0.1;
            refit([shirt], hips);
            check(Math.abs(at(smoothPeople(S.o)) - y - 0.1) < 0.05, "the shirt does not move up");
            shirt.worn.fit.up = 0;
            refit([shirt], hips);
          }
          // paint follows the body and the shirt, and is saved
          for (const o of [hips, shirt]) {
            stroke = { paint: new Map() };
            brush = { tool: "paint" };
            blot(o, o == hips ? [0, 5, -0.5] : [0, 0, -0.5]);
            paintEnd();
            stroke = brush = null;
            check(o.paint && PAINT[o.paint], "there is no paint");
          }
          check(comp(S).o.filter((o) => o.m.paint && o.mesh.rest?.length == o.mesh.P.length).length > 3, "the body has no paint");
          {
            const j = JSON.parse(sceneText()),
              had = hips.paint;
            meshes(j.mesh, j.S, j.paint);
            const q = clean(j.S).o.find((o) => o.who);
            check(q.paint != had && String(paintAt(q.paint).px) == String(paintAt(had).px), "paint is not saved");
            changePerson(hips, { age: hips.who.age + 1 });
            check(hips.paint == had, "someone who gets older loses the paint");
          }
          const before = smoothPeople(S.o).find((o) => o.id == shirt.id && o.type == "flesh");
          check(before && before.flesh.far.flat(2).every(Number.isFinite), "the shirt is not drawn");
          const back = clean(JSON.parse(JSON.stringify(S))).o.find((o) => o.worn);
          check(JSON.stringify(back?.worn) == JSON.stringify(shirt.worn), "the shirt is not saved");
          const tall = size(smoothPeople(S.o));
          hips.who.age = 8;
          check(size(smoothPeople(S.o)) != tall, "the shirt does not fit a child");
          hips.who.age = 70;
          check(await shelve("cloth ", "Test shirt", copy([shirt])), "the shirt is not kept");
          await wearSaved("Test shirt", a[0]);
          check(wornBy(a[0]).length == 1, "nobody else can wear it");
          S.o = S.o.filter((o) => !(o.worn && o.g == a[0].g));
          await dropped();
          async function dropped() {
            await shelf("readwrite", (s) => s.delete("cloth Test shirt"));
          }
          takeOff([shirt], hips);
          check(!shirt.worn && !shirt.g, "it does not come off");
          S.o = S.o.filter((o) => o != shirt);
        }
        // a ball that gets greener and greener, and is painted on the way
        {
          const was = [S.o, S.film, when],
            ball = O("sphere", [0, 1, 0], [1, 1, 1], fullMat({ a: "#000000" }));
          ball.id = nid++;
          S.o = [ball];
          toLayer(S.o);
          delete S.film;
          mark();
          recording = true;
          when = 2;
          S.o[0].mat.a = "#00ff00";
          stroke = { paint: new Map() };
          brush = { tool: "paint" };
          blot(S.o[0], [0, 0, -1]);
          paintEnd();
          stroke = brush = null;
          commit();
          recording = false;
          const [q] = shapesAt(S.o, 1),
            solid = (o) => paintAt(o.paint)?.px.reduce((s, v) => Math.max(s, v), 0) || 0;
          check(q.mat.a == "#008000", "the color is not on the way: " + q.mat.a);
          check(solid(shapesAt(S.o, 0)[0]) == 0 && Math.abs(solid(q) * 2 - solid(S.o[0])) < 4 && solid(S.o[0]) > 60, "the paint does not come little by little");
          const back = clean(JSON.parse(JSON.stringify(S))).o[0];
          check(JSON.stringify(back.hue) == JSON.stringify(S.o[0].hue), "changing colors are not saved");
          dropKey(rowsOf()[1], 2);
          check(!S.o[0].hue && S.o[0].mat.a == "#000000", "the color does not go back without its key");
          [S.o, S.film, when] = was;
          mark();
        }
        // the person is kept as a model, and comes back whole
        check(await keepModel("Test boy", a), "the model is not kept");
        const many = S.o.length;
        await addModel("Test boy");
        await addModel("Test boy");
        check(S.o.length == many + 2 * a.length && S.o.at(-a.length).act?.k == "own" && S.o.at(-a.length).who?.age == 8, "the model does not come back");
        await shelf("readwrite", (s) => s.delete("model Test boy"));
        await findModels();
        S.o = S.o.filter((o) => o.g == hips.g);
        sel = hips.id;
        ms.clear();
      }
      const kept = clean(JSON.parse(JSON.stringify(S))).o;
      check(kept[0].who?.age == 70 && kept[0].act?.k == "walk" && kept.every((o, i) => JSON.stringify(o.limb) == JSON.stringify(S.o[i].limb)), "a saved person is not a person any more");
      showTime(false);
      F.remove();
      // the People tab: the person alone, and the scene as it was
      {
        const [was, lay, view] = [S.o, layout, JSON.stringify(S.cam)],
          kid = person(PEOPLE.Boy, newG(), "Boy"),
          box = O("box", [4, 1, 0], [1, 1, 1], "Gold");
        S.o = [box, ...person(PEOPLE.Woman, newG(), "Woman")];
        const [, she] = S.o;
        for (const o of kid) o.g = she.g + 1;
        S.o.push(...kid);
        toLayer(S.o);
        sel = box.id;
        settle();
        showPeople(true);
        check(inView().length && inView().every((o) => o.g == she.g) && sel == she.id, "the People tab does not show one person alone");
        check(!document.querySelector('[data-p="people"]').hidden && $("tabs").hidden && $("bar").hidden, "the People tab does not open");
        const field = (name) => [...$("fpeople").querySelectorAll(".f")].find((q) => q.textContent.startsWith(name)).querySelector("select"),
          choose = (name, v) => {
            const i = field(name);
            i.value = v;
            i.onchange();
          };
        choose("Top", "tee");
        commit();
        check(she.who.top == "tee", "the clothes do not change in the People tab");
        step(un, re);
        check(S.o.find((o) => o.id == she.id).who.top != "tee" && studio.g == she.g, "undo does not work in the People tab");
        eye().yaw += 40;
        choose("Person", kid[0].id);
        check(inView().every((o) => o.g == kid[0].g) && cur().g == kid[0].g, "the other person is not shown");
        select(null);
        check(cur()?.g == kid[0].g, "a click beside the person lets go of them");
        dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
        check(S.o.some((o) => o.id == kid[0].id), "Delete takes away a person who is edited");
        check(JSON.parse(sceneText()).S.o.length == S.o.length && JSON.stringify(JSON.parse(sceneText()).S.cam) == view, "the camera of the People tab is saved");
        showPeople(false);
        check(!studio && layout == lay && JSON.stringify(S.cam) == view && inView().length == S.o.length && !$("tabs").hidden, "the scene is not as it was");
        S.o = [box];
        showPeople(true);
        check(/nobody/.test($("fpeople").textContent) && !inView().length, "an empty People tab is wrong");
        showPeople(false);
        S.o = was;
        sel = was[0].id;
        settle();
      }
    }
    {
    // an animation where a shape moves with the camera
    two();
    S.film = { long: 1, cam: { 0: copy(S.cam), 1: { ...copy(S.cam), yaw: S.cam.yaw + 10 } } };
    sel = S.o[1].id;
    const low = stance(S.o[1]),
      yaw = S.cam.yaw;
    S.o[1].at = { 0: low, 1: { ...low, p: low.p.with(1, 4) } };
    commit();
    panel();
    Object.assign(OUT, { back: "world", fps: 24, aa: 1, bloom: 0, glint: 0, flare: 1, retro: "none", deep: 1 });
    playFlight();
    await wait(500);
    check(S.o[1].p[1] > 1.1 && S.cam.yaw > yaw, "the shape does not move in the preview");
    stopFlight();
    check(Math.abs(S.o[1].p[1] - 1) < 1e-6 && S.cam.yaw == yaw, "the shape does not go back after the preview");
    // saved cameras are only views, and can become a flight
    S.cams = [0, 1, 2].map((i) => ({ n: "Cam " + (i + 1), ...copy(S.cam), yaw: i * 10 }));
    check(Object.keys(flyOver(S.cams).cam).join() == "0,3,6" && flyOver(S.cams).long == 6, "no flight through the saved cameras");
    // the timeline: what is moved gets a key of its own, and the camera gets none
    two();
    S.cams = [];
    delete S.film;
    when = 0;
    commit();
    showTime(true);
    const [still, goes] = S.o.map((o) => o.id),
      it = () => S.o.find((o) => o.id == goes),
      keys = () => secsOf(it().at).join(),
      second = (s) => {
        $("timeat").value = s;
        $("timeat").oninput();
        $("timeat").onchange();
      },
      lane = () => $("rows").querySelector(`[data-row="o${goes}"] .lane`);
    sel = goes;
    it().p[1] = 1.5;
    commit();
    check(!it().at && !S.film, "what is moved at the start gets a key");
    it().p[1] = 1;
    commit();
    second(4);
    it().p[1] = 4;
    commit();
    check(keys() == "0,4" && it().at[0].p[1] == 1 && it().at[4].p[1] == 4, "the movement is not recorded: " + JSON.stringify(it().at));
    check(!S.cams.length && !Object.keys(S.film.cam).length, "a movement makes cameras");
    check(!S.o.find((o) => o.id == still).at, "a shape that was not moved is recorded");
    check($("rows").children.length == 2 && lane().querySelectorAll(".key").length == 2, "the timeline does not show the keys");
    second(2);
    check(Math.abs(it().p[1] - 2.5) < 1e-6, "the slider does not move the shape: " + it().p[1]);
    it().p[0] += 2;
    commit();
    check(keys() == "0,2,4" && it().at[4].p[1] == 4, "no key between the others: " + keys());
    const kept = JSON.parse(JSON.stringify(clean(JSON.parse(JSON.stringify(S)))));
    check(kept.film.long == 5 && Object.keys(kept.o.find((o) => o.at).at).join() == "0,2,4", "the animation is not saved");
    $("undo").click();
    check(keys() == "0,4" && Math.abs(it().p[1] - 2.5) < 1e-6, "undo leaves the key: " + keys() + " " + it().p);
    $("redo").click();
    check(keys() == "0,2,4", "redo does not bring the key back");
    // dragged to another second, with the mouse and with the keyboard
    {
      const b = lane().querySelectorAll(".key")[1],
        far = lane().clientWidth / 5,
        x = b.getBoundingClientRect().x + 12,
        drag = (type, x) => b.dispatchEvent(new PointerEvent(type, { clientX: x, bubbles: true, pointerId: 1, button: type == "pointermove" ? -1 : 0 }));
      b.setPointerCapture = () => {};
      drag("pointerdown", x);
      drag("pointermove", x + far);
      drag("pointerup", x + far);
      b.click();
      check(keys() == "0,3,4" && when == 3, "the key is not dragged: " + keys() + " at " + when);
      const c = lane().querySelectorAll(".key")[1];
      check(c.getAttribute("aria-pressed") == "true", "the key is not chosen after it is dragged");
      c.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
      check(keys() == "0,2.9,4" && S.o.length == 2, "the arrow keys do not move the key: " + keys());
    }
    press("Delete key", $("time"));
    check(keys() == "0,4", "the key is not deleted: " + keys());
    // the camera has a row too, and stays free until it gets a key
    second(4);
    const from = S.cam.yaw;
    S.cam.yaw = from + 40;
    press("Use this view", $("time"));
    check(secsOf(S.film.cam).join() == "0,4" && S.film.cam[0].yaw == from && S.film.cam[4].yaw == from + 40, "the camera has no keys: " + JSON.stringify(S.film.cam));
    second(0);
    check(Math.abs(S.cam.yaw - from) < 1e-6, "the camera does not go back");
    // it waits until this second
    sel = still;
    panel();
    second(1);
    press("Add key", $("time"));
    second(2);
    S.o.find((o) => o.id == still).p[0] -= 1;
    commit();
    check(secsOf(S.o.find((o) => o.id == still).at).join() == "0,1,2", "a key that waits is not added");
    // without recording only what moves already gets keys
    $("timerec").click();
    const more = O("box", [5, 1, 0], [1, 1, 1], "Gold");
    insert([more]);
    second(3);
    S.o.at(-1).p[1] = 3;
    it().p[2] = 1;
    commit();
    check(!S.o.at(-1).at && keys() == "0,3,4", "Record changes is not followed: " + keys());
    $("timelong").value = 2;
    $("timelong").onchange();
    check(S.film.long == 2 && when == 2 && keys() == "0,3,4", "the length does not change");
    showTime(false);
    check(!recording, "it still records");
    // 12 small pictures of it in one, from the first second to the last
    askRender(true);
    check(!$("sheetb").hidden, "no button for a contact sheet");
    // what the video will cost, which is worked out again for a part of it
    check(await until(() => /shapes? and .* triangles?\. It takes about .* memory/.test($("cost").textContent), 20000) && told.pictures == 49, "the cost is not shown: " + $("cost").textContent);
    {
      const all = told.secs;
      film[1] = 0.5;
      showCost();
      check(!told && (await until(() => told, 20000)) && told.pictures == 13 && told.secs < all, "a short video does not cost less: " + [told?.pictures, told?.secs, all]);
      film[1] = 2;
    }
    $("sheetb").click();
    check(await until(() => $("res")?.complete && $("res").naturalWidth, 60000), "no contact sheet: " + $("stat").textContent);
    const [sw, sh] = wh().map((v) => Math.round(v / 2)),
      sg = Math.ceil(sw / 60);
    check($("res").tagName == "IMG" && $("res").naturalWidth == 4 * (sw + sg) + sg && $("res").naturalHeight == 3 * (sh + sg) + sg && $("savepng").textContent == "Save image", "the contact sheet has the wrong size: " + $("stat").textContent);
    $("back").click();
    askRender();
    check($("sheetb").hidden, "a picture has a contact sheet");
    {
      // a draft is small, and changes neither the scene nor the settings
      const scale = OUT.scale;
      OUT.scale = 3;
      const was = JSON.stringify([OUT, S.w]);
      $("draft").click();
      check((await until(() => !busy && $("res")?.naturalWidth, 60000)) && $("res").naturalWidth == wh()[0], "the draft is not small: " + $("stat").textContent);
      check(JSON.stringify([OUT, S.w]) == was, "a draft changes the scene or the settings");
      $("back").click();
      OUT.scale = scale;
    }
    // a part of it as a video
    askRender(true);
    check(film.join() == "0,2" && /^49 pictures/.test($("rendp").textContent), "the window for videos is wrong: " + $("rendp").textContent);
    film[0] = 1;
    filmText();
    check(/^25 pictures, 1 seconds/.test($("rendp").textContent), "a part is not shorter: " + $("rendp").textContent);
    $("go").click();
    if (await until(() => !busy, 60000) && $("res")?.tagName == "VIDEO") {
      check(await until(() => $("res").duration > 0.9 && $("res").duration < 1.3), "the video has the wrong length: " + $("res").duration);
      $("back").click();
      // one that is stopped goes on, also after the scene is opened again
      const was = KEEP,
        wait = async (n) => until(() => movie?.parts > n || !busy, 30000);
      KEEP = 0;
      await forgetFilm();
      render([0, 2]);
      await wait(0);
      const first = movie?.print;
      stopRender("Stopped.");
      check(/go on from there/.test($("stat").textContent), "nobody is told that the pictures are kept: " + $("stat").textContent);
      let n = 0;
      check(await until(() => (keptFrames([0, 2]).then((v) => (n = v)), n > 0)), "no pictures are kept: " + first + " " + filmPrint([0, 2]));
      check(n < 49 && !(await keptFrames([0, 1])) && !(await keptFrames([0.5, 2])), "another part of the video has pictures: " + n);
      const text = sceneText(),
        long = S.film.long;
      S.o[0].p[0] += 1;
      if (!S.o[0].at) check(!(await keptFrames([0, 2])), "another scene has pictures");
      S.o[0].p[0] -= 1;
      load(clean(JSON.parse(text).S));
      check((await keptFrames([0, 2])) == n && S.film.long == long, "the scene has no pictures after it is opened again");
      askRender(true);
      film = [0, 2];
      showCost();
      check((await until(() => !$("goon").hidden && /picture \d+$/.test($("goon").textContent), 20000)), "no button to go on");
      $("goon").click();
      check(await until(() => movie?.frames.length >= n || !busy, 20000), "it does not go on");
      check((await until(() => !busy, 60000)) && $("res")?.tagName == "VIDEO" && (await until(() => $("res").duration > 1.9 && $("res").duration < 2.3)), "the video that went on has the wrong length: " + $("res")?.duration + " " + $("stat").textContent);
      // the picture at the end can be seen, so the two parts fit together
      $("res").pause();
      $("res").currentTime = 1.9;
      check(await until(() => !$("res").seeking && $("res").readyState >= 2 && !$("res").error), "the end cannot be played");
      check((await keptFrames([0, 2])) == 49 && keptPic, "a finished video is not kept until it is saved");
      $("back").click();
      await forgetFilm();
      check(!(await keptFrames([0, 2])), "the pictures are not forgotten");
      KEEP = was;
    } else check(!window.VideoEncoder || /cannot make videos/.test($("stat").textContent), "no video: " + $("stat").textContent);
    }
    log.push("Buttons, mouse, keyboard, panel and render checked.");
    check(newer("v1.10", "1.9.3") && newer("v2.0", "1.2.0") && !newer("v1.2", "1.2.0") && !newer("v1.1", "1.2.0") && $("new").hidden, "wrong about which version is new");
    // ---------- the folder models/ ----------
    {
      const see = (a) => JSON.stringify(a.map((o) => [o.type, o.p, o.s, o.rx, o.ry, o.rz, ...["tex", "a", "b", "refl", "glass", "gloss", "k", "glow", "bump"].map((k) => o.mat[k])]));
      for (const [n, q] of Object.entries(MODELS.objects)) check(q.saved || see(clean({ o: q.o }).o) == see(build(n, 1)), n + " looks different when it is opened as a file");
      for (const [n, q] of Object.entries(MODELS.scenes)) check(q.saved || see(clean(copy(q)).o) == see(DEMO[n]().o), n + " looks different when it is opened as a file");
      // what was saved in the program can be put there: a person, and a 3D model
      const kid = person(PEOPLE.Boy, newG(), "Boy"),
        rock = O("mesh", [0, 1, 0], [1, 1, 1], "Gold");
      Object.assign(rock, { mesh: addMesh([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]), n: "Rock" });
      for (const [n, a] of [["Saved boy", kid], ["Saved rock", [rock]]]) {
        const was = S.o.length;
        PARTS[n] = { icon: "", saved: JSON.parse(modelText(n, a)) };
        partB(n).click();
        partB(n).click();
        check(S.o.length == was + a.length * 2 && S.o.slice(was).every((o) => o.type != "mesh" || MESH[o.mesh]) && new Set(S.o.map((o) => o.id)).size == S.o.length, n + " cannot be added twice");
        delete PARTS[n];
      }
      load(readSaved(JSON.parse(sceneText())));
      check(S.o.filter((o) => o.type == "mesh" && MESH[o.mesh]).length >= 2, "a saved scene loses its 3D models");
      load(DEMO["Empty Scene"]());
    }
    // ---------- the website, which has less ----------
    {
      const f = el("iframe", { src: "/web", width: 1100, height: 900 });
      document.body.append(f);
      check(await until(() => {
        try {
          return f.contentWindow.eval("!!S && $('demos').children.length > 0");
        } catch {}
      }), "the website does not start");
      const web = (code) => f.contentWindow.eval(code),
        bad = JSON.parse(web(`(() => {
          const bad = [], check = (ok, t) => ok || bad.push("website: " + t), has = (id, t) => $(id).textContent.includes(t);
          check(!FULL && !$("appb").hidden, "no tab for the app");
          check($("home").getAttribute("href") == "index.html" && !parent.document.getElementById("home").hasAttribute("href"), "wrong link to the home page");
          for (const k of ["worlds", "demos", "mats"]) check($(k).children.length == WEB[k].length + 1, "wrong number of " + k);
          for (const [k, all] of [["worlds", WORLDS], ["demos", DEMO], ["parts", PARTS], ["fx", FX], ["mats", MATS]]) check(WEB[k].every((n) => Object.hasOwn(all, n)), "an unknown name in " + k);
          $("appb").click();
          check(tab == "app" && !document.querySelector('[data-p="app"]').hidden && !/people|person/i.test(document.querySelector('[data-p="app"]').textContent), "the tab does not open");
          check(!SETS.People && !has("fr", "Bloom") && !has("fr", "Huge") && has("fr", "Large"), "wrong render settings");
          // a setting that came with a scene can be turned off
          OUT.bloom = 2; panel();
          check(has("fr", "Bloom") && has("fr", "Off"), "bloom cannot be turned off");
          OUT.bloom = 0;
          // every scene still opens, but nothing can be added to a large one
          for (const n in DEMO) { const s = DEMO[n](); load(clean(JSON.parse(JSON.stringify(s)))); check(S.o.length == s.o.length, n + " does not open whole"); }
          load(DEMO["Neon Rain"]());
          const many = S.o.length;
          check(!insert([O("box", [0, 1, 0], [1, 1, 1], MATS.Chrome)]) && S.o.length == many && has("stat", "60 shapes"), "there is no limit");
          load(DEMO["Empty Scene"]()); S.o = [];
          check(insert(Array.from({ length: 60 }, () => O("box", [0, 1, 0], [1, 1, 1], MATS.Chrome))) && !insert([O("box", [0, 1, 0], [1, 1, 1], MATS.Chrome)]), "the limit is not 60");
          sel = S.o[0].id; panel();
          ms.add(S.o[1].id); panel();
          check(!has("ff", "Cut the first") && !has("ff", "Melt together"), "cutting is still there");
          ms.clear(); panel();
          check(!has("ff", "Scatter") && !has("ff", "Simplify") && has("ff", "Mirror"), "wrong tools");
          return JSON.stringify(bad);
        })()`));
      for (const t of bad) check(false, t);
      // docs/tutorial.md has to work there too
      const stuck = web(`(() => {
        const press = (id, t) => { const b = [...$(id).querySelectorAll("button")].find((b) => b.textContent.trim() == t); if (!b) throw Error("there is no button " + t); b.click(); },
          field = (id, t) => { const l = [...$(id).querySelectorAll("label")].find((l) => l.textContent.trim() == t), i = l && (l.control || l.parentNode.querySelector("input, select")); if (!i) throw Error("there is no setting " + t); return i; },
          on = (t) => { const i = field("ff", "Place on"), o = [...i.options].find((o) => o.textContent == t); if (!o) throw Error("cannot place on " + t); i.value = o.value; i.dispatchEvent(new Event("change", { bubbles: true })); };
        try {
          $("blank").click();
          press("worlds", "Night Grid");
          showSet("Basic");
          press("add", "Podium"); press("add", "Sphere"); field("ff", "Width"); on("Podium 1");
          press("mats", "Chrome");
          press("add", "Column"); field("ff", "Sideways"); $("dup").click();
          press("add", "Ring"); on("Sphere 1");
          press("mats", "Neon"); field("ft", "Light");
          $("render").click();
          if (!$("rend").open) throw Error("the render window does not open");
          $("rend").close();
        } catch (e) { return e.message; }
      })()`);
      check(!stuck, "the tutorial does not work on the website: " + stuck);
      f.remove();
      log.push("The website has what it should.");
    }
    // ---------- a file that another program changes ----------
    {
      const f = el("iframe", { src: "/program", width: 1100, height: 900 });
      document.body.append(f);
      check(await until(() => {
        try {
          return f.contentWindow.eval("!!S && S.name == 'One' && !!PATHS.get(S.id) && KEPT.has(S.id)");
        } catch {}
      }), "the program does not open its file");
      for (const t of await f.contentWindow.eval(`(async () => {
          const bad = [], check = (ok, t) => ok || bad.push("a changed file: " + t),
            file = (o, cam = { yaw: 10, pitch: 5, dist: 9, t: [0, 1, 0] }) => { FILE.text = typeof o == "string" ? o : JSON.stringify({ S: { name: "Two", cam, o } }); FILE.stamp++; },
            look = async (n = 2) => { for (let i = 0; i < n; i++) await lookAtFile(); },
            box = { type: "box", p: [0, 1, 0] }, said = () => $("stat").textContent;
          await until(() => $("recenth"));
          const { id } = S;
          await look();
          check(S.id == id, "it is opened again though nobody has changed it");
          // the user has turned the camera, and it stays there
          Object.assign(S.cam, { yaw: 77, dist: 20 }); touch(); commit();
          file([box, { ...box, p: [3, 1, 0] }]);
          await look(1);
          check(S.o.length == 1, "it is opened before it is finished");
          await look(1);
          check(S.o.length == 2 && /opened again/.test(said()), "it is not opened: " + said());
          check(S.cam.yaw == 77 && S.cam.dist == 20, "the camera is moved to " + JSON.stringify(S.cam));
          check(!unsaved() && PATHS.get(S.id) == "/scenes/a.json", "the scene is not that of the file");
          // another camera in the file is used
          file([box, box, box], { yaw: -40, pitch: 5, dist: 12, t: [0, 1, 0] });
          await look();
          check(S.o.length == 3 && S.cam.yaw == -40 && S.cam.dist == 12, "the new camera is not used");
          step(un, re);
          check(S.o.length == 2, "undo does not bring back the scene from before");
          await look(3);
          check(S.o.length == 2, "undo is undone by the file");
          step(re, un);
          check(S.o.length == 3, "redo does not bring back the scene of the file");
          // changes that are not saved stay, until the button is pressed
          S.o[0].p = [5, 5, 5]; commit();
          file([box]);
          await look(3);
          check(S.o.length == 3 && !$("again").hidden && /not saved/.test(said()), "changes are thrown away: " + said());
          $("again").click();
          await until(() => S.o.length == 1);
          check(S.o.length == 1 && $("again").hidden, "the button does not open the file");
          // or it is saved, which is no change from outside
          S.o[0].p = [1, 1, 1]; commit();
          await saveScene();
          const mine = S.id;
          await look(3);
          check(FILE.saved == 1 && S.id == mine && $("again").hidden, "it is opened again after it is saved");
          // half a file changes nothing, and is told once
          file('{ "S": {');
          await look();
          check(S.id == mine && S.o.length == 1 && /not a Silisium scene/.test(said()), "half a file: " + said());
          say("x");
          await look(3);
          check(said() == "x", "half a file is told again");
          file([{ ...box, mat: "Cheese" }, box]);
          await look();
          check(S.o.length == 2 && /Cheese/.test(said()), "what is wrong in it is not told: " + said());
          // not in the middle of something
          file([box]);
          showTime(true);
          await look(3);
          check(S.o.length == 2, "it is opened while the timeline is open");
          showTime(false);
          await look(3);
          check(S.o.length == 1, "it is not opened after the timeline is closed");
          return bad;
          async function until(f) { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 30)); }
        })()`).catch((e) => ["a changed file: " + e.message])) check(false, t);
      f.remove();
      for (const k of ["silisium-at", "silisium-kept"]) localStorage.removeItem(k);
    }
    // ---------- the program: one button for each thing ----------
    {
      const f = el("iframe", { src: "/app", width: 1100, height: 900 });
      document.body.append(f);
      check(await until(() => {
        try {
          return f.contentWindow.eval("!!S && $('demos').children.length > 0 && (loadBody(), hasBody())");
        } catch {}
      }), "the program does not start");
      for (const t of JSON.parse(f.contentWindow.eval(`(() => {
          const bad = [], check = (ok, t) => ok || bad.push("program: " + t),
            // two buttons with the same name that are on the screen at once. The lists have one for each row
            twice = (where) => {
              const a = [...document.querySelectorAll("header button, #panel button, #vb button, #sets button, #time button")]
                .filter((b) => b.offsetParent && !b.closest("#marks, #list, .view")).map((b) => b.textContent.trim().toLowerCase()),
                two = a.filter((t, i) => t && a.indexOf(t) != i);
              check(!two.length, where + " has two buttons for " + two.join(", "));
            };
          load(DEMO["Empty Scene"]());
          document.querySelectorAll("details").forEach((d) => (d.open = true));
          for (const b of $("tabs").children) if (!b.hidden) { b.click(); twice(b.textContent); }
          $("topeople").click();
          [...$("add").children].find((b) => b.textContent == "Woman").click();
          twice("People");
          $("toscene").click();
          check(S.o.some((o) => o.who), "nobody is added");
          startAct(S.o.find((o) => o.who), "walk"); showTime(true); tab = "form"; panel();
          twice("the timeline with a person");
          tab = "world"; openS.add("Camera"); panel();
          check(![...$("panel").querySelectorAll("button")].some((b) => /video|flight|Save this camera/.test(b.textContent)), "videos are in two places");
          twice("the timeline");
          $("timevideo").click();
          check($("rend").open && /Motion blur/.test($("fr").textContent) && /video/.test($("rendh").textContent), "no window for videos");
          $("rend").close();
          $("render").click();
          check(!/Motion blur/.test($("fr").textContent), "a picture has motion blur");
          $("rend").close();
          // a lamp gets its blinking in the panel, and something that does not shine has no choice for it
          showTime(false); load(DEMO["Empty Scene"]());
          S.o = [O("sphere", [0, 1, 0], [1, 1, 1], "Neon"), O("box", [3, 1, 0], [1, 1, 1], "Wood")]; delete S.film;
          const menu = () => [...$("panel").querySelectorAll("label")].find((l) => l.textContent == "Blinking")?.parentElement.querySelector("select");
          sel = S.o[1].id; ms.clear(); tab = "tex"; panel();
          check(!menu(), "wood can blink");
          sel = S.o[0].id; panel();
          menu().value = "pulse"; menu().onchange();
          check(S.o[0].blink?.k == "pulse" && S.film?.long > 0 && /Blinking speed/.test($("panel").textContent), "a lamp cannot be made to blink");
          menu().value = ""; menu().onchange();
          check(!S.o[0].blink && !/Blinking speed/.test($("panel").textContent), "a lamp does not stop blinking");
          $("look").value = "woman"; $("look").oninput();
          check($("add").children.length == 3, "people are not found by the search");
          check(!$("secPaint"), "paint is in two places");
          $("paint").click();
          check($("secPaint"), "the settings for paint do not open");
          return JSON.stringify(bad);
        })()`))) check(false, t);
      f.remove();
      log.push("The program has one button for each thing.");
    }
  } catch (e) {
    bad.push("page.js stopped: " + e.message + "\n" + e.stack);
  }
  bad.push(...errors.map((e) => "Error in the page: " + e));
  say(!bad.length, [...bad, ...log, bad.length ? "" : "The page and the preview are OK."].join("\n"));
})();
