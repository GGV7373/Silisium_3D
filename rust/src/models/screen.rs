//! Pictures for screens: text, a chart, or the words of a ticker, as patterns for a material. They only tell how much of color 2
//! there is, and screen() in surface.rs puts them on a shape.
use crate::{random, scene::Tex};

/// pixels along each side
pub const SIDE: usize = 256;
/// A letter is 5 pixels wide and 7 high, in a cell of this size
const CELL: [usize; 2] = [6, 8];
/// The ticker is one long row, cut up into pieces that lie under each other
pub const LONG: usize = SIDE * SIDE / CELL[1];

/// The letters from space to _, where each number is a column and its lowest bit the top pixel
const LETTERS: [[u8; 5]; 64] = [
    [0x00, 0x00, 0x00, 0x00, 0x00], [0x00, 0x00, 0x5f, 0x00, 0x00], [0x00, 0x07, 0x00, 0x07, 0x00], [0x14, 0x7f, 0x14, 0x7f, 0x14],
    [0x24, 0x2a, 0x7f, 0x2a, 0x12], [0x23, 0x13, 0x08, 0x64, 0x62], [0x36, 0x49, 0x56, 0x20, 0x50], [0x00, 0x00, 0x07, 0x00, 0x00],
    [0x00, 0x1c, 0x22, 0x41, 0x00], [0x00, 0x41, 0x22, 0x1c, 0x00], [0x2a, 0x1c, 0x7f, 0x1c, 0x2a], [0x08, 0x08, 0x3e, 0x08, 0x08],
    [0x00, 0x50, 0x30, 0x00, 0x00], [0x08, 0x08, 0x08, 0x08, 0x08], [0x00, 0x60, 0x60, 0x00, 0x00], [0x20, 0x10, 0x08, 0x04, 0x02],
    [0x3e, 0x51, 0x49, 0x45, 0x3e], [0x00, 0x42, 0x7f, 0x40, 0x00], [0x42, 0x61, 0x51, 0x49, 0x46], [0x21, 0x41, 0x45, 0x4b, 0x31],
    [0x18, 0x14, 0x12, 0x7f, 0x10], [0x27, 0x45, 0x45, 0x45, 0x39], [0x3c, 0x4a, 0x49, 0x49, 0x30], [0x01, 0x71, 0x09, 0x05, 0x03],
    [0x36, 0x49, 0x49, 0x49, 0x36], [0x06, 0x49, 0x49, 0x29, 0x1e], [0x00, 0x36, 0x36, 0x00, 0x00], [0x00, 0x56, 0x36, 0x00, 0x00],
    [0x08, 0x14, 0x22, 0x41, 0x00], [0x14, 0x14, 0x14, 0x14, 0x14], [0x00, 0x41, 0x22, 0x14, 0x08], [0x02, 0x01, 0x51, 0x09, 0x06],
    [0x32, 0x49, 0x79, 0x41, 0x3e], [0x7e, 0x11, 0x11, 0x11, 0x7e], [0x7f, 0x49, 0x49, 0x49, 0x36], [0x3e, 0x41, 0x41, 0x41, 0x22],
    [0x7f, 0x41, 0x41, 0x22, 0x1c], [0x7f, 0x49, 0x49, 0x49, 0x41], [0x7f, 0x09, 0x09, 0x09, 0x01], [0x3e, 0x41, 0x49, 0x49, 0x7a],
    [0x7f, 0x08, 0x08, 0x08, 0x7f], [0x00, 0x41, 0x7f, 0x41, 0x00], [0x20, 0x40, 0x41, 0x3f, 0x01], [0x7f, 0x08, 0x14, 0x22, 0x41],
    [0x7f, 0x40, 0x40, 0x40, 0x40], [0x7f, 0x02, 0x0c, 0x02, 0x7f], [0x7f, 0x04, 0x08, 0x10, 0x7f], [0x3e, 0x41, 0x41, 0x41, 0x3e],
    [0x7f, 0x09, 0x09, 0x09, 0x06], [0x3e, 0x41, 0x51, 0x21, 0x5e], [0x7f, 0x09, 0x19, 0x29, 0x46], [0x46, 0x49, 0x49, 0x49, 0x31],
    [0x01, 0x01, 0x7f, 0x01, 0x01], [0x3f, 0x40, 0x40, 0x40, 0x3f], [0x1f, 0x20, 0x40, 0x20, 0x1f], [0x3f, 0x40, 0x38, 0x40, 0x3f],
    [0x63, 0x14, 0x08, 0x14, 0x63], [0x07, 0x08, 0x70, 0x08, 0x07], [0x61, 0x51, 0x49, 0x45, 0x43], [0x00, 0x7f, 0x41, 0x41, 0x00],
    [0x02, 0x04, 0x08, 0x10, 0x20], [0x00, 0x41, 0x41, 0x7f, 0x00], [0x04, 0x02, 0x01, 0x02, 0x04], [0x40, 0x40, 0x40, 0x40, 0x40],
];
/// Small letters look like large ones, and what is not here becomes a space
fn letter(c: char) -> [u8; 5] {
    match c.to_uppercase().next().unwrap_or(c) {
        c @ ' '..='_' => LETTERS[c as usize - 32],
        'Æ' => [0x7e, 0x09, 0x7f, 0x49, 0x49],
        'Ø' => [0x5e, 0x31, 0x49, 0x46, 0x3d],
        'Å' => [0x78, 0x14, 0x15, 0x14, 0x78],
        'Ä' => [0x79, 0x14, 0x14, 0x14, 0x79],
        'Ö' => [0x3d, 0x42, 0x42, 0x42, 0x3d],
        'Ü' => [0x3d, 0x40, 0x40, 0x40, 0x3d],
        '€' => [0x14, 0x3e, 0x55, 0x41, 0x22],
        '▲' => [0x60, 0x78, 0x7e, 0x78, 0x60],
        '▼' => [0x03, 0x0f, 0x3f, 0x0f, 0x03],
        _ => [0; 5],
    }
}
struct Sheet(Vec<u8>);
impl Sheet {
    fn set(&mut self, x: usize, y: usize, v: f64) {
        if x < SIDE && y < SIDE {
            let p = &mut self.0[(y * SIDE + x) * 4..][..3];
            p.fill(p[0].max((v * 255.0) as u8));
        }
    }
    // a letter with its corner at x, y, where each of its pixels is `f` wide
    fn letter(&mut self, c: char, x: usize, y: usize, f: usize) {
        for (i, column) in letter(c).iter().enumerate() {
            for j in (0..7).filter(|j| column >> j & 1 == 1) {
                for k in 0..f * f {
                    self.set(x + i * f + k % f, y + j * f + k / f, 1.0);
                }
            }
        }
    }
}
/// Lines that are at most `wide` letters long, broken between words where that is possible
fn lines(words: &str, wide: usize) -> Vec<Vec<char>> {
    let mut out = Vec::new();
    for line in words.lines() {
        let mut now: Vec<char> = Vec::new();
        for word in line.split(' ') {
            let mut word: Vec<char> = word.chars().collect();
            if !now.is_empty() && now.len() + 1 + word.len() > wide {
                out.push(std::mem::take(&mut now));
            } else if !now.is_empty() {
                now.push(' ');
            }
            while word.len() > wide {
                out.push(word.drain(..wide).collect());
            }
            now.extend(word);
        }
        out.push(now);
    }
    out
}
/// A number from 0 to 1, always the same for the same words
fn dice(words: &str) -> impl FnMut() -> f64 {
    let mut s = words.bytes().fold(7u32, |s, b| (s ^ b as u32).wrapping_mul(16_777_619));
    move || {
        s = s.wrapping_add(0x6d2b_79f5);
        random(s)
    }
}
/// What a computer writes when nobody has told it what to say
fn log() -> String {
    const DO: [&str; 8] = ["LOAD", "CHECK", "OPEN", "READ", "SEND", "START", "SCAN", "STORE"];
    const WHAT: [&str; 8] = ["SECTOR", "TAPE", "MEMORY", "CHANNEL", "REACTOR", "ARCHIVE", "SIGNAL", "ORBIT"];
    let mut d = dice("log");
    let mut out = String::from("SILISIUM 3D\nSYSTEM READY\n\n");
    for i in 3..SIDE / CELL[1] {
        let mut pick = |a: &[&'static str; 8]| a[(d() * 8.0) as usize];
        let (a, b) = (pick(&DO), pick(&WHAT));
        let (n, ok) = ((d() * 4096.0) as u32, d() > 0.15);
        let dots = ".".repeat(28 - a.len() - b.len());
        out += &format!("{i:03} {a} {b} {n:03X} {dots} {}\n", if ok { "OK" } else { "WAIT" });
    }
    out
}
/// Shares that do not exist
fn shares() -> String {
    let mut d = dice("shares");
    ["SLSM", "ORBT", "NEON", "MRBL", "CHRM", "TAPE", "GRID", "PALM", "VHSX", "DECO", "LUNA", "KNIT"]
        .iter()
        .map(|n| {
            let (v, up) = (d() * 300.0 + 5.0, d() * 9.0 - 4.0);
            format!("{n} {v:.2} {}{:.2}   ", if up < 0.0 { '▼' } else { '▲' }, up.abs())
        })
        .collect()
}
fn text(s: &mut Sheet, words: &str) {
    // short texts get large letters
    for f in [4, 2, 1] {
        let (wide, high) = ((SIDE - 4) / (CELL[0] * f), SIDE / (CELL[1] * f));
        let a = lines(words, wide);
        if a.len() > high && f > 1 {
            continue;
        }
        // a word is only broken if it does not fit in the smallest letters
        if f > 1 && words.split_whitespace().any(|w| w.chars().count() > wide) {
            continue;
        }
        for (j, line) in a.iter().take(high).enumerate() {
            for (i, c) in line.iter().enumerate() {
                s.letter(*c, 3 + i * CELL[0] * f, j * CELL[1] * f, f);
            }
        }
        return;
    }
}
/// A curve over columns, and a faint grid. The right edge fits the left, so it can move
fn chart(s: &mut Sheet, words: &str) {
    let mut d = dice(words);
    let waves: Vec<[f64; 3]> = (1..24).map(|n| [n as f64, (d() * 2.0 - 1.0) / (n as f64).powf(0.9), d()]).collect();
    let curve: Vec<f64> = (0..SIDE)
        .map(|x| waves.iter().map(|[n, a, t]| a * ((x as f64 / SIDE as f64 * n + t) * 2.0 * crate::PI).sin()).sum())
        .collect();
    let (lo, hi) = curve.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |(a, b), v| (a.min(*v), b.max(*v)));
    let high: Vec<usize> = curve.iter().map(|v| 165 - ((v - lo) / (hi - lo) * 140.0) as usize).collect();
    for i in 0..SIDE * SIDE {
        let (x, y) = (i % SIDE, i / SIDE);
        if (x % 32 == 0 && y % 4 < 2) || (y % 32 == 16 && x % 4 < 2) {
            s.set(x, y, 0.3);
        }
    }
    for x in 0..SIDE {
        // a steep piece of the curve is a line all the way to the next column
        let (a, b) = (high[x], high[(x + 1) % SIDE]);
        for y in a.min(b)..=a.max(b) + 2 {
            s.set(x, y, 1.0);
        }
        for y in a..180 {
            s.set(x, y, 0.16);
        }
    }
    for x in (0..SIDE).step_by(8) {
        let up = 8 + (d() * 48.0) as usize;
        for i in 0..up * 6 {
            s.set(x + 1 + i % 6, 251 - i / 6, 0.65);
        }
    }
}
/// The words over and over, with the same room between them, so the end fits the start
fn ticker(s: &mut Sheet, words: &str) {
    let words: Vec<char> = words.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(LONG / CELL[0] - 4).collect();
    let many = (LONG / ((words.len() + 4) * CELL[0])).max(1);
    for n in 0..many {
        let from = n * LONG / many;
        for (i, c) in words.iter().enumerate() {
            for (k, column) in letter(*c).iter().enumerate() {
                let x = from + i * CELL[0] + k;
                for j in (0..7).filter(|j| column >> j & 1 == 1) {
                    s.set(x % SIDE, x / SIDE * CELL[1] + j, 1.0);
                }
            }
        }
    }
}
/// The picture for a pattern, with 4 bytes for each pixel. Without words it finds some itself, and for a chart they only
/// choose another curve
pub fn picture(tex: Tex, words: &str) -> Vec<u8> {
    let mut s = Sheet([0, 0, 0, 255].repeat(SIDE * SIDE));
    let none = words.trim().is_empty();
    match tex {
        Tex::Text => text(&mut s, if none { log() } else { words.into() }.as_str()),
        Tex::Chart => chart(&mut s, words),
        _ => ticker(&mut s, if none { shares() } else { words.into() }.as_str()),
    }
    s.0
}
/// How many pixels a screen has moved after so many letters, or lines of text. Text jumps a whole line at a time
pub fn moved(tex: Tex, by: f64) -> f64 {
    let [wide, high] = CELL.map(|v| v as f64);
    match tex {
        Tex::Text => (by.floor() * high).rem_euclid(SIDE as f64),
        Tex::Chart => (by * wide).rem_euclid(SIDE as f64),
        Tex::Ticker => (by * wide).rem_euclid(LONG as f64),
        _ => 0.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lit(d: &[u8], x: usize, y: usize) -> bool {
        d[(y * SIDE + x) * 4] == 255
    }
    #[test]
    fn short_texts_are_large() {
        let high = |words: &str| (0..SIDE).filter(|y| (0..SIDE).any(|x| lit(&picture(Tex::Text, words), x, *y))).count();
        assert_eq!(high("I"), 28);
        assert_eq!(high("IN A LONGER LINE"), 84, "three lines of large letters");
        assert_eq!(high(&"A LINE OF TEXT\n".repeat(30)), 30 * 7);
        // a word that is too long for large letters is not broken
        assert_eq!(high("ABCDEFGHIJKLMNO"), 14);
    }
    #[test]
    fn odd_words_are_no_problem() {
        for words in ["", " ", "\n\n", "æøå ÆØÅ €▲▼", "日本語 🙂", &"x".repeat(5000), &"a b\n".repeat(2000)] {
            for tex in [Tex::Text, Tex::Chart, Tex::Ticker] {
                let d = picture(tex, words);
                assert_eq!(d.len(), SIDE * SIDE * 4);
                assert!(d.as_chunks::<4>().0.iter().all(|p| p[3] == 255 && p[0] == p[1] && p[1] == p[2]));
            }
        }
        assert_eq!(letter('å'), letter('Å'));
        assert!((0..SIDE * SIDE).any(|i| lit(&picture(Tex::Text, ""), i % SIDE, i / SIDE)), "nothing without words");
    }
    #[test]
    fn they_go_around() {
        // the curve has no step where the picture starts again
        let d = picture(Tex::Chart, "a");
        let top = |x: usize| (0..SIDE).find(|y| lit(&d, x, *y)).unwrap() as i32;
        assert!((top(0) - top(SIDE - 1)).abs() < 12);
        assert_ne!(d, picture(Tex::Chart, "b"));
        for (tex, all) in [(Tex::Text, 32.0), (Tex::Ticker, LONG as f64 / 6.0)] {
            assert!(moved(tex, all).abs() < 1e-6 && moved(tex, 1.0) > 0.0 && moved(tex, -1.0) > 0.0);
        }
        assert_eq!(moved(Tex::Text, 1.9), 8.0);
        assert_eq!(moved(Tex::Wood, 9.0), 0.0);
    }
}
