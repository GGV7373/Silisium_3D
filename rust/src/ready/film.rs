//! Where the camera and the shapes are at any second of an animation. js/scene/film.js calls this.
//!
//! What moves has keys: places it reaches at some seconds of its own. Between two keys everything is worked out here.
use crate::{Told, V3, along, angles_of, cl, rot_of, scale, sub, times, turn, unturn};

// ---------- the camera ----------
/// a turn to the side in degrees, height, distance, field of view, lens and focus, and what it looks at
pub type Eye = [f64; 9];
/// The camera at the seconds `at`. Its keys `v` are reached at the seconds `t`. The way is a smooth curve that never goes
/// past a key, and it starts and stops gently
pub fn eyes(t: &[f64], v: &[Eye], at: &[f64]) -> Vec<Eye> {
    let mut v = v.to_vec();
    // turn the short way around
    for i in 1..v.len() {
        let was = v[i - 1][0];
        v[i][0] = was + (v[i][0] - was + 180.0).rem_euclid(360.0) - 180.0;
    }
    let last = v.len() - 1;
    // speed at key i, for each second
    let speed = |i: usize, k: usize| {
        if i == 0 || i == last {
            return 0.0;
        }
        let p = (v[i][k] - v[i - 1][k]) / (t[i] - t[i - 1]);
        let q = (v[i + 1][k] - v[i][k]) / (t[i + 1] - t[i]);
        if p * q > 0.0 { 2.0 * p * q / (p + q) } else { 0.0 }
    };
    at.iter()
        .map(|s| {
            let i = t.partition_point(|v| v <= s).saturating_sub(1).min(last.saturating_sub(1));
            if last == 0 {
                return v[0];
            }
            let far = t[i + 1] - t[i];
            let x = cl((s - t[i]) / far, 0.0, 1.0);
            std::array::from_fn(|k| {
                let (p, q) = (v[i][k], v[i + 1][k]);
                p + (q - p) * x * x * (3.0 - 2.0 * x) + speed(i, k) * far * x * (1.0 - x) * (1.0 - x)
                    - speed(i + 1, k) * far * x * x * (1.0 - x)
            })
        })
        .collect()
}

/// How far something has come after a part t of its time, both from 0 to 1, when it moves as `how` says. A spring goes past
/// the end and back
pub fn ease(how: &str, t: f64) -> f64 {
    let t = cl(t, 0.0, 1.0);
    match how {
        "soft" => t * t * (3.0 - 2.0 * t),
        // faster and faster, until it hits
        "drop" => t * t,
        // it falls, and comes up three times, lower each time. The numbers are where it hits, in parts of 2.75
        "bounce" => {
            let (from, up) = match t * 2.75 {
                v if v < 1.0 => (0.0, 0.0),
                v if v < 2.0 => (1.5, 0.75),
                v if v < 2.5 => (2.25, 0.9375),
                _ => (2.625, 0.984375),
            };
            (t * 2.75 - from).powi(2) + up
        }
        "spring" => 1.0 - (1.0 - t) * (-6.0 * t).exp() * (4.0 * std::f64::consts::PI * t).cos(),
        _ => t,
    }
}

/// How much a lamp shines at second s, from 0 to 1, when it blinks as `how` says. Lamps with another `seed` are broken at
/// other moments, and it is the same every time
pub fn blink(how: &str, s: f64, seed: f64) -> f64 {
    let dice = |v: f64, k: f64| ((v * 127.1 + seed * 311.7 + k).sin() * 43758.5453).rem_euclid(1.0);
    match how {
        "onoff" => (s.rem_euclid(1.0) < 0.5) as u8 as f64,
        // up and down in three seconds, and never quite out
        "pulse" => 0.55 + 0.45 * (s * std::f64::consts::TAU / 3.0).cos(),
        // it works for a while, and then it flickers for a while
        "broken" if dice(s.floor(), 0.0) < 0.55 => [0.05, 0.4, 1.0, 1.0][(dice((s * 14.0).floor(), 7.0) * 4.0) as usize],
        _ => 1.0,
    }
}

