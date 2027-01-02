//! GLB models: their triangles in any pose, with one look each. See js/shapes/glb.js
//!
//! shortcut: only the color and glow textures are drawn, and shine is one value for each part, until the ray tracer
//! can read more textures. Textures that should not repeat, or are turned, do not follow that.
use crate::{
    cl,
    tris::{Pixels, Surface, Tris, has_holes, too_many},
};
use serde_json::Value;
use std::{
    collections::{HashMap, HashSet},
    rc::Rc,
};

const DAMAGED: &str = "The GLB file is damaged or not complete.";
type Res<T> = Result<T, String>;
type Numbers = Rc<Vec<f64>>;
/// column by column, like in the file
type M4 = [f64; 16];
const ONE: M4 = [1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1., 0., 0., 0., 0., 1.];

/// something that must be there
fn must<T>(v: Option<T>) -> Res<T> {
    v.ok_or_else(|| DAMAGED.into())
}
/// what may be there, where null is nothing
fn get<'a>(v: &'a Value, k: &str) -> Option<&'a Value> {
    v.get(k).filter(|v| !v.is_null())
}
fn num(v: &Value, k: &str) -> Option<f64> {
    get(v, k)?.as_f64()
}
fn index(v: &Value, k: &str) -> Option<usize> {
    whole(get(v, k)?)
}
// some programs write 3.0
fn whole(v: &Value) -> Option<usize> {
    v.as_f64().filter(|v| *v >= 0.0 && v.fract() == 0.0).map(|v| v as usize)
}
fn list<'a>(v: &'a Value, k: &str) -> &'a [Value] {
    get(v, k).and_then(Value::as_array).map_or(&[], Vec::as_slice)
}
fn numbers(v: &Value, k: &str) -> Option<Vec<f64>> {
    Some(get(v, k)?.as_array()?.iter().map(|v| v.as_f64().unwrap_or(f64::NAN)).collect())
}
fn or<const N: usize>(v: Option<Vec<f64>>, d: [f64; N]) -> [f64; N] {
    v.map_or(d, |v| std::array::from_fn(|i| nth(&v, i)))
}
fn nth(v: &[f64], i: usize) -> f64 {
    v.get(i).copied().unwrap_or(f64::NAN)
}
fn inside<'a>(v: &'a Value, path: &[&str]) -> Option<&'a Value> {
    path.iter().try_fold(v, |v, k| get(v, k))
}

fn times(a: &M4, b: &M4) -> M4 {
    std::array::from_fn(|i| (0..4).map(|k| a[k * 4 + i % 4] * b[(i >> 2) * 4 + k]).sum())
}
pub fn to_lin(c: f64) -> f64 {
    if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) }
}
pub fn to_srgb(c: f64) -> f64 {
    if c <= 0.0031308 { c * 12.92 } else { 1.055 * c.min(1.0).powf(1.0 / 2.4) - 0.055 }
}
fn most(v: [f64; 3]) -> f64 {
    v[0].max(v[1]).max(v[2])
}

