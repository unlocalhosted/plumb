// A PNG read into its pixels, for pull.js: eight bits a channel, RGB or RGBA, not interlaced, which is what a
// browser's screenshot is. Node only (zlib).
import { inflateSync } from 'node:zlib';

export function png(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8, width = 0, height = 0, channels = 0; const parts = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); channels = { 2: 3, 6: 4 }[body[9]]; if (body[8] !== 8 || !channels || body[12]) throw new Error('a kind of PNG this does not read'); }
    else if (type === 'IDAT') parts.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * channels, data = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= channels ? data[dst + x - channels] : 0, b = y ? data[dst + x - row] : 0, c = y && x >= channels ? data[dst + x - row - channels] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[dst + x] = v & 255;
    }
  }
  return { width, height, channels, data };
}
