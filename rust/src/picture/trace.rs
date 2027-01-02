//! What a ray hits, and the light there
use crate::{
    E, PI, V3, World, along, cl, dot, len, max, min, mix, part, scale,
    scene::{Bump, Cone, Cover, Floor, Lamp, Obj, Shape, Shine, Solids, Spot},
    sky::{fbm, noise},
    sub,
    surface::At,
    turn, unturn,
};

const BOX: [V3; 6] =
    [[1., 0., 0.], [-1., 0., 0.], [0., 1., 0.], [0., -1., 0.], [0., 0., 1.], [0., 0., -1.]];
const PYR: [V3; 5] = [[0., -1., 0.], [2., 1., 0.], [-2., 1., 0.], [0., 1., 2.], [0., 1., -2.]];
const OCTA: [V3; 8] = [
    [1., 1., 1.], [1., 1., -1.], [1., -1., 1.], [1., -1., -1.],
    [-1., 1., 1.], [-1., 1., -1.], [-1., -1., 1.], [-1., -1., -1.],
];

/// loc(): how far away the shape is for a ray in its own space, and which way it faces there.
/// 1e9 is a miss
fn loc(shape: Shape, o: V3, d: V3) -> (f64, V3) {
    const MISS: (f64, V3) = (1e9, [0.0; 3]);
    let [ox, oy, oz] = o;
    let [dx, dy, dz] = d;
    match shape {
        Shape::Mesh => MISS,
        Shape::Sphere => {
            let a = dot(d, d);
            let b = dot(o, d);
            let det = b * b - a * (dot(o, o) - 1.0);
            if det < 0.0 {
                return MISS;
            }
            let q = det.sqrt();
            let mut t = (-b - q) / a;
            if t < E {
                t = (-b + q) / a;
            }
            if t < E { MISS } else { (t, along(o, d, t)) }
        }
        Shape::Box => flat(&BOX, o, d),
        Shape::Pyr => flat(&PYR, o, d),
        Shape::Octa => flat(&OCTA, o, d),
        Shape::Torus => {
            let far = |t: f64| {
                let [x, y, z] = along(o, d, t);
                let a = (x * x + z * z).sqrt() - 0.72;
                let b = y * 0.28;
                (a * a + b * b).sqrt() - 0.28
            };
            let b28 = dy * 0.28;
            let l = (dx * dx + b28 * b28 + dz * dz).sqrt();
            let a = dx * dx + dy * dy * 0.0784 + dz * dz;
            let b = ox * dx + oy * dy * 0.0784 + oz * dz;
            let det = b * b - a * (ox * ox + oy * oy * 0.0784 + oz * oz - 1.002);
            if det < 0.0 {
                return MISS;
            }
            let q = det.sqrt();
            let end = (-b + q) / a;
            let mut t = max(E * 4.0, (-b - q) / a);
            if end < t {
                return MISS;
            }
            let sign = if far(t) < 0.0 { -1.0 } else { 1.0 };
            for _ in 0..70 {
                if t >= end + 0.01 {
                    break;
                }
                let d1 = sign * far(t);
                if d1 < 4e-4 {
                    let [x, y, z] = along(o, d, t);
                    let l = (x * x + z * z).sqrt();
                    let f = (l - 0.72) / l;
                    return (t, [x * f, y * 0.0784, z * f]);
                }
                t += d1 / l;
            }
            MISS
        }
        Shape::Cyl | Shape::Cone => {
            let cone = shape == Shape::Cone;
            let (k, dk) = if cone { ((1.0 - oy) / 2.0, -dy / 2.0) } else { (1.0, 0.0) };
            let a = dx * dx + dz * dz - dk * dk;
            let b = ox * dx + oz * dz - k * dk;
            let det = b * b - a * (ox * ox + oz * oz - k * k);
            let mut best = MISS;
            if det >= 0.0 && a.abs() > 1e-12 {
                let q = det.sqrt();
                for t in [(-b - q) / a, (-b + q) / a] {
                    let y = oy + t * dy;
                    if t > E && t < best.0 && (-1.0..=1.0).contains(&y) {
                        best = (t, [ox + t * dx, if cone { (1.0 - y) / 4.0 } else { 0.0 }, oz + t * dz]);
                    }
                }
            }
            for &y in if cone { &[-1.0][..] } else { &[-1.0, 1.0] } {
                let t = (y - oy) / dy;
                let (x, z) = (ox + t * dx, oz + t * dz);
                if t > E && t < best.0 && x * x + z * z <= 1.0 {
                    best = (t, [0.0, y, 0.0]);
                }
            }
            best
        }
    }
}
// shapes with flat sides
fn flat(sides: &[V3], o: V3, d: V3) -> (f64, V3) {
    let (mut a, mut b) = (-1e9, 1e9);
    let (mut ia, mut ib) = ([0.0; 3], [0.0; 3]);
    for &p in sides {
        let dn = dot(p, d);
        let e = 1.0 - dot(p, o);
        if dn.abs() < 1e-12 {
            if e < 0.0 {
                return (1e9, ia);
            }
            continue;
        }
        let t = e / dn;
        if dn < 0.0 {
            if t > a {
                a = t;
                ia = p;
            }
        } else if t < b {
            b = t;
            ib = p;
        }
    }
    if a > b || b < E {
        (1e9, ia)
    } else if a > E {
        (a, ia)
    } else {
        (b, ib)
    }
}
// What a ray hits of shape q before `far`: 1 more than the number of the triangle, or 1 if it has none, and 0 for nothing.
// With `only`, a model is just that triangle
#[inline(always)]
fn covers(w: &World, stk: &mut [usize; 128], q: &Obj, o: V3, d: V3, far: f64, only: Option<usize>) -> usize {
    let a = unturn(&q.r, sub(o, q.p));
    let a = [a[0] / q.s[0], a[1] / q.s[1], a[2] / q.s[2]];
    let e = unturn(&q.r, d);
    let e = [e[0] / q.s[0], e[1] / q.s[1], e[2] / q.s[2]];
    if q.shape != Shape::Mesh {
        return (loc(q.shape, a, e).0 < far) as usize;
    }
    let m = &w.meshes[q.mesh];
    match only {
        Some(i) => m.meets(i, a, e, far) as usize,
        None => m.hit(stk, a, e, far, true).map_or(0, |h| h.tri / 9 + 1),
    }
}
// What some shadow rays can hit, if it is only a few of the shapes that stand by themselves
#[derive(Default)]
struct Maybe {
    id: [usize; 8],
    n: usize,
    glass: usize,
    /// there is more than this
    many: bool,
}
impl Maybe {
    // Adds shape i, and tells if there is no room for more. Light through three or more pieces of glass could get another last
    // digit in another order
    fn full(&mut self, i: usize, q: &Obj) -> bool {
        self.glass += (q.m.glass != 0.0) as usize;
        self.many = self.n == self.id.len() || self.glass > 2;
        if !self.many {
            self.id[self.n] = i;
            self.n += 1;
        }
        self.many
    }
}
// Can any of the rays in c hit shape q? It may say yes when none of them do, but never no when one does
fn reaches(q: &Obj, c: &Cone) -> bool {
    if c.misses(q.p, q.br) {
        return false;
    }
    // what stands on a shape and looks away from it is not in its shadow
    let a = unturn(&q.r, sub(c.o, q.p));
    let a = [a[0] / q.s[0], a[1] / q.s[1], a[2] / q.s[2]];
    let leaves = |n: V3, over: f64| c.leaves(turn(&q.r, [n[0] / q.s[0], n[1] / q.s[1], n[2] / q.s[2]]), over);
    let past = |sides: &[V3]| sides.iter().any(|n| leaves(*n, dot(*n, a) - 1.0));
    !match q.shape {
        Shape::Sphere => leaves(a, dot(a, a) - 1.0),
        Shape::Box => past(&BOX),
        Shape::Pyr => past(&PYR),
        Shape::Octa => past(&OCTA),
        Shape::Cyl => past(&BOX[2..4]) || leaves([a[0], 0.0, a[2]], a[0] * a[0] + a[2] * a[2] - 1.0),
        Shape::Cone => past(&BOX[3..4]),
        Shape::Torus | Shape::Mesh => false,
    }
}
// Does a ray miss the ball with squared radius br around p, or meet something nearer first?
fn past(o: V3, d: V3, br: f64, far: f64) -> bool {
    let b = dot(o, d);
    let c = dot(o, o) - br;
    c > 0.0 && (b > 0.0 || b * b < c || -b - (b * b - c).sqrt() > far)
}

