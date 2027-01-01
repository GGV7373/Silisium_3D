//! comp(): makes a scene, as it is saved, ready for the ray tracer and the preview. js/comp.js tells what only the page
//! knows: which pictures are loaded, how large the models are and where the copies of a scatter stand.
use crate::{
    PI, V3, along, cl, len, mix,
    prepare::{self, Around},
    rot_of, scale,
    scene::{Bump, Floor, Lamp, Logo, Mat, Obj, Paint, Scene, Set, Shape, Solids, Spot, Tex},
    times, turn,
};
use serde_json::Value;

/// Only the strongest lamps count, since each costs a shadow ray for everything that is hit. webgl.js has the same number
const LAMPS: usize = 8;
/// how far a lamp shines if nothing else is chosen
const REACH: f64 = 20.0;
/// Effects and lamps shine in so many copies of a scatter, since particles are slow to draw
const SHINING: usize = 100;

/// A lamp or an effect in the world: list 0 is `more` of the scene, and the others are `more` of each scatter
struct Shining<'a> {
    o: &'a Value,
    list: usize,
    i: usize,
    p: V3,
    s: V3,
    r: [f64; 9],
}
pub struct Ready {
    /// The sets have no places yet, since whoever asks has those
    pub scene: Scene,
    /// which of the shapes that were given the ones in the scene are, and then the same for each set
    pub from: Vec<Vec<i32>>,
    /// for each lamp, if it is invisible
    pub unseen: Vec<bool>,
    /// what the sky gives to particles
    pub light: V3,
    /// For each effect: the list and the number in it, as in Shining, and then its place, size and rotation
    pub effects: Vec<[f64; 17]>,
}

// a missing number is 0, and so is one that is not a number in JavaScript
fn num(v: &Value, k: &str) -> f64 {
    v[k].as_f64().unwrap_or(0.0)
}
fn or(v: &Value, k: &str, other: f64) -> f64 {
    v[k].as_f64().unwrap_or(other)
}
fn yes(v: &Value, k: &str) -> bool {
    v[k].as_bool().unwrap_or(num(v, k) != 0.0)
}
fn list<'a>(v: &'a Value, k: &str) -> &'a [Value] {
    v[k].as_array().map_or(&[], Vec::as_slice)
}
fn three(v: &Value) -> V3 {
    [0, 1, 2].map(|i| v[i].as_f64().unwrap_or(0.0))
}
/// #rrggbb as numbers from 0 to 1
fn hex(v: &Value) -> V3 {
    let text = v.as_str().unwrap_or("");
    [1, 3, 5].map(|i| text.get(i..i + 2).and_then(|h| u8::from_str_radix(h, 16).ok()).unwrap_or(0) as f64 / 255.0)
}
fn rotation(o: &Value) -> [f64; 9] {
    rot_of(num(o, "ry"), num(o, "rx"), num(o, "rz"))
}
/// The direction toward a place on the sky, in degrees around and up
fn way(around: f64, up: f64) -> V3 {
    let [(sa, ca), (su, cu)] = [around, up].map(|v| (v * (PI / 180.0)).sin_cos());
    [sa * cu, su, ca * cu]
}

