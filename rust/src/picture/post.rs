//! What is done to a finished picture: bloom, flares, stars, looks, retro filters and fewer colors. See js/draw/render.js
use crate::{V3, cl};

/// Red, green, blue and how solid it is, for each pixel
type Pixel = [u8; 4];

/// The nearest color there is, and the even one in the middle of two, as in the pictures of JavaScript
fn byte(v: f64) -> u8 {
    // after adding so much, whole numbers are all there is room for. It is quicker than round_ties_even()
    (cl(v, 0.0, 255.0) + 6755399441055744.0).to_bits() as u8
}
/// lightens a pixel with color c, from 0 to 1, without going past white
fn lighten(d: &mut Pixel, c: V3, a: f64) {
    for i in 0..3 {
        d[i] = byte(255.0 - (255.0 - d[i] as f64) * (1.0 - (c[i] * a).min(1.0)));
    }
    // light in front of nothing
    if d[3] < 255 {
        let top = c[0].max(c[1]).max(c[2]);
        d[3] = byte(255.0 - (255.0 - d[3] as f64) * (1.0 - (top * a).min(1.0)));
    }
}
/// Averages of 2r + 1 values along each line. The result is turned on its side, so running it twice blurs both ways
fn blur_lines(a: &[[f32; 3]], w: usize, h: usize, r: usize) -> Vec<[f32; 3]> {
    let mut o = vec![[0.0; 3]; a.len()];
    let n = 1.0 / (2 * r + 1) as f64;
    for (y, line) in a.chunks_exact(w).enumerate() {
        let mut s = [0.0; 3];
        for p in line.iter().take(r) {
            (0..3).for_each(|c| s[c] += p[c] as f64);
        }
        for x in 0..w {
            let on = line.get(x + r).unwrap_or(&[0.0; 3]);
            let off = if x > r { &line[x - r - 1] } else { &[0.0; 3] };
            for c in 0..3 {
                s[c] += on[c] as f64 - off[c] as f64;
                o[x * h + y][c] = (s[c] * n) as f32;
            }
        }
    }
    o
}
/// Soft halo around the pixels marked in `hot`, worked out in a small copy of the picture so it looks the same and stays
/// quick at every size
pub fn bloom(d: &mut [Pixel], hot: &[u8], wide: usize, power: f64) {
    let high = d.len() / wide;
    let s = (wide.max(high) as f64 / 320.0).round().max(1.0) as usize;
    let (w, h) = (wide.div_ceil(s), high.div_ceil(s));
    let mut a = vec![[0f32; 3]; w * h];
    for (y, (line, hot)) in d.chunks_exact(wide).zip(hot.chunks_exact(wide)).enumerate() {
        let to = a[y / s * w..].iter_mut();
        for ((to, line), hot) in to.zip(line.chunks(s)).zip(hot.chunks(s)) {
            for (p, q) in line.iter().zip(hot).filter(|(_, q)| **q > 0) {
                let q = *q as f64 / (65025 * s * s) as f64;
                (0..3).for_each(|c| to[c] = (to[c] as f64 + p[c] as f64 * q) as f32);
            }
        }
    }
    let mut blur = |r| {
        for _ in 0..3 {
            a = blur_lines(&blur_lines(&a, w, h, r), h, w, r);
        }
        a.clone()
    };
    // a tight halo and a wide one
    let mut sum = blur(2);
    for (p, q) in sum.iter_mut().zip(blur(8)) {
        (0..3).for_each(|c| p[c] = ((p[c] as f64 * 0.6 + q[c] as f64 * 0.9) * power) as f32);
    }
    // between which two points a pixel is, and how far
    let between = |x: usize, n: usize| {
        let u = cl((x as f64 + 0.5) / s as f64 - 0.5, 0.0, (n - 1) as f64);
        (u as usize, (u as usize + 1).min(n - 1), u.fract())
    };
    let across: Vec<_> = (0..wide).map(|x| between(x, w)).collect();
    for (y, line) in d.chunks_exact_mut(wide).enumerate() {
        let (j, j1, fy) = between(y, h);
        let (up, low) = (&sum[j * w..][..w], &sum[j1 * w..][..w]);
        for (p, (i, i1, fx)) in line.iter_mut().zip(&across) {
            let g = [0, 1, 2].map(|c| {
                let mix = |l: &[[f32; 3]]| l[*i][c] as f64 * (1.0 - fx) + l[*i1][c] as f64 * fx;
                mix(up) * (1.0 - fy) + mix(low) * fy
            });
            lighten(p, g, 1.0);
        }
    }
}
/// divides the colors by how solid they are, as picture files want them; see dot() in camera.rs
pub fn unmix(d: &mut [Pixel]) {
    // the answer for each color and how solid it is
    let to: Vec<[u8; 256]> =
        (0..256).map(|a| std::array::from_fn(|v| byte(v as f64 * 255.0 / a as f64))).collect();
    for p in d.iter_mut().filter(|p| p[3] > 0 && p[3] < 255) {
        (0..3).for_each(|c| p[c] = to[p[3] as usize][p[c] as usize]);
    }
}
/// calls f(pixel, x, y) for the pixels up to r from `at`; x and y go from -1 to 1
fn around(d: &mut [Pixel], wide: usize, at: [f64; 2], r: f64, mut f: impl FnMut(&mut Pixel, f64, f64)) {
    let span = |m: f64, n: usize| (m - r).ceil().max(0.0) as usize..((m + r).floor() + 1.0).clamp(0.0, n as f64) as usize;
    for y in span(at[1], d.len() / wide) {
        for x in span(at[0], wide) {
            f(&mut d[y * wide + x], (x as f64 - at[0]) / r, (y as f64 - at[1]) / r);
        }
    }
}
/// place on the line (1 is the light, -1 the opposite side), size, strength and tint
const CIRCLES: [(f64, f64, f64, V3); 7] = [
    (0.62, 0.035, 0.3, [1.0, 0.75, 0.4]),
    (0.4, 0.07, 0.16, [0.5, 1.0, 0.6]),
    (0.18, 0.022, 0.35, [0.5, 0.8, 1.0]),
    (-0.22, 0.045, 0.24, [1.0, 0.5, 0.4]),
    (-0.45, 0.1, 0.13, [0.4, 0.7, 1.0]),
    (-0.72, 0.03, 0.32, [0.8, 0.5, 1.0]),
    (-1.05, 0.17, 0.12, [0.5, 1.0, 0.8]),
];
/// A glow with rays, and circles on the line through the middle of the picture. A light is its place from the middle, its
/// strength and its color
pub fn flare(d: &mut [Pixel], wide: usize, lights: &[[f64; 6]]) {
    let (w, h) = (wide as f64, (d.len() / wide) as f64);
    for [x, y, s, r, g, b] in lights {
        let col = [*r, *g, *b];
        let at = |t: f64| [w / 2.0 + x * t - 0.5, h / 2.0 + y * t - 0.5];
        around(d, wide, at(1.0), 0.42 * h, |p, x, y| {
            let r = (x * x + y * y).sqrt();
            if r < 1.0 {
                let a = y.atan2(x);
                let rays = 0.6 + 0.4 * (a * 6.0 + 0.5).cos() * (a * 10.0).cos();
                let glow = 0.35 * (1.0 - r).powi(3) * rays + 0.9 * cl(1.0 - r * 7.0, 0.0, 1.0).powf(1.5);
                lighten(p, col, s * glow);
            }
        });
        for (t, r, a, tint) in CIRCLES {
            let e = [0, 1, 2].map(|i| tint[i] * (0.4 + 0.6 * col[i]));
            around(d, wide, at(t), r * h, |p, x, y| {
                let q = (x * x + y * y).sqrt();
                // evenly filled, with a brighter edge
                lighten(p, e, s * a * (0.55 + 0.6 * q.powi(8)) * cl((1.0 - q) * r * h * 0.6, 0.0, 1.0));
            });
        }
    }
}
/// The highlights in `hot`: the pixel in the middle of each, and how many there are. All shining pixels that touch each
/// other are one
pub fn highlights(mut hot: Vec<u8>, w: usize) -> Vec<f64> {
    // what has been counted is taken away
    let shines = |v: &mut u8| *v >= 100 && std::mem::take(v) > 0;
    let mut out = Vec::new();
    for i in 0..hot.len() {
        if !shines(&mut hot[i]) {
            continue;
        }
        let mut a = vec![i];
        let mut j = 0;
        while j < a.len() {
            let k = a[j];
            let x = k % w;
            let near = [(x > 0).then(|| k - 1), (x < w - 1).then_some(k + 1), k.checked_sub(w), Some(k + w)];
            a.extend(near.into_iter().flatten().filter(|k| hot.get_mut(*k).is_some_and(shines)));
            j += 1;
        }
        let n = a.len() as f64;
        let mean = |f: fn(usize, usize) -> usize| a.iter().map(|k| f(*k, w)).sum::<usize>() as f64 / n;
        let (mx, my) = (mean(|k, w| k % w), mean(|k, w| k / w));
        let far = |k: &usize| ((k % w) as f64 - mx).powi(2) + ((k / w) as f64 - my).powi(2);
        let k = a.iter().min_by(|p, q| far(p).total_cmp(&far(q))).unwrap();
        out.extend([*k as f64, n]);
    }
    out
}
/// Four-pointed stars. Each is x, y and how large
pub fn stars(d: &mut [Pixel], wide: usize, stars: &[[f64; 3]]) {
    for [x, y, r] in stars {
        around(d, wide, [*x, *y], *r, |p, u, v| {
            let (a, b) = (u.abs(), v.abs());
            let l = a.max(b);
            let w = (0.7 + 0.05 * r * (1.0 - l).powi(2)) / r; // thin tips, at least a pixel wide
            let arms = (1.0 - l) * (1.0 - l).sqrt() * cl(1.5 - a.min(b) / w, 0.0, 1.0);
            lighten(p, [1.0; 3], arms + 0.5 * cl(1.0 - (u * u + v * v).sqrt() * 3.0, 0.0, 1.0).powi(2));
        });
    }
}
/// Changes the colors of the finished picture, see `look` in OPT in js/scene/scenes.js
pub fn look(d: &mut [Pixel], kind: &str) {
    let tint = match kind {
        "sepia" => [1.12, 0.96, 0.74],
        "warm" => [1.12, 1.0, 0.82],
        "cool" => [0.85, 1.0, 1.14],
        _ => [1.0; 3],
    };
    let gray = kind == "bw" || kind == "sepia";
    // what each of the 256 values becomes
    let to = tint.map(|t| {
        std::array::from_fn::<u8, 256, _>(|i| {
            let v = i as f64 / 255.0;
            let v = if kind == "bold" { byte(255.0 * v * v * (3.0 - 2.0 * v)) } else { i as u8 };
            byte(v as f64 * t)
        })
    });
    for p in d {
        if gray {
            let v = byte(0.299 * p[0] as f64 + 0.587 * p[1] as f64 + 0.114 * p[2] as f64);
            (0..3).for_each(|c| p[c] = v);
        }
        (0..3).for_each(|c| p[c] = to[c][p[c] as usize]);
    }
}
/// Colors the whole picture: `power` is from 0, as it was, to 1, where only the color c is left, in light and dark. Black
/// stays black, and white gets the color
pub fn tint(d: &mut [Pixel], c: V3, power: f64) {
    let top = c[0].max(c[1]).max(c[2]);
    // black has no color to give, so it takes the colors away
    let c = if top > 0.0 { c.map(|v| v / top) } else { [1.0; 3] };
    for p in d {
        let v = [0, 1, 2].map(|i| p[i] as f64);
        let light = 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
        (0..3).for_each(|i| p[i] = byte(crate::mix(v, c.map(|k| k * light), power)[i]));
    }
}
/// Darkens the picture towards the corners, as an old lens does. `power` is how much of the light is gone in the corner
pub fn corners(d: &mut [Pixel], wide: usize, power: f64) {
    let (w, h) = (wide as f64, (d.len() / wide) as f64);
    for (y, line) in d.chunks_exact_mut(wide).enumerate() {
        let v = (2.0 * y as f64 + 1.0) / h - 1.0;
        for (x, p) in line.iter_mut().enumerate() {
            let u = (2.0 * x as f64 + 1.0) / w - 1.0;
            // from 0 in the middle to 1 in the corner
            let r = (u * u + v * v) / 2.0;
            let k = 1.0 - power * r * r.sqrt();
            (0..3).for_each(|c| p[c] = byte(p[c] as f64 * k));
        }
    }
}
/// Colors that come apart towards the corners, as in an old lens: green and even more red are spread a little. `power` is
/// how far, where 1 is the way from the middle to the corner
pub fn color_edges(d: &mut [Pixel], wide: usize, power: f64) {
    let old = d.to_vec();
    let high = d.len() / wide;
    // where line or column i comes from, as two beside each other and how far between them. It is never outside
    let from = |i: usize, n: usize, k: f64| {
        let m = (n - 1) as f64 / 2.0;
        let u = m + (i as f64 - m) * k;
        (u as usize, (u as usize + 1).min(n - 1), u.fract())
    };
    for (c, k) in [(0, 1.0 - power), (1, 1.0 - power / 2.0)] {
        let across: Vec<_> = (0..wide).map(|x| from(x, wide, k)).collect();
        for (y, line) in d.chunks_exact_mut(wide).enumerate() {
            let (j, j1, fy) = from(y, high, k);
            let (up, low) = (&old[j * wide..][..wide], &old[j1 * wide..][..wide]);
            for (p, (i, i1, fx)) in line.iter_mut().zip(&across) {
                let mix = |l: &[Pixel]| l[*i][c] as f64 * (1.0 - fx) + l[*i1][c] as f64 * fx;
                p[c] = byte(mix(up) * (1.0 - fy) + mix(low) * fy);
            }
        }
    }
}
/// Scan lines, film grain or VHS on the finished picture. Everything is measured from the size of the picture. The noise
/// only depends on the number of the frame in a video
pub fn retro(d: &mut [Pixel], wide: usize, kind: &str, frame: f64) {
    let (w, h) = (wide as f64, (d.len() / wide) as f64);
    let lines = (h / 240.0).round().max(2.0) as usize;
    let dark = |y: usize| (y % lines) as f64 >= lines as f64 / 2.0;
    let mut seed = 7 + frame as i32 * 7919;
    let mut q = || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        seed as u32 as f64 / 4294967296.0
    };
    if kind == "scan" {
        let to = [1.08, 0.62].map(|k| std::array::from_fn::<u8, 256, _>(|v| byte(v as f64 * k)));
        for (y, line) in d.chunks_exact_mut(wide).enumerate() {
            let to = &to[dark(y) as usize];
            line.iter_mut().for_each(|p| (0..3).for_each(|c| p[c] = to[p[c] as usize]));
        }
        return;
    }
    if kind == "grain" {
        let s = (h / 480.0).round().max(1.0) as usize;
        let mut row = vec![0f32; wide.div_ceil(s)];
        for (y, line) in d.chunks_exact_mut(wide).enumerate() {
            if y % s == 0 {
                row.iter_mut().for_each(|v| *v = ((q() + q() - 1.0) * 26.0) as f32);
            }
            for (part, v) in line.chunks_mut(s).zip(&row) {
                part.iter_mut().for_each(|p| (0..3).for_each(|c| p[c] = byte(p[c] as f64 + *v as f64)));
            }
        }
        return;
    }
    // VHS: sharp enough brightness, but smeared colors that sit too far right, lines that wobble, and a torn strip at
    // the bottom
    let smear = (w / 80.0).round().max(1.0) as usize;
    let mut light = vec![0f32; wide];
    let mut sums = vec![[0f32; 2]; wide + 1]; // running sums of the two color channels
    let torn = h * 0.965;
    let mut wob = 0;
    for (y, line) in d.chunks_exact_mut(wide).enumerate() {
        let fy = y as f64;
        let tear = fy > torn;
        for (x, p) in line.iter().enumerate() {
            let [r, g, b] = [0, 1, 2].map(|c| p[c] as f64);
            light[x] = (0.299 * r + 0.587 * g + 0.114 * b) as f32;
            let l = light[x] as f64;
            sums[x + 1] = [(sums[x][0] as f64 + r - l) as f32, (sums[x][1] as f64 + b - l) as f32];
        }
        if y % lines == 0 {
            let wave = (fy / h * 19.0).sin() * 0.8 + (q() - 0.5) * if tear { 26.0 } else { 1.6 };
            let pull = if tear { (fy - torn) / (h - torn) * w * 0.05 } else { 0.0 };
            wob = (wave * (w / 640.0) + pull + 0.5).floor() as isize;
        }
        let k = if dark(y) { 0.9 } else { 1.02 };
        let often = if tear { 0.02 } else { 0.00002 } * (640.0 / w);
        // white streaks where the tape is worn
        let mut streak = 0;
        for (x, p) in line.iter_mut().enumerate() {
            let at = (x as isize + wob).clamp(0, wide as isize - 1) as usize;
            let l = at.saturating_sub(smear * 2);
            let r = (at + 1).min(wide).max(l + 1);
            let [a, b] = [0, 1].map(|c| (sums[r][c] as f64 - sums[l][c] as f64) / (r - l) as f64 * 0.95);
            if q() < often {
                streak = (w * 0.03 * q()).round() as usize;
            }
            let v = (light[at] as f64 + light[at.saturating_sub(1)] as f64) / 2.0 * k * 0.94
                + 10.0
                + (q() - 0.5) * 14.0
                + if streak > 0 { 110.0 } else { 0.0 };
            streak = streak.saturating_sub(1);
            p[0] = byte(v + a);
            p[1] = byte(v - (0.299 * a + 0.114 * b) / 0.587);
            p[2] = byte(v + b);
        }
    }
}
/// Some of the colors in the picture, each with how many pixels have it
struct Colors {
    a: Vec<[u32; 4]>,
    count: f64,
    /// the channel where they are the most different, and how much there is to win by splitting them
    widest: usize,
    size: f64,
}
impl Colors {
    fn new(a: Vec<[u32; 4]>) -> Colors {
        let span = [0, 1, 2].map(|c| {
            let v = a.iter().map(|p| p[c]);
            v.clone().max().unwrap_or(0) - v.min().unwrap_or(0)
        });
        let most = span.into_iter().max().unwrap();
        let widest = span.iter().position(|v| *v == most).unwrap();
        let count = a.iter().map(|p| p[3] as f64).sum::<f64>();
        Colors { a, count, widest, size: most as f64 * count.sqrt() }
    }
}
/// the place of a color among 32 x 32 x 32
fn cube(p: [u8; 3]) -> usize {
    (p[0] as usize >> 3) << 10 | (p[1] as usize >> 3) << 5 | p[2] as usize >> 3
}
/// Leaves only `n` colors, with dots of the others in between if `dither`
pub fn fewer_colors(d: &mut [Pixel], wide: usize, n: usize, dither: bool) {
    let mut hist = vec![0u32; 32768];
    let mut used = Vec::new(); // the colors in hist, in the order they turn up
    for [r, g, b, _] in d.iter() {
        let k = cube([*r, *g, *b]);
        if hist[k] == 0 {
            used.push(k as u32);
        }
        hist[k] += 1;
    }
    let all = used.iter().map(|k| [k >> 10, k >> 5 & 31, k & 31, hist[*k as usize]]).collect();
    let mut boxes = vec![Colors::new(all)];
    while boxes.len() < n {
        let i = (0..boxes.len()).reduce(|i, j| if boxes[j].size > boxes[i].size { j } else { i }).unwrap();
        if boxes[i].size == 0.0 {
            break;
        }
        let Colors { mut a, count, widest, .. } = boxes.remove(i);
        a.sort_by_key(|p| p[widest]);
        let (mut s, mut j) = (0.0, 0);
        while j < a.len() - 1 && s + a[j][3] as f64 <= count / 2.0 {
            s += a[j][3] as f64;
            j += 1;
        }
        let rest = a.split_off(j.max(1));
        boxes.splice(i..i, [Colors::new(a), Colors::new(rest)]);
    }
    let mean = |b: &Colors, c| b.a.iter().map(|p| p[c] as f64 * p[3] as f64).sum::<f64>() / b.count;
    let palette: Vec<V3> = boxes.iter().map(|b| [0, 1, 2].map(|c| (mean(b, c) * 8.2258).min(255.0))).collect();
    let mut known = vec![usize::MAX; 32768];
    // how far off the pixels are, handed on to those beside and below
    let mut now = vec![[0f32; 3]; wide + 2];
    let mut next = now.clone();
    for line in d.chunks_exact_mut(wide) {
        next.fill([0.0; 3]);
        for (x, p) in line.iter_mut().enumerate() {
            let v = [0, 1, 2].map(|c| cl(p[c] as f64 + now[x + 1][c] as f64, 0.0, 255.0));
            let at = &mut known[cube(v.map(|v| v as u8))];
            if *at == usize::MAX {
                let mut near = f64::INFINITY;
                for (i, q) in palette.iter().enumerate() {
                    let far = (q[0] - v[0]).powi(2) + (q[1] - v[1]).powi(2) * 1.6 + (q[2] - v[2]).powi(2);
                    if far < near {
                        (near, *at) = (far, i);
                    }
                }
            }
            let q = palette[*at];
            for c in 0..3 {
                p[c] = byte(q[c]);
                if dither {
                    let f = cl(v[c] - q[c], -40.0, 40.0) / 16.0;
                    let add = |to: &mut f32, f: f64| *to = (*to as f64 + f) as f32;
                    add(&mut now[x + 2][c], f * 7.0);
                    add(&mut next[x][c], f * 3.0);
                    add(&mut next[x + 1][c], f * 5.0);
                    add(&mut next[x + 2][c], f);
                }
            }
        }
        std::mem::swap(&mut now, &mut next);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn highlights_that_touch_are_one() {
        #[rustfmt::skip]
        let hot = [
            255, 255, 0, 0,
            0,   200, 0, 0,
            100, 0,   0, 99,
        ];
        assert_eq!(highlights(hot.to_vec(), 4), [1.0, 3.0, 8.0, 1.0]);
    }
    #[test]
    fn an_old_lens_changes_the_corners_and_not_the_middle() {
        let (w, h) = (41, 31);
        let gray: Vec<Pixel> = vec![[200, 200, 200, 255]; w * h];
        let mut d = gray.clone();
        corners(&mut d, w, 0.5);
        assert_eq!(d[15 * w + 20], gray[0]);
        assert!(d[0][0] < 115 && d[0] == d[w * h - 1] && d[0][3] == 255 && d[10][0] > d[0][0], "{:?}", d[0]);
        // an even picture has no edges to color
        let mut d = gray.clone();
        color_edges(&mut d, w, 0.1);
        assert!(d == gray);
        // a white line far out is red outside it and blue where it was, and one in the middle stays white
        let line = |x: usize| {
            let mut d: Vec<Pixel> = (0..w * h).map(|i| if i % w == x { [255; 4] } else { [0, 0, 0, 255] }).collect();
            color_edges(&mut d, w, 0.1);
            d[15 * w..][..w].to_vec()
        };
        assert_eq!(line(20)[20], [255; 4]);
        let far = line(36);
        assert!(far[38][0] > 100 && far[38][2] == 0 && far[36][2] == 255 && far[36][0] < 50, "{:?}", &far[34..]);
    }
    #[test]
    fn a_tint_keeps_black_and_how_solid_it_is() {
        let old: [Pixel; 3] = [[0, 0, 0, 255], [255, 255, 255, 90], [200, 100, 50, 255]];
        let after = |c, power| {
            let mut d = old;
            tint(&mut d, c, power);
            d
        };
        assert_eq!(after([1.0, 0.0, 0.0], 0.0), old);
        // a dark color gives the same as a bright one
        let teal = after([0.0, 0.25, 0.5], 1.0);
        assert_eq!(teal[..2], [[0, 0, 0, 255], [0, 128, 255, 90]]);
        assert_eq!(after([0.0; 3], 1.0)[2], [124, 124, 124, 255]);
        // half of it is in the middle
        let half = after([0.0, 0.25, 0.5], 0.5)[2];
        assert!((0..3).all(|i| (half[i] as f64 * 2.0 - old[2][i] as f64 - teal[2][i] as f64).abs() <= 2.0), "{half:?}");
    }
    #[test]
    fn fewer_colors_keeps_those_there_are() {
        let mut d: Vec<Pixel> = [[0, 0, 0, 255], [248, 0, 0, 9]].repeat(8);
        let old = d.clone();
        fewer_colors(&mut d, 4, 16, true);
        assert!(d.iter().zip(&old).all(|(p, q)| p[0].abs_diff(q[0]) < 8 && p[1..] == q[1..]));
    }
}