// ---------- turns ----------
fn flip(a: &[f64; 9]) -> [f64; 9] {
    std::array::from_fn(|i| a[i % 3 * 3 + i / 3])
}
/// a part t of the shortest turn r, from 0 to 1
fn part(r: &[f64; 9], t: f64) -> [f64; 9] {
    let [a, b, c, d, e, f, g, h, i] = *r;
    let q = if a + e + i > 0.0 {
        [h - f, c - g, d - b, 1.0 + a + e + i]
    } else if a > e && a > i {
        [1.0 + a - e - i, b + d, c + g, h - f]
    } else if e > i {
        [b + d, 1.0 + e - a - i, f + h, c - g]
    } else {
        [c + g, f + h, 1.0 + i - a - e, d - b]
    };
    let l = q.iter().map(|v| v * v).sum::<f64>().sqrt();
    let [x, y, z, w] = q.map(|v| v / l);
    let s = (x * x + y * y + z * z).sqrt();
    let a = s.atan2(w.abs()) * t;
    let k = if s < 1e-9 { 0.0 } else { a.sin() / s * if w < 0.0 { -1.0 } else { 1.0 } };
    crate::rope::rotation([x * k, y * k, z * k, a.cos()])
}

// ---------- shapes ----------
/// Where a shape is: its middle, the angles ry, rx and rz, and its twist and curve
type Stance = [f64; 8];
/// A shape that moves
struct Mover {
    /// the joint on the shape from its middle, for a piece of a person, and the piece it hangs on
    joint: Option<V3>,
    up: Option<usize>,
    keys: Vec<(f64, Stance)>,
}
/// What moves as one: a group, or one shape. In a person, `lead` is the piece that the others follow
struct Set {
    lead: Option<usize>,
    of: Vec<Mover>,
}
fn read(v: &[f64]) -> Vec<Set> {
    let mut v = Told(v.iter());
    let mut n = || v.n();
    (0..n() as usize)
        .map(|_| {
            let (many, lead) = (n() as usize, n());
            let of = (0..many)
                .map(|_| {
                    let (limb, up) = (n() != 0.0, n());
                    let j = [n(), n(), n()];
                    let keys = (0..n() as usize).map(|_| (n(), std::array::from_fn(|_| n()))).collect();
                    Mover { joint: limb.then_some(j), up: (up >= 0.0).then_some(up as usize), keys }
                })
                .collect();
            Set { lead: (lead >= 0.0).then_some(lead as usize), of }
        })
        .collect()
}
const P: fn(&Stance) -> V3 = |q| [q[0], q[1], q[2]];
const R: fn(&Stance) -> [f64; 9] = |q| rot_of(q[3], q[4], q[5]);

