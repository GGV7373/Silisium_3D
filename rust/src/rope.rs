//! Ropes and strings, and what hangs from them. js/rope.js calls this.
//!
//! A rope is a chain of points with a fixed distance between them. What hangs is a stiff body with a weight, which can turn.
//! All the distances are solved together in every step, so a thin string holds a heavy thing without being pulled out.
use crate::{PI, V3, along, cl, dot, len, mix, scale, sub, turn, unturn};

const PULL: f64 = 9.81;
/// the longest step in time, in seconds
const STEP: f64 = 1.0 / 96.0;

fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn unit(a: V3) -> V3 {
    let l = len(a);
    if l > 1e-12 { scale(a, 1.0 / l) } else { [0.0, 1.0, 0.0] }
}

// ---------- what moves ----------
/// Something with a weight: a point of a rope, or a body. A body is counted from how it was at the start
#[derive(Clone)]
struct Thing {
    /// its middle, and where that was before this step
    p: V3,
    was: V3,
    v: V3,
    /// 1 / its weight, and 1 / how hard it is to turn around each of its own axes. Points do not turn
    light: f64,
    spin: V3,
    /// how it is turned, as a quaternion and as a rotation, and how fast it turns
    q: [f64; 4],
    q_was: [f64; 4],
    r: [f64; 9],
    w: V3,
    /// what the wind takes hold of: its area divided by its weight
    sail: f64,
    /// the corners that can meet the floor, from the middle, and how high the floor is for it
    feet: Vec<V3>,
    floor: f64,
}
impl Thing {
    fn new(p: V3, weight: f64) -> Thing {
        let q = [0.0, 0.0, 0.0, 1.0];
        Thing {
            p, was: p, v: [0.0; 3], light: 1.0 / weight, spin: [0.0; 3], q, q_was: q, r: rotation(q), w: [0.0; 3],
            sail: 0.0, feet: vec![[0.0; 3]], floor: f64::NEG_INFINITY,
        }
    }
    /// how much a push with this turning force turns it
    fn turned(&self, t: V3) -> V3 {
        if self.spin == [0.0; 3] {
            return [0.0; 3];
        }
        let a = unturn(&self.r, t);
        turn(&self.r, [0, 1, 2].map(|k| a[k] * self.spin[k]))
    }
    fn rotate(&mut self, d: V3) {
        if d == [0.0; 3] {
            return;
        }
        let ([x, y, z], [a, b, c, w]) = (scale(d, 0.5), self.q);
        let q = [a + x * w + y * c - z * b, b + y * w + z * a - x * c, c + z * w + x * b - y * a, w - x * a - y * b - z * c];
        let l = q.iter().map(|v| v * v).sum::<f64>().sqrt();
        self.q = q.map(|v| v / l);
        self.r = rotation(self.q);
    }
    /// moves it by a push at the place `at`, from its middle
    fn push(&mut self, at: V3, f: V3) {
        self.p = along(self.p, f, self.light);
        self.rotate(self.turned(cross(at, f)));
    }
    /// how easily it is moved along n at that place
    fn ease(&self, at: V3, n: V3) -> f64 {
        let t = cross(at, n);
        self.light + dot(t, self.turned(t))
    }
    fn energy(&self) -> f64 {
        let w = unturn(&self.r, self.w);
        (dot(self.v, self.v) + (0..3).filter(|k| self.spin[*k] > 0.0).map(|k| w[k] * w[k] * self.light / self.spin[k]).sum::<f64>()) / self.light
    }
}
fn rotation([x, y, z, w]: [f64; 4]) -> [f64; 9] {
    [
        1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - z * w), 2.0 * (x * z + y * w),
        2.0 * (x * y + z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - x * w),
        2.0 * (x * z - y * w), 2.0 * (y * z + x * w), 1.0 - 2.0 * (x * x + y * y),
    ]
}
/// Where a point of a rope is: a place that is given for each picture, or a place on a thing from its middle
#[derive(Clone, Copy)]
enum At {
    Held(usize),
    On(usize, V3),
}
/// Two points that stay this far from each other. `soft` is how much one newton pulls them apart
struct Link {
    a: At,
    b: At,
    far: f64,
    soft: f64,
}