/// Which way is right and up for someone who looks at each side, and which way it faces
fn side(name: &str) -> [V3; 3] {
    match name {
        "back" => [[-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]],
        "right" => [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [1.0, 0.0, 0.0]],
        "left" => [[0.0, 0.0, -1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]],
        "top" => [[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 1.0, 0.0]],
        "bottom" => [[1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [0.0, -1.0, 0.0]],
        _ => [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, -1.0]],
    }
}
fn place(v: &Value, k: &str) -> Option<usize> {
    v[k].as_u64().map(|i| i as usize)
}
/// A logo that is put straight onto one side of a shape with half size h. `u` and `v` turn a place on the shape into a
/// place in the picture, 0 to 1: x, y and z times three numbers, plus the fourth. See stamp(), and main() in webgl.js
fn logo(q: &Value, s: V3, h: V3) -> Option<Logo> {
    let pic = place(q, "pic")?;
    let [r, t, n] = side(q["on"].as_str().unwrap_or(""));
    let half = |a: V3| crate::dot(a, h).abs();
    let w = 2.0 * num(q, "size") * half(r).min(half(t));
    let (e, c) = (num(q, "turn") * PI / 180.0).sin_cos();
    let (c, e) = (c / w, e / w);
    let (x, y) = (num(q, "x") * half(r), num(q, "y") * half(t));
    let row = |f: &dyn Fn(usize) -> f64, last| [f(0), f(1), f(2), last];
    Some(Logo {
        pic,
        n,
        u: row(&|i| s[i] * (r[i] * c - t[i] * e), 0.5 - x * c + y * e),
        v: row(&|i| -s[i] * (r[i] * e + t[i] * c), 0.5 + x * e + y * c),
    })
}
fn mat(m: &Value, bend: f64) -> Mat {
    let rise = num(m, "rise");
    let bump = m["bump"].as_str().filter(|_| rise > 0.0).and_then(Bump::named);
    Mat {
        tex: m["tex"].as_str().and_then(Tex::named).unwrap_or(Tex::Plain),
        bump: bump.unwrap_or(Bump::None),
        a: hex(&m["a"]),
        b: hex(&m["b"]),
        // the color of snow
        c: if m["c"].is_string() { hex(&m["c"]) } else { [244.0, 248.0, 255.0].map(|v| v / 255.0) },
        refl: num(m, "refl"),
        glass: num(m, "glass"),
        gloss: num(m, "gloss"),
        k: num(m, "k"),
        glow: num(m, "glow"),
        flick: num(m, "flick"),
        bend: Some(num(m, "bend")).filter(|v| *v != 0.0).unwrap_or(bend),
        blur: num(m, "blur"),
        rise,
        rock: or(m, "rock", 0.5),
        snow: or(m, "snow", 0.8),
        img: place(m, "img"),
        logo: None,
        paint: None,
    }
}
fn shape(o: &Value, bend: f64) -> Obj {
    let (s, model) = (three(&o["s"]), &o["model"]);
    let mut m = mat(&o["mat"], bend);
    let dim = three(&model["dim"]);
    m.logo = logo(&o["mat"]["logo"], s, if model.is_null() { s } else { [0, 1, 2].map(|k| s[k] * dim[k]) });
    let q = &o["paint"];
    m.paint = place(q, "pic").map(|pic| Paint { pic, n: three(&q["n"]), c: three(&q["c"]), h: three(&q["h"]) });
    let light = num(o, "light");
    // a lamp looks lit itself
    if light > 0.0 {
        m.glow = m.glow.max(light.min(1.0));
    }
    // a model that is made from the settings of a shape, such as a tube or something bent
    let made = yes(model, "made");
    let kind = o["type"].as_str().filter(|_| !made).map_or(Some(Shape::Mesh), Shape::named).unwrap_or(Shape::Mesh);
    let around = if made {
        num(model, "r") * s[1] * 1.01
    } else if kind == Shape::Sphere {
        s[0].max(s[1]).max(s[2])
    } else {
        len(s) * 1.001
    };
    Obj {
        shape: kind,
        mesh: place(model, "i").unwrap_or(usize::MAX),
        p: three(&o["p"]),
        br: around * around,
        s,
        r: rotation(o),
        lit: light > 0.0,
        clear: yes(o, "clear"), // no haze
        m,
    }
}
/// is there something to draw? The model of a shape can be gone
fn there(o: &Value) -> bool {
    o["type"] != "mesh" || !o["model"].is_null()
}
/// The shapes that rays can hit, and which of those in `all` they are. Lamps can be invisible in a finished picture
fn solids(all: &[Value], finished: bool, bend: f64) -> (Solids, Vec<i32>) {
    let hidden = |o: &Value| finished && yes(o, "unseen") && num(o, "light") > 0.0;
    let (from, o): (Vec<i32>, Vec<Obj>) = all
        .iter()
        .enumerate()
        .filter(|(_, o)| o["type"] != "fx" && o["type"] != "scat" && there(o) && !hidden(o))
        .map(|(i, o)| (i as i32, shape(o, bend)))
        .unzip();
    let boxes: Vec<Around> = o
        .iter()
        .map(|o| match o.shape {
            // bent shapes can reach outside `s`
            Shape::Mesh => Around { p: o.p, half: [o.br.sqrt(); 3] },
            _ => Around::turned(o.p, o.s, &o.r),
        })
        .collect();
    (Solids { o, tree: prepare::tree(&boxes).into() }, from)
}
/// Any shape or effect with light above 0 shines from its center. `lc` is a light color of its own
fn lamp(q: &Shining, one_color: &[Value]) -> Lamp {
    let fx = q.o["type"] == "fx";
    let m = &q.o[if fx { "fx" } else { "mat" }];
    let (a, b) = (hex(&m["a"]), hex(&m["b"]));
    let sum = |c: V3| c[0] + c[1] + c[2];
    let c = if q.o["lc"].is_string() {
        hex(&q.o["lc"])
    } else if fx {
        mix(a, b, 0.5)
    } else if !one_color.contains(&m["tex"]) && sum(b) > sum(a) {
        b
    } else {
        a
    };
    let reach = Some(num(q.o, "reach")).filter(|v| *v != 0.0).unwrap_or(REACH);
    Lamp { p: q.p, c: c.map(|v| v * num(q.o, "light") * 4.0), k: (REACH / reach).powi(2) }
}
/// The colors of a sky: from low to high with their heights, the light from it and from the sun, and the clouds and
/// mountains
struct Sky {
    steps: Vec<[f64; 4]>,
    amb: V3,
    sun: V3,
    cloud: V3,
    m: [V3; 2],
}
/// `known` is an entry in SKIES, or nothing for a sky with its own colors
fn sky(known: &Value, w: &Value) -> Sky {
    if known.is_object() {
        let step = |q: &Value| {
            let [r, g, b] = hex(&q[1]);
            [q[0].as_f64().unwrap_or(0.0), r, g, b]
        };
        return Sky {
            steps: list(known, "r").iter().map(step).collect(),
            amb: three(&known["amb"]),
            sun: three(&known["sun"]),
            cloud: hex(&known["cloud"]),
            m: [hex(&known["m1"]), hex(&known["m2"])],
        };
    }
    let [top, mid, low] = ["top", "mid", "low"].map(|k| hex(&w[k]));
    // as if they were written as #rrggbb
    let whole = |c: V3| c.map(|v| (cl(v, 0.0, 1.0) * 255.0 + 0.5).floor() / 255.0);
    let most = low[0].max(low[1]).max(low[2]);
    Sky {
        steps: [(0.0, low), (0.25, mid), (1.0, top)].map(|(y, [r, g, b])| [y, r, g, b]).to_vec(),
        // a dark sky gives little light
        amb: [0, 1, 2].map(|i| 0.06 + 0.4 * (top[i] + mid[i] + low[i]) / 3.0),
        sun: scale(hex(&w["sunc"]), cl(num(w, "sunp"), 0.0, 3.0)),
        cloud: whole(mix(low, [1.0; 3], 0.4 * most)),
        m: [whole(scale(low, 0.7)), whole(scale(mid, 0.6))],
    }
}
/// The mountains all the way around, and how high they were asked to be. They are kept, since everything that moves
/// asks for them again
pub type Hills = Option<(f64, Vec<f64>)>;

