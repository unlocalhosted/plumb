// Whether words set over a picture read on it (G's "words over the picture", layouts.js). Runs in the page.
//
// A designer who lays a card's title over its photo looks at the photo under the words: a pale sky behind dark words
// reads, a busy street does not. This file does the same from the picture's own pixels: the picture is drawn into a
// canvas as the page draws it (its object-fit and object-position, a background's size and position, a drawing's
// viewBox), and under every line of words it is sampled every few pixels; each sample is put under the words' own
// colour (and under a veil, when one is laid), and the contrast WCAG 1.4.3 measures is taken. The words read when
// their weakest tenth still meets it: 4.5 to 1, or 3 to 1 for large words (24px, or 18.66px bold). The weakest tenth,
// not the mean: a word is lost where the photo behind it is lightest, and a mean over a dark and a light half says
// neither.
//
// A picture whose pixels the page cannot read (one from another site, a CSS background, an inline drawing) is read
// through the function `plumber shape --live` lends the view (run.js, `__plumberPixels`), when the component is pointed
// at: a picture with an address is fetched again by the window and its bytes decoded here, whole; anything else (an
// inline drawing, a canvas, a video) is taken from the screen as the page shows it now, a rectangle as a PNG, and put
// back into the picture's own coordinates, with what covers it there (words, a badge, the view's own outline) left out.
// Either way it is kept in the picture's own coordinates, so the layout that fits it to a card is judged on the same
// pixels. In the overlay installed in an app, with no such function, the layout says why it is not offered.
//
//   readAhead(win, media)                    starts reading a picture from the screen when the page cannot read it
//                                            itself; nothing happens without the lent function or when it can
//   underWords(win, media, texts, holders)   → { lines, read } or { why }: the picture's pixels under each line of
//                                            `texts`, and where each sits in the box of `holders` that holds it
//   judge(under, veil)                       → { ok, worst: { ratio, need, words }, read }: how the words read there,
//                                            on `veil` ({ color: [r, g, b, a] } or { stops }) inside their holders
//   wordsOnPicture(win, media, texts, scrim) → the two together, with a veil the page lays (pageVeils' `fades`)
//   pageVeils(win, skip)                     → { colours, alphas, fades, tailwind }: what the page itself could lay
//                                            under words: its own colours (its ground, its surfaces, its ink), the
//                                            strengths it lays colour at elsewhere, and the fades it lays over a
//                                            picture somewhere; `skip`: elements not to count
//   chooseVeil(under, veils)                 → the weakest veil of the page's own that makes the words read, or why none

const SAMPLE = 3; // px between samples, both ways
const GRID = 10; // px between the points where what covers a picture on the screen is looked for

// any colour the browser knows (oklab, color-mix, a name) as [r, g, b, a], read off a canvas of our own
let pen = null;
function rgba(win, css) {
  if (!css || css === 'transparent') return [0, 0, 0, 0];
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(css.trim());
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
  try {
    if (!pen || pen.canvas.ownerDocument !== win.document) pen = Object.assign(win.document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = css; pen.fillRect(0, 0, 1, 1);
    const d = pen.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  } catch { return null; }
}
const over = (top, under) => { const a = top[3]; return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]; };
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const px = (v) => parseFloat(v) || 0;
const hex = (c) => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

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

// ── the picture and how the page draws it ────────────────────────────────────

// What draws the picture: an image, a video or a canvas (`img`), an inline drawing (`svg`), or a CSS background (`bg`)
function sourceOf(win, media) {
  const pic = media.matches('img,video,canvas') ? media : media.querySelector('img,video,canvas');
  if (pic) return { el: pic, kind: 'img', src: pic.currentSrc || pic.src || pic.localName };
  const svg = media.matches('svg') ? media : media.querySelector('svg');
  if (svg) return { el: svg, kind: 'svg', src: 'svg' };
  for (const e of [media, ...media.querySelectorAll('*')].slice(0, 60)) { const u = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(win.getComputedStyle(e).backgroundImage); if (u) return { el: e, kind: 'bg', src: u[1] }; }
  return null;
}
// the box the picture is drawn in, on the screen: an image's content box, a background's padding box
function boxIn(win, el, kind) {
  const r = el.getBoundingClientRect(), s = win.getComputedStyle(el);
  const l = px(s.borderLeftWidth) + (kind === 'bg' ? 0 : px(s.paddingLeft)), t = px(s.borderTopWidth) + (kind === 'bg' ? 0 : px(s.paddingTop));
  const rr = px(s.borderRightWidth) + (kind === 'bg' ? 0 : px(s.paddingRight)), b = px(s.borderBottomWidth) + (kind === 'bg' ? 0 : px(s.paddingBottom));
  return { left: r.left + l, top: r.top + t, width: Math.max(0, r.width - l - rr), height: Math.max(0, r.height - t - b) };
}
// a position as the browser computes it ("50% 50%", "0px 12px", "right 10px top 4px" is not read): fractions and pixels
const posOf = (v) => (v || '50% 50%').trim().split(/\s+/).slice(0, 2).map((x) => (x.endsWith('%') ? { f: parseFloat(x) / 100, px: 0 } : x === 'left' || x === 'top' ? { f: 0, px: 0 } : x === 'right' || x === 'bottom' ? { f: 1, px: 0 } : x === 'center' ? { f: 0.5, px: 0 } : /^-?[\d.]+px$/.test(x) ? { f: 0, px: parseFloat(x) } : { f: 0.5, px: 0 }));
// Where the picture is drawn in its box (W × H), from its own size (nw × nh) and how it is fitted:
// → { dx, dy, dw, dh } in the box's pixels
function place(W, H, nw, nh, fit, pos) {
  let dw, dh;
  if (Array.isArray(fit)) { [dw, dh] = fit; if (dw == null && dh == null) { dw = nw; dh = nh; } else if (dw == null) dw = (dh * nw) / nh; else if (dh == null) dh = (dw * nh) / nw; }
  else if (fit === 'fill') { dw = W; dh = H; }
  else { const sc = fit === 'cover' ? Math.max(W / nw, H / nh) : fit === 'contain' ? Math.min(W / nw, H / nh) : fit === 'scale-down' ? Math.min(1, W / nw, H / nh) : 1; dw = nw * sc; dh = nh * sc; }
  const [x = { f: 0.5, px: 0 }, y = { f: 0.5, px: 0 }] = pos ?? [];
  return { dx: (W - dw) * x.f + x.px, dy: (H - dh) * y.f + y.px, dw, dh };
}
// How the page draws the picture now: its box on the screen, its own size, and where it is drawn in the box
function drawnNow(win, s, size = null) {
  const box = boxIn(win, s.el, s.kind), st = win.getComputedStyle(s.el);
  let nw, nh, fit, pos;
  if (s.kind === 'img') {
    nw = s.el.naturalWidth ?? s.el.videoWidth ?? s.el.width; nh = s.el.naturalHeight ?? s.el.videoHeight ?? s.el.height;
    if (s.el.localName === 'video') { nw = s.el.videoWidth || box.width; nh = s.el.videoHeight || box.height; }
    if (s.el.localName === 'canvas') { nw = s.el.width; nh = s.el.height; }
    fit = s.el.localName === 'canvas' ? 'fill' : st.objectFit || 'fill'; pos = posOf(st.objectPosition);
  } else if (s.kind === 'svg') {
    const vb = s.el.viewBox?.baseVal, par = s.el.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet';
    if (vb && vb.width > 0 && vb.height > 0 && !/^none/.test(par)) {
      nw = vb.width; nh = vb.height; fit = /slice/.test(par) ? 'cover' : 'contain';
      const a = /x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(par), f = { Min: 0, Mid: 0.5, Max: 1 };
      pos = [{ f: a ? f[a[1]] : 0.5, px: 0 }, { f: a ? f[a[2]] : 0.5, px: 0 }];
    } else { nw = box.width; nh = box.height; fit = 'fill'; pos = null; }
  } else {
    if (!size) return { box, why: 'its size is not known yet' };
    [nw, nh] = size;
    const bs = (st.backgroundSize || 'auto').split(',')[0].trim();
    if (bs === 'cover' || bs === 'contain') fit = bs;
    else { const [a = 'auto', b = 'auto'] = bs.split(/\s+/), len = (v, of) => (v === 'auto' ? null : v.endsWith('%') ? (px(v) / 100) * of : px(v)); fit = [len(a, box.width), len(b, box.height)]; }
    pos = posOf(st.backgroundPosition.split(',')[0]);
  }
  if (!nw || !nh) return { box, why: 'the picture is not drawn' };
  return { box, nw, nh, ...place(box.width, box.height, nw, nh, fit, pos) };
}

