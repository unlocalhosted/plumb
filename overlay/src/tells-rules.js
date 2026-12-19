/* ─────────────────────────────────────────────────────────
 * TELLS RULES · React Plumber overlay
 *
 * The tells pack's rules (pack-tells.js says what the pack is and where each rule comes from): the marks of a
 * generated screen, read off the drawn page. The same rule object craft uses: it reads, never writes, and says
 * nothing when its evidence is ambiguous. What a rule cannot know from the page (whether a badge or a dot is bound to
 * real state, whether numbered cards have a real order) makes it advisory, never silent about the doubt.
 * ───────────────────────────────────────────────────────── */
import { say } from './words.js';
import { trimmed, hiddenFromAT, drawn } from './a11y-rules.js';
import { rgb, inkCss } from './craft-read.js';
import { TELLS, hasSpecific } from './pack-tells.js';

const found = (rule, el, n, { value = el.localName, confidence = 0.8, advice }) => [{
  ...say(rule.id, n), key: rule.id, text: el.localName, props: [], value, n: 0,
  evidence: n, confidence, guide: TELLS.guides[rule.id.split('/')[1]], suggest: { kind: 'advice', text: advice },
}];
const rule = (short, owns, on, check) => ({ id: `tells/${short}`, family: 'craft', owns: [owns], once: 'ancestor', reads: ['rect', 'style'], ...(on ? { on } : {}),
  check({ el, facts }) { return on && !el.matches(on) ? [] : check.call(this, el, facts) ?? []; } });

