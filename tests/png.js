"use strict";
const zlib = require("zlib");
// the pixels of a PNG file with 8 bits for each color
module.exports = function png(b) {
  let w, h, n, at = 8;
  const parts = [];
  while (at < b.length) {
    const size = b.readUInt32BE(at),
      kind = b.toString("latin1", at + 4, at + 8),
      d = b.subarray(at + 8, at + 8 + size);
    if (kind == "IHDR") [w, h, n] = [d.readUInt32BE(0), d.readUInt32BE(4), { 2: 3, 6: 4 }[d[9]]];
    if (kind == "IDAT") parts.push(d);
    at += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)),
    px = new Uint8Array(w * h * n),
    row = w * n;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < row; x++) {
      const i = y * row + x,
        l = x < n ? 0 : px[i - n],
        u = y ? px[i - row] : 0,
        c = y && x >= n ? px[i - row - n] : 0,
        p = l + u - c,
        [a, e, f] = [l, u, c].map((v) => Math.abs(p - v)),
        add = [0, l, u, (l + u) >> 1, a <= e && a <= f ? l : e <= f ? u : c][raw[y * (row + 1)]];
      px[i] = raw[y * (row + 1) + 1 + x] + add;
    }
  return { w, h, n, px };
};
