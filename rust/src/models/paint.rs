//! Paint: the cells around a shape, see js/shapes/paint.js. A cell is 4 bytes, and here one whole number

/// This and higher is a row of cells with the same color, and lower is how many follow as they are
const SAME: u32 = 0x8000_0000;

/// Whole cells in rows of the same color, or as they are: a count, and then the color or the cells
pub fn pack(w: &[u32]) -> Vec<u32> {
    let mut out = Vec::new();
    let plain = |out: &mut Vec<u32>, a: &[u32]| {
        if !a.is_empty() {
            out.push(a.len() as u32);
            out.extend(a);
        }
    };
    let (mut from, mut i) = (0, 0);
    for row in w.chunk_by(|a, b| a == b) {
        if row.len() > 2 {
            plain(&mut out, &w[from..i]);
            out.extend([SAME + row.len() as u32, row[0]]);
            from = i + row.len();
        }
        i += row.len();
    }
    plain(&mut out, &w[from..]);
    out
}
/// The opposite, or nothing if there are not exactly `cells` cells. A file could hold anything
pub fn unpack(mut a: &[u32], cells: usize) -> Option<Vec<u32>> {
    let mut out = Vec::with_capacity(cells);
    while let Some((&v, rest)) = a.split_first() {
        let n = (v & !SAME) as usize;
        if n == 0 || n > cells - out.len() {
            return None;
        }
        if v >= SAME {
            let (&color, rest) = rest.split_first()?;
            out.resize(out.len() + n, color);
            a = rest;
        } else {
            let (own, rest) = rest.split_at_checked(n)?;
            out.extend(own);
            a = rest;
        }
    }
    (out.len() == cells).then_some(out)
}
/// Changes paint a on its way to b, where t goes from 0 to 256
pub fn mix(a: &mut [u8], b: &[u8], t: u32) {
    for (p, q) in a.iter_mut().zip(b) {
        *p = ((*p as u32 * (256 - t) + *q as u32 * t + 128) >> 8) as u8;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cells_come_back() {
        for w in [vec![], vec![7], vec![0; 9], vec![1, 1, 2, 2, 2, 3], vec![4, 4, 4, 5, 6, 6, 6, 6]] {
            assert_eq!(unpack(&pack(&w), w.len()), Some(w.clone()), "{w:?}");
        }
        assert_eq!(pack(&[1, 1, 2, 2, 2]), [2, 1, 1, SAME + 3, 2]);
    }
    #[test]
    fn a_broken_file_gives_nothing() {
        for (a, cells) in [(vec![0, 1], 1), (vec![SAME], 1), (vec![SAME + 3], 3), (vec![SAME + 5, 1], 3), (vec![3, 1, 2], 3), (vec![1, 9], 2), (vec![u32::MAX, 1], 3)] {
            assert_eq!(unpack(&a, cells), None, "{a:?}");
        }
    }
    #[test]
    fn halfway_is_in_the_middle() {
        let mut a = [0, 200, 255];
        mix(&mut a, &[100, 0, 255], 128);
        assert_eq!(a, [50, 100, 255]);
    }
}