/// A texture on the model. With a limit, pixels less solid than that are holes
#[derive(PartialEq)]
pub struct Skin {
    pub tex: usize,
    pub limit: Option<f64>,
}
struct Picture {
    px: Rc<Pixels>,
    holes: bool,
}
pub struct Glb {
    j: Value,
    /// the whole file, and where its numbers are
    file: Vec<u8>,
    bin: Option<[usize; 2]>,
    kept: HashMap<usize, Numbers>,
    pictures: HashMap<usize, Picture>,
    pub skins: Vec<Skin>,
}
pub struct Animation {
    pub at: usize,
    pub name: String,
    pub from: f64,
    pub to: f64,
}
/// A picture that is needed: the texture it is for, where it is in the file if it is there, and its kind or its address
pub struct Needed {
    pub tex: usize,
    pub at: Option<[usize; 2]>,
    pub text: String,
}
/// What an animation changes: `node`, one of MOVES, and the sampler
type Channel = (usize, &'static str, Value);
const MOVES: [&str; 4] = ["translation", "rotation", "scale", "weights"];
type Pose = HashMap<(usize, &'static str), Vec<f64>>;

impl Glb {
    pub fn open(file: Vec<u8>) -> Res<Glb> {
        let u32_at = |p: usize| u32::from_le_bytes(file[p..p + 4].try_into().unwrap()) as usize;
        if file.len() < 20 || u32_at(0) != 0x46546c67 {
            return Err("That is not a GLB file.".into());
        }
        if u32_at(4) != 2 {
            return Err("This GLB is an old version. Export it as glTF 2.0.".into());
        }
        let (mut j, mut bin) = (None, None);
        let mut p = 12;
        while p + 8 <= file.len() {
            let (n, kind) = (u32_at(p), u32_at(p + 4));
            let at = [p + 8, p.saturating_add(8 + n)];
            if kind == 0x4e4f534a && j.is_none() {
                let text = String::from_utf8_lossy(must(file.get(at[0]..at[1]))?);
                j = Some(must(serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')).ok())?);
            } else if kind == 0x004e4942 && bin.is_none() {
                must(file.get(at[0]..at[1]))?;
                bin = Some(at);
            }
            p = at[1];
        }
        let j = must(j)?;
        let packed = |e: &Value| {
            let e = e.as_str().unwrap_or("").to_lowercase();
            e.contains("draco") || e.contains("meshopt")
        };
        if list(&j, "extensionsRequired").iter().any(packed) {
            return Err("This GLB is compressed. Export it without compression.".into());
        }
        Ok(Glb { j, file, bin, kept: HashMap::new(), pictures: HashMap::new(), skins: Vec::new() })
    }
    /// `count` times n numbers from one place in the file
    fn read(&self, view: usize, offset: usize, kind: usize, count: usize, n: usize, normalized: bool) -> Res<Vec<f64>> {
        let (size, max) = must(match kind {
            5120 => Some((1, 127.0)),
            5121 => Some((1, 255.0)),
            5122 => Some((2, 32767.0)),
            5123 => Some((2, 65535.0)),
            5125 => Some((4, 4294967295.0)),
            5126 => Some((4, 1.0)),
            _ => None,
        })?;
        let v = must(list(&self.j, "bufferViews").get(view))?;
        let buffer = must(index(v, "buffer").and_then(|i| list(&self.j, "buffers").get(i)))?;
        if get(buffer, "uri").is_some() {
            return Err("This GLB needs extra files. Export it as one single file.".into());
        }
        if count == 0 {
            return Ok(Vec::new());
        }
        let bin = must(self.bin.map(|[a, b]| &self.file[a..b]))?;
        let start = index(v, "byteOffset").unwrap_or(0) as u64 + offset as u64;
        let step = index(v, "byteStride").filter(|s| *s > 0).unwrap_or(n * size);
        // as u64, since a damaged file may have very large numbers
        let end = (count as u64 - 1).checked_mul(step as u64).and_then(|v| v.checked_add(start + (n * size) as u64));
        must(end.filter(|e| *e <= bin.len() as u64))?;
        let mut out = Vec::with_capacity(count * n);
        for k in 0..count {
            for b in bin[start as usize + k * step..][..n * size].chunks_exact(size) {
                let v = match kind {
                    5120 => b[0] as i8 as f64,
                    5121 => b[0] as f64,
                    5122 => i16::from_le_bytes([b[0], b[1]]) as f64,
                    5123 => u16::from_le_bytes([b[0], b[1]]) as f64,
                    5125 => u32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f64,
                    _ => f32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f64,
                };
                out.push(if normalized { (v / max).max(-1.0) } else { v });
            }
        }
        Ok(out)
    }
    /// The numbers of one accessor. They are kept for the next pose
    fn numbers(&mut self, i: Option<usize>) -> Res<Numbers> {
        let i = must(i)?;
        if let Some(v) = self.kept.get(&i) {
            return Ok(v.clone());
        }
        let a = must(list(&self.j, "accessors").get(i))?;
        let n = must(match get(a, "type").and_then(Value::as_str) {
            Some("SCALAR") => Some(1),
            Some("VEC2") => Some(2),
            Some("VEC3") => Some(3),
            Some("VEC4") => Some(4),
            Some("MAT4") => Some(16),
            _ => None,
        })?;
        let (count, kind) = (must(index(a, "count"))?, index(a, "componentType").unwrap_or(0));
        let normalized = get(a, "normalized").is_some_and(|v| v == true);
        let offset = |v: &Value| index(v, "byteOffset").unwrap_or(0);
        let view = index(a, "bufferView");
        let sparse = get(a, "sparse");
        let mut out = match view {
            Some(v) => self.read(v, offset(a), kind, count, n, normalized)?,
            None if sparse.is_none() => return Err("This GLB stores its shape in a way that is not supported.".into()),
            None => {
                let mut v = Vec::new();
                must(v.try_reserve_exact(count.saturating_mul(n)).ok())?;
                v.resize(count * n, 0.0);
                v
            }
        };
        // a few numbers that differ from the rest, common in shape keys
        if let Some(s) = sparse {
            let (count, q, v) = (must(index(s, "count"))?, must(get(s, "indices"))?, must(get(s, "values"))?);
            let ids = index(q, "componentType").unwrap_or(0);
            let at = self.read(must(index(q, "bufferView"))?, offset(q), ids, count, 1, false)?;
            let to = self.read(must(index(v, "bufferView"))?, offset(v), kind, count, n, normalized)?;
            for (p, to) in at.iter().zip(to.chunks_exact(n)) {
                must(out.get_mut(*p as usize * n..).and_then(|o| o.get_mut(..n)))?.copy_from_slice(to);
            }
        }
        let out = Rc::new(out);
        self.kept.insert(i, out.clone());
        Ok(out)
    }

    // ---------- poses ----------
    /// The value of an animated setting at time t
    fn moment(&mut self, s: &Value, t: f64, turn: bool) -> Res<Vec<f64>> {
        let (time, v) = (self.numbers(index(s, "input"))?, self.numbers(index(s, "output"))?);
        let kind = get(s, "interpolation").and_then(Value::as_str);
        // cubic ones have a speed before and after each value
        let cubic = kind == Some("CUBICSPLINE");
        let per = if cubic { 3 } else { 1 };
        if time.is_empty() || v.is_empty() || v.len() % (time.len() * per) != 0 {
            return Err(DAMAGED.into());
        }
        let n = v.len() / time.len() / per;
        let part = |k: usize, part: usize| &v[(k * per + part) * n..][..n];
        let val = |k: usize| part(k, per / 2);
        let end = time.len() - 1;
        if t <= time[0] {
            return Ok(val(0).to_vec());
        }
        if t >= time[end] {
            return Ok(val(end).to_vec());
        }
        let i = (0..end).find(|i| !(t >= time[i + 1])).unwrap_or(end - 1);
        if kind == Some("STEP") {
            return Ok(val(i).to_vec());
        }
        let d = time[i + 1] - time[i];
        let u = (t - time[i]) / d;
        let (a, b) = (val(i), val(i + 1));
        let mut out: Vec<f64> = if cubic {
            let (v, w) = (part(i, 2), part(i + 1, 0));
            let m = u * u * (3.0 - 2.0 * u);
            (0..n)
                .map(|k| a[k] * (1.0 - m) + b[k] * m + d * u * (1.0 - u) * (v[k] * (1.0 - u) - w[k] * u))
                .collect()
        } else {
            let (mut p, mut q) = (1.0 - u, u);
            if turn {
                // along the shortest way around, at an even speed
                let dot: f64 = a.iter().zip(b).map(|(a, b)| a * b).sum();
                let g = dot.abs().min(1.0).acos();
                if g > 1e-4 {
                    p = (g * (1.0 - u)).sin() / g.sin();
                    q = (g * u).sin() / g.sin();
                }
                if dot < 0.0 {
                    q = -q;
                }
            }
            a.iter().zip(b).map(|(a, b)| a * p + b * q).collect()
        };
        if turn {
            let l = out.iter().map(|v| v * v).sum::<f64>().sqrt();
            if l > 0.0 {
                out.iter_mut().for_each(|v| *v /= l);
            }
        }
        Ok(out)
    }
    /// what animation i changes
    fn channels(&self, i: usize) -> Res<Vec<Channel>> {
        let a = must(list(&self.j, "animations").get(i))?;
        let nodes = list(&self.j, "nodes").len();
        let mut out = Vec::new();
        for c in list(a, "channels") {
            let t = must(get(c, "target"))?;
            let path = get(t, "path").and_then(Value::as_str);
            let (Some(node), Some(path)) =
                (index(t, "node").filter(|n| *n < nodes), MOVES.into_iter().find(|m| Some(*m) == path))
            else {
                continue;
            };
            let s = must(index(c, "sampler").and_then(|s| list(a, "samplers").get(s)))?;
            out.push((node, path, s.clone()));
        }
        Ok(out)
    }
    fn pose(&mut self, i: usize, t: f64) -> Res<Pose> {
        let mut out = HashMap::new();
        for (node, path, s) in self.channels(i)? {
            out.insert((node, path), self.moment(&s, t, path == "rotation")?);
        }
        Ok(out)
    }
    /// The animations in the file, without those that cannot be read
    pub fn animations(&mut self) -> Vec<Animation> {
        (0..list(&self.j, "animations").len()).filter_map(|i| self.animation(i).ok().flatten()).collect()
    }
    fn animation(&mut self, at: usize) -> Res<Option<Animation>> {
        let (mut from, mut to) = (f64::INFINITY, f64::NEG_INFINITY);
        for (_, _, s) in self.channels(at)? {
            let t = self.numbers(index(&s, "input"))?;
            from = from.min(*must(t.first())?);
            to = to.max(*must(t.last())?);
        }
        if !(to - from).is_finite() {
            return Ok(None);
        }
        self.pose(at, from)?;
        let name = get(&list(&self.j, "animations")[at], "name").and_then(Value::as_str).filter(|n| !n.is_empty());
        let name = name.map_or_else(|| format!("Animation {}", at + 1), String::from);
        Ok(Some(Animation { at, name, from, to }))
    }

    // ---------- pictures ----------
    /// The pictures of all textures that are used
    pub fn needed(&self) -> Res<Vec<Needed>> {
        let mut had = HashSet::new();
        let mut out = Vec::new();
        for m in list(&self.j, "materials") {
            for path in [
                &["pbrMetallicRoughness", "baseColorTexture"][..],
                &["pbrMetallicRoughness", "metallicRoughnessTexture"],
                &["extensions", "KHR_materials_pbrSpecularGlossiness", "diffuseTexture"],
                &["emissiveTexture"],
            ] {
                let Some(t) = inside(m, path) else { continue };
                let tex = must(index(t, "index"))?;
                if !had.insert(tex) {
                    continue;
                }
                let t = must(list(&self.j, "textures").get(tex))?;
                let source = index(t, "source")
                    .or_else(|| index(inside(t, &["extensions", "EXT_texture_webp"])?, "source"));
                let Some(im) = source.and_then(|i| list(&self.j, "images").get(i)) else { continue };
                let text = |k| get(im, k).and_then(Value::as_str).unwrap_or("").to_string();
                let Some(view) = index(im, "bufferView") else {
                    out.push(Needed { tex, at: None, text: text("uri") });
                    continue;
                };
                let v = must(list(&self.j, "bufferViews").get(view))?;
                let at = must(self.bin)?[0] + index(v, "byteOffset").unwrap_or(0);
                out.push(Needed { tex, at: Some([at, index(v, "byteLength").unwrap_or(0)]), text: text("mimeType") });
            }
        }
        Ok(out)
    }
    pub fn picture(&mut self, tex: usize, px: Pixels) {
        self.pictures.insert(tex, Picture { holes: has_holes(&px.d), px: Rc::new(px) });
    }
    /// the picture of each of `skins`, for Tris::draw()
    pub fn drawn(&self) -> Vec<(&Pixels, f64)> {
        self.skins.iter().map(|s| (&*self.pictures[&s.tex].px, s.limit.unwrap_or(0.0))).collect()
    }

    // ---------- triangles ----------
    /// where each node is, or nothing if it is not in the scene
    fn places(&self, pose: &Pose) -> Res<Vec<Option<M4>>> {
        let nodes = list(&self.j, "nodes");
        let mut world = vec![None; nodes.len()];
        let scene = list(&self.j, "scenes").get(index(&self.j, "scene").unwrap_or(0));
        let first = scene.and_then(|s| get(s, "nodes")).and_then(Value::as_array);
        let mut todo: Vec<(usize, M4)> = match first {
            Some(a) => a.iter().rev().map(|v| Ok((must(whole(v))?, ONE))).collect::<Res<_>>()?,
            None => (0..nodes.len()).rev().map(|i| (i, ONE)).collect(),
        };
        // not one function in another, since a damaged file may have very many levels
        while let Some((i, m)) = todo.pop() {
            let n = must(nodes.get(i))?;
            if world[i].is_some() {
                continue;
            }
            let own = times(&m, &matrix(n, |k| pose.get(&(i, k)).cloned().or_else(|| numbers(n, k))));
            world[i] = Some(own);
            for c in list(n, "children").iter().rev() {
                todo.push((must(whole(c))?, own));
            }
        }
        Ok(world)
    }
    /// All triangles, `max` at most, as they are at time t of an animation, or as they were saved
    pub fn triangles(&mut self, at: Option<(usize, f64)>, max: usize) -> Res<Tris> {
        let pose = at.map(|(i, t)| self.pose(i, t)).transpose()?.unwrap_or_default();
        let world = self.places(&pose)?;
        let mut out = Tris::default();
        self.skins.clear();
        for (i, w) in world.iter().enumerate() {
            let Some(w) = w else { continue };
            let node = &list(&self.j, "nodes")[i];
            let Some(mesh) = get(node, "mesh") else { continue };
            let mesh = must(whole(mesh).and_then(|m| list(&self.j, "meshes").get(m)))?.clone();
            // how much of each shape key, such as a smile
            let keys = pose.get(&(i, "weights")).cloned().or_else(|| numbers(node, "weights"));
            let keys = keys.or_else(|| numbers(&mesh, "weights")).unwrap_or_default();
            let mut bones = None;
            if let Some(s) = get(node, "skin") {
                let s = must(whole(s).and_then(|s| list(&self.j, "skins").get(s)))?.clone();
                let inv = get(&s, "inverseBindMatrices").map(|v| self.numbers(whole(v))).transpose()?;
                let of = |(k, j): (usize, &Value)| {
                    let m = whole(j).and_then(|j| *world.get(j)?).unwrap_or(ONE);
                    times(&m, &inv.as_ref().map_or(ONE, |v| std::array::from_fn(|i| nth(v, k * 16 + i))))
                };
                bones = Some(list(&s, "joints").iter().enumerate().map(of).collect::<Vec<_>>());
            }
            for p in must(get(&mesh, "primitives").and_then(Value::as_array))? {
                self.primitive(p, w, bones.as_deref(), &keys, max, &mut out)?;
            }
        }
        Ok(out)
    }
    fn primitive(&mut self, p: &Value, w: &M4, bones: Option<&[M4]>, keys: &[f64], max: usize, out: &mut Tris) -> Res<()> {
        let mode = num(p, "mode").unwrap_or(4.0);
        let a = must(get(p, "attributes"))?;
        let Some(place) = get(a, "POSITION") else { return Ok(()) };
        if mode < 4.0 {
            return Ok(());
        }
        let mut pos = self.numbers(whole(place))?.to_vec();
        let mut at = |k: &str| get(a, k).map(|v| self.numbers(whole(v))).transpose();
        let joints = if bones.is_some() { at("JOINTS_0")? } else { None };
        let weights = if joints.is_some() { at("WEIGHTS_0")? } else { None };
        let colors = at("COLOR_0")?;
        let ids = get(p, "indices").map(|v| self.numbers(whole(v))).transpose()?;
        let count = ids.as_ref().map_or(pos.len() / 3, |v| v.len());
        let id = |k: usize| ids.as_ref().map_or(k, |v| v[k] as usize);
        let paint = Paint::new(self, p, a)?;
        for (q, k) in list(p, "targets").iter().zip(keys) {
            if let Some(v) = get(q, "POSITION").filter(|_| *k != 0.0) {
                for (p, v) in pos.iter_mut().zip(self.numbers(whole(v))?.iter()) {
                    *p += v * k;
                }
            }
        }
        // move all points to their place in the scene; z is flipped because this program has z pointing away from the
        // viewer
        let mut v = Vec::with_capacity(pos.len() / 3);
        for (k, p) in pos.as_chunks::<3>().0.iter().enumerate() {
            let mut q = [0.0; 3];
            let mut put = |m: &M4, w: f64| {
                for c in 0..3 {
                    q[c] += w * (m[c] * p[0] + m[4 + c] * p[1] + m[8 + c] * p[2] + m[12 + c]);
                }
            };
            if let (Some(weights), Some(joints), Some(bones)) = (&weights, &joints, bones) {
                for b in k * 4..k * 4 + 4 {
                    let w = nth(weights, b);
                    if w != 0.0 && !w.is_nan() {
                        put(must(bones.get(*must(joints.get(b))? as usize))?, w);
                    }
                }
            } else {
                put(w, 1.0);
            }
            v.push([q[0], q[1], -q[2]]);
        }
        let turned = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9])
            + w[8] * (w[1] * w[6] - w[2] * w[5]);
        let flip = weights.is_none() && turned < 0.0;
        let parts = colors.as_ref().map_or(0, |c| c.len() / v.len().max(1));
        let mut tri = |f: [usize; 3]| {
            let [a, b, c] = f;
            if a == b || b == c || a == c {
                return Ok(());
            }
            let tint = colors.as_ref().map(|q| {
                let mean = |j| f.iter().map(|v| nth(q, v * parts + j)).sum::<f64>() / 3.0;
                [0, 1, 2, 3].map(|j| if j < parts { mean(j) } else { 1.0 })
            });
            let Some(((look, skin), uv)) = paint.look(f, tint) else { return Ok(()) };
            let order = if flip { [a, b, c] } else { [a, c, b] };
            let p = order.map(|k| v.get(k).copied().unwrap_or([f64::NAN; 3]));
            out.add(p, order.map(|k| uv.map_or([0.0; 2], |t| t.place(k))), (look, skin));
            if out.on.len() > max { Err(too_many(max)) } else { Ok(()) }
        };
        let last = count.saturating_sub(2);
        if mode == 4.0 {
            return (0..last).step_by(3).try_for_each(|k| tri([id(k), id(k + 1), id(k + 2)]));
        }
        (0..last).try_for_each(|k| {
            tri(match k {
                _ if mode == 6.0 => [id(0), id(k + 1), id(k + 2)],
                _ if k % 2 == 1 => [id(k + 1), id(k), id(k + 2)],
                _ => [id(k), id(k + 1), id(k + 2)],
            })
        })
    }
    fn skin(&mut self, s: Skin) -> usize {
        self.skins.iter().position(|q| *q == s).unwrap_or_else(|| {
            self.skins.push(s);
            self.skins.len() - 1
        })
    }
    /// the texture that is used at `t`, or nothing if its picture or its places are not there
    fn texture(&mut self, t: Option<&Value>, a: &Value) -> Res<Option<Texture>> {
        let Some(tex) = t.and_then(|t| index(t, "index")).filter(|i| self.pictures.contains_key(i)) else {
            return Ok(None);
        };
        let t = t.unwrap();
        let tf = inside(t, &["extensions", "KHR_texture_transform"]).unwrap_or(&Value::Null);
        let set = index(tf, "texCoord").or(index(t, "texCoord")).unwrap_or(0);
        let Some(uv) = get(a, &format!("TEXCOORD_{set}")) else { return Ok(None) };
        let uv = self.numbers(whole(uv))?;
        let [size, from] = [("scale", 1.0), ("offset", 0.0)].map(|(k, d)| or(numbers(tf, k), [d; 2]));
        Ok(Some(Texture { tex, px: self.pictures[&tex].px.clone(), uv, size, from }))
    }
}
fn matrix(n: &Value, get: impl Fn(&'static str) -> Option<Vec<f64>>) -> M4 {
    if let Some(m) = numbers(n, "matrix") {
        return or(Some(m), ONE);
    }
    let [x, y, z, w] = or(get("rotation"), [0.0, 0.0, 0.0, 1.0]);
    let s = or(get("scale"), [1.0; 3]);
    let t = or(get("translation"), [0.0; 3]);
    [
        (1.0 - 2.0 * (y * y + z * z)) * s[0],
        2.0 * (x * y + z * w) * s[0],
        2.0 * (x * z - y * w) * s[0],
        0.0,
        2.0 * (x * y - z * w) * s[1],
        (1.0 - 2.0 * (x * x + z * z)) * s[1],
        2.0 * (y * z + x * w) * s[1],
        0.0,
        2.0 * (x * z + y * w) * s[2],
        2.0 * (y * z - x * w) * s[2],
        (1.0 - 2.0 * (x * x + y * y)) * s[2],
        0.0,
        t[0],
        t[1],
        t[2],
        1.0,
    ]
}
struct Texture {
    tex: usize,
    px: Rc<Pixels>,
    uv: Numbers,
    size: [f64; 2],
    from: [f64; 2],
}
impl Texture {
    fn place(&self, q: usize) -> [f64; 2] {
        [0, 1].map(|i| nth(&self.uv, q * 2 + i) * self.size[i] + self.from[i])
    }
    /// the color of triangle f at the spot w
    fn read(&self, f: [usize; 3], w: [f64; 3]) -> &[u8] {
        let (px, p) = (&self.px, f.map(|q| self.place(q)));
        let at = |i: usize, n: usize| {
            let u = p[0][i] * w[0] + p[1][i] * w[1] + p[2][i] * w[2];
            (((u - u.floor()) * n as f64).min(n as f64 - 1.0)) as usize
        };
        &px.d[(at(1, px.h) * px.w + at(0, px.w)) * 4..][..4]
    }
    /// average color of the texture over a triangle
    fn mean(&self, f: [usize; 3]) -> [f64; 4] {
        let mut t = [0.0; 4];
        for w in SPOTS {
            let q = self.read(f, w);
            for k in 0..4 {
                let v = q[k] as f64 / 255.0;
                t[k] += if k < 3 { to_lin(v) } else { v } / SPOTS.len() as f64;
            }
        }
        t
    }
}
/// where in a triangle the texture is read: the middle, and toward each corner
const SPOTS: [[f64; 3]; 4] = [
    [1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0],
    [2.0 / 3.0, 1.0 / 6.0, 1.0 / 6.0],
    [1.0 / 6.0, 2.0 / 3.0, 1.0 / 6.0],
    [1.0 / 6.0, 1.0 / 6.0, 2.0 / 3.0],
];
/// The material of some triangles
struct Paint {
    /// how solid it must be at least, if it has holes
    mask: Option<f64>,
    blend: bool,
    base: [f64; 4],
    metal: f64,
    rough: f64,
    through: f64,
    shine: [f64; 3],
    holes: bool,
    color: Option<Texture>,
    mr: Option<Texture>,
    glow: Option<Texture>,
    /// the numbers of the textures of color and glow in `skins`
    skins: [Option<usize>; 2],
}
impl Paint {
    fn new(g: &mut Glb, p: &Value, a: &Value) -> Res<Paint> {
        let m = index(p, "material").and_then(|i| list(&g.j, "materials").get(i)).cloned().unwrap_or(Value::Null);
        let more = |k: &str| inside(&m, &["extensions", k]).unwrap_or(&Value::Null);
        let old = Some(more("KHR_materials_pbrSpecularGlossiness")).filter(|v| !v.is_null());
        let pbr = get(&m, "pbrMetallicRoughness").unwrap_or(&Value::Null);
        let base = or(old.map_or_else(|| numbers(pbr, "baseColorFactor"), |o| numbers(o, "diffuseFactor")), [1.0; 4]);
        // a missing material is shown as matte instead of rough metal
        let matte = old.is_some() || get(p, "material").is_none();
        let metal = if matte { 0.0 } else { num(pbr, "metallicFactor").unwrap_or(1.0) };
        let rough = match old {
            Some(o) => 1.0 - num(o, "glossinessFactor").unwrap_or(1.0),
            None => num(pbr, "roughnessFactor").unwrap_or(1.0),
        };
        let color = g.texture(old.map_or_else(|| get(pbr, "baseColorTexture"), |o| get(o, "diffuseTexture")), a)?;
        let mr = if old.is_some() { None } else { g.texture(get(pbr, "metallicRoughnessTexture"), a)? };
        let glow = g.texture(get(&m, "emissiveTexture"), a)?;
        let power = num(more("KHR_materials_emissive_strength"), "emissiveStrength").unwrap_or(1.0);
        // without its texture there is no telling which parts should glow
        let lost = get(&m, "emissiveTexture").is_some() && glow.is_none();
        let shine = if lost { [0.0; 3] } else { or(numbers(&m, "emissiveFactor"), [0.0; 3]).map(|v| v * power) };
        let mode = get(&m, "alphaMode").and_then(Value::as_str);
        let mask = (mode == Some("MASK")).then(|| num(&m, "alphaCutoff").unwrap_or(0.5));
        let blend = mode == Some("BLEND");
        // Leaves and fences have holes in their texture. Many programs call that see-through, so then it only counts as
        // holes if there is little in between clear and solid.
        let holes = color.as_ref().is_some_and(|c| mask.is_some() || blend && g.pictures[&c.tex].holes);
        let limit = holes.then(|| mask.unwrap_or(0.5));
        let skins = [
            color.as_ref().map(|c| g.skin(Skin { tex: c.tex, limit })),
            glow.as_ref().map(|c| g.skin(Skin { tex: c.tex, limit: None })),
        ];
        let through = num(more("KHR_materials_transmission"), "transmissionFactor").unwrap_or(0.0);
        Ok(Paint { mask, blend, base, metal, rough, through, shine, holes, color, mr, glow, skins })
    }
    /// The surface of one triangle and the texture it shows, or nothing if the texture makes it invisible
    fn look(&self, f: [usize; 3], tint: Option<[f64; 4]>) -> Option<(Surface, Option<&Texture>)> {
        let mut c = self.base;
        for (c, t) in c.iter_mut().zip(tint.unwrap_or([1.0; 4])) {
            *c *= t;
        }
        if let Some(t) = self.color.as_ref().filter(|_| !self.holes) {
            c[3] *= t.mean(f)[3];
        }
        if self.mask.is_some_and(|m| c[3] < m) || self.blend && c[3] < 0.02 {
            return None;
        }
        let q = self.mr.as_ref().map_or([255; 3], |t| {
            let q = t.read(f, SPOTS[0]);
            [q[0], q[1], q[2]]
        });
        let metal = self.metal * (q[2] as f64 / 255.0);
        let smooth = 1.0 - cl(self.rough * (q[1] as f64 / 255.0), 0.0, 1.0);
        let strongest = most(self.shine);
        let t = self.glow.as_ref().filter(|_| strongest > 0.0).map_or([1.0; 4], |t| t.mean(f));
        let e = [0, 1, 2].map(|k| self.shine[k] * t[k]);
        let top = most(e);
        // a shape has one color, so it turns into the glow color as the glow grows
        let glow = if top > 0.0 { cl(to_srgb(top), 0.0, 1.0) } else { 0.0 };
        // things that glow strongly show the texture of the glow instead
        let lit = glow >= 0.5 && !self.holes;
        let (texture, skin) = if lit { (&self.glow, self.skins[1]) } else { (&self.color, self.skins[0]) };
        // a glow without a texture on top of a color texture
        if let Some(t) = self.color.as_ref().filter(|_| texture.is_none()) {
            let t = t.mean(f);
            for k in 0..3 {
                c[k] *= t[k];
            }
        }
        let [r, g, b] = [0, 1, 2].map(|k| {
            if lit && texture.is_some() {
                return to_srgb(self.shine[k] / strongest);
            }
            let s = cl(to_srgb(c[k].max(0.0)), 0.0, 1.0);
            // a texture already has its color
            if glow > 0.0 && texture.is_none() { s + (to_srgb(e[k] / top) - s) * glow } else { s }
        });
        let clear = self.through.max(if self.blend { 1.0 - c[3] } else { 0.0 }).min(0.9);
        Some((([r, g, b, (0.05 + 0.8 * metal) * smooth, clear, smooth, glow], skin), texture.as_ref()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn damaged_files_give_an_error() {
        let file = |json: &str| {
            let mut json = json.to_string();
            while json.len() % 4 > 0 {
                json.push(' ');
            }
            let mut b = b"glTF".to_vec();
            b.extend([2, 20 + json.len() as u32, json.len() as u32, 0x4e4f534a].iter().flat_map(|v| v.to_le_bytes()));
            b.extend(json.as_bytes());
            b.extend([4u32, 0x004e4942, 0].iter().flat_map(|v| v.to_le_bytes()));
            b
        };
        let look = |json: &str| Glb::open(file(json)).and_then(|mut g| g.triangles(None, 9)).err().unwrap_or_default();
        assert_eq!(look("{}"), "");
        assert_eq!(look("{"), DAMAGED);
        assert_eq!(look(r#"{"nodes":[{"children":[0]}]}"#), "", "a node inside itself");
        assert_eq!(look(r#"{"nodes":[{"children":[7]}]}"#), DAMAGED);
        let far = |count: &str, at: &str| {
            look(&format!(
                r#"{{"nodes":[{{"mesh":0}}],"meshes":[{{"primitives":[{{"attributes":{{"POSITION":0}}}}]}}],
                "accessors":[{{"bufferView":0,"componentType":5126,"type":"VEC3","count":{count}}}],
                "bufferViews":[{{"buffer":0,"byteOffset":{at}}}],"buffers":[{{}}]}}"#
            ))
        };
        for (count, at) in [("3", "0"), ("1e18", "0"), ("1", "1e18"), ("-1", "0")] {
            assert_eq!(far(count, at), DAMAGED);
        }
        for cut in [0, 12, 21] {
            assert!(Glb::open(file("{}")[..cut].to_vec()).is_err());
        }
    }
}
