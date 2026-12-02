// Where an edit lands (L in M: edit.js). A value changed by hand on one part can be written at three levels, each
// changing a different set of things, and the person chooses before W, with what follows shown on the page live:
//
//   1  this one     only the part clicked: a class at the place its component draws this copy, or its own line when
//                   nothing else is drawn by it. Refused, with the reason, when one line draws every copy (a list).
//   2  every copy   the line that draws them all (today's write), or, when the class comes from a variant (cva, a
//                   lookup), every part drawn with that variant: "every primary button"
//   3  the token    the token the value comes from (`p-s4` → `--spacing-s4`), changed in the theme, so every use
//                   follows: on this page at once, and on the site's other pages when they are read (3 again)
//
// The choice is a small segmented control beside the part (interaction principles 9, 10), the keys 1 2 3 switch it,
// and the bar says in plain words what each level changes. What can only be known from the code (whether this one has
// a place of its own; which pages use the token) is asked of the command through the writer it lends, without writing
// (src/shape-edit-write.ts, a dry ask and a look), and comes back while the person goes on.
//
//   tokenOf(win, w, theme)            the project's token a declared value comes from, or why there is none
//   tokenUsers(win, name, host)       every element on the page that uses a token, and the classes that use it
//   variantOf(win, el, cls, name)     the parts drawn with the same variant as this one, when its class is a variant's
//   passedClass(el)                   the className its component was given where it is drawn
//   new Asks(win, { answer })         the dry asks and the site look, one at a time, each answered once
//   levelControl(doc, state)          the control, drawn; LEVEL_CSS its look
//
// What is drawn (docs/design/visual-language.md): the control is the overlay's own segmented control (editor-
// primitives.js); a level that cannot be written is pale, its reason in the bar. Nothing is drawn over the part.

import { Scope } from '../scope.js';
import { PRIMITIVES_CSS, segments, bind, place } from '../editor-primitives.js';

/** @machine */
export const SHAPE_LEVEL = {
  id: 'shape-level',
  owner: 'Asks',
  field: '#phase',
  token: '#run',
  initial: 'still',
  states: {
    // nothing asked of the command
    still:    { on: { check: 'checking', look: 'looking', close: 'closed' }, ignores: ['checked', 'looked', 'failed'] },
    // where this one would land, asked without writing: a newer ask takes its place
    checking: { flight: 'check', on: { check: 'checking', checked: 'still', failed: 'still', look: 'looking', close: 'closed' }, ignores: ['looked'] },
    // which of the site's pages use the token: slow, so a check waits for it
    looking:  { flight: 'look', on: { looked: 'still', failed: 'still', close: 'closed' }, ignores: ['check', 'look', 'checked'] },
    closed:   { final: true, ignores: ['check', 'look', 'checked', 'looked', 'failed', 'close'] },
  },
  flights: {
    // the edit closed before the command answered: the answer is no one's
    check: { ifLeft: 'drop' },
    look: { ifLeft: 'drop' },
  },
  promises: {
    checkTaken: { answered: 'check', why: 'where this one would land always reaches the control, as a level that can be written or one with its reason' },
    lookTaken: { answered: 'look', why: 'the pages read for a token are always said in the bar' },
    asksEnd: { settles: ['checking', 'looking'], why: 'the control never stays on "checking" once the command has answered' },
  },
};

// ── the token a value comes from ────────────────────────────────────────────

/**
 * The token a declared value comes from (`var(--spacing-s4)`), when it is one the project declares: its CSS name, the
 * name the person knows it by, and its kind. `w` is code.js `declaredBy`'s answer for the property, read with the page
 * as it was. → { var, name, kind } or { why }
 */