// ── pictures read from the screen ────────────────────────────────────────────

// each picture read from the screen, in its own coordinates: { src, canvas, nw, nh } (`canvas` holds it at its own
// size or smaller, its alpha 0 where the screen did not show it), or { src, pending } while it is read, or { src, why }
const READ = new WeakMap();
const SIZES = new Map(); // a background's address → its picture's own size, or a promise of it

// whether the page can read the picture's pixels itself (one from its own site, loaded)
function readable(win, s) {
  if (s.kind !== 'img') return false;
  const el = s.el;
  if (el.localName === 'img' && (!el.complete || !el.naturalWidth)) return false;
  try { const c = Object.assign(win.document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); c.drawImage(el, 0, 0, 1, 1); c.getImageData(0, 0, 1, 1); return true; } catch { return false; }
}

// Whether something is drawn at a point of the screen above the picture `el` (words, a filled box, another picture):
// the screen there shows that, not the picture. A box that is only a frame (a link stretched over a card) is not.
function coveredAt(win, el, x, y) {
  for (const e of win.document.elementsFromPoint(x, y)) {
    if (e === el) return false;
    if (e.contains(el)) return false; // an element the picture is inside is under it
    if (e.matches('img,video,canvas,svg,input,textarea,select,iframe')) return true;
    const s = win.getComputedStyle(e), c = rgba(win, s.backgroundColor);
    if ((c && c[3] > 0.05) || (s.backgroundImage && s.backgroundImage !== 'none')) return true;
    for (const n of e.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const r = win.document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) if (x >= q.left - 2 && x <= q.right + 2 && y >= q.top - 2 && y <= q.bottom + 2) return true;
    }
  }
  return false;
}
// What the view itself draws over the rectangle (its outline round the copies, its pill, its bar): boxes to leave out
function ours(win, rect) {
  const host = win.document.querySelector('[data-plumber-shape]'), root = host?.shadowRoot; if (!root) return [];
  const out = [], hit = (q) => q.right > rect.left && q.left < rect.left + rect.width && q.bottom > rect.top && q.top < rect.top + rect.height;
  for (const e of root.querySelectorAll('*')) {
    const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1 || !hit(q)) continue;
    const s = win.getComputedStyle(e), c = rgba(win, s.backgroundColor), filled = (c && c[3] > 0.05) || /\S/.test([...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(''));
    // a box as large as the screen holds the view's pieces and draws nothing itself
    if (q.width >= win.innerWidth - 2 && q.height >= win.innerHeight - 2 && !filled) continue;
    if (filled) out.push({ left: q.left, top: q.top, right: q.right, bottom: q.bottom });
    // an outline, a ring: only its edges, and the shadow round them
    else if (s.boxShadow !== 'none' || px(s.borderTopWidth) > 0) for (const band of [[q.left - 4, q.top - 4, q.right + 4, q.top + 4], [q.left - 4, q.bottom - 4, q.right + 4, q.bottom + 4], [q.left - 4, q.top - 4, q.left + 4, q.bottom + 4], [q.right - 4, q.top - 4, q.right + 4, q.bottom + 4]]) out.push({ left: band[0], top: band[1], right: band[2], bottom: band[3] });
  }
  return out;
}