// ---------- the ropes and bodies as js/rope.js tells about them ----------
/// Reads numbers one by one
struct Told<'a>(std::slice::Iter<'a, f64>);
impl Told<'_> {
    fn n(&mut self) -> f64 {
        *self.0.next().expect("rope.js gives all the numbers")
    }
    fn v3(&mut self) -> V3 {
        [self.n(), self.n(), self.n()]
    }
}
/// The end of a rope
#[derive(Clone, Copy)]
enum End {
    Free,
    Held(usize),
    Body(usize, V3),
    /// on another rope, this far along it from 0 to 1
    Rope(usize, f64),
}
struct Ropes {
    things: Vec<Thing>,
    bodies: usize,
    links: Vec<Link>,
    /// the points of each rope
    points: Vec<Vec<At>>,
    /// the group each thing belongs to. Nothing in one group can reach another
    group: Vec<usize>,
    held: Vec<V3>,
    wind: f64,
    time: f64,
}
/// A curve of this length from a to b, as a slack rope hangs, in n points
fn slack(a: V3, b: V3, length: f64, n: usize) -> Vec<V3> {
    let d = sub(b, a);
    let far = len(d);
    let more = (length - far).max(0.0);
    let sag = (0.375 * far.max(0.3 * length) * more).sqrt();
    // not straight, or nothing would tell it which way to bend
    let aside = if d[0].hypot(d[2]) < 0.3 * far || far < 1e-6 { 0.1 * more } else { 0.0 };
    (0..n)
        .map(|i| {
            let t = i as f64 / (n - 1) as f64;
            let p = mix(a, b, t);
            [p[0] + aside * (t * PI).sin(), p[1] - 4.0 * sag * t * (1.0 - t), p[2]]
        })
        .collect()
}
impl Ropes {
    /// `held` has the places that are given for the first picture
    fn read(v: &[f64], held: &[V3]) -> Ropes {
        let mut v = Told(v.iter());
        let (floor, wind) = (v.n(), v.n());
        let bodies = v.n() as usize;
        let mut things: Vec<Thing> = (0..bodies)
            .map(|_| {
                let weight = v.n();
                let (p, lo, hi) = (v.v3(), v.v3(), v.v3());
                let d = [0, 1, 2].map(|k| (hi[k] - lo[k]).max(0.02));
                let mut t = Thing::new(p, weight);
                // as a solid box of that size
                t.spin = [0, 1, 2].map(|k| 12.0 / (weight * (d[(k + 1) % 3].powi(2) + d[(k + 2) % 3].powi(2))));
                t.sail = d[1] * d[2] * 0.7 / weight;
                t.feet = (0..8).map(|c| sub([0, 1, 2].map(|k| if c >> k & 1 == 1 { hi[k] } else { lo[k] }), p)).collect();
                // what is in the floor already may stay there
                t.floor = floor.min(lo[1]);
                t
            })
            .collect();
        struct Rope {
            ends: [End; 2],
            length: f64,
            r: f64,
            soft: f64,
            n: usize,
            line: Vec<V3>,
        }
        let ropes: Vec<Rope> = (0..v.n() as usize)
            .map(|_| {
                let (length, r, soft, n) = (v.n(), v.n(), v.n(), v.n() as usize);
                let ends = [0, 1].map(|_| {
                    let (kind, i, p) = (v.n(), v.n() as usize, v.v3());
                    match kind as usize {
                        1 => End::Held(i),
                        2 => End::Body(i, sub(p, things[i].p)),
                        3 => End::Rope(i, p[0]),
                        _ => End::Free,
                    }
                });
                // how it was, if it was there before
                let had = v.n() as usize;
                let line = (0..had).map(|_| v.v3()).collect();
                Rope { ends, length, r, soft, n, line }
            })
            .collect();
        // the points between the ends come first, since other ropes can be tied to them
        let first: Vec<usize> = ropes
            .iter()
            .scan(bodies, |at, q| {
                let a = *at;
                *at += q.n;
                Some(a)
            })
            .collect();
        let mut points: Vec<Vec<At>> = Vec::new();
        let node = |r: usize, t: f64| {
            let n = ropes[r].n;
            (cl((t * (n - 1) as f64).round(), 1.0, (n - 2) as f64)) as usize
        };
        for (r, q) in ropes.iter().enumerate() {
            let inside: Vec<At> = (0..q.n).map(|i| At::On(first[r] + i, [0.0; 3])).collect();
            points.push(inside);
            for (k, e) in q.ends.iter().enumerate() {
                let i = k * (q.n - 1);
                points[r][i] = match *e {
                    End::Free => points[r][i],
                    End::Held(h) => At::Held(h),
                    End::Body(b, p) => At::On(b, p),
                    End::Rope(o, t) => At::On(first[o] + node(o, t), [0.0; 3]),
                };
            }
        }
        // where the points are. Those of a rope that another is tied to come first
        let mut lines: Vec<Option<Vec<V3>>> = ropes.iter().map(|_| None).collect();
        for _ in 0..=ropes.len() {
            for (r, q) in ropes.iter().enumerate() {
                if lines[r].is_some() {
                    continue;
                }
                let place = |k: usize| match q.ends[k] {
                    End::Free => Some(None),
                    End::Held(h) => Some(Some(held[h])),
                    End::Body(b, p) => Some(Some(crate::along(things[b].p, p, 1.0))),
                    End::Rope(o, t) => lines[o].as_ref().map(|l| Some(l[node(o, t)])),
                };
                let (Some(a), Some(b)) = (place(0), place(1)) else { continue };
                let old = (q.line.len() == q.n).then_some(&q.line);
                let down = |p: V3, s: f64| [p[0] + 0.02 * q.length, p[1] - s * q.length, p[2]];
                let a = a.or(old.map(|l| l[0])).or(b.map(|b| down(b, 1.0))).unwrap_or([0.0, q.length, 0.0]);
                let b = b.or(old.map(|l| l[q.n - 1])).unwrap_or_else(|| down(a, 1.0));
                lines[r] = Some(match old {
                    // the same as before, moved along with its ends
                    Some(l) => {
                        let (da, db) = (sub(a, l[0]), sub(b, l[q.n - 1]));
                        l.iter().enumerate().map(|(i, p)| along(*p, mix(da, db, i as f64 / (q.n - 1) as f64), 1.0)).collect()
                    }
                    None => slack(a, b, q.length, q.n),
                });
            }
        }
        let mut links = Vec::new();
        for (r, q) in ropes.iter().enumerate() {
            let seg = q.length / (q.n - 1) as f64;
            // about like nylon, but hollow between the strands
            let weight = (700.0 * PI * q.r * q.r).max(0.004) * seg;
            // ropes that are tied in a ring have no beginning, so they start anywhere
            let line = lines[r].take().unwrap_or_else(|| slack([0.0, 2.0, 0.0], [1.0, 2.0, 0.0], q.length, q.n));
            for p in line {
                let mut t = Thing::new(p, weight);
                t.sail = 2.0 * q.r * seg / weight;
                // one end of it can be below the floor
                t.floor = (floor + q.r).min(p[1]);
                things.push(t);
            }
            // the newtons that would make it twice as long
            let hard = 1e6 * 5e-5f64.powf(cl(q.soft, 0.0, 1.0));
            links.extend(points[r].windows(2).map(|w| Link { a: w[0], b: w[1], far: seg, soft: seg / hard }));
        }
        let mut group: Vec<usize> = (0..things.len()).collect();
        fn top(g: &mut [usize], mut i: usize) -> usize {
            while g[i] != i {
                g[i] = g[g[i]];
                i = g[i];
            }
            i
        }
        for l in &links {
            if let (At::On(a, _), At::On(b, _)) = (l.a, l.b) {
                let (a, b) = (top(&mut group, a), top(&mut group, b));
                group[a] = b;
            }
        }
        let group = (0..things.len()).map(|i| top(&mut group, i)).collect();
        Ropes { things, bodies, links, points, group, held: held.to_vec(), wind, time: 0.0 }
    }
    fn place(&self, a: At) -> V3 {
        match a {
            At::Held(i) => self.held[i],
            At::On(i, p) => along(self.things[i].p, turn(&self.things[i].r, p), 1.0),
        }
    }