impl Set {
    fn at(&self, s: f64, out: &mut Vec<Stance>) {
        // the seconds where one of them has a key
        let mut stops: Vec<f64> = self.of.iter().flat_map(|o| o.keys.iter().map(|k| k.0)).collect();
        stops.sort_by(f64::total_cmp);
        stops.dedup();
        let last = stops.len() - 1;
        let j = stops.partition_point(|v| *v <= s).saturating_sub(1);
        let (t0, t1) = (stops[j], stops[(j + 1).min(last)]);
        let x = if t1 > t0 { cl((s - t0) / (t1 - t0), 0.0, 1.0) } else { 0.0 };
        // starts and stops gently, and keeps its speed at the stops between
        let (m0, m1) = ((j > 0) as u8 as f64, (j + 1 < last) as u8 as f64);
        let t = x * x * (3.0 - 2.0 * x) + m0 * x * (1.0 - x) * (1.0 - x) - m1 * x * x * (1.0 - x);
        // a piece without a key there stands as at the one before
        let place = |o: &Mover, s: f64| o.keys.iter().rfind(|k| k.0 <= s).unwrap_or(&o.keys[0]).1;
        let a: Vec<Stance> = self.of.iter().map(|o| place(o, t0)).collect();
        let b: Vec<Stance> = self.of.iter().map(|o| place(o, t1)).collect();
        let mid = |l: &[Stance]| scale(l.iter().fold([0.0; 3], |n, q| along(n, P(q), 1.0)), 1.0 / l.len() as f64);
        let (ca, cb) = (mid(&a), mid(&b));
        let (ra, rb): (Vec<_>, Vec<_>) = (a.iter().map(R).collect(), b.iter().map(R).collect());
        // the turn of the first piece is the turn of them all
        let h = self.lead.unwrap_or(0);
        let all = times(&rb[h], &flip(&ra[h]));
        let now = part(&all, t);
        let mut done: Vec<(V3, [f64; 9])> = Vec::new();
        for (i, o) in self.of.iter().enumerate() {
            let off = sub(P(&a[i]), ca);
            let (far, here) = (turn(&all, off), turn(&now, off));
            let own = part(&times(&flip(&times(&all, &ra[i])), &rb[i]), t);
            // the way of the middle, the turn around it, and what this piece does by itself
            let mut p: V3 = std::array::from_fn(|k| ca[k] + (cb[k] - ca[k]) * t + here[k] + (b[i][k] - cb[k] - far[k]) * t);
            let mut r = times(&times(&now, &ra[i]), &own);
            if let (Some(_), Some(j), Some(u)) = (self.lead, o.joint, o.up) {
                // it turns around its joint, so arms and legs keep their length
                let (up, ur) = done[u];
                let r0 = times(&flip(&ra[u]), &ra[i]);
                r = times(&ur, &times(&r0, &part(&times(&flip(&r0), &times(&flip(&rb[u]), &rb[i])), t)));
                // where the joint is on the piece it hangs on
                let on = |l: &[Stance], r: &[[f64; 9]]| unturn(&r[u], sub(along(turn(&r[i], j), P(&l[i]), 1.0), P(&l[u])));
                let (j0, j1) = (on(&a, &ra), on(&b, &rb));
                p = sub(along(up, turn(&ur, crate::mix(j0, j1, t)), 1.0), turn(&r, j));
            }
            done.push((p, r));
            let [ry, rx, rz] = angles_of(&r);
            let lean = |k: usize| a[i][k] + (b[i][k] - a[i][k]) * t;
            out.push([p[0], p[1], p[2], ry, rx, rz, lean(6), lean(7)]);
        }
    }
}
/// Where all that moves is at second s, in the order it has in `v`, see placesAt() in film.js
pub fn places(v: &[f64], s: f64) -> Vec<Stance> {
    let mut out = Vec::new();
    for q in read(v) {
        q.at(s, &mut out);
    }
    out
}

