// Whether words set over a picture read on it (G's "picture as background", layouts.js). Runs in the page.
//
// A designer who lays a card's title over its photo looks at the photo under the words: a pale sky behind dark words
// reads, a busy street does not. This file does the same from the picture's own pixels: the picture is drawn into a
// canvas as the page draws it (its object-fit and object-position), and under every line of words it is sampled
// every few pixels; each sample is put under the words' own colour (and under the page's scrim, when it is given
// one), and the contrast WCAG 1.4.3 measures is taken. The words read when their weakest tenth still meets it: 4.5 to
// 1, or 3 to 1 for large words (24px, or 18.66px bold). The weakest tenth, not the mean: a word is lost where the
// photo behind it is lightest, and a mean over a dark and a light half says neither.
//
//   wordsOnPicture(win, media, texts, scrim)  → { ok, worst: { ratio, need, words }, read } or { why }
//                                               `media`: the picture's element (or a box holding one); `texts`: the
//                                               elements whose own words sit over it; `scrim`: pageScrim's answer
//   pageScrim(win, skip)                      → { el, image, color, classes, words } or null: a ground the page itself
//                                               lays between a picture and words somewhere (a dark veil, a fade),
//                                               which a layout may lay the same way; `skip`: elements not to count
//
// What it cannot read, it says, and the layout is not offered: a picture from another site (the browser keeps its
// pixels from the page), a picture drawn as a CSS background, a drawing (SVG), a picture not loaded yet.

const SAMPLE = 3; // px between samples, both ways

// any colour the browser knows (oklab, color-mix, a name) as [r, g, b, a], read off a canvas of our own
let pen = null;
function rgba(win, css) {
  if (!css || css === 'transparent') return [0, 0, 0, 0];
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(css.trim());
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
  try {
    pen ??= Object.assign(win.document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = css; pen.fillRect(0, 0, 1, 1);
    const d = pen.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  } catch { return null; }
}
const over = (top, under) => { const a = top[3]; return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]; };
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// A vertical linear gradient as the browser computes it (`linear-gradient(to top in oklab, oklab(…) 0%, rgba(…) 100%)`),
// as stops from its top (0) to its bottom (1); null for a gradient this does not read (another angle, a radial one)
function gradientOf(win, image) {
  const m = /^linear-gradient\((.*)\)$/.exec((image ?? '').trim()); if (!m) return null;
  const parts = []; let depth = 0, from = 0;
  for (let i = 0; i < m[1].length; i++) { const ch = m[1][i]; if (ch === '(') depth++; else if (ch === ')') depth--; else if (ch === ',' && !depth) { parts.push(m[1].slice(from, i).trim()); from = i + 1; } }
  parts.push(m[1].slice(from).trim());
  let up = false;
  if (/^(to |in |-?[\d.]+deg)/.test(parts[0])) {
    const d = parts.shift();
    if (/to top|^0deg|^360deg/.test(d)) up = true; else if (!/to bottom|^180deg|^in /.test(d)) return null;
  }
  const stops = parts.map((p) => { const k = /\s([\d.]+)%$/.exec(p); return { t: k ? Number(k[1]) / 100 : null, c: rgba(win, k ? p.slice(0, k.index) : p) }; });
  if (stops.some((s) => !s.c) || stops.length < 2) return null;
  stops.forEach((s, i) => { if (s.t == null) s.t = i / (stops.length - 1); });
  return stops.map((s) => ({ t: up ? 1 - s.t : s.t, c: s.c })).sort((a, b) => a.t - b.t);
}
const at = (stops, t) => {
  if (t <= stops[0].t) return stops[0].c; if (t >= stops.at(-1).t) return stops.at(-1).c;
  const k = stops.findIndex((s) => s.t >= t), a = stops[k - 1], b = stops[k], f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return a.c.map((v, i) => v + (b.c[i] - v) * f);
};

// the element whose pixels are drawn: the picture itself, or the one a box holds
const drawable = (el) => (el.matches('img,video,canvas') ? el : el.querySelector('img,video,canvas'));

