// Whether an element is part of a preview of a screen rather than the screen itself (craft.js, craft-rows.js, craft-run.js).

// A preview of a screen, not the screen: drawn smaller than it is laid out (a transform, scale or zoom under 0.9 on the
// way up) and not usable: inert, hidden from assistive tech, deaf to the pointer, or covered by a link or button
// outside it (a gallery card's link laid over a thumbnail of a whole page). Its tap targets, field sizes and spacing
// are the screen's, shown small: they aren't held to the page's rules (MetalUI's blocks gallery, 0.12.0-rc.6 review).
// A live element that happens to be scaled down (a control at rest at 95%) is still judged: it is usable.
// read once per pass: what covers what changes as the page scrolls and changes
let PREVIEW = new WeakMap();
export const previewsAgain = () => { PREVIEW = new WeakMap(); };
export function preview(el) {
  if (!el?.isConnected || el === document.body || el === document.documentElement) return false;
  if (PREVIEW.has(el)) return PREVIEW.get(el);
  // each node is asked once a pass: its own answer, else its parent's (kept too), so a page costs one look per element
  // (walking every ancestor of every element made the main read 45% slower and cut it off at its time limit)
  let found = el.hasAttribute('inert');
  if (!found) {
    const s = getComputedStyle(el);
    const m = s.transform && s.transform !== 'none' ? new DOMMatrixReadOnly(s.transform) : null;
    const shrink = Math.min(m ? Math.hypot(m.a, m.b) : 1, m ? Math.hypot(m.c, m.d) : 1, parseFloat(s.scale) || 1, parseFloat(s.zoom) || 1);
    // a screen shown small is a box laid out at screen size; a badge or icon at 75% inside a button is the button's
    const big = shrink < 0.9 && (el.offsetWidth >= 120 && el.offsetHeight >= 60 || el.querySelectorAll('*').length >= 4);
    found = (big && unusable(el)) || preview(el.parentElement);
  }
  PREVIEW.set(el, found);
  return found;
}
function unusable(p) {
  if (p.closest('[inert], [aria-hidden="true"]')) return true;
  // inside a link or button: the whole thumbnail is one way in, its own controls aren't
  if (p.parentElement?.closest('a[href], button')) return true;
  if (getComputedStyle(p).pointerEvents === 'none') return true;
  const r = p.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
    // off screen: elementFromPoint can't see it. A link or button laid over it from the card around it says the same:
    // one that isn't inside it and holds its middle, up to four levels out
    for (let a = p.parentElement, up = 0; a && a !== document.body && up < 4; a = a.parentElement, up++) {
      for (const s of a.querySelectorAll(':scope > a[href], :scope > button, :scope > * > a[href]')) {
        if (p.contains(s)) continue;
        const o = s.getBoundingClientRect();
        if (o.left <= x && o.right >= x && o.top <= y && o.bottom >= y) return true;
      }
    }
    return false;
  }
  const top = document.elementFromPoint(x, y);
  return !!top && !p.contains(top) && !!top.closest('a[href], button') && !p.closest('plumb-overlay');
}
