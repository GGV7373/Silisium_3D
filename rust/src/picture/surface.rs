//! Patterns, logos and bumps
use crate::{
    PI, V3, World, cl, floor, len, max, min, mix, part, scale,
    scene::{Bump, Cover, Obj, Pic, Shape, Shine, Tex},
    sky::{dice, fbm, noise},
    turn,
};

/// Where a ray hit a shape
pub struct At<'a> {
    pub o: &'a Obj,
    /// size and rotation. A copy has its own
    pub s: V3,
    pub r: [f64; 9],
    /// the place on the shape, and which way it faces there: lx ly lz and qx qy qz
    pub l: V3,
    pub q: V3,
    /// the place in the picture of a model
    pub uv: [f64; 2],
    /// the place for paint: l, or where it was before the body moved
    pub on: V3,
    /// which of the copies it is, if it is one
    pub copy: usize,
}
impl At<'_> {
    // round shapes, where patterns go around
    fn ball(&self) -> bool {
        matches!(self.o.shape, Shape::Sphere | Shape::Torus)
    }
    fn side(&self) -> bool {
        matches!(self.o.shape, Shape::Cyl | Shape::Cone) && self.q[1].abs() < 0.9
    }
    // the place on the shape in units, times the density
    fn place(&self) -> V3 {
        [0, 1, 2].map(|i| self.l[i] * self.s[i] * self.o.m.k)
    }
}
// the longest side of a direction: 0, 1 or 2
fn axis(q: V3) -> usize {
    let [x, y, z] = q.map(f64::abs);
    if y > x && y > z { 1 } else if x > z { 0 } else { 2 }
}
fn or1(v: f64) -> f64 {
    if v == 0.0 { 1.0 } else { v }
}
impl Pic<'_> {
    /// texel(): the color at u, v from the 4 nearest pixels, and how solid it is
    fn texel(&self, u: f64, v: f64) -> (V3, f64) {
        let (w, h) = (self.w as i64, self.h as i64);
        let x = part(u) * w as f64 - 0.5;
        let y = part(v) * h as f64 - 0.5;
        let (fx, fy) = (floor(x), floor(y));
        let (px, py) = (x - fx as f64, y - fy as f64);
        let mut sum = 0.0;
        let mut c = [0.0; 3];
        for j in 0..2 {
            for i in 0..2 {
                let k = (((fy + j + h) % h * w + (fx + i + w) % w) * 4) as usize;
                let p: &[u8; 4] = self.d[k..k + 4].try_into().unwrap();
                let a = (if i == 1 { px } else { 1.0 - px }) * (if j == 1 { py } else { 1.0 - py }) * p[3] as f64;
                for n in 0..3 {
                    c[n] += p[n] as f64 * a;
                }
                sum += a;
            }
        }
        let f = 1.0 / or1(sum * 255.0);
        (c.map(|v| v * f), sum / 255.0)
    }
}