    // ---------- one step ----------
    /// `calm` is how much of the speed the air takes each second
    fn step(&mut self, h: f64, calm: f64, blow: bool) {
        self.time += h;
        let t = self.time;
        // it comes slowly, and in gusts
        let gust = (t / 2.0).min(1.0) * (0.62 + 0.24 * (1.1 * t).sin() + 0.14 * (2.7 * t + 1.0).sin());
        let speed = if blow { 15.0 * self.wind * gust } else { 0.0 };
        let keep = (-calm * h).exp();
        for a in &mut self.things {
            a.was = a.p;
            a.q_was = a.q;
            a.v[0] += h * (0.6 * speed * speed * a.sail).min(14.0);
            a.v[1] -= h * PULL;
            a.v = scale(a.v, keep);
            a.w = scale(a.w, keep);
            a.p = along(a.p, a.v, h);
            a.rotate(scale(a.w, h));
        }
        let mut pulled = vec![0.0; self.links.len()];
        for _ in 0..4 {
            let off = self.hold(h, &mut pulled);
            let hit = self.stand();
            if off < 1e-7 && !hit {
                break;
            }
        }
        for a in &mut self.things {
            a.v = scale(sub(a.p, a.was), 1.0 / h);
            let ([x, y, z, w], [i, j, k, l]) = (a.q, a.q_was);
            // the turn from before to now
            let d = [x * l - w * i - y * k + z * j, y * l - w * j - z * i + x * k, z * l - w * k - x * j + y * i];
            let side = if w * l + x * i + y * j + z * k < 0.0 { -2.0 } else { 2.0 };
            a.w = scale(d, side / h);
        }
    }
    /// Makes all the links as long as they should be, and gives how wrong the worst one was. This is Newton's method:
    /// how much each link must pull is found from how all of them change when one of them pulls
    fn hold(&mut self, h: f64, pulled: &mut [f64]) -> f64 {
        let n = self.links.len();
        // what each link pulls in: the thing, the place on it, and the way
        let mut pulls: Vec<[Option<(usize, V3, V3)>; 2]> = Vec::with_capacity(n);
        let mut on: Vec<Vec<(usize, usize)>> = vec![Vec::new(); self.things.len()];
        let mut need = Vec::with_capacity(n);
        let mut worst: f64 = 0.0;
        for (i, l) in self.links.iter().enumerate() {
            let (a, b) = (self.place(l.a), self.place(l.b));
            let d = sub(a, b);
            let way = unit(d);
            let soft = l.soft / (h * h);
            let off = len(d) - l.far + soft * pulled[i];
            worst = worst.max(off.abs());
            need.push(-off);
            let at = |e: At, p: V3, n: V3| match e {
                At::Held(_) => None,
                At::On(t, _) => Some((t, sub(p, self.things[t].p), n)),
            };
            let q = [at(l.a, a, way), at(l.b, b, scale(way, -1.0))];
            for (k, e) in q.iter().enumerate() {
                if let Some((t, ..)) = e {
                    on[*t].push((i, k));
                }
            }
            pulls.push(q);
        }
        // each row only has numbers from the first link it shares something with
        let mut from: Vec<usize> = (0..n).collect();
        for a in on.iter().filter(|a| !a.is_empty()) {
            let low = a[0].0;
            for (i, _) in a {
                from[*i] = from[*i].min(low);
            }
        }
        let mut rows: Vec<Vec<f64>> = (0..n).map(|i| vec![0.0; i - from[i] + 1]).collect();
        for (t, a) in on.iter().enumerate() {
            let t = &self.things[t];
            for (x, &(i, k)) in a.iter().enumerate() {
                let (_, at, way) = pulls[i][k].unwrap();
                let (m, w) = (scale(way, t.light), t.turned(cross(at, way)));
                for &(j, k) in &a[..=x] {
                    let (_, at2, way2) = pulls[j][k].unwrap();
                    let v = dot(m, way2) + dot(w, cross(at2, way2));
                    // a link with both ends on the same thing counts both ways
                    rows[i][j - from[i]] += if i == j && k != a[x].1 { 2.0 * v } else { v };
                }
            }
        }
        for (i, l) in self.links.iter().enumerate() {
            let d = rows[i].last_mut().unwrap();
            *d += l.soft / (h * h) + 1e-9 * *d + 1e-12;
        }
        // Cholesky
        for i in 0..n {
            for j in from[i]..=i {
                let start = from[i].max(from[j]);
                let (a, b) = (&rows[i][start - from[i]..j - from[i]], &rows[j][start - from[j]..j - from[j]]);
                let v = rows[i][j - from[i]] - a.iter().zip(b).map(|(a, b)| a * b).sum::<f64>();
                rows[i][j - from[i]] = if i == j { v.max(1e-14).sqrt() } else { v / rows[j][j - from[j]] };
            }
            let (own, before) = (rows[i].last().unwrap(), &rows[i][..i - from[i]]);
            need[i] = (need[i] - before.iter().zip(&need[from[i]..i]).map(|(a, b)| a * b).sum::<f64>()) / own;
        }
        for i in (0..n).rev() {
            need[i] /= rows[i].last().unwrap();
            let v = need[i];
            for j in from[i]..i {
                need[j] -= rows[i][j - from[i]] * v;
            }
        }
        // all the pushes on a thing together, and then it moves once
        let mut sum = vec![([0.0; 3], [0.0; 3]); self.things.len()];
        for (i, q) in pulls.iter().enumerate() {
            pulled[i] += need[i];
            for (t, at, way) in q.iter().flatten() {
                let f = scale(*way, need[i]);
                sum[*t].0 = along(sum[*t].0, f, 1.0);
                sum[*t].1 = along(sum[*t].1, cross(*at, f), 1.0);
            }
        }
        for (t, (f, w)) in self.things.iter_mut().zip(sum) {
            t.p = along(t.p, f, t.light);
            let w = t.turned(w);
            // a quarter turn at once would end anywhere
            t.rotate(scale(w, (0.5 / len(w).max(1e-9)).min(1.0)));
        }
        worst
    }
    /// Lifts what is below the floor, and lets it drag along it. True if something was
    fn stand(&mut self) -> bool {
        let mut hit = false;
        for t in &mut self.things {
            for i in 0..t.feet.len() {
                let foot = t.feet[i];
                let at = turn(&t.r, foot);
                let deep = t.floor - t.p[1] - at[1];
                if deep <= 1e-9 {
                    continue;
                }
                hit = true;
                let f = deep / t.ease(at, [0.0, 1.0, 0.0]);
                t.push(at, [0.0, f, 0.0]);
                let at = turn(&t.r, foot);
                let old = along(t.was, turn(&rotation(t.q_was), foot), 1.0);
                let mut slid = sub(along(t.p, at, 1.0), old);
                slid[1] = 0.0;
                let far = len(slid);
                if far > 1e-9 {
                    let way = scale(slid, -1.0 / far);
                    t.push(at, scale(way, (far / t.ease(at, way)).min(0.5 * f)));
                }
            }
        }
        hit
    }

