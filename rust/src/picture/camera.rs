//! From rays to pixels: eye(), rows() and crisp()
use crate::{PI, V3, World, along, cl, dot, len, max, min, part, scale, trace::Tracer};
use std::{
    collections::HashMap,
    sync::atomic::{AtomicBool, Ordering::Relaxed},
};

/// See cam()
#[derive(Clone, Copy)]
pub struct Cam {
    pub e: V3,
    pub f: V3,
    pub r: V3,
    pub u: V3,
    pub h: f64,
    pub v: f64,
    pub lens: f64,
    pub focus: f64,
}
impl Cam {
    pub fn read(v: &[f64; 16]) -> Cam {
        let v3 = |i| [v[i], v[i + 1], v[i + 2]];
        Cam { e: v3(0), f: v3(3), r: v3(6), u: v3(9), h: v[12], v: v[13], lens: v[14], focus: v[15] }
    }
    // the way to `to`, where t goes from 0 to 1
    fn between(&self, to: &Cam, t: f64) -> Cam {
        let mid = |a: f64, b: f64| a + (b - a) * t;
        Cam {
            e: crate::mix(self.e, to.e, t),
            f: crate::mix(self.f, to.f, t),
            r: crate::mix(self.r, to.r, t),
            u: crate::mix(self.u, to.u, t),
            h: mid(self.h, to.h),
            v: mid(self.v, to.v),
            lens: mid(self.lens, to.lens),
            focus: mid(self.focus, to.focus),
        }
    }
    fn ray(&self, u: f64, v: f64) -> V3 {
        let d = [
            self.f[0] + u * self.h * self.r[0] + v * self.v * self.u[0],
            self.f[1] + v * self.v * self.u[1],
            self.f[2] + u * self.h * self.r[2] + v * self.v * self.u[2],
        ];
        scale(d, 1.0 / len(d))
    }
}
/// What to draw: lines y0 to y1 of a picture that is w x h, and x0 to x1 of each
pub struct Job {
    pub cam: Cam,
    /// where the camera is when the shutter closes, if it moves
    pub to: Option<Cam>,
    /// from here on fewer rays will do, or 0
    pub smart: f64,
    /// from here on soft shadows get fewer rays, see Tracer, or 0
    pub quick: f64,
    /// rays for a lens, or 0 for the usual number
    pub n: usize,
    pub w: usize,
    pub h: usize,
    pub x0: usize,
    pub x1: usize,
    pub y0: usize,
    pub y1: usize,
    /// how many times light may bounce, `MD`
    pub deep: usize,
    pub sharp: bool,
    pub aa: usize,
}
/// The lines: 4 numbers for each pixel, and one for how much it shines in the bloom
#[derive(Default)]
pub struct Picture {
    pub d: Vec<u8>,
    pub hot: Vec<u8>,
}
struct Eye<'a> {
    t: Tracer<'a>,
    job: &'a Job,
    way: Vec<Cam>,
}
// red, green, blue, how solid and how much it shines
type Dot = [f64; 5];

