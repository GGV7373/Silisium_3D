//! Makes the undershirts and long johns in undertoy/ and the everyday clothes in examples/clothes/, cut out of the grown-up
//! bodies in models/people/body.js. In meters, facing +z as GLB files do. Run with:
//!   cargo run --release --manifest-path rust/Cargo.toml --example clothes [another folder]
use serde_json::{Value, json};
use silisium::{
    figure::{Surface, blend, cut_out, finer, out_of, surface},
    people::{Body, Bone, Form, M3, ONE, Stand, Who, at, bend, cross},
};
use std::{
    borrow::Cow,
    collections::{HashMap, HashSet},
    f64::consts::PI,
    fs,
    path::{Path, PathBuf},
};

type V3 = [f64; 3];
/// how far out from the body, in the numbers of the model, where 1 is about 11 cm
const CLOTH: f64 = 0.05;
/// how thick the edges are
const EDGE: f64 = 0.03;
/// how far below the hips shirts go
const HEM: f64 = -0.04;

/// Where a point is on the body. `high` is 0 at the hips and 1 at the neck, `tilt` the same but lower in front, `x` how
/// far from the middle, `arm` 1 at the elbow and 2 at the wrist, `leg` 1 at the knee and 2 at the ankle
struct Spot {
    x: f64,
    high: f64,
    tilt: f64,
    arm: f64,
    leg: f64,
}
/// above 0 where the cloth is
type Where = Box<dyn Fn(&Spot) -> f64>;
/// a round neck that is `deep` in the middle, and holes for the arms that leave `strap` on the shoulders
fn tank(deep: f64, curve: f64, strap: f64) -> Where {
    Box::new(move |q| {
        let neck = (deep + curve * q.x.powi(2) - q.tilt) * 4.0;
        neck.min(strap + 9.0 * (0.74 - q.high).max(0.0).powf(1.5) - q.x).min(0.1 - q.arm).min((q.high - HEM) * 4.0)
    })
}
/// a shirt that ends at `from`
fn shirt(sleeve: f64, collar: f64, from: f64) -> Where {
    Box::new(move |q| {
        let neck = (collar + 0.12 * q.x.powi(2) - q.tilt) * 4.0;
        neck.min(sleeve - q.arm).min(if q.arm > 0.2 { 9.0 } else { (q.high - from) * 4.0 })
    })
}
fn legs(long: f64, waist: f64) -> Where {
    Box::new(move |q| (long - q.leg).min((waist - q.high) * 4.0).min(-0.1 - q.arm))
}
struct Garment {
    name: &'static str,
    /// the folder it is in
    to: &'static str,
    sex: &'static str,
    /// colors for the cloth, the edges and the waistband
    color: &'static str,
    edge: &'static str,
    band: Option<&'static str>,
    place: Where,
}
/// For a new one, add a line here. The app makes a garment as high as the part of the body it is for, so these are
/// just that high and keep their size. It sees from "top" in a name that it is not trousers
#[rustfmt::skip]
fn garments() -> Vec<Garment> {
    let new = |name, to, sex, color, edge, band, place| Garment { name, to, sex, color, edge, band, place };
    vec![
        new("singlet-top-herre", "undertoy", "m", "#efece4", "#d9d5ca", None, tank(0.8, 0.4, 1.25)),
        new("singlet-top-dame", "undertoy", "f", "#8fa3ad", "#aebbc3", None, tank(0.78, 0.7, 1.05)),
        new("t-troye-herre", "undertoy", "m", "#4a4d55", "#5c606a", None, shirt(0.55, 0.93, HEM)),
        new("ulltroye", "undertoy", "m", "#2b3550", "#3d4a6c", None, shirt(1.9, 1.0, HEM)),
        new("stillongs-herre", "undertoy", "m", "#2b3550", "#3d4a6c", Some("#e9e6df"), legs(1.96, 0.29)),
        new("stillongs-dame", "undertoy", "f", "#7c2f40", "#a04858", Some("#5c2230"), legs(1.91, 0.28)),
        new("shirt", "examples/clothes", "m", "#a02020", "#801818", None, shirt(1.9, 0.95, HEM)),
        new("crop-top", "examples/clothes", "f", "#c8a030", "#a08020", None, shirt(0.5, 0.93, 0.5)),
        new("trousers", "examples/clothes", "m", "#30486e", "#26395a", None, legs(1.96, 0.29)),
        new("shorts", "examples/clothes", "m", "#6b5a3a", "#5a4a30", None, legs(0.8, 0.2)),
    ]
}