export function tokenOf(win, w, theme) {
  if (!w || w.inline) return { why: w?.inline ? 'it is set in its style attribute, not from a token' : 'nothing on the page writes it' };
  const m = /var\(\s*(--[\w-]+)\s*[,)]/.exec(w.value ?? '');
  if (!m) return { why: `${w.cls ?? w.selector ?? 'its class'} writes ${w.value} itself, hard-coded, not from a token` };
  const v = m[1];
  if (v === '--spacing') return { why: `${w.cls ?? 'its class'} is a step of Tailwind's spacing unit, not a token of yours` };
  let k;
  if ((k = /^--spacing-([\w-]+)$/.exec(v))) return theme.spacing.some((t) => t.name === k[1]) ? { var: v, name: k[1], kind: 'spacing' } : { why: `--spacing-${k[1]} is not one of your tokens` };
  if ((k = /^--text-([\w-]+)$/.exec(v)) && !/--/.test(k[1])) return theme.text.some((t) => t.name === k[1]) ? { var: v, name: k[1], kind: 'text' } : { why: `text-${k[1]} is Tailwind's own size, not a token of yours` };
  if ((k = /^--font-weight-([\w-]+)$/.exec(v))) return theme.weight.some((t) => t.name === k[1]) ? { var: v, name: k[1], kind: 'weight' } : { why: `font-${k[1]} is Tailwind's own weight, not a token of yours` };
  return { var: v, name: v.replace(/^--/, ''), kind: 'other' };
}

/**
 * Every element on the page a token reaches through a rule that reads it (`.p-s4 { padding: var(--spacing-s4) }`),
 * and the classes those rules are: what the site is searched for. A token written into its classes as a number
 * (Tailwind's `@theme inline`) is read by no rule, and reaches nothing this way.
 */