    // ---------- many steps ----------
    /// Lets everything come to rest. Each group is stopped when it is fastest, which is where it is lowest, so it
    /// does not swing back and forth for minutes
    fn rest(&mut self) {
        let n = self.things.len();
        let mut before = vec![0.0; n];
        let mut quiet = 0;
        for _ in 0..1500 {
            self.step(1.0 / 60.0, 0.5, false);
            let mut now = vec![0.0; n];
            let mut fast: f64 = 0.0;
            for (i, t) in self.things.iter().enumerate() {
                now[self.group[i]] += t.energy();
                fast = fast.max(len(t.v)).max(len(t.w) * 0.2);
            }
            for (i, t) in self.things.iter_mut().enumerate() {
                let g = self.group[i];
                if now[g] < before[g] {
                    t.v = [0.0; 3];
                    t.w = [0.0; 3];
                }
            }
            for g in 0..n {
                before[g] = if now[g] < before[g] { 0.0 } else { now[g] };
            }
            // it is also slow just after it was stopped, so it must be so for a while
            quiet = if fast < 2e-3 { quiet + 1 } else { 0 };
            if quiet > 12 {
                break;
            }
        }
        for t in &mut self.things {
            t.v = [0.0; 3];
            t.w = [0.0; 3];
        }
    }
    fn tell(&self, out: &mut Vec<f64>) {
        for t in &self.things[..self.bodies] {
            out.extend(t.p);
            out.extend(t.r);
        }
        for p in self.points.iter().flatten() {
            out.extend(self.place(*p));
        }
    }
}
/// How everything hangs in each picture: for each body its middle and how it is turned from the start, and then the points of
/// each rope. `v` is what hangs, and `held` has the places that are given, for one picture after the other.
/// First it comes to rest if `rest`, and then it gets the speed `push` sideways
pub fn hang(v: &[f64], held: &[V3], frames: usize, each: f64, rest: bool, calm: f64, push: V3) -> Vec<f64> {
    let many = held.len() / frames.max(1);
    let mut a = Ropes::read(v, &held[..many]);
    if rest {
        a.rest();
    }
    for t in &mut a.things {
        t.v = push;
    }
    let mut out = Vec::new();
    a.tell(&mut out);
    let steps = (each / STEP).ceil().max(1.0);
    for f in 1..frames {
        let (from, to) = (&held[(f - 1) * many..f * many], &held[f * many..(f + 1) * many]);
        for s in 1..=steps as usize {
            a.held = from.iter().zip(to).map(|(p, q)| mix(*p, *q, s as f64 / steps)).collect();
            a.step(each / steps, calm, true);
        }
        a.tell(&mut out);
    }
    out
}