/// Some triangles, with a place and a direction for each point
struct Cloth {
    t: Vec<u32>,
    p: Vec<f32>,
    n: Vec<f32>,
}
struct Dummy<'a> {
    s: Surface<'a>,
    spots: Vec<Spot>,
    bones: Vec<Bone>,
    u: f64,
}
fn add(a: V3, b: V3) -> V3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
fn times(a: V3, f: f64) -> V3 {
    a.map(|v| v * f)
}
fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn unit(a: V3) -> V3 {
    let l = dot(a, a).sqrt();
    times(a, 1.0 / if l > 0.0 { l } else { 1.0 })
}
/// Standing straight with the arms halfway down, like the body that the app saves
fn stand(d: &Body, f: &Form) -> Stand {
    let mut m: Vec<(M3, V3)> = Vec::new();
    for (k, q) in d.pieces.iter().zip(&f.at) {
        let down = |v: V3| add(v, times(f.at[0].c, -1.0));
        let Some(side) = ["arm", "fore", "hand"].iter().any(|n| k.starts_with(n)).then(|| if k.ends_with('l') { 1.0 } else { -1.0 }) else {
            m.push((ONE, down(q.c)));
            continue;
        };
        // the whole arm turns around the shoulder
        let (s, c) = (side * PI / 4.0).sin_cos();
        let from = f.at[d.piece(if side > 0.0 { "arm.l" } else { "arm.r" })].joint;
        let [x, y, z] = add(q.c, times(from, -1.0));
        m.push(([c, -s, 0.0, s, c, 0.0, 0.0, 0.0, 1.0], down(add(from, [c * x - s * y, s * x + c * y, z]))));
    }
    // the app saves four decimals
    let short = |v: f64| (v * 1e4 + 0.5).floor() / 1e4;
    Stand { m: m.into_iter().map(|(r, p)| (r.map(short), p.map(short))).collect(), f: 1.0 }
}
/// a grown-up body with smaller triangles, evened out so it looks like cloth
fn dummy<'a>(d: &'a Body, sex: &str) -> Dummy<'a> {
    let who = Who {
        age: 30.0,
        tall: 1.0,
        wide: 1.0,
        grip: 0.3,
        sex: sex.into(),
        hair: "short".into(),
        top: "none".into(),
        low: "none".into(),
        shoe: "none".into(),
        face: "none".into(),
    };
    let form = d.form(&who);
    let t = d.part("tights");
    let mut p = form.v[..d.n * 3].to_vec();
    blend(t, &mut p, 3, 2);
    let mut s = finer(&surface(d, t, Cow::Owned(p)));
    blend(&s.t, s.p.to_mut(), 3, 2);
    s.n = Cow::Owned(out_of(&s.t, &s.p));
    let [sh, e, wr, h, k, a, neck] =
        ["arm.l", "fore.l", "hand.l", "thigh.l", "shin.l", "foot.l", "neck"].map(|k| d.joint(&form.v, k));
    let spot = |i: usize| {
        let [x, y, z] = at(&s.p, i as u32);
        let p = [x.abs(), y, z];
        let above = |y: f64| (y - h[1]) / (neck[1] - h[1]);
        let (arm, on) = (s.arm[i] as f64, Body::between(p, e, wr));
        let arm = match arm < 0.2 {
            true => arm,
            false if on > 0.0 => 1.0 + on,
            false => Body::between(p, sh, e),
        };
        let leg = match s.arm[i] > 0.0 {
            true => -1.0,
            false if y > k[1] => (h[1] - y) / (h[1] - k[1]),
            false => 1.0 + (k[1] - y) / (k[1] - a[1]),
        };
        Spot { x: p[0], high: above(y), tilt: above(y - 0.25 * z), arm, leg }
    };
    let spots = (0..s.up.len()).map(spot).collect();
    Dummy { bones: form.bones(&stand(d, &form)), u: form.u, spots, s }
}
/// the cloth where place() is above 0, `far` outside the body
fn cut(d: &Dummy, place: impl Fn(&Spot) -> f64, far: f64) -> Cloth {
    let p = d.s.p.iter().zip(d.s.n.iter()).map(|(p, n)| (*p as f64 + *n as f64 * far) as f32).collect();
    let q = cut_out(&Surface { p, ..d.s.clone() }, |i| place(&d.spots[i]));
    let p = bend(&q.p, &q.w, &d.bones, false);
    Cloth { n: out_of(&q.t, &p), t: q.t, p }
}
/// a thin tube along every edge of the cloth s
fn edges(s: &Cloth, r: f64) -> Cloth {
    const N: usize = 6;
    let sides: Vec<(u32, u32)> =
        s.t.as_chunks::<3>().0.iter().flat_map(|q| [(q[0], q[1]), (q[1], q[2]), (q[2], q[0])]).collect();
    let known: HashSet<_> = sides.iter().copied().collect();
    let open: Vec<_> = sides.into_iter().filter(|(a, b)| !known.contains(&(*b, *a))).collect();
    let mut next: HashMap<u32, u32> = open.iter().copied().collect();
    let mut out = Cloth { t: Vec::new(), p: Vec::new(), n: Vec::new() };
    for (mut i, _) in open {
        let mut ring = Vec::new();
        while let Some(to) = next.remove(&i) {
            ring.push(i);
            i = to;
        }
        // points that nearly touch would twist the tube
        let all: Vec<V3> = ring.iter().map(|i| at(&s.p, *i)).collect();
        let apart = |i: &usize| {
            let d = |a: V3, b: V3| add(a, times(b, -1.0));
            *i == 0 || dot(d(all[*i], all[*i - 1]), d(all[*i], all[*i - 1])).sqrt() > 0.0005
        };
        let line: Vec<V3> = (0..all.len()).filter(apart).map(|i| all[i]).collect();
        let m = line.len();
        if m < 8 {
            continue;
        }
        let from = out.p.len() / 3;
        for (i, p) in line.iter().enumerate() {
            let d = unit(add(line[(i + 1) % m], times(line[(i + m - 1) % m], -1.0)));
            let o = at(&s.n, ring[i * ring.len() / m]);
            let u = unit(add(o, times(d, -dot(o, d))));
            let w = cross(d, u);
            for k in 0..N {
                let (sin, cos) = (k as f64 / N as f64 * 2.0 * PI).sin_cos();
                let e = add(times(u, cos), times(w, sin));
                out.n.extend(e.map(|v| v as f32));
                out.p.extend(add(*p, times(e, r)).map(|v| v as f32));
                let (x, y, k1) = (from + i * N, from + (i + 1) % m * N, (k + 1) % N);
                out.t.extend([x + k, y + k, y + k1, x + k, y + k1, x + k1].map(|v| v as u32));
            }
        }
    }
    out
}
fn linear(hex: &str) -> Vec<f64> {
    let c = [1, 3, 5].map(|i| (u8::from_str_radix(&hex[i..i + 2], 16).unwrap() as f64 / 255.0).powf(2.2));
    c.iter().map(|v| (v * 1e4).round() / 1e4).chain([1.0]).collect()
}
fn save(file: &Path, parts: &[(&str, &str, f64, Cloth)]) {
    let (mut views, mut accessors, mut bin) = (Vec::new(), Vec::new(), Vec::new());
    let mut put = |bytes: Vec<u8>, kind: &str, n: usize, more: Value| {
        let whole = kind == "SCALAR";
        views.push(json!({ "buffer": 0, "byteOffset": bin.len(), "byteLength": bytes.len(), "target": if whole { 34963 } else { 34962 } }));
        let mut a = json!({ "bufferView": views.len() - 1, "componentType": if whole { 5125 } else { 5126 }, "count": n, "type": kind });
        a.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        accessors.push(a);
        bin.extend(bytes);
        accessors.len() - 1
    };
    let (mut nodes, mut meshes, mut materials) = (Vec::new(), Vec::new(), Vec::new());
    for (i, (name, color, rough, q)) in parts.iter().enumerate() {
        let edge = |f: fn(f32, f32) -> f32| [0, 1, 2].map(|k| q.p.iter().skip(k).step_by(3).copied().reduce(f).unwrap());
        let bytes = |a: &[f32]| a.iter().flat_map(|v| v.to_le_bytes()).collect();
        let n = q.p.len() / 3;
        let p = put(bytes(&q.p), "VEC3", n, json!({ "min": edge(f32::min), "max": edge(f32::max) }));
        let normal = put(bytes(&q.n), "VEC3", n, json!({}));
        let t = put(q.t.iter().flat_map(|v| v.to_le_bytes()).collect(), "SCALAR", q.t.len(), json!({}));
        nodes.push(json!({ "name": name, "mesh": i }));
        materials.push(json!({ "name": name, "doubleSided": true, "pbrMetallicRoughness": {
            "baseColorFactor": linear(color), "roughnessFactor": rough, "metallicFactor": 0 } }));
        meshes.push(json!({ "name": name, "primitives": [
            { "attributes": { "POSITION": p, "NORMAL": normal }, "indices": t, "material": i }] }));
    }
    let mut json = json!({
        "asset": { "version": "2.0", "generator": "Silisium 3D" }, "scene": 0,
        "scenes": [{ "nodes": (0..parts.len()).collect::<Vec<_>>() }],
        "nodes": nodes, "meshes": meshes, "materials": materials, "accessors": accessors, "bufferViews": views,
        "buffers": [{ "byteLength": bin.len() }],
    })
    .to_string()
    .into_bytes();
    json.resize(json.len().next_multiple_of(4), b' ');
    let mut out = Vec::new();
    for v in [0x46546c67, 2, 28 + json.len() + bin.len(), json.len(), 0x4e4f534a] {
        out.extend((v as u32).to_le_bytes());
    }
    out.extend(json);
    out.extend((bin.len() as u32).to_le_bytes());
    out.extend(0x004e4942u32.to_le_bytes());
    out.extend(bin);
    fs::write(file, out).unwrap();
}
fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let js = fs::read_to_string(root.join("models/people/body.js")).unwrap();
    let body = Body::read(js.split_once("BODY = ").unwrap().1.trim_end().trim_end_matches(';')).unwrap();
    let dummies = HashMap::from(["m", "f"].map(|sex| (sex, dummy(&body, sex))));
    for g in garments() {
        let d = &dummies[g.sex];
        let cloth = cut(d, &g.place, CLOTH);
        let hem = edges(&cloth, EDGE * d.u);
        let mut parts = vec![("Stoff", g.color, 0.85, cloth), ("Kanter", g.edge, 0.75, hem)];
        if let Some(color) = g.band {
            let from = if g.name.ends_with("dame") { 0.2 } else { 0.21 };
            parts.push(("Strikk i livet", color, 0.7, cut(d, |q| (g.place)(q).min((q.high - from) * 4.0), CLOTH + 0.025)));
        }
        // turned to face +z, with the lowest point at 0
        let low = parts.iter().flat_map(|q| q.3.p.iter().skip(1).step_by(3)).copied().fold(f32::INFINITY, f32::min);
        for (.., q) in &mut parts {
            q.p.iter_mut().enumerate().for_each(|(i, v)| *v = if i % 3 == 1 { *v - low } else { -*v });
            q.n.iter_mut().enumerate().for_each(|(i, v)| *v = if i % 3 == 1 { *v } else { -*v });
        }
        let to = std::env::args().nth(1).map_or_else(|| root.join(g.to), PathBuf::from);
        fs::create_dir_all(&to).unwrap();
        save(&to.join(format!("{}.glb", g.name)), &parts);
        println!("{} {} triangles", g.name, parts.iter().map(|q| q.3.t.len() / 3).sum::<usize>());
    }
}
