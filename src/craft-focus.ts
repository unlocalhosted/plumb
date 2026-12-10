import type { Page } from './craft-page.js';
import { ask, sleep } from './craft-page.js';
import type { CraftRecord } from './craft-run.js';

/**
 * The keyboard walk (docs/research/focus-walk-batch.md): the page is walked with the Tab key, and each place that
 * takes focus is photographed focused and then unfocused. Identical pictures mean a keyboard user can't see where
 * they are (WCAG 2.4.7). The paint that changed says what drew the ring: the element, a pseudo-element, a sibling,
 * or an element around it, which is what the source alone can't see when that element is another component's.
 */
export const FOCUS_RULE = 'craft/focus-unseen';
const TABS = 30; // Tab presses per page
const SETTLE = 250; // a focus ring's transition, ms

interface Paint { node: string; key: string; changed: string[] }
interface Step { key: string; tag: string; name: string; clip: { x: number; y: number; width: number; height: number } | null; outlineNone: boolean }
export interface FocusPlace { file: string; line: number; column: number; tag: string; name: string;
  /** where the element is written, when that is another file than where it is used (a library's input) */
  written?: { file: string; line: number }; by: { tag: string; cls: string; file?: string; line?: number; component?: string; props: string[] } }
export interface FocusWalk { walked: number; seen: number; unseen: number; elsewhere: FocusPlace[] }

// read in the page: what the focused element and everything near it paint, as one string per node
const PAINT = `(() => {
  const props = ['outline-style', 'outline-width', 'outline-color', 'outline-offset', 'box-shadow', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-width', 'border-bottom-width', 'background-color', 'background-image', 'color', 'text-decoration-line', 'opacity', 'transform', 'scale', 'filter'];
  const key = (el) => { const out = []; for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) { let i = 1; for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.localName === n.localName) i++; out.unshift(n.localName + ':' + i); } return out.join('>'); };
  globalThis.__plumbFocusKey = key;
  globalThis.__plumbPaint = (el) => {
    const nodes = [['self', el, null], ['self::before', el, '::before'], ['self::after', el, '::after']];
    for (const s of [el.previousElementSibling, el.nextElementSibling]) if (s) nodes.push(['sibling', s, null]);
    let up = el.parentElement;
    for (let i = 1; up && up !== document.body && i <= 3; i++, up = up.parentElement) nodes.push(['around ' + i, up, null], ['around ' + i + '::before', up, '::before'], ['around ' + i + '::after', up, '::after']);
    return nodes.map(([node, n, pseudo]) => { const cs = getComputedStyle(n, pseudo); return { node, key: key(n), tag: n.localName, cls: (n.getAttribute('class') || '').split(/\\s+/).filter(Boolean).slice(0, 3).join(' '), paint: props.map((p) => cs.getPropertyValue(p)) }; });
  };
  globalThis.__plumbPaintProps = props;
})()`;

// a change that draws something: an outline's width or colour only when it has a style, a border's colour only where it
// has a width (outline-none still lets the browser change the outline's colour on focus, and nothing shows)
const drawn = (prop: string, paint: string[], props: string[]): boolean => {
  const of = (name: string) => paint[props.indexOf(name)] ?? '';
  if (/^outline-(width|color|offset)$/.test(prop)) return of('outline-style') !== 'none' && parseFloat(of('outline-width')) > 0;
  if (/^border-(top|right|bottom|left)-color$/.test(prop)) return parseFloat(of('border-top-width')) > 0 || parseFloat(of('border-bottom-width')) > 0;
  return true;
};

// what a ring is, in words, from the paint that changed
const ringWords = (props: string): string => {
  const parts = new Set(props.split('+').map(prop => prop.startsWith('outline') ? 'an outline' : prop === 'box-shadow' ? 'a ring drawn with a shadow' : prop.startsWith('border') ? 'a border' : prop.startsWith('background') ? 'a fill' : prop === 'color' ? 'a text colour' : prop === 'text-decoration-line' ? 'an underline' : 'a change of look'));
  return [...parts].join(' and ');
};

