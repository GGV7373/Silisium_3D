//! Noise, and sky()
use crate::{Floor, PI, V3, World, along, cl, dot, floor, max, min, mix, part};

/// A fixed random number for square i, j
pub fn dice(g: &[f32], i: i64, j: i64) -> f64 {
    g[((i & 255) | ((j & 255) << 8)) as usize] as f64
}
pub fn noise(g: &[f32], x: f64, y: f64) -> f64 {
    let (xi, yi) = (floor(x), floor(y));
    let (u, v) = (part(x), part(y));
    let u = u * u * (3.0 - 2.0 * u);
    let v = v * v * (3.0 - 2.0 * v);
    (dice(g, xi, yi) * (1.0 - u) + dice(g, xi + 1, yi) * u) * (1.0 - v)
        + (dice(g, xi, yi + 1) * (1.0 - u) + dice(g, xi + 1, yi + 1) * u) * v
}
pub fn fbm(g: &[f32], mut x: f64, mut y: f64, n: usize) -> f64 {
    let (mut s, mut a) = (0.0, 0.5);
    for i in 0..n {
        s += a * noise(g, x + (i * 17) as f64, y + (i * 9) as f64);
        x *= 2.0;
        y *= 2.0;
        a *= 0.5;
    }
    s
}

impl World<'_> {
    /// The color of the sky in direction d
    pub(crate) fn sky(&self, d: V3) -> V3 {
        let k = self.scene;
        let [x, y, z] = d;
        let up = if k.fade { (y + 1.0) / 2.0 } else { (y + 0.05) / 1.05 };
        let mut c = k.lut[cl(up * 256.0, 0.0, 256.0) as usize];
        let planet = k.pr > 0.01 && dot(d, k.p) > k.pc;
        if planet && k.bars > 0.0 {
            // a flat sun that the sky shows through in stripes, which get wider further down
            let y = dot(d, k.u) / k.ps;
            let low = cl((0.15 - y) / 1.15, 0.0, 1.0);
            if low == 0.0 || part(low * k.bars) > 0.15 + 0.45 * low {
                c = mix(k.pcol, k.ptop, cl(y * 0.6 + 0.5, 0.0, 1.0));
            }
        } else if planet {
            let px = dot(d, k.r) / k.ps;
            let py = dot(d, k.u) / k.ps;
            let pz = max(1.0 - px * px - py * py, 0.0).sqrt();
            let l = cl(-0.75 * px + 0.45 * py + 0.45 * pz, 0.0, 1.0) * 0.95;
            let n = cl((fbm(self.g, px * 1.2 + 5.0, (py + 0.25 * px) * 7.0 + 20.0, 4) - 0.3) * 2.8, 0.0, 1.0);
            let half = [0.5 + 0.5 * n, 0.5 + 0.5 * n, 0.6 + 0.4 * n];
            let more = [0.35, 0.3, 0.2];
            c = [0, 1, 2].map(|i| c[i] * 0.35 + (k.pcol[i] * half[i] + more[i] * n * n) * l);
        } else if k.stars && y > 0.28 {
            let u = x.atan2(z) * 150.0;
            let v = y * 190.0;
            if dice(self.g, floor(u), floor(v)) > 0.9975 {
                // a round dot in the middle of its square; the squares get narrow and tall higher up
                let h = max(1.0 - y * y, 1e-4).sqrt();
                let a = ((part(u) - 0.5) / 150.0) * h;
                let b = (part(v) - 0.5) / 190.0 / h;
                let q = 0.9 * cl(2.0 - (a * a + b * b).sqrt() / 0.0015, 0.0, 1.0);
                c = c.map(|v| v + q);
            }
        }
        if k.clouds > 0.0 && y > 0.005 {
            let q = 0.7 / max(y, 0.02);
            let a = cl((fbm(self.g, x * q + 40.0, z * q + 8.0, 4) - 0.5) * 4.0, 0.0, 1.0)
                * min(y * 7.0, 1.0)
                * cl(1.1 - y * 1.7, 0.0, 1.0)
                * k.clouds;
            c = along(c, [k.cloud[0] - c[0], k.cloud[1] - c[1], k.cloud[2] - c[2]], a);
        }
        if y > -0.03 && y < 0.2 {
            let u = ((x.atan2(z) / (2.0 * PI) + 1.0) % 1.0) * 2048.0;
            let i = u as usize;
            let h = k.mt[i] + (k.mt[i + 1] - k.mt[i]) * (u - i as f64);
            if y < h {
                c = mix(k.m1, k.m2, cl(y / 0.09, 0.0, 1.0));
            }
        }
        c
    }
    /// Lines y0 to y1 of a picture of the whole sky for the preview, w wide and half as high, with
    /// the horizon in the middle. Under a floor nobody sees the lower half, so it repeats the horizon
    pub fn sky_rows(&self, w: usize, y0: usize, y1: usize) -> Vec<u8> {
        let open = self.scene.fl == Floor::None;
        let mut out = Vec::with_capacity(w * (y1 - y0) * 4);
        for j in y0..y1 {
            let up = (j as f64 + 0.5) / (w / 2) as f64 * 2.0 - 1.0;
            if !open && up < 0.0 && j > y0 {
                out.extend_from_within(out.len() - w * 4..);
                continue;
            }
            let v = if open { up } else { max(up, 0.0) };
            let (y, q) = (v * v.abs() * PI / 2.0).sin_cos();
            for i in 0..w {
                let (s, c) = (((i as f64 + 0.5) / w as f64 - 0.5) * 2.0 * PI).sin_cos();
                out.extend(self.sky([s * q, y, c * q]).map(|v| (cl(v, 0.0, 1.0) * 255.0) as u8));
                out.push(255);
            }
        }
        out
    }
}
