// Where the eye is pulled, from the pixels of a screen (docs/briefs/shape-engine.md, section 21.20). Pure: a
// picture in, a map of pull out, and the things on the screen in the order they would be looked at.
//
// This is the model of Itti, Koch and Niebur (1998), "A model of saliency-based visual attention for rapid scene
// analysis": its intensity, its colour and the direction of its edges. A place pulls the eye when it differs from what surrounds it.
// The picture is made smaller eight times over, each time by half. A fine copy (the centre) is set against a
// coarse one (the surround) and the difference kept, for brightness and for two pairs of opposed colours. Each
// such map is then weighed by how much one place in it stands out from the rest: a map with one strong peak
// counts for a lot and a map with many equal peaks for little. The weighed maps are added.
//   From the paper, section 2:  I = (r + g + b) / 3;  r, g, b divided by I where I is over a tenth of its largest
//     R = r - (g + b)/2   G = g - (r + b)/2   B = b - (r + g)/2   Y = (r + g)/2 - |r - g|/2 - b   (none below zero)
//     centre c in {2, 3, 4}, surround s = c + d, d in {3, 4}
//     I(c,s) = |I(c) - I(s)|   RG(c,s) = |(R(c) - G(c)) - (G(s) - R(s))|   BY(c,s) = |(B(c) - Y(c)) - (Y(s) - B(s))|
//     N(map): scale it to a fixed top M, find the mean m of its other local peaks, multiply it by (M - m)^2
//     the maps of one kind are brought to scale 4 and added; the two sums are weighed by N again and averaged
//     O(c,s,way) = |O(c,way) - O(s,way)| for four directions of edge (made below); the three sums are weighed
//     again and averaged
// *Ours to answer for:* the paper moves
// a spot of fixed size from peak to peak; here a peak belongs to the smallest thing on the page that holds it, and
// once a thing has been looked at the whole of it is set aside (`stops`).
//
//   pull(picture)          picture: { width, height, channels: 3 | 4, data }  one byte per channel, rows from the top
//                          → { map: Float32Array, width, height, cell, colours }  one value per square of `cell`
//                            pixels (16); colours: { lab, width, height, cell } the mean OKLab colour of each square
//                            of 8 pixels (balance.js)
//   stops(pulled, things, most = 5)   things: [{ x, y, w, h }] in the picture's pixels
//                          → [{ thing, share, peak, at: { x, y } }]  the things in the order their strongest place
//                             is reached; share: how much of the screen's whole pull lies on the thing; peak: how
//                             strong that place is. Where the first peak is hardly above the fifth, nothing on
//                             the screen stands out and the order means little
//   shares(pulled, things) → [share]  for every thing, how much of the whole pull lies on it. A place belongs to
//                             the smallest thing that holds it, so the shares add up to no more than one