impl Eye<'_> {
    // What the camera sees at u, v. With a lens it is the average of rays from a small disc that
    // meet where the picture is in focus. If the camera moves, they are spread over that time
    fn look(&mut self, u0: f64, v0: f64, n: usize) -> Dot {
        let c = &self.job.cam;
        let mut k = c;
        let mut q = c.ray(u0, v0);
        if c.lens == 0.0 && self.way.is_empty() {
            self.t.trace(c.e, q, 0);
            return self.dot();
        }
        let any = part((q[0] * 1289.898 + q[1] * 7823.3 + q[2] * 3771.9).sin() * 43758.5453);
        let turn = any * 2.0 * PI;
        let mut sum = [0.0; 5];
        let (mut lo, mut hi, mut i) = (9.0, -9.0, 0);
        while i < n {
            // ponytail: if the middle and 7 rays around the rim are about as bright, the rest
            // are skipped, so something very thin and blurry can get lost
            if i == 8 && hi - lo < 0.04 {
                break;
            }
            if !self.way.is_empty() {
                // steps of 17 put the first 8 rays evenly over the time, for 12 and 24 rays
                k = &self.way[((((i * 17) % n) as f64 + any) / n as f64 * 64.0) as usize];
                q = k.ray(u0, v0);
            }
            let far = k.focus / dot(q, k.f);
            let j = if i > 0 { (n - i) as f64 } else { 0.0 };
            let s = ((j + 0.5) / n as f64).sqrt() * k.lens * 0.3;
            let a = j * 2.39996 + turn;
            let (u, v) = (a.cos() * s, a.sin() * s);
            let o = [
                k.e[0] + k.r[0] * u + k.u[0] * v,
                max(k.e[1] + k.u[1] * v, 0.02), // stay above the floor
                k.e[2] + k.r[2] * u + k.u[2] * v,
            ];
            let d = crate::sub(along(k.e, q, far), o);
            let l = len(d);
            self.t.trace(o, d.map(|v| v / l), 0);
            let p = self.dot();
            for m in 0..5 {
                sum[m] += p[m];
            }
            let bright = p[0] + p[1] + p[2] + p[3];
            lo = min(lo, bright);
            hi = max(hi, bright);
            i += 1;
        }
        sum.map(|v| v / i as f64)
    }
    fn dot(&self) -> Dot {
        let [r, g, b] = self.t.c.map(|v| cl(v, 0.0, 1.0));
        [r, g, b, self.t.al, self.t.shine()]
    }
    fn usual(&self) -> usize {
        if self.job.n > 0 {
            self.job.n
        } else if self.job.cam.lens != 0.0 {
            24
        } else {
            12
        }
    }
    // the ray through x, y, counted in pixels
    fn shoot(&mut self, x: f64, y: f64, n: usize) -> Dot {
        self.look((x / self.job.w as f64) * 2.0 - 1.0, 1.0 - (y / self.job.h as f64) * 2.0, n)
    }
    // One ray for each pixel in line y, kept in `cen`. With `smart` only every other pixel on
    // every other line gets one at first. The ones between them do if those around them differ
    fn line(&mut self, y: usize, cen: &mut HashMap<usize, Vec<f32>>) {
        if cen.contains_key(&y) {
            return;
        }
        let &Job { w, h, x0, x1, smart, .. } = self.job;
        let mut l = vec![0f32; w * 5];
        // also the pixels beside the ones to draw, to find the edges
        let from = x0.saturating_sub(1) & !1;
        let to = min_of(x1 + 2, w);
        let odd = y & 1 == 1;
        // the last line and pixel have nothing after them to compare with, and the thin
        // lines of a grid would get gaps
        let skip = smart != 0.0 && !matches!(self.t.w.scene.fl, crate::scene::Floor::Grid | crate::scene::Floor::Neon) && (!odd || y < h - 1);
        if skip && odd {
            self.line(y - 1, cen);
            self.line(y + 1, cen);
        }
        let usual = self.usual();
        let mut put = |x: usize, l: &mut [f32]| {
            let p = self.shoot(x as f64 + 0.5, y as f64 + 0.5, usual);
            for (a, b) in l[x * 5..x * 5 + 5].iter_mut().zip(p) {
                *a = b as f32;
            }
        };
        if !skip || !odd {
            // on even lines every other pixel first, since the rest are compared with them
            for x in (from..to).step_by(if skip { 2 } else { 1 }) {
                put(x, &mut l);
            }
        }
        if skip {
            let (first, step) = if odd { (from, 1) } else { (from + 1, 2) };
            for x in (first..to).step_by(step) {
                // the average of the rays around x, if they are about the same
                let a = (x & !1) * 5;
                let b = a + (x & 1) * 10;
                let around = (b < w * 5)
                    .then(|| {
                        let (p, q) = if odd { (&cen[&(y - 1)], &cen[&(y + 1)]) } else { (&l, &l) };
                        let mut mean = [0f32; 5];
                        for k in 0..5 {
                            let v = [p[a + k], p[b + k], q[a + k], q[b + k]].map(f64::from);
                            if max(max(v[0], v[1]), max(v[2], v[3])) - min(min(v[0], v[1]), min(v[2], v[3])) > 0.02 {
                                return None;
                            }
                            mean[k] = ((v[0] + v[1] + v[2] + v[3]) / 4.0) as f32;
                        }
                        Some(mean)
                    })
                    .flatten();
                match around {
                    Some(m) => l[x * 5..x * 5 + 5].copy_from_slice(&m),
                    None => put(x, &mut l),
                }
            }
        }
        cen.insert(y, l);
    }
}
fn min_of(a: usize, b: usize) -> usize {
    if a < b { a } else { b }
}
fn byte(v: f64) -> f64 {
    if v <= 0.0 { 0.0 } else if v >= 1.0 { 255.0 } else { (v.powf(0.92) * 255.0).floor() }
}
// Puts a pixel in the picture. If it is not solid, the color is already multiplied by how solid
// it is; render() divides again when everything else is done
fn put(im: &mut Picture, k: usize, p: Dot) {
    let a = p[3];
    let solid = a > 0.999;
    let f = if solid { 1.0 } else { a };
    for c in 0..3 {
        let v = if solid {
            byte(p[c])
        } else if a == 0.0 {
            0.0
        } else {
            byte(p[c] / a) * f
        };
        im.d[k * 4 + c] = v.round_ties_even() as u8;
    }
    im.d[k * 4 + 3] = (f * 255.0).round_ties_even() as u8;
    im.hot[k] = (p[4] * 255.0) as u8;
}
// the places of the extra rays inside a pixel for each edge smoothing setting, `aa` in OPT
fn places(aa: usize) -> Vec<[f64; 2]> {
    match aa {
        2 => vec![[0.375, 0.125], [0.875, 0.375], [0.625, 0.875], [0.125, 0.625]],
        4 | 8 => {
            let at = |i: usize| (i as f64 + 0.5) / aa as f64;
            (0..aa * aa).map(|i| [at(i % aa), at(i / aa)]).collect()
        }
        _ => vec![],
    }
}