/** Starts reading a picture from the screen, when the page cannot read its pixels and the view was lent the screen. */
export function readAhead(win, media) {
  const lent = win.__plumberPixels; if (typeof lent !== 'function' || !media) return;
  const s = sourceOf(win, media); if (!s || readable(win, s)) return;
  const had = READ.get(s.el); if (had && had.src === s.src && !had.why) return;
  const entry = { src: s.src, pending: true }; READ.set(s.el, entry);
  readScreen(win, s, lent).then((got) => { if (READ.get(s.el) === entry) READ.set(s.el, { src: s.src, ...got }); }, (e) => { if (READ.get(s.el) === entry) READ.set(s.el, { src: s.src, why: `it could not be read from the screen (${String(e?.message ?? e).slice(0, 80)})` }); });
}

// A picture from another site, fetched again by the window and decoded here from its bytes (the page's own, so its
// pixels can be read), at most 1200 on its longer side
async function readFetched(win, s, lent) {
  const got = await lent({ url: s.src });
  if (!got?.bytes) return { why: `it could not be fetched again${got?.error ? ` (${got.error})` : ''}` };
  const bytes = Uint8Array.from(win.atob(got.bytes), (c) => c.charCodeAt(0)), blob = new win.Blob([bytes], { type: got.type || 'image/*' });
  let pic;
  try { pic = await win.createImageBitmap(blob); } catch {
    // (a drawing in a file is decoded as an image: a bitmap is not made of one)
    const u = win.URL.createObjectURL(blob);
    try { pic = await new Promise((done, fail) => { const im = new win.Image(); im.onload = () => done(im); im.onerror = () => fail(new Error('it could not be decoded')); im.src = u; }); } finally { setTimeout(() => win.URL.revokeObjectURL(u), 0); }
  }
  const w = pic.width || pic.naturalWidth, h = pic.height || pic.naturalHeight; if (!w || !h) return { why: 'it could not be decoded' };
  const s0 = Math.min(1, 1200 / Math.max(w, h)), canvas = Object.assign(win.document.createElement('canvas'), { width: Math.max(1, Math.round(w * s0)), height: Math.max(1, Math.round(h * s0)) });
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(pic, 0, 0, canvas.width, canvas.height); pic.close?.();
  return { canvas, nw: w, nh: h, size: [w, h], from: 'picture' };
}

// The picture as the screen shows it, put back into its own coordinates
async function readScreen(win, s, lent) {
  // a picture with an address of its own is read whole, from its bytes; the screen only shows what is not cropped now
  if (s.el.localName === 'img' || s.kind === 'bg') {
    const src = s.el.localName === 'img' ? s.el.currentSrc || s.el.src : new URL(s.src, win.location.href).href;
    const got = /^(data|blob):/.test(src) ? await readFetched(win, s, async () => { const blob = await (await win.fetch(src)).blob(), b = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000)); return { bytes: win.btoa(t), type: blob.type }; }).catch((e) => ({ why: String(e?.message ?? e) }))
      : await readFetched(win, { ...s, src }, lent).catch((e) => ({ why: String(e?.message ?? e) }));
    if (!got.why || s.kind === 'bg') return got;
  }
  let size = null;
  if (s.kind === 'bg') {
    // a background's own size, from loading its address again (its size can be read; its pixels cannot)
    if (!SIZES.has(s.src)) SIZES.set(s.src, new Promise((done) => { const im = new win.Image(); im.onload = () => done([im.naturalWidth, im.naturalHeight]); im.onerror = () => done(null); im.src = s.src; }));
    size = await SIZES.get(s.src);
    if (!size || !size[0]) return { why: 'its picture did not load' };
  }
  if (s.kind === 'img' && s.el.localName === 'img' && (!s.el.complete || !s.el.naturalWidth)) return { why: 'the picture has not loaded' };
  const now = drawnNow(win, s, size); if (now.why) return { why: now.why };
  const { box } = now;
  // only what is on the screen: the picture's box inside the window
  const x0 = Math.max(0, Math.ceil(box.left)), y0 = Math.max(0, Math.ceil(box.top)), x1 = Math.min(win.innerWidth, Math.floor(box.left + box.width)), y1 = Math.min(win.innerHeight, Math.floor(box.top + box.height));
  if (x1 - x0 < 16 || y1 - y0 < 16) return { why: 'it is not on the screen' };
  const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  // what covers it, looked for before the screen is taken: those cells are left out
  const holes = [];
  for (let y = y0 + GRID / 2; y < y1; y += GRID) for (let x = x0 + GRID / 2; x < x1; x += GRID) if (coveredAt(win, s.el, x, y)) holes.push({ left: x - GRID / 2 - 2, top: y - GRID / 2 - 2, right: x + GRID / 2 + 2, bottom: y + GRID / 2 + 2 });
  holes.push(...ours(win, { left: x0, top: y0, width: clip.width, height: clip.height }));
  const scrolled = [win.scrollX, win.scrollY];
  const got = await lent(clip);
  if (!got?.png) return { why: `the screen could not be read${got?.error ? ` (${got.error})` : ''}` };
  // the page moved while the screen was taken: what was taken is not where the picture is
  const after = boxIn(win, s.el, s.kind);
  if (win.scrollX !== scrolled[0] || win.scrollY !== scrolled[1] || Math.abs(after.left - box.left) > 0.5 || Math.abs(after.top - box.top) > 0.5 || Math.abs(after.width - box.width) > 0.5) return { why: 'the page moved while it was read' };
  const bytes = Uint8Array.from(win.atob(got.png), (c) => c.charCodeAt(0));
  const bmp = await win.createImageBitmap(new win.Blob([bytes], { type: 'image/png' }));
  const doc = win.document, cap = Object.assign(doc.createElement('canvas'), { width: bmp.width, height: bmp.height }), cg = cap.getContext('2d', { willReadFrequently: true });
  cg.drawImage(bmp, 0, 0); bmp.close?.();
  const k = bmp.width / clip.width;
  for (const h of holes) { const l = Math.max(0, (h.left - x0) * k), t = Math.max(0, (h.top - y0) * k); cg.clearRect(l, t, Math.max(0, (h.right - x0) * k - l), Math.max(0, (h.bottom - y0) * k - t)); }
  // into the picture's own coordinates, at most 1200 on its longer side
  const s0 = Math.min(1, 1200 / Math.max(now.nw, now.nh)), CW = Math.max(1, Math.round(now.nw * s0)), CH = Math.max(1, Math.round(now.nh * s0));
  const canvas = Object.assign(doc.createElement('canvas'), { width: CW, height: CH }), g = canvas.getContext('2d', { willReadFrequently: true });
  const toU = (now.nw / now.dw) * s0, toV = (now.nh / now.dh) * s0;
  g.imageSmoothingEnabled = true;
  g.drawImage(cap, (clip.x - box.left - now.dx) * toU, (clip.y - box.top - now.dy) * toV, clip.width * toU, clip.height * toV);
  return { canvas, nw: now.nw, nh: now.nh, size, holes: holes.length, from: 'screen' };
}