struct Local {
    t: f64,
    i: usize,
    l: V3,
    q: V3,
    uv: [f64; 2],
    on: V3,
}
enum What<'a> {
    Sky,
    Floor,
    Shape(At<'a>),
}
/// Traces rays through a world. The answer of the last one is in `c`, `al` and `gw`
pub struct Tracer<'a> {
    pub w: &'a World<'a>,
    /// the most times a ray may bounce, `MD`
    pub deep: usize,
    /// from here on, shadows and blurry reflections get fewer rays
    pub far_off: f64,
    /// From here on, and in mirrors, soft shadows get fewer rays, and everywhere where they are almost even. 0 is off
    pub quick: f64,
    /// the color, how solid it is, and the glow of the surface
    pub c: V3,
    pub al: f64,
    pub gw: f64,
    // the last ray from the camera hit something beyond far_off
    afar: bool,
    // what is drawn now gets few shadow rays, see `quick`
    few: bool,
    near: Vec<usize>,
    near_c: Vec<usize>,
    stack: [usize; 64],
    stk: [usize; 128],
    maybe: Maybe,
    // the shape that hid all light from a shadow ray, and the number of the triangle
    before: Option<(usize, usize)>,
}
impl<'a> Tracer<'a> {
    pub fn new(w: &'a World<'a>, deep: usize) -> Self {
        Tracer {
            w,
            deep,
            far_off: 1e9,
            quick: 0.0,
            c: [0.0; 3],
            al: 1.0,
            gw: 0.0,
            afar: false,
            few: false,
            near: Vec::new(),
            near_c: Vec::new(),
            stack: [0; 64],
            stk: [0; 128],
            maybe: Maybe::default(),
            before: None,
        }
    }
    /// How much the last ray should shine in the bloom, from 0 to 1
    pub fn shine(&self) -> f64 {
        let [r, g, b] = self.c;
        cl(max(self.gw, (max(max(r, g), b) - 1.0) * 6.0), 0.0, 1.0)
    }
    fn noise(&self, x: f64, y: f64) -> f64 {
        noise(self.w.g, x, y)
    }
    fn fbm(&self, x: f64, y: f64, n: usize) -> f64 {
        fbm(self.w.g, x, y, n)
    }
    // the nearest shape in k closer than `far`
    fn strike(&mut self, k: &Solids, o: V3, d: V3, mut far: f64) -> Option<Local> {
        let mut near = std::mem::take(&mut self.near);
        k.tree.meets(&mut self.stack, o, d, far, &mut near);
        let mut best: Option<Local> = None;
        for &i in &near {
            let q = &k.o[i];
            let p = sub(o, q.p);
            if past(p, d, q.br, far) {
                continue;
            }
            let a = unturn(&q.r, p);
            let a = [a[0] / q.s[0], a[1] / q.s[1], a[2] / q.s[2]];
            let e = unturn(&q.r, d);
            let e = [e[0] / q.s[0], e[1] / q.s[1], e[2] / q.s[2]];
            let mut uv = [0.0; 2];
            let mut on = None;
            let (t, n) = if q.shape == Shape::Mesh {
                let m = &self.w.meshes[q.mesh];
                let Some(h) = m.hit(&mut self.stk, a, e, far, false) else { continue };
                uv = m.place(h.tri / 9, h.u, h.v);
                on = m.before(h.tri / 9, h.u, h.v);
                (h.t, m.normal(&h, e))
            } else {
                loc(q.shape, a, e)
            };
            // where two shapes touch, the first in the list shows
            if t < far || (t == far && t < 1e9 && best.as_ref().is_some_and(|b| i < b.i)) {
                far = t;
                let l = along(a, e, t);
                best = Some(Local { t, i, l, q: n, uv, on: on.unwrap_or(l) });
            }
        }
        self.near = near;
        best
    }
    /// How far away all the surfaces of shape i are along a ray, for check.rs
    #[cfg(any(test, target_arch = "wasm32"))]
    pub fn through(&mut self, i: usize, o: V3, d: V3) -> Vec<f64> {
        let q = &self.w.scene.solids.o[i];
        let on = |v: V3| {
            let v = unturn(&q.r, v);
            [v[0] / q.s[0], v[1] / q.s[1], v[2] / q.s[2]]
        };
        let (a, e) = (on(sub(o, q.p)), on(d));
        let (mut out, mut far) = (Vec::new(), 0.0);
        // no shape has more than some of them, and a model with that many is not worth more time
        while out.len() < 64 {
            let from = along(a, e, far);
            let t = if q.shape == Shape::Mesh { self.w.meshes[q.mesh].hit(&mut self.stk, from, e, 1e9, false).map_or(1e9, |h| h.t) } else { loc(q.shape, from, e).0 };
            if t >= 1e9 {
                break;
            }
            far += t;
            out.push(far);
            far += E;
        }
        out
    }
    // what a ray hits, how far away, and which way it faces
    fn hit(&mut self, o: V3, d: V3) -> (f64, What<'a>, V3) {
        let k = &self.w.scene;
        let (mut far, mut what, mut n) = (1e9, What::Sky, [0.0; 3]);
        if k.fl != Floor::None && d[1] < 0.0 {
            let t = -o[1] / d[1];
            if t > E {
                (far, what, n) = (t, What::Floor, [0.0, 1.0, 0.0]);
            }
        }
        if let Some(h) = self.strike(&k.solids, o, d, far) {
            let q = &k.solids.o[h.i];
            far = h.t;
            what = What::Shape(At { o: q, s: q.s, r: q.r, l: h.l, q: h.q, uv: h.uv, on: h.on, copy: 0 });
        }
        // among(): the ray is moved to where the shapes that are copied stand
        for set in &k.sets {
            let mut near = std::mem::take(&mut self.near_c);
            set.tree.meets(&mut self.stack, o, d, far, &mut near);
            for &i in &near {
                let at = &set.at[i];
                let (f, r) = (at.f, &at.r);
                let p = unturn(r, sub(o, at.p)).map(|v| v / f);
                // a miss is 1e9
                let Some(h) = self.strike(&set.kit, p, unturn(r, d), min(far / f, 9e8)) else { continue };
                far = h.t * f;
                let q = &set.kit.o[h.i];
                let c = |a: usize, b: usize| r[a] * q.r[b] + r[a + 1] * q.r[b + 3] + r[a + 2] * q.r[b + 6];
                let r = [c(0, 0), c(0, 1), c(0, 2), c(3, 0), c(3, 1), c(3, 2), c(6, 0), c(6, 1), c(6, 2)];
                what = What::Shape(At { o: q, s: scale(q.s, f), r, l: h.l, q: h.q, uv: h.uv, on: h.on, copy: i });
            }
            self.near_c = near;
        }
        if let What::Shape(a) = &what {
            let h = turn(&a.r, [a.q[0] / a.s[0], a.q[1] / a.s[1], a.q[2] / a.s[2]]);
            let l = len(h);
            n = scale(h, 1.0 / if l == 0.0 { 1.0 } else { l });
        }
        (far, what, n)
    }
    /// What a ray hits, for the page: how far away, the place of the shape in its list (-1 is nothing
    /// and -2 the floor), the scatter it is a copy in or -1, which way it faces, x and z on the shape,
    /// the place for paint, and which of the copies it is
    pub fn find(&mut self, o: V3, d: V3) -> [f64; 12] {
        let (t, what, n) = self.hit(o, d);
        let (i, set, l, on, copy) = match what {
            What::Sky => (-1.0, -1.0, [0.0; 3], [0.0; 3], 0),
            What::Floor => (-2.0, -1.0, [0.0; 3], [0.0; 3], 0),
            What::Shape(a) => {
                let k = &self.w.scene;
                let place = |s: &Solids| s.o.iter().position(|q| std::ptr::eq(q, a.o));
                let own = place(&k.solids).map(|i| (i, -1.0));
                let copy = || k.sets.iter().enumerate().find_map(|(n, s)| Some((place(&s.kit)?, n as f64)));
                let (i, set) = own.or_else(copy).expect("the shape is in the scene");
                (i as f64, set, a.l, a.on, a.copy)
            }
        };
        [t, i, set, n[0], n[1], n[2], l[0], l[2], on[0], on[1], on[2], copy as f64]
    }
    // how much light gets past the shapes in k
    fn veil(&mut self, k: &Solids, o: V3, d: V3, far: f64, lamp: bool) -> f64 {
        let mut near = std::mem::take(&mut self.near);
        k.tree.meets(&mut self.stack, o, d, far, &mut near);
        let mut light = 1.0;
        for &i in &near {
            let q = &k.o[i];
            let p = sub(o, q.p);
            if past(p, d, q.br, far) || (lamp && q.lit) {
                continue;
            }
            let hit = covers(self.w, &mut self.stk, q, o, d, far, None);
            if hit > 0 {
                light *= q.m.glass * 0.8;
                if q.m.glass == 0.0 && std::ptr::eq(k, &self.w.scene.solids) {
                    self.before = Some((i, hit - 1));
                }
                if light < 0.02 {
                    light = 0.0;
                    break;
                }
            }
        }
        self.near = near;
        light
    }
    // How much light gets through in direction d, from 0 to 1. Lamps are `far` away and do not
    // block lamp light, or they would shade themselves
    fn shade(&mut self, o: V3, d: V3, far: f64, lamp: bool) -> f64 {
        let k = &self.w.scene;
        if !k.shad {
            return 1.0;
        }
        let mut light = self.veil(&k.solids, o, d, far, lamp);
        for set in &k.sets {
            if light == 0.0 {
                return 0.0;
            }
            let mut near = std::mem::take(&mut self.near_c);
            set.tree.meets(&mut self.stack, o, d, far, &mut near);
            for &i in &near {
                if light == 0.0 {
                    break;
                }
                let at = &set.at[i];
                let p = unturn(&at.r, sub(o, at.p)).map(|v| v / at.f);
                light *= self.veil(&set.kit, p, unturn(&at.r, d), min(far / at.f, 9e8), lamp);
            }
            self.near_c = near;
        }
        light
    }
    // Finds what the rays in c can hit, and gives false if there is nothing. Then they all get through, and none of them has to
    // be tried. If there is not much, it is kept in `maybe`, and only that has to be looked at
    fn blocked(&mut self, c: &Cone, lamp: bool) -> bool {
        let k = &self.w.scene;
        let mut maybe = Maybe::default();
        k.solids.tree.any(&mut self.stack, c, |i| {
            let q = &k.solids.o[i];
            !(lamp && q.lit) && reaches(q, c) && maybe.full(i, q)
        });
        maybe.many |= !maybe.many
            && k.sets.iter().any(|set| {
                let (at, kit) = (&set.at, &set.kit);
                set.tree.any(&mut self.stack, c, |i| {
                    let Spot { p, f, r } = &at[i];
                    let c = Cone { o: unturn(r, sub(c.o, *p)).map(|v| v / f), d: unturn(r, c.d), size: c.size, far: c.far / f };
                    kit.tree.any(&mut [0; 64], &c, |i| !(lamp && kit.o[i].lit) && reaches(&kit.o[i], &c))
                })
            });
        self.maybe = maybe;
        self.maybe.many || self.maybe.n > 0
    }
    // shade(), when blocked() has found what can be in the way
    fn shade_by(&mut self, o: V3, d: V3, far: f64, lamp: bool) -> f64 {
        let w = self.w;
        let all = &w.scene.solids.o;
        // what was in the way of the last ray often is in the way of this one too
        if let Some((i, only)) = self.before {
            let q = &all[i];
            if !(lamp && q.lit) && !past(sub(o, q.p), d, q.br, far) && covers(w, &mut self.stk, q, o, d, far, Some(only)) > 0 {
                return 0.0;
            }
        }
        if self.maybe.many {
            return self.shade(o, d, far, lamp);
        }
        let mut light = 1.0;
        for &i in &self.maybe.id[..self.maybe.n] {
            let q = &all[i];
            if past(sub(o, q.p), d, q.br, far) {
                continue;
            }
            let hit = covers(w, &mut self.stk, q, o, d, far, None);
            if hit > 0 {
                light *= q.m.glass * 0.8;
                if q.m.glass == 0.0 {
                    self.before = Some((i, hit - 1));
                }
                if light < 0.02 {
                    return 0.0;
                }
            }
        }
        light
    }
    // shade(), but with soft edges: several rays toward a round light instead of one
    fn shadow(&mut self, o: V3, d: V3, far: f64, lamp: bool, size: f64) -> f64 {
        let k = &self.w.scene;
        if !k.shad || k.soft == 0.0 {
            return self.shade(o, d, far, lamp);
        }
        let size = size * k.soft;
        if !self.blocked(&Cone { o, d, size, far }, lamp) {
            return 1.0;
        }
        let (u, v, turn) = fan(o, d);
        let (mut sum, mut first, mut same) = (0.0, 0.0, true);
        for i in 0..16 {
            // ponytail: if 4 spread out rays agree, the other 12 are skipped, so the
            // shadow of something very thin can get lost
            if i == 4 && (same || self.afar || self.few) {
                return sum / 4.0;
            }
            // at most one of them differs, so this is almost all light or almost all shadow
            if i == 8 && self.quick != 0.0 && !(1.5..=6.5).contains(&sum) {
                return sum / 8.0;
            }
            let j = ((i * 7 + 15) % 16) as f64;
            let r = ((j + 0.5) / 16.0).sqrt() * size;
            let p = spread(d, u, v, j * 2.39996 + turn, r);
            let n = len(p);
            let s = self.shade_by(o, p.map(|v| v / n), far * n, lamp);
            if i == 0 {
                first = s;
            } else if s != first {
                same = false;
            }
            sum += s;
        }
        sum / 16.0
    }
    // How much of flat lamp `lamp` can be seen from o on a surface that faces n, 0 to 1: rays to places all over it, which
    // differ at every point as in fan()
    fn screened(&mut self, o: V3, n: V3, lamp: &Lamp) -> f64 {
        if !self.w.scene.shad {
            return 1.0;
        }
        let turn = fan(o, n).2 / (2.0 * PI);
        let side = [lamp.r[1], lamp.r[4], lamp.r[7]];
        // all of the lamp is in a ball around its middle
        let to = sub(lamp.p, o);
        let (away, wide) = (len(to), (lamp.flat[0].powi(2) + lamp.flat[1].powi(2)).sqrt() * 1.001);
        // closer than this, the rays go too far apart for blocked()
        self.maybe.many = away <= wide * 1.5;
        let open = !self.maybe.many && {
            let size = wide / (away * away - wide * wide).sqrt();
            !self.blocked(&Cone { o, d: scale(to, 1.0 / away), size, far: away + wide }, true)
        };
        let (mut sum, mut all, mut dark) = (0.0, 0.0, 0.0);
        for i in 0..32 {
            // the first ones are spread out over all of it. If they agree, so do the others
            if i == 8 && (sum == 0.0 || dark == 0.0 || self.afar || self.few) && all > 0.0 {
                break;
            }
            if i == 16 && self.quick != 0.0 && !(0.1..=0.9).contains(&(sum / max(all, 1e-9))) {
                break;
            }
            let [u, v] = [[0.7548776662, turn], [0.5698402910, turn * 7.0]].map(|[k, t]| part(i as f64 * k + t));
            let to = sub(lamp.place(u * 2.0 - 1.0, v * 2.0 - 1.0), o);
            let q = dot(to, to);
            let w = max(dot(n, to), 0.0) * max(dot(side, to), 0.0) / (q * (1.0 + q * lamp.k));
            if w <= 0.0 {
                continue;
            }
            let away = q.sqrt();
            let s = if open { 1.0 } else { self.shade_by(o, to.map(|v| v / away), away, true) };
            all += w;
            sum += w * s;
            dark += w * (1.0 - s);
        }
        if all > 0.0 { sum / all } else { 0.0 }
    }
    // trace(), but the average of n rays spread around direction d, for blurry reflections. Rays
    // that would go into the surface with normal `up` are turned back out
    #[allow(clippy::too_many_arguments)]
    fn smear(&mut self, o: V3, d: V3, up: V3, blur: f64, n: usize, dep: usize) {
        let (u, v, turn) = fan(o, d);
        let mut c = [0.0; 3];
        for i in 0..n {
            let s = ((i as f64 + 0.5) / n as f64).sqrt() * blur * 0.5;
            let p = spread(d, u, v, i as f64 * 2.39996 + turn, s);
            let p = along(p, up, -2.0 * min(dot(p, up), 0.0));
            let l = len(p);
            self.trace(o, p.map(|v| v / l), dep);
            c = along(c, self.c, 1.0);
        }
        self.c = c.map(|v| v / n as f64);
    }
    // Clear water: what is seen under the point x, z of its surface, which has normal n
    fn under(&mut self, x: f64, z: f64, d: V3, n: V3, dep: usize) -> V3 {
        let k = &self.w.scene;
        let eta = 1.0 / 1.33;
        let c = -dot(d, n);
        let f = eta * c - max(1.0 - eta * eta * (1.0 - c * c), 0.0).sqrt();
        let p = along(scale(d, eta), n, f);
        let p = [p[0], min(p[1], -0.1), p[2]];
        let p = scale(p, 1.0 / len(p));
        let s = k.sun;
        let mut far = k.deep / -p[1];
        let o = [x, -1e-3, z];
        let below = if dep < self.deep { self.hit(o, p).0 } else { 1e9 };
        let c = if below < far {
            far = below;
            self.trace(o, p, dep + 1);
            self.c
        } else {
            // the bottom, with the bright net that waves make on it
            let (u, v) = (x + p[0] * far, z + p[2] * far);
            let t = 1.0 - 0.5 * cl((self.fbm(u * 0.9 + 20.0, v * 0.9 + 20.0, 4) - 0.3) * 2.0, 0.0, 1.0);
            let n = self.noise(u * 1.9 + 9.0, v * 1.9) + self.noise(u * 2.7 + 40.0, v * 2.3 + 30.0);
            let net = cl(1.0 - (n - 1.0).abs() * 2.2, 0.0, 1.0).powi(3);
            let lit = if s[1] > 0.0 { self.shade([u, 1e-3 - k.deep, v], s, 1e8, false) } else { 0.0 };
            let sun = max(s[1], 0.0) * (0.75 + 0.8 * net) * lit;
            [0, 1, 2].map(|i| k.fa[i] * t * (k.amb[i] + k.sc[i] * sun))
        };
        // the water takes away the colors it does not have, and hides what is far away
        let clear = (-far * 0.22).exp();
        [0, 1, 2].map(|i| {
            c[i] * (-far * (1.0 - k.fb[i]) * 0.5).exp() * clear
                + k.fb[i] * (k.amb[i] + k.sc[i] * 0.5 * max(s[1], 0.0)) * (1.0 - clear)
        })
    }
    // How much foam there is at x, z, 0 to 1: around everything that stands in the water
    fn foam(&mut self, x: f64, z: f64, u: f64, v: f64) -> f64 {
        let mut near = 0.35;
        for i in 0..6 {
            let a = i as f64 * 1.0472 + 0.3;
            near = min(near, self.hit([x, 0.01, z], [a.cos(), 0.0, a.sin()]).0);
        }
        if near >= 0.35 {
            return 0.0;
        }
        let n = self.noise(u * 8.0 + 9.0, v * 8.0) + self.noise(u * 19.0, v * 19.0 + 7.0);
        cl((1.0 - near / 0.35) * 1.6 + (n - 1.0) * 1.5 - 0.3, 0.0, 1.0)
    }
    // Light rays: mist that the sun shines on, seen along a ray that ends at `far`
    fn beams(&mut self, o: V3, d: V3, far: f64) {
        let k = &self.w.scene;
        let n = 32;
        let step = min(far, 25.0) / n as f64;
        // starts at another place for each ray, or there would be stripes
        let any = part((d[0] * 1289.898 + d[1] * 7823.3 + d[2] * 3771.9).sin() * 43758.5453);
        // brighter when looking toward the sun
        let look = 0.6 + 0.6 * max(dot(d, k.sun), 0.0).powi(6);
        let mut lit = 0.0;
        for i in 0..n {
            lit += self.shade(along(o, d, (i as f64 + any) * step), k.sun, 1e8, false);
        }
        // much light in the way soon fills the picture, so more of it adds less and less
        let a = 0.7 * (1.0 - (-k.rays * 0.5 * lit * step).exp());
        let see = 1.0 - a * 0.75;
        self.c = [0, 1, 2].map(|i| self.c[i] * see + k.sc[i] * a * look);
    }
    // Haze that the lamps shine on, seen along a ray that ends at `far`. hal() in webgl.js is the same without shadows
    fn halos(&mut self, o: V3, d: V3, far: f64) {
        let k = &self.w.scene;
        // starts at another place for each ray, or there would be stripes
        let any = part((d[0] * 1289.898 + d[1] * 7823.3 + d[2] * 3771.9).sin() * 43758.5453);
        let mut sum = [0.0; 3];
        for (j, lamp) in k.lamps.iter().enumerate() {
            let to = sub(lamp.p, o);
            let flat = lamp.is_flat();
            let b = dot(to, d); // where the ray is nearest to the lamp
            let near = max(dot(to, to) - b * b, 0.0);
            let reach = 399.0 / lamp.k - near; // as where the light ends in trace()
            if reach <= 0.0 {
                continue;
            }
            let inside = lamp.inside(to, d);
            let (from, end) = (max(b - reach.sqrt(), max(inside[0], 0.0)), min(b + reach.sqrt(), min(inside[1], far)));
            if from >= end {
                continue;
            }
            // the places are closer together near the lamp, where there is more light
            let wide = (1.0 / lamp.k + near).sqrt();
            let (a, z) = (((from - b) / wide).atan(), ((end - b) / wide).atan());
            // much of it between blinds, and otherwise less
            let n = if lamp.through != 0.0 { 24 } else if flat { 16 } else { 8 };
            let turn = part(any + j as f64 * 0.618);
            let size = (z - a) / (n as f64 * lamp.k * wide);
            let mut places = [([0.0; 3], [0.0; 3], 0.0, 0.0); 24];
            for (i, place) in places[..n].iter_mut().enumerate() {
                let p = along(o, d, b + wide * (a + (z - a) * (i as f64 + turn) / n as f64).tan());
                let (from, part) = lamp.to_air(p);
                let to = sub(from, p);
                let q = dot(to, to);
                let away = max(q.sqrt(), 1e-4);
                let to = to.map(|v| v / away);
                let less = 1.0 + q * lamp.k;
                // a cloud around an ordinary lamp, and a long beam from a spotlight
                let w = (1.0 - 0.0025 * less) * if lamp.tan > 0.0 { lamp.aimed(to) * 0.5 } else { part / less };
                *place = (p, to, away, max(w, 0.0));
            }
            let all = places[..n].iter().map(|q| q.3).sum::<f64>();
            let mut lit = all;
            // or it is so weak that nobody sees if something is in the way
            if 0.12 * k.halo * max(lamp.c[0], max(lamp.c[1], lamp.c[2])) * size * all > 0.004 {
                lit = 0.0;
                for &(p, to, away, w) in &places[..n] {
                    if w > 0.0 {
                        lit += w * self.shade(p, to, away, true);
                    }
                }
            }
            sum = along(sum, lamp.c, lit * size);
        }
        // it can fill the picture, but never goes past white
        self.c = [0, 1, 2].map(|i| self.c[i] + max(1.0 - self.c[i], 0.0) * (1.0 - (-0.12 * k.halo * sum[i]).exp()));
    }
    // the particles, light rays and glow in front of what the ray hit
    fn air(&mut self, o: V3, d: V3, far: f64, beams: bool) {
        let k = &self.w.scene;
        if !self.w.dust.is_empty() {
            let [r, g, b] = self.c;
            let [r, g, b, al] = self.w.dust.haze(o, d, far, k.sun, [r, g, b, self.al]);
            self.c = [r, g, b];
            self.al = al;
        }
        if beams && k.rays != 0.0 {
            self.beams(o, d, far);
        }
        if beams && k.halo != 0.0 {
            self.halos(o, d, far);
        }
    }
    // The floor where a ray in direction d hits it, `t` away
    fn floor(&mut self, p: V3, d: V3, far: f64, dep: usize) -> Ground {
        let k = &self.w.scene;
        let (x, z) = (p[0], p[2]);
        let (u, v) = (x / k.ft, z / k.ft);
        let mut g = Ground { n: [0.0, 1.0, 0.0], refl: k.fr, gs: 0.3, c: [0.0; 3], wet: false };
        // never facing away from the eye, or it would be black far away
        let facing = |n1: f64, n3: f64| {
            let n = scale([n1, 1.0, n3], 1.0 / len([n1, 1.0, n3]));
            let n = along(n, d, -max(dot(d, n) + 0.02, 0.0));
            scale(n, 1.0 / len(n))
        };
        let e = 0.35 / (1.0 + far * 0.05);
        // small things fade away with distance, or they would flicker
        let near = (-far / 8.0).exp();
        let mut t = match k.fl {
            Floor::Plain | Floor::None => 0.0,
            Floor::Check => ((crate::floor(u) + crate::floor(v)) & 1) as f64,
            Floor::Marble => {
                let f = 9.0 * self.fbm(u * 0.7 + 20.0, v * 0.7 + 20.0, 5);
                (1.0 - cl(((u + v) * 1.4 + f).sin().abs() * 2.4, 0.0, 1.0)) * 0.75
            }
            Floor::Grid => {
                let w = 0.03 + far * 0.0022;
                let (a, c) = (part(u), part(v));
                if min(a, 1.0 - a) < w || min(c, 1.0 - c) < w { 0.0 } else { 1.0 }
            }
            Floor::Neon => {
                // how much of what the eye sees here is line, so that it goes evenly all the way to the horizon
                let w = min(0.03 + far * 0.0022, 0.3);
                let wide = |i: usize| far * 0.0015 * (1.0 + d[i].abs() / max(d[1].abs(), 1e-4)) / k.ft;
                (1.0 - lined(u, w, wide(0))) * (1.0 - lined(v, w, wide(2)))
            }
            Floor::Water => {
                let n1 = (self.noise(u * 1.6 + 3.0, v * 3.2) - 0.5) * e
                    + (self.noise(u * 4.0, v * 8.0 + 7.0) - 0.5) * e * 0.5;
                let n3 = (self.noise(u * 1.6 + 60.0, v * 3.2 + 30.0) - 0.5) * e;
                g.n = scale([n1, 1.0, n3], 1.0 / len([n1, 1.0, n3]));
                g.gs = 0.9;
                g.refl = k.fr + (1.0 - k.fr) * (1.0 - d[1].abs()).powi(4) * 0.7;
                0.6
            }
            Floor::Clear => {
                let e = 0.25 / (1.0 + far * 0.05);
                g.n = facing(
                    (self.noise(u * 1.1 + 3.0, v * 2.0) - 0.5) * e
                        + (self.noise(u * 4.3, v * 5.1 + 7.0) - 0.5) * e * 0.5,
                    (self.noise(u * 1.1 + 60.0, v * 2.0 + 30.0) - 0.5) * e
                        + (self.noise(u * 4.3 + 50.0, v * 5.1) - 0.5) * e * 0.5,
                );
                g.gs = 0.9;
                g.refl = (0.04 + 0.96 * (1.0 - dot(d, g.n).abs()).powi(5)) * (0.5 + 0.5 * k.fr);
                g.wet = true;
                g.c = self.under(x, z, d, g.n, dep);
                let w = if dep == 0 && !k.solids.o.is_empty() { self.foam(x, z, u, v) * 0.9 } else { 0.0 };
                if w != 0.0 {
                    let s = max(k.sun[1], 0.0) * 0.8;
                    g.c = mix(g.c, along(k.amb, k.sc, s), w);
                    g.refl *= 1.0 - w;
                    g.gs *= 1.0 - w;
                }
                return g;
            }
            Floor::Sand => {
                // ripples from the wind
                let a = 2.0 * PI * (v * 1.2 + 1.5 * self.noise(u * 0.6 + 20.0, v * 0.6 + 20.0));
                g.n = facing((self.noise(u * 1.3 + 9.0, v * 1.3) - 0.5) * e, a.cos() * e * 0.6);
                0.3 + 0.2 * a.sin() * near
                    + (self.fbm(u * 0.7 + 30.0, v * 0.7 + 30.0, 3) - 0.44) * 0.8
                    + (self.noise(u * 40.0, v * 40.0) - 0.5) * 0.5 * near
            }
            Floor::Grass => {
                let a = self.noise(u * 26.0 + v * 3.0, v * 9.0);
                let c = self.noise(u * 31.0 - v * 6.0, v * 11.0 + 40.0);
                g.n = facing((a - 0.5) * e * 2.2, (c - 0.5) * e * 2.2);
                g.gs = 0.05;
                0.5 + (a * c * 2.4 - 0.6) * near + (self.fbm(u * 0.8 + 20.0, v * 0.8 + 20.0, 3) - 0.44) * 1.2
            }
            Floor::Snow => {
                g.n = facing(
                    (self.noise(u * 0.9 + 3.0, v * 0.9) - 0.5) * e * 1.6
                        + (self.noise(u * 5.0, v * 5.0 + 7.0) - 0.5) * e * 0.35,
                    (self.noise(u * 0.9 + 60.0, v * 0.9 + 30.0) - 0.5) * e * 1.6
                        + (self.noise(u * 5.0 + 50.0, v * 5.0) - 0.5) * e * 0.35,
                );
                (self.fbm(u * 0.6 + 20.0, v * 0.6 + 20.0, 3) - 0.2) * 2.0
            }
            Floor::Street => {
                // wet asphalt, with puddles that are mirrors
                let p = cl((self.fbm(u * 0.45 + 20.0, v * 0.45 + 20.0, 4) - 0.44) * 9.0, 0.0, 1.0);
                let a = self.noise(u * 45.0, v * 45.0) - 0.5;
                let c = self.noise(u * 45.0 + 60.0, v * 45.0 + 30.0) - 0.5;
                g.n = facing(a * e * 0.7 * (1.0 - p) * near, c * e * 0.7 * (1.0 - p) * near);
                g.gs = 0.2 + 0.7 * p;
                g.refl = k.fr * (0.25 + 0.75 * p);
                g.refl += (1.0 - g.refl) * (1.0 - d[1].abs()).powi(4) * 0.5 * p * k.fr;
                0.25 + 0.6 * p + a * (1.0 - p) * near
            }
        };
        if matches!(k.fl, Floor::Sand | Floor::Grass | Floor::Snow | Floor::Street) {
            t = cl(t, 0.0, 1.0);
        }
        if !matches!(k.fl, Floor::Water | Floor::Neon) {
            let q = (-far / 28.0).exp();
            t = t * q + 0.5 * (1.0 - q);
        }
        g.c = mix(k.fa, k.fb, t);
        g
    }
    /// Finds the color in direction d from o. `dep` counts the bounces
    pub fn trace(&mut self, o: V3, d: V3, dep: usize) {
        let k = &self.w.scene;
        let (far, what, n) = self.hit(o, d);
        if dep == 0 {
            self.afar = far > self.far_off;
        }
        self.few = self.quick != 0.0 && (dep > 0 || far > self.quick);
        // the camera sees neither sky nor floor, but mirrors and glass do
        let bare = k.bare && dep == 0;
        if matches!(what, What::Sky) || (bare && matches!(what, What::Floor)) {
            self.c = if bare { [0.0; 3] } else { self.w.sky(d) };
            self.al = if bare { 0.0 } else { 1.0 };
            self.gw = 0.0;
            return self.air(o, d, far, dep == 0 && !bare);
        }
        let p = along(o, d, far);
        let mut n = n;
        // a shape has these, and the floor does not
        let (mut gl, mut glow, mut bend, mut blur) = (0.0, 0.0, 1.0, 0.0);
        let mut bumps = None;
        let (mut oil, mut film) = (0.0, [1.0; 3]);
        let (mut c, mut refl, gs, wet);
        let (on_shape, fades);
        match &what {
            What::Shape(at) => {
                let m = &at.o.m;
                on_shape = true;
                fades = !at.o.clear;
                wet = false;
                let print;
                let bare = self.w.tex(at, n[1]);
                (c, print) = self.w.stamp(at, bare);
                // paint hides glass and most of a mirror
                refl = m.refl * (1.0 - 0.7 * print);
                gl = m.glass * (1.0 - print);
                glow = m.glow;
                oil = m.oil * (1.0 - print);
                // a broken sign: some places along it are dark
                if m.flick != 0.0 {
                    let q = self.noise(p[0] * 2.3 + p[2] * 1.7 + 40.0, p[1] * 2.3 + p[2] * 0.9 + 40.0);
                    glow *= cl((q - m.flick) * 8.0 + 0.5, 0.0, 1.0);
                }
                bend = m.bend;
                blur = m.blur;
                let mut gloss = m.gloss;
                if m.shine != Shine::None {
                    let w = self.w.spots(at, bare) * (1.0 - print);
                    let up = |v: f64, to: f64| v + (max(v, to) - v) * w;
                    match m.shine {
                        // dark and smooth, as under water
                        Shine::Wet => {
                            c = scale(c, 1.0 - 0.35 * w);
                            (refl, gloss, blur) = (up(refl, 0.3), up(gloss, 1.2), blur * (1.0 - w));
                        }
                        Shine::Prints => {
                            (refl, gloss, blur) = (refl * (1.0 - 0.55 * w), gloss * (1.0 - 0.5 * w), up(blur, 0.5));
                            gl *= 1.0 - 0.25 * w;
                        }
                        // the metal below
                        Shine::Worn => {
                            c = mix(c, [0.78, 0.76, 0.72], w);
                            (refl, gloss) = (up(refl, 0.35), up(gloss, 0.9));
                            gl *= 1.0 - w;
                        }
                        _ => (refl, gloss, blur) = (up(refl, 0.6), up(gloss, 1.2), blur * (1.0 - w)),
                    }
                }
                if m.cover != Cover::None {
                    // it hides what is below, and does not shine
                    let (top, w) = self.w.lying(at, n[1]);
                    c = mix(c, top, w);
                    let left = 1.0 - w;
                    (refl, gloss, gl, glow, oil) = (refl * left, gloss * left, gl * left, glow * left, oil * left);
                }
                gs = gloss * (1.0 - 0.6 * blur);
                if m.bump != Bump::None {
                    bumps = Some(self.w.bump(at));
                }
            }
            _ => {
                let g = self.floor(p, d, far, dep);
                on_shape = false;
                fades = true;
                (n, refl, gs, c, wet) = (g.n, g.refl, g.gs, g.c, g.wet);
            }
        }
        let mut own = c;
        let mut dn = dot(d, n);
        let ins = dn > 0.0;
        if ins {
            n = scale(n, -1.0);
            dn = -dn;
        }
        // the real surface, before the bumps
        let flat = n;
        if let Some(u) = bumps {
            // only the part along the surface, and never facing away from the eye
            let q = dot(u, n);
            let t = if ins { 1.0 } else { -1.0 };
            n = [0, 1, 2].map(|i| n[i] + t * (u[i] - q * flat[i]));
            let l = 1.0 / len(n);
            let over = max(dot(d, n) * l + 0.02, 0.0);
            n = along(scale(n, l), d, -over);
            n = scale(n, 1.0 / len(n));
            dn = dot(d, n);
        }
        if let What::Shape(at) = &what
            && oil != 0.0
        {
            film = self.w.film(at, min(-dn, 1.0));
            own = mix(own, film, oil * (1.0 - gl));
            c = own;
            // what is seen through mirrors more, or the colors of a soap bubble would be too weak
            if gl > 0.02 {
                refl += (1.0 - refl) * oil * 0.35;
            }
        }
        let e = 1e-3;
        let out = along(p, n, e);
        let sharp = 90.0 / (1.0 + 8.0 * blur); // a blurry surface has wide, weak highlights
        let s = k.sun;
        let ndl = dot(n, s);
        let light = if ndl > 0.0 { self.shadow(out, s, 1e8, false, 0.3) } else { 0.0 };
        let am = 0.75 + 0.25 * n[1];
        let df = if ndl > 0.0 { ndl * light } else { 0.0 };
        // light and highlights from lamps
        let (mut lamps, mut shiny) = ([0.0; 3], [0.0; 3]);
        for lamp in &k.lamps {
            if lamp.is_flat() {
                let f = lamp.light_at(p, n);
                let seen = if f > 0.0 { self.screened(out, n, lamp) } else { 0.0 };
                if seen == 0.0 {
                    continue;
                }
                lamps = along(lamps, lamp.c, f * seen);
                // the highlight is where the lamp is in a mirror, and weaker when it is spread out
                let a = sub(lamp.nearest(p, along(d, n, -2.0 * dot(n, d))), p);
                let q = max(dot(a, a), 1e-8);
                let a = a.map(|v| v / q.sqrt());
                let to = sub(a, d);
                let h = dot(n, to) / max(len(to), 1e-9);
                if h > 0.0 && dot(n, a) > 0.0 {
                    let front = max(dot([lamp.r[1], lamp.r[4], lamp.r[7]], a), 0.0);
                    let wide = 4.0 * lamp.flat[0] * lamp.flat[1] * front / q * sharp / 25.0;
                    let f = max(1.0 / (1.0 + q * lamp.k) - 0.0025, 0.0) * front / (1.0 + wide);
                    shiny = along(shiny, lamp.c, h.powf(sharp) * gs * f * seen);
                }
                continue;
            }
            let a = sub(lamp.p, p);
            let q = dot(a, a);
            let away = if q == 0.0 { 1.0 } else { q.sqrt() };
            let a = a.map(|v| v / away);
            let nl = dot(n, a);
            let f = 1.0 / (1.0 + q * lamp.k) - 0.0025; // 0 where the reach ends
            let f = f * lamp.aimed(a);
            if nl <= 0.0 || f <= 0.0 {
                continue;
            }
            let w = f * self.shadow(out, a, away, true, min(0.4 / away, 0.5));
            if w == 0.0 {
                continue;
            }
            lamps = [0, 1, 2].map(|i| lamps[i] + lamp.c[i] * nl * w);
            let to = sub(a, d);
            let l = len(to);
            let h = dot(n, to) / if l == 0.0 { 1.0 } else { l };
            if h > 0.0 {
                shiny = along(shiny, lamp.c, h.powf(sharp) * gs * w);
            }
        }
        if !wet {
            c = [0, 1, 2].map(|i| c[i] * (k.amb[i] * am + k.sc[i] * df + lamps[i]));
        }
        if glow != 0.0 {
            c = mix(c, scale(own, 1.15), glow);
        }
        if dep < self.deep {
            if gl > 0.02 {
                let eta = if ins { bend } else { 1.0 / bend };
                let q = 1.0 - eta * eta * (1.0 - dn * dn);
                if q > 0.0 {
                    let q = -eta * dn - q.sqrt();
                    self.trace(along(p, n, -e), along(scale(d, eta), n, q), dep + 1);
                } else {
                    self.trace(out, along(d, n, -2.0 * dn), dep + 1);
                }
                c = [0, 1, 2].map(|i| c[i] * (1.0 - gl) + self.c[i] * own[i] * gl);
                refl += (1.0 - refl) * (1.0 + dn).powi(4) * 0.6;
                if ins {
                    refl = 0.0;
                }
            }
            if k.refl && refl > 0.02 {
                let mut a = along(d, n, -2.0 * dn);
                if wet {
                    a[1] = a[1].abs(); // a wave does not send it into the water
                }
                if bumps.is_some() {
                    // a bump must not send the reflection into the shape
                    a = along(a, flat, -2.0 * min(dot(a, flat), 0.0));
                }
                // fewer rays where they are hard to see: weak reflections, and inside others
                if blur != 0.0 {
                    let rays = if dep > 1 {
                        1
                    } else if dep == 1 || self.afar || refl < 0.15 {
                        4
                    } else {
                        16
                    };
                    self.smear(out, a, flat, blur, rays, dep + 1);
                } else {
                    self.trace(out, a, dep + 1);
                }
                let tint = if on_shape && refl > 0.3 && gl < 0.02 { own } else { [1.0; 3] };
                let tint = mix(tint, scale(film, 1.5), oil);
                c = [0, 1, 2].map(|i| c[i] * (1.0 - refl) + self.c[i] * refl * tint[i]);
            }
        }
        c = along(c, shiny, 1.0);
        if light > 0.0 && gs > 0.0 {
            let a = sub(s, d);
            let h = dot(n, a) / len(a);
            if h > 0.0 {
                let q = h.powf(sharp) * gs * light;
                c = c.map(|v| v + q);
            }
        }
        let mist = if !on_shape { max(k.haze, 1.0) } else if fades { k.haze } else { 0.0 };
        if mist != 0.0 {
            let f = 1.0 - (-((far * mist) / 60.0).powf(1.5)).exp();
            c = mix(c, k.hz, f);
            glow *= 1.0 - f;
        }
        self.c = c;
        self.gw = glow;
        self.al = 1.0;
        self.air(o, d, far, dep == 0 && !k.bare);
    }
}
// How much of a piece `wide` around v is a line, when each whole number has one that is 2 * w wide
fn lined(v: f64, w: f64, wide: f64) -> f64 {
    let wide = max(wide, 1e-4);
    let before = |v: f64| v.floor() * 2.0 * w + min(part(v), w) + max(part(v) - 1.0 + w, 0.0);
    (before(v + wide * 0.5) - before(v - wide * 0.5)) / wide
}
struct Ground {
    n: V3,
    refl: f64,
    gs: f64,
    c: V3,
    /// clear water, which has its light already
    wet: bool,
}
// Two directions across d, and an angle to turn them by that differs at every point: fine grain
// instead of stripes. It comes from the position, so every worker gets the same picture
fn fan(o: V3, d: V3) -> (V3, V3, f64) {
    let u = if d[1].abs() < 0.9 {
        let l = (d[0] * d[0] + d[2] * d[2]).sqrt();
        [d[2] / l, 0.0, -d[0] / l]
    } else {
        let l = (d[1] * d[1] + d[2] * d[2]).sqrt();
        [0.0, -d[2] / l, d[1] / l]
    };
    let v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    let h = (o[0] * 12.9898 + o[1] * 78.233 + o[2] * 37.719).sin() * 43758.5453;
    (u, v, part(h) * 2.0 * PI)
}
// d moved a length r in direction `a` across it
fn spread(d: V3, u: V3, v: V3, a: f64, r: f64) -> V3 {
    let (x, y) = (a.cos() * r, a.sin() * r);
    [0, 1, 2].map(|i| d[i] + u[i] * x + v[i] * y)
}