/// `j` has:
///   w            the world
///   sky          its entry in SKIES, or nothing if the colors are its own
///   o            the shapes as they are drawn, see tell() in js/comp.js
///   more         the shapes and effects that can shine
///   sets         for each scatter: what is copied in `o`, what can shine of that in `more`, and in `at` how many of
///                the numbers in `at` belong to it, 13 for each copy
///   final        true for a finished picture
///   bend, one    the usual bend of light in glass, and the patterns that do not use color 2
pub fn comp(j: &Value, at: &[f64], g: &[f32], hills: &mut Hills) -> Ready {
    let (w, finished, bend) = (&j["w"], yes(j, "final"), num(j, "bend"));
    let (first, from) = solids(list(j, "o"), finished, bend);
    let mut from = vec![from];
    let mut more: Vec<Shining> = list(j, "more")
        .iter()
        .enumerate()
        .map(|(i, o)| Shining { o, list: 0, i, p: three(&o["p"]), s: three(&o["s"]), r: rotation(o) })
        .collect();
    let (mut sets, mut at) = (Vec::new(), at);
    for (n, q) in list(j, "sets").iter().enumerate() {
        let (kit, of) = solids(list(q, "o"), finished, bend);
        from.push(of);
        sets.push(Set { at: Vec::new(), tree: prepare::tree(&[]).into(), kit });
        let mine = at.split_off(..(num(q, "at") as usize).min(at.len())).unwrap_or_default();
        for c in mine.as_chunks::<13>().0.iter().take(SHINING).map(Spot::from) {
            more.extend(list(q, "more").iter().enumerate().map(|(i, o)| Shining {
                o,
                list: n + 1,
                i,
                p: along(c.p, turn(&c.r, scale(three(&o["p"]), c.f)), 1.0),
                s: scale(three(&o["s"]), c.f),
                r: times(&c.r, &rotation(o)),
            }));
        }
    }
    let effects = more
        .iter()
        .filter(|q| q.o["type"] == "fx")
        .map(|q| {
            let mut v = [0.0; 17];
            (v[0], v[1]) = (q.list as f64, q.i as f64);
            v[2..5].copy_from_slice(&q.p);
            v[5..8].copy_from_slice(&q.s);
            v[8..].copy_from_slice(&q.r);
            v
        })
        .collect();
    let mut lit: Vec<&Shining> = more.iter().filter(|q| num(q.o, "light") > 0.0 && there(q.o)).collect();
    lit.sort_by(|a, b| num(b.o, "light").total_cmp(&num(a.o, "light")));
    lit.truncate(LAMPS);

    let k = sky(&j["sky"], w);
    let lut: Vec<V3> = prepare::sky_colors(&k.steps).as_chunks().0.iter().map(|c| c.map(f64::from)).collect();
    let mount = num(w, "mount");
    if hills.as_ref().is_none_or(|h| h.0 != mount) {
        *hills = Some((mount, prepare::mountains(mount, g).into_iter().map(f64::from).collect()));
    }
    // the planet, and which way is right and up on it
    let p = way(num(w, "paz"), num(w, "palt"));
    let l = Some(p[0].hypot(p[2])).filter(|l| *l != 0.0).unwrap_or(1.0);
    let r = [p[2] / l, 0.0, -p[0] / l];
    let u = [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]];
    let (ps, pc) = num(w, "planet").sin_cos();
    Ready {
        from,
        unseen: lit.iter().map(|q| yes(q.o, "unseen")).collect(),
        light: [0, 1, 2].map(|i| (k.amb[i] + 0.65 * k.sun[i]).min(1.0)),
        effects,
        scene: Scene {
            solids: first,
            sets,
            lamps: lit.iter().map(|q| lamp(q, list(j, "one"))).collect(),
            hz: lut[12],
            lut,
            mt: hills.as_ref().unwrap().1.clone(),
            p,
            r,
            u,
            pr: num(w, "planet"),
            pc,
            ps,
            pcol: hex(&w["pcol"]),
            sun: way(num(w, "saz"), num(w, "salt")),
            amb: k.amb,
            sc: k.sun,
            cloud: k.cloud,
            m1: k.m[0],
            m2: k.m[1],
            clouds: num(w, "clouds"),
            stars: yes(w, "stars"),
            fl: w["floor"].as_str().and_then(Floor::named).unwrap_or(Floor::None),
            fa: hex(&w["fa"]),
            fb: hex(&w["fb"]),
            fr: num(w, "frefl"),
            ft: num(w, "ft"),
            deep: cl(num(w, "deep"), 0.1, 20.0),
            refl: yes(w, "refl"),
            shad: yes(w, "shad"),
            soft: cl(num(w, "soft"), 0.0, 1.0),
            haze: cl(num(w, "haze"), 0.0, 3.0),
            rays: cl(num(w, "rays"), 0.0, 1.0),
            bare: false,
        },
    }
}
/// What particles() in effects.rs needs for an effect `fx` at p, with size s, rotation R and the usual number of steps
/// `num`, lit by `light` and `lamps`
pub fn dust(j: &Value) -> (String, Vec<f64>) {
    let f = &j["fx"];
    let text = |k: &str| f[k].as_str().unwrap_or("");
    let name = if text("k") == "own" { format!("own {} {}", text("m"), text("d")) } else { text("k").to_string() };
    let mut v = [three(&j["p"]), three(&j["s"])].concat();
    v.extend(list(j, "R").iter().map(|v| v.as_f64().unwrap_or(0.0)));
    v.extend([three(&j["light"]), hex(&f["a"]), hex(&f["b"])].as_flattened());
    v.extend(["r", "s", "v"].map(|k| num(f, k)));
    v.push((num(j, "num") * num(f, "n") + 0.5).floor().max(1.0));
    v.extend(["t", "g", "w"].map(|k| num(f, k)));
    for l in list(j, "lamps") {
        v.extend([three(&l["p"]), three(&l["c"])].as_flattened());
        v.push(num(l, "k"));
    }
    (name, v)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Dust, Tracer, World};
    use serde_json::json;

    /// a scene in a world from the library
    fn scene(o: Value, more: Value, sets: Value, finished: bool) -> Value {
        let all: Value = serde_json::from_str(include_str!("../../data/library.json")).unwrap();
        json!({ "w": all["world"], "sky": all["skies"]["sunset"], "o": o, "more": more, "sets": sets, "final": finished, "bend": 1.35, "one": all["oneColor"] })
    }
    fn ready(j: &Value, at: &[f64]) -> Ready {
        comp(j, at, &vec![0.5; 65536], &mut None)
    }
    fn thing(kind: &str, x: f64, more: Value) -> Value {
        let mut o = json!({ "type": kind, "p": [x, 1, 0], "s": [0.5, 1, 0.5], "ry": 0, "rx": 0, "rz": 0, "mat": { "tex": "marble", "a": "#ff0000", "b": "#00ff80", "k": 1 } });
        o.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        o
    }
    #[test]
    fn a_scene_is_ready_to_draw_without_a_page() {
        let lit = thing("sphere", 3.0, json!({ "light": 0.5, "unseen": true }));
        let gone = thing("mesh", 6.0, json!({ "light": 2 }));
        let o = json!([thing("fx", 0.0, json!({})), gone, lit, thing("box", 0.0, json!({ "ry": 45 }))]);
        for (finished, from) in [(false, vec![2, 3]), (true, vec![3])] {
            let q = ready(&scene(o.clone(), json!([gone, lit]), json!([]), finished), &[]);
            assert_eq!(q.from, [from], "a model that is gone, an effect or an invisible lamp is drawn");
            assert_eq!((q.scene.lamps.len(), &q.unseen[..]), (1, &[true][..]));
            // the second color is the brighter one
            assert_eq!(q.scene.lamps[0].c, [0.0, 2.0, 2.0 * 128.0 / 255.0]);
            let w = World { g: &vec![0.5; 65536], scene: &q.scene, meshes: &[], pics: &[], dust: &Dust::empty() };
            let [far, what, ..] = Tracer::new(&w, 0).find([0.0, 1.0, -5.0], [0.0, 0.0, 1.0]);
            assert_eq!(q.from[0][what as usize], 3);
            assert!((far - (5.0 - 0.5f64.sqrt())).abs() < 1e-3, "the box is not turned: {far}");
        }
    }
    #[test]
    fn copies_shine_and_stand_where_they_should() {
        let fx = json!({ "type": "fx", "p": [1, 0, 0], "s": [1, 2, 3], "ry": 0, "rx": 0, "rz": 0, "fx": { "a": "#ffffff", "b": "#000000" }, "light": 1 });
        // twice as large, and turned a quarter around
        let copy = [&[10.0, 0.0, 5.0, 2.0][..], &rot_of(90.0, 0.0, 0.0)].concat();
        let sets = json!([{ "at": 13 * 150, "o": [thing("cone", 0.0, json!({}))], "more": [fx] }]);
        let q = ready(&scene(json!([]), json!([fx]), sets, false), &copy.repeat(150));
        assert_eq!((q.from.len(), q.scene.sets.len(), q.effects.len()), (2, 1, 1 + SHINING));
        assert_eq!(q.effects[0][..8], [0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 2.0, 3.0]);
        let v = q.effects[1];
        assert!(v[..8].iter().zip([1.0, 0.0, 10.0, 0.0, 3.0, 2.0, 4.0, 6.0]).all(|(a, b)| (a - b).abs() < 1e-9), "{v:?}");
        assert_eq!(q.scene.lamps.len(), LAMPS);
    }
    #[test]
    fn what_is_written_can_be_read() {
        let mut dressed = thing("box", 0.0, json!({ "model": { "i": 4, "made": true, "dim": [1, 1, 1], "r": 2 }, "paint": { "pic": 2, "n": [2, 3, 4], "c": [0, 0, 0], "h": [1, 1, 1] } }));
        dressed["mat"]["logo"] = json!({ "pic": 1, "on": "left", "size": 1, "x": 0, "y": 0, "turn": 30 });
        dressed["mat"]["rise"] = json!(0.5);
        dressed["mat"]["bump"] = json!("scales");
        let many: Vec<Value> = (0..30).map(|i| thing("cyl", i as f64, json!({ "light": 1 }))).collect();
        let j = scene(json!([dressed]), json!(many), json!([{ "at": 0, "o": many, "more": [] }]), false);
        let mut q = ready(&j, &[]).scene;
        q.sets[0].at = vec![Spot { p: [1.0, 2.0, 3.0], f: 4.0, r: [5.0; 9] }];
        let v = q.write();
        assert_eq!(Scene::read(&v).write(), v);
        let o = &q.solids.o[0];
        assert!(o.shape == Shape::Mesh && o.mesh == 4 && o.m.bump == Bump::Scales && (o.br - 2.02f64.powi(2)).abs() < 1e-9);
        // the middle of the shape is the middle of the logo
        let l = o.m.logo.as_ref().unwrap();
        assert_eq!((l.pic, l.u[3], l.v[3]), (1, 0.5, 0.5));
    }
    #[test]
    fn every_name_in_the_library_is_known() {
        let all: Value = serde_json::from_str(include_str!("../../data/library.json")).unwrap();
        let names = |k: &str| all[k].as_object().unwrap().keys().cloned().collect::<Vec<_>>();
        for n in names("patterns") {
            assert!(Tex::named(&n).is_some(), "pattern {n}");
        }
        for n in names("floors") {
            assert!(Floor::named(&n).is_some(), "floor {n}");
        }
        for n in names("bumps") {
            assert!(Bump::named(&n).is_some(), "bump {n}");
        }
    }
}