// ── words over the picture ───────────────────────────────────────────────────

/**
 * The picture's pixels under each line of `texts`, as it is drawn now (with a layout set on the page), and where each
 * sample sits in the box of `holders` that holds its words (from its top, 0, to its bottom, 1), for a veil laid there.
 */
export function underWords(win, media, texts, holders = [], had0 = null) {
  const s = sourceOf(win, media);
  if (!s) return { why: 'there is no picture to read' };
  let src = null, nw, nh, read = 'picture', size = null;
  if (readable(win, s)) src = s.el;
  else {
    const got = READ.get(s.el), lent = typeof win.__plumberPixels === 'function';
    const kind = s.kind === 'svg' ? 'it is a drawing (SVG), whose pixels a page cannot read' : s.kind === 'bg' ? 'it is drawn as a CSS background, whose pixels a page cannot read' : s.el.localName === 'img' && (!s.el.complete || !s.el.naturalWidth) ? 'the picture has not loaded' : 'it comes from another site, and the browser keeps its pixels from the page';
    if (!lent) return { why: `${kind}; the window plumber shape --live opens reads it from the screen` };
    if (!got || got.src !== s.src) return { why: `${kind}, and it was not read from the screen: point at it a moment before choosing it` };
    if (got.pending) return { why: `${kind}, and it is still being read from the screen` };
    if (got.why) return { why: `${kind}, and ${got.why}` };
    src = got.canvas; read = got.from ?? 'screen'; size = got.size;
  }
  const now = drawnNow(win, s, size); if (now.why) return { why: now.why };
  ({ nw, nh } = now);
  const box = now.box;
  if (box.width < 8 || box.height < 8) return { why: 'the picture is not drawn' };
  // the picture as the page draws it, at most 800 wide
  const k = Math.min(1, 800 / box.width), W = Math.max(1, Math.round(box.width * k)), H = Math.max(1, Math.round(box.height * k));
  const cv = Object.assign(win.document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d', { willReadFrequently: true });
  try { g.drawImage(src, now.dx * k, now.dy * k, now.dw * k, now.dh * k); } catch { return { why: 'the picture could not be drawn' }; }
  let data;
  try { data = g.getImageData(0, 0, W, H).data; } catch { return { why: 'it comes from another site, and the browser keeps its pixels from the page' }; }
  const lines = [], r = win.document.createRange(); let unknown = 0, total = 0;
  // words laid over a picture are drawn over it, or there is nothing to judge: where a line of them is on the screen,
  // what is drawn there first must be the words, not the picture (a picture in a layer of its own covers them)
  const onTop = (el) => {
    r.selectNodeContents(el); const q = [...r.getClientRects()].find((x) => x.width > 2 && x.height > 2); if (!q) return true;
    const x = q.left + Math.min(q.width / 2, 12), y = q.top + q.height / 2; if (x < 0 || y < 0 || x >= win.innerWidth || y >= win.innerHeight) return true;
    for (const e of win.document.elementsFromPoint(x, y)) { if (el === e || el.contains(e) || e.contains(el)) return true; if (e === s.el || media.contains(e)) return false; }
    return true;
  };
  for (const el of texts) if (!onTop(el)) return { why: `the picture would be drawn over the words ("${(el.textContent ?? '').trim().slice(0, 24)}"): it sits in a layer of its own` };
  for (const el of texts) {
    const ts = win.getComputedStyle(el), ink = rgba(win, ts.color); if (!ink) continue;
    const fs = parseFloat(ts.fontSize) || 16, bold = (Number(ts.fontWeight) || 400) >= 700, wcag = fs >= 24 || (bold && fs >= 18.66) ? 3 : 4.5;
    // words the page sets fainter than that on its own ground now are held to what they have there, not to more: a
    // layout is asked to keep them as readable as the page already does
    const had = had0?.get(el), need = had != null && had < wcag ? Math.floor(had * 10) / 10 : wcag;
    const holder = holders.find((h) => h.contains(el)) ?? null, hb = holder?.getBoundingClientRect();
    // the samples in rows and columns for each line of the words (`patches`, -1 where not read), for the texture under them
    const under = [], patches = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        const nx = Math.max(0, Math.ceil((q.right - q.left - 2) / SAMPLE)), ny = Math.max(0, Math.ceil((q.bottom - q.top - 2) / SAMPLE)); if (!nx || !ny) continue;
        const idx = new Int32Array(nx * ny).fill(-1);
        for (let a = 0; a < ny; a++) for (let b = 0; b < nx; b++) {
          const x = q.left + 1 + b * SAMPLE, y = q.top + 1 + a * SAMPLE;
          const cx = Math.floor((x - box.left) * k), cy = Math.floor((y - box.top) * k); if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
          const i = (cy * W + cx) * 4; total++;
          // where the picture does not reach (a picture fitted inside its box), or the screen did not show it: not read
          if (data[i + 3] < 250) { unknown++; continue; }
          idx[a * nx + b] = under.length;
          under.push([data[i], data[i + 1], data[i + 2], hb && y >= hb.top && y <= hb.bottom ? (y - hb.top) / Math.max(1, hb.height) : -1]);
        }
        patches.push({ nx, ny, idx });
      }
    }
    if (under.length) lines.push({ ink, need, asNow: need < wcag, size: fs, words: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28), under, patches });
  }
  if (!total) return { why: 'no words sit over the picture' };
  if (unknown > total / 2) return { why: read === 'screen' ? 'most of what would be under the words is not on the screen now (cropped, or covered)' : 'most of the words would sit where the picture does not reach' };
  if (!lines.length) return { why: 'no words sit over the picture' };
  // where the highest words start in their holder (0 at its top): a fade may be solid from there down
  const tops = lines.flatMap((l) => l.under.map((p) => p[3]).filter((t) => t >= 0));
  return { lines, read, unknown, total, top: tops.length ? Math.max(0, Math.min(...tops) - 0.02) : null };
}