const blur = (src, w, h) => { // five taps, 1 4 6 4 1, across and then down; the edges repeat
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -2; d <= 2; d++) s += k[d + 2] * src[y * w + Math.min(w - 1, Math.max(0, x + d))]; tmp[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -2; d <= 2; d++) s += k[d + 2] * tmp[Math.min(h - 1, Math.max(0, y + d)) * w + x]; out[y * w + x] = s; }
  return out;
};
const half = ({ a, w, h }) => { const b = blur(a, w, h), W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = b[Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2)]; return { a: out, w: W, h: H }; };
const pyramid = (a, w, h) => { const out = [{ a, w, h }]; for (let k = 1; k <= 8; k++) out.push(half(out[k - 1])); return out; };
// a coarse map read at the places of a finer one
const at = (m, W, H) => { const out = new Float32Array(W * H); for (let y = 0; y < H; y++) { const fy = Math.min(m.h - 1, Math.max(0, ((y + 0.5) * m.h) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(m.h - 1, y0 + 1), ty = fy - y0; for (let x = 0; x < W; x++) { const fx = Math.min(m.w - 1, Math.max(0, ((x + 0.5) * m.w) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(m.w - 1, x0 + 1), tx = fx - x0; out[y * W + x] = (m.a[y0 * m.w + x0] * (1 - tx) + m.a[y0 * m.w + x1] * tx) * (1 - ty) + (m.a[y1 * m.w + x0] * (1 - tx) + m.a[y1 * m.w + x1] * tx) * ty; } } return out; };
const across = (c, s, sign = 1) => { const up = at(s, c.w, c.h), out = new Float32Array(c.w * c.h); for (let i = 0; i < out.length; i++) out[i] = Math.abs(c.a[i] - sign * up[i]); return { a: out, w: c.w, h: c.h }; };
// the paper's N: top at 1, then times (1 - the mean of the other local peaks) squared
const weigh = (m) => {
  let top = 0; for (const v of m.a) if (v > top) top = v; if (!(top > 0)) return m;
  const a = Float32Array.from(m.a, (v) => v / top), { w, h } = m; let sum = 0, n = 0, seenTop = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = a[y * w + x]; if (v <= 0) continue; let peak = true;
    for (let dy = -1; dy <= 1 && peak; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a[Y * w + X] > v) { peak = false; break; } }
    if (!peak) continue; if (v === 1 && !seenTop) { seenTop = true; continue; } sum += v; n++;
  }
  const k = (1 - (n ? sum / n : 0)) ** 2; for (let i = 0; i < a.length; i++) a[i] *= k; return { a, w, h };
};
// The direction of edges (the paper's third kind of map), made the way the paper's own source makes it: Greenspan
// and others (1994), "Overcomplete steerable pyramid filters and rotation invariance", section 2.
//   eq. 1  the Laplacian of a level is the level less its blurred copy, with the same five-tap blur as above
//   eq. 2  O = LPF[ e^(i k.r) L ]: the Laplacian times a wave running one way, blurred again
//   eq. 3  four ways: k = (pi/2)(1, 0), (pi sqrt2/4)(1, 1), (pi/2)(0, 1), (pi sqrt2/4)(-1, 1), which are edges
//          at 0, 45, 90 and 135 degrees; r is measured from the middle of the picture
// What is kept is the strength of that wave at each place (the size of the complex number): how much edge of that
// direction is there. The paper subsamples after; here each level keeps its own size, as the other maps do.
const laplace = ({ a, w, h }) => { const b = blur(a, w, h), out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) out[i] = a[i] - b[i]; return { a: out, w, h }; };
const WAYS = [[Math.PI / 2, 0], [(Math.PI * Math.SQRT2) / 4, (Math.PI * Math.SQRT2) / 4], [0, Math.PI / 2], [(-Math.PI * Math.SQRT2) / 4, (Math.PI * Math.SQRT2) / 4]];
const oriented = ({ a, w, h }, [kx, ky]) => {
  const re = new Float32Array(w * h), im = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, p = kx * (x - w / 2) + ky * (y - h / 2); re[i] = a[i] * Math.cos(p); im[i] = a[i] * Math.sin(p); }
  const br = blur(re, w, h), bi = blur(im, w, h); for (let i = 0; i < out.length; i++) out[i] = Math.hypot(br[i], bi[i]);
  return { a: out, w, h };
};
const add = (maps, W, H) => { const out = new Float32Array(W * H); for (const m of maps) { const r = m.w === W && m.h === H ? m.a : at(m, W, H); for (let i = 0; i < out.length; i++) out[i] += r[i]; } return { a: out, w: W, h: H }; };

export function pull({ width: w, height: h, channels, data }) {
  const n = w * h, I = new Float32Array(n), R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), Y = new Float32Array(n);
  let most = 0; for (let i = 0; i < n; i++) { const p = i * channels; I[i] = (data[p] + data[p + 1] + data[p + 2]) / 3; if (I[i] > most) most = I[i]; }
  for (let i = 0; i < n; i++) {
    if (I[i] <= most / 10) continue; const p = i * channels, r = data[p] / I[i], g = data[p + 1] / I[i], b = data[p + 2] / I[i];
    R[i] = Math.max(0, r - (g + b) / 2); G[i] = Math.max(0, g - (r + b) / 2); B[i] = Math.max(0, b - (r + g) / 2); Y[i] = Math.max(0, (r + g) / 2 - Math.abs(r - g) / 2 - b);
  }
  const pI = pyramid(I, w, h), rg = new Float32Array(n), by = new Float32Array(n); for (let i = 0; i < n; i++) { rg[i] = R[i] - G[i]; by[i] = B[i] - Y[i]; }
  const pRG = pyramid(rg, w, h), pBY = pyramid(by, w, h), four = pI[4], bright = [], colour = [];
  for (const c of [2, 3, 4]) for (const d of [3, 4]) {
    bright.push(weigh(across(pI[c], pI[c + d])));
    // the surround holds the opposite pair (G - R, Y - B), so the two are added in size
    colour.push(weigh(across(pRG[c], pRG[c + d], -1)), weigh(across(pBY[c], pBY[c + d], -1)));
  }
  // the paper's eq. 4 and 7: for each direction the centre against the surround at the same six pairs of scales,
  // each weighed, added and weighed again; then the four directions added
  const lap = pI.map((level, k) => (k >= 2 ? laplace(level) : null)), ways = WAYS.map((k) => { const O = lap.map((L) => L && oriented(L, k)), maps = []; for (const c of [2, 3, 4]) for (const d of [3, 4]) maps.push(weigh(across(O[c], O[c + d]))); return weigh(add(maps, four.w, four.h)); });
  const a = weigh(add(bright, four.w, four.h)), b = weigh(add(colour, four.w, four.h)), e = weigh(add(ways, four.w, four.h)), map = new Float32Array(four.w * four.h);
  for (let i = 0; i < map.length; i++) map[i] = (a.a[i] + b.a[i] + e.a[i]) / 3;
  return { map, width: four.w, height: four.h, cell: w / four.w, colours: colours({ width: w, height: h, channels, data }) };
}

