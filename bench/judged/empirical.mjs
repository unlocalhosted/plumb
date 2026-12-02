// The empirical test of the shape engine and its live view (docs/qa/empirical-2026-11-30.md): every page given is
// read, and every claim the reading makes is held against something measured on the same page.
//
//   node bench/judged/empirical.mjs <out-dir> <address>...
//
// One JSON line per page goes to <out-dir>/results.jsonl, and crops of what needs an eye go to <out-dir>/shots.
// Checks, numbered as in the plan: 1 the reading runs; 2 times; 3 the CSS sheet holds together; 4 the token file
// holds together; 5 token colours equal the browser's; 6 faint text is faint in the pixels (and text said to be fine
// is not); 8 the tidier sheet folds looks and touches nothing else; 9 every live mode puts the page back; 10, 11 crops
// and words for an eye.
import { mkdirSync, appendFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { shapeRun, formatSystem, formatTokens, still, seenAt } from '../../overlay/src/shape/run.js';
import { png } from '../../overlay/src/shape/png.js';

const here = dirname(fileURLToPath(import.meta.url)), src = join(here, '../../overlay/src');
const [out, ...addresses] = process.argv.slice(2);
if (!out || !addresses.length) { console.error('usage: node bench/judged/empirical.mjs <out-dir> <address>...'); process.exit(2); }
mkdirSync(join(out, 'shots'), { recursive: true });

const lum = ([r, g, b]) => { const c = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// 3: the CSS sheet: values that are not values, and var() that names nothing
function sheetCheck(css) {
  const defined = new Set([...css.matchAll(/^\s*(--[a-z0-9_-]+):/gim)].map((m) => m[1]));
  const values = [...css.matchAll(/^\s*--[a-z0-9_-]+:\s*([^;]*);/gim)].map((m) => m[1].trim());
  const broken = values.filter((v) => !v || /NaN|undefined|null|Infinity/.test(v));
  const dangling = [...css.matchAll(/var\((--[a-z0-9_-]+)\)/gi)].map((m) => m[1]).filter((n) => !defined.has(n));
  return { tokens: defined.size, broken: broken.slice(0, 5), dangling: [...new Set(dangling)].slice(0, 5) };
}
// 4: the token file: every leaf a token with $type and $value, every reference resolving, every colour well formed
function tokensCheck(text) {
  let doc; try { doc = JSON.parse(text); } catch (e) { return { parse: e.message }; }
  const leaves = [], walk = (o, path) => { for (const [k, v] of Object.entries(o)) { if (k.startsWith('$')) continue; if (v && typeof v === 'object' && '$value' in v) leaves.push([[...path, k].join('.'), v]); else if (v && typeof v === 'object') walk(v, [...path, k]); } };
  walk(doc, []);
  const names = new Set(leaves.map(([n]) => n)), bad = [];
  for (const [name, t] of leaves) {
    if (!t.$type) bad.push(`${name}: no $type`);
    const refs = JSON.stringify(t.$value).match(/\{[a-zA-Z0-9_.-]+\}/g) ?? [];
    for (const r of refs) if (!names.has(r.slice(1, -1))) bad.push(`${name}: ${r} names nothing`);
    if (t.$type === 'color' && typeof t.$value === 'object') { const c = t.$value; if (c.colorSpace !== 'srgb' || c.components?.length !== 3 || c.components.some((x) => !(x >= 0 && x <= 1)) || !/^#[0-9a-f]{6}$/.test(c.hex ?? '')) bad.push(`${name}: colour ${JSON.stringify(c)}`); }
  }
  return { tokens: leaves.length, bad: bad.slice(0, 5), doc };
}

// 6: the contrast the pixels show for one piece of text: its ground is the colour most of its box has; its ink, the
// pixels farthest from that ground: the darkest half of one per cent, since a thin stroke at a small size reaches its
// full ink only in its middle, and one stray pixel still does not decide
function pixelContrast(buf) {
  const im = png(buf), n = im.width * im.height, ch = im.channels, counts = new Map(), px = [];
  for (let i = 0; i < n; i++) { const p = [im.data[i * ch], im.data[i * ch + 1], im.data[i * ch + 2]]; px.push(p); const k = p.map((v) => v >> 3).join(','); counts.set(k, (counts.get(k) ?? 0) + 1); }
  const top = [...counts].sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => Number(v) * 8 + 4), lg = lum(top);
  const rs = px.map((p) => ratio(lum(p), lg)).sort((a, b) => a - b);
  return Math.round(rs[Math.min(rs.length - 1, Math.floor(rs.length * 0.995))] * 10) / 10;
}

const browser = await chromium.launch();
try {
  for (const address of addresses) {
    const row = { address, at: new Date().toISOString() };
    const t0 = Date.now();
    try {
      // 1, 2, 3, 4, 10, 11: the reading as the command takes it
      const data = await shapeRun(browser, { address, wait: 1500 });
      row.seconds = Math.round((Date.now() - t0) / 100) / 10; row.times = data.times; row.things = data.things;
      if (!data.things) { row.empty = true; appendFileSync(join(out, 'results.jsonl'), JSON.stringify(row) + '\n'); continue; }
      row.sheet = sheetCheck(formatSystem(data));
      const tk = tokensCheck(formatTokens(data)); row.tokensFile = { tokens: tk.tokens, bad: tk.bad, parse: tk.parse };
      row.action = data.eye?.action ? { what: data.eye.action.what ?? data.eye.action.named, stop: data.eye.action.stop, filled: data.eye.action.filled, box: data.eye.action.box } : null;
      row.actionsDown = (data.actions ?? []).map((a) => a.what);
      const R = data.roles?.list ?? [], body = R.find((r) => r.name === 'Body');
      row.roles = R.filter((r) => r.kind !== 'box' && r.kind !== 'picture').map((r) => r.name);
      row.body = body ? { size: body.size, example: body.looks?.[0]?.text ?? null } : null;
      row.faintRoles = R.filter((r) => r.faint > 0).map((r) => `${r.name}:${r.faint}/${r.pieces}`);

      // the live part: a window of its own, the overlay's source served to it as the command does
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
      await page.route('**/__plumber__/**', (r) => { const f = join(src, decodeURIComponent(new URL(r.request().url()).pathname.split('/__plumber__/')[1])); try { r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(f) }); } catch { r.fulfill({ status: 404, body: '' }); } });
      await page.goto(address, { waitUntil: 'load', timeout: 60000 }); await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await still(page, 1500);
      // at rest, as the reading takes the page: anything moving that will stop (an entrance) has stopped
      for (let k = 0; k < 40 && await page.evaluate(() => document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity))).catch(() => false); k++) await page.waitForTimeout(500);

      // 5: each colour token against the browser's own computed colour of a piece in that role (through a canvas, as
      // the browser itself turns oklch and the rest into sRGB)
      // (the token file was written from the reading, so a token is held against pieces of the look the reading put first:
      // a second reading of a page that moves can rank its looks otherwise)
      row.colours = await page.evaluate(async ({ tokens, first }) => {
        const { survey } = await import('/__plumber__/shape/survey.js'); const s = survey(window, location.host, { live: true });
        const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
        const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
        const rgb = (c) => rgba(c).slice(0, 3);
        // colours compared as they show over their ground, by OKLab distance: the reading merges colours under one
        // just-noticeable difference (0.02, CSS Color 4) into one token, and a token may carry an alpha
        const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lab = ([r, g, b]) => { const [R, G, B] = [r, g, b].map(lin); const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q]; };
        const over = (c, g) => { const a = (c[3] ?? 255) / 255; return [0, 1, 2].map((k) => c[k] * a + g[k] * (1 - a)); };
        const apart = (a, b, g) => { const p = lab(over(a, g)), q = lab(over(b, g)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 0.02; };
        const slug = (n) => n.toLowerCase().replace(/,/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const out = { checked: 0, off: [] };
        for (const x of s.roleEls) {
          const ref = tokens.textColor?.[slug(x.role)]?.$value; if (!ref || x.look !== first[x.role]) continue;
          const tok = tokens.color?.[ref.slice(7, -1)]?.$value; if (!tok) continue;
          // letters painted with a gradient show its stops, not their colour: the token must be one of the stops
          let painted = []; const st = getComputedStyle(x.el);
          if (rgb(st.webkitTextFillColor || st.color) && /transparent|rgba\(0, 0, 0, 0\)/.test(st.webkitTextFillColor)) for (let e = x.el, k = 0; e && k < 4 && !painted.length; e = e.parentElement, k++) { const s2 = getComputedStyle(e); if (/text/.test(`${s2.backgroundClip} ${s2.webkitBackgroundClip}`) && /gradient\(/.test(s2.backgroundImage)) painted = (s2.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(rgb); }
          const want = [...[1, 3, 5].map((k) => parseInt(tok.hex.slice(k, k + 2), 16)), Math.round((tok.alpha ?? 1) * 255)], shows = painted.length ? painted.map((c) => [...c, 255]) : [rgba(st.webkitTextFillColor || st.color)];
          const ground = rgb(x.ground ?? '#ffffff'), got = shows.reduce((b, g) => (apart(want, g, ground) < apart(want, b, ground) ? g : b));
          out.checked++; if (apart(want, got, ground) >= 1) out.off.push({ jnds: Math.round(apart(want, got, ground) * 10) / 10, role: x.role, token: tok.hex, page: got, look: x.look.split('|').slice(0, 4).join(','), text: (x.el.textContent ?? '').trim().slice(0, 30), tag: x.el.localName });
          if (out.checked >= 40) break;
        }
        return out;
      }, { tokens: tk.doc ?? {}, first: Object.fromEntries(R.map((r) => [r.name, r.looks?.[0]?.look])) });

      // 6: faint text, and text said to be fine, measured in the pixels
      const pieces = await page.evaluate(async () => {
        const { survey } = await import('/__plumber__/shape/survey.js'); const s = survey(window, location.host, { live: true });
        const need = (x) => (x.size >= 24 || (x.size >= 18.66 && x.weight >= 700) ? 3 : 4.5);
        // the letters' own box, not the element's: a short label in a tall cell is a few pixels of a large crop
        const box = (el) => {
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (const n of el.childNodes) { if (n.nodeType !== 3 || !n.nodeValue.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) { if (!q.width) continue; x0 = Math.min(x0, q.left); y0 = Math.min(y0, q.top); x1 = Math.max(x1, q.right); y1 = Math.max(y1, q.bottom); } }
          const r = x1 > x0 ? { left: x0, top: y0, width: x1 - x0, height: y1 - y0 } : el.getBoundingClientRect();
          return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
        };
        const shown = (el) => { const r = el.getBoundingClientRect(); return r.width >= 8 && r.height >= 8; };
        const faint = s.roleEls.filter((x) => !x.inactive && x.contrast != null && x.contrast < need(x) && shown(x.el)).slice(0, 10);
        const fine = s.roleEls.filter((x) => !x.inactive && x.contrast != null && x.contrast >= need(x) + 1 && shown(x.el)).slice(0, 6);
        const words = (x) => (x.el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
        return [...faint.map((x) => ({ kind: 'faint', said: x.contrast, need: need(x), at: box(x.el), text: words(x) })), ...fine.map((x) => ({ kind: 'fine', said: x.contrast, need: need(x), at: box(x.el), text: words(x) }))];
      });
      row.pixels = [];
      for (const p of pieces) {
        await page.evaluate((y) => scrollTo(0, Math.max(0, y - 200)), p.at.y); await page.waitForTimeout(150);
        const sy = await page.evaluate(() => scrollY), clip = { x: Math.max(0, p.at.x), y: Math.max(0, p.at.y - sy), width: Math.min(p.at.w, 1440 - Math.max(0, p.at.x)), height: Math.min(p.at.h, 900) };
        if (clip.width < 4 || clip.height < 4 || clip.y + clip.height > 900) continue;
        // What is on screen now, at the piece's middle: the piece itself (not something over it, not a box its text is
        // not drawn in), and its contrast now, worked out as the reading works it out (its colour, by its alpha and
        // every opacity round it, over the first ground that paints). A page that fades its header as it scrolls is
        // held to what it draws at this scroll, which is what the picture shows.
        // A page that fades a section in as it scrolls into view is measured once it has finished: its contrast now is
        // looked at until two looks a quarter second apart agree (two seconds at most). A piece whose words inside
        // are inked unlike it (darker links in a paragraph) cannot be measured as one ink from one picture, and is left.
        const look = () => page.evaluate(({ x, y, text }) => {
          const el = document.elementFromPoint(x, y); if (!el || !(el.textContent ?? '').trim().replace(/\s+/g, ' ').startsWith(text.slice(0, 12))) return null;
          const fillOf = (e) => { const s = getComputedStyle(e); return s.webkitTextFillColor || s.color; };
          if ([...el.querySelectorAll('*')].some((c) => [...c.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && fillOf(c) !== fillOf(el))) return 'mixed';
          const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'), rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
          let a = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) a *= parseFloat(getComputedStyle(e).opacity);
          let back = [255, 255, 255, 255]; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] >= 128) { back = c; break; } }
          const L = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
          const ratio = (ink) => { const k = (ink[3] / 255) * a, shows = [0, 1, 2].map((i) => ink[i] * k + back[i] * (1 - k)), l1 = L(shows), l2 = L(back); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
          // letters painted with a gradient show its stops: judged at the weakest, as the reading judges them
          let inks = [rgba(fillOf(el))];
          if (inks[0][3] === 0) for (let e = el, n = 0; e && n < 4; e = e.parentElement, n++) { const s2 = getComputedStyle(e); if (/text/.test(`${s2.backgroundClip} ${s2.webkitBackgroundClip}`) && /gradient\(/.test(s2.backgroundImage)) { inks = (s2.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(rgba).filter((c) => c[3] > 0); break; } }
          return Math.round(Math.min(...inks.map(ratio)) * 10) / 10;
        }, { x: clip.x + clip.width / 2, y: clip.y + clip.height / 2, text: p.text });
        let now = await look(); for (let k = 0, was; k < 8 && now !== was; k++) { was = now; await page.waitForTimeout(250); now = await look(); }
        if (now == null) { row.pixels.push({ kind: p.kind, skipped: 'not what is drawn at its middle', text: p.text }); continue; }
        if (now === 'mixed') { row.pixels.push({ kind: p.kind, skipped: 'words inside it inked unlike it', text: p.text }); continue; }
        p.said = now;
        // and once its picture holds still: two pictures a quarter second apart the same (two seconds at most)
        let shot = await page.screenshot({ clip });
        for (let k = 0; k < 8; k++) { await page.waitForTimeout(250); const again = await page.screenshot({ clip }); if (again.equals(shot)) break; shot = again; }
        const measured = pixelContrast(shot), saidFaint = p.said < p.need, agrees = saidFaint ? measured < p.need : measured >= p.need;
        row.pixels.push({ kind: p.kind, said: p.said, need: p.need, measured, agrees, text: p.text });
        // a disagreement is kept as a picture, a little wider than the piece, for an eye
        if (!agrees) await page.screenshot({ path: join(out, 'shots', `${new URL(address).host.split('.')[0]}${new URL(address).pathname.replace(/\W+/g, '-')}-px-${row.pixels.length}.png`), clip: { x: Math.max(0, clip.x - 40), y: Math.max(0, clip.y - 30), width: Math.min(1440 - Math.max(0, clip.x - 40), clip.width + 80), height: Math.min(900 - Math.max(0, clip.y - 30), clip.height + 60) } }).catch(() => {});
      }
      await page.evaluate(() => scrollTo(0, 0));

      // 10: the main action, cropped for an eye
      if (row.action?.box) { const b = row.action.box; await page.screenshot({ path: join(out, 'shots', `${new URL(address).host.split('.')[0]}${new URL(address).pathname.replace(/\W+/g, '-')}-action.png`), clip: { x: Math.max(0, b.x - 60), y: Math.max(0, b.y - 40), width: Math.min(1440 - Math.max(0, b.x - 60), b.w + 120), height: Math.min(900 - Math.max(0, b.y - 40), b.h + 80) } }).catch(() => {}); }

      // 8, 9: the live view: every mode on and off again puts the page back; T folds looks and touches only what it folds
      row.live = await page.evaluate(async () => {
        // Only the declarations the view can set on the page's own elements are compared: a text's typeface, size,
        // weight, colour, case, slant and letter spacing (the tidier sheet), and translate and transition (a fix played
        // as a move). A page animating itself (dots sliding, a glow redrawn, a fade on scroll) changes other things,
        // which are not the view's to put back.
        const OWN = ['font-family', 'font-size', 'font-weight', 'color', '-webkit-text-fill-color', 'text-transform', 'font-style', 'letter-spacing', 'translate', 'transition'];
        // (text inside an SVG drawing is never a piece the reader restyles, and a hero that animates its letters'
        // weight changes it by itself)
        const styles = () => new Map([...document.querySelectorAll('body *')].filter((e) => !e.closest('svg')).map((e) => [e, OWN.map((p) => e.style?.getPropertyValue(p) ?? '').join('|')]));
        // what the page changes by itself (an animation writing its own inline styles) is measured first, over the
        // same time a mode takes, and left out: only what the view changed and did not put back counts
        const wait0 = (ms) => new Promise((r) => setTimeout(r, ms)), noise = new Set();
        for (let k = 0; k < 4; k++) { const a = styles(); await wait0(1800); for (const [e, s] of a) if (OWN.map((p) => e.style?.getPropertyValue(p) ?? '').join('|') !== s) noise.add(e); }
        const now = (e) => OWN.map((p) => e.style?.getPropertyValue(p) ?? '').join('|');
        // The view writes a transition only with its own spring (a linear() curve) and puts the old one back; a change
        // to the transition alone that carries no such curve is the page retiming its own fades (seen on two pages)
        const own = (e, s) => { const was = s.split('|'), is = now(e).split('|'), k = OWN.indexOf('transition'); return was.some((v, j) => j !== k && v !== is[j]) || /linear\(/.test(is[k]); };
        const diffs = (a) => [...a].filter(([e, s]) => e.isConnected && !noise.has(e) && now(e) !== s && own(e, s)).map(([e, s]) => `${e.localName}.${String(e.className).slice(0, 24)} ${s.slice(0, 40)} → ${now(e).slice(0, 40)}`);
        const same = (a) => diffs(a).length;
        const host = () => document.querySelector('[data-plumber-shape]')?.shadowRoot, marks = () => host()?.querySelectorAll('.rl, .fold, .left, .off, .stop, .act').length ?? 0;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms)), key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
        const { shapeView } = await import('/__plumber__/shape/onpage.js'); const { survey } = await import('/__plumber__/shape/survey.js');
        const before = styles(); window.__v = await shapeView(window); await window.__v.open();
        const res = { modes: {}, noise: noise.size };
        // looks among the roles before the tidier sheet, and after it
        const looks = () => survey(window, location.host).roles.list.filter((r) => r.kind !== 'box' && r.kind !== 'picture').reduce((n, r) => n + r.looks.length, 0);
        for (const k of ['r', 't', 'c', 's', 'f']) {
          // (looks are counted right before T, so a page that moves between modes is compared with itself)
          const pre = styles(), justBefore = k === 't' ? looks() : 0; key(k); await wait(900);
          if (k === 't') { const changed = diffs(pre).length; res.tidy = { looksBefore: justBefore, looksAfter: looks(), changed, outlined: host()?.querySelectorAll('.fold').length ?? 0, ...(changed ? { what: diffs(pre).slice(0, 6) } : {}) }; }
          key(k); await wait(900);
          res.modes[k] = { restored: same(pre) === 0, marksLeft: marks(), ...(same(pre) ? { diffs: diffs(pre).slice(0, 3), scrolled: scrollY } : {}) };
        }
        window.__v.close(); await wait(300);
        res.closed = { restored: same(before) === 0, hostLeft: !!document.querySelector('[data-plumber-shape]') };
        return res;
      }).catch((e) => ({ error: String(e).slice(0, 200) }));
      // 12: G's layouts, each set on every copy as the view sets it: no part of a copy outside its copy, no two parts of
      // a copy over each other (unless the layout puts words over a picture), no new sideways scroll; and the page's
      // style attributes put back to the letter. Two components a page, from the copies drawn (alike.js).
      row.layouts = await page.evaluate(async () => {
        const L = await import('/__plumber__/shape/layouts.js'), A = await import('/__plumber__/shape/alike.js'), { survey } = await import('/__plumber__/shape/survey.js');
        const reading = survey(window, location.host, { live: true }), sys = L.systemOf(window, reading), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
        const wideBefore = document.documentElement.scrollWidth > innerWidth + 1, out = [], seen = new Set();
        for (const s of (A.drawnCopies(window) ?? []).filter((x) => x.els.length >= 3)) {
          if (out.length >= 2) break;
          let comp = null; try { comp = L.componentAt(window, s.els[0]); } catch { comp = null; }
          if (!comp?.copies?.length || seen.has(comp.root)) continue; seen.add(comp.root);
          const reach = [...new Set(comp.copies.flatMap((c) => [c.root, c.root.parentElement, ...c.root.querySelectorAll('*')]))].filter(Boolean);
          // (what the page itself rewrites with no one touching it, its own animation, is not ours to put back: two
          // frames of the page alone first, 2026-12-03)
          const before = reach.map((e) => e.getAttribute('style')), snap = L.snapshot(reach), res = { copies: comp.copies.length, picks: [] };
          await frame(); await frame(); const own = new Set(reach.filter((e, i) => e.getAttribute('style') !== before[i]));
          // each part past its copy's edge by how far, and each pair of parts over each other by how much, at rest: a
          // layout is held to what it adds, never to what the page draws already (a tag laid on its picture)
          const now = () => comp.copies.map((c) => {
            const cb = c.root.getBoundingClientRect(), boxes = (c.slots ?? []).map((el) => el.getBoundingClientRect());
            const past = boxes.map((b) => (b.width > 0 && b.height > 0 ? Math.max(0, cb.left - b.left) + Math.max(0, b.right - cb.right) + Math.max(0, cb.top - b.top) + Math.max(0, b.bottom - cb.bottom) : 0));
            const over = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j], w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); over.push(w > 2 && h > 2 && a.width > 0 && b.width > 0 ? w * h : 0); }
            return { past, over };
          });
          const rest = now();
          let got = null; try { got = L.threeLayouts(window, comp, sys, reading); } catch (e) { res.error = String(e).slice(0, 120); }
          // what the layouts set, by element: a property none of them set that changes after they are taken off is the
          // page's own script answering the resize (a scroll box that sets its max-height from its tiles, 2026-12-03)
          const ours = new Map();
          for (const p of got?.picks ?? []) {
            for (const [el, prop] of p.sets) (ours.get(el) ?? ours.set(el, new Set()).get(el)).add(prop);
            L.putBack(snap); for (const [el, prop, v] of p.sets) el.style.setProperty(prop, v); await frame();
            const bad = [], then = now();
            then.forEach((c, k) => {
              if (c.past.some((v, i) => v > (rest[k]?.past[i] ?? 0) + 2)) bad.push('a part outside its copy');
              if (!/over|background/i.test(p.key) && c.over.some((v, i) => v > (rest[k]?.over[i] ?? 0) * 1.1 + 4)) bad.push('two parts over each other');
            });
            res.picks.push({ key: p.key, words: String(p.words ?? '').slice(0, 60), bad: [...new Set(bad)], n: bad.length, sideways: !wideBefore && document.documentElement.scrollWidth > innerWidth + 1 });
          }
          L.putBack(snap); await frame(); const decl = (t) => new Map(String(t ?? '').split(';').map((d) => d.split(':')).filter((d) => d.length >= 2).map(([k, ...v]) => [k.trim(), v.join(':').trim()]));
          const differs = (e, was) => { const a = decl(was), b = decl(e.getAttribute('style')); return [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)); };
          const answered = reach.filter((e, i) => !own.has(e) && e.getAttribute('style') !== before[i] && differs(e, before[i]).every((k) => !ours.get(e)?.has(k)));
          res.restored = reach.every((e, i) => own.has(e) || answered.includes(e) || e.getAttribute('style') === before[i]); res.ownMotion = own.size; res.pageAnswered = answered.length; if (!res.restored) res.notBack = reach.map((e, i) => [e, before[i]]).filter(([e, was]) => !own.has(e) && !answered.includes(e) && e.getAttribute('style') !== was).slice(0, 4).map(([e, was]) => `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/)[0] ?? ''} ${JSON.stringify(was)} → ${JSON.stringify(e.getAttribute('style'))}`);
          out.push(res);
        }
        return out;
      }).catch((e) => ({ error: String(e).slice(0, 200) }));
      await page.close();
    } catch (e) { row.error = String(e?.message ?? e).slice(0, 300); }
    appendFileSync(join(out, 'results.jsonl'), JSON.stringify(row) + '\n');
    console.log(address, row.error ? `ERROR ${row.error.slice(0, 80)}` : `${row.seconds}s`);
  }
} finally { await browser.close(); }