export function tokenUsers(win, name, host = null) {
  const doc = win.document, re = new RegExp(`var\\(\\s*${name.replace(/[-]/g, '\\-')}\\s*[,)]`), sels = new Set(), classes = new Set();
  const own = (sel) => { const m = /^\.((?:\\.|[^\s.#:[>+~,()\\])+)$/.exec(sel.trim()); return m ? m[1].replace(/\\(.)/g, '$1') : null; };
  const walk = (rules, outer) => {
    for (const r of rules) {
      if (r.selectorText) {
        if (r.style && re.test(r.style.cssText)) { sels.add(r.selectorText); const c = own(r.selectorText); if (c) classes.add(c); }
        if (r.cssRules?.length) walk(r.cssRules, r.selectorText);
        continue;
      }
      // declarations inside a nested block (`md:p-s4`, `hover:`) are the enclosing rule's
      if (r.style && outer && !r.cssRules && re.test(r.style.cssText)) { const c = own(outer); if (c) classes.add(c); continue; }
      if (!r.cssRules) continue;
      // a media block that does not apply now draws nothing now
      if (r.media && !win.matchMedia(r.media.mediaText).matches) continue;
      walk(r.cssRules, outer);
    }
  };
  for (const sheet of doc.styleSheets) { let rules; try { rules = sheet.cssRules; } catch { continue; } walk(rules, null); }
  const els = new Set();
  for (const sel of sels) { let got = []; try { got = doc.querySelectorAll(sel); } catch { continue; } for (const e of got) if (e.getClientRects().length && !(host && (e === host || host.contains(e)))) els.add(e); }
  return { els: [...els], classes: [...classes] };
}

// ── the variant a class comes from ─────────────────────────────────────────

const COMPONENT = new Set([0, 1, 11, 14, 15]);
const propsOf = (el) => {
  const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
  for (let f = k ? el[k] : null; f; f = f.return) if (COMPONENT.has(f.tag)) return f.memoizedProps ?? null;
  return null;
};
/** The className a part's component was given where it is drawn (React's record): '' when it was given none, null when
 *  the record cannot say. */
export const passedClass = (el) => { const p = propsOf(el); return !p ? null : typeof p.className === 'string' ? p.className : p.className == null ? '' : null; };
const PREFER = ['variant', 'size', 'intent', 'tone', 'kind', 'appearance', 'color', 'colour', 'type', 'level'];
/**
 * When the class that writes a value is on only some of what its line draws, it comes from a variant (a cva entry, a
 * lookup, one side of a condition): the parts drawn with it, and the prop that tells them apart, read from React's
 * record of the component that draws them. → { els, prop, value, words } or null
 */
export function variantOf(win, el, cls, name) {
  const at = el.getAttribute('data-plumb-source'); if (!at || !cls) return null;
  const mates = [...win.document.querySelectorAll(`[data-plumb-source="${CSS.escape(at)}"]`)].filter((e) => e.getClientRects().length);
  const withIt = mates.filter((e) => e.classList.contains(cls));
  if (withIt.length === mates.length || !withIt.includes(el)) return null;
  const mine = propsOf(el), rest = mates.filter((e) => !withIt.includes(e)).map(propsOf);
  // a class passed in where the component is drawn is that place's, not a variant's
  if (typeof mine?.className === 'string' && mine.className.split(/\s+/).includes(cls)) return null;
  let prop = null, value;
  if (mine) {
    const keys = Object.keys(mine).filter((k) => k !== 'children' && k !== 'className' && (mine[k] == null || /^(string|number|boolean)$/.test(typeof mine[k])));
    const tells = (k) => withIt.every((e) => propsOf(e)?.[k] === mine[k]) && rest.some((p) => p?.[k] !== mine[k]);
    prop = [...PREFER.filter((k) => keys.includes(k)), ...keys].find(tells) ?? null;
    // a prop none of them passes and some of the others do (the variant's default)
    if (!prop) prop = PREFER.find((k) => withIt.every((e) => !(k in (propsOf(e) ?? {}))) && rest.some((p) => p && k in p)) ?? null;
    // nothing tells them apart: a condition in the code, which the words cannot name
    if (!prop) return { els: withIt, prop: null, value: undefined, words: `every ${name.toLowerCase().replace(/, .*$/, '')} drawn like this one`, kind: 'a condition in its code' };
    value = prop ? mine[prop] : undefined;
  }
  const lower = name.toLowerCase().replace(/, .*$/, ''), said = value === true ? `${prop} ` : typeof value === 'string' || typeof value === 'number' ? `${value} ` : prop ? 'default ' : '';
  return { els: withIt, prop, value, words: `every ${said}${lower}`, kind: prop ? `the ${value === undefined ? 'default' : value} ${prop}` : 'its variant' };
}

// ── what the command is asked ───────────────────────────────────────────────

class Asks {
  #phase = SHAPE_LEVEL.initial;
  #run = 0;
  #scope = new Scope();
  #send(event) {
    const next = SHAPE_LEVEL.states[this.#phase]?.on?.[event];
    if (next) this.#phase = next;
    return !!next;
  }
  #fresh() { this.#scope.end(); this.#scope = new Scope(); }
  #win; #answer;
  constructor(win, { answer }) { this.#win = win; this.#answer = answer; }
  get busy() { return this.#phase === 'checking' || this.#phase === 'looking' ? this.#phase : null; }
  get can() { return typeof this.#win.__plumberWrite === 'function'; }

  /** Where `ask` would land, written nowhere: answered as ('check', key, { ok, why }). */
  async check(key, ask) {
    const lent = this.#win.__plumberWrite; if (!lent || !this.#send('check')) return;
    this.#fresh();
    const scope = this.#scope, run = this.#run, win = this.#win;
    // the command's own answer for where an edit would land, written nowhere: { ok, why, changes: [{ ok, why }] }
    const got = await scope.wait(Promise.resolve(lent({ address: win.location.href, width: win.innerWidth, check: ask })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) { if (!this.#send('failed')) return; this.#fresh(); this.#answer('check', key, { ok: false, why: got?.error ?? 'the command did not answer' }); return; }
    if (!this.#send('checked')) return;
    this.#fresh();
    const c = got.changes?.[0], ok = c ? !!c.ok : !!got.ok;
    // (where its component must be rewritten to take the class: each way, with what every other copy would be drawn
    // with, for the edit to measure before it is offered)
    this.#answer('check', key, ok ? { ok: true, ...(c?.offers?.length ? { offers: c.offers } : {}) } : { ok: false, why: c?.why ?? got.why ?? 'it changes nothing in the code' });
  }

  /** Which of the site's pages use a token: answered as ('look', key, { pages: [{ path, uses }], more }). */
  async look(key, look) {
    const lent = this.#win.__plumberWrite; if (!lent || !this.#send('look')) return;
    this.#fresh();
    const scope = this.#scope, run = this.#run, win = this.#win;
    // the command's answer: { name, pages: [{ path, uses }], unread }
    const got = await scope.wait(Promise.resolve(lent({ address: win.location.href, width: win.innerWidth, look })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) { if (!this.#send('failed')) return; this.#fresh(); this.#answer('look', key, { error: got?.error ?? 'the command did not answer' }); return; }
    if (!this.#send('looked')) return;
    this.#fresh();
    const unread = Array.isArray(got.unread) ? got.unread : got.unread ? [`${got.unread} more not read`] : [];
    this.#answer('look', key, { pages: (got.pages ?? []).map((p) => ({ path: p.path, uses: Number(p.uses) || 0 })), more: unread.map(String) });
  }

  close() {
    if (!this.#send('close')) return;
    this.#run++;
    this.#fresh();
  }
}
export const asks = (win, io) => new Asks(win, io);

// ── the control ─────────────────────────────────────────────────────────────

export const LEVEL_CSS = `${PRIMITIVES_CSS}
  /* where an edit lands: the overlay's segmented control, beside the part in hand */
  .ed-lv { position: absolute; pointer-events: auto; z-index: 2; display: flex; align-items: center; gap: var(--pl-space-2, 4px); padding: 3px; border-radius: 10px;
    background: var(--pl-paper); box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 6px 18px -8px rgb(0 0 0 / .35); }
  .ed-lv .ep.seg { background: var(--pl-bg-inset); }
  .ed-lv .ep .opt { height: 24px; font: 600 11.5px/1 var(--pl-sans, system-ui), sans-serif; padding: 0 9px; }
  .ed-lv .ep .fill { height: 24px; }
  .ed-lv .ep .opt kbd { font: 600 10px/1 var(--pl-mono, ui-monospace), monospace; color: var(--pl-text-secondary); opacity: .8; }
  .ed-lv .ep .opt[data-refused] { color: var(--pl-text-disabled); }
  .ed-lv .ep .opt[data-refused] span { text-decoration: line-through; text-decoration-thickness: 1px; }
  .ed-lv .ep .opt[data-busy] span::after { content: '…'; }
  .ed-follow { border-radius: 3px; box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 70%, transparent), 0 0 0 2px var(--pl-halo); }
  .ed-follow.peek { box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 45%, transparent); border: 1px dashed color-mix(in oklab, var(--pl-instrument) 70%, transparent); }
`;

/**
 * The control: `state` = { level, options: [{ level, label, refused, busy }] }. Drawn into `box` (made once, kept
 * while the part is in hand, so a pointer on it keeps its hover). `on` = { pick(level), peek(level | null) }.
 */
export function levelControl(box, state, on) {
  const steps = state.options.map((o) => ({ token: o.level, label: o.label }));
  box.innerHTML = segments('Where the change lands', { steps, current: state.level });
  const opts = [...box.querySelectorAll('.opt')];
  state.options.forEach((o, k) => {
    const b = opts[k]; if (!b) return;
    const kbd = box.ownerDocument.createElement('kbd'); kbd.textContent = String(k + 1); b.prepend(kbd);
    if (o.refused) { b.dataset.refused = ''; b.title = o.refused; }
    if (o.busy) b.dataset.busy = '';
  });
  bind(box, { pick: (_, i) => on.pick(state.options[i].level), peek: (_, i) => on.peek(state.options[i].level), unpeek: () => on.peek(null) });
  const group = box.querySelector('.ep'); if (group) place(group);
}