/// Where the camera looks, and from how far away, so that the points fill a part of the picture, 0 to 1. `right`, `up` and
/// `ahead` are its directions, and `h` and `v` half of what it sees one unit away. Gives t and dist as in cam()
pub fn frame(points: &[V3], [right, up, ahead]: [V3; 3], [h, v]: [f64; 2], fill: f64) -> [f64; 4] {
    let along = |p: &V3, d: V3| p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
    // the nearest and the farthest of something
    let ends = |f: &dyn Fn(&V3) -> f64| points.iter().map(f).fold([f64::INFINITY, f64::NEG_INFINITY], |[lo, hi], v| [lo.min(v), hi.max(v)]);
    // for the width and the height: where the camera must be to have as much on each side, and how far ahead it can be
    let [(x, near_x), (y, near_y)] = [(right, h * fill), (up, v * fill)].map(|(d, wide)| {
        let most = ends(&|p| along(p, d) - wide * along(p, ahead))[1];
        let least = ends(&|p| along(p, d) + wide * along(p, ahead))[0];
        ((most + least) / 2.0, (least - most) / (2.0 * wide))
    });
    let at = near_x.min(near_y);
    let [lo, hi] = ends(&|p| along(p, ahead));
    // as cleanCam() in files.js
    let dist = ((lo + hi) / 2.0 - at).clamp(1.5, 50.0);
    let t = [0, 1, 2].map(|k| right[k] * x + up[k] * y + ahead[k] * (at + dist));
    [t[0], t[1], t[2], dist]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_camera_shows_all_of_something() {
        // turned 30 degrees and looking 20 degrees down
        let (sy, cy) = (30f64.to_radians()).sin_cos();
        let (sp, cp) = (20f64.to_radians()).sin_cos();
        let d = [[cy, 0.0, -sy], [sy * sp, cp, cy * sp], [sy * cp, -sp, cy * cp]];
        let along = |p: V3, d: V3| p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
        for (size, fill) in [([1.0, 3.0, 0.5], 0.6), ([6.0, 1.0, 2.0], 0.9)] {
            let points: Vec<V3> = (0..8).map(|i| [0, 1, 2].map(|k| [4.0, 2.0, 9.0][k] + if i >> k & 1 == 1 { size[k] } else { -size[k] })).collect();
            let [x, y, z, dist] = frame(&points, d, [0.72, 0.54], fill);
            let eye = [0, 1, 2].map(|k| [x, y, z][k] - d[2][k] * dist);
            let (mut wide, mut high) = ([0f64; 2], [0f64; 2]);
            for p in points {
                let q = [0, 1, 2].map(|k| p[k] - eye[k]);
                let (u, v) = (along(q, d[0]) / along(q, d[2]) / 0.72, along(q, d[1]) / along(q, d[2]) / 0.54);
                wide = [wide[0].min(u), wide[1].max(u)];
                high = [high[0].min(v), high[1].max(v)];
            }
            // one of them is as large as it should be, and neither is larger
            let (w, h) = ((wide[1] - wide[0]) / 2.0, (high[1] - high[0]) / 2.0);
            assert!((w.max(h) - fill).abs() < 0.05 && wide[1].max(-wide[0]).max(high[1]).max(-high[0]) < fill + 1e-9, "{w} and {h} are not {fill}");
        }
        // something tiny is not closer than a camera can be
        assert_eq!(frame(&[[0.0; 3], [0.01; 3]], d, [0.72, 0.54], 0.5)[3], 1.5);
    }

    fn key(s: f64, p: V3, ry: f64) -> Vec<f64> {
        vec![s, p[0], p[1], p[2], ry, 0.0, 0.0, 0.0, 0.0]
    }
    fn one(keys: &[Vec<f64>]) -> Vec<f64> {
        let mut v = vec![0.0, -1.0, 0.0, 0.0, 0.0, keys.len() as f64];
        v.extend(keys.concat());
        v
    }
    fn near(a: &[f64], b: &[f64]) {
        assert!(a.iter().zip(b).all(|(a, b)| (a - b).abs() < 1e-9), "{a:?} is not {b:?}");
    }
    #[test]
    fn everything_has_keys_of_its_own() {
        // two shapes that have nothing to do with each other, with keys at other seconds
        let a = one(&[key(0.0, [0.0; 3], 0.0), key(1.0, [4.0, 0.0, 0.0], 90.0)]);
        let b = one(&[key(0.5, [0.0; 3], 0.0), key(2.5, [0.0, 2.0, 0.0], 0.0)]);
        let v = [vec![2.0, 1.0, -1.0], a, vec![1.0, -1.0], b].concat();
        let at = |s| places(&v, s);
        near(&at(0.5)[0], &[2.0, 0.0, 0.0, 45.0, 0.0, 0.0, 0.0, 0.0]);
        near(&at(0.5)[1], &[0.0; 8]);
        near(&at(1.5)[0], &[4.0, 0.0, 0.0, 90.0, 0.0, 0.0, 0.0, 0.0]);
        near(&at(1.5)[1], &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        near(&at(9.0)[1], &[0.0, 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    }
    #[test]
    fn a_group_turns_as_one() {
        // two pieces that change sides: half way they stand in line with z, and as far apart as before
        let a = one(&[key(0.0, [-1.0, 0.0, 0.0], 0.0), key(2.0, [1.0, 0.0, 0.0], 180.0)]);
        let b = one(&[key(0.0, [1.0, 0.0, 0.0], 0.0), key(2.0, [-1.0, 0.0, 0.0], 180.0)]);
        let q = places(&[vec![1.0, 2.0, -1.0], a, b].concat(), 1.0);
        near(&[q[0][0], q[0][2].abs(), q[1][0], q[1][2].abs()], &[0.0, 1.0, 0.0, 1.0]);
    }
    #[test]
    fn the_camera_passes_every_key_and_turns_the_short_way() {
        let eye = |yaw, dist| [yaw, 0.0, dist, 50.0, 0.0, dist, 0.0, 1.0, 0.0];
        let (t, v) = ([0.0, 1.0, 4.0], [eye(170.0, 5.0), eye(-170.0, 9.0), eye(-150.0, 9.0)]);
        let a = eyes(&t, &v, &[0.0, 0.5, 1.0, 4.0, 9.0]);
        near(&a.iter().map(|e| e[2]).collect::<Vec<_>>(), &[5.0, a[1][2], 9.0, 9.0, 9.0]);
        near(&[a[2][0], a[3][0]], &[190.0, 210.0]);
        assert!(a[1][0] > 170.0 && a[1][0] < 190.0);
        // one key stands still
        near(&eyes(&[2.0], &v[..1], &[0.0, 7.0])[1], &v[0]);
    }
    #[test]
    fn every_way_to_move_gets_there() {
        for how in ["soft", "straight", "drop", "bounce", "spring"] {
            near(&[ease(how, -1.0), ease(how, 0.0), ease(how, 1.0), ease(how, 2.0)], &[0.0, 0.0, 1.0, 1.0]);
            // and never jumps on the way
            let far = (0..1000).map(|i| (ease(how, (i + 1) as f64 / 1e3) - ease(how, i as f64 / 1e3)).abs()).fold(0.0, f64::max);
            assert!(far < 0.01, "{how} jumps {far}");
        }
        near(&[ease("straight", 0.3), ease("drop", 0.5), ease("bounce", 1.0 / 2.75), ease("bounce", 1.5 / 2.75)], &[0.3, 0.25, 1.0, 0.75]);
        assert!(ease("spring", 0.25) > 1.1 && ease("spring", 0.5) < 1.0);
    }
    #[test]
    fn lamps_blink() {
        let all = |how: &str, seed| (0..480).map(|i| blink(how, i as f64 / 24.0, seed)).collect::<Vec<_>>();
        near(&all("onoff", 1.0)[..25], &[[1.0; 12], [0.0; 12]].concat());
        near(&[blink("pulse", 0.0, 1.0), blink("pulse", 1.5, 1.0), blink("pulse", 3.0, 1.0)], &[1.0, 0.1, 1.0]);
        let tube = all("broken", 1.0);
        let on = tube.iter().filter(|v| **v == 1.0).count();
        assert!((240..450).contains(&on), "a broken tube is on {on} of 480 times");
        assert!(tube == all("broken", 1.0) && tube != all("broken", 2.0));
        assert!(tube.iter().all(|v| (0.0..=1.0).contains(v)));
    }
    #[test]
    fn a_part_of_a_turn() {
        let r = rot_of(120.0, 0.0, 0.0);
        near(&angles_of(&part(&r, 0.25)), &[30.0, 0.0, 0.0]);
        near(&part(&r, 1.0), &r);
    }
}