/** The contrast words have where they sit now, on the first ground behind them that is a colour (null on a picture). */
export function inkNow(win, el) {
  const ink = rgba(win, win.getComputedStyle(el).color); if (!ink) return null;
  const layers = [];
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const s = win.getComputedStyle(e); if (s.backgroundImage && s.backgroundImage !== 'none') return null;
    const c = rgba(win, s.backgroundColor); if (c && c[3] > 0.01) { layers.push(c); if (c[3] > 0.99) break; }
    if (e.parentElement && e.parentElement.querySelector(':scope > img, :scope > video, :scope > picture') && e.matches(':not(img)') && /absolute|fixed/.test(s.position)) return null;
  }
  let g = [255, 255, 255, 1]; for (const c of layers.reverse()) g = over(c, g);
  return contrast(over(ink, g), g);
}

/** How the words read on what is under them, with `veil` laid inside their holders: { color } or { stops }. */
// The texture under words, and what it costs them. Read first-hand: Scharff's own write-up of Scharff, Hill & Ahumada,
// "Discriminability measures for predicting readability of text on textured backgrounds" (SPIE 3644, 1999;
// laurenscharff.com/research/spie99.html), and the abstracts of its Optics Express version (6(4), 2000) and of Scharff &
// Ahumada, "Predicting the readability of transparent text" (JOV 2(9), 2002); the full papers were not reachable.
// Texture behind text slows reading, and mostly when the text's own contrast is low. What predicts it is not the text's
// contrast alone, nor the texture's, but a global masking index that takes both: with CT = (LB - LT) / LB the text's
// contrast on the mean luminance LB behind it, and CRMS = LRMS / LB the background's RMS contrast,
//   CM = CT / sqrt(1 + (CRMS / C2)^2),  C2 = 0.05
// (r = -0.84 with search times in 2000, r = 0.89 in 2002; the frequency-selective version did no better, -0.81). CM is
// read as the contrast the same words would have on a plain ground, and turned back into the ratio WCAG asks of a plain
// ground, so the words must meet their need there too. The background is the picture under each line of the words,
// after the veil, in linear luminance; variation slower than about half a cycle per letter (a mean over two letters'
// heights) is taken out first, so the veil's own smooth fade is not counted as texture. That cut is ours: the letter
// band of their spatial-frequency measure is 1.5 to 3 cycles per letter (after Solomon & Pelli), and the global measure
// they found as good has none; a fade a few letters tall is below their band.
const C2 = 0.05;
function masked(l, L) {
  const lt = lum(l.ink); let sum = 0, n = 0, sq = 0;
  const w = Math.max(1, Math.round((2 * 0.72 * (l.size || 16)) / SAMPLE / 2)); // half the window, in samples
  for (const p of l.patches) {
    const { nx, ny, idx } = p;
    for (let a = 0; a < ny; a++) for (let b = 0; b < nx; b++) {
      const j = idx[a * nx + b]; if (j < 0) continue;
      let m = 0, c = 0;
      for (let y = Math.max(0, a - w); y <= Math.min(ny - 1, a + w); y++) for (let x = Math.max(0, b - w); x <= Math.min(nx - 1, b + w); x++) { const q = idx[y * nx + x]; if (q >= 0) { m += L[q]; c++; } }
      const d = L[j] - m / c; sq += d * d; sum += L[j]; n++;
    }
  }
  if (!n) return null;
  const lb = sum / n, crms = Math.sqrt(sq / n) / Math.max(1e-4, lb), ct = Math.abs(lb - lt) / Math.max(1e-4, lb), cm = ct / Math.sqrt(1 + (crms / C2) ** 2);
  // the plain ground's ratio at that contrast: the words' luminance moved toward the ground's by the masking
  const lt2 = lt < lb ? lb * (1 - cm) : lb * (1 + cm), ratio = (Math.max(lt2, lb) + 0.05) / (Math.min(lt2, lb) + 0.05);
  return { ratio, rms: crms };
}

/** How the words read on what is under them, with `veil` laid inside their holders: { color } or { stops }. */
export function judge(under, veil = null) {
  let worst = null, read = 0;
  for (const l of under.lines) {
    const ratios = new Float64Array(l.under.length), L = new Float64Array(l.under.length);
    l.under.forEach((p, j) => {
      let u = [p[0], p[1], p[2], 1];
      if (veil && p[3] >= 0) { if (veil.color?.[3]) u = over(veil.color, u); if (veil.stops) u = over(at(veil.stops, p[3]), u); }
      ratios[j] = contrast(over(l.ink, u), u); L[j] = lum(u);
    });
    ratios.sort(); read += ratios.length;
    // each letter on what is behind it (the weakest tenth), and the line on the texture behind it (masking)
    const weak = ratios[Math.floor(ratios.length * 0.1)], mk = l.patches ? masked(l, L) : null;
    const texture = !!mk && mk.ratio < weak, ratio = texture ? mk.ratio : weak;
    if (!worst || ratio / l.need < worst.ratio / worst.need) worst = { ratio: Math.round(ratio * 10) / 10, need: l.need, asNow: !!l.asNow, words: l.words, ...(texture ? { texture: Math.round(mk.rms * 100) } : {}) };
  }
  return { ok: worst.ratio >= worst.need, worst, read };
}