const shown = (el, facts) => drawn(el, facts) && !hiddenFromAT(el);
// the words an element holds itself, not those of what is inside it
const ownText = (el) => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue; return trimmed(t); };
const wordsIn = (t) => t.split(' ').filter((w) => /\p{L}{2}/u.test(w)).length;
const px = (v) => parseFloat(v) || 0;
const quote = (t, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const CODE = 'pre, code, kbd, samp, textarea, input, [contenteditable="true"], svg';
const CONTROL = 'button, a, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], select, option, label, summary';
const TEXT = 'p,div,span,li,td,dd,dt,blockquote,label,a,button,h1,h2,h3,h4,h5,h6,small,strong,em,figcaption,caption,legend,summary';
const HEADING = 'h1,h2,h3,h4';

// sRGB → OKLab (Björn Ottosson), for chroma and hue
function lab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}
// a colour's chroma and hue in OKLCH, or null when it cannot be read or is see-through
function lch(s, minAlpha = 0.15) {
  const c = rgb(s);
  if (!c || (c[3] ?? 1) < minAlpha) return null;
  const [L, A, B] = lab(c);
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
// the colours named in a computed background-image or shadow, in order
const coloursIn = (s) => String(s).match(/(?:rgba?|oklch|oklab|color)\([^()]*\)/g) ?? [];

// What reads as the heading of el's part: the next element in reading order, if it is a heading or opens with one.
// Walks out of a wrapper el is the last thing in (a pill around the label), at most two levels.
function headingAfter(el, facts) {
  for (let n = el, up = 0; n && up < 3; n = n.parentElement, up++) {
    let next = n.nextElementSibling;
    while (next && !drawn(next, facts)) next = next.nextElementSibling;
    if (!next) continue;
    const h = next.matches(HEADING) ? next : next.firstElementChild?.matches(HEADING) ? next.firstElementChild : null;
    return h;
  }
  return null;
}

// ── words ───────────────────────────────────────────────────
// U1: small capitals, spaced out, right above a bigger heading; or a small coloured label over one twice its size. A table header, a key cap and a control are not it.
export const eyebrow = rule('eyebrow', 'case', 'p,div,span,small,strong,em,h5,h6,dt,a', function (el, facts) {
  const s = facts.style(el);
  const text = trimmed(el.textContent);
  if (!text || wordsIn(text) > 8 || text.length > 64) return;
  // impeccable's hero eyebrow chip: a small pill over the page's headline ("New: v2 is here →"), a link chip too
  const rr = facts.rect(el);
  const chip = rr.height > 0 && rr.height <= 40 && px(s.borderTopLeftRadius) >= rr.height / 2 - 1 && ((rgb(s.backgroundColor)?.[3] ?? 0) > 0.05 || ringed(s) || edgeOf(s, 'Top') > 0);
  if (el.closest(`th, ${CODE}, nav, [role="navigation"], table, thead`) || (el.closest(CONTROL) && !chip)) return;
  if (!chip && (wordsIn(text) > 6 || text.length > 48)) return;
  // an identifier people cite (STD-MOT-001, RFC 9110, ISO 8601) names the thing; it does not repeat the heading
  if (/^[A-Z]{2,}[-_ ]?(?:[A-Z]+[-_ ]?)*\d[\w.-]*$/.test(text)) return;
  const size = px(s.fontSize), tracking = s.letterSpacing === 'normal' ? 0 : px(s.letterSpacing);
  // two kinds: small capitals spaced out, or (the owner's list, 2026-11-20) a small label in a colour, or in a coloured
  // pill, over a heading at least twice its size
  // capitals by text-transform, by small caps, or typed in capitals (impeccable's kicker-above-heading)
  const capital = s.textTransform === 'uppercase' || /small-caps/.test(s.fontVariantCaps || s.fontVariant || '') || (/\p{Lu}{3}/u.test(text) && text === text.toUpperCase());
  const caps = capital && tracking >= size * 0.04;
  const tinted = !caps && ((lch(inkCss(el, s) ?? 'transparent')?.C ?? 0) >= 0.06 || (lch(s.backgroundColor)?.C ?? 0) >= 0.04 || (lch(facts.style(el.parentElement ?? el).backgroundColor)?.C ?? 0) >= 0.04 && trimmed(el.parentElement?.textContent ?? '') === text);
  if (!caps && !tinted && !chip) return;
  // the label is the innermost element that holds the words: a pill around it is the same label (a chip is the pill)
  if (!chip && [...el.children].some((k) => trimmed(k.textContent) === text)) return;
  if (chip && el.parentElement && trimmed(el.parentElement.textContent) === text && px(facts.style(el.parentElement).borderTopLeftRadius) >= facts.rect(el.parentElement).height / 2 - 1) return;
  if (!shown(el, facts)) return;
  const h = headingAfter(el, facts);
  if (!h || px(facts.style(h).fontSize) < size * (caps ? 1.4 : 2) || !shown(h, facts)) return;
  if (chip && !caps && !tinted && !h.matches('h1')) return;
  return found(this, el, { text: quote(text) }, { value: quote(text), confidence: 0.85, advice: 'Delete the label. If the heading needs it to make sense, rewrite the heading.' });
});

// U2: "01", "02.", "03 //" standing alone as an element's words, or "//" used as an ornament. A real sequence (an
// ordered list, steps marked as steps) is left alone; a sequence the page does not mark gets an advisory.
const PADDED = /^0[1-9](?:\s*(?:\.|\/\/|—|–|-|\/))?$|^0[1-9]\s*\/\/\s*\S/;
export const numbering = rule('numbering', 'text', TEXT, function (el, facts) {
  const text = ownText(el);
  if (!text || !PADDED.test(text) || el.closest(`ol, ${CODE}, time, table, [aria-current="step"], [role="progressbar"]`)) return;
  if (el.closest('[aria-label], [aria-labelledby]')?.matches('[aria-label*="step" i], [aria-label*="progress" i]')) return;
  if (!shown(el, facts)) return;
  return found(this, el, { text }, { value: text, confidence: 0.8, advice: 'Delete the number, unless people really follow these in order. Then use a numbered list.' });
});

// U6: three or more facts joined by dots or bars in one line. Links joined that way (a footer, a breadcrumb) are a
// row of links, not a status.
const SEPARATORS = /\s[·•|]\s|·|•/g;
export const statusChain = rule('status-chain', 'text', 'p,div,span,small,li,dd,figcaption', function (el, facts) {
  const text = trimmed(el.textContent);
  if (text.length > 160 || el.closest(`nav, footer, [aria-label*="breadcrumb" i], ${CODE}, ${CONTROL}, table, [role="tablist"]`)) return;
  const count = (text.match(SEPARATORS) ?? []).length;
  if (count < 2 || el.querySelectorAll('a').length >= 2) return;
  // a row of cells (a grid row, a table-like list) holds its separators in different cells: no one line reads as a chain
  if (/grid/.test(facts.style(el).display) && [...el.children].filter((k) => trimmed(k.textContent)).length >= 2) return;
  // one kind of value in a sequence (32 · 36 · 40, sizes or steps) is a list, not facts about different things
  if (text.split(SEPARATORS).every((p) => /^\s*[-+−]?\d[\d.,]*\s*(?:px|rem|em|ms|s|f|%)?\s*$/.test(p))) return;
  // said once, on the innermost element that holds the whole chain
  if ([...el.children].some((k) => (trimmed(k.textContent).match(SEPARATORS) ?? []).length >= count)) return;
  if (facts.rect(el).height > px(facts.style(el).lineHeight === 'normal' ? px(facts.style(el).fontSize) * 1.4 : facts.style(el).lineHeight) * 2.2 || !shown(el, facts)) return;
  return found(this, el, { count: count + 1, text: quote(text, 48) }, { value: quote(text, 60), confidence: 0.8, advice: 'Keep the one people need here. Drop the rest, or move each one to where it matters.' });
});

// U9: a flavour word set as a badge: a small rounded fill or outline holding only that word, outside a control.
const BADGE_WORD = /^(?:new|live|beta|ai|pro|hot|popular|most popular|coming soon|featured|trending|ai-powered|powered by ai|✨\s*new|🔥\s*popular|🔥\s*hot)$/i;
export const flavourBadge = rule('flavour-badge', 'badge', 'span,div,small,sup,mark,p,strong,b', function (el, facts) {
  const text = trimmed(el.textContent);
  // a heading that is only the word is a title, not a badge; a pill inside a heading is a badge
  if (!BADGE_WORD.test(text) || el.matches('h1,h2,h3,h4,h5,h6') || el.closest(`${CONTROL}, ${CODE}, th, [role="status"]`)) return;
  // the badge is the box that draws the shape: this element or the one that holds only it
  const box = [el, el.parentElement].find((b) => b && trimmed(b.textContent) === text && badgeShaped(b, facts));
  if (!box || box !== el || !shown(el, facts)) return;
  return found(this, el, { text }, { value: text, confidence: 0.8, advice: 'Delete the badge, unless the app knows this is true for this item. Then show it only when it is.' });
});
function badgeShaped(el, facts) {
  const s = facts.style(el), r = facts.rect(el);
  if (r.height < 12 || r.height > 32 || r.width > 160) return false;
  const filled = (rgb(s.backgroundColor)?.[3] ?? 0) > 0.05 || px(s.borderTopWidth) > 0 || s.backgroundImage !== 'none';
  return filled && px(s.borderTopLeftRadius) >= Math.min(r.height / 4, 4);
}

// U10: a small round fill next to words: a "live" dot. One with a name (aria-label, title, a role) says what it
// shows to a screen reader and is taken as bound to something; one sitting on an avatar's corner is a presence dot.
// A small round fill with nothing in it, beside words: what it looks like, or null.
function dotOf(el, facts) {
  if (el.childElementCount || trimmed(el.textContent) || el.hasAttribute('aria-label') || el.hasAttribute('title') || el.matches('[role]')) return null;
  // its laid-out size, not its drawn one: a ping scales the dot to twice its size mid-beat
  const r = { width: el.offsetWidth ?? facts.rect(el).width, height: el.offsetHeight ?? facts.rect(el).height };
  if (r.width < 4 || r.width > 12 || Math.abs(r.width - r.height) > 1) return null;
  const s = facts.style(el);
  if (px(s.borderTopLeftRadius) < r.width / 2 - 0.5 || /absolute|fixed/.test(s.position)) return null;
  const fill = lch(s.backgroundColor, 0.3);
  if (!fill || el.closest(`${CONTROL}, [aria-busy="true"], [class*="skeleton" i], ${CODE}`)) return null;
  // beside words: the parent holds words other than the dot
  if (!trimmed(el.parentElement?.textContent ?? '') || !shown(el, facts)) return null;
  const moving = s.animationName !== 'none' && px(s.animationDuration) > 0;
  if (!moving && fill.C < 0.06) return null; // a grey dot is a separator, not a status
  return { moving, animation: s.animationName };
}
// U10: a small round fill next to words: a "live" dot. One with a name (aria-label, title, a role) says what it shows
// to a screen reader and is taken as bound to something; one on an avatar's corner is a presence dot. A pulsing dot
// is never judged itself (the engine leaves whatever loops alone, craft.js), so it is said on what holds it.
const DOT_ADVICE = 'Delete the dot, unless a real status drives it. Then give it a name, like aria-label="Connected".';
export const statusDot = rule('status-dot', 'dot', 'span,div,i,b,small,p,li,a,header,article,section,strong', function (el, facts) {
  const self = el.matches('span,div,i,b,small') ? dotOf(el, facts) : null;
  if (self && !self.moving) return found(this, el, { moving: false }, { value: 'dot', confidence: 0.8, advice: DOT_ADVICE });
  for (const kid of el.children) {
    const dot = dotOf(kid, facts);
    if (dot?.moving) return found(this, el, { moving: true }, { value: `animation: ${dot.animation}`, confidence: 0.85, advice: DOT_ADVICE });
  }
});

// U11: a pictograph in a heading, a control, a label or a list item. Ticks, crosses and the trade marks are values,
// not decoration.
const EMOJI = /(?![©®™✓-✘←-⇿■-◿•])\p{Extended_Pictographic}/u;
export const emoji = rule('emoji', 'text', 'h1,h2,h3,h4,h5,h6,button,a,label,li,dt,th,summary,legend,[role="button"],[role="tab"],[role="menuitem"]', function (el, facts) {
  const text = el.textContent;
  const m = text.match(EMOJI);
  if (!m || el.closest(CODE) || !trimmed(text.replace(new RegExp(EMOJI.source, 'gu'), ''))) return; // an emoji alone is the control's face
  // said once, on the innermost heading, control or item that holds it
  if (el.querySelector('h1,h2,h3,h4,h5,h6,button,a,label,li,dt,th,summary,legend,[role="button"],[role="tab"],[role="menuitem"]')?.textContent.match(EMOJI)) return;
  if (!shown(el, facts)) return;
  return found(this, el, { emoji: m[0] }, { value: m[0], confidence: 0.8, advice: 'Delete the emoji. Keep an icon only where it is the control itself.' });
});

// U11: an icon in a tinted, rounded square, sitting above or beside the words of an item. An icon button, an avatar
// (a photo or initials) and a tile that holds words are not it.
export const iconTile = rule('icon-tile', 'icon', 'div,span', function (el, facts) {
  if (trimmed(el.textContent) || el.childElementCount !== 1 || (el.closest(CONTROL) && !trimmed(el.closest(CONTROL).textContent))) return;
  const icon = el.firstElementChild;
  if (!icon.matches('svg, i, img[src$=".svg"]')) return;
  const r = facts.rect(el), ir = facts.rect(icon);
  if (r.width < 28 || r.width > 64 || Math.abs(r.width - r.height) > 2 || ir.width > r.width * 0.75) return;
  const s = facts.style(el), fill = lch(s.backgroundColor) ?? lch(coloursIn(s.backgroundImage)[0] ?? '');
  if (!fill || fill.C < 0.015 || px(s.borderTopLeftRadius) < 6) return; // a pastel tint (sky-100 is 0.026) counts; a grey one has almost none
  // beside words: the tile's parent holds words, so it decorates an item rather than standing as a picture
  if (!trimmed(el.parentElement?.textContent ?? '') || !shown(el, facts)) return;
  return found(this, el, {}, { value: 'tinted tile', confidence: 0.8, advice: 'Delete the tile and its icon. If the icon says something the name does not, keep it plain beside the name.' });
});

// U12: a title that says what kind of chart it is
const CHART_TYPE = /\b(bar|line|pie|area|scatter|donut|column) (chart|graph|plot) (?:of|showing|for)\b/i;
export const chartTypeTitle = rule('chart-type-title', 'text', 'h1,h2,h3,h4,h5,h6,figcaption,caption,p,div,span,text,title', function (el, facts) {
  const m = ownText(el).match(CHART_TYPE);
  if (!m || el.closest(CODE.replace(', svg', '')) || !shown(el, facts)) return;
  return found(this, el, { kind: `${m[1].toLowerCase()} ${m[2].toLowerCase()}` }, { value: quote(ownText(el)), confidence: 0.85, advice: 'Name what it measures, like "Monthly revenue".' });
});

// U13: words that tell people how to read a chart or a table
const READING = /\beach (?:bar|point|dot|line|slice|column|row|square|cell) (?:represents|shows|is)\b|\bhover (?:over (?:a|any|each|the)|for (?:more )?details|to see)\b/i;
export const readingInstructions = rule('reading-instructions', 'text', TEXT, function (el, facts) {
  const m = ownText(el).match(READING);
  if (!m || el.closest(`${CODE}, [role="tooltip"]`) || !shown(el, facts)) return;
  return found(this, el, { phrase: m[0] }, { value: quote(ownText(el)), confidence: 0.85, advice: 'Delete it.' });
});

// U4, the part a phrase settles: words that say what the screen visibly does
const NARRATING = /\b(?:click (?:the|on the) (?:button|link) (?:below|above)|(?:use|fill (?:in|out)) the form below|th(?:is|e) (?:chart|graph|table|section|page|panel|card|list|dashboard) (?:below |above )?(?:shows|displays|lists|contains|presents|gives you)|below (?:you(?:'|’)ll|you will) find|here(?:'|’)s (?:a|an) (?:overview|summary|quick look))\b/i;
export const narrating = rule('narrating', 'sentence', TEXT, function (el, facts) {
  const m = ownText(el).match(NARRATING);
  if (!m || el.closest(`${CODE}, [role="alert"], [role="alertdialog"]`) || !shown(el, facts)) return;
  return found(this, el, { phrase: m[0] }, { value: quote(ownText(el)), confidence: 0.8, advice: 'Delete it. Keep words that say what to do or what happened.' });
});

// U3: the line right under a heading. Whether it says anything the heading does not is a question of meaning, so
// the page finds the pair and asks the dev server, which asks a model (facts.meaning, src/meaning.ts); with no model
// it says nothing. A line with a number, a date, a price or a code in it adds a fact and is not asked about.
export const subtitleEcho = rule('subtitle-echo', 'subtitle', 'h1,h2,h3,h4', function (el, facts) {
  const heading = trimmed(el.textContent);
  if (!heading || heading.length > 80 || el.closest(`${CODE}, ${CONTROL}, nav, table`)) return;
  let next = el.nextElementSibling;
  while (next && !drawn(next, facts)) next = next.nextElementSibling;
  if (!next || !next.matches('p, div, span, small') || next.querySelector('a, button, input, select, textarea, h1, h2, h3, h4, h5, h6, img, svg')) return;
  const line = trimmed(next.textContent);
  if (!line || wordsIn(line) < 3 || wordsIn(line) > 25 || px(facts.style(next).fontSize) > px(facts.style(el).fontSize)) return;
  if (hasSpecific(line) || !shown(el, facts) || !shown(next, facts)) return;
  const answer = facts.meaning(heading, line);
  if (!answer?.said) return;
  const out = found(this, next, { heading: quote(heading, 30), model: answer.model, similarity: answer.similarity, stock: answer.stock }, { value: quote(line, 60), confidence: 0.8, advice: 'Delete the line, or replace it with a fact the heading does not give.' });
  // named by its words, not its tag: rows drawn from one line of a list are told apart, so each pair is asked on its
  // own (the read keeps one finding per rule, text and place, craft-run.js)
  out[0].text = quote(line, 60);
  return out;
});

// pstack unslop 13: an em dash in the page's own words. A lone dash standing for an empty value is a table's way of
// saying "none".
export const emDash = rule('em-dash', 'punctuation', TEXT, function (el, facts) {
  const text = ownText(el);
  if (!text.includes('—') || /^[—\s]+$/.test(text) || el.closest(`${CODE}, blockquote, q, cite`)) return;
  const count = (text.match(/—/g) ?? []).length;
  if (!shown(el, facts)) return;
  return found(this, el, { count }, { value: quote(text), confidence: 0.8, advice: 'End the sentence there, or use a comma.' });
});

// pstack unslop 7 and 31: the stock words of generated product copy
const STOCK = /\b(seamless(?:ly)?|effortless(?:ly)?|supercharge[sd]?|empower(?:s|ing)?|elevate[sd]?|unlock(?:s|ing)?|delve|leverag(?:e|es|ing)|utiliz(?:e|es|ing)|next-generation|reimagined|cutting-edge|game-chang(?:er|ing)|revolutioni[sz](?:e|es|ing)|unleash(?:es|ing)?|streamline[sd]?|harness(?:es|ing)?|robust|pivotal|vibrant|testament|transformative|world-class|enterprise-grade|production-ready|frictionless|best-in-class|state-of-the-art|mission-critical|blazing(?:ly)?[- ]fast|turnkey)\b/i;
export const stockWords = rule('stock-words', 'wording', TEXT, function (el, facts) {
  const m = ownText(el).match(STOCK);
  if (!m || el.closest(CODE) || !shown(el, facts)) return;
  return found(this, el, { word: m[1].toLowerCase() }, { value: quote(ownText(el)), confidence: 0.8, advice: 'Say what it does in plain words, or cut the word.' });
});

// ── surface ─────────────────────────────────────────────────
// U17: a gradient whose colours are of different hues (a tone shift inside one hue is fine), on a surface or as the
// fill of words
export const hueGradient = rule('hue-gradient', 'background', null, function (el, facts) {
  const s = facts.style(el);
  if (!/gradient\(/.test(s.backgroundImage)) return;
  const stops = coloursIn(s.backgroundImage).map((c) => lch(c)).filter((c) => c && c.C >= 0.05);
  let widest = 0;
  for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) widest = Math.max(widest, hueGap(stops[i].h, stops[j].h));
  const text = /text/.test(s.backgroundClip || s.webkitBackgroundClip || '') || /text/.test(s.getPropertyValue('-webkit-background-clip'));
  // words filled with any gradient whose colours can be told apart, a white or grey fade too (impeccable's gradient-text);
  // a surface only when it fades across hues
  const all = coloursIn(s.backgroundImage).map((c) => lch(c, 0) && { ...lch(c, 0), alpha: rgb(c)[3] ?? 1 }).filter(Boolean);
  const apart = all.some((a, i) => all.slice(i + 1).some((b) => Math.abs(a.L - b.L) > 0.08 || Math.abs((a.alpha ?? 1) - (b.alpha ?? 1)) > 0.2 || (Math.min(a.C, b.C) >= 0.05 && hueGap(a.h, b.h) >= 20)));
  if (text ? !apart : widest < 40) return;
  const r = facts.rect(el);
  // a sliver or a bar (a progress bar, a temperature range, a swatch): a gradient there carries a value
  const short = Math.min(r.width, r.height), long = Math.max(r.width, r.height);
  if (!text && (r.width * r.height < 400 || short < 12 || (short < 32 && long >= short * 6))) return;
  if (el.closest('canvas, [role="img"], picture') || !shown(el, facts)) return;
  return found(this, el, { text }, { value: 'background-image', confidence: 0.8, advice: text ? 'Fill the words with one solid colour.' : 'Use one solid colour, or a gradient within one hue.' });
});

// U17: a shadow with no offset, a wide blur and a coloured fill: a glow
// the opaque colour behind an element (its own fill first), or null where a picture or gradient is behind it
const groundBehind = (el, facts, self = true) => {
  for (let n = self ? el : el.parentElement; n; n = n.parentElement) {
    const s = facts.style(n);
    if (s.backgroundImage && s.backgroundImage !== 'none') return null;
    if ((rgb(s.backgroundColor)?.[3] ?? 0) >= 0.9) return s.backgroundColor;
  }
  return facts.style(document.documentElement).backgroundColor && (rgb(facts.style(document.documentElement).backgroundColor)?.[3] ?? 0) >= 0.9 ? facts.style(document.documentElement).backgroundColor : 'rgb(255, 255, 255)';
};
const GLOW_ADVICE = { box: 'Use a soft neutral shadow, like 0 1px 2px rgb(0 0 0 / 0.05), or a hairline border.', text: 'Delete the text shadow. Weight and size make words stand out without a halo.', drop: 'Delete the drop shadow, or make it a soft neutral one.' };
export const glow = rule('glow', 'shadow', null, function (el, facts) {
  const s = facts.style(el);
  // each shadow: its colour, then its lengths. A box shadow, a text shadow, and filter: drop-shadow() (impeccable's dark-glow)
  const sources = [['box', s.boxShadow], ['text', ownText(el) ? s.textShadow : 'none'], ['drop', (String(s.filter).match(/drop-shadow\([^()]*(?:\([^()]*\)[^()]*)*\)/g) ?? []).map((d) => d.slice(12, -1)).join(', ')]];
  let dark;
  for (const [kind, list] of sources) {
    if (!list || list === 'none') continue;
    for (const part of list.split(/,(?![^()]*\))/)) {
      if (/inset/.test(part)) continue;
      const colour = coloursIn(part)[0], c = colour && lch(colour, 0.2);
      const lengths = part.replace(colour ?? '', '').match(/-?[\d.]+px/g)?.map(px) ?? [];
      const [x = 0, y = 0, blur = 0] = lengths;
      if (!c || c.C < 0.08 || blur < (kind === 'box' ? 10 : 6)) continue;
      // an offset shadow in a vivid colour reads as a glow only on a dark ground (shadow-lg shadow-purple-500/50)
      const still = Math.abs(x) <= 1 && Math.abs(y) <= 2;
      if (!still) { dark ??= (lch(groundBehind(el, facts, false) ?? 'rgb(255,255,255)', 0)?.L ?? 1) < 0.3; if (!dark || c.C < 0.1 || (rgb(colour)[3] ?? 1) < 0.25) continue; }
      if (el.closest(CODE) || !shown(el, facts)) return;
      // a focus ring is a glow on purpose, and only while focused
      if (el.matches(':focus-visible, :focus')) return;
      return found(this, el, { px: Math.round(blur) }, { value: kind === 'box' ? 'box-shadow' : kind === 'text' ? 'text-shadow' : 'filter: drop-shadow', confidence: 0.8, advice: GLOW_ADVICE[kind] });
    }
  }
});

// U20: transition: all on something that is drawn and has a duration
export const transitionAll = rule('transition-all', 'motion', null, function (el, facts) {
  const s = facts.style(el);
  if (!s.transitionProperty.split(',').some((p) => p.trim() === 'all')) return;
  if (!s.transitionDuration.split(',').some((d) => px(d) > 0) || el.closest(CODE) || !shown(el, facts)) return;
  return found(this, el, {}, { value: 'transition-property: all', confidence: 0.8, advice: 'Name the properties that should move, like transition-property: color, background-color.' });
});

// U20: a card that grows when the pointer is over it. Read from the page's own hover rules: a scale above 1.01 on
// something card-sized.
let hoverGrows = null, hoverPass = null;
function growRules() {
  const pass = document.styleSheets.length + ':' + document.querySelectorAll('style, link[rel="stylesheet"]').length;
  if (hoverGrows && hoverPass === pass) return hoverGrows;
  hoverPass = pass; hoverGrows = [];
  const scaleOf = (st) => {
    const raw = st.getPropertyValue('scale') || st.getPropertyValue('transform');
    const vars = st.getPropertyValue('--tw-scale-x');
    const v = /var\(--tw-scale/.test(raw) ? vars : raw;
    const m = String(v).match(/([\d.]+)(%)?/);
    if (!m) return 0;
    return m[2] ? parseFloat(m[1]) / 100 : /scale\(/.test(v) || /^\s*[\d.]+/.test(v) ? parseFloat(m[1]) : 0;
  };
  // Nested rules (Tailwind 4 writes `.hover\:scale-105 { &:hover { @media (hover: hover) { scale: … } } }`) carry
  // their parent's selector down: `&` is the parent, and the declarations may sit in a block with no selector.
  const read = (rules, sel = '', hover = false) => {
    for (const r of rules) {
      let here = sel, on = hover;
      if (r.selectorText) {
        here = r.selectorText.split(',').map((part) => (part.includes('&') ? part.replace(/&/g, sel || '') : sel ? `${sel} ${part}` : part).trim()).join(', ');
        on = hover || /:hover/.test(r.selectorText);
      }
      if (on && r.style && (r.selectorText || r.constructor?.name === 'CSSNestedDeclarations')) {
        const scale = scaleOf(r.style);
        // the element the hover is on: the selector with :hover taken out
        const base = here.replace(/:hover/g, '').trim();
        if (scale > 1.01 && base) hoverGrows.push({ selector: base, scale });
      }
      if (r.cssRules?.length) read(r.cssRules, here, on);
    }
  };
  for (const sheet of document.styleSheets) { try { read(sheet.cssRules); } catch { /* another origin's sheet cannot be read */ } }
  return hoverGrows;
}
export const hoverGrow = rule('hover-grow', 'hover', 'div,a,article,li,section,button', function (el, facts) {
  const r = facts.rect(el);
  if (r.width < 160 || r.height < 72) return; // a button or an icon may press and grow; a card should not
  const hit = growRules().find(({ selector }) => { try { return el.matches(selector); } catch { return false; } });
  if (!hit || !shown(el, facts)) return;
  return found(this, el, { scale: Math.round(hit.scale * 100) / 100 }, { value: `scale ${hit.scale}`, confidence: 0.8, advice: 'Drop the grow. Change the border, shadow or background on hover instead.' });
});

// U19: words set at 800 or 900
export const heavyWeight = rule('heavy-weight', 'font-weight', 'h1,h2,h3,h4,h5,h6,p,span,div,strong,b,a,button,li,dt,dd,label,small', function (el, facts) {
  const s = facts.style(el), weight = parseInt(s.fontWeight, 10);
  if (!(weight >= 800) || !ownText(el) || el.closest(CODE)) return;
  // said once, where the weight is set: a child that inherits it is the same choice
  if (el.parentElement && parseInt(facts.style(el.parentElement).fontWeight, 10) === weight && ownText(el.parentElement)) return;
  if (!shown(el, facts)) return;
  return found(this, el, { weight }, { value: `font-weight: ${weight}`, confidence: 0.8, advice: 'Use 600, and let size and colour carry the order.' });
});

// ── the owner's list (2026-11-20) ───────────────────────────
// Marks the owner found on generated pages, beside unslop-ui's: docs/references.md, "Design slop indicators".

// all capitals on the line under a heading: the subtitle shouts what the heading said
export const capsSubtitle = rule('caps-subtitle', 'case', 'p,div,span,small,h3,h4,h5,h6', function (el, facts) {
  const s = facts.style(el);
  if (s.textTransform !== 'uppercase' && !(ownText(el) && ownText(el) === ownText(el).toUpperCase() && /\p{Lu}{3}/u.test(ownText(el)))) return;
  const text = trimmed(el.textContent);
  if (!text || wordsIn(text) < 2 || text.length > 120 || el.closest(`th, ${CONTROL}, ${CODE}, nav, table`)) return;
  let prev = el.previousElementSibling;
  while (prev && !drawn(prev, facts)) prev = prev.previousElementSibling;
  if (!prev?.matches(HEADING) || px(facts.style(prev).fontSize) <= px(s.fontSize) || !shown(el, facts)) return;
  return found(this, el, { text: quote(text) }, { value: quote(text), confidence: 0.8, advice: 'Set the line in normal case, or delete it if the heading says enough.' });
});

// italic words set inside a line that is not italic: the "Build *faster*" accent
const italic = (el, facts) => /italic|oblique/.test(facts.style(el).fontStyle);
export const italicWords = rule('italic-words', 'font-style', 'em,i,span,strong,b,mark,h1,h2,h3,h4,h5,h6,p', function (el, facts) {
  if (!italic(el, facts) || !ownText(el) || el.closest(`blockquote, q, cite, ${CODE}, address, var, dfn`)) return;
  const up = el.parentElement;
  // said where the italic starts: inside an italic line it is the line's own voice
  if (up && italic(up, facts)) return;
  const big = px(facts.style(el).fontSize) >= 20 || !!el.closest(HEADING);
  // a whole paragraph in italics is a voice, not an accent; a whole heading in italics is the display trick
  if (!big && !trimmed(up?.textContent ?? '').replace(trimmed(el.textContent), '').trim()) return;
  if (!shown(el, facts)) return;
  return found(this, el, { text: quote(trimmed(el.textContent), 30), big }, { value: quote(trimmed(el.textContent)), confidence: big ? 0.85 : 0.8, advice: big ? 'Set the words upright, like the rest of the heading.' : 'Set the words upright. If they matter, say why in the sentence.' });
});

// Instrument Serif, the display face generated pages reach for
export const displaySerif = rule('display-serif', 'font-family', null, function (el, facts) {
  const fam = facts.style(el).fontFamily;
  if (!/instrument serif/i.test(fam.split(',')[0]) || !ownText(el) || el.closest(CODE)) return;
  if (el.parentElement && facts.style(el.parentElement).fontFamily === fam && ownText(el.parentElement)) return;
  if (!shown(el, facts)) return;
  return found(this, el, { family: 'Instrument Serif' }, { value: 'font-family: Instrument Serif', confidence: 0.85, advice: 'Use the page\'s own text face, set larger and bolder for the heading.' });
});

// letters pulled together: negative letter spacing on words
export const negativeTracking = rule('negative-tracking', 'letter-spacing', null, function (el, facts) {
  const s = facts.style(el);
  if (s.letterSpacing === 'normal' || !ownText(el) || el.closest(CODE)) return;
  const size = px(s.fontSize), ls = px(s.letterSpacing);
  // a typeface's own optical tracking pulls body sizes in a little: Inter's dynamic metrics give about -0.006em at
  // 14px and -0.017em at 20px (rsms.me/inter/dynmetrics). Squeezed starts past that: 19 notes on MetalUI's type roles
  // at -0.015em, a fifth of a pixel (0.12.0-rc.8 review)
  if (!(ls < 0) || -ls <= size * 0.02 + 0.01) return;
  if (el.parentElement && facts.style(el.parentElement).letterSpacing === s.letterSpacing && ownText(el.parentElement)) return;
  if (!shown(el, facts)) return;
  const em = Math.round((ls / size) * 1000) / 1000;
  // display headings are set tighter on purpose: craft/tracking asks for about -0.025em there. Only body sizes, or
  // spacing past -0.05em at any size, read as squeezed
  if (size >= 24 && em >= -0.05) return;
  // a heading at text sizes is tracked in a little too: Apple's SF Pro sets 17pt at -0.43pt and 20pt at -0.45pt
  // (about -0.025em, HIG typography). MetalUI's section h2 at -0.024em was its one note left (0.12 review, rounds 4-7)
  // a heading's words in a link or a span inside it are the heading's (neon's review, turn 12)
  if (size >= 16 && em >= -0.03 && el.closest('h1, h2, h3, h4, h5, h6, [role="heading"]')) return;
  return found(this, el, { em }, { value: `letter-spacing: ${em}em`, confidence: 0.8, advice: 'Leave letter spacing at normal. The face was spaced for its sizes.' });
});

// dividers: a rule line, or a border on one side of each row
const lineLike = (el, facts) => {
  if (el.localName === 'hr') return true;
  if (el.childElementCount || trimmed(el.textContent)) return false;
  const r = facts.rect(el), s = facts.style(el);
  const thin = Math.min(r.width, r.height), long = Math.max(r.width, r.height);
  return thin > 0 && thin <= 2 && long >= 24 && ((rgb(s.backgroundColor)?.[3] ?? 0) > 0.05 || px(s.borderTopWidth) > 0 || px(s.borderLeftWidth) > 0);
};
const oneSide = (el, facts) => {
  const s = facts.style(el), w = (k) => (s[`border${k}Style`] !== 'none' && (rgb(s[`border${k}Color`])?.[3] ?? 0) > 0.05 ? px(s[`border${k}Width`]) : 0);
  const [t, r, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map(w);
  return (t > 0 && t <= 2 && !r && !b && !l) || (b > 0 && b <= 2 && !t && !r && !l);
};
export const divider = rule('divider', 'divider', 'hr,div,span,li,section,article,header,footer,ul,ol,dl,main,aside', function (el, facts) {
  if (el.closest(`${CODE}, table, ${CONTROL}, [role="tablist"], [role="menu"], [role="separator"][aria-orientation]`)) return;
  if (lineLike(el, facts)) {
    if (!shown(el, facts) && el.localName !== 'hr') return;
    // a line placed by hand (absolute: a guide, a tick, a track, a string in a drawing) is part of a drawing, and a short
    // rule beside words in a row is an ornament on a label: neither stands between two parts
    const s = facts.style(el), p = el.parentElement, ps = p && facts.style(p), r = facts.rect(el);
    if (el.localName !== 'hr' && /absolute|fixed/.test(s.position)) return;
    if (p && /flex/.test(ps.display) && !/column/.test(ps.flexDirection) && r.width > r.height && [...p.children].some((k) => k !== el && trimmed(k.textContent))) return;
    if (p?.querySelector('[role="slider"], input[type="range"]')) return;
    // a line splits two parts only when there are parts beside it: alone in its box, with everything else placed by hand
    // around it (a guide in a type drawing with its handles, crafting-ui's hero), it is the drawing (2026-11-29)
    if (el.localName !== 'hr' && p && ![...p.children].some((k) => k !== el && k.getClientRects().length && !/absolute|fixed/.test(facts.style(k).position))) return;
    return found(this, el, { count: 1 }, { value: el.localName === 'hr' ? '<hr>' : 'a 1px line', confidence: 0.8, advice: 'Delete the line. Space between the parts separates them.' });
  }
  // rows split by borders: said once, on what holds them
  const rows = [...el.children].filter((k) => drawn(k, facts) && oneSide(k, facts));
  if (rows.length < 2 || !shown(el, facts)) return;
  return found(this, el, { count: rows.length }, { value: `${rows.length} borders between rows`, confidence: 0.8, advice: 'Drop the borders and let space separate the rows.' });
});

// a box drawn with a border on every side: the outlined card
const ringed = (s) => {
  const sides = ['Top', 'Right', 'Bottom', 'Left'].map((k) => (s[`border${k}Style`] !== 'none' && (rgb(s[`border${k}Color`])?.[3] ?? 0) > 0.05 ? px(s[`border${k}Width`]) : 0));
  if (sides.every((w) => w > 0)) return true;
  // a 1px ring drawn with an inset shadow is the same border
  return /inset/.test(s.boxShadow) && s.boxShadow.split(/,(?![^()]*\))/).some((p) => /inset/.test(p) && /(^|\s)0(px)? 0(px)? 0(px)? [0-9.]+px/.test(p.replace(/(?:rgba?|oklch|oklab|color)\([^()]*\)/g, '').trim()));
};
export const borderedBox = rule('bordered-box', 'border', 'div,section,article,aside,li,a,figure,form,header,footer', function (el, facts) {
  const r = facts.rect(el);
  if (r.width < 120 || r.height < 56 || wordsIn(trimmed(el.textContent)) < 2) return;
  if (el.closest(`${CODE}, table`) || el.matches('fieldset, [role="dialog"], [role="alertdialog"]') || !ringed(facts.style(el)) || !shown(el, facts)) return;
  if (inNest(el, facts)) return;
  // an outline with a coloured stripe on one side is said once, by the stripe, whose advice takes both away
  if (stripeFinding(el, facts)?.ringed) return;
  // the outline of a drawn thing (a phone, a device, a figure) is the drawing: dropping the border deletes it
  if (el.matches('figure') || el.closest('[aria-hidden="true"], figure') || px(facts.style(el).borderTopLeftRadius) >= 24) return;
  return found(this, el, {}, { value: 'border', confidence: 0.8, advice: 'Drop the border. A quiet fill or space around the part holds it together.' });
});

// A box marked by a coloured edge down one side: the accent stripe on a card, a callout, an alert or a list item
// (`border-l-4 border-blue-500`). impeccable's craft floor lists it among what never ships: "A colored border-left or
// border-right above 1px on cards, list items, callouts, or alerts" (impeccable 4.3.1, Apache 2.0); the owner named it
// (2026-12-19). Neon's review (turn 22) gave the ways it is drawn and the edges that mean something.
// Drawn as: a border (on its own, over a thinner or grey outline), an inset shadow, a ::before or ::after bar, an empty
// child bar at one edge. Left alone: a grey rule (a margin mark), a hairline, a band wider than an edge (a data bar),
// edges on both sides, the edge on some items of a list but not all (which one is chosen, unread, done), anything marked
// chosen, an invalid field's group, code and diffs, a pane as tall as the screen, and quotes, tables, grids, navs,
// menus and tab rows.
const SOLID = new Set(['solid', 'double', 'inset', 'outset', 'groove', 'ridge']);
const edgeOf = (s, k) => (SOLID.has(s[`border${k}Style`]) && (rgb(s[`border${k}Color`])?.[3] ?? 0) > 0.05 ? px(s[`border${k}Width`]) : 0);
// OKLCH chroma. Tailwind v4's slate-400 to -700 sit at 0.040 to 0.046 and read as grey; blue-200 is 0.057
const STRIPE_C = 0.05;
const vivid = (c) => (lch(c)?.C ?? 0) >= STRIPE_C;
const EDGE_MAX = 12; // wider than this is a band or a data bar, not an edge
const round = (n) => Math.round(n * 2) / 2;
const NO_COLOUR = /(?:rgba?|oklch|oklab|color)\([^()]*\)/g;
function stripeOf(el, facts) {
  const s = facts.style(el);
  const [t, r, b, l] = ['Top', 'Right', 'Bottom', 'Left'].map((k) => edgeOf(s, k));
  const outlined = [t, r, b, l].every((o) => o > 0) || ringed(s);
  const sides = [['left', l, s.borderLeftColor, [['Top', t], ['Right', r], ['Bottom', b]]], ['right', r, s.borderRightColor, [['Top', t], ['Left', l], ['Bottom', b]]]];
  for (const [side, w, colour, others] of sides) {
    if (w <= 1 || w > EDGE_MAX || !vivid(colour)) continue;
    // the other sides are bare, thinner, or a grey outline the coloured side stands out of
    if (others.some(([k, o]) => o && o * 2 > w && vivid(s[`border${k}Color`]))) continue;
    return { side, w: round(w), ringed: outlined, drawn: 'border' };
  }
  // an inset shadow: `inset 4px 0 0 0 <colour>`, a little negative spread kept off round corners; not a frame
  const insets = String(s.boxShadow).split(/,(?![^()]*\))/).filter((part) => /inset/.test(part)).map((part) => {
    const [x = 0, y = 0, blur = 0, spread = 0] = part.replace(NO_COLOUR, '').replace('inset', '').trim().split(/\s+/).map(px);
    return { x, y, blur, spread, vivid: vivid(coloursIn(part)[0]) };
  });
  for (const i of insets) {
    const w = Math.abs(i.x);
    if (w <= 1 || w > EDGE_MAX || i.y || i.blur || i.spread > 0 || -i.spread >= w || !i.vivid) continue;
    if (insets.some((o) => o !== i && o.vivid && (Math.sign(o.x) === -Math.sign(i.x) || o.y))) continue; // a frame
    return { side: i.x > 0 ? 'left' : 'right', w: round(w), ringed: outlined, drawn: 'box-shadow' };
  }
  // a bar drawn by a pseudo-element or an empty child, standing at one edge and running most of the height
  const box = facts.rect(el);
  const bar = (cs, rect) => {
    if (!rect || rect.width <= 1 || rect.width > EDGE_MAX || rect.height < box.height * 0.6) return null;
    const fill = vivid(cs.backgroundColor) || coloursIn(cs.backgroundImage).some(vivid);
    if (!fill) return null;
    if (Math.abs(rect.left - box.left) <= 8) return 'left';
    if (Math.abs(box.right - rect.right) <= 8) return 'right';
    return null;
  };
  for (const pseudo of typeof getComputedStyle === 'function' ? ['::before', '::after'] : []) {
    const cs = getComputedStyle(el, pseudo);
    if (!cs || cs.content === 'none' || cs.content === 'normal' || cs.display === 'none' || !/absolute|fixed/.test(cs.position)) continue;
    const w = px(cs.width), h = cs.height === 'auto' ? 0 : px(cs.height);
    const top = px(cs.top), bottom = px(cs.bottom), left = cs.left === 'auto' ? null : px(cs.left), right = cs.right === 'auto' ? null : px(cs.right);
    const height = h || box.height - top - bottom;
    const rect = { width: w, height, left: left !== null ? box.left + left : box.right - (right ?? 0) - w, right: left !== null ? box.left + left + w : box.right - (right ?? 0) };
    const side = bar(cs, rect);
    if (side) return { side, w: round(w), ringed: outlined, drawn: pseudo };
  }
  for (const k of el.children) {
    if (k.childElementCount || trimmed(k.textContent) || !drawn(k, facts)) continue;
    const side = bar(facts.style(k), facts.rect(k));
    if (side) return { side, w: round(facts.rect(k).width), ringed: outlined, drawn: 'bar' };
  }
  return null;
}
const CHOSEN = ['[aria-current]:not([aria-current="false"])', '[aria-selected="true"]', '[aria-checked="true"]', '[aria-pressed="true"]',
  '[data-state="active"]', '[data-state="on"]', '[data-state="checked"]', '[data-highlighted]', '[data-current]:not([data-current="false"])',
  '[data-active]:not([data-active="false"])', '[data-selected]:not([data-selected="false"])', ':focus-visible'].join(', ');
const NOT_A_CARD = `${CODE}, table, blockquote, nav, [role="navigation"], [role="tablist"], [role="menu"], [role="menubar"], [role="listbox"], [role="tree"], [role="treegrid"], [role="grid"], [role="radiogroup"], [role="separator"]`;
// words and figures the box holds, read line by line so "Revenue" over "$48,200" is two
const tokens = (el) => String(el.innerText ?? el.textContent).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const classes = (el) => new Set(String(el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
const alike = (a, b) => { const A = classes(a), B = classes(b); if (!A.size && !B.size) return true; let n = 0; for (const c of A) if (B.has(c)) n++; return n / Math.max(A.size, B.size) >= 0.5; };
// the stripe sideStripe reports on el, after every reason to stay quiet; borderedBox asks it too, so the two never
// both speak and never both stay quiet
function stripeFinding(el, facts) {
  if (!el.matches(STRIPE_ON)) return null;
  const r = facts.rect(el);
  // a pane as tall as the screen is a split, not a card
  if (r.width < 120 || r.height < 18 || r.height >= (globalThis.innerHeight || 800) * 0.9 || el.closest(NOT_A_CARD)) return null;
  const stripe = stripeOf(el, facts);
  if (!stripe || !shown(el, facts) || tokens(el) < 2) return null;
  if (/mono/i.test(facts.style(el).fontFamily) || el.querySelector('pre, code, kbd, samp, [aria-invalid="true"], :user-invalid')) return null;
  // marked as the chosen one, itself or the item it sits in
  const alert = el.matches('[role="alert"], [role="status"], [role="note"]');
  if (!alert && (el.matches(CHOSEN) || el.parentElement?.matches(CHOSEN) || el.closest(CONTROL)?.matches(CHOSEN))) return null;
  // like items: a list's rows, or neighbours of its kind dressed alike (a mapped row). When only some wear the edge, it
  // says which (chosen, unread, done): left alone. When all do, it is decoration, said once on the first.
  const p = el.parentElement;
  const holder = el.matches('a, button, div, span') && p?.matches('li') && p.childElementCount === 1 ? p : el;
  // the run of neighbours next to it, unbroken, of its kind and dressed like it (or any rows of a list)
  const q = holder.parentElement, list = q?.matches('ul, ol, menu, dl, [role="list"]');
  const kin = (k) => k.localName === holder.localName && drawn(k, facts) && (list || alike(k, holder));
  const like = [];
  for (const dir of ['previousElementSibling', 'nextElementSibling']) for (let k = holder[dir]; k && kin(k); k = k[dir]) like.push(k);
  const wears = (k) => (k === holder ? stripe : stripeOf(holder === el ? k : (k.firstElementChild ?? k), facts));
  if (!alert && like.length && like.some((k) => !wears(k))) return null;
  const all = [holder, ...like].filter((k) => k === holder || wears(k));
  // said on the first; the rest are covered by it (and so are not called outlined boxes either)
  const covered = all.length > 1 && all.some((k) => k !== holder && (k.compareDocumentPosition(holder) & Node.DOCUMENT_POSITION_FOLLOWING));
  return { ...stripe, count: all.length, covered };
}
const STRIPE_ON = 'div,section,article,aside,li,a,button,p,figure,dl,dd,details,header,footer';
export const sideStripe = rule('side-stripe', 'border', STRIPE_ON, function (el, facts) {
  const stripe = stripeFinding(el, facts);
  if (!stripe || stripe.covered) return;
  const value = stripe.drawn === 'border' ? `border-${stripe.side}: ${stripe.w}px` : stripe.drawn === 'box-shadow' ? `box-shadow: inset ${stripe.side === 'left' ? '' : '-'}${stripe.w}px 0` : stripe.drawn === 'bar' ? `a ${stripe.w}px bar on the ${stripe.side}` : `${stripe.drawn}, a ${stripe.w}px bar`;
  return found(this, el, { side: stripe.side, w: stripe.w, ringed: stripe.ringed, count: stripe.count }, {
    value, confidence: 0.8,
    advice: `Drop the coloured edge${stripe.ringed ? ' and the outline' : ''}. If it marks a kind, like a warning or a tip, say so in the heading or with an icon by the words; a quiet fill or space around it holds the box together. If it marks the current or chosen item, set aria-current or aria-selected on it.`,
  });
});

// a drawing made of many parts: the more detail, the less it says
const PARTS = 'path,rect,circle,ellipse,line,polyline,polygon,text,image';
export const detailedDiagram = rule('detailed-diagram', 'drawing', 'div,figure,section,span,a,p,li,article', function (el, facts) {
  for (const svg of el.children) {
    if (svg.localName !== 'svg') continue;
    const r = facts.rect(svg);
    if (r.width < 120 || r.height < 80) continue;
    const parts = [...svg.querySelectorAll(PARTS)].filter((p) => !p.closest('defs, symbol, mask, clipPath, pattern, marker')).length;
    if (parts < 24 || !shown(el, facts)) continue;
    // a player or editor with its controls (a timeline with buttons, a slider) is a tool, not a diagram to read
    if (el.querySelectorAll('button, input, select, [role="slider"], [role="button"], a[href]').length >= 3) continue;
    // a diagram explains with words on it; a drawing with none (an icon, a sticker, an illustration) is a picture
    if (!svg.querySelector('text, foreignObject')) continue;
    return found(this, el, { parts }, { value: `${parts} drawn parts`, confidence: 0.8, advice: 'Cut it to the one thing it shows, or replace it with a sentence.' });
  }
});

// a file path, a prompt or a chain of folders set in a code face as decoration
const MONO = /mono|courier|menlo|consolas|monaco|sfmono|jetbrains|fira code|ibm plex mono|source code/i;
const PATHY = /^(?:~\/|\.\/|\$\s|>\s|\/\/\s)|(?:^|\s)\/?[\w.-]+\/[\w.-]+\.(?:tsx?|jsx?|mdx?|json|css|py|rs|go|sh|ya?ml)\b|^\/?[\w-]+(?:\s*[\/›»>]\s*[\w.-]+){2,}\/?$/;
export const codeBreadcrumb = rule('code-breadcrumb', 'text', 'p,div,span,small,code,a,li,h1,h2,h3,h4,h5,h6,figcaption', function (el, facts) {
  const text = trimmed(el.textContent);
  if (!text || text.length > 64 || !PATHY.test(text) || el.closest('pre, textarea, input, [contenteditable="true"], kbd, samp')) return;
  if (!MONO.test(facts.style(el).fontFamily)) return;
  // said once, on the innermost element that holds the whole path
  if ([...el.children].some((k) => trimmed(k.textContent) === text)) return;
  // a path inside a sentence is documentation; one standing alone is a breadcrumb
  const line = el.closest('p, li, dd, td');
  if (line && line !== el && wordsIn(trimmed(line.textContent)) > wordsIn(text) + 4) return;
  if (!shown(el, facts)) return;
  return found(this, el, { text: quote(text) }, { value: quote(text), confidence: 0.8, advice: 'Delete the path. Name the part in plain words, if it needs a name.' });
});

// a row of tags: three or more small pills of words that do nothing
export const tagRow = rule('tag-row', 'badge', 'div,ul,p,span,li,footer', function (el, facts) {
  if (el.closest(`${CONTROL}, ${CODE}, nav, [role="tablist"], [role="listbox"], form`)) return;
  const pill = (k) => { const b = k.matches('li') && k.childElementCount === 1 ? k.firstElementChild : k; const t = trimmed(b.textContent); return t && wordsIn(t) <= 3 && t.length <= 28 && !b.matches(CONTROL) && !b.querySelector(CONTROL) && badgeShaped(b, facts); };
  const tags = [...el.children].filter((k) => drawn(k, facts) && pill(k));
  if (tags.length < 3 || !shown(el, facts)) return;
  return found(this, el, { count: tags.length, text: quote(tags.map((t) => trimmed(t.textContent)).join(', '), 40) }, { value: `${tags.length} tags`, confidence: 0.8, advice: 'Delete the tags. If one fact in them matters, say it in the sentence.' });
});

// a card that talks in too many voices: six or more text styles in one box
const surface = (s) => (rgb(s.backgroundColor)?.[3] ?? 0) > 0.05 || s.boxShadow !== 'none' || ringed(s);
// A voice is the type (size, weight, style, case) and how loud its colour is: greys at five levels of lightness, any
// colour with a hue as one. A colour specimen's names in their own colours, or a status word in green, are not more
// voices of the card's writing (MetalUI's colour cards counted 8, 0.12 review rounds 3-7).
// A see-through grey (`text-black/60`) is its own level: its strength is in its alpha. A colour that can't be read
// (display-p3) counts with the hues.
const tone = (c) => { const o = lch(c, 0.03); if (!o) return 'hue'; const a = rgb(c)?.[3] ?? 1; return o.C < 0.04 ? `g${Math.round(o.L * 5)}a${Math.round(a * 4)}` : 'hue'; };
// the controls whose words are set where the control is made; a link or a label is often the card itself, or its title
const OWN_VOICE = 'button, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="slider"], select, option, input, textarea';
const voice = (s) => `${Math.round(px(s.fontSize))}|${s.fontWeight}|${tone(s.color)}|${s.fontStyle}|${s.textTransform}`;
const voices = (el, facts) => {
  const set = new Set();
  for (const k of el.querySelectorAll('*')) {
    if (!ownText(k) || k.closest(CODE)) continue;
    // words inside a control in the card (a button, a link, a tab) speak in the control's voice, set where the control
    // is made: a box of controls is not a card written in many styles (MetalUI's button controls panel, 6-7 counted)
    const control = k.closest(OWN_VOICE);
    if (control && control !== el && el.contains(control)) continue;
    set.add(voice(facts.style(k)));
  }
  if (ownText(el)) set.add(voice(facts.style(el)));
  return set.size;
};
export const busyCard = rule('busy-card', 'detail', 'div,section,article,li,aside,a', function (el, facts) {
  const r = facts.rect(el);
  if (r.width < 160 || r.width > 560 || r.height < 80 || r.height > 720 || el.closest(CODE) || !surface(facts.style(el))) return;
  const n = voices(el, facts);
  if (n < 6) return;
  // said on the innermost card that is this busy
  for (const k of el.querySelectorAll('div,section,article,li,aside,a')) if (k !== el && surface(facts.style(k)) && voices(k, facts) >= 6) return;
  if (!shown(el, facts)) return;
  return found(this, el, { styles: n }, { value: `${n} text styles`, confidence: 0.8, advice: 'Keep three: a title, the body, one quiet note. Cut what does not fit them.' });
});

// many shades and see-through layers of the same colours, across the page: said once, on the page's first part
export const manyShades = rule('many-shades', 'colour', null, function (el, facts) {
  if (el.parentElement !== document.body || [...document.body.children].find((k) => drawn(k, facts) && !k.closest('plumb-overlay')) !== el) return;
  const hues = new Map(), alphas = new Set();
  const add = (c, s) => {
    const v = rgb(c);
    if (!v || (v[3] ?? 1) < 0.03) return;
    const o = lch(c, 0.03);
    const bucket = o.C < 0.03 ? 'grey' : Math.round(o.h / 30) % 12;
    if (!hues.has(bucket)) hues.set(bucket, new Set());
    hues.get(bucket).add(`${Math.round(o.L * 25)}|${Math.round((v[3] ?? 1) * 10)}`);
  };
  const all = [...document.body.querySelectorAll('*')].filter((k) => !k.closest('plumb-overlay, svg, script, style')).slice(0, 4000);
  for (const k of all) {
    if (!drawn(k, facts)) continue;
    const s = facts.style(k);
    if (ownText(k)) add(s.color, s);
    add(s.backgroundColor, s);
    if (px(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none') add(s.borderTopColor, s);
    const o = parseFloat(s.opacity);
    // a fade that is moving (a spinner, a pulse) is motion, not a shade
    if (o > 0 && o < 1 && s.animationName === 'none' && (ownText(k) || (rgb(s.backgroundColor)?.[3] ?? 0) > 0.05)) alphas.add(Math.round(o * 100));
  }
  let worst = null;
  for (const [bucket, set] of hues) if (!worst || set.size > worst.n) worst = { bucket, n: set.size };
  if ((!worst || worst.n < 7) && alphas.size < 4) return;
  const grey = worst?.bucket === 'grey';
  return found(this, el, { shades: worst?.n ?? 0, grey, opacities: alphas.size }, { value: `${worst?.n ?? 0} shades of one colour, ${alphas.size} opacities`, confidence: 0.8, advice: 'Pick three steps of each colour, text, quiet text and a line, and use only those.' });
});


// ── borrowed from impeccable's detector (pbakaus/impeccable, Apache-2.0, its rule catalogue of 2026-12-19) ─────────
// Ideas and thresholds only; nothing of its code. Each says which of its rules it answers.

// the page's first drawn child of <body>: where a check about the whole page is said once
// the first judged element that is drawn: React's root container has no source line, so the engine never judges it
const firstJudged = new WeakMap();
const atRoot = (el, facts) => {
  if (!firstJudged.has(facts)) firstJudged.set(facts, (facts.items ?? [...document.body.children]).find((k) => drawn(k, facts) && !k.closest('plumb-overlay')) ?? null);
  return firstJudged.get(facts) === el;
};
const pageEls = () => [...document.body.querySelectorAll('*')].filter((k) => !k.closest('plumb-overlay, svg, script, style, noscript, template')).slice(0, 4000);
// the keyframes of a running animation, as text, when the page's stylesheets can be read
const keyframes = (name) => {
  if (!name || name === 'none') return '';
  let out = '';
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    const walk = (list) => { for (const r of list ?? []) { if (r.type === 7 && name.split(/,\s*/).includes(r.name)) out += r.cssText; else if (r.cssRules) walk(r.cssRules); } };
    walk(rules);
  }
  return out;
};
const looping = (s) => s.animationName && s.animationName !== 'none' && /infinite/.test(s.animationIterationCount);

// impeccable's flat-type-hierarchy: the page's heading and body sizes step up by less than 1.25 at every step, and no
// heavier weight makes up for it
const ROLE_OF = (k) => (/^h[1-6]$/.test(k.localName) ? k.localName : 'body');
export const flatType = rule('flat-type', 'font-size', null, function (el, facts) {
  if (!atRoot(el, facts)) return;
  const roles = new Map();
  for (const k of document.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,dd,blockquote,figcaption')) {
    const t = ownText(k);
    if (!t || k.closest(`plumb-overlay, ${CODE}, nav, footer, ${CONTROL}`) || !drawn(k, facts)) continue;
    const s = facts.style(k), role = ROLE_OF(k), size = Math.round(px(s.fontSize) * 2) / 2, weight = parseFloat(s.fontWeight) || 400;
    if (!roles.has(role)) roles.set(role, { sizes: new Map(), weights: [], first: k });
    const r = roles.get(role);
    r.sizes.set(size, (r.sizes.get(size) ?? 0) + t.length);
    r.weights.push(weight);
  }
  if (roles.size < 3 || !roles.has('body') || [...roles.get('body').sizes.values()].reduce((a, b) => a + b, 0) < 120) return;
  const sizeOf = (r) => [...r.sizes].sort((a, b) => b[1] - a[1])[0][0];
  const ladder = [...roles].map(([role, r]) => ({ role, size: sizeOf(r), weight: r.weights.sort((a, b) => a - b)[Math.floor(r.weights.length / 2)], first: r.first })).sort((a, b) => b.size - a.size);
  // the biggest heading on the page against the words: a title set big anywhere is a step, however many small
  // headings there are
  const body = ladder.find((l) => l.role === 'body');
  const biggest = Math.max(...[...roles].filter(([role]) => role !== 'body').flatMap(([, r]) => [...r.sizes.keys()]));
  if (biggest / body.size >= 1.25) return;
  // headings set 200 heavier than the words they lead are told apart by weight
  if (ladder.filter((l) => l.role !== 'body').every((l) => l.weight >= body.weight + 200)) return;
  const top = ladder[0];
  return found(this, top.first, { sizes: ladder.map((l) => `${l.role} ${l.size}px`).join(', ') }, { value: `font-size: ${top.size}px`, confidence: 0.8, advice: `Give the headings a real step: each level at least 1.25 times the one below (over ${body.size}px words, about ${Math.round(body.size * 1.25)}px, ${Math.round(body.size * 1.56)}px and ${Math.round(body.size * 1.95)}px).` });
});

// impeccable's nested-cards: a card holding cards. A card is a box with a border all round or a soft shadow, rounded,
// at card size. Chips, fields, highlights, framed media and code, a band along the card's own edge, and a dialog's
// panels are not cards in a card.
const softShadow = (s) => String(s.boxShadow).split(/,(?![^()]*\))/).some((p) => !/inset/.test(p) && (rgb(coloursIn(p)[0])?.[3] ?? 0) > 0.04 && (p.replace(NO_COLOUR, '').match(/-?[\d.]+px/g)?.map(px)[2] ?? 0) > 0);
const cardLike = (k, facts, filled = false) => {
  const s = facts.style(k), r = facts.rect(k);
  if (r.width < 120 || r.height < 56 || px(s.borderTopLeftRadius) < 4 || px(s.borderTopLeftRadius) >= r.height / 2 - 1) return false;
  if (ringed(s) || softShadow(s)) return true;
  // the outer card may be a fill on its ground (a card in dark mode); an inner box with only a fill is a panel, not a card
  return filled && (rgb(s.backgroundColor)?.[3] ?? 0) >= 0.9 && s.backgroundColor !== groundBehind(k, facts, false);
};
// the cards directly inside a card (a card in a card in a card is said on its own card)
const innerCards = (el, facts) => {
  if (!cardLike(el, facts, true) || el.closest('[role="dialog"], [role="alertdialog"], dialog, [popover]') || el.closest(CODE)) return [];
  const outer = facts.rect(el);
  if (outer.width >= (globalThis.innerWidth || 1280) * 0.9) return [];
  return [...el.querySelectorAll('div,section,article,aside,li,a,form')].filter((k) => {
    if (k.closest(`mark, figure, pre, ${CODE}, [role="dialog"]`) || !cardLike(k, facts) || !drawn(k, facts)) return false;
    for (let a = k.parentElement; a && a !== el; a = a.parentElement) if (cardLike(a, facts, true)) return false;
    // a field's box around one control, a frame around media, a monospace block
    if (k.querySelectorAll('input, select, textarea').length === 1 && wordsIn(trimmed(k.textContent)) <= 3) return false;
    if (k.querySelector('img, video, iframe, canvas') && wordsIn(trimmed(k.textContent)) <= 3) return false;
    if (/mono/i.test(facts.style(k).fontFamily)) return false;
    // a band along the card's own edge is part of it
    const r = facts.rect(k);
    if (r.width >= outer.width - 4 && (Math.abs(r.top - outer.top) <= 2 || Math.abs(outer.bottom - r.bottom) <= 2)) return false;
    return true;
  });
};
// a card that holds cards, or a card held by one, is said once, by the nesting (its advice takes the inner edges away)
const inNest = (el, facts) => {
  if (innerCards(el, facts).length) return true;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (cardLike(a, facts, true)) return innerCards(a, facts).includes(el);
  return false;
};
export const nestedCard = rule('nested-card', 'nesting', 'div,section,article,aside,li,a,form', function (el, facts) {
  const inner = innerCards(el, facts);
  if (!inner.length || !shown(el, facts)) return;
  return found(this, el, { count: inner.length }, { value: `${inner.length} cards inside`, confidence: 0.8, advice: 'Keep one edge: the outer card\'s. Take the border and shadow off the boxes inside, and let space and a small heading group them.' });
});

// impeccable's blinking-cursor: a thin bar, or a "|" drawn after the words, blinking for ever where nothing is typed
const BLINK = /opacity|visibility/;
const caretText = (t) => /^[|▌▍▎█_]$/.test(String(t).replace(/^["']|["']$/g, ''));
export const blinkingCursor = rule('blinking-cursor', 'motion', 'p,div,span,h1,h2,h3,h4,li,section,main,header,label', function (el, facts) {
  if (el.closest(`${CODE}, [role="textbox"], [role="log"], [aria-live], [aria-busy="true"], [role="progressbar"]`)) return;
  // the cursor blinks, so the engine never judges it: the element that holds it says it (like a status dot)
  for (const k of el.children) {
    if (k.closest(`${CODE}, [role="textbox"]`)) continue;
    const s = facts.style(k), r = facts.rect(k), frames = keyframes(s.animationName);
    const bar = looping(s) && BLINK.test(frames) && !/transform|translate|scale|rotate/.test(frames) && r.height >= 8 && r.height <= 120 &&
      ((r.width > 0 && r.width <= 6 && !trimmed(k.textContent)) || caretText(trimmed(k.textContent)));
    let after = false;
    if (!bar && typeof getComputedStyle === 'function' && ownText(k)) {
      const a = getComputedStyle(k, '::after');
      after = a.content && caretText(a.content) && looping(a) && BLINK.test(keyframes(a.animationName));
    }
    if ((!bar && !after) || !shown(el, facts)) continue;
    return found(this, el, {}, { value: after ? '::after, a blinking caret' : 'a blinking caret', confidence: 0.8, advice: 'Delete the cursor. A real field draws its own caret; elsewhere the words hold attention without a fake prompt.' });
  }
});

// impeccable's radial-halo and radial-spotlight-glow: a coloured haze behind a section: a radial gradient from a colour
// to clear across a large area, or a large blurred blob of colour with nothing in it
export const colourHaze = rule('colour-haze', 'background', 'div,section,span,main,header,aside,article', function (el, facts) {
  if (el.closest(`canvas, [role="img"], figure, ${CODE}`)) return;
  const s = facts.style(el), r = facts.rect(el);
  let halo = false;
  if (/radial-gradient\(/.test(s.backgroundImage) && !/url\(/.test(s.backgroundImage) && r.width >= 240 && r.height >= 160) {
    for (const g of s.backgroundImage.split(/,(?![^()]*\))(?=\s*(?:radial|linear|conic|repeating|url))/)) {
      if (!/radial-gradient\(/.test(g)) continue;
      const cs = coloursIn(g), first = lch(cs[0] ?? '', 0.1);
      if (first && first.C >= 0.05 && cs.slice(1).some((c) => (rgb(c)?.[3] ?? 1) <= 0.05)) { halo = true; break; }
    }
  }
  const blob = !halo && !el.childElementCount && !trimmed(el.textContent) && /absolute|fixed/.test(s.position) && /blur\((\d+(?:\.\d+)?)px\)/.test(s.filter) && parseFloat(/blur\(([\d.]+)px\)/.exec(s.filter)[1]) >= 24 && ((lch(s.backgroundColor, 0.08)?.C ?? 0) >= 0.05 || coloursIn(s.backgroundImage).some((c) => (lch(c, 0.08)?.C ?? 0) >= 0.05)) && r.width >= 120 && r.height >= 120;
  if ((!halo && !blob) || !shown(el, facts)) return;
  return found(this, el, { blob }, { value: blob ? `filter: ${s.filter}` : 'background-image: radial-gradient', confidence: 0.8, advice: 'Delete the glow. Let the surface stand plain, or light the section with one solid colour on purpose.' });
});

// impeccable's marquee: a row that slides for ever (logos, quotes), half of it out of sight at any moment
export const marquee = rule('marquee', 'motion', 'div,section,ul,nav,aside,footer,header', function (el, facts) {
  if (el.closest(`${CODE}, [role="progressbar"], progress, [aria-busy="true"], [class*="skeleton"]`)) return;
  const box = facts.rect(el);
  // the row slides, so the engine never judges it: the box that holds it says it
  for (const k of el.children) {
    const s = facts.style(k);
    if (!looping(s) || k.childElementCount < 3) continue;
    const frames = keyframes(s.animationName);
    if (!/translate|transform/.test(frames) || /scale|rotate/.test(frames)) continue;
    const r = facts.rect(k);
    if (r.width <= box.width * 1.1 && r.height <= box.height * 1.1) continue;
    // decoration that drifts with nothing in it, and a ticker with its own pause, are not it
    if (!trimmed(k.textContent) && !k.querySelector('img, svg, picture')) continue;
    let paused = false;
    for (let a = el, i = 0; a && i < 3 && !paused; a = a.parentElement, i++) paused = [...a.querySelectorAll('button')].some((b) => /pause|stop/i.test(`${b.textContent} ${b.getAttribute('aria-label') ?? ''}`));
    if (paused || !shown(el, facts)) return;
    return found(this, el, { count: k.childElementCount }, { value: `animation: ${s.animationName}`, confidence: 0.8, advice: 'Stop the scroll. Show the items still, in a row that wraps or a grid, and let people move through them at their own pace.' });
  }
});

// impeccable's aphoristic-cadence: three or more blocks that land on a set-up and a short rebuttal ("Fast. No setup.",
// "Not a tool. A teammate.")
const REBUTTAL = /(?:^|[.!?]\s+)(?:not (?:a |an |just )?[\w'-]+(?: [\w'-]+){0,3}[.!]\s+(?:a |an |the |just |only )?[\w'-]+(?: [\w'-]+){0,3}[.!]|[\w'-]+(?: [\w'-]+){0,3}[.!]\s+(?:no|zero|just|only|never) [\w'-]+(?: [\w'-]+){0,2}[.!])\s*$/i;
const DISCLAIMER = /\bno (?:credit card|card|hidden fees?|setup fees?|commitments?|contracts?|strings attached)\b/i;
export const aphorism = rule('aphorism', 'sentence', null, function (el, facts) {
  if (!atRoot(el, facts)) return;
  const hits = [];
  for (const k of document.body.querySelectorAll('p,h1,h2,h3,h4,li,span,div,blockquote')) {
    const t = ownText(k);
    if (!t || t.length > 90 || !REBUTTAL.test(t) || DISCLAIMER.test(t) || k.closest(`plumb-overlay, ${CODE}, ${CONTROL}, blockquote, nav, table`) || !drawn(k, facts)) continue;
    if (!hits.some((h) => ownText(h) === t)) hits.push(k);
  }
  if (hits.length < 3) return;
  return found(this, hits[0], { count: hits.length, text: quote(ownText(hits[0])) }, { value: quote(ownText(hits[0])), confidence: 0.8, advice: 'Keep one, if any. Say what the product does in one plain sentence instead of a set-up and a rebuttal.' });
});

// impeccable's oversized-h1: a whole sentence set at display size, filling the first screen
export const longHeadline = rule('long-headline', 'font-size', 'h1,h2', function (el, facts) {
  const s = facts.style(el), r = facts.rect(el), words = wordsIn(trimmed(el.innerText ?? el.textContent));
  const line = px(s.lineHeight) || px(s.fontSize) * 1.2;
  // it dominates the first screen (impeccable: "no room for anything else above the fold"); a designed specimen that
  // leaves the page in view below it is the hero doing its job
  if (words < 8 || px(s.fontSize) < 48 || r.height < line * 2.6 || r.height < (globalThis.innerHeight || 800) * 0.45 || !shown(el, facts)) return;
  return found(this, el, { words, size: Math.round(px(s.fontSize)) }, { value: `font-size: ${Math.round(px(s.fontSize))}px`, confidence: 0.8, advice: 'Set a long headline smaller, about 40 to 48px, or cut it to a few words and move the rest to the line below.' });
});

// impeccable's repeating-stripes-gradient and codex-grid-background: a surface dressed in stripes or in a graph-paper
// grid of hairlines, where nothing is measured or drawn on it
const LAYERS = (img) => String(img).split(/,(?![^()]*\))(?=\s*(?:radial|linear|conic|repeating|url|none))/);
export const patternedSurface = rule('patterned-surface', 'background', 'div,section,main,header,aside,article,body,footer', function (el, facts) {
  if (el.closest(`canvas, [role="img"], [role="application"], [role="progressbar"], [role="meter"], [role="grid"], [aria-busy="true"], [aria-label*="map" i], .leaflet-container, .mapboxgl-map, .react-flow, .tl-container, figure, table, ${CODE}`)) return;
  const s = facts.style(el), r = facts.rect(el);
  if (r.width < 240 || r.height < 160 || !/gradient\(/.test(s.backgroundImage)) return;
  const layers = LAYERS(s.backgroundImage);
  const stripes = layers.some((l) => /repeating-(?:linear|radial|conic)-gradient\(/.test(l));
  // a hairline layer: a colour for at most 2px, then clear
  const hair = layers.filter((l) => /^\s*linear-gradient\(/.test(l) && /(?:rgba?|oklch|oklab|color)\([^()]*\)\s+(?:0px\s+)?[0-2](?:\.\d+)?px/.test(l) && /(?:transparent|rgba?\([^()]*,\s*0\)|\/\s*0\))/.test(l));
  const cell = String(s.backgroundSize).split(',').some((v) => /\d+px/.test(v) && px(v) <= 200);
  // a dot field: a radial dot of at most 2px, then clear, tiled small
  const dots = layers.some((l) => /^\s*radial-gradient\(/.test(l) && /(?:rgba?|oklch|oklab|color)\([^()]*\)\s+(?:0px\s+)?[0-2](?:\.\d+)?px/.test(l) && /(?:transparent|rgba?\([^()]*,\s*0\)|\/\s*0\))/.test(l));
  const grid = (hair.length >= 2 || dots) && cell;
  if ((!stripes && !grid) || !trimmed(el.textContent) || !shown(el, facts)) return;
  return found(this, el, { grid }, { value: grid ? 'a grid of hairlines' : 'repeating-linear-gradient', confidence: 0.8, advice: grid ? 'Drop the grid. Keep grid lines for a surface where something is measured, mapped or drawn.' : 'Drop the stripes, or keep them for space that is empty on purpose (a gap, a placeholder), not as a dress for the surface.' });
});

// one finding per look: the same class at the same size (or on the same fill) is said on its first element
const told = new WeakMap();
const firstOf = (facts, key) => { if (!told.has(facts)) told.set(facts, new Set()); const seen = told.get(facts); if (seen.has(key)) return false; seen.add(key); return true; };
const shrunk = (el, facts) => { for (let n = el; n; n = n.parentElement) { const m = /matrix\(([^,]+),\s*([^,]+)/.exec(facts.style(n).transform); if (m && Math.hypot(+m[1], +m[2]) < 0.95) return true; } return false; };

// impeccable's tiny-text and undersized-ui-text: words set below a size people can read. Running text under 12px, the
// words of a control or a label under 11px, fine print under 10px.
const FINE_PRINT = 'footer, small, [role="contentinfo"]';
const UI_TEXT = `${CONTROL}, th, td, nav, time, [role="tab"], dt`;
export const tinyText = rule('tiny-text', 'font-size', TEXT, function (el, facts) {
  const t = ownText(el);
  if (!t || !/\p{L}{2}/u.test(t) || el.closest(`sup, sub, ${CODE}, canvas, [aria-hidden="true"], figure, plumb-overlay`)) return;
  const s = facts.style(el), size = px(s.fontSize);
  if (size >= 12 || size <= 0) return;
  // capitals stand as tall as lowercase letters a few pixels bigger: a label in capitals gets a pixel's grace
  const capitals = s.textTransform === 'uppercase' || (/\p{Lu}{2}/u.test(t) && t === t.toUpperCase());
  const floor = (el.closest(FINE_PRINT) ? 10 : el.matches('p, li, dd, blockquote, figcaption') && wordsIn(t) >= 8 ? 12 : 11) - (capitals ? 1 : 0);
  if (size >= floor || shrunk(el, facts) || !shown(el, facts)) return;
  if (!firstOf(facts, `tiny|${el.localName}.${el.className}|${size}`)) return;
  return found(this, el, { size: Math.round(size * 10) / 10, floor }, { value: `font-size: ${Math.round(size * 10) / 10}px`, confidence: 0.85, advice: `Set it at ${floor}px or more. If it has to be small to fit, cut words instead.` });
});

// impeccable's content-hidden-at-rest: words laid out on the first screen that never show: a scroll reveal or an entrance
// that waits for something that never comes, holding empty space where a section should be
const CLOSED = '[hidden], [inert], [aria-hidden="true"], [data-state="closed"], [role="tabpanel"], dialog, [role="tooltip"], [role="menu"], [role="listbox"], [popover], details:not([open]) > :not(summary), template';
export const hiddenAtRest = rule('hidden-at-rest', 'opacity', 'section,div,article,p,h1,h2,h3,h4,ul,ol,li,figure,main,header,aside,footer', function (el, facts) {
  const s = facts.style(el);
  if (!(parseFloat(s.opacity) < 0.05) && s.visibility !== 'hidden') return;
  // the outermost faded box: everything above it shows
  for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { const as = facts.style(a); if (parseFloat(as.opacity) < 0.05 || as.visibility === 'hidden') return; }
  if (/absolute|fixed/.test(s.position) || s.display === 'none' || el.closest(`${CLOSED}, plumb-overlay`)) return;
  const r = facts.rect(el), H = globalThis.innerHeight || 800;
  if (r.width < 120 || r.height < 48 || r.top >= H || r.bottom <= 0) return;
  if (wordsIn(trimmed(el.textContent)) < 6) return;
  // still on its way in
  if (s.animationName !== 'none' || (typeof el.getAnimations === 'function' && el.getAnimations().some((a) => a.playState === 'running'))) return;
  return found(this, el, { words: wordsIn(trimmed(el.textContent)) }, { value: s.visibility === 'hidden' ? 'visibility: hidden' : `opacity: ${s.opacity}`, confidence: 0.8, advice: 'Show it at rest: opacity 1. If it should arrive with motion, animate it in from a small offset on load, so nothing is blank when the reveal never fires.' });
});

// impeccable's gray-on-color: neutral grey words on a coloured fill. Grey reads as dirt on a hue; a shade of the fill's
// own hue, or near-black and near-white, reads as part of it
export const greyOnColour = rule('grey-on-colour', 'color', TEXT, function (el, facts) {
  const t = ownText(el);
  if (!t || !/\p{L}{2}/u.test(t) || el.closest(`${CODE}, :disabled, [aria-disabled="true"], plumb-overlay`)) return;
  const s = facts.style(el), ink = lch(s.color, 0.3);
  if (!ink || ink.C >= 0.035 || ink.L <= 0.22 || ink.L >= 0.92) return;
  const g = groundBehind(el, facts), fill = g && lch(g, 0);
  if (!fill || fill.C < 0.045 || !shown(el, facts)) return;
  if (!firstOf(facts, `grey|${s.color}|${g}`)) return;
  return found(this, el, { colour: s.color, fill: g }, { value: `color: ${s.color}`, confidence: 0.8, advice: 'Set the words in a deep shade of the fill\'s own hue, or near-black on a pale fill and near-white on a strong one.' });
});

// impeccable's wide-tracking: running text spaced out. Letter spacing suits a few capitals; sentences read slower spaced
export const wideTracking = rule('wide-tracking', 'letter-spacing', 'p,li,dd,blockquote,figcaption,span,div,td', function (el, facts) {
  const t = ownText(el);
  if (wordsIn(t) < 6) return;
  const s = facts.style(el);
  if (s.textTransform === 'uppercase' || t === t.toUpperCase() || s.letterSpacing === 'normal' || px(s.letterSpacing) <= px(s.fontSize) * 0.05) return;
  if (el.closest(`${HEADING}, ${CONTROL}, ${CODE}, nav, table, plumb-overlay`) || /[぀-ヿ一-鿿가-힯]/.test(t) || !shown(el, facts)) return;
  return found(this, el, { em: Math.round((px(s.letterSpacing) / px(s.fontSize)) * 100) / 100 }, { value: `letter-spacing: ${s.letterSpacing}`, confidence: 0.8, advice: 'Set letter-spacing back to normal. A text face is spaced for sentences already.' });
});

export const TELLS_RULES = [eyebrow, numbering, statusChain, flavourBadge, statusDot, emoji, iconTile, chartTypeTitle, readingInstructions, narrating, subtitleEcho, emDash, stockWords,
  hueGradient, glow, transitionAll, hoverGrow, heavyWeight,
  capsSubtitle, italicWords, displaySerif, negativeTracking, divider, borderedBox, sideStripe, detailedDiagram, codeBreadcrumb, tagRow, busyCard, manyShades,
  flatType, nestedCard, blinkingCursor, colourHaze, marquee, aphorism, longHeadline, patternedSurface, tinyText, hiddenAtRest, greyOnColour, wideTracking];
