//! Triangles from a file that is imported, on their way to become shapes: js/shapes/glb.js, js/shapes/mesh.js and js/shapes/pose.js.
//! Every file has a memory of its own, which is let go together with it.
use crate::{V3, bounds, cl, len, sub};
use std::collections::HashMap;

/// Shapes that one file can become, if it has no more textures than that
const PARTS: usize = 16;
/// red, green, blue, reflection, transparency, gloss and glow
pub type Look = [f64; 7];
/// A look, and the number of its texture if it has one
pub type Surface = (Look, Option<usize>);

/// Pixels with 4 numbers each
pub struct Pixels {
    pub d: Vec<u8>,
    pub w: usize,
    pub h: usize,
}
#[derive(Default)]
pub struct Tris {
    pub pos: Vec<V3>,
    /// places in the texture for each corner
    pub uv: Vec<[f64; 2]>,
    pub looks: Vec<Surface>,
    /// the place in `looks` for each triangle
    pub on: Vec<u32>,
    groups: Vec<Group>,
}
/// Triangles that become one shape
struct Group {
    look: Look,
    skin: Option<usize>,
    area: f64,
    sum: Look,
    tris: Vec<u32>,
}
impl Group {
    fn far(&self, b: &Group) -> f64 {
        if self.skin != b.skin {
            return 1e9;
        }
        let d = |i: usize| (self.look[i] - b.look[i]) * if i == 5 { 0.3 } else { 1.0 };
        (0..7).map(|i| d(i).powi(2)).sum::<f64>().sqrt()
    }
}
impl Tris {
    pub fn add(&mut self, p: [V3; 3], uv: [[f64; 2]; 3], look: Surface) {
        // many triangles after each other look the same
        if self.looks.last() != Some(&look) {
            self.looks.push(look);
        }
        self.pos.extend(p);
        self.uv.extend(uv);
        self.on.push(self.looks.len() as u32 - 1);
    }
    /// Sorts the triangles into parts with similar surfaces: at most PARTS, or one for each texture if there are more
    /// of those. For each part: the number of its texture or -1, its look, and the box around it
    pub fn group(&mut self) -> Vec<f64> {
        let mut cells: Vec<Group> = Vec::new();
        let mut known = HashMap::new();
        for (t, on) in self.on.iter().enumerate() {
            let (look, skin) = self.looks[*on as usize];
            let [a, b, c] = [0, 1, 2].map(|i| self.pos[t * 3 + i]);
            let ([ax, ay, az], [bx, by, bz]) = (sub(b, a), sub(c, a));
            let area = len([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]);
            let key = (look.map(|v| (v * 24.0 + 0.5).floor() as i64), skin);
            let at = *known.entry(key).or_insert(cells.len());
            if at == cells.len() {
                cells.push(Group { look, skin, area: 1e-12, sum: look.map(|v| v * 1e-12), tris: Vec::new() });
            }
            let c = &mut cells[at];
            c.area += area;
            for (s, v) in c.sum.iter_mut().zip(look) {
                *s += v * area;
            }
            c.tris.push(t as u32);
        }
        let mut skins: Vec<_> = cells.iter().map(|c| c.skin).collect();
        skins.sort();
        skins.dedup();
        let limit = PARTS.max(skins.len());
        cells.sort_by(|a, b| b.area.partial_cmp(&a.area).unwrap_or(std::cmp::Ordering::Equal));
        for c in &mut cells {
            c.look = c.sum.map(|v| v / c.area);
        }
        let mut least = 0.05;
        let mid = loop {
            let mut mid: Vec<usize> = Vec::new();
            for (i, c) in cells.iter().enumerate() {
                if mid.iter().all(|q| cells[*q].far(c) > least) {
                    mid.push(i);
                }
                if mid.len() > limit {
                    break;
                }
            }
            if mid.len() <= limit {
                break mid;
            }
            least *= 1.3;
        };
        let mut out: Vec<Group> = mid
            .iter()
            .map(|i| Group { look: cells[*i].look, skin: cells[*i].skin, area: 0.0, sum: [0.0; 7], tris: Vec::new() })
            .collect();
        for c in cells {
            let best = (1..out.len()).fold(0, |a, b| if out[b].far(&c) < out[a].far(&c) { b } else { a });
            let g = &mut out[best];
            g.area += c.area;
            for (s, v) in g.sum.iter_mut().zip(c.sum) {
                *s += v;
            }
            g.tris.extend(c.tris);
        }
        self.groups = out;
        self.groups
            .iter()
            .flat_map(|g| {
                let own = g.tris.iter().flat_map(|t| &self.pos[*t as usize * 3..][..3]);
                let [lo, hi] = bounds(own);
                let look = g.sum.map(|v| v / g.area);
                [g.skin.map_or(-1.0, |k| k as f64)].into_iter().chain(look).chain(lo).chain(hi)
            })
            .collect()
    }
    /// The corners of part i, and their places in its texture if it has one. Without a part it is everything
    pub fn part(&self, i: Option<usize>) -> (Vec<f64>, Vec<f64>) {
        let Some(g) = i.map(|i| &self.groups[i]) else {
            return (self.pos.as_flattened().to_vec(), self.uv.as_flattened().to_vec());
        };
        let of = |t: &u32| *t as usize * 3..*t as usize * 3 + 3;
        let v = g.tris.iter().flat_map(|t| self.pos[of(t)].as_flattened()).copied().collect();
        let uv = g.tris.iter().filter(|_| g.skin.is_some()).flat_map(|t| self.uv[of(t)].as_flattened());
        (v, uv.copied().collect())
    }
    /// The triangles as a picture, seen a little from the side. Quick and simple, since they are not in the scene yet.
    /// `skins` has the picture of each texture, and how solid a pixel must be
    pub fn draw(&self, w: usize, h: usize, skins: &[(&Pixels, f64)]) -> Vec<u8> {
        let mut out = vec![0; w * h * 4];
        let mut near = vec![1e9f32; w * h];
        let (sa, ca) = 0.45f64.sin_cos();
        let (sb, cb) = 0.15f64.sin_cos();
        let mut p: Vec<[f32; 3]> = self
            .pos
            .iter()
            .map(|[x, y, z]| {
                let far = z * ca + x * sa;
                [(x * ca - z * sa) as f32, (y * cb + far * sb) as f32, (far * cb - y * sb) as f32]
            })
            .collect();
        let edge = |k: usize, start: f64, f: fn(f64, f64) -> f64| p.iter().fold(start, |a, q| f(a, q[k] as f64));
        let [lo, hi] = [[0, 1].map(|k| edge(k, 1e9, f64::min)), [0, 1].map(|k| edge(k, -1e9, f64::max))];
        let or1 = |v: f64| if v == 0.0 { 1.0 } else { v };
        let (fw, fh) = (w as f64, h as f64);
        let k = 0.92 * (fw / or1(hi[0] - lo[0])).min(fh / or1(hi[1] - lo[1]));
        for q in &mut p {
            q[0] = (fw / 2.0 + (q[0] as f64 - (lo[0] + hi[0]) / 2.0) * k) as f32;
            q[1] = (fh / 2.0 - (q[1] as f64 - (lo[1] + hi[1]) / 2.0) * k) as f32;
            q[2] = (q[2] as f64 * k) as f32;
        }
        for (t, q) in p.as_chunks::<3>().0.iter().enumerate() {
            let [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = q.map(|v| v.map(f64::from));
            let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            if area == 0.0 || area.is_nan() {
                continue;
            }
            // light from the upper left, on the side that is seen
            let n = [
                (by - ay) * (cz - az) - (bz - az) * (cy - ay),
                (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
                area,
            ];
            let l = len(n) * if area > 0.0 { -1.0 } else { 1.0 };
            let light = 0.45 + 0.55 * ((-0.5 * n[0] - 0.6 * n[1] - 0.62 * n[2]) / l).max(0.0);
            let (look, skin) = self.looks[self.on[t] as usize];
            let mut color = [look[0], look[1], look[2]];
            if let Some((im, limit)) = skin.and_then(|i| skins.get(i)) {
                let at = |o: usize, n: usize| {
                    let v = (0..3).map(|i| self.uv[t * 3 + i][o]).sum::<f64>() / 3.0;
                    (((v - v.floor()) * n as f64) as usize).min(n - 1)
                };
                let q = &im.d[(at(1, im.h) * im.w + at(0, im.w)) * 4..][..4];
                if (q[3] as f64) < limit * 255.0 {
                    continue;
                }
                color = [0, 1, 2].map(|i| color[i] * q[i] as f64 / 255.0);
            }
            let first = |a: f64, b: f64, c: f64| a.min(b).min(c).floor().max(0.0) as usize;
            let last = |a: f64, b: f64, c: f64, n: usize| (a.max(b).max(c).ceil().max(-1.0) + 1.0).min(n as f64) as usize;
            for y in first(ay, by, cy)..last(ay, by, cy, h) {
                for x in first(ax, bx, cx)..last(ax, bx, cx, w) {
                    let (fx, fy) = (x as f64, y as f64);
                    let v = ((fx - ax) * (cy - ay) - (fy - ay) * (cx - ax)) / area;
                    let u = ((bx - ax) * (fy - ay) - (by - ay) * (fx - ax)) / area;
                    if v < 0.0 || u < 0.0 || v + u > 1.0 {
                        continue;
                    }
                    let z = az + v * (bz - az) + u * (cz - az);
                    let i = y * w + x;
                    if z >= near[i] as f64 {
                        continue;
                    }
                    near[i] = z as f32;
                    for j in 0..3 {
                        out[i * 4 + j] = (color[j] * light * 255.0).round_ties_even() as u8;
                    }
                    out[i * 4 + 3] = 255;
                }
            }
        }
        out
    }
}
/// true if a texture is nearly everywhere either clear or solid, and somewhere clear
pub fn has_holes(d: &[u8]) -> bool {
    let (mut clear, mut half) = (0, 0);
    for p in d.as_chunks::<4>().0 {
        if p[3] < 26 {
            clear += 1;
        } else if p[3] < 230 {
            half += 1;
        }
    }
    clear > 0 && (half as f64) < d.len() as f64 / 4.0 / 10.0
}
/// Makes a separate picture of the holes the see-through part of the first one
pub fn cut_out(im: &mut Pixels, clear: &Pixels) {
    for (p, q) in im.d.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let (x, y) = (p % im.w * clear.w / im.w, p / im.w * clear.h / im.h);
        q[3] = clear.d[(y * clear.w + x) * 4];
    }
}

// ---------- OBJ and STL ----------
fn number(w: Option<&str>) -> f64 {
    w.and_then(|w| w.parse().ok()).unwrap_or(f64::NAN)
}
/// The whole number at the start of a text
fn whole(w: &str) -> Option<i64> {
    let end = w.char_indices().find(|(i, c)| !(c.is_ascii_digit() || *i == 0 && (*c == '-' || *c == '+'))).map_or(w.len(), |q| q.0);
    w[..end].parse().ok()
}
/// The triangles of an OBJ file, with colors from the materials and from the points, and if there are no colors at all.
/// A texture has the same number as its material.
pub fn obj(text: &str, mats: &HashMap<&str, Surface>, max: usize) -> Result<(Tris, bool), String> {
    let none = [0.8, 0.8, 0.8, 0.0, 0.0, 0.2, 0.0];
    let mut points: Vec<(V3, Option<V3>)> = Vec::new();
    let mut places: Vec<[f64; 2]> = Vec::new();
    let mut out = Tris::default();
    // the material of each triangle, if its texture is used, and the color of its points
    let mut paint: Vec<(Option<Surface>, bool, Option<V3>)> = Vec::new();
    let mut mat = None;
    let mut plain = true;
    let mut most: f64 = 1.0; // some programs write colors from 0 to 255
    let find = |n: usize, q: &str, what: &str| {
        let i = whole(q).map(|i| if i < 0 { n as i64 + i } else { i - 1 });
        i.filter(|i| (0..n as i64).contains(i)).map(|i| i as usize).ok_or(format!("The OBJ file refers to {what} that do not exist."))
    };
    for l in text.trim_start_matches('\u{feff}').split('\n').map(str::trim) {
        let mut w = l.split_whitespace();
        match w.next() {
            Some("v") => {
                let [x, y, z] = [0; 3].map(|_| number(w.next()));
                let c = [0; 3].map(|_| number(w.next()));
                let c = c.iter().all(|v| v.is_finite()).then_some(c);
                points.push(([x, y, -z], c));
                most = c.iter().flatten().fold(most, |a, v| a.max(*v));
            }
            Some("vt") => {
                let [u, v] = [0; 2].map(|_| number(w.next()));
                places.push([u, 1.0 - if v.is_nan() { 0.0 } else { v }]);
            }
            Some("usemtl") => mat = mats.get(l[6..].trim()).copied(),
            Some("f") => {
                let textured = mat.is_some_and(|m| m.1.is_some());
                let f = w
                    .map(|q| {
                        let mut ids = q.split('/');
                        let p = find(points.len(), ids.next().unwrap_or(""), "points")?;
                        let t = ids.next().filter(|t| textured && !t.is_empty());
                        Ok((points[p], t.map(|t| find(places.len(), t, "texture points")).transpose()?.map(|t| places[t])))
                    })
                    .collect::<Result<Vec<_>, String>>()?;
                for i in 2..f.len() {
                    let k = [f[0], f[i], f[i - 1]];
                    let skin = textured && k.iter().all(|q| q.1.is_some());
                    let tint = k.iter().all(|q| q.0.1.is_some()).then(|| {
                        [0, 1, 2].map(|c| k.iter().map(|q| q.0.1.unwrap()[c]).sum::<f64>() / 3.0)
                    });
                    out.pos.extend(k.map(|q| q.0.0));
                    out.uv.extend(k.map(|q| q.1.filter(|_| skin).unwrap_or_default()));
                    plain &= mat.is_none() && tint.is_none();
                    paint.push((mat, skin, tint));
                }
                if paint.len() > max {
                    return Err(too_many(max));
                }
            }
            _ => {}
        }
    }
    let scale = if most > 1.001 { 255.0 } else { 1.0 };
    for (mat, skin, tint) in paint {
        let (mut look, texture) = mat.unwrap_or((none, None));
        if let Some(t) = tint {
            for c in 0..3 {
                // the colors of the points replace the gray of a missing material
                look[c] = if mat.is_some() { look[c] } else { 1.0 } * cl(t[c] / scale, 0.0, 1.0);
            }
        }
        let look = (look, texture.filter(|_| skin));
        if out.looks.last() != Some(&look) {
            out.looks.push(look);
        }
        out.on.push(out.looks.len() as u32 - 1);
    }
    Ok((out, plain))
}
pub fn too_many(max: usize) -> String {
    let s = max.to_string();
    let parts: Vec<&str> = s.as_bytes().rchunks(3).rev().map(|c| std::str::from_utf8(c).unwrap()).collect();
    format!("The model has more than {} triangles, so simplify it first.", parts.join(","))
}
/// The triangles of an STL file, or how many it has if that is more than `max`
pub fn stl(b: &[u8], max: usize) -> Result<Vec<V3>, usize> {
    let many = b.get(80..84).filter(|_| b.len() > 84).map_or(0, |n| u32::from_le_bytes(n.try_into().unwrap()) as usize);
    let size = many.saturating_mul(50).saturating_add(84);
    let named = || String::from_utf8_lossy(&b[..80]).trim_start().starts_with("solid");
    let mut out = Vec::new();
    if many > 0 && size <= b.len() && (size == b.len() || !named()) {
        if many > max {
            return Err(many);
        }
        for t in b[84..size].chunks_exact(50) {
            for v in t[12..48].chunks_exact(12) {
                let [x, y, z] = [0, 4, 8].map(|i| f32::from_le_bytes(v[i..i + 4].try_into().unwrap()) as f64);
                out.push([x, z, y]);
            }
        }
        return Ok(out);
    }
    let text = String::from_utf8_lossy(b);
    let mut w = text.split_whitespace();
    while let Some(k) = w.next() {
        if k.ends_with("vertex") {
            let [x, y, z] = [0; 3].map(|_| number(w.next()));
            out.push([x, z, y]);
        }
    }
    Ok(out)
}

// ---------- the materials of an OBJ file ----------
/// A material in an .mtl file. JavaScript reads its pictures
pub struct Material {
    pub name: String,
    /// the names of the picture with its color, and of the one with its holes
    pub pics: [Option<String>; 2],
    /// how it looks without that picture, and with it
    pub looks: [Look; 2],
}
/// The name of a file in the setting v: options such as "-s 1 1 1" come before it, and folders do not matter
fn picture(mut v: &str) -> String {
    let option = |w: &str| w.len() > 1 && w.starts_with('-') && w[1..].chars().all(|c| c.is_ascii_alphabetic());
    let value = |w: &str| w.eq_ignore_ascii_case("on") || w.eq_ignore_ascii_case("off") || w.parse::<f64>().is_ok_and(f64::is_finite);
    let mut inside = false;
    // the last word is never an option
    while let Some((w, rest)) = v.split_once(char::is_whitespace) {
        inside = option(w) || inside && value(w);
        if !inside {
            break;
        }
        v = rest.trim_start();
    }
    v.rsplit(['/', '\\']).next().unwrap().to_string()
}
pub fn mtl(text: &str) -> Vec<Material> {
    let mut all: Vec<(&str, HashMap<String, &str>)> = Vec::new();
    for l in text.split('\n').map(|l| l.trim_matches('\u{feff}').trim()) {
        let Some((k, v)) = l.split_once(char::is_whitespace) else { continue };
        let v = v.trim_start();
        if k == "newmtl" {
            // the last one with a name counts
            all.retain(|q| q.0 != v);
            all.push((v, HashMap::new()));
        } else if let Some((_, m)) = all.last_mut() {
            let low = k.to_lowercase();
            m.insert(if low == "map_kd" || low == "map_d" { low } else { k.into() }, v);
        }
    }
    all.into_iter()
        .map(|(name, m)| {
            let list = |k: &str| -> Vec<f64> { m.get(k).map_or(Vec::new(), |v| v.split_whitespace().map(|w| number(Some(w))).collect()) };
            let good = |v: Option<&f64>| v.copied().filter(|v| v.is_finite());
            let one = |k: &str, d: f64| good(list(k).first()).unwrap_or(d);
            let rgb = |k: &str, d: f64| [0, 1, 2].map(|i| good(list(k).get(i)).map_or_else(|| one(k, d), |v| v.max(0.0)));
            let top = |c: V3| c[0].max(c[1]).max(c[2]);
            let glow = rgb("Ke", 0.0);
            let g = top(glow).min(1.0);
            let shiny = if [3.0, 5.0, 8.0].contains(&one("illum", f64::NAN)) { top(rgb("Ks", 0.0)) } else { 0.0 };
            let metal = cl(one("Pm", shiny), 0.0, 1.0);
            let smooth = if m.contains_key("Pr") { 1.0 - one("Pr", 1.0) } else { (one("Ns", 0.0).max(0.0) / 1000.0).sqrt() };
            let smooth = cl(smooth, 0.0, 1.0);
            let clear = cl(1.0 - one("d", 1.0 - one("Tr", 0.0)), 0.0, 0.9);
            // many programs write a color that is not meant to change the picture
            let mut own = rgb("Kd", 0.8).map(|v| v.min(1.0));
            if g > 0.0 {
                own = [0, 1, 2].map(|i| own[i] + (glow[i] / top(glow) - own[i]) * g);
            }
            let looks = [own, [1.0; 3]].map(|[r, y, b]| [r, y, b, (0.05 + 0.8 * metal) * smooth, clear, smooth, g]);
            let pics = ["map_kd", "map_d"].map(|k| m.get(k).map(|v| picture(v)).filter(|n| !n.is_empty()));
            Material { name: name.into(), pics, looks }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_of_pictures() {
        assert_eq!(picture("wood"), "wood");
        assert_eq!(picture("-s 1 1 1 -bm 0.5 C:\\tex\\my wood.png"), "my wood.png");
        assert_eq!(picture("-clamp on tex/2.png"), "2.png");
        assert_eq!(picture("-s 1 1 7"), "7");
    }
    #[test]
    fn stl_as_numbers_and_as_text() {
        let mut b = vec![0; 80];
        b.extend(1u32.to_le_bytes());
        b.extend([0.0f32, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 2.0].iter().flat_map(|v| v.to_le_bytes()));
        b.extend([0, 0]);
        let want = [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 2.0, 1.0]];
        assert_eq!(stl(&b, 9).unwrap(), want);
        assert_eq!(stl(&b, 0).err(), Some(1));
        let text = "solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 2e0\nendloop";
        assert_eq!(stl(text.as_bytes(), 9).unwrap(), want);
        assert!(stl(b"solid", 9).unwrap().is_empty());
    }
}