/** Whether the words of `texts` read where they sit over the picture `media`, on the page's own veil when given one. */
export function wordsOnPicture(win, media, texts, scrim = null) {
  const under = underWords(win, media, texts, scrim?.on ?? []);
  if (under.why) return under;
  return { ...judge(under, scrim ? { color: rgba(win, scrim.color) ?? [0, 0, 0, 0], stops: gradientOf(win, scrim.image) } : null), from: under.read };
}

// ── the page's own veils ─────────────────────────────────────────────────────

// what a person calls the element that lays a colour, in a word: its landmark, else what its classes say it is, else
// the box round its first words
function whose(win, e) {
  const cls = typeof e.className === 'string' ? e.className : '', s = win.getComputedStyle(e);
  const landmark = e.closest('header,[role="banner"]') ? 'header' : e.closest('nav,[role="navigation"]') ? 'navigation' : e.closest('footer,[role="contentinfo"]') ? 'footer' : e.closest('dialog,[role="dialog"],[aria-modal="true"]') ? 'dialog' : e.closest('aside') ? 'side panel' : null;
  const what = /backdrop|overlay|scrim|veil/i.test(cls) ? 'overlay' : /hero/i.test(cls) ? 'hero' : /badge|chip|pill|tag\b/i.test(cls) ? 'badges' : /card/i.test(cls) ? 'cards' : /tooltip|popover/i.test(cls) ? 'tooltips' : e.matches('button,[role="button"]') ? 'buttons' : null;
  if (what && landmark) return `the ${what} in your ${landmark}`;
  if (what) return `your ${what}`;
  if (landmark) return /fixed|sticky/.test(s.position) ? `your ${landmark}, fixed over the page` : `your ${landmark}`;
  const w = (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return w ? `the box round "${w}"` : `a <${e.localName}> on your page`;
}

// the page's colour tokens: a custom property set on the root whose value is a colour, by that colour
function tokens(win) {
  const doc = win.document, names = new Set();
  const walk = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { try { walk(r.cssRules); } catch { /* none */ } continue; } if (!r.style || !/(^|,)\s*(:root|html|:host)\b/.test(r.selectorText ?? '')) continue; for (const p of r.style) if (p.startsWith('--')) names.add(p); } };
  for (const sh of doc.styleSheets) { try { walk(sh.cssRules); } catch { /* another site's sheet */ } if (names.size > 1500) break; }
  const probe = doc.createElement('i'); probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; doc.body.append(probe);
  const out = new Map(), base = win.getComputedStyle(doc.documentElement);
  try {
    for (const n of [...names].slice(0, 1500)) {
      const v = base.getPropertyValue(n).trim(); if (!v || /^-?[\d.]+(px|rem|em|%|s|ms)?$/.test(v)) continue;
      probe.style.color = ''; probe.style.color = `var(${n})`; if (!probe.style.color) continue;
      const c = rgba(win, win.getComputedStyle(probe).color); if (!c || c[3] < 0.99) continue;
      const key = hex(c), x = out.get(key) ?? out.set(key, []).get(key); x.push(n);
    }
  } finally { probe.remove(); }
  return out;
}