impl World<'_> {
    fn noise(&self, x: f64, y: f64) -> f64 {
        noise(self.g, x, y)
    }
    fn fbm(&self, x: f64, y: f64, n: usize) -> f64 {
        fbm(self.g, x, y, n)
    }
    fn dice(&self, i: i64, j: i64) -> f64 {
        dice(self.g, i, j)
    }
    // where it is on the surface, for patterns that are flat
    fn across(&self, at: &At, [x, y, z]: V3) -> [f64; 2] {
        let (s, k, [lx, ly, lz]) = (at.s, at.o.m.k, at.l);
        let ball = at.ball();
        if ball || at.side() {
            return [
                (lx.atan2(lz) / PI) * max(1.0, ((s[0] + s[2]) * k * 1.5708 + 0.5).floor()),
                if ball { cl(ly / or1(len(at.l)), -1.0, 1.0).asin() * s[1] * k } else { y },
            ];
        }
        [[z, y], [x, z], [x, y]][axis(at.q)]
    }
    // how much of color 2 there is in cloth
    fn thread(&self, at: &At, p: V3) -> f64 {
        let [a, c] = self.across(at, p);
        // how far from the edges of a thread, 0 to 1
        let round = |v: f64| max((part(v) * PI).sin(), 0.0).sqrt();
        let tex = at.o.m.tex;
        if tex == Tex::Knit {
            let u = (part(a * 6.0) - 0.5).abs();
            return 1.0 - round(c * 6.0 - u * 1.6) * round(u * 2.0);
        }
        let n = if tex == Tex::Denim { 28.0 } else { 20.0 };
        let (u, v) = (a * n, c * n);
        let (i, j) = (floor(u), floor(v));
        if tex == Tex::Denim {
            return (if (i + j) & 3 != 0 { 0.22 * (1.0 - round(u)) } else { 0.6 * round(v) })
                + 0.15 * self.dice(i, j >> 2);
        }
        let over = (i + j) & 1;
        let (up, down, id) = if over == 1 { (v, u, j) } else { (u, v, i) };
        1.0 - round(up) * (0.7 + 0.3 * round(down)) * (0.8 + 0.2 * self.dice(id, over))
    }
    // Puts the paint on top of color c, from the 8 nearest cells
    fn painted(&self, at: &At, c: V3) -> (V3, f64) {
        let Some(g) = &at.o.m.paint else { return (c, 0.0) };
        let p = [0, 1, 2].map(|i| ((at.on[i] - g.c[i]) / g.h[i] * 0.5 + 0.5) * g.n[i] - 0.5);
        let low = p.map(floor);
        let d = self.pics[g.pic].d;
        let n = g.n.map(|v| v as i64);
        let mut sum = [0.0; 4];
        for i in 0..8 {
            let mut f = 1.0;
            let q = [0, 1, 2].map(|k| {
                let up = (i >> k) & 1;
                let part = p[k] - low[k] as f64;
                f *= if up == 1 { part } else { 1.0 - part };
                (low[k] + up).clamp(0, n[k] - 1)
            });
            let k = (((q[2] * n[1] + q[1]) * n[0] + q[0]) * 4) as usize;
            for (s, v) in sum.iter_mut().zip(&d[k..k + 4]) {
                *s += *v as f64 / 255.0 * f;
            }
        }
        ([0, 1, 2].map(|i| c[i] * (1.0 - sum[3]) + sum[i]), sum[3])
    }
    /// Where the shine of a shape is another, from 0 to 1. `c` is its color there, without paint and logos
    pub(crate) fn spots(&self, at: &At, c: V3) -> f64 {
        let m = &at.o.m;
        let p = at.place();
        let [x, y, z] = p;
        let w = match m.shine {
            Shine::None => return 0.0,
            // puddles with soft edges
            Shine::Wet => (self.fbm(x * 0.9 + z * 0.5 + 20.0, y * 0.9 - z * 0.7 + 20.0, 4) - 0.43) * 14.0,
            Shine::Prints => {
                // a finger in about half of the squares, turned and moved a little, and smears between them
                let [u, v] = self.across(at, p).map(|v| v * 4.0);
                let (i, j) = (floor(u), floor(v));
                let (s, c) = (self.dice(i + 11, j + 23) * 3.0).sin_cos();
                let (dx, dy) = (part(u) - 0.35 - 0.3 * self.dice(i + 31, j), part(v) - 0.35 - 0.3 * self.dice(i, j + 47));
                let (a, b) = (dx * c + dy * s, dy * c - dx * s);
                let lines = 0.5 + 0.5 * ((a * a + (b + 0.07) * (b + 0.07)).sqrt() * 130.0).sin();
                let near = 1.0 - ((a / 0.17).powi(2) + (b / 0.26).powi(2)).sqrt();
                let print = if self.dice(i + 5, j + 9) > 0.45 { cl(near * 5.0, 0.0, 1.0) * (0.35 + 0.65 * lines) } else { 0.0 };
                let smear = (self.fbm(x * 1.6 + z * 0.8 + 50.0, y * 1.6 - z * 1.1 + 50.0, 4) - 0.5) * 3.0;
                max(print, min(smear, 0.5))
            }
            Shine::Worn => {
                // how far it is to the nearest edge
                let d = [0, 1, 2].map(|i| (1.0 - at.l[i].abs()) * at.s[i]);
                let edge = match at.o.shape {
                    Shape::Sphere | Shape::Torus => 1e3,
                    Shape::Cyl | Shape::Cone => {
                        max((1.0 - (at.l[0] * at.l[0] + at.l[2] * at.l[2]).sqrt()) * min(at.s[0], at.s[2]), d[1])
                    }
                    // the side it is on is 0 away, so the next one counts
                    _ => d[0] + d[1] + d[2] - min(min(d[0], d[1]), d[2]) - max(max(d[0], d[1]), d[2]),
                };
                let n = self.fbm(x * 5.0 + z * 3.0 + 20.0, y * 5.0 - z * 4.0 + 20.0, 4);
                // and some spots where there is no edge
                max((n * 0.11 - edge * m.k) * 25.0, (n - 0.66) * 12.0)
            }
            // where the pattern has color 2
            Shine::Inlay => {
                let d = [0, 1, 2].map(|i| m.b[i] - m.a[i]);
                crate::dot([0, 1, 2].map(|i| c[i] - m.a[i]), d) / max(crate::dot(d, d), 1e-6)
            }
        };
        cl(w, 0.0, 1.0) * m.much
    }
    /// Snow, dust or moss on a surface: its color, and how much of it there is, from 0 to 1. `hy` is how much the surface
    /// faces up. It has ragged edges, and with less of it there is only some where it is flat
    pub(crate) fn lying(&self, at: &At, hy: f64) -> (V3, f64) {
        let m = &at.o.m;
        let [x, y, z] = at.place();
        let n = self.fbm(x * 1.7 + y * 1.1 + 20.0, z * 1.7 - y * 1.3 + 20.0, 5) - 0.47;
        let fine = self.noise(x * 21.0 + y * 13.0 + 40.0, z * 21.0 - y * 17.0 + 40.0);
        let (c, sharp, grain) = match m.cover {
            Cover::Snow => ([0.94, 0.96, 1.0], 7.0, 0.04),
            Cover::Moss => (mix([0.15, 0.22, 0.07], [0.42, 0.5, 0.17], cl(0.5 + n * 1.5, 0.0, 1.0)), 6.0, 0.55),
            _ => ([0.5, 0.43, 0.33], 2.0, 0.2),
        };
        let edge = 1.05 - 0.9 * m.lay + n * 1.5 + (fine - 0.5) * 0.25;
        (scale(c, 1.0 - grain * fine), cl((hy - edge) * sharp, 0.0, 1.0) * min(m.lay * 8.0, 1.0))
    }
    /// The color of a thin film of oil or soap, which is not as thick everywhere. `face` is 1 where the eye looks straight
    /// at it, and the light goes a shorter way in it there than it does to the side
    pub(crate) fn film(&self, at: &At, face: f64) -> V3 {
        let [x, y, z] = at.place();
        let thick = 1.1 + 2.4 * self.fbm(x * 0.9 + z * 0.6 + 20.0, y * 0.9 - z * 0.5 + 20.0, 3);
        let way = thick * (1.0 - (1.0 - face * face) / 1.77).sqrt();
        [1.0, 1.22, 1.5].map(|f| 0.5 - 0.5 * (2.0 * PI * way * f).cos())
    }
    /// Puts the paint and the logo on top of color c. Also tells how solid they are there
    pub(crate) fn stamp(&self, at: &At, c: V3) -> (V3, f64) {
        let (c, under) = self.painted(at, c);
        let Some(g) = &at.o.m.logo else { return (c, under) };
        let on = |a: [f64; 4]| a[0] * at.l[0] + a[1] * at.l[1] + a[2] * at.l[2] + a[3];
        let (u, v) = (on(g.u), on(g.v));
        if !(0.0..=1.0).contains(&u) || !(0.0..=1.0).contains(&v) || crate::dot(g.n, at.q) < 0.05 * len(at.q) {
            return (c, under);
        }
        let (t, s) = self.pics[g.pic].texel(u, v);
        // printed on cloth, the threads still show
        let cloth = matches!(at.o.m.tex, Tex::Weave | Tex::Denim | Tex::Knit);
        let f = if cloth { s * (1.0 - 0.45 * self.thread(at, at.place())) } else { s };
        ([0, 1, 2].map(|i| c[i] * (1.0 - s) + t[i] * f), 1.0 - (1.0 - s) * (1.0 - under))
    }
    /// tex(): the color of the material. `hy` is how much the surface faces up
    pub(crate) fn tex(&self, at: &At, hy: f64) -> V3 {
        let m = &at.o.m;
        let k = m.k;
        let [lx, ly, lz] = at.l;
        let p = at.place();
        let [x, y, z] = p;
        let bit = |v: i64| (v & 1) as f64;
        let t = match m.tex {
            Tex::Plain => 0.0,
            Tex::Marble => {
                let f = 9.0 * self.fbm(x * 1.5 + z + 20.0, y * 1.5 + 20.0, 5);
                (1.0 - cl(((x + z) * 3.0 + y * 2.2 + f).sin().abs() * 2.4, 0.0, 1.0)) * 0.75
            }
            Tex::Wood => {
                let b = z + 0.35;
                let r = (x * x + b * b).sqrt() * 7.0 + 2.2 * self.fbm(x + 9.0, y * 0.7 + z + 9.0, 3);
                let t = part(r);
                let t = if t < 0.8 { t / 0.8 } else { (1.0 - t) * 5.0 };
                t * 0.8 + 0.2 * self.noise(x * 28.0, y * 2.5 + z * 3.0)
            }
            Tex::Check if at.ball() => {
                let l = or1(len(at.l));
                bit(floor((lx.atan2(lz) / PI + 1.0) * 6.0 * k) + floor((cl(ly / l, -1.0, 1.0).acos() / PI) * 6.0 * k))
            }
            Tex::Check => bit(p.iter().map(|v| floor(v * 2.0 + 1e-3 + 50.0)).sum()),
            Tex::Stripes => bit(floor(y * 4.0 + 100.001)),
            Tex::Fade => cl(0.5 - ly * 0.5 * k, 0.0, 1.0),
            Tex::Brick | Tex::Tiles => {
                let brick = m.tex == Tex::Brick;
                let [a, c] = self.across(at, p);
                let v = c * if brick { 4.0 } else { 2.0 };
                let j = floor(v);
                let u = a * 2.0 + if brick { 0.5 * bit(j) } else { 0.0 };
                let (gu, gv, f) = if brick { (0.05, 0.1, 0.35) } else { (0.04, 0.04, 0.12) };
                // color 2 between them, and no two are quite the same
                if part(u) < gu || part(v) < gv { 1.0 } else { self.dice(floor(u), j) * f }
            }
            Tex::Rust => {
                cl((self.fbm(x * 2.0 + z + 30.0, y * 2.0 + z * 0.7 + 30.0, 5) - 0.42) * 6.0, 0.0, 1.0)
                    * (0.7 + 0.3 * self.noise(x * 17.0 + z * 9.0 + 60.0, y * 17.0 - z * 5.0 + 60.0))
            }
            Tex::Carbon => {
                // threads that go over two and under two
                let [a, c] = self.across(at, p);
                let (u, v) = (a * 12.0, c * 12.0);
                let over = (floor(u) + floor(v)) & 3 < 2;
                1.0 - (if over { 1.0 } else { 0.5 }) * (part(if over { v } else { u }) * PI).sin()
            }
            Tex::Circuit => {
                let [a, c] = self.across(at, p);
                let (i, j) = (floor(a * 4.0), floor(c * 4.0));
                let (u, v) = (part(a * 4.0) - 0.5, part(c * 4.0) - 0.5);
                // the squares that share a side agree on whether a line crosses it
                let r = self.dice(i, j) > 0.5;
                let l = self.dice(i - 1, j) > 0.5;
                let up = self.dice(i + 91, j + 37) > 0.5;
                let b = self.dice(i + 91, j + 36) > 0.5;
                let d = (u * u + v * v).sqrt();
                let line = (v.abs() < 0.07 && (if u > 0.0 { r } else { l }))
                    || (u.abs() < 0.07 && (if v > 0.0 { up } else { b }));
                // a line that ends gets a ring to solder in
                let end = r as u8 + l as u8 + up as u8 + b as u8 == 1 && d < 0.22;
                (if end { d > 0.09 } else { line }) as u8 as f64
            }
            Tex::Weave | Tex::Denim | Tex::Knit => self.thread(at, p),
            Tex::Fans => {
                // rows of fans, each half a fan to the side of the one below, which covers it
                let [a, c] = self.across(at, p);
                let row = floor(c * 2.0);
                let fan = |n: i64| {
                    let half = 0.5 * bit(n);
                    let (x, y) = (part(a - half) - 0.5, c - n as f64 * 0.5);
                    (x, y, (x * x + y * y).sqrt() * 2.0)
                };
                let (x, y, d) = Some(fan(row)).filter(|f| f.2 < 1.0).unwrap_or_else(|| fan(row + 1));
                // 8 ribs on the half that is up, with the same width all the way
                let rib = part(x.atan2(y) / PI * 8.0) - 0.5;
                (d > 0.93 || (d - 0.8).abs() < 0.025 || (d < 0.8 && (0.5 - rib.abs()) * d < 0.08)) as u8 as f64
            }
            Tex::Burst => {
                // rays from the middle of the lower side of each square, and half a sun there
                let [a, c] = self.across(at, p);
                let (x, y) = (part(a) - 0.5, part(c));
                let d = (x * x + y * y).sqrt();
                if d < 0.22 { (d < 0.18) as u8 as f64 } else { bit(floor(x.atan2(y) / PI * 15.0 + 0.5)) }
            }
            Tex::Steps => {
                let [a, c] = self.across(at, p);
                bit(floor((part(c) + ((part(a) - 0.5).abs() * 8.0).floor() / 8.0) * 4.0))
            }
            Tex::Lines => {
                // diamonds of a wide and a narrow line, with one more through the middle
                let [a, c] = self.across(at, p);
                let (x, y) = ((part(a) - 0.5).abs(), (part(c) - 0.5).abs());
                let m = x + y;
                (m > 0.475 && m < 0.525 || (m - 0.41).abs() < 0.016 || (x < 0.016 && m < 0.41)) as u8 as f64
            }
            Tex::Granite => cl(
                (self.noise(x * 13.0 + z * 7.0, y * 13.0 + z * 5.0) * 0.6
                    + self.noise(x * 29.0 + z * 11.0, y * 29.0 - z * 17.0) * 0.6
                    - 0.25)
                    * 1.5,
                0.0,
                1.0,
            ),
            Tex::Clouds => cl((self.fbm(x * 2.0 + z + 9.0, y * 2.4 + z * 0.6 + 4.0, 5) - 0.4) * 4.0, 0.0, 1.0),
            Tex::Water => {
                let n = self.noise(x * 4.0 + z * 2.0 + 9.0, y * 5.0 + 7.0)
                    + self.noise(x * 7.0 - z * 3.0 + 40.0, y * 3.0 + z * 6.0 + 30.0);
                let t = cl(1.0 - (n - 1.0).abs() * 4.0, 0.0, 1.0);
                t * (t * 0.8)
            }
            Tex::Fire => {
                let f = self.fbm(x * 5.0 + z * 3.0 + 20.0, y * 2.2 - z + 20.0, 4);
                cl(ly * 0.55 + 0.5 + (f - 0.47) * 2.2, 0.0, 1.0)
            }
            Tex::Lava => {
                let f = self.fbm(x * 1.8 + z + 20.0, y * 1.8 - z * 1.3 + 20.0, 4);
                cl(1.15 - (f - 0.47).abs() * 14.0, 0.0, 1.0)
            }
            Tex::Ground => {
                // low ground, rock on slopes and high up, and snow at the top where it can lie
                let w = self.fbm(x * 1.3 + z * 0.3 + 20.0, z * 1.3 - y * 0.7 + 20.0, 4) - 0.47;
                let h = ly * 0.5 + 0.5 + w * 0.3;
                let p = max(cl((0.74 - hy + w * 0.4) * 5.0, 0.0, 1.0), cl((h - m.rock) * 7.0, 0.0, 1.0));
                let q = if m.snow < 1.0 {
                    cl((h - m.snow) * 9.0, 0.0, 1.0) * cl((hy - 0.5) * 6.0, 0.0, 1.0)
                } else {
                    0.0
                };
                // not quite the same color everywhere
                let l = 0.8 + 0.25 * self.noise(x * 9.0 + y * 5.0 + 40.0, z * 9.0 - y * 4.0 + 40.0) + 0.5 * w;
                let c = mix(m.a, m.b, p);
                return [0, 1, 2].map(|i| c[i] * (1.0 - q) * l + m.c[i] * q);
            }
            Tex::Own => {
                if let Some(pic) = self.meshes.get(at.o.mesh).and_then(|m| m.pic.as_ref()) {
                    let c = pic.texel(at.uv[0], at.uv[1]).0;
                    return [0, 1, 2].map(|i| c[i] * m.a[i]);
                }
                0.0
            }
            Tex::Text | Tex::Chart | Tex::Ticker => m.img.map_or(0.0, |i| self.screen(at, &self.pics[i])),
            Tex::Image => {
                if let Some(pic) = m.img.map(|i| &self.pics[i]) {
                    return self.image(at, pic);
                }
                0.0
            }
        };
        mix(m.a, m.b, t)
    }
    // the place in a picture that fills each side, or goes around what is round
    fn spot(&self, at: &At) -> (f64, f64) {
        let [lx, ly, lz] = at.l;
        if at.ball() {
            ((-lx).atan2(lz) / PI + 0.5, cl(ly / or1(len(at.l)), -1.0, 1.0).acos() / PI)
        } else if at.side() {
            (-lx.atan2(-lz) / PI + 0.5, 0.5 - ly / 2.0)
        } else {
            match axis(at.q) {
                1 => (lx / 2.0 + 0.5, 0.5 - lz / 2.0),
                0 => ((if at.q[0] > 0.0 { lz } else { -lz }) / 2.0 + 0.5, 0.5 - ly / 2.0),
                _ => ((if at.q[2] > 0.0 { -lx } else { lx }) / 2.0 + 0.5, 0.5 - ly / 2.0),
            }
        }
    }
    // How much of color 2 a screen has there: see models/screen.rs
    fn screen(&self, at: &At, pic: &Pic) -> f64 {
        let ((u, v), s, m) = (self.spot(at), at.s, &at.o.m);
        let n = pic.w as f64;
        let [x, y] = [u, v].map(|v| part((v - 0.5) * m.k + 0.5) * n);
        let (x, y) = match m.tex {
            Tex::Text => {
                // with a dark edge around it
                let [x, y] = [x, y].map(|v| v * 1.08 - n * 0.04);
                if !(0.0..n).contains(&x) || !(0.0..n).contains(&y) {
                    return 0.0;
                }
                (x, (y + m.run) % n)
            }
            Tex::Chart => ((x + m.run) % n, y),
            _ => {
                // one line of letters, as wide as they should be, with a little room above and below
                let y = y / n * 10.0 - 1.5;
                if !(0.0..8.0).contains(&y) {
                    return 0.0;
                }
                let wide = if at.ball() || at.side() {
                    PI * (s[0] + s[2]) / 2.0 / s[1]
                } else {
                    match axis(at.q) {
                        1 => s[0] / s[2],
                        0 => s[2] / s[1],
                        _ => s[0] / s[1],
                    }
                };
                let x = part(((u - 0.5) * m.k * wide * 10.0 + m.run) / (n * n / 8.0)) * (n * n / 8.0);
                (x % n, (x / n).floor() * 8.0 + y)
            }
        };
        let side = |v: f64| (v as usize).min(pic.w - 1);
        pic.d[(side(y) * pic.w + side(x)) * 4] as f64 / 255.0
    }
    fn image(&self, at: &At, pic: &Pic) -> V3 {
        let (u, v) = self.spot(at);
        let put = |v: f64, n: usize| (part((v - 0.5) * at.o.m.k + 0.5) * n as f64) as usize % n;
        let i = (put(v, pic.h) * pic.w + put(u, pic.w)) * 4;
        [0, 1, 2].map(|c| pic.d[i + c] as f64 / 255.0)
    }
    // The height of a bump pattern at x, y, z
    fn height(&self, at: &At, [x, y, z]: V3) -> f64 {
        let m = &at.o.m;
        match m.bump {
            Bump::None => 0.0,
            Bump::Scratches => {
                // thin broken lines in three directions
                let mut h = 0.0;
                for i in 0..3 {
                    let i = i as f64;
                    let (s, c) = ((i * 1.1 + 0.3).sin(), (i * 1.1 + 0.3).cos());
                    let p = x * c + y * s + z * 0.7;
                    let q = y * c - x * s + z * 0.5;
                    h -= cl(1.0 - (self.noise(p * 9.0 + i * 31.0, q * 0.7 + i * 17.0) - 0.5).abs() * 8.0, 0.0, 1.0)
                        * cl((self.noise(q * 1.3 + i * 13.0, p * 2.0 + 50.0) - 0.45) * 6.0, 0.0, 1.0);
                }
                h * 0.008
            }
            // ridges that run up and down
            Bump::Bark => {
                (0.5 - (self.noise(x * 6.0 + y * 0.4 + 20.0, z * 6.0 + y * 0.9 + 20.0) - 0.5).abs()
                    + 0.35 * self.noise(x * 15.0 + y * 2.0 + 5.0, z * 15.0 - y * 3.0 + 40.0))
                    * 0.16
            }
            // wide and soft, mostly hanging down
            Bump::Folds => {
                (self.noise(x * 1.7 + z * 1.3 + y * 0.4 + 20.0, y * 0.5 - z * 0.4 + 20.0)
                    + 0.4 * self.noise(x * 3.1 - z * 2.3 - y * 0.9 + 50.0, y * 1.1 + z * 0.8 + 50.0))
                    * 0.3
            }
            // rows that overlap like roof tiles, around round shapes or flat on the others
            Bump::Scales => {
                let s = at.s;
                let ball = at.ball();
                let (mut u, mut v) = if ball || at.side() {
                    let p = [x / s[0], y / s[1], z / s[2]];
                    // a whole number around, so there is no seam
                    (
                        (p[0].atan2(p[2]) / PI) * max(2.0, ((s[0] + s[2]) * m.k * 4.0 + 0.5).floor()),
                        if ball { cl(p[1] / or1(len(p)), -1.0, 1.0).asin() * s[1] * 5.0 } else { y * 5.0 },
                    )
                } else {
                    let [u, v] = [[z, y], [x, z], [x, y]][axis(at.q)];
                    (u * 5.0, v * 5.0)
                };
                let j = floor(v);
                u += 0.5 * (j & 1) as f64;
                u -= u.floor() + 0.5;
                v -= j as f64 + 2.0 * u * u;
                if v < 0.0 {
                    // below the round edge the row underneath shows
                    u = 0.5 - u.abs();
                    v = 1.0 + v + 2.0 * (0.5 - u) * (0.5 - u) - 2.0 * u * u;
                }
                (1.0 - v / 1.5 - u * u) * 0.1
            }
        }
    }
    /// bump(): how the bumps tilt the surface, as a direction to take from the normal
    pub(crate) fn bump(&self, at: &At) -> V3 {
        let p = at.place();
        let e = 0.005;
        let h = self.height(at, p);
        let f = (2.0 * at.o.m.rise) / e;
        let a = [0, 1, 2].map(|i| {
            let mut q = p;
            q[i] += e;
            (self.height(at, q) - h) * f
        });
        let l = min(1.0, 1.2 / or1(len(a))); // edges of scales are steep
        turn(&at.r, a).map(|v| v * l)
    }
}
