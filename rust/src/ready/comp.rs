//! comp(): makes a scene, as it is saved, ready for the ray tracer and the preview. js/scene/comp.js tells what only the page
//! knows: which pictures are loaded, how large the models are and where the copies of a scatter stand.
//!
//! The world comes as JSON. The shapes come as numbers, since there can be thousands, and this is done for every picture
//! while something is dragged. tell() and tellLight() write them in the order that shape() and shining() read them here.
use crate::{
    PI, V3, along, cl, len, mix,
    prepare::{self, Around},
    rot_of, scale,
    scene::{Bump, Cover, Floor, Lamp, Logo, Mat, Obj, Paint, Read, Scene, Set, Shape, Shine, Solids, Spot, Tex},
    times, turn,
};
use serde_json::Value;

/// Only the strongest lamps count, since each costs a shadow ray for everything that is hit. webgl.js has the same number
const LAMPS: usize = 8;
/// how far a lamp shines if nothing else is chosen
const REACH: f64 = 20.0;
/// Effects and lamps shine in so many copies of a scatter, since particles are slow to draw
const SHINING: usize = 100;

/// A lamp or an effect in the world. List 0 is that of the scene, and the others are those of each scatter
#[derive(Clone)]
struct Shining {
    fx: bool,
    list: usize,
    i: usize,
    p: V3,
    s: V3,
    r: [f64; 9],
    light: f64,
    reach: f64,
    unseen: bool,
    /// a light color of its own
    own: Option<V3>,
    tex: Tex,
    a: V3,
    b: V3,
    /// for a spotlight, how many degrees wide it is and how soft the edge is
    wide: f64,
    soft: f64,
    through: f64,
    /// the side that a flat lamp shines from, see face()
    side: f64,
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
/// The same from 0xrrggbb, or nothing if it is missing
fn color(r: &mut Read) -> Option<V3> {
    let v = r.n();
    (v >= 0.0).then(|| [16, 8, 0].map(|k| (v as u32 >> k & 255) as f64 / 255.0))
}
// a missing number is NaN
fn or(v: f64, other: f64) -> f64 {
    if v.is_nan() { other } else { v }
}
fn number(r: &mut Read) -> f64 {
    or(r.n(), 0.0)
}
fn rotation(r: &mut Read) -> [f64; 9] {
    let [ry, rx, rz] = [0; 3].map(|_| number(r));
    rot_of(ry, rx, rz)
}
/// The direction toward a place on the sky, in degrees around and up
fn way(around: f64, up: f64) -> V3 {
    let [(sa, ca), (su, cu)] = [around, up].map(|v| (v * (PI / 180.0)).sin_cos());
    [sa * cu, su, ca * cu]
}

/// Which way is right and up for someone who looks at each side, and which way it faces. The order is that of LOGO_SIDES
const SIDES: [[V3; 3]; 6] = [
    [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, -1.0]],
    [[-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]],
    [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [1.0, 0.0, 0.0]],
    [[0.0, 0.0, -1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]],
    [[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, 1.0, 0.0]],
    [[1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [0.0, -1.0, 0.0]],
];
/// A logo that is put straight onto one side of a shape with half size h. `u` and `v` turn a place on the shape into a
/// place in the picture, 0 to 1: x, y and z times three numbers, plus the fourth. See stamp(), and main() in webgl.js
fn logo(q: &mut Read, s: V3, h: V3) -> Option<Logo> {
    let pic = q.maybe()?;
    let [r, t, n] = SIDES[q.whole().min(5)];
    let [size, x, y, turn] = [0; 4].map(|_| number(q));
    let half = |a: V3| crate::dot(a, h).abs();
    let w = 2.0 * size * half(r).min(half(t));
    let (e, c) = (turn * PI / 180.0).sin_cos();
    let (c, e) = (c / w, e / w);
    let (x, y) = (x * half(r), y * half(t));
    let row = |f: &dyn Fn(usize) -> f64, last| [f(0), f(1), f(2), last];
    Some(Logo {
        pic,
        n,
        u: row(&|i| s[i] * (r[i] * c - t[i] * e), 0.5 - x * c + y * e),
        v: row(&|i| -s[i] * (r[i] * e + t[i] * c), 0.5 + x * e + y * c),
    })
}
/// How much materials bend light when they do not say it, and how many seconds of the animation have gone
type Usual = (f64, f64);
fn mat(r: &mut Read, (bend, now): Usual) -> Mat {
    let (tex, bump) = (Tex::read(r), Bump::read(r));
    let [a, b] = [0; 2].map(|_| color(r).unwrap_or_default());
    // the color of snow
    let c = color(r).unwrap_or([244.0, 248.0, 255.0].map(|v| v / 255.0));
    let [refl, glass, gloss, k, glow, flick, own, blur, rise] = [0; 9].map(|_| number(r));
    Mat {
        tex,
        bump: if rise > 0.0 { bump } else { Bump::None },
        a,
        b,
        c,
        refl,
        glass,
        gloss,
        k,
        glow,
        flick,
        bend: if own == 0.0 { bend } else { own },
        blur,
        rise,
        rock: or(r.n(), 0.5),
        snow: or(r.n(), 0.8),
        oil: number(r),
        shine: Shine::read(r),
        much: number(r),
        cover: Cover::read(r),
        lay: number(r),
        img: r.maybe(),
        run: crate::screen::moved(tex, number(r) * now),
        logo: None,
        paint: None,
    }
}
/// The next shape, and if it is invisible
fn shape(r: &mut Read, usual: Usual) -> (Obj, bool) {
    let kind = Shape::read(r);
    let mesh = r.maybe();
    // a model that is made from the settings of a shape, such as a tube or something bent
    let made = r.yes();
    let (dim, far): (V3, f64) = (r.all(), r.n());
    let (p, s) = (r.all(), r.all());
    let turned = rotation(r);
    let (light, unseen, clear) = (number(r), r.yes(), r.yes());
    let mut m = mat(r, usual);
    m.logo = logo(r, s, if mesh.is_none() { s } else { [0, 1, 2].map(|k| s[k] * dim[k]) });
    m.paint = r.maybe().map(|pic| Paint { pic, n: r.all(), c: r.all(), h: r.all() });
    // a lamp looks lit itself
    if light > 0.0 {
        m.glow = m.glow.max(light.min(1.0));
    }
    let around = if made {
        far * s[1] * 1.01
    } else if kind == Shape::Sphere {
        s[0].max(s[1]).max(s[2])
    } else {
        len(s) * 1.001
    };
    let o = Obj {
        shape: kind,
        mesh: mesh.unwrap_or(usize::MAX),
        p,
        br: around * around,
        s,
        r: turned,
        lit: light > 0.0,
        clear, // no haze
        m,
    };
    (o, unseen)
}
/// The shapes that rays can hit, and their numbers among those that are given. Lamps can be invisible in a finished picture
fn solids(r: &mut Read, finished: bool, usual: Usual) -> (Solids, Vec<i32>) {
    let (from, o): (Vec<i32>, Vec<Obj>) = (0..r.whole() as i32)
        .map(|i| (i, shape(r, usual)))
        .filter(|(_, (o, unseen))| !(finished && *unseen && o.lit))
        .map(|(i, (o, _))| (i, o))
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
fn shining(r: &mut Read, list: usize) -> Vec<Shining> {
    (0..r.whole())
        .map(|i| Shining {
            list,
            i,
            fx: r.yes(),
            p: r.all(),
            s: r.all(),
            r: rotation(r),
            light: number(r),
            reach: number(r),
            unseen: r.yes(),
            own: color(r),
            tex: Tex::read(r),
            a: color(r).unwrap_or_default(),
            b: color(r).unwrap_or_default(),
            wide: number(r),
            soft: number(r),
            through: number(r),
            side: number(r),
        })
        .collect()
}
/// The side of something with half the size s that a flat lamp shines from: where its middle is, the directions along it and
/// into it, as x, z and y of the lamp, and half its size. The order is that of SIDES in comp.js, and 0 is none
fn face(side: f64, s: V3) -> Option<(V3, [V3; 3], [f64; 2])> {
    let ([x, y, z], [r, u, b]) = (s, [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]);
    let not = |v: V3| v.map(|v| -v);
    Some(match side as u8 {
        1 => ([0.0, y, 0.0], [r, not(b), not(u)], [x, z]),
        2 => ([0.0, 0.0, -z], [r, not(u), b], [x, y]),
        3 => ([0.0, 0.0, z], [r, u, not(b)], [x, y]),
        4 => ([x, 0.0, 0.0], [u, b, not(r)], [y, z]),
        5 => ([-x, 0.0, 0.0], [not(u), b, r], [y, z]),
        6 => ([0.0, -y, 0.0], [r, b, u], [x, z]),
        _ => return None,
    })
}
/// Any shape or effect with light above 0 shines from its center. `one` has the patterns that do not use color 2
fn lamp(q: &Shining, one: &[Tex]) -> Lamp {
    let sum = |c: V3| c[0] + c[1] + c[2];
    let c = q.own.unwrap_or(if q.fx {
        mix(q.a, q.b, 0.5)
    } else if !one.contains(&q.tex) && sum(q.b) > sum(q.a) {
        q.b
    } else {
        q.a
    });
    let reach = if q.reach == 0.0 { REACH } else { q.reach };
    let lamp = Lamp { p: q.p, c: c.map(|v| v * q.light * 4.0), k: (REACH / reach).powi(2), r: q.r, tan: (q.wide * PI / 360.0).tan(), soft: q.soft, through: q.through, flat: [0.0; 2] };
    let Some((mid, ways, flat)) = face(q.side, q.s) else { return lamp };
    let mid = crate::turn(&q.r, mid);
    let [x, z, y] = ways.map(|v| crate::turn(&q.r, v));
    let r = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
    Lamp { p: [0, 1, 2].map(|i| q.p[i] + mid[i]), r, tan: 0.0, flat: flat.map(|v| v.max(1e-4)), ..lamp }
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
        // a fade has the horizon at 0.475, and ends where a direction goes 0.45 up or down, so one picture shows most of it
        steps: if w["sky"] == "fade" { [(0.24, low), (0.475, mid), (0.71, top)] } else { [(0.0, low), (0.25, mid), (1.0, top)] }
            .map(|(y, [r, g, b])| [y, r, g, b])
            .to_vec(),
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
///   final        true for a finished picture
///   bend, one    the usual bend of light in glass, and the patterns that do not use color 2
/// `v` has the shapes as they are drawn, and then the lamps and effects. After that comes how many scatters there are, and
/// for each: how many numbers in `at` belong to it, 13 for each copy, and the shapes and lamps in what is copied. Every
/// list has its length first
pub fn comp(j: &Value, v: &[f64], at: &[f64], g: &[f32], hills: &mut Hills) -> Ready {
    let (w, finished, usual) = (&j["w"], yes(j, "final"), (num(j, "bend"), num(j, "now")));
    let r = &mut Read::new(v);
    let (first, from) = solids(r, finished, usual);
    let mut from = vec![from];
    let mut more = shining(r, 0);
    let (mut sets, mut at) = (Vec::new(), at);
    for n in 0..r.whole() {
        let mine = at.split_off(..r.whole().min(at.len())).unwrap_or_default();
        let (kit, of) = solids(r, finished, usual);
        from.push(of);
        sets.push(Set { at: Vec::new(), tree: prepare::tree(&[]).into(), kit });
        let lit = shining(r, n + 1);
        for c in mine.as_chunks::<13>().0.iter().take(SHINING).map(Spot::from) {
            more.extend(lit.iter().map(|o| Shining {
                p: along(c.p, turn(&c.r, scale(o.p, c.f)), 1.0),
                s: scale(o.s, c.f),
                r: times(&c.r, &o.r),
                ..o.clone()
            }));
        }
    }
    let effects = more
        .iter()
        .filter(|q| q.fx)
        .map(|q| {
            let mut v = [0.0; 17];
            (v[0], v[1]) = (q.list as f64, q.i as f64);
            v[2..5].copy_from_slice(&q.p);
            v[5..8].copy_from_slice(&q.s);
            v[8..].copy_from_slice(&q.r);
            v
        })
        .collect();
    let mut lit: Vec<&Shining> = more.iter().filter(|q| q.light > 0.0).collect();
    lit.sort_by(|a, b| b.light.total_cmp(&a.light));
    lit.truncate(LAMPS);
    let one: Vec<Tex> = list(j, "one").iter().filter_map(|n| Tex::named(n.as_str()?)).collect();

    let k = sky(&j["sky"], w);
    let fade = w["sky"] == "fade";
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
        unseen: lit.iter().map(|q| q.unseen).collect(),
        light: [0, 1, 2].map(|i| (k.amb[i] + 0.65 * k.sun[i]).min(1.0)),
        effects,
        scene: Scene {
            solids: first,
            sets,
            lamps: lit.iter().map(|q| lamp(q, &one)).collect(),
            hz: lut[if fade { 128 } else { 12 }],
            lut,
            mt: hills.as_ref().unwrap().1.clone(),
            p,
            r,
            u,
            pr: num(w, "planet"),
            pc,
            ps,
            bars: num(w, "bars").round(),
            city: num(w, "city"),
            pcol: hex(&w["pcol"]),
            ptop: hex(&w["ptop"]),
            sun: way(num(w, "saz"), num(w, "salt")),
            amb: k.amb,
            sc: k.sun,
            cloud: k.cloud,
            m1: k.m[0],
            m2: k.m[1],
            clouds: num(w, "clouds"),
            stars: yes(w, "stars"),
            fade,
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
            halo: cl(num(w, "halo"), 0.0, 1.0),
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
        v.extend((0..9).map(|i| l["r"][i].as_f64().unwrap_or(0.0)));
        v.extend([num(l, "tan"), num(l, "soft"), num(l, "through")]);
        v.extend((0..2).map(|i| l["flat"][i].as_f64().unwrap_or(0.0)));
    }
    (name, v)
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::{Dust, Tracer, World};
    use serde_json::json;

    /// a scene in a world from the library
    fn world(finished: bool) -> Value {
        let all: Value = serde_json::from_str(include_str!("../../../data/library.json")).unwrap();
        json!({ "w": all["world"], "sky": all["skies"]["sunset"], "final": finished, "bend": 1.35, "one": all["oneColor"] })
    }
    fn ready(finished: bool, v: &[Vec<f64>], at: &[f64]) -> Ready {
        comp(&world(finished), &v.concat(), at, &vec![0.5; 65536], &mut None)
    }
    const NO: f64 = f64::NAN;
    /// a shape as tell() in comp.js writes it, with what is different in `more` by its place in the list
    fn thing(kind: Shape, x: f64, more: &[(usize, f64)]) -> Vec<f64> {
        let mut v = vec![kind as u8 as f64, -1.0, 0.0, NO, NO, NO, NO];
        v.extend([x, 1.0, 0.0, 0.5, 1.0, 0.5, 0.0, 0.0, 0.0]);
        // light, unseen, clear, pattern, bump and the colors
        v.extend([NO, 0.0, 0.0, Tex::Marble as u8 as f64, 0.0, 0xff0000 as f64, 0x00ff80 as f64, NO]);
        v.extend([NO, NO, NO, 1.0, NO, NO, NO, NO, NO, NO, NO, NO, 0.0, NO, 0.0, NO, -1.0]);
        for (k, n) in more {
            v[*k] = *n;
        }
        v
    }
    const PLAIN: [f64; 3] = [NO, -1.0, -1.0]; // nothing that moves, no logo and no paint
    /// A scene with shapes that stand straight, from their middle and half their size
    pub fn plain(shapes: &[(Shape, V3, V3)]) -> Scene {
        let mut v = vec![vec![shapes.len() as f64]];
        for (kind, p, s) in shapes {
            let size = |k: usize| (7 + k, if k < 3 { p[k] } else { s[k - 3] });
            v.extend([thing(*kind, 0.0, &[0, 1, 2, 3, 4, 5].map(size)), PLAIN.to_vec()]);
        }
        v.extend([vec![0.0], vec![0.0]]);
        ready(false, &v, &[]).scene
    }
    /// the same for tellLight()
    fn light(fx: bool, unseen: bool, size: V3, light: f64) -> Vec<f64> {
        let mut v = vec![fx as u8 as f64, 1.0, 0.0, 0.0];
        v.extend(size);
        v.extend([0.0, 0.0, 0.0, light, NO, unseen as u8 as f64, NO, Tex::Marble as u8 as f64, 0xff0000 as f64, 0x00ff80 as f64, NO, NO, NO, NO]);
        v
    }
    #[test]
    fn a_scene_is_ready_to_draw_without_a_page() {
        let lit = thing(Shape::Sphere, 3.0, &[(16, 0.5), (17, 1.0)]);
        let v = [vec![2.0], lit, PLAIN.to_vec(), thing(Shape::Box, 0.0, &[(13, 45.0)]), PLAIN.to_vec(), vec![1.0], light(false, true, [1.0; 3], 0.5), vec![0.0]];
        for (finished, from) in [(false, vec![0, 1]), (true, vec![1])] {
            let q = ready(finished, &v, &[]);
            assert_eq!(q.from, [from], "an invisible lamp is drawn, or a shape is gone");
            assert_eq!((q.scene.lamps.len(), &q.unseen[..]), (1, &[true][..]));
            // the second color is the brighter one
            assert_eq!(q.scene.lamps[0].c, [0.0, 2.0, 2.0 * 128.0 / 255.0]);
            assert_eq!(q.scene.lamps[0].k, 1.0);
            let w = World { g: &vec![0.5; 65536], scene: &q.scene, meshes: &[], pics: &[], dust: &Dust::empty() };
            let [far, what, ..] = Tracer::new(&w, 0).find([0.0, 1.0, -5.0], [0.0, 0.0, 1.0]);
            assert_eq!(q.from[0][what as usize], 1);
            assert!((far - (5.0 - 0.5f64.sqrt())).abs() < 1e-3, "the box is not turned: {far}");
            // what is missing has its usual value
            let m = &q.scene.solids.o[0].m;
            assert_eq!([m.refl, m.k, m.bend, m.rock, m.snow], [0.0, 1.0, 1.35, 0.5, 0.8]);
        }
    }
    #[test]
    fn a_flat_lamp_shines_from_one_side() {
        // the sides in the order of SIDES, and which way each looks
        let ways = [[0.0, 1.0, 0.0], [0.0, 0.0, -1.0], [0.0, 0.0, 1.0], [1.0, 0.0, 0.0], [-1.0, 0.0, 0.0], [0.0, -1.0, 0.0]];
        for (i, way) in ways.into_iter().enumerate() {
            let mut v = light(false, false, [1.0, 2.0, 3.0], 1.0);
            *v.last_mut().unwrap() = (i + 1) as f64;
            let lamp = ready(false, &[vec![0.0, 1.0], v, vec![0.0]], &[]).scene.lamps[0].clone();
            let at = |far: f64| [0, 1, 2].map(|k| lamp.p[k] + way[k] * far);
            // the light is on the side, and goes out from it and not back
            assert!((0..3).all(|k| (lamp.p[k] - [1.0, 0.0, 0.0][k] - way[k] * [1.0, 2.0, 3.0][k]).abs() < 1e-9), "side {i} is at {:?}", lamp.p);
            assert!(lamp.light_at(at(2.0), way.map(|v| -v)) > 0.05 && lamp.light_at(at(-2.0), way) == 0.0, "side {i} shines another way");
            // its corners are where those of the box are
            let corner = lamp.place(1.0, 1.0);
            let far = [0, 1, 2].map(|k| (corner[k] - [1.0, 0.0, 0.0][k]).abs());
            assert!((0..3).all(|k| (far[k] - [1.0, 2.0, 3.0][k]).abs() < 1e-9), "side {i} has another size: {far:?}");
            assert!((lamp.to_air(at(1.0)).1 - 1.0).abs() < 1e-9 && lamp.to_air(at(-1.0)).1 == 0.0);
        }
        // a tiny one is as strong straight ahead as a lamp that is a point
        let mut lamp = Lamp { p: [0.0; 3], c: [1.0; 3], k: 1.0, r: rot_of(0.0, 0.0, 0.0), tan: 0.0, soft: 0.0, through: 0.0, flat: [1e-3; 2] };
        let (p, up) = ([0.0, -2.0, 0.0], [0.0, 1.0, 0.0]);
        assert!((lamp.light_at(p, up) - (0.2 - 0.0025)).abs() < 1e-4);
        // the few places give nearly the same as very many, also close to something large
        let side = [0.0, 0.0, -1.0];
        for (flat, p, n) in [([0.6, 0.3], [0.5, -0.6, 0.2], up), ([2.0, 1.0], [1.0, -2.0, 2.0], up), ([3.5, 2.2], [1.1, -0.5, 2.3], side), ([3.5, 2.2], [0.2, -1.0, 2.3], side)] {
            lamp.flat = flat;
            let many = 400;
            let at = |i: usize| (i as f64 + 0.5) / many as f64 * 2.0 - 1.0;
            let mut sum = 0.0;
            for i in 0..many * many {
                let to = crate::sub(lamp.place(at(i % many), at(i / many)), p);
                let q = crate::dot(to, to);
                sum += (1.0 / (1.0 + q) - 0.0025) * to[1] * crate::dot(n, to).max(0.0) / q / (many * many) as f64;
            }
            let here = lamp.light_at(p, n);
            assert!((here - sum).abs() < 0.1 * sum, "{here} and not {sum}");
        }
        // a mirror that looks up sees the nearest corner of it
        assert_eq!(lamp.nearest([9.0, -1.0, 9.0], up), [3.5, 0.0, 2.2]);
    }
    #[test]
    fn a_spotlight_shines_one_way() {
        let mut lamp = Lamp { p: [0.0; 3], c: [1.0; 3], k: 1.0, r: rot_of(0.0, 0.0, 0.0), tan: 0.0, soft: 0.0, through: 0.0, flat: [0.0; 2] };
        assert_eq!(lamp.aimed([0.0, -1.0, 0.0]), 1.0, "a usual lamp does not shine up");
        assert_eq!(lamp.inside([0.0, 2.0, 0.0], [1.0, 0.0, 0.0]), [-1e9, 1e9]);
        // 90 degrees wide. The direction goes to the lamp
        lamp.tan = 1.0;
        let same = |a: [f64; 2], b: [f64; 2]| a.iter().zip(b).all(|(a, b)| (a - b).abs() < 1e-3);
        // across the light two meters below, straight down through it, and beside, above and away from it
        assert!(same(lamp.inside([5.0, 2.0, 0.0], [1.0, 0.0, 0.0]), [3.0, 7.0]));
        let down = lamp.inside([0.0, -3.0, 0.0], [0.0, -1.0, 0.0]);
        assert!((down[0] - 3.0).abs() < 1e-3 && down[1] == 1e9, "{down:?}");
        let up = lamp.inside([0.0, 3.0, 0.0], [0.0, 1.0, 0.0]);
        assert!((up[1] - 3.0).abs() < 1e-3 && up[0] == -1e9, "{up:?}");
        assert_eq!(lamp.inside([5.0, 2.0, 9.0], [1.0, 0.0, 0.0]), [0.0, 0.0]);
        assert_eq!(lamp.inside([5.0, -2.0, 0.0], [1.0, 0.0, 0.0]), [0.0, 0.0]);
        let to = |lamp: &Lamp, a: f64| lamp.aimed([(a * PI / 180.0).sin(), (a * PI / 180.0).cos(), 0.0]);
        assert_eq!([0.0, 43.0, 46.0, 90.0, 180.0].map(|a| to(&lamp, a)), [1.0, 1.0, 0.0, 0.0, 0.0]);
        lamp.soft = 0.5;
        assert!(to(&lamp, 20.0) == 1.0 && to(&lamp, 46.0) == 0.0 && (0.3..0.7).contains(&to(&lamp, 37.0)));
        // turned on its side, the light goes along x
        lamp.r = rot_of(0.0, 0.0, 90.0);
        assert_eq!((lamp.aimed([-1.0, 0.0, 0.0]), lamp.aimed([0.0, 1.0, 0.0])), (1.0, 0.0));
        // through something: how many pieces of light there are along z and along x
        (lamp.r, lamp.soft) = (rot_of(0.0, 0.0, 0.0), 0.0);
        for (through, along_z, along_x) in [(1.0, 9, 1), (2.0, 3, 2)] {
            lamp.through = through;
            let z = (-99..=99).map(|i| lamp.aimed([0.5, 1.0, i as f64 / 100.0]) > 0.5).collect::<Vec<_>>();
            let x = (-99..=99).map(|i| lamp.aimed([i as f64 / 100.0, 1.0, 0.0]) > 0.5).collect::<Vec<_>>();
            let parts = |v: &[bool]| v.split(|lit| !lit).filter(|p| !p.is_empty()).count();
            assert_eq!((parts(&z), parts(&x)), (along_z, along_x), "through {through}");
            assert_eq!(lamp.aimed([1.1, 1.0, 0.0]), 0.0, "it is wider than it should be");
        }
    }
    #[test]
    fn copies_shine_and_stand_where_they_should() {
        let fx = light(true, false, [1.0, 2.0, 3.0], 1.0);
        // twice as large, and turned a quarter around
        let copy = [&[10.0, 0.0, 5.0, 2.0][..], &rot_of(90.0, 0.0, 0.0)].concat();
        let v = [vec![0.0, 1.0], fx.clone(), vec![1.0, 13.0 * 150.0, 1.0], thing(Shape::Cone, 0.0, &[]), PLAIN.to_vec(), vec![1.0], fx];
        let q = ready(false, &v, &copy.repeat(150));
        assert_eq!((q.from.len(), q.scene.sets.len(), q.effects.len()), (2, 1, 1 + SHINING));
        assert_eq!(q.effects[0][..8], [0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 2.0, 3.0]);
        let v = q.effects[1];
        assert!(v[..8].iter().zip([1.0, 0.0, 10.0, 0.0, 3.0, 2.0, 4.0, 6.0]).all(|(a, b)| (a - b).abs() < 1e-9), "{v:?}");
        assert_eq!(q.scene.lamps.len(), LAMPS);
    }
    #[test]
    fn what_is_written_can_be_read() {
        // model 4, made from a shape, 1 wide and 2 in radius, with scales that rise
        let dressed = thing(Shape::Mesh, 0.0, &[(1, 4.0), (2, 1.0), (3, 1.0), (4, 1.0), (5, 1.0), (6, 2.0), (20, Bump::Scales as u8 as f64), (32, 0.5)]);
        let logo = vec![NO, 1.0, 3.0, 1.0, 0.0, 0.0, 30.0]; // after what moves
        let paint = vec![2.0, 2.0, 3.0, 4.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0];
        let many = (0..30).flat_map(|i| [thing(Shape::Cyl, i as f64, &[]), PLAIN.to_vec()]).collect::<Vec<_>>().concat();
        let lamps = light(false, false, [1.0; 3], 1.0).repeat(30);
        let mut q = ready(false, &[vec![1.0], dressed, logo, paint, vec![30.0], lamps, vec![1.0, 0.0, 30.0], many, vec![0.0]], &[]).scene;
        q.sets[0].at = vec![Spot { p: [1.0, 2.0, 3.0], f: 4.0, r: [5.0; 9] }];
        let v = q.write();
        assert_eq!(Scene::read(&v).write(), v);
        let o = &q.solids.o[0];
        assert!(o.shape == Shape::Mesh && o.mesh == 4 && o.m.bump == Bump::Scales && (o.br - 2.02f64.powi(2)).abs() < 1e-9);
        // the middle of the shape is the middle of the logo
        let l = o.m.logo.as_ref().unwrap();
        assert_eq!((l.pic, l.u[3], l.v[3]), (1, 0.5, 0.5));
        assert_eq!(o.m.paint.as_ref().unwrap().n, [2.0, 3.0, 4.0]);
    }
    #[test]
    fn every_name_in_the_library_is_known() {
        let all: Value = serde_json::from_str(include_str!("../../../data/library.json")).unwrap();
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
        for n in names("shines") {
            assert!(Shine::named(&n).is_some(), "shine {n}");
        }
        for n in names("covers") {
            assert!(Cover::named(&n).is_some(), "cover {n}");
        }
    }
}