/** The walk over one page, already open and settled. Never throws: a walk that can't run says nothing. */
export async function walkFocus(page: Page): Promise<{ records: CraftRecord[]; walk: FocusWalk }> {
  const walk: FocusWalk = { walked: 0, seen: 0, unseen: 0, elsewhere: [] };
  const records: CraftRecord[] = [];
  await page.evaluate(PAINT);
  // the text caret blinks in a focused field: hidden for the walk, so it is never taken for a ring
  const caret = await page.addStyleTag({ content: '*, *::before, *::after { caret-color: transparent !important; }' }).catch(() => null);
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur?.(); window.scrollTo(0, 0); });
  const judged = new Set<string>(), keys = new Set<string>();
  const where = async (key: string) => ask<{ file: string; line: number; column: number; component: string | null } | null>(page, { op: 'where', key }).catch(() => null);
  // the rings the page does show, drawn by the element itself, by how often: the one to offer where none shows
  const rings = new Map<string, { count: number; file?: string; line?: number }>();
  const unseen: { step: Step; at: { file: string; line: number; column: number; component: string | null } }[] = [];
  try {
    for (let press = 0; press < TABS; press++) {
      await page.keyboard.press('Tab');
      const step = await page.evaluate((): Step | null => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body || el.closest('plumb-overlay') || el.localName === 'iframe') return null;
        // the picture covers the element and the three around it, where a field or a card draws the ring for it
        const boxes = [el.getBoundingClientRect()];
        let up = el.parentElement;
        for (let i = 0; up && up !== document.body && i < 3; i++, up = up.parentElement) { const b = up.getBoundingClientRect(); if (b.width * b.height < innerWidth * innerHeight / 2) boxes.push(b); }
        const pad = 10, x = Math.max(0, Math.min(...boxes.map(b => b.x)) - pad), y = Math.max(0, Math.min(...boxes.map(b => b.y)) - pad);
        const width = Math.min(innerWidth, Math.max(...boxes.map(b => b.right)) + pad) - x, height = Math.min(innerHeight, Math.max(...boxes.map(b => b.bottom)) + pad) - y;
        const name = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        return { key: (globalThis as unknown as { __plumbFocusKey: (e: Element) => string }).__plumbFocusKey(el), tag: el.localName, name,
          clip: width >= 2 && height >= 2 ? { x, y, width, height } : null, outlineNone: getComputedStyle(el).outlineStyle === 'none' };
      }).catch(() => null);
      if (!step || keys.has(step.key)) break; // focus left the page, or came round again
      keys.add(step.key);
      if (!step.clip) continue;
      const at = await where(step.key);
      const place = at?.file ? `${at.file}:${at.line}:${at.column}` : step.key;
      if (judged.has(place)) continue; // rows of one list share their place: judged once
      judged.add(place);
      await sleep(SETTLE);
      const focused = await page.screenshot({ clip: step.clip }).catch(() => null);
      const paintOn = await page.evaluate(() => (globalThis as unknown as { __plumbPaint: (e: Element) => unknown }).__plumbPaint(document.activeElement!)) as { node: string; key: string; tag: string; cls: string; paint: string[] }[];
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
      await sleep(SETTLE);
      const rest = await page.screenshot({ clip: step.clip }).catch(() => null);
      const paintOff = await page.evaluate((key) => {
        const g = globalThis as unknown as { __plumbPaint: (e: Element) => unknown };
        let n: Element | null = document.body;
        for (const part of key.split('>')) { const [tag, i] = part.split(':'); let seen = 0, hit: Element | null = null; for (const c of Array.from(n!.children) as Element[]) if (c.localName === tag && ++seen === Number(i)) { hit = c; break; } n = hit; if (!n) break; }
        return n ? g.__plumbPaint(n) : null;
      }, step.key) as typeof paintOn | null;
      // focus goes back where it was, so the next Tab moves on from here
      await page.evaluate((key) => {
        let n: Element | null = document.body;
        for (const part of key.split('>')) { const [tag, i] = part.split(':'); let seen = 0, hit: Element | null = null; for (const c of Array.from(n!.children) as Element[]) if (c.localName === tag && ++seen === Number(i)) { hit = c; break; } n = hit; if (!n) break; }
        (n as HTMLElement | null)?.focus?.({ preventScroll: true });
      }, step.key);
      if (!focused || !rest || !at?.file) continue;
      walk.walked++;
      const props = await page.evaluate(() => (globalThis as unknown as { __plumbPaintProps: string[] }).__plumbPaintProps);
      const changes: (Paint & { tag: string; cls: string })[] = paintOff ? paintOn.map((on, i) => ({ node: on.node, key: on.key, tag: on.tag, cls: on.cls,
        changed: props.filter((prop, p) => on.paint[p] !== paintOff[i]?.paint[p] && drawn(prop, on.paint, props)) })).filter(change => change.changed.length) : [];
      if (focused.equals(rest)) { walk.unseen++; unseen.push({ step, at }); continue; }
      walk.seen++;
      const own = changes.find(change => change.node.startsWith('self'));
      if (own) {
        const ring = own.changed.filter(prop => /^(outline|box-shadow|border)/.test(prop)).join('+') || own.changed.join('+');
        const kept = rings.get(ring) ?? { count: 0, file: at.file, line: at.line };
        kept.count++; rings.set(ring, kept);
        continue;
      }
      // drawn by something else: the element around it, a sibling, or their pseudo-elements
      const by = changes.find(change => change.node.startsWith('around')) ?? changes.find(change => change.node === 'sibling');
      if (by && step.outlineNone) {
        const site = await where(by.key);
        const chain = await ask<{ file: string; line: number }[]>(page, { op: 'chain', key: step.key }).catch(() => []);
        const written = chain.find(link => link.file !== at.file);
        walk.elsewhere.push({ file: at.file, line: at.line, column: at.column, tag: step.tag, name: step.name, ...(written ? { written: { file: written.file, line: written.line } } : {}),
          by: { tag: by.tag, cls: by.cls, ...(site?.file ? { file: site.file, line: site.line } : {}), ...(site?.component ?? at.component ? { component: (site?.component ?? at.component)! } : {}), props: by.changed } });
      }
    }
  } finally {
    await caret?.evaluate((node: Element) => node.remove()).catch(() => {});
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.()).catch(() => {});
  }
  const [common] = [...rings].sort((a, b) => b[1].count - a[1].count);
  for (const { step, at } of unseen) {
    const words = await ask<{ title?: string; because?: string; laws?: CraftRecord['laws'] }>(page, { op: 'say', rule: FOCUS_RULE, n: { tag: step.tag, name: step.name } }).catch(() => ({} as { title?: string; because?: string; laws?: CraftRecord['laws'] }));
    const action = common
      ? `Give it the focus ring your other controls show (${ringWords(common[0])}, seen on ${common[1].count} of them, as at ${common[1].file}:${common[1].line}), on :focus-visible.`
      : 'Draw a ring on :focus-visible: an outline about 2px wide, set off from the edge, in a colour that stands out from what is around it.';
    records.push({
      rule: FOCUS_RULE, title: words.title ?? 'Focus doesn’t show', because: words.because ?? '', action, laws: words.laws ?? [], text: step.name || step.tag, value: null, confidence: null,
      evidence: { walked: walk.walked, ...(common ? { ring: common[0], ringCount: common[1].count, ringAt: `${common[1].file}:${common[1].line}` } : {}) },
      suggest: { kind: 'advice', text: action, why: 'Which ring is the project’s own is a design decision: plumber names the one the page already uses.' }, path: step.key, by: 'rule', soft: false,
      file: at.file, line: at.line, column: at.column, component: at.component, tag: step.tag, count: 1,
    });
  }
  return { records, walk };
}