/** Whether the words of `texts` read where they sit over the picture `media`. */
export function wordsOnPicture(win, media, texts, scrim = null) {
  const pic = drawable(media);
  if (!pic) return { why: media.matches('svg') || media.querySelector('svg') ? 'it is a drawing (SVG), whose pixels are not read' : /url\(/.test(win.getComputedStyle(media).backgroundImage) ? 'it is drawn as a CSS background, whose pixels are not read yet' : 'there is no picture to read' };
  const nw = pic.naturalWidth ?? pic.videoWidth ?? pic.width, nh = pic.naturalHeight ?? pic.videoHeight ?? pic.height;
  if (pic.localName === 'img' && (!pic.complete || !nw)) return { why: 'the picture has not loaded' };
  const box = pic.getBoundingClientRect(); if (box.width < 8 || box.height < 8 || !nw || !nh) return { why: 'the picture is not drawn' };
  // the picture as the page draws it, at most 800 wide
  const k = Math.min(1, 800 / box.width), W = Math.max(1, Math.round(box.width * k)), H = Math.max(1, Math.round(box.height * k));
  const cv = Object.assign(win.document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d', { willReadFrequently: true });
  const s = win.getComputedStyle(pic), fit = pic.localName === 'canvas' ? 'fill' : s.objectFit || 'fill';
  let sc = fit === 'cover' ? Math.max(W / nw, H / nh) : fit === 'contain' ? Math.min(W / nw, H / nh) : fit === 'none' ? k : fit === 'scale-down' ? Math.min(k, W / nw, H / nh) : null;
  const pos = (s.objectPosition || '50% 50%').split(/\s+/).map((v, i) => (v.endsWith('%') ? parseFloat(v) / 100 : v === 'left' || v === 'top' ? 0 : v === 'right' || v === 'bottom' ? 1 : v === 'center' ? 0.5 : (parseFloat(v) || 0) / ((i ? H : W) || 1)));
  try {
    if (sc == null) g.drawImage(pic, 0, 0, W, H);
    else { const dw = nw * sc, dh = nh * sc; g.drawImage(pic, (W - dw) * (pos[0] ?? 0.5), (H - dh) * (pos[1] ?? 0.5), dw, dh); }
  } catch { return { why: 'the picture could not be drawn' }; }
  let px;
  try { px = g.getImageData(0, 0, W, H).data; } catch { return { why: 'it comes from another site, and the browser keeps its pixels from the page' }; }
  const veil = scrim ? { color: rgba(win, scrim.color) ?? [0, 0, 0, 0], stops: gradientOf(win, scrim.image) } : null;
  let worst = null, read = 0;
  const r = win.document.createRange();
  for (const el of texts) {
    const ts = win.getComputedStyle(el), ink = rgba(win, ts.color); if (!ink) continue;
    const size = parseFloat(ts.fontSize) || 16, bold = (Number(ts.fontWeight) || 400) >= 700, need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    // the veil is laid on the box that holds the words (the layout's words slot), from its top to its bottom
    const holder = scrim?.on?.find((h) => h.contains(el)) ?? null, hb = holder?.getBoundingClientRect();
    const ratios = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      r.selectNodeContents(n);
      for (const q of r.getClientRects()) for (let y = q.top + 1; y < q.bottom - 1; y += SAMPLE) for (let x = q.left + 1; x < q.right - 1; x += SAMPLE) {
        const cx = Math.floor((x - box.left) * k), cy = Math.floor((y - box.top) * k); if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
        const i = (cy * W + cx) * 4; let under = [px[i], px[i + 1], px[i + 2], 1];
        if (veil && hb && y >= hb.top && y <= hb.bottom) { if (veil.color[3]) under = over(veil.color, under); if (veil.stops) under = over(at(veil.stops, (y - hb.top) / Math.max(1, hb.height)), under); }
        ratios.push(contrast(over(ink, under), under));
      }
    }
    if (!ratios.length) continue;
    read += ratios.length;
    ratios.sort((a, b) => a - b);
    const weak = ratios[Math.floor(ratios.length * 0.1)], words = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28);
    if (!worst || weak / need < worst.ratio / worst.need) worst = { ratio: Math.round(weak * 10) / 10, need, words };
  }
  if (!read) return { why: 'no words sit over the picture' };
  return { ok: worst.ratio >= worst.need, worst, read };
}

/** A ground the page lays between a picture and its words somewhere: a veil of colour or a fade over a picture. */
export function pageScrim(win, skip = []) {
  const doc = win.document, pics = [...doc.querySelectorAll('img,video,picture,canvas')].filter((p) => !skip.some((s) => s.contains(p))).map((p) => [p, p.getBoundingClientRect()]).filter(([, q]) => q.width >= 64 && q.height >= 48);
  if (!pics.length) return null;
  for (const e of [...doc.body.querySelectorAll('*')].slice(0, 4000)) {
    if (skip.some((s) => s.contains(e)) || e.matches('img,video,picture,canvas,svg')) continue;
    const s = win.getComputedStyle(e), c = rgba(win, s.backgroundColor), fade = /linear-gradient/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage);
    if (!fade && !(c && c[3] >= 0.15 && c[3] <= 0.95)) continue;
    const q = e.getBoundingClientRect(); if (q.width < 32 || q.height < 16) continue;
    // laid over a picture: most of it over one, and not the box that holds it
    const on = pics.find(([p, b]) => !e.contains(p) && Math.max(0, Math.min(q.right, b.right) - Math.max(q.left, b.left)) * Math.max(0, Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top)) >= 0.5 * q.width * q.height);
    if (!on) continue;
    if (fade && !gradientOf(win, s.backgroundImage)) continue;
    const classes = [...e.classList].filter((x) => !x.includes(':') && /^(?:bg-(?!clip|cover|contain|center|no-repeat|fixed|origin|repeat|blend)|from-|via-|to-)/.test(x));
    return { el: e, image: fade ? s.backgroundImage : 'none', color: s.backgroundColor, classes, words: fade ? 'the fade your page lays over its pictures' : 'the veil your page lays over its pictures' };
  }
  return null;
}