/** What the page itself could lay under words over a picture: its colours, the strengths it lays colour at, its fades. */
export function pageVeils(win, skip = []) {
  const doc = win.document, els = [...doc.body.querySelectorAll('*')].filter((e) => !skip.some((s) => s.contains(e))).slice(0, 5000);
  // a page written with Tailwind: its variables on the root, or its classes in its sheets
  const tw = !!win.getComputedStyle(doc.documentElement).getPropertyValue('--tw-border-style') || !!doc.querySelector('[class~="flex"],[class~="grid"]') && [...doc.styleSheets].some((s) => { try { return /tailwindcss|--tw-/.test(s.ownerNode?.textContent?.slice(0, 4000) ?? '') || [...s.cssRules].slice(0, 3000).some((r) => /^\.(?:bg-(?:white|black|[a-z]+-\d{2,3})|text-[a-z]+-\d{2,3})\b/.test(r.selectorText ?? '')); } catch { return false; } });
  // Tailwind 4 (its banner, or its registered variables), which spells a token's colour `bg-(--x)` and takes a strength on it
  const v4 = tw && [...doc.styleSheets].some((s) => { try { return /tailwindcss v4/.test(s.ownerNode?.textContent?.slice(0, 200) ?? '') || [...s.cssRules].some((r) => r.constructor?.name === 'CSSPropertyRule' && /^--tw-/.test(r.name)); } catch { return false; } });
  const pics = [...doc.querySelectorAll('img,video,picture,canvas')].filter((p) => !skip.some((s) => s.contains(p))).map((p) => [p, p.getBoundingClientRect()]).filter(([, q]) => q.width >= 64 && q.height >= 48);
  const solids = new Map(), alphas = new Map(), fades = [], inks = new Map();
  const classOf = (e, re) => [...e.classList].filter((x) => !x.includes(':') && re.test(x));
  const note = (key, c, role, e, area, cls) => { const x = solids.get(key) ?? solids.set(key, { c: c.slice(0, 3).concat(1), role, area: 0, el: e, classes: new Map() }).get(key); x.area += area; if (role === 'ground') x.role = 'ground'; for (const k of cls) x.classes.set(k, (x.classes.get(k) ?? 0) + 1); };
  // the page's ground: the colour behind everything
  for (const e of [doc.documentElement, doc.body]) { const c = rgba(win, win.getComputedStyle(e).backgroundColor); if (c && c[3] > 0.99) { note(hex(c), c, 'ground', e, win.innerWidth * win.innerHeight, classOf(e, /^bg-/)); break; } }
  if (![...solids.values()].some((x) => x.role === 'ground')) note('#ffffff', [255, 255, 255, 1], 'ground', doc.body, win.innerWidth * win.innerHeight, []);
  for (const e of els) {
    const s = win.getComputedStyle(e);
    if (s.display === 'none') {
      // a strength written on something not drawn now (a dialog's backdrop): still the page's own
      for (const k of classOf(e, /^bg-.+\/(\d{1,3}|\[[\d.]+\])$/)) { const m = /\/(?:(\d{1,3})|\[([\d.]+)\])$/.exec(k), a = Math.round((m[1] ? Number(m[1]) / 100 : Number(m[2])) * 100) / 100; if (a > 0.04 && a < 0.97 && !alphas.has(a)) alphas.set(a, { a, el: e, cls: k }); }
      continue;
    }
    const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1) continue;
    const c = rgba(win, s.backgroundColor), area = q.width * q.height;
    if (c && c[3] > 0.99 && area >= 400) note(hex(c), c, 'surface', e, area, classOf(e, /^bg-(?!clip|cover|contain|center|no-repeat|fixed|origin|repeat|blend|gradient|linear|none)/));
    else if (c && c[3] > 0.04 && c[3] < 0.97) {
      const a = Math.round(c[3] * 100) / 100;
      const rec = alphas.get(a), cls = classOf(e, /^bg-.+\/(\d{1,3}|\[[\d.]+\])$/)[0] ?? null;
      // the strength of a veil a page lays over a picture is the best witness; then anything larger than a dot
      const onPic = pics.some(([p, b]) => !e.contains(p) && Math.max(0, Math.min(q.right, b.right) - Math.max(q.left, b.left)) * Math.max(0, Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top)) >= 0.5 * area);
      if (!rec || (onPic && !rec.onPic) || (!rec.cls && cls)) alphas.set(a, { a, el: e, cls, onPic, rgb: c.slice(0, 3) });
      // a colour laid at part strength is a colour of the page too
      note(hex(c), c, 'veil', e, 0, cls ? [cls.replace(/\/.*$/, '')] : []);
    }
    // a fade over a picture somewhere: kept as the page lays it
    if (/linear-gradient/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage) && area >= 512 && pics.some(([p, b]) => !e.contains(p) && Math.max(0, Math.min(q.right, b.right) - Math.max(q.left, b.left)) * Math.max(0, Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top)) >= 0.5 * area) && gradientOf(win, s.backgroundImage)) {
      const classes = classOf(e, /^(?:bg-(?!clip|cover|contain|center|no-repeat|fixed|origin|repeat|blend)|from-|via-|to-)/);
      if (!fades.some((f) => f.image === s.backgroundImage)) fades.push({ el: e, image: s.backgroundImage, color: s.backgroundColor, classes, words: `the fade ${whose(win, e)} lays over a picture` });
    }
    // the colour of the page's words, by how many it colours
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) { const k = rgba(win, s.color); if (k && k[3] > 0.99) { const key = hex(k), x = inks.get(key) ?? inks.set(key, { c: k, n: 0, classes: new Map(), el: e }).get(key); x.n += (e.textContent ?? '').length; for (const t of classOf(e, /^text-(?!xs|sm|base|lg|xl|\d|left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)/)) x.classes.set(t.replace(/^text-/, 'bg-'), (x.classes.get(t.replace(/^text-/, 'bg-')) ?? 0) + 1); } }
  }
  const ink = [...inks.values()].sort((a, b) => b.n - a.n)[0];
  if (ink) { const key = hex(ink.c), x = solids.get(key); if (x) { for (const [k, n] of ink.classes) x.classes.set(k, (x.classes.get(k) ?? 0) + n); if (x.role !== 'ground') x.role = 'ink'; } else solids.set(key, { c: ink.c.slice(0, 3).concat(1), role: 'ink', area: 0, el: ink.el, classes: ink.classes }); }
  const named = tokens(win);
  // of several names for one colour, the one that says what it is for; and the class Tailwind's theme makes of it
  // (by the colour's job: a ground is named by a background's name, the words' colour by a foreground's)
  const rank = (x, role) => (role === 'ink' ? (/foreground|ink|text|fg/.test(x) ? 0 : 1) : /foreground|ink|text|fg/.test(x) ? 1.5 : /background|surface|paper|canvas|base|card|ground|bg/.test(x) ? 0 : 1) + (x.startsWith('--color-') ? 0.5 : 0) + x.length / 100;
  const nameOf = (key, role) => [...(named.get(key) ?? [])].sort((a, b) => rank(a, role) - rank(b, role))[0] ?? null;
  const themed = (key) => (named.get(key) ?? []).filter((x) => /^--color-[\w-]+$/.test(x)).map((x) => `bg-${x.slice(8)}`)[0] ?? null;
  // the colours a designer lays under words: the page's ground, its text colour, its main surfaces (a twentieth of a screen
  // or more), and the colours it already lays at part strength; never an accent box's
  const screen = win.innerWidth * win.innerHeight;
  const colours = [...solids.entries()].filter(([, x]) => (x.role !== 'veil' || x.classes.size) && (x.role !== 'surface' || x.area >= screen / 20)).map(([key, x]) => {
    // its class: one the page writes, else its theme's, else the token itself in Tailwind's spelling
    const token = nameOf(key, x.role), cls = [...x.classes].sort((a, b) => b[1] - a[1]).map(([k]) => k).find((k) => !/^bg-\[/.test(k)) ?? (tw ? themed(key) : null) ?? [...x.classes.keys()][0] ?? (tw && token ? (v4 ? `bg-(${token})` : `bg-[var(${token})]`) : null);
    const words = x.role === 'ground' ? `your page's background colour${token ? ` (${token})` : ` (${key})`}` : x.role === 'ink' ? `your text colour${token ? ` (${token})` : ` (${key})`}` : token ? `your ${token}` : `the colour of ${whose(win, x.el)} (${key})`;
    return { c: x.c, key, role: x.role, area: x.area, token, cls, words };
  }).sort((a, b) => (a.role === 'ground' ? -1 : b.role === 'ground' ? 1 : 0) || (b.role === 'ink') - (a.role === 'ink') || b.area - a.area).slice(0, 8);
  // (a box with no name of its own that lays colour over a picture is said as what it is: a veil over a picture)
  const strengths = [...alphas.values()].sort((a, b) => a.a - b.a).map((x) => { const w = whose(win, x.el); return { a: x.a, cls: x.cls, rgb: x.rgb ?? null, onPic: !!x.onPic, words: x.onPic && /^a <\w+> on your page$/.test(w) ? 'the veil over one of your pictures' : w }; });
  return { colours, alphas: strengths, fades, tailwind: tw, v4 };
}

