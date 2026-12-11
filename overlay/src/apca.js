/* APCA lightness contrast (a draft of WCAG 3, so treat it as guidance): Lc of words of colour `text` on `ground`, both
 * [r, g, b] in 0-255. Positive for dark words on a light ground, negative for light on dark. Kept in its own module so
 * Node can use the colour generator (ramp.js) without loading the overlay's page checks. */
export function apca(text, ground) {
  const y = ([r, g, b]) => { const l = (c) => Math.pow(c / 255, 2.4); const v = 0.2126729 * l(r) + 0.7151522 * l(g) + 0.072175 * l(b); return v < 0.022 ? v + Math.pow(0.022 - v, 1.414) : v; };
  const yt = y(text), yb = y(ground);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  if (yb > yt) { const c = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14; return c < 0.1 ? 0 : (c - 0.027) * 100; }
  const c = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14; return c > -0.1 ? 0 : (c + 0.027) * 100;
}