/// Draws one strip of a picture. A line is the same however the picture is split. The rest of the lines
/// are left empty when `stop` turns true
pub fn draw(w: &World, job: &Job, stop: &AtomicBool) -> Picture {
    let mut t = Tracer::new(w, job.deep);
    t.quick = job.quick;
    if job.smart != 0.0 {
        t.far_off = job.smart;
    }
    let way = job.to.map(|to| (0..64).map(|i| job.cam.between(&to, (i as f64 + 0.5) / 64.0)).collect());
    let mut eye = Eye { t, job, way: way.unwrap_or_default() };
    let size = job.w * (job.y1 - job.y0);
    let mut im = Picture { d: vec![0; size * 4], hot: vec![0; size] };
    let usual = eye.usual();
    if !job.sharp {
        let aa = job.aa;
        for y in job.y0..job.y1 {
            if stop.load(Relaxed) {
                break;
            }
            for x in job.x0..job.x1 {
                let mut sum = [0.0; 5];
                for i in 0..aa * aa {
                    let at = |v: usize, i: usize| v as f64 + (i as f64 + 0.5) / aa as f64;
                    let p = eye.shoot(at(x, i % aa), at(y, i / aa), usual);
                    for m in 0..5 {
                        sum[m] += p[m];
                    }
                }
                let n = 1.0 / (aa * aa) as f64;
                put(&mut im, (y - job.y0) * job.w + x, sum.map(|v| v * n));
            }
        }
        return im;
    }
    // One ray per pixel, then more only where neighbors differ (edges, tiles, reflections)
    let more = places(job.aa);
    // blur has smoothed the edge already, so fewer rays will do
    let few = if job.to.is_some() {
        4
    } else if job.smart != 0.0 && job.cam.lens != 0.0 {
        8
    } else {
        usual
    };
    let mut cen = HashMap::new();
    for y in job.y0..job.y1 {
        if stop.load(Relaxed) {
            break;
        }
        let (up, down) = (y.saturating_sub(1), min_of(y + 1, job.h - 1));
        for l in [up, y, down] {
            eye.line(l, &mut cen);
        }
        let (above, me, below) = (&cen[&up], &cen[&y], &cen[&down]);
        for x in job.x0..job.x1 {
            let i = x * 5;
            let a = if x > 0 { i - 5 } else { i };
            let b = if x < job.w - 1 { i + 5 } else { i };
            let edge = !more.is_empty()
                && (0..4).any(|k| {
                    let v = me[i + k] as f64;
                    [me[a + k], me[b + k], above[i + k], below[i + k]].iter().any(|&w| (v - w as f64).abs() > 0.05)
                });
            let mut p: Dot = std::array::from_fn(|k| me[i + k] as f64);
            if edge {
                for [u, v] in &more {
                    let q = eye.shoot(x as f64 + u, y as f64 + v, few);
                    for m in 0..5 {
                        p[m] += q[m];
                    }
                }
                p = p.map(|v| v / (more.len() + 1) as f64);
            }
            put(&mut im, (y - job.y0) * job.w + x, p);
        }
        if y > 0 {
            cen.remove(&(y - 1));
        }
    }
    im
}