#[cfg(test)]
mod tests {
    use super::*;

    // blocked() may be too careful, but must find everything that one of the rays can hit
    #[test]
    fn no_shadow_is_forgotten() {
        let mut seed = 0;
        let mut dice = |a: f64, b: f64| {
            seed += 0x6d2b79f5_u32 as u64;
            a + (b - a) * crate::random(seed as u32)
        };
        let kinds = [Shape::Sphere, Shape::Box, Shape::Cyl, Shape::Cone, Shape::Pyr, Shape::Octa, Shape::Torus];
        let (mut free, mut hits) = (0, 0);
        for i in 0..30_000 {
            let shape = kinds[i % kinds.len()];
            let s: V3 = std::array::from_fn(|_| dice(0.1, 2.0));
            let r = crate::rot_of(dice(0.0, 360.0), dice(-90.0, 90.0), dice(0.0, 360.0));
            let p: V3 = std::array::from_fn(|_| dice(-3.0, 3.0));
            let way = |v: V3| scale(v, 1.0 / len(v));
            let d = way(std::array::from_fn(|_| dice(-1.0, 1.0)));
            // every other one starts on the shape itself, as most shadow rays do
            let mut o: V3 = std::array::from_fn(|_| dice(-4.0, 4.0));
            let on = |v: V3| {
                let v = unturn(&r, v);
                [v[0] / s[0], v[1] / s[1], v[2] / s[2]]
            };
            if i % 2 == 0 {
                let to = way(sub(p, o));
                let (t, n) = loc(shape, on(sub(o, p)), on(to));
                if t > 1e8 {
                    continue;
                }
                o = along(along(o, to, t), way(turn(&r, [n[0] / s[0], n[1] / s[1], n[2] / s[2]])), 1e-3);
            }
            let br = if shape == Shape::Sphere { max(max(s[0], s[1]), s[2]).powi(2) } else { dot(s, s) * 1.01 };
            let c = Cone { o, d, size: dice(0.001, 0.5), far: if i % 3 == 0 { 1e8 } else { dice(0.5, 6.0) } };
            let q = Obj { shape, mesh: usize::MAX, p, br, s, r, lit: false, clear: false, m: crate::scene::Read::new(&[0.0; 80]).mat() };
            let around = crate::prepare::Around::turned(p, s, &r);
            let tree: crate::scene::Tree = crate::prepare::tree(&[around]).into();
            let some = tree.any(&mut [0; 64], &c, |_| reaches(&q, &c));
            free += !some as usize;
            let (u, v, _) = fan(o, d);
            for j in 0..40 {
                let ray = spread(d, u, v, j as f64 * 2.4, c.size * (j as f64 / 39.0).sqrt());
                let n = len(ray);
                let ray = scale(ray, 1.0 / n);
                let hit = !past(sub(o, p), ray, br, c.far * n) && loc(shape, on(sub(o, p)), on(ray)).0 < c.far * n;
                hits += hit as usize;
                assert!(some || !hit, "{shape:?} {i} {j}");
            }
        }
        assert!(free > 5000 && hits > 5000, "{free} {hits}");
    }
}