// the class that lays a colour at a strength, in the page's own spelling: one it already writes, else its colour's
// class with Tailwind's strength after it
function veilClass(colour, a, strength, tailwind) {
  if (strength.cls && strength.rgb && hex(strength.rgb) === colour.key) return strength.cls;
  if (!colour.cls || !tailwind) return null;
  // (Tailwind 3 cannot lay a strength on a colour it reads from a variable)
  if (/^bg-\[var\(/.test(colour.cls)) return null;
  const pct = Math.round(a * 100);
  return `${colour.cls}/${pct % 5 === 0 ? pct : `[${a}]`}`;
}

/**
 * The weakest veil of the page's own that makes the words read: each of its colours the words read on by themselves,
 * at each strength the page lays colour at, the weakest that reaches; of the colours, the one that needs least.
 * → { veil: { color, css, classes, words, a, colour }, got } or { why }
 */
export function chooseVeil(under, veils, ramp = false) {
  if (!ramp && !veils?.alphas?.length) return { why: 'your page lays no colour at part strength anywhere, so it has no veil of its own to lay' };
  const ink = under.lines[0]?.ink; if (!ink) return { why: 'no words sit over the picture' };
  let best = null, strongest = null;
  // a fade: the colour solid at the words' foot and clear above them, or solid under their lower half
  const top = under.top, fades = (c) => [{ a: 0, stops: [{ t: 0, c: [...c, 0] }, { t: 1, c: [...c, 1] }], via: false }, { a: 0.5, stops: [{ t: 0, c: [...c, 0] }, { t: 0.5, c: [...c, 1] }, { t: 1, c: [...c, 1] }], via: 0.5 },
    // solid under every word, fading in only in the room above them
    ...(top != null && top > 0.05 && top < 0.5 ? [{ a: 1 - top, stops: [{ t: 0, c: [...c, 0] }, { t: top, c: [...c, 1] }, { t: 1, c: [...c, 1] }], via: top }] : [])];
  for (const colour of veils.colours) {
    // a veil only helps words that read on its colour: a light one under dark words, a dark one under light words
    if (under.lines.some((l) => contrast(l.ink, colour.c) < l.need)) continue;
    const tries = ramp ? fades(colour.c.slice(0, 3)) : veils.alphas;
    for (const s of tries) {
      const got = judge(under, ramp ? { stops: s.stops } : { color: [...colour.c.slice(0, 3), s.a] });
      if (!strongest || got.worst.ratio / got.worst.need > strongest.got.worst.ratio / strongest.got.worst.need) strongest = { colour, s, got };
      if (!got.ok) continue;
      // the weakest that reaches; between two colours at one strength, the page's ground, then the larger surface
      if (!best || s.a < best.s.a - 1e-6) best = { colour, s, got };
      break;
    }
  }
  const say = (colour, s) => (ramp ? `a fade of ${colour.words}, ${!s.via ? 'solid at the words\' foot and clear above them' : s.via === 0.5 ? 'solid under the lower half of the words and clear above them' : 'solid under the words and clear above them'}` : `a veil of ${colour.words} at ${Math.round(s.a * 100)}%, the strength used by ${s.words}`);
  if (!best) {
    if (!strongest) return { why: 'none of your page\'s colours is one the words read on, so no veil of its own helps them' };
    const { colour, s, got } = strongest;
    return { why: `even on ${say(colour, s)}${ramp ? '' : ', the strongest your page lays'}, ${short(got.worst)}` };
  }
  const { colour, s, got } = best, rgb = colour.c.slice(0, 3).map(Math.round).join(' ');
  if (ramp) {
    const name = colour.cls && veils.tailwind ? colour.cls.replace(/^bg-/, '') : null;
    // (Tailwind's `via` sits at 50% unless told; a fade solid under every word puts it where they start, from the foot)
    const at = s.via ? Math.round((1 - s.via) * 100) : 0;
    const image = s.via ? `linear-gradient(to top, rgb(${rgb}) 0%, rgb(${rgb}) ${at}%, rgb(${rgb} / 0) 100%)` : `linear-gradient(to top, rgb(${rgb}) 0%, rgb(${rgb} / 0) 100%)`;
    return { veil: { color: 'rgba(0, 0, 0, 0)', image, classes: name ? ['bg-gradient-to-t', `from-${name}`, ...(s.via ? [`via-${name}`, ...(at !== 50 ? [`via-${at}%`] : [])] : []), 'to-transparent'] : [], a: s.a, colour, words: say(colour, s) }, got };
  }
  const cls = veilClass(colour, s.a, s, veils.tailwind);
  return { veil: { color: `rgb(${rgb} / ${s.a})`, image: 'none', classes: cls ? [cls] : [], a: s.a, colour, words: say(colour, s) }, got };
}

/** A ground the page lays between a picture and its words somewhere (kept for older callers: the first fade). */
export function pageScrim(win, skip = []) {
  const f = pageVeils(win, skip).fades[0];
  return f ?? null;
}

/** What stops words reading, said: on the weakest tenth of what is behind them, or on the texture behind them. */
export function short(w) {
  return w.texture != null ? `"${w.words}" reads like ${Number(w.ratio).toFixed(1)} : 1 on a plain ground, the picture's texture under it (${w.texture}% RMS contrast) masking it, where ${w.need} : 1 is needed` : `"${w.words}" meets ${Number(w.ratio).toFixed(1)} : 1 on its weakest tenth, where ${w.need} : 1 is needed`;
}

/** A veil the page lays, as `judge` takes it: its colour, and its stops when it is a fade. */
export function veilOf(win, scrim) {
  return { color: rgba(win, scrim.color) ?? [0, 0, 0, 0], stops: gradientOf(win, scrim.image) };
}