// The screen's colours, as the eye's colour space has them, square by square: the mean OKLab colour of each square of
// COLOUR_CELL pixels (Ottosson's matrices, as roles.js converts). For balance.js, which weighs the halves of a thing
// by how far their pixels stand from its ground. The squares are as small as a line of small text is tall, so a
// label and the space beside it are not one square. Exported for a picture of the whole page (run.js), which is kept
// only as these squares: a page 16,000px tall at 1440px wide is 23 million pixels and 360,000 squares.
//   colours(picture) → { lab: Float32Array (L, a, b for each square), width, height, cell }
export const COLOUR_CELL = 8;
// sRGB to linear, as a table: one lookup a channel instead of a power (a whole page is tens of millions of them)
const LIN = Float32Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lin = (c) => LIN[c];
export function colours({ width: w, height: h, channels, data }) {
  const cw = Math.ceil(w / COLOUR_CELL), ch = Math.ceil(h / COLOUR_CELL), lab = new Float32Array(cw * ch * 3), n = new Float32Array(cw * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * channels, R = lin(data[p]), G = lin(data[p + 1]), B = lin(data[p + 2]);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const k = Math.floor(y / COLOUR_CELL) * cw + Math.floor(x / COLOUR_CELL);
    lab[k * 3] += 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; lab[k * 3 + 1] += 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; lab[k * 3 + 2] += 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; n[k]++;
  }
  for (let k = 0; k < n.length; k++) if (n[k]) { lab[k * 3] /= n[k]; lab[k * 3 + 1] /= n[k]; lab[k * 3 + 2] /= n[k]; }
  return { lab, width: cw, height: ch, cell: COLOUR_CELL };
}

// which thing each square of the map belongs to: the smallest thing that holds its middle, or -1 on bare ground.
// Things lie inside one another, so a place is counted once, for the thing nearest to it.
const owners = (p, things) => {
  const own = new Int32Array(p.width * p.height).fill(-1), area = (t) => t.w * t.h;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) { const cx = (x + 0.5) * p.cell, cy = (y + 0.5) * p.cell; let best = -1; things.forEach((t, i) => { if (cx >= t.x && cx <= t.x + t.w && cy >= t.y && cy <= t.y + t.h && (best < 0 || area(t) < area(things[best]))) best = i; }); own[y * p.width + x] = best; }
  return own;
};

export function shares(p, things, own = owners(p, things)) {
  let all = 0; const out = things.map(() => 0);
  p.map.forEach((v, i) => { all += v; if (own[i] >= 0) out[own[i]] += v; });
  return out.map((v) => (all > 0 ? v / all : 0));
}

export function stops(p, things, most = 5) {
  const left = Float32Array.from(p.map), own = owners(p, things), share = shares(p, things, own), out = [];
  for (let i = 0; i < left.length; i++) if (own[i] < 0) left[i] = 0; // a peak on bare ground: nothing to look at
  for (let k = 0; k < most; k++) {
    let best = -1, top = 0; for (let i = 0; i < left.length; i++) if (left[i] > top) { top = left[i]; best = i; }
    if (best < 0) break;
    const thing = own[best]; out.push({ thing, share: share[thing], peak: top, at: { x: Math.round((best % p.width + 0.5) * p.cell), y: Math.round((Math.floor(best / p.width) + 0.5) * p.cell) } });
    for (let i = 0; i < left.length; i++) if (own[i] === thing) left[i] = 0;
  }
  return out;
}

// How much of the screen's whole pull lies inside each box: every square whose middle the box holds, counted for each
// box that holds it (boxes may overlap, so these shares need not add up to one). For a box anywhere on the page;
// what is below the screen gets nothing.
//   within(pulled, boxes) → [share]
export function within(p, boxes) {
  let all = 0; for (const v of p.map) all += v;
  if (!(all > 0)) return boxes.map(() => 0);
  return boxes.map((b) => {
    let s = 0;
    const x0 = Math.max(0, Math.floor(b.x / p.cell)), x1 = Math.min(p.width - 1, Math.floor((b.x + b.w) / p.cell)), y0 = Math.max(0, Math.floor(b.y / p.cell)), y1 = Math.min(p.height - 1, Math.floor((b.y + b.h) / p.cell));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const cx = (x + 0.5) * p.cell, cy = (y + 0.5) * p.cell; if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) s += p.map[y * p.width + x]; }
    return s / all;
  });
}