// ---------- how a rope looks ----------
/// A soft curve through the points of a rope, in pieces of this length, but at most `most` of them
fn smooth(p: &[V3], piece: f64, most: usize) -> Vec<V3> {
    let all: f64 = p.windows(2).map(|w| len(sub(w[1], w[0]))).sum();
    let piece = piece.max(all / most as f64);
    let mut out = vec![p[0]];
    for i in 1..p.len() {
        let q = [p[i.max(2) - 2], p[i - 1], p[i], p[(i + 1).min(p.len() - 1)]];
        let n = (len(sub(q[2], q[1])) / piece).ceil().max(1.0) as usize;
        out.extend((1..=n).map(|k| {
            let t = k as f64 / n as f64;
            [0, 1, 2].map(|c| {
                let [a, b, d, e] = q.map(|q| q[c]);
                (2.0 * b + (d - a) * t + (2.0 * a - 5.0 * b + 4.0 * d - e) * t * t + (3.0 * b - a - 3.0 * d + e) * t * t * t) / 2.0
            })
        }));
    }
    out
}
/// Triangles around a rope and the way out at each corner. `set` has how thick it is compared to half its height, 1 if it
/// is made of strands, and then its points from -1 to 1 in its box
pub fn skin(set: &[f64], rx: f64, rz: f64) -> [Vec<V3>; 2] {
    let (r, strands) = (set[0], set[1] != 0.0);
    let half = [rx, 1.0, rz];
    let mut p: Vec<V3> = Vec::new();
    for q in set[2..].as_chunks::<3>().0 {
        let q = [0, 1, 2].map(|k| q[k] * half[k]);
        // two points in the same place have no direction
        if p.last().is_none_or(|l| len(sub(q, *l)) > 1e-9) {
            p.push(q);
        }
    }
    if p.len() < 2 {
        p = vec![[0.0, 1.0, 0.0], [0.0, -1.0, 0.0]];
    }
    let (around, turns) = if strands { (18, 7.0 * r) } else { (8, f64::INFINITY) };
    let line = smooth(&p, if strands { r } else { 4.0 * r }, if strands { 700 } else { 240 });
    let n = line.len();
    let mut far = vec![0.0; n];
    for i in 1..n {
        far[i] = far[i - 1] + len(sub(line[i], line[i - 1]));
    }
    let all = far[n - 1];
    // if the pieces are too long to show the strands, they are less steep
    let turns = turns.max(all / (n - 1) as f64 * 7.0);
    let way = |i: usize| unit(sub(line[(i + 1).min(n - 1)], line[i.max(1) - 1]));
    let mut side = {
        let w = way(0);
        unit(cross(w, if w[0].abs() < 0.8 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] }))
    };
    let mut rings: Vec<Vec<[V3; 2]>> = Vec::with_capacity(n);
    for i in 0..n {
        let w = way(i);
        // the side follows along without turning by itself
        side = unit(along(side, w, -dot(side, w)));
        let up = cross(w, side);
        // a knot at each end
        let end = far[i].min(all - far[i]) / (2.5 * r);
        let wide = r * if end < 1.0 { 1.0 + 0.6 * (end * PI).sin().max(0.0).sqrt() } else { 1.0 };
        rings.push(
            (0..around)
                .map(|k| {
                    let a = k as f64 * 2.0 * PI / around as f64;
                    // three round strands, 1 at their tops
                    let (b, db) = if strands {
                        let (s, c) = (1.5 * (a - far[i] / turns * 2.0 * PI)).sin_cos();
                        (0.76 + 0.24 * c.abs().sqrt(), -0.18 * s * c.signum() / c.abs().sqrt().max(0.35))
                    } else {
                        (1.0, 0.0)
                    };
                    let (s, c) = a.sin_cos();
                    let (out, on) = (along(scale(side, c), up, s), along(scale(side, -s), up, c));
                    [along(line[i], out, wide * b), unit(along(scale(out, b), on, -db))]
                })
                .collect(),
        );
    }
    let mut out = [Vec::new(), Vec::new()];
    let mut add = |t: [[V3; 2]; 3]| {
        for [p, n] in t {
            out[0].push([0, 1, 2].map(|k| p[k] / half[k]));
            out[1].push(n);
        }
    };
    for w in rings.windows(2) {
        for k in 0..around {
            let j = (k + 1) % around;
            let [a, b, c, d] = [w[0][k], w[0][j], w[1][j], w[1][k]];
            add([a, b, c]);
            add([a, c, d]);
        }
    }
    for (i, to) in [(0, -1.0), (n - 1, 1.0)] {
        let flat = scale(way(i), to);
        for k in 0..around {
            let (a, b) = (rings[i][k][0], rings[i][(k + 1) % around][0]);
            let (a, b) = if to > 0.0 { (a, b) } else { (b, a) };
            add([[line[i], flat], [a, flat], [b, flat]]);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const N: usize = 24;
    /// a body of `weight` with its middle at p, as a box with half its size in s
    fn body(weight: f64, p: V3, s: V3) -> Vec<f64> {
        let mut v = vec![weight];
        v.extend(p);
        v.extend(sub(p, s));
        v.extend(along(p, s, 1.0));
        v
    }
    fn rope(length: f64, soft: f64, ends: [[f64; 5]; 2]) -> Vec<f64> {
        let mut v = vec![length, 0.01, soft, N as f64];
        v.extend(ends.as_flattened());
        v.push(0.0);
        v
    }
    fn told(floor: f64, wind: f64, bodies: &[Vec<f64>], ropes: &[Vec<f64>]) -> Vec<f64> {
        let mut v = vec![floor, wind, bodies.len() as f64];
        v.extend(bodies.concat());
        v.push(ropes.len() as f64);
        v.extend(ropes.concat());
        v
    }
    fn held(i: f64) -> [f64; 5] {
        [1.0, i, 0.0, 0.0, 0.0]
    }
    fn on(b: f64, p: V3) -> [f64; 5] {
        [2.0, b, p[0], p[1], p[2]]
    }
    fn at(v: &[f64], i: usize) -> V3 {
        [v[i], v[i + 1], v[i + 2]]
    }
    fn still(v: &[f64], held: &[V3]) -> Vec<f64> {
        hang(v, held, 1, 1.0, true, 0.0, [0.0; 3])
    }
    fn near(a: V3, b: V3, off: f64) {
        assert!(len(sub(a, b)) < off, "{a:?} is not {b:?}");
    }

    #[test]
    fn a_heavy_thing_hangs_straight_below() {
        for weight in [0.05, 5.0, 800.0] {
            let p = [1.5, 2.0, 0.4];
            let v = told(0.0, 0.0, &[body(weight, p, [0.3; 3])], &[rope(2.0, 0.0, [held(0.0), on(0.0, [1.5, 2.3, 0.4])])]);
            let out = still(&v, &[[0.0, 5.0, 0.0]]);
            near(at(&out, 0), [0.0, 2.7, 0.0], 0.01);
        }
    }
    #[test]
    fn it_tilts_when_it_is_tied_at_a_corner() {
        let v = told(0.0, 0.0, &[body(5.0, [0.0, 2.0, 0.0], [0.3, 0.3, 0.1])], &[rope(1.0, 0.0, [held(0.0), on(0.0, [0.3, 2.3, 0.0])])]);
        let out = still(&v, &[[0.0, 4.0, 0.0]]);
        // the middle is below the knot, half a diagonal down
        near(at(&out, 0), [0.0, 3.0 - 0.3 * 2f64.sqrt(), 0.0], 0.01);
    }
    #[test]
    fn a_slack_rope_makes_a_catenary() {
        let out = still(&told(0.0, 0.0, &[], &[rope(5.0, 0.0, [held(0.0), held(1.0)])]), &[[-2.0, 6.0, 0.0], [2.0, 6.0, 0.0]]);
        // 2 a sinh(2 / a) = 5
        let (mut lo, mut hi) = (0.5, 10.0);
        for _ in 0..60 {
            let a: f64 = (lo + hi) / 2.0;
            if 2.0 * a * (2.0 / a).sinh() > 5.0 { lo = a } else { hi = a }
        }
        let sag = lo * ((2.0 / lo).cosh() - 1.0);
        let low = (0..N).map(|i| out[i * 3 + 1]).fold(9.0, f64::min);
        assert!((6.0 - low - sag).abs() < 0.03, "{} is not {sag}", 6.0 - low);
    }
    #[test]
    fn a_seat_on_two_ropes_is_level() {
        let p = [0.3, 1.0, 0.0];
        let s = [0.5, 0.05, 0.2];
        let v = told(0.0, 0.0, &[body(4.0, p, s)], &[
            rope(2.0, 0.0, [held(0.0), on(0.0, [-0.2, 1.05, 0.0])]),
            rope(2.0, 0.0, [held(1.0), on(0.0, [0.8, 1.05, 0.0])]),
        ]);
        let out = still(&v, &[[-0.5, 4.0, 0.0], [0.5, 4.0, 0.0]]);
        near(at(&out, 0), [0.0, 1.95, 0.0], 0.01);
        assert!(out[3] > 0.9999 && out[7] > 0.9999, "{:?}", &out[3..12]);
    }
    #[test]
    fn it_swings_as_fast_as_a_pendulum() {
        let v = told(-9.0, 0.0, &[body(20.0, [0.0, 2.0, 0.0], [0.05; 3])], &[rope(1.95, 0.0, [held(0.0), on(0.0, [0.0, 2.05, 0.0])])]);
        let (n, each) = (24 * 12, 1.0 / 24.0);
        let out = hang(&v, &vec![[0.0, 4.0, 0.0]; n], n, each, true, 0.0, [0.4, 0.0, 0.0]);
        let x: Vec<f64> = out.chunks_exact(12 + N * 3).map(|q| q[0]).collect();
        // from one way through the middle to the same way again
        let through: Vec<f64> = (1..n).filter(|i| x[i - 1] < 0.0 && x[*i] >= 0.0).map(|i| i as f64 * each).collect();
        let time = (through.last().unwrap() - through[0]) / (through.len() - 1) as f64;
        let right = 2.0 * PI * (2.0 / PULL).sqrt();
        assert!((time / right - 1.0).abs() < 0.03, "{time} is not {right}");
        // without air it goes almost as far at the end
        let far = |a: &[f64]| a.iter().fold(0.0, |m: f64, v| m.max(v.abs()));
        assert!(far(&x[n - 72..]) > 0.8 * far(&x[..72]), "it stops by itself");
    }
    #[test]
    fn the_floor_stops_it_and_a_soft_rope_gets_longer() {
        let b = [body(5.0, [0.0, 2.0, 0.0], [0.3; 3])];
        let tied = |length, soft| still(&told(0.0, 0.0, &b, &[rope(length, soft, [held(0.0), on(0.0, [0.0, 2.3, 0.0])])]), &[[0.0, 4.0, 0.0]]);
        assert!((tied(9.0, 0.0)[1] - 0.3).abs() < 0.01);
        let (hard, soft) = (tied(1.0, 0.0)[1], tied(1.0, 0.8)[1]);
        assert!((hard - 2.7).abs() < 0.005 && soft < hard - 0.05 && soft > 0.31, "{hard} {soft}");
    }
    #[test]
    fn things_hang_on_a_line_between_two_posts() {
        // a line, and a string from the middle of it
        let v = told(0.0, 0.0, &[body(3.0, [0.0, 2.0, 0.0], [0.2; 3])], &[
            rope(4.4, 0.0, [held(0.0), held(1.0)]),
            rope(0.5, 0.0, [[3.0, 0.0, 0.5, 0.0, 0.0], on(0.0, [0.0, 2.2, 0.0])]),
        ]);
        let out = still(&v, &[[-2.0, 4.0, 0.0], [2.0, 4.0, 0.0]]);
        // the line is two straight halves, 2.2 long
        let y = 4.0 - (2.2f64 * 2.2 - 4.0).sqrt() - 0.7;
        assert!((out[1] - y).abs() < 0.06, "{} is not {y}", out[1]);
        near(at(&out, 12 + N * 3), at(&out, 12 + N / 2 * 3), 1e-9);
    }
    #[test]
    fn a_rope_that_is_too_short_is_straight_and_finite() {
        let out = still(&told(0.0, 0.0, &[], &[rope(1.0, 0.0, [held(0.0), held(1.0)])]), &[[-2.0, 6.0, 0.0], [2.0, 6.0, 0.0]]);
        assert!((0..N).all(|i| (out[i * 3 + 1] - 6.0).abs() < 0.02), "{out:?}");
    }
    #[test]
    fn it_follows_what_it_is_tied_to_and_the_wind() {
        let b = [body(1.0, [0.0, 2.0, 0.0], [0.2; 3])];
        let r = [rope(1.0, 0.0, [held(0.0), on(0.0, [0.0, 2.2, 0.0])])];
        let go: Vec<V3> = (0..48).map(|i| [(i as f64 / 24.0).min(1.0) * 2.0, 4.0, 0.0]).collect();
        let out = hang(&told(0.0, 0.0, &b, &r), &go, 48, 1.0 / 24.0, true, 0.15, [0.0; 3]);
        let x = |f: usize| out[f * (12 + N * 3)];
        // it is left behind, and then it swings past
        assert!(x(5) < go[5][0] - 0.1 && (24..48).any(|f| x(f) > 2.1), "{} {}", x(5), x(40));
        let out = hang(&told(0.0, 0.7, &b, &r), &[[0.0, 4.0, 0.0]; 96], 96, 1.0 / 24.0, true, 0.15, [0.0; 3]);
        assert!(x(0).abs() < 0.01 && out[80 * (12 + N * 3)] > 0.03 && out.iter().all(|v| v.is_finite()));
    }
    #[test]
    fn the_skin_is_closed_and_faces_out() {
        for strands in [0.0, 1.0] {
            let set = [0.05, strands, -0.9, 0.9, 0.0, -0.3, -0.7, 0.0, 0.3, -0.7, 0.0, 0.9, 0.9, 0.0];
            let [p, n] = skin(&set, 1.0, 0.1);
            let real: Vec<V3> = p.iter().map(|q| [q[0], q[1], q[2] * 0.1]).collect();
            let mut size = 0.0;
            for (t, n) in real.as_chunks::<3>().0.iter().zip(n.as_chunks::<3>().0) {
                let w = cross(sub(t[1], t[0]), sub(t[2], t[0]));
                size += dot(t[0], cross(t[1], t[2])) / 6.0;
                assert!(len(w) < 1e-9 || dot(w, along(along(n[0], n[1], 1.0), n[2], 1.0)) > 0.0);
            }
            let long = 4.0;
            let round = size / (PI * 0.05 * 0.05 * long);
            assert!(round > 0.6 && round < 1.3, "{round}");
        }
    }
}
