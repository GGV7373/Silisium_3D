//! Writing shapes as GLB and OBJ files for other programs, see saveModel() in js/shapes/glb.js.
//!
//! In those files z points toward the viewer, and here it points away. So z is turned over, and the corners of each face
//! come in the opposite order.
use crate::{
    PI, V3, build, cl, cut,
    edit::Place,
    faces::{self, Faces},
    glb::to_lin,
    len, scale, sub,
    tools::tidy,
};
use serde_json::{Map, Value, json};
use std::{collections::HashMap, fmt::Write};

/// A name, and the material as saveModel() tells it
pub struct Part {
    pub name: String,
    pub look: Value,
}
/// A corner in a GLB file: its place in the world, which way it faces, and its place in the picture
type Corner = (V3, [f32; 3], [f32; 2]);
#[derive(Default)]
pub struct Save {
    /// the corners, and three of them for each triangle
    solid: Vec<(Part, Vec<Corner>, Vec<u32>)>,
    /// faces in the world, and which way each of their corners looks
    faced: Vec<(Part, Faces, Vec<Vec<[f32; 3]>>)>,
}
/// Which way the corners of some triangles look, where small angles are smooth, as in the picture. `q` has the faces they
/// are from, if some edges are chosen to be sharp or soft
fn ways(v: &[V3], q: Option<&Faces>) -> Option<Vec<[f32; 3]>> {
    let (i, dim, ..) = build::pack(v.as_flattened(), &[])?;
    let n = build::build(&i, 1.0, dim).n;
    let flat = v.as_chunks::<3>().0.iter().flat_map(|t| [faces::way(t); 3]);
    let one = |(n, flat): (&[i16; 3], V3)| {
        let n = n.map(f64::from);
        // other programs want exactly 1, also for a triangle without a size
        let n = [n, flat, [0.0, 1.0, 0.0]].into_iter().find(|n| len(*n) > 0.0).unwrap();
        scale(n, 1.0 / len(n)).map(|v| v as f32)
    };
    let mut out: Vec<[f32; 3]> = n.as_chunks::<3>().0.iter().zip(flat).map(one).collect();
    for (n, to) in out.iter_mut().zip(q.map(faces::facing).unwrap_or_default()) {
        if let Some(to) = to {
            *n = to.map(|v| v as f32);
        }
    }
    Some(out)
}
/// The places in the picture for a triangle, as image() in surface.rs puts it on a shape of this kind
fn picture(kind: &str, t: &[V3; 3], k: f64) -> [[f64; 2]; 3] {
    let q = cut::cross(sub(t[1], t[0]), sub(t[2], t[0]));
    let [x, y, z] = q.map(f64::abs);
    let ball = matches!(kind, "sphere" | "torus");
    let side = matches!(kind, "cyl" | "cone") && y < 0.9 * len(q);
    let mut at = t.map(|[lx, ly, lz]| {
        if ball {
            let l = len([lx, ly, lz]);
            [(-lx).atan2(lz) / PI + 0.5, cl(ly / if l > 0.0 { l } else { 1.0 }, -1.0, 1.0).acos() / PI]
        } else if side {
            [-lx.atan2(-lz) / PI + 0.5, 0.5 - ly / 2.0]
        } else if y > x && y > z {
            [lx / 2.0 + 0.5, 0.5 - lz / 2.0]
        } else if x > z {
            [lz * q[0].signum() / 2.0 + 0.5, 0.5 - ly / 2.0]
        } else {
            [-lx * q[2].signum() / 2.0 + 0.5, 0.5 - ly / 2.0]
        }
    });
    if ball || side {
        // a triangle over the seam goes on instead of all the way back, and a tip is between the two others
        let tip = t.map(|p| p[0].hypot(p[2]) < 1e-6);
        if let Some(from) = (0..3).find(|i| !tip[*i]) {
            let u = at[from][0];
            for p in &mut at {
                p[0] -= ((p[0] - u) / 2.0).round() * 2.0;
            }
            for i in (0..3).filter(|i| tip[*i]) {
                let on: Vec<f64> = (0..3).filter(|j| !tip[*j]).map(|j| at[j][0]).collect();
                at[i][0] = on.iter().sum::<f64>() / on.len() as f64;
            }
        }
    }
    at.map(|p| p.map(|v| (v - 0.5) * k + 0.5))
}
fn in_world(q: &Faces, at: &Place) -> Faces {
    let mut q = q.clone();
    q.p.iter_mut().for_each(|p| *p = at.world(*p));
    q
}
impl Save {
    /// Adds the triangles `p` of a shape at all these places. They must have a size. With `own` only those with that
    /// surface, but the light is as in the whole shape
    pub fn add(&mut self, part: Part, p: &[V3], uv: &[f32], q: Option<&Faces>, at: &[Place], own: Option<usize>) -> Option<()> {
        let kind = part.look["around"].as_str();
        let k = part.look["k"].as_f64().unwrap_or(1.0);
        let uv: Vec<[f64; 2]> = match kind {
            Some(kind) => p.as_chunks::<3>().0.iter().flat_map(|t| picture(kind, t, k)).collect(),
            None => uv.as_chunks::<2>().0.iter().map(|q| q.map(f64::from)).collect(),
        };
        let owners = q.map(Faces::owners).unwrap_or_default();
        let (mut corners, mut ids) = (Vec::new(), Vec::new());
        for at in at {
            let v: Vec<V3> = p.iter().map(|p| at.world(*p)).collect();
            let n = ways(&v, q.map(|q| in_world(q, at)).as_ref())?;
            let mut known = HashMap::new();
            for t in (0..v.len() / 3).filter(|t| own.is_none_or(|m| owners.get(*t) == Some(&(m as u8)))) {
                for i in [0, 2, 1].map(|k| t * 3 + k) {
                    let c = (v[i], n[i], uv.get(i).map_or([0.0; 2], |q| q.map(|v| v as f32)));
                    let key = (c.0.map(|v| (v as f32).to_bits()), c.1.map(f32::to_bits), c.2.map(f32::to_bits));
                    ids.push(*known.entry(key).or_insert_with(|| {
                        corners.push(c);
                        corners.len() as u32 - 1
                    }));
                }
            }
        }
        if !ids.is_empty() {
            self.solid.push((part, corners, ids));
        }
        Some(())
    }
    /// Adds a shape as faces at all these places
    pub fn add_faces(&mut self, part: Part, q: &Faces, at: &[Place], own: Option<usize>) -> Option<()> {
        let mut out = Faces::default();
        let mut looks = Vec::new();
        let mine = |f: &faces::Face| own.is_none_or(|m| f.m as usize == m);
        for at in at {
            let first = out.p.len();
            let p: Vec<V3> = q.p.iter().map(|p| at.world(*p)).collect();
            let here: Vec<Vec<V3>> = q.f.iter().map(|f| f.iter().map(|c| p[c.0]).collect()).collect();
            let cut: Vec<_> = here.iter().map(|f| faces::divide(f)).collect();
            let v: Vec<V3> = here.iter().zip(&cut).flat_map(|(f, t)| t.iter().flatten().map(|k| f[*k])).collect();
            let n = ways(&v, Some(&in_world(q, at)))?;
            let mut n = n.iter();
            for ((f, t), face) in here.iter().zip(&cut).zip(&q.f) {
                let mut look = vec![[0.0, 1.0, 0.0]; f.len()];
                for k in t.iter().flatten() {
                    look[*k] = *n.next().unwrap();
                }
                if mine(face) {
                    looks.push(look);
                }
            }
            out.p.extend(p);
            out.f.extend(q.f.iter().filter(|f| mine(f)).map(|f| f.iter().map(|c| (c.0 + first, c.1)).collect()));
        }
        tidy(&mut out);
        if !out.f.is_empty() {
            self.faced.push((part, out, looks));
        }
        Some(())
    }
    /// What stands in the middle of the floor in the file: the middle of the underside of everything
    fn floor<'a>(all: impl Iterator<Item = &'a V3>) -> V3 {
        let [lo, hi] = crate::bounds(all);
        [(lo[0] + hi[0]) / 2.0, lo[1], (lo[2] + hi[2]) / 2.0]
    }
    /// The GLB file. `pictures` has the kind and the bytes of each one
    pub fn glb(&self, name: &str, pictures: &[(String, Vec<u8>)]) -> Vec<u8> {
        let floor = Save::floor(self.solid.iter().flat_map(|s| s.1.iter().map(|c| &c.0)));
        let mut bin: Vec<u8> = Vec::new();
        let (mut views, mut accessors, mut meshes) = (Vec::new(), Vec::new(), Vec::new());
        let mut nodes = vec![json!({ "name": name, "children": (1..=self.solid.len()).collect::<Vec<_>>() })];
        let mut materials: Vec<Value> = Vec::new();
        let mut view = |bytes: Vec<u8>, target: Option<u32>| {
            let mut v = json!({ "buffer": 0, "byteOffset": bin.len(), "byteLength": bytes.len() });
            if let Some(t) = target {
                v["target"] = t.into();
            }
            bin.extend(bytes);
            // everything starts at a whole 4 bytes
            bin.resize(bin.len().next_multiple_of(4), 0);
            views.push(v);
            views.len() - 1
        };
        for (part, corners, ids) in &self.solid {
            // each shape turns around its own middle in the other program
            let [lo, hi] = crate::bounds(corners.iter().map(|c| &c.0));
            let mid = [0, 1, 2].map(|k| (lo[k] + hi[k]) / 2.0);
            let back = |[x, y, z]: [f32; 3]| [x, y, -z];
            let p: Vec<[f32; 3]> = corners.iter().map(|c| back(sub(c.0, mid).map(|v| v as f32))).collect();
            let [least, most] = [f32::min, f32::max].map(|f| p.iter().copied().reduce(|a, b| [0, 1, 2].map(|k| f(a[k], b[k]))).unwrap());
            let bytes = |v: &[f32]| v.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>();
            let n: Vec<[f32; 3]> = corners.iter().map(|c| back(c.1)).collect();
            let mut list = |bytes, target, more: Value| {
                let mut a = more;
                a["bufferView"] = view(bytes, Some(target)).into();
                accessors.push(a);
                accessors.len() - 1
            };
            let many = corners.len();
            let mut on = Map::new();
            let place = json!({ "componentType": 5126, "count": many, "type": "VEC3", "min": least, "max": most });
            on.insert("POSITION".into(), list(bytes(p.as_flattened()), 34962, place).into());
            on.insert("NORMAL".into(), list(bytes(n.as_flattened()), 34962, json!({ "componentType": 5126, "count": many, "type": "VEC3" })).into());
            if part.look["pic"].is_u64() {
                let uv: Vec<[f32; 2]> = corners.iter().map(|c| c.2).collect();
                on.insert("TEXCOORD_0".into(), list(bytes(uv.as_flattened()), 34962, json!({ "componentType": 5126, "count": many, "type": "VEC2" })).into());
            }
            let ids = list(ids.iter().flat_map(|i| i.to_le_bytes()).collect(), 34963, json!({ "componentType": 5125, "count": ids.len(), "type": "SCALAR" }));
            let m = material(&part.look);
            let m = materials.iter().position(|q| *q == m).unwrap_or_else(|| {
                materials.push(m);
                materials.len() - 1
            });
            nodes.push(json!({ "name": part.name, "mesh": meshes.len(), "translation": [mid[0] - floor[0], mid[1] - floor[1], floor[2] - mid[2]] }));
            meshes.push(json!({ "name": part.name, "primitives": [{ "attributes": on, "indices": ids, "material": m }] }));
        }
        let images: Vec<Value> = pictures.iter().map(|(kind, b)| json!({ "mimeType": kind, "bufferView": view(b.clone(), None) })).collect();
        let mut j = json!({
            "asset": { "version": "2.0", "generator": "Silisium 3D" },
            "scene": 0,
            "scenes": [{ "nodes": [0] }],
            "nodes": nodes,
            "meshes": meshes,
            "materials": materials,
            "accessors": accessors,
            "bufferViews": views,
            "buffers": [{ "byteLength": bin.len() }],
        });
        if !images.is_empty() {
            j["textures"] = (0..images.len()).map(|i| json!({ "source": i, "sampler": 0 })).collect();
            j["samplers"] = json!([{ "magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497 }]);
            j["images"] = images.into();
        }
        let used: std::collections::BTreeSet<&String> = materials.iter().filter_map(|m| m["extensions"].as_object()).flat_map(|e| e.keys()).collect();
        if !used.is_empty() {
            j["extensionsUsed"] = json!(used);
        }
        let mut text = j.to_string().into_bytes();
        text.resize(text.len().next_multiple_of(4), b' ');
        let whole = |n: usize| (n as u32).to_le_bytes();
        let mut out = b"glTF".to_vec();
        out.extend([whole(2), whole(28 + text.len() + bin.len()), whole(text.len())].as_flattened());
        out.extend(b"JSON");
        out.extend(text);
        out.extend(whole(bin.len()));
        out.extend(b"BIN\0");
        out.extend(bin);
        out
    }
    /// The OBJ file, with the color of each shape on its points
    pub fn obj(&self) -> String {
        let floor = Save::floor(self.faced.iter().flat_map(|s| &s.1.p));
        let mut out = String::from("# Silisium 3D\n");
        // these start at 1, and go on from one shape to the next
        let (mut points, mut ways) = (1, 1);
        for (part, q, looks) in &self.faced {
            let c = color(&part.look["a"]).map(|v| (v * 1e4).round() / 1e4);
            writeln!(out, "o {}", part.name.replace(char::is_control, " ")).unwrap();
            for p in &q.p {
                let [x, y, z] = sub(*p, floor).map(|v| v as f32);
                writeln!(out, "v {x} {y} {} {} {} {}", -z, c[0], c[1], c[2]).unwrap();
            }
            let mut known: HashMap<[i32; 3], usize> = HashMap::new();
            let mut lines = String::new();
            for (f, look) in q.f.iter().zip(looks) {
                lines.push('f');
                // corner 0 stays first, and the others come the other way around
                for k in (0..f.len()).map(|k| (f.len() - k) % f.len()) {
                    let [x, y, z] = look[k].map(|v| (v * 1e4).round() as i32);
                    let next = ways + known.len();
                    let n = *known.entry([x, y, -z]).or_insert_with(|| {
                        let [x, y, z] = [x, y, -z].map(|v| v as f64 / 1e4);
                        writeln!(out, "vn {x} {y} {z}").unwrap();
                        next
                    });
                    write!(lines, " {}//{n}", points + f[k].0).unwrap();
                }
                lines.push('\n');
            }
            out.push_str(&lines);
            points += q.p.len();
            ways += known.len();
        }
        out
    }
}
/// A color such as #ff8800, from 0 to 1
fn color(v: &Value) -> V3 {
    let n = v.as_str().and_then(|t| u32::from_str_radix(t.trim_start_matches('#'), 16).ok()).unwrap_or(0xcccccc);
    [16, 8, 0].map(|k| (n >> k & 255) as f64 / 255.0)
}
/// A surface as glTF has it, the opposite of look() in glb.rs
fn material(q: &Value) -> Value {
    let n = |k: &str| q[k].as_f64().unwrap_or(0.0);
    let base = color(&q["a"]).map(to_lin);
    let pic = q["pic"].as_u64();
    // what reflects a lot is smooth, also if it has little gloss
    let smooth = cl(n("gloss").max(n("refl") / 0.85), 0.0, 1.0);
    let metal = if smooth > 0.0 { cl((n("refl") / smooth - 0.05) / 0.8, 0.0, 1.0) } else { 0.0 };
    // the color of an image does not change with the color of the shape
    let tint = if q["around"].is_string() { [1.0; 3] } else { base };
    let mut m = json!({
        "pbrMetallicRoughness": { "baseColorFactor": [tint[0], tint[1], tint[2], 1.0], "metallicFactor": metal, "roughnessFactor": 1.0 - smooth },
        "doubleSided": true,
    });
    if let Some(i) = pic {
        m["pbrMetallicRoughness"]["baseColorTexture"] = json!({ "index": i });
    }
    if q["holes"] == true {
        m["alphaMode"] = "MASK".into();
        m["alphaCutoff"] = 0.5.into();
    }
    let most = tint.into_iter().fold(0.0, f64::max);
    if n("glow") > 0.0 && most > 0.0 {
        m["emissiveFactor"] = json!(tint.map(|v| cl(v / most * to_lin(n("glow")), 0.0, 1.0)));
        if let Some(i) = pic {
            m["emissiveTexture"] = json!({ "index": i });
        }
    }
    if n("glass") > 0.0 {
        m["extensions"] = json!({ "KHR_materials_transmission": { "transmissionFactor": cl(n("glass"), 0.0, 1.0) }, "KHR_materials_ior": { "ior": n("bend").max(1.0) } });
    }
    m
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{dot, glb::Glb, tris};

    fn place(p: V3, s: V3) -> Place {
        let mut a = p.to_vec();
        a.extend(crate::rot_of(30.0, 20.0, 10.0));
        a.extend(s);
        Place::read(&a)
    }
    fn part(name: &str, look: Value) -> Part {
        Part { name: name.into(), look }
    }
    fn of(kind: &str) -> Vec<V3> {
        crate::shapes::facing_out(kind)
    }
    fn volume(p: &[V3]) -> f64 {
        p.as_chunks::<3>().0.iter().map(|t| dot(t[0], cut::cross(t[1], t[2])) / 6.0).sum()
    }
    #[test]
    fn a_glb_file_comes_back() {
        let mut s = Save::default();
        let red = json!({ "a": "#ff0000", "refl": 0.37, "glass": 0.5, "gloss": 0.8, "glow": 0.0, "bend": 1.5 });
        let at = [place([5.0, 3.0, -2.0], [2.0, 1.0, 3.0]), place([9.0, 3.0, -2.0], [0.5; 3])];
        s.add(part("box \"1\"", red.clone()), &of("box"), &[], None, &at, None).unwrap();
        s.add(part("ball", json!({ "a": "#00ff00", "gloss": 0.5, "glow": 1.0 })), &of("sphere"), &[], None, &at[..1], None).unwrap();
        let b = s.glb("two", &[]);
        assert_eq!(b.len() % 4, 0);
        assert_eq!(u32::from_le_bytes(b[8..12].try_into().unwrap()) as usize, b.len());
        let t = Glb::open(b).unwrap().triangles(None, 99999).unwrap();
        assert_eq!(t.on.len(), 24 + of("sphere").len() / 3);
        // the same way around as before, and standing in the middle of the floor
        assert!((volume(&t.pos[..36]) - 48.0).abs() < 1e-3 && (volume(&t.pos[36..72]) - 1.0).abs() < 1e-3, "{}", volume(&t.pos[..36]));
        let [lo, hi] = crate::bounds(t.pos.iter());
        assert!(lo[1].abs() < 1e-5 && (lo[0] + hi[0]).abs() < 1e-5 && (lo[2] + hi[2]).abs() < 1e-5, "{lo:?} {hi:?}");
        let was: Vec<V3> = of("box").iter().map(|p| at[0].world(*p)).collect();
        let size = |p: &[V3]| len(sub(p[1], p[0])) + len(sub(p[2], p[0]));
        assert!((size(&t.pos) - size(&[was[0], was[2], was[1]])).abs() < 1e-5);
        for (got, want) in t.looks[0].0.iter().zip([1.0, 0.0, 0.0, 0.37, 0.5, 0.8, 0.0]) {
            assert!((got - want).abs() < 1e-6, "{:?}", t.looks[0]);
        }
        let glow = t.looks[1].0;
        assert!((glow[1] - 1.0).abs() < 1e-6 && glow[0] < 1e-6 && (glow[6] - 1.0).abs() < 1e-6, "{glow:?}");
        // the corners of a box are sharp, and a ball is smooth
        assert_eq!(s.solid[0].1.len(), 48);
        assert!(s.solid[1].1.len() < of("sphere").len() / 3, "{}", s.solid[1].1.len());
        // the same box with soft edges has one corner for each point
        let mut q = faces::faces(&of("box").iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>());
        q.e = (0..8).flat_map(|a| (a + 1..8).map(move |b| ([a, b], false))).collect();
        let p = faces::triangles(&q)[0].clone();
        s.add(part("soft", red.clone()), p.as_chunks().0, &[], Some(&q), &at[..1], None).unwrap();
        assert_eq!(s.solid[2].1.len(), 8);
        // numbers that are not finite are not a model
        assert!(s.add(part("x", red), &[[f64::NAN; 3]; 3], &[], None, &at, None).is_none());
    }
    #[test]
    fn an_obj_file_keeps_its_faces() {
        let box_ = |kind: &str| faces::faces(&of(kind).iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>());
        let mut s = Save::default();
        let at = [place([5.0, 3.0, -2.0], [2.0, 1.0, 3.0])];
        s.add_faces(part("a\nb", json!({ "a": "#ff8000" })), &box_("box"), &at, None).unwrap();
        s.add_faces(part("lid", json!({ "a": "#0000ff" })), &box_("cyl"), &at, None).unwrap();
        let text = s.obj();
        let count = |k: &str| text.lines().filter(|l| l.starts_with(k)).count();
        assert_eq!((count("v "), count("f "), count("o ")), (8 + 128, 6 + 66, 2));
        assert!(text.contains("o a b\n") && !text.contains("NaN"));
        assert_eq!(text.lines().filter(|l| l.starts_with("f ") && l.split(' ').count() == 5).count(), 6 + 64, "the squares are not kept");
        let (t, plain) = tris::obj(&text, &HashMap::new(), 99999).unwrap();
        assert!(!plain && (volume(&t.pos[..36]) - 48.0).abs() < 1e-3, "{}", volume(&t.pos[..36]));
        assert!((t.looks[0].0[1] - 128.0 / 255.0).abs() < 1e-4 && t.looks[1].0[2] == 1.0);
        // each face looks the way its corners say
        let n: Vec<V3> = text.lines().filter_map(|l| l.strip_prefix("vn ")).map(|l| crate::V3::try_from(l.split(' ').map(|v| v.parse().unwrap()).collect::<Vec<f64>>()).unwrap()).collect();
        let v: Vec<V3> = text.lines().filter_map(|l| l.strip_prefix("v ")).map(|l| crate::V3::try_from(l.split(' ').take(3).map(|v| v.parse().unwrap()).collect::<Vec<f64>>()).unwrap()).collect();
        for l in text.lines().filter_map(|l| l.strip_prefix("f ")) {
            let c: Vec<(usize, usize)> = l.split(' ').map(|c| c.split_once("//").map(|(a, b)| (a.parse().unwrap(), b.parse().unwrap())).unwrap()).collect();
            let way = faces::way(&c.iter().map(|c| v[c.0 - 1]).collect::<Vec<_>>());
            assert!(c.iter().all(|c| dot(n[c.1 - 1], way) > 0.9), "{l}");
        }
    }
    #[test]
    fn a_picture_goes_around() {
        // the front of a box shows all of it, the right way up
        let t = of("box");
        let front: Vec<_> = t.as_chunks::<3>().0.iter().filter(|t| t.iter().all(|p| p[2] == -1.0)).collect();
        for t in &front {
            for (p, [u, v]) in t.iter().zip(picture("box", t, 1.0)) {
                assert_eq!([u, v], [p[0] / 2.0 + 0.5, 0.5 - p[1] / 2.0]);
            }
        }
        assert_eq!(front.len(), 2);
        // no triangle goes back over the whole picture
        for kind in ["sphere", "cyl", "cone", "torus"] {
            for t in of(kind).as_chunks::<3>().0 {
                let q = cut::cross(sub(t[1], t[0]), sub(t[2], t[0]));
                let u = picture(kind, t, 1.0).map(|p| p[0]);
                let wide = u.iter().fold(f64::MIN, |a, b| a.max(*b)) - u.iter().fold(f64::MAX, |a, b| a.min(*b));
                assert!(q[1].abs() > 0.9 * len(q) || wide < 0.5, "{kind}: {u:?}");
            }
        }
    }
    #[test]
    fn surfaces_are_parts() {
        let p = of("box");
        let mut q = faces::faces(&p.iter().flat_map(|q| [q[0], q[1], q[2], 0.0, 0.0]).collect::<Vec<f64>>());
        q.f[2].m = 1;
        let v = faces::triangles(&q)[0].clone();
        let at = [place([0.0; 3], [1.0; 3])];
        let mut s = Save::default();
        for (m, c) in [(0, "#ff0000"), (1, "#0000ff")] {
            s.add(part("box", json!({ "a": c })), v.as_chunks().0, &[], Some(&q), &at, Some(m)).unwrap();
            s.add_faces(part("box", json!({ "a": c })), &q, &at, Some(m)).unwrap();
        }
        assert_eq!(s.solid.iter().map(|p| p.2.len() / 3).collect::<Vec<_>>(), [10, 2]);
        assert_eq!(s.faced.iter().map(|p| (p.1.p.len(), p.1.f.len(), p.2.len())).collect::<Vec<_>>(), [(8, 5, 5), (4, 1, 1)]);
        // and the numbers are kept in the list
        let again = Faces::read(&q.pack(false)).unwrap().0;
        assert!(again.f == q.f);
        let mut bad = q.pack(false);
        *bad.last_mut().unwrap() = 256;
        assert!(Faces::read(&bad).is_none() && Faces::read(&bad[..bad.len() - 1]).is_none());
    }
}
