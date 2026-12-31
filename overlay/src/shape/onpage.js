/* ─────────────────────────────────────────────────────────
 * THE READING ON THE PAGE · React Plumber overlay
 * (docs/briefs/shape-engine.md, section 22)
 *
 * One question: what on this page did you not mean? The ground of the answer is the page's own system, which
 * nobody told plumber about, so the lines the page keeps draw in over it as hairlines. The answer is one thing at
 * a time: the miss that weighs most (section 21.23) is the one loud thing, in coral, and the arrows walk the rest in
 * that order. Pointing at it brings one pill, beside it. Pressing it plays the fix as a change moves (the
 * overlay's spring and beats): the thing goes onto its line, the mark turns sky. The move is made the way it would
 * be written: by the one declaration that puts the thing right (code.js), set to a value the page already has. It
 * is a preview and nothing is written to a file.
 *
 *  const view = await shapeView(window)   reads nothing yet; fetches the overlay's tokens once
 *  await view.open()  wait for the page to rest, read it, draw its lines, light the first miss → { lines, misses }
 *  view.step(+1|-1)   the next or the last miss, by what it weighs
 *  view.press()       play the fix of the lit miss as a preview; again, to put it back
 *  view.close()       everything this drew and moved is taken back
 *  view.current       the lit miss in plain words, for a bar to say: { words, value, sure, code, at, seen, moved }
 *                     `code`: the declaration that puts it right, and the rule that wrote it
 *  view.tidy()        the page drawn with the tidier sheet (section 34), as a preview; again, to put it back
 *  view.eye()         where the eye goes on the first screen, numbered, and the main action; again, to put it away
 *  view.larger()      the browser's text size set to 24px, headings no larger than the body ringed (section 36)
 *  view.narrow()      the window at a phone's width, read again there (section 36); both need the command's window
 *  view.contrast()    text under the contrast WCAG 1.4.3 asks, ringed (section 41)
 *  view.spaces()      elements whose code writes a space off the page's spacing step, ringed (section 41)
 *  view.roles()       every piece of text outlined in its role's hue, with a legend (section 42)
 *  view.first()       what to fix first (story.js), one finding at a time: lit, its change played, said in the bar
 *  view.write()       the tidy written into the code by the command; view.undo() takes it back
 *  view.edit()        edit on the page (edit.js): a part's padding, gaps, edges and type changed by hand, each value
 *                     landing on the page's own steps; W writes them, U takes them back; again, to put the page back
 *  Keys while open: → and ← step, Enter presses, F what to fix first, T tidies, E shows the eye, C contrast, L larger
 *  text, N a phone's width, Esc closes. In tidy and fix first, W writes the tidy into the code (the command lends
 *  `__plumberWrite`); once written, U takes it back. A miss that is off the
 *  screen is gone to first.
 *  Pointing at any piece of text shows what a designer calls it (Section heading, Body text, Nav link) and outlines the
 *  pieces drawn alike. Holding Shift over any part says in the bar its name, the component it is in, how many the page
 *  draws alike and the component's parts ("Figure, in a Stat card · 4 alike · Label, Figure, Delta"); the bar's hover
 *  says why (names.js).
 *
 * What is drawn: the page's lines in the instrument hue with the halo every plumber line has; a line more things
 * keep is stronger; a middle line is dashed. The lit miss: its own edge in coral beside the line it misses, or a
 * dashed ring for a size or a space. A thing drawn like others that do something else gets the ring, and the
 * things it is drawn like get a quiet outline, so it is read against them. One line is drawn for each set of things, and no line runs across words. No label sits on any line (visual, not labels), and no bits are shown.
 * Reduced motion: lines and moves appear at once.
 * ───────────────────────────────────────────────────────── */
import { survey } from './survey.js';
import { slip, offLine, offStep } from './chance.js';
import { rowLine } from './rows.js';
import { folds } from './roles.js';
// what a designer calls each part and component (names.js): said on every pill, in the legend and, with Shift held, in the bar
import * as NAMES from './names.js';
// What to fix first (story.js) is loaded when a view is made, by either door: `shapeView` (plumber shape --live) or
// `shapeViewWith` (the installed overlay, which serves story.js and pull.js beside the view, src/hosts/client.ts).
let STORY = null, storyLoad = null;
const loadStory = () => (storyLoad ??= import('./story.js').then((m) => { STORY = m; }, () => {}));
// Three layouts for a part of the page (layouts.js, G) is loaded the same way, by either door
let LAYOUTS = null, layoutsLoad = null;
const loadLayouts = () => (layoutsLoad ??= import('./layouts.js').then((m) => { LAYOUTS = m; }, () => {}));
// Edit on the page (edit.js, M) is loaded the same way
let EDIT = null, editLoad = null;
const loadEdit = () => (editLoad ??= import('./edit.js').then((m) => { EDIT = m; }, () => {}));
// What each part does when things change (holds.js, H) is loaded the first time it is asked for: it is large, and
// most visits never press it
let HOLDS = null;
const loadHolds = () => (HOLDS ? Promise.resolve(HOLDS) : import('./holds.js').then((m) => (HOLDS = m)));
import { Scope } from '../scope.js';
import { LANGUAGE_CSS } from '../language.js';
import { BEAT, SPRING } from '../motion-beats.js';

/** @machine */
export const SHAPE_VIEW = {
  id: 'shape-view',
  owner: 'ShapeView',
  field: '#phase',
  token: '#run',
  initial: 'off',
  states: {
    // A mode's key takes you straight into it from another mode (no need to leave the one you are in first); a mode's
    // own key takes you back to the page. Larger text and a phone's width change the window, and are left by their own key.
    off:       { on: { open: 'resting' }, ignores: ['rested', 'close', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // waiting for the page to come to rest: a page read while it fades in is read wrong
    resting:   { flight: 'rest', on: { rested: 'shown', close: 'off' }, ignores: ['open', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    shown:     { on: { layouts: 'picking', press: 'moved', step: 'shown', reread: 'shown', tidy: 'tidied', eye: 'eyed', larger: 'growing', narrow: 'narrowing', faint: 'faint', spaces: 'spaced', roles: 'roled', first: 'first', close: 'off', edit: 'editing', resume: 'written', holds: 'holding' }, ignores: ['open', 'rested', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'heard'] },
    moved:     { on: { press: 'shown', step: 'shown', close: 'off' }, ignores: ['open', 'rested', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // every piece of text outlined in the hue of the role it plays, with a legend (section 42)
    roled:     { on: { layouts: 'picking', roles: 'shown', close: 'off', spaces: 'spaced', faint: 'faint', tidy: 'tidied', first: 'first', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // the elements whose code writes a space off the page's own spacing step, ringed (section 41)
    spaced:    { on: { layouts: 'picking', spaces: 'shown', close: 'off', roles: 'roled', faint: 'faint', tidy: 'tidied', first: 'first', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // the text drawn fainter than WCAG 1.4.3 asks, ringed where it is (section 41)
    faint:     { on: { layouts: 'picking', faint: 'shown', close: 'off', roles: 'roled', spaces: 'spaced', tidy: 'tidied', first: 'first', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // the page drawn with the tidier sheet (section 34): every look drawn once or twice takes the style of its role
    // it is nearest to, as a preview. W writes it into the code
    tidied:    { on: { layouts: 'picking', tidy: 'shown', eye: 'eyed', first: 'first', write: 'writing', undo: 'undoing', close: 'off', roles: 'roled', spaces: 'spaced', faint: 'faint', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'wrote', 'failed', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // what to fix first (story.js): one finding at a time, lit on the page with its change played as a preview;
    // → and ← walk the list, Enter puts the change back and plays it again, W writes the tidy into the code
    first:     { on: { layouts: 'picking', first: 'shown', step: 'first', press: 'first', tidy: 'tidied', write: 'writing', undo: 'undoing', close: 'off', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'reread', 'changed', 'wrote', 'failed', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // where the eye goes on the first screen, numbered, and the page's main action (section 34)
    eyed:      { on: { layouts: 'picking', eye: 'shown', tidy: 'tidied', close: 'off', roles: 'roled', spaces: 'spaced', faint: 'faint', first: 'first', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // the browser's own text size set larger, as a person can set it (section 36): waiting for the page to take it,
    // then the headings that no longer read as headings ringed
    growing:   { flight: 'grow', on: { changed: 'larger', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    larger:    { on: { larger: 'shown', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // the window as wide as a phone (section 36): the page read again there, its lines and misses drawn
    narrowing: { flight: 'shrink', on: { changed: 'narrow', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    narrow:    { on: { narrow: 'shown', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // the tidy being written into the code by the command (src/shape-write.ts), through the function it lends
    writing:   { flight: 'write', on: { wrote: 'written', failed: 'shown', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // written: the bar says what was and was not; once the dev server's update has landed the page is read again
    // and what changed is outlined. U takes it back
    written:   { on: { layouts: 'picking', settled: 'written', undo: 'undoing', tidy: 'tidied', first: 'first', close: 'off', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undone', 'picked', 'laid', 'resume', 'heard'] },
    // the write being taken back, as plumber fix --undo does (src/cli-apply.ts)
    undoing:   { flight: 'undo', on: { undone: 'shown', failed: 'written', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'undo', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds', 'heard'] },
    // three layouts for a part of the page (layouts.js): pointing outlines the component under the pointer, a click
    // picks it; G again, or Esc, goes back to the page
    picking:   { on: { layouts: 'shown', picked: 'laying', close: 'off', tidy: 'tidied', first: 'first', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'laid', 'resume', 'heard'] },
    // the arrangements made and judged on the page itself; the bar says so while it works
    laying:    { flight: 'lay', on: { laid: 'laid', failed: 'picking', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'undo', 'undone', 'settled', 'layouts', 'picked', 'edit', 'resume', 'holds', 'heard'] },
    // one of the three played on every copy: ← → the others, Enter keeps it, W writes it into the code
    laid:      { on: { step: 'laid', press: 'kept', layouts: 'shown', write: 'writing', close: 'off', tidy: 'tidied', first: 'first', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'reread', 'changed', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // the page kept on the chosen one: W writes it, Enter or an arrow goes back to choosing, Esc puts the page back
    kept:      { on: { press: 'laid', step: 'laid', layouts: 'shown', write: 'writing', close: 'off', tidy: 'tidied', first: 'first', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', edit: 'editing', holds: 'holding' }, ignores: ['open', 'rested', 'reread', 'changed', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // edit on the page (edit.js): point at a part and click it; drag its padding, its gaps or its edge, or step its
    // type with ↑ ↓, each value landing on the page's own steps; W writes the changes, Esc or M puts the page back
    editing:   { on: { edit: 'shown', write: 'writing', close: 'off', layouts: 'picking', tidy: 'tidied', first: 'first', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', larger: 'growing', narrow: 'narrowing', holds: 'holding' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'changed', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
    // what each part does when things change (holds.js, H): the page is pushed (a phone's width, larger text, its own
    // content longer, its lists at none, one and many) and read; then ← → walk what broke, each shown on the page
    holding:   { flight: 'hold', on: { heard: 'held', failed: 'shown', close: 'off' }, ignores: ['open', 'rested', 'press', 'step', 'reread', 'tidy', 'eye', 'larger', 'narrow', 'changed', 'faint', 'spaces', 'roles', 'first', 'write', 'wrote', 'undo', 'undone', 'settled', 'layouts', 'picked', 'laid', 'edit', 'resume', 'holds'] },
    held:      { on: { holds: 'shown', step: 'held', close: 'off', tidy: 'tidied', first: 'first', roles: 'roled', spaces: 'spaced', faint: 'faint', eye: 'eyed', layouts: 'picking', edit: 'editing', larger: 'growing', narrow: 'narrowing' }, ignores: ['open', 'rested', 'press', 'reread', 'changed', 'write', 'wrote', 'failed', 'undo', 'undone', 'settled', 'picked', 'laid', 'resume', 'heard'] },
  },
  flights: {
    rest: { ifLeft: 'drop' }, grow: { ifLeft: 'drop' }, shrink: { ifLeft: 'drop' },
    // closed while the command writes: the write still lands, and the command says it in the terminal with its undo
    write: { ifLeft: 'drop' },
    undo: { ifLeft: 'drop' },
    // left while the arrangements are judged: nothing is shown, and the page is as it was
    lay: { ifLeft: 'drop' },
    // left while the parts are pushed: holds.js puts the window back itself, and nothing is said
    hold: { ifLeft: 'drop' },
  },
  promises: {
    writeTaken: { answered: 'write', why: 'a write that came back is always said in the bar, with what was and was not written' },
    undoTaken: { answered: 'undo', why: 'a take-back that came back is always said in the bar' },
    writingEnds: { settles: ['writing', 'undoing'], why: 'the bar never stays on "Writing" once the command has answered' },
    layingEnds: { settles: ['laying'], why: 'the bar never stays on "Finding three layouts" once they are judged' },
    holdingEnds: { settles: ['holding'], why: 'the bar never stays on "Pushing each part" once the reading has come back' },
  },
};

const LEAST = 3; // a line fewer than three things keep is two things that happen to agree (the engine's own number)
const CSS = `
  :host { all: initial; }
  .layer { position: absolute; left: 0; top: 0; pointer-events: none; }
  .ln, .own, .to { position: absolute; background: var(--c); box-shadow: 0 0 0 1px var(--pl-halo); }
  .ln { --c: var(--pl-instrument); width: 1px; transform-origin: top; }
  /* the lines draw in once, when the view opens, a few at a time; a page read again is redrawn with no show */
  .layer[data-opening] .ln { animation: draw ${BEAT.in}ms ease-out both; animation-delay: calc(min(var(--k), 8) * 24ms); }
  .ln[data-type="middle"] { background: none; box-shadow: none; border-left: 1px dashed var(--pl-instrument); }
  .to { --c: var(--pl-instrument); }
  .own { --c: var(--pl-off); outline: 1px solid var(--c); transition: outline-color ${BEAT.out}ms, translate ${BEAT.move}ms ${SPRING}, background-color ${BEAT.out}ms; }
  .ring { position: absolute; box-sizing: border-box; border: 1px dashed var(--pl-off); border-radius: 4px; box-shadow: 0 0 0 1px var(--pl-halo); transition: border-color ${BEAT.out}ms; }
  .kin { position: absolute; box-sizing: border-box; border-radius: 3px; box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 55%, transparent); pointer-events: none; }
  .like { position: absolute; box-sizing: border-box; border: 1px solid var(--pl-instrument); border-radius: 4px; opacity: .55; }
  .layer[data-landed] .own { --c: var(--pl-instrument); }
  .layer[data-landed] .ring { border-color: var(--pl-instrument); }
  .hit { position: absolute; pointer-events: auto; cursor: pointer; background: none; border: 0; padding: 0; border-radius: 4px; }
  .hit:focus-visible { outline: 2px solid var(--pl-border-focus, var(--pl-instrument)); outline-offset: 3px; }
  .pl-pill { position: absolute; opacity: 0; transition: opacity ${BEAT.out}ms; }
  .layer[data-point] .pl-pill { opacity: 1; }
  /* the tidier sheet: what took a style is outlined in the instrument hue, what is left is ringed in coral */
  .fold { position: absolute; box-sizing: border-box; border-radius: 3px; box-shadow: 0 0 0 1px var(--pl-instrument), 0 0 0 2px var(--pl-halo); }
  /* the roles view: each piece outlined in its role's hue; the legend a row of the overlay's pills */
  .rl { position: absolute; box-sizing: border-box; border-radius: 3px; box-shadow: 0 0 0 1.5px var(--c), 0 0 0 2.5px var(--pl-halo); }
  .rl.dash { box-shadow: 0 0 0 1px var(--pl-halo); border: 1.5px dashed var(--c); }
  .off { position: absolute; box-sizing: border-box; border: 1px dashed color-mix(in oklab, var(--pl-instrument) 55%, transparent); border-radius: 4px; }
  .left { position: absolute; box-sizing: border-box; border: 1px dashed var(--pl-off); border-radius: 4px; box-shadow: 0 0 0 1px var(--pl-halo); }
  /* the eye's stops, numbered in the order the eye would jump; the main action outlined */
  .stop { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; display: grid; place-items: center; background: var(--pl-sky); color: var(--pl-sky-on); font: 600 12px/1 var(--pl-font-ui, system-ui); box-shadow: 0 0 0 2px var(--pl-halo); }
  .act { position: absolute; box-sizing: border-box; border: 2px solid var(--pl-mint); border-radius: 6px; box-shadow: 0 0 0 1px var(--pl-halo); }
  /* The one bar (docs/design/one-bar.md, docs/briefs/one-surface.md): the overlay's single surface, where Blueprint's
     bar sits, in its card. Its line says what is happening; each mode is an Action with its key; Close Esc at the end.
     It grows upward (.open) for what a mode lists. Nothing else of the view is placed at the foot. */
  .hud { position: absolute; left: 0; top: 0; pointer-events: none; }
  .bar { position: fixed; left: 50%; bottom: var(--lift, 72px); translate: -50% 0; max-width: min(720px, calc(100vw - 32px)); box-sizing: border-box; pointer-events: auto;
    background: var(--pl-paper); border-radius: 25px; box-shadow: var(--pl-shadow-card); color: var(--pl-ink); font: 13px/1.35 var(--pl-sans, system-ui), sans-serif;
    transition: border-radius ${BEAT.out}ms; }
  .bar .line { display: flex; align-items: center; gap: 10px; height: 54px; padding: 0 8px 0 18px; }
  .bar .status { display: inline-flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 auto; }
  .bar .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--pl-sky); }
  .bar .dot[data-hue="coral"] { background: var(--pl-coral); } .bar .dot[data-hue="mint"] { background: var(--pl-mint); }
  .bar .dot[data-hue="butter"] { background: var(--pl-butter-line); }
  .bar .head { font: 600 13.5px/1.3 var(--pl-sans); color: var(--pl-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 62ch; }
  .bar .modes { display: flex; gap: 2px; flex: none; }
  .bar .pl-act { height: 30px; padding: 0 9px; font-size: 12.5px; }
  /* Each mode is its key: a row of key caps, the name said in the line on pointing (feedback before the click), and
     the mode that is on wears its name. Named in full, nine modes made the bar wider than 720px. */
  .bar .key { min-width: 30px; padding: 0 4px; justify-content: center; gap: 6px; }
  .bar .key > span { display: none; }
  .bar .key[aria-pressed="true"] { padding: 0 6px 0 10px; } .bar .key[aria-pressed="true"] > span { display: inline; }
  .bar .key.quiet { background: none; box-shadow: none; }
  .bar .key.quiet:hover { background: var(--pl-bg-surface-hover); }
  .bar .key kbd { min-width: 22px; height: 22px; margin: 0; }
  .bar .key.quiet kbd { color: var(--pl-ink-2); }
  /* short of room, the mode that is on gives up its name before the line gives up words: the line says what it shows */
  .bar.tight .key[aria-pressed="true"] { padding: 0 4px; } .bar.tight .key[aria-pressed="true"] > span { display: none; }
  @media (pointer: coarse) { .bar .key > span { display: inline; } }
  /* on: the action's own pink, not the paper the design system's pressed state settles to */
  .bar .pl-act[aria-pressed="true"]:not(.quiet) { background: var(--pl-action-soft); color: var(--pl-on-action); box-shadow: none; }
  /* the one thing to do in a mode (Write, Take back): the pink action, there only while it can be done */
  .bar .do[hidden] { display: none; }
  .bar .open { display: none; flex-wrap: wrap; gap: 6px; padding: 14px 18px 0; max-width: 640px; }
  .bar[data-open] { border-radius: 20px; } .bar[data-open] .open { display: flex; }
  .bar .open .pl-pill { position: static; opacity: 1; transition: background-color ${BEAT.out}ms, color ${BEAT.out}ms; }
  /* an edit's changes, one pill each: cut at the bar's edge rather than running past it */
  .bar .open .pl-pill.change { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; line-height: 20px; }
  .bar .open .title { flex-basis: 100%; font: 600 14px/1.35 var(--pl-sans); color: var(--pl-ink); text-wrap: pretty; }
  .bar .open .note { flex-basis: 100%; font: 12.5px/1.4 var(--pl-sans); color: var(--pl-ink-2); }
  .bar .sw { display: inline-block; width: 10px; height: 10px; border-radius: 3px; box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--pl-ink) 22%, transparent); }
  /* a phone's width: the line on top, the keys in a row under it */
  @media (max-width: 600px) {
    .bar { width: calc(100vw - 32px); }
    .bar .key[aria-pressed="true"] { padding: 0 4px; } .bar .key[aria-pressed="true"] > span { display: none; }
    .bar .line { flex-wrap: wrap; height: auto; row-gap: 4px; column-gap: 6px; padding: 10px 8px 8px 16px; }
    /* the keys, Write and Close share one row: smaller caps, and Write keeps its word (it says what it does) */
    .bar .key { min-width: 24px; height: 28px; padding: 0 1px; } .bar .key kbd { min-width: 20px; height: 20px; }
    .bar .modes { gap: 1px; } .bar .do { height: 28px; padding: 0 8px; } .bar .do kbd { display: none; }
    .bar .status { flex-basis: 100%; } .bar .head { max-width: none; } .bar .modes { flex: 1 1 auto; flex-wrap: wrap; }
  }
  /* written: what the dev server's update changed, outlined in mint (done, saved) */
  .done { position: absolute; box-sizing: border-box; border-radius: 3px; box-shadow: 0 0 0 1.5px var(--pl-mint), 0 0 0 2.5px var(--pl-halo); }
  /* the layouts: the component in hand outlined in the instrument's hue, its copies quietly */
  .pick { position: absolute; box-sizing: border-box; border-radius: 6px; box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 0 0 2.5px var(--pl-halo); transition: opacity ${BEAT.out}ms; }
  .named { position: absolute; box-sizing: border-box; border-radius: 4px; pointer-events: none; box-shadow: 0 0 0 1.5px var(--pl-instrument), 0 0 0 2.5px var(--pl-halo); }
  .named.copy { box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 55%, transparent); }
  .pick.copy { box-shadow: 0 0 0 1px color-mix(in oklab, var(--pl-instrument) 55%, transparent); }
  .layer[data-mode]:not([data-mode="narrow"]) :is(.ln, .own, .to, .ring, .like, .hit, .pl-pill:not(.role)) { display: none; }
  /* a break, under the condition that broke it: the one loud thing, in the colour of "this is wrong" */
  .brk { position: absolute; box-sizing: border-box; border: 2px solid var(--pl-off); border-radius: 5px; box-shadow: 0 0 0 1.5px var(--pl-halo); pointer-events: none; }
  .fold, .left, .stop, .act, .done, .pick { animation: come ${BEAT.in}ms ease-out both; }
  @keyframes come { from { opacity: 0; } }
  @keyframes draw { from { scale: 1 0; opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .layer[data-opening] .ln, .fold, .left, .stop, .act, .done, .pick { animation: none; } .own, .ring, .pl-pill { transition: none; } }
`;
// In the overlay the bar is the one the other tabs wear (surface.js): the words above, the controls on the line below
const SURFACE_BAR = `
  .bar.one { width: min(720px, calc(100vw - 32px)); bottom: max(var(--pl-space-6, 24px), var(--lift, 0px)); border-radius: 22px; }
  .bar.one .words { display: grid; gap: 3px; padding: 13px 18px 3px; }
  .bar.one .status { align-items: baseline; } .bar.one .dot { translate: 0 -1px; }
  .bar.one .head { max-width: none; white-space: normal; font: 700 15px/20px var(--pl-round, var(--pl-sans)); text-wrap: pretty; }
  .bar.one .head > span:not(:first-child) { margin-left: 8px; } .bar.one .head > span:not(:first-child) { font: 500 13px/18px var(--pl-sans); color: var(--pl-ink-2); }
  .bar.one .line { height: 54px; padding: 0 8px; flex-wrap: nowrap; }
  .bar.one .modes { flex: 1 1 auto; justify-content: flex-end; gap: 2px; }
  .bar.one .key { min-width: 32px; height: 32px; padding: 0 7px; border-radius: 10px; }
  .bar.one .key i { display: block; width: 18px; height: 18px; } .bar.one .key i svg { display: block; width: 100%; height: 100%; overflow: visible; }
  .bar.one .key[aria-pressed="true"] { padding: 0 11px 0 8px; }
  .bar.one .open { padding: 10px 18px 0; max-width: none; }
  .bar.one[data-open] { border-radius: 22px; }
  @media (max-width: 600px) { .bar.one .line { padding: 0 8px; } .bar.one .key[aria-pressed="true"] { padding: 0 7px; } }
  @media (max-width: 440px) { .bar.one .line { flex-wrap: wrap; height: auto; padding: 6px 8px 8px; } .bar.one .modes { justify-content: flex-start; } }
`;
// what each mode wears there: a toy, with its name on pointing. Text too faint to read, each part pushed, what to fix
// first and changing a part by hand are done elsewhere (Fix, Break it, Alt+click), so they are not offered twice
const MODE_TOY = { tidy: 'type', layouts: 'grid', roles: 'tag', eye: 'search', spaces: 'gap' };
const px = (v) => `${Math.round(v * 10) / 10}px`;
// each mode's name and what it shows, said in the bar's line when its key is pointed at (feedback before the click)
const MODE_WORDS = {
  first: ['Fix first', 'what to fix first, one at a time, with its change played'],
  layouts: ['Layouts', 'three other ways to lay out a card, a row or a header, from this page\'s own spaces and lines'],
  edit: ['Edit', 'change a part\'s padding, gaps and type by hand, every value landing on this page\'s own steps'],
  tidy: ['Tidy', 'the page drawn with fewer styles, as a preview'],
  roles: ['Roles', 'every piece of text outlined in the colour of its role'],
  eye: ['Eye', 'where the eye goes first on this screen'],
  contrast: ['Contrast', 'text fainter than WCAG 1.4.3 asks'],
  spaces: ['Spaces', 'spaces written off the page\'s own step'],
  larger: ['Larger text', 'the page with the browser\'s text set to 24px'],
  narrow: ['Phone', 'the page at a phone\'s width'],
  holds: ['Holds', 'each part pushed by a phone\'s width, larger text and its own content, and what breaks'],
  close: ['Close', 'puts the page back as it was'],
};
// A line along a left or right edge is drawn just outside it, so the hairline and its halo never sit on the first
// or last letter: two pixels to the left of a left edge, two to the right of a right one. A middle is where it is.
const OUT = { start: -2, middle: 0, end: 1, 'left edge': -2, 'right edge': 1, top: -2, bottom: 1 };

class ShapeView {
  #phase = SHAPE_VIEW.initial;
  #run = 0; // one opening of the view: closing moves it on, and a wait that ends after that is no one's
  #scope = new Scope();
  #send(event) {
    const next = SHAPE_VIEW.states[this.#phase]?.on?.[event];
    if (next) this.#phase = next;
    return !!next;
  }
  // called right after every send that moved the state: the state that was left takes what it started with it
  #fresh() { this.#scope.end(); this.#scope = new Scope(); }
  #win; #tokens; #host = null; #layer = null; #misses = []; #at = 0; #lines = 0; #undo = null; #solid = []; #words = [];
  #seenTo = 0;  // how far down the page has been on screen: ground seen for the first time may have just been drawn
  #roles = new Map(); // each piece of text's element → { role, size }, and each role → its elements
  #byRole = new Map(); #pointed = null;
  #last = null; // the last reading
  #names = {};  // what naming a part needs from the last reading: the body's size, the engine's flags (names.js contextOf)
  #over = null; // the element the pointer was last over, named when Shift is pressed without moving
  #explained = null; // the element the bar is naming while Shift is held, so a still pointer is not named again
  #hud = null;  // the words at the foot of the window, above the marks
  #one = null;  // the one bar: { el, head, dot, open, modes: Map(id → button), close }
  #spaceOf = new Map(); // in the spaces view: each element off the step → its property and value
  #bar = 0;     // how tall the bar is that the page keeps at the top of the window as it scrolls (a sticky header)
  #folds = [];  // the looks drawn once or twice, and the style of their role each would take (roles.js)
  #code = new Map(); // each piece a fold restyles → what changes in its code, and the rule that writes it now
  #sizes = new Map(); // each role's size as the page was opened, to tell which do not grow with the text
  #texts = new Set(); // the words of every block of text at the window's own width, to tell what a phone loses
  #eye = null;  // where the eye goes on the first screen, from the command's pixels (run.js seenAt), or none
  #moves = 0;   // scrolls, resizes and changes to the page so far: only the last of a burst reads the page again
  #count = 0;   // how many elements the page had when it was last read
  #onClose = null; // who opened the view, told when it closes (the overlay brings its dock back)
  #found = [];  // what to fix first (story.js `first`), each with its family of folds when it is one (story.js `drift`)
  #fx = 0;      // the finding lit
  #piece = null; // the lit finding's pieces on the page and the declarations that preview its change
  #story = null; // the page as one description, as last ranked
  #said = ['', 'sky']; // what the bar's line says, put back after pointing at a key
  #wrote = null; // the last write: { edits, files, skipped, id }
  #before = null; // the page's looks just before a write: each piece's look, to outline what the update changed
  // `surface`: the overlay's one bar (surface.js), handed in: its tabs and frame, and the toys its modes wear. Without it
  // (plumber shape --live) the view is on its own, and its bar has every mode as a key
  #surface = null;
  constructor(win, tokensCss, eye = null, onClose = null, surface = null) { this.#win = win; this.#tokens = tokensCss; this.#eye = eye; this.#onClose = onClose; this.#surface = surface; }
  /** The bar's element while the view is open. */
  get bar() { return this.#one?.el ?? null; }
  /** The tabs drawn again (another tab learnt how many things it has). */
  retab() { const t = this.#one?.el.querySelector('.ptabs'); if (t && this.#surface) this.#surface.keep(this.#one.el, () => { t.outerHTML = this.#surface.tabs('shape'); }); }

  /** Read the page and draw it, once it has come to rest. Resolves with what was found, as plain data. */
  async open() {
    if (!this.#send('open')) return { lines: this.#lines, misses: this.#misses.length };
    this.#fresh();
    this.#at = 0;
    // Anything moving that will stop (a fade, a slide coming in) is waited for, twenty seconds at most, as the
    // command waits. Closed meanwhile, the wait never ends and nothing below runs.
    const scope = this.#scope, until = Date.now() + 20000, run = this.#run;
    const moving = () => this.#win.document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
    await scope.wait(new Promise((done) => { const look = () => (moving() && Date.now() < until ? scope.timeout(look, 100) : done()); look(); }));
    if (run !== this.#run) return { lines: 0, misses: 0 };
    this.#draw();
    this.#send('rested'); this.#fresh();
    this.#light();
    return { lines: this.#lines, misses: this.#misses.length };
  }

  // read the page and draw its lines: on opening, and again when the page has drawn more
  #draw() {
    // The page is read from its top, as the command reads it: what the reading measures is where things are on the
    // screen, so a page read half-way down gives places that are off by how far it was scrolled. The jump there and
    // back happens inside one task and is never drawn.
    const win = this.#win, doc = win.document, was = [win.scrollX, win.scrollY];
    win.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    let reading; try { reading = survey(win, win.location.host, { live: true }); } finally { win.scrollTo({ left: was[0], top: was[1], behavior: 'instant' }); }
    this.#misses = weigh(reading);
    // the pieces drawn exactly alike are the ones outlined: all the links of a page are one role and many looks
    this.#roles = new Map((reading.roleEls ?? []).map((x) => [x.el, x])); this.#byRole = new Map();
    for (const x of reading.roleEls ?? []) (this.#byRole.get(x.look) ?? this.#byRole.set(x.look, []).get(x.look)).push(x.el);
    this.#folds = folds(reading.roles?.list ?? []);
    this.#code = new Map((reading.folds ?? []).flatMap((f) => (f.els ?? []).map((el) => [el, f.changes])));
    if (this.#phase !== 'narrowing' && this.#phase !== 'narrow') { this.#sizes = new Map((reading.roles?.list ?? []).map((r) => [r.name, r.size])); this.#texts = new Set((reading.shape?.texts ?? []).filter(Boolean)); }
    this.#last = reading;
    try { this.#names = NAMES.contextOf(reading); } catch { this.#names = {}; }
    const host = doc.createElement('div'), root = host.attachShadow({ mode: 'open' });
    host.setAttribute('data-plumber-shape', '');
    host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
    // two layers: the marks, on the page and moving with it, and above them the words at the foot of the window
    root.innerHTML = `<style>${this.#tokens}${LANGUAGE_CSS}${CSS}${this.#surface ? this.#surface.css + SURFACE_BAR : ''}</style><div class="layer"></div><div class="hud"></div>`;
    this.#layer = root.querySelector('.layer'); this.#hud = root.querySelector('.hud');
    if (!this.#host) this.#layer.setAttribute('data-opening', '');
    this.#solid = reading.solid ?? [];
    // every line of words where the page draws it now, a box a line (the reading's boxes are its units, and a line
    // drawn between two of them can still pass between two words of one sentence)
    this.#words = wordLines(win, host);
    // A line a person sees runs between neighbours. The reading's lines are every place three or more things share,
    // anywhere on the page, and some join a word in the header to an icon far below it. So each line is cut into
    // runs of things with nothing standing between one and the next (no words and no picture that is not its
    // own), and a run of fewer than three is not a line.
    const runs = [];
    for (const l of reading.recipe.lines.at.filter((x) => x.things >= LEAST)) {
      const all = (l.members ?? []).map((id, k) => ({ id, from: l.spans[k][0], to: l.spans[k][1] })).sort((a, b) => a.from - b.from);
      let run = [];
      const end = () => { if (run.length >= LEAST) runs.push({ type: l.type, x: l.x, things: run.length, from: run[0].from, to: Math.max(...run.map((m) => m.to)), set: new Set(run.map((m) => m.id)) }); run = []; };
      for (const m of all) { if (run.length && this.#blocked(l.x, Math.max(...run.map((r) => r.to)), m.from)) end(); run.push(m); }
      end();
    }
    // One line for each set of things. A column of icons keeps a left edge, a middle and a right edge, and they are
    // the same things three times; a column of numbers set to the right keeps its right edge, and the left edges
    // of its two-digit numbers are only how wide two digits are. The line most things keep is drawn, and a line is
    // not drawn when most of its things already keep one line that is (where two tie, the left edge, then the
    // middle).
    const order = { start: 0, middle: 1, end: 2 }, kept = [];
    for (const l of runs.sort((a, b) => b.things - a.things || order[a.type] - order[b.type])) if (!kept.some((k) => [...l.set].filter((i) => k.set.has(i)).length * 2 > l.set.size)) kept.push(l);
    const most = Math.max(1, ...kept.map((l) => l.things));
    this.#lines = kept.length;
    kept.forEach((l, k) => {
      for (const [from, to] of this.#clear('y', l.x, l.from, l.to)) {
        const e = doc.createElement('div'); e.className = 'ln'; e.dataset.type = l.type;
        e.style.cssText = `left:${px(l.x + OUT[l.type])};top:${px(from)};height:${px(to - from)};opacity:${(0.25 + 0.6 * (l.things / most)).toFixed(2)};--k:${k}`;
        this.#layer.append(e);
      }
    });
    this.#one = this.#makeBar(doc); this.#rest();
    // A bar the page keeps at the top of the window (a sticky or fixed header) covers what scrolls under it, and a
    // mark drawn there would sit on the bar's words: the marks are cut off under it while the page is scrolled.
    this.#bar = Math.max(0, ...[...doc.querySelectorAll('body *')].filter((e) => { const s = win.getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') return false; const r = e.getBoundingClientRect(); return r.top <= 2 && r.height > 0 && r.height < win.innerHeight / 3 && r.width > win.innerWidth / 2; }).map((e) => e.getBoundingClientRect().bottom));
    this.#host?.remove();
    if (this.#surface?.scheme) host.setAttribute('data-scheme', this.#surface.scheme()); // the page's own ground, as the other tabs read it
    doc.documentElement.append(host); this.#host = host;
    this.#clip();
    this.#seenTo = Math.max(this.#seenTo, was[1] + win.innerHeight);
    this.#count = doc.querySelectorAll('body *').length;
  }

  /** The next (+1) or the last (-1) miss, by what it weighs. A preview in play is put back first. */
  step(by = 1) {
    // in what holds, the arrows walk what broke, each put back on the page under its condition
    if (this.#phase === 'held') {
      if (!this.#hd?.items.length || !this.#send('step')) return this.current;
      this.#fresh(); this.#showHold(this.#hd.k + by);
      return this.current;
    }
    // in the layouts, the arrows play the next of the three, from the one on the page
    if (this.#phase === 'laid' || this.#phase === 'kept') {
      if (!this.#lay?.picks.length || !this.#send('step')) return this.current;
      this.#fresh(); this.#showLayout(this.#lay.k + by);
      return this.current;
    }
    // in what to fix first, the arrows walk its list: the change in play is put back, the next finding lit and played
    if (this.#phase === 'first') {
      if (!this.#found.length || !this.#send('step')) return this.current;
      this.#fresh(); this.#restore();
      this.#fx = (this.#fx + by + this.#found.length) % this.#found.length;
      this.#showFinding();
      return this.current;
    }
    if (!this.#misses.length || !this.#send('step')) return this.current;
    this.#fresh();
    this.#restore();
    this.#at = (this.#at + by + this.#misses.length) % this.#misses.length;
    if (this.#surface) this.#rest(); // the one bar names the thing that is lit
    this.#light();
    this.#layer.setAttribute('data-point', '');
    this.#reveal();
    return this.current;
  }

  /** Play the lit miss's fix as a preview, or put it back. */
  press() {
    // in the layouts, Enter keeps the page on the one shown; again, back to choosing
    if (this.#phase === 'laid' || this.#phase === 'kept') {
      if (!this.#lay?.picks.length || !this.#send('press')) return this.current;
      this.#fresh(); this.#showLayout(this.#lay.k, false);
      return this.current;
    }
    // in what to fix first, Enter puts the lit finding's change back, and again plays it
    if (this.#phase === 'first') {
      if (!this.#piece || !this.#send('press')) return this.current;
      this.#fresh();
      if (this.#undo) { this.#restore(true, false); this.#mark(false); } else this.#playFinding();
      this.#arm();
      return this.current;
    }
    const m = this.#misses[this.#at]; if (!m) return this.current;
    // only an edge and a size have a fix to play. For a look, whether the look is wrong or the deed is, the reading
    // cannot say
    if (m.kind !== 'edge' && m.kind !== 'size') { this.#reveal(); this.#layer.setAttribute('data-point', ''); return this.current; }
    // a miss that is off the screen is gone to first: nothing moves where it cannot be seen
    if (this.#phase === 'shown' && !this.#seen(m)) { this.#reveal(); this.#layer.setAttribute('data-point', ''); return this.current; }
    const was = this.#phase;
    if (!this.#send('press')) return this.current;
    this.#fresh();
    // going back relights the same miss, which listens again by itself
    if (was === 'shown') { this.#move(m); this.#arm(); } else this.#restore(true);
    return this.current;
  }

  /** What to fix first (story.js): the ranked findings one at a time, each lit on the page with its change played
   *  as a preview; → and ← walk them. Again, to put it away. */
  first() {
    if (!this.#send('first')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'first') { this.#light(); return; }
    this.#found = this.#rank(); this.#fx = 0;
    this.#showFinding();
  }

  // the findings in the order to fix them, each with its family of folds when it is the page's drift
  #rank() {
    const d = this.#last; if (!d) return [];
    let s = null, D = null;
    if (!STORY) { this.#story = null; return []; }
    try { s = STORY.story({ ...d, eye: this.#eye, tall: this.#win.innerHeight }); } catch { s = null; }
    try { D = STORY.drift(d); } catch { D = null; }
    this.#story = s;
    const fams = new Map((D?.families ?? []).map((f) => [f.name, f]));
    return (s?.first ?? []).map((f) => ({ ...f, fam: f.family ? fams.get(f.family) ?? null : null }));
  }

  // The lit finding's pieces on the page and the declarations that preview its change. A family: every piece drawn
  // with the value or look that folds, and the value it folds into. One element: the miss read on it (an edge or a
  // size), moved as Enter moves it in the walk of misses; another kind is lit and its change said, not played.
  #piecesOf(f) {
    const out = { els: [], sets: [], miss: null }, texts = [...this.#roles.values()], add = (el, prop, value) => { if (!out.els.includes(el)) out.els.push(el); if (prop && value) out.sets.push([el, prop, value]); };
    if (f.fam) {
      for (const fold of f.fam.folds) {
        if (fold.look) { for (const x of texts) if (x.look === fold.from) { add(x.el); for (const c of fold.changes ?? []) add(x.el, c.property, c.to); } continue; }
        if (fold.kind === 'text') {
          const prop = { 1: 'font-size', 2: 'font-weight', 3: 'color' }[fold.j];
          for (const x of texts) if (x.look?.split('|')[fold.j] === fold.from) { add(x.el, prop, fold.to); if (prop === 'color') add(x.el, '-webkit-text-fill-color', fold.to); }
          continue;
        }
        for (const el of this.#boxesWith(fold.j, fold.from)) {
          if (fold.j === 1) add(el, 'background-color', fold.to);
          else if (fold.j === 3) add(el, 'border-radius', `${parseFloat(fold.to)}px`);
          else { const [w, c] = String(fold.to).split(' '); add(el, 'border-color', c); add(el, 'border-width', w); }
        }
      }
      return out;
    }
    const near = (a, b) => a && b && Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) >= 0.6 * Math.min(Math.max(1, a.w * a.h), Math.max(1, b.w * b.h));
    out.miss = this.#misses.find((m) => (m.kind === 'edge' || m.kind === 'size') && near(m.at, f.at)) ?? null;
    // the thing itself, not the element its fix is declared on (often the box round it)
    if (out.miss) out.els = out.miss.els?.length ? [...out.miss.els] : [out.miss.code?.el].filter(Boolean);
    return out;
  }

  // The boxes drawn with one value of a palette, read as the page reader reads them (read.js): a fill (opaque), an
  // outline ("1px #rrggbb"), a corner (whole px). Only boxes drawn at all: a fill, an outline or a shadow.
  #boxesWith(j, value) {
    const win = this.#win, doc = win.document, ctx = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
    const hex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`, out = [];
    for (const el of [...doc.body.querySelectorAll('*')].slice(0, 6000)) {
      if (!el.getClientRects().length) continue;
      const st = win.getComputedStyle(el), raw = rgba(st.backgroundColor), fill = raw[3] ? `${hex(raw)}${raw[3] < 250 ? `/${Math.round(raw[3] / 2.55)}%` : ''}` : '';
      const edge = parseFloat(st.borderTopWidth) > 0 && st.borderTopStyle !== 'none' ? `${Math.round(parseFloat(st.borderTopWidth) * 10) / 10}px ${hex(rgba(st.borderTopColor))}` : '';
      if (!fill && !edge && st.boxShadow === 'none') continue;
      const mine = j === 1 ? fill : j === 2 ? edge : String(Math.round(parseFloat(st.borderTopLeftRadius) || 0));
      if (mine === String(value)) out.push(el);
      if (out.length >= 300) break;
    }
    return out;
  }

  // One finding lit: its pieces ringed in coral, the bar saying it, and a beat later its change played on the page
  #showFinding() {
    const f = this.#found[this.#fx], layer = this.#layer, one = this.#one;
    layer.setAttribute('data-mode', 'first'); this.#pressed('first');
    one.open.replaceChildren(); one.el.removeAttribute('data-open');
    this.#offer(this.#win.__plumberWrite ? 'write' : null);
    if (!f) { this.#piece = null; this.#say(this.#story ? 'Nothing here stands out to fix first' : STORY ? 'This page could not be ranked' : 'What to fix first could not be loaded', this.#story ? 'mint' : 'butter'); this.#arm(); return; }
    const p = this.#piece = this.#piecesOf(f);
    this.#mark(false);
    // brought into view when none of its pieces is on the screen
    const win = this.#win, boxes = this.#boxesOf(p, f), on = (b) => b.y + b.h > win.scrollY && b.y < win.scrollY + win.innerHeight;
    if (boxes.length && !boxes.some(on)) { this.#modeScroll(); const b = [...boxes].sort((a, c) => a.y - c.y).find((b) => b.y >= win.scrollY) ?? boxes[0]; win.scrollTo({ top: Math.max(0, b.y - win.innerHeight / 3), behavior: this.#calm() ? 'auto' : 'smooth' }); }
    // The bar grows into the finding's card (one-bar.md, a cause in hand): what it is, in a sentence that wraps and is
    // never cut, and its change under it; the line keeps where you are in the list and what mending it saves
    // what it is worth, in words: the bits mending it saves rank the list, and are never shown (they are our measure)
    const n = this.#found.length, top = this.#found[0]?.weighs || 1, worth = this.#fx === 0 && n > 1 ? ' · the biggest drift on this page' : (f.weighs ?? 0) < top / 4 ? ' · a small one' : '';
    this.#say(`${this.#fx + 1} of ${n}${worth}${n > 1 ? ' · ← → for the others' : ''}${p.sets.length || p.miss ? ' · Enter shows it as it was' : ''}`, 'coral');
    const doc = win.document;
    one.open.append(Object.assign(doc.createElement('span'), { className: 'title', textContent: this.#title(f) }));
    const chip = (text, swatches = []) => { const c = doc.createElement('span'); c.className = 'pl-pill'; c.dataset.hue = 'coral'; for (const s of swatches) { const i = doc.createElement('i'); i.className = 'sw'; i.style.background = s; c.append(i); } c.append(text); one.open.append(c); return c; };
    const unit = (name, v) => (name === 'corners' ? `${parseFloat(v)}px` : name === 'weights' ? `weight ${v}` : String(v));
    if (f.fam) {
      const colour = /^(colours|greys|fills)$/.test(f.fam.name);
      for (const fold of f.fam.folds.slice(0, 5)) chip(fold.look ? (fold.changes ?? []).map((c) => `${c.property} ${this.#plain(c.from)} → ${this.#plain(c.to)}`).join(', ') : `${this.#plain(unit(f.fam.name, fold.from))} → ${this.#plain(unit(f.fam.name, fold.to))}`, colour && !fold.look ? [fold.from, fold.to] : []);
      if (f.fam.folds.length > 5) chip(`and ${f.fam.folds.length - 5} more`);
    // (a change that names no value, "build it as its copies are built", adds nothing to the line above it)
    } else { const said = f.change ?? f.fixes?.map((x) => x.fix).join('; ') ?? ''; const plain = this.#plain(said); if (/→|\d/.test(plain)) chip(plain.length > 72 ? `${plain.slice(0, 71)}…` : plain); }
    if (one.open.children.length) one.el.setAttribute('data-open', '');
    this.#arm();
    if (p.sets.length || p.miss) this.#scope.timeout(() => this.#playFinding(), this.#calm() ? 0 : BEAT.in + 260);
  }

  #rerank() {
    const lit = this.#found[this.#fx]?.what;
    if (!this.#send('step')) return;
    this.#fresh(); this.#restore();
    this.#draw();
    this.#found = this.#rank(); this.#fx = Math.max(0, this.#found.findIndex((f) => f.what === lit));
    this.#showFinding();
  }

  // A colour as a designer writes it: hex, short where it can be, with its strength in words when it is see-through
  // ("#000 at 62%"); never rgb() or oklch(). Anything else is left as written.
  #plain(text) {
    const doc = this.#win.document, ctx = this.#ink ??= Object.assign(doc.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const hex = (c) => { const h = c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')); return `#${h.every((x) => x[0] === x[1]) ? h.map((x) => x[0]).join('') : h.join('')}`; };
    const one = (v) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = v; ctx.fillRect(0, 0, 1, 1); const c = [...ctx.getImageData(0, 0, 1, 1).data]; return c[3] >= 254 ? hex(c) : `${hex(c)} at ${Math.round(c[3] / 2.55)}%`; };
    return String(text).replace(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)|#[0-9a-f]{8}\b/gi, (v) => one(v)).replace(/#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3\b/gi, '#$1$2$3');
  }
  #ink = null;

  // A finding in plain words: a family as the page draws it, an element by its words and what its reading says
  #title(f) {
    const up = (t) => `${t[0].toUpperCase()}${t.slice(1)}`, cut = (t, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
    if (f.fam) return up(f.fam.label);
    const kind = f.says?.[0]?.kind, says = f.says?.[0]?.says ?? '';
    if (kind === 'space') return `Between "${cut(f.what, 60)}": ${says.replace(/^the space between them/, 'the space')}`;
    return `"${cut(f.what)}" ${kind === 'edge' ? 'sits ' : kind === 'shape' ? '' : 'is '}${says}`.replace(/^"(a picture [^"]+)" /, (_, w) => `${up(w)} is `);
  }

  // where the lit finding's pieces are now: each piece of a family; one element as one box round all it is made of
  #boxesOf(p, f) {
    const shown = p.els.filter((el) => el.isConnected && this.#shown(el)).map((el) => this.#box(el));
    if (!shown.length) return f?.at ? [f.at] : [];
    if (f?.fam) return shown;
    const x = Math.min(...shown.map((b) => b.x)), y = Math.min(...shown.map((b) => b.y));
    return [{ x, y, w: Math.max(...shown.map((b) => b.x + b.w)) - x, h: Math.max(...shown.map((b) => b.y + b.h)) - y }];
  }

  // the lit finding's marks: before the change, each piece ringed in coral; once it has landed, outlined where it is now
  #mark(landed) {
    const layer = this.#layer, f = this.#found[this.#fx], p = this.#piece; if (!layer || !p) return;
    for (const e of [...layer.querySelectorAll('.fold, .left')]) e.remove();
    const doc = this.#win.document, pad = landed ? 3 : 4;
    for (const b of this.#boxesOf(p, f).slice(0, 300)) { const e = doc.createElement('div'); e.className = landed ? 'fold' : 'left'; e.style.cssText = `left:${px(b.x - pad)};top:${px(b.y - pad)};width:${px(b.w + 2 * pad)};height:${px(b.h + 2 * pad)}`; layer.append(e); }
    for (const c of this.#one?.open.querySelectorAll('.pl-pill') ?? []) c.dataset.hue = landed ? 'sky' : 'coral';
  }

  // the lit finding's change played on the page, on the overlay's spring, and its marks landing where it lands
  #playFinding() {
    const p = this.#piece; if (!p || this.#undo || this.#phase !== 'first') return;
    const calm = this.#calm(), undo = [];
    if (p.miss) this.#apply(p.miss, undo, calm);
    else { const by = new Map(); for (const [el, prop, value] of p.sets) (by.get(el) ?? by.set(el, []).get(el)).push([prop, value]); for (const [el, pairs] of by) this.#setAll(undo, el, pairs, calm); }
    this.#undo = undo;
    if (calm) this.#mark(true); else this.#scope.timeout(() => this.#mark(true), BEAT.move);
  }

  // several declarations on one element, carried together on the spring and put back to the letter
  #setAll(undo, el, pairs, calm) {
    const s = el.style, was = pairs.map(([p]) => [p, s.getPropertyValue(p)]), tr = s.getPropertyValue('transition');
    undo.push({ back: () => { for (const [p, v] of was) s.setProperty(p, v); }, tidy: () => { s.setProperty('transition', tr); if (el.getAttribute('style') === '') el.removeAttribute('style'); } });
    if (!calm) s.setProperty('transition', pairs.map(([p]) => `${p} ${BEAT.move}ms ${SPRING}`).join(', '));
    for (const [p, v] of pairs) s.setProperty(p, v);
  }

  /** The tidy written into the code: the command reads the page, plans the edits and writes them (src/shape-write.ts),
   *  through the function it lends the page. Needs `plumber shape --live`. */
  async write() {
    if (this.#phase === 'laid' || this.#phase === 'kept') return this.#writeLayout();
    if (this.#phase === 'editing') return this.#writeEdit();
    const lent = this.#win.__plumberWrite;
    if (this.#phase !== 'tidied' && this.#phase !== 'first') return;
    if (!lent) { this.#say('Writing needs the window plumber shape --live opens', 'butter'); return; }
    // what each piece looks like now, to outline what the dev server's update changes
    this.#before = { looks: new Map([...this.#roles.values()].map((x) => [x.el, x.look])), ways: this.#ways() };
    if (!this.#send('write')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    this.#layer.setAttribute('data-mode', 'writing');
    this.#say('Writing the tidy into your code…', 'sky');
    this.#arm();
    const scope = this.#scope, run = this.#run, win = this.#win;
    const got = await scope.wait(Promise.resolve(lent({ address: win.location.href, width: win.innerWidth })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) {
      if (!this.#send('failed')) return;
      this.#fresh(); this.#light(); this.#say(`Nothing written · ${got?.error ?? 'the command did not answer'}`, 'coral'); this.#arm(); return;
    }
    if (!this.#send('wrote')) return;
    this.#fresh();
    this.#wrote = got;
    this.#layer.setAttribute('data-mode', 'written');
    this.#sayWritten(null);
    this.#arm();
    // the dev server's update, once it has landed: the page read again and what changed outlined
    if (got.files) this.#afterUpdate(() => this.#landed()); else this.#landed();
  }

  /** The last write taken back, as `plumber fix --undo <id>` takes it back. */
  async undo() {
    const lent = this.#win.__plumberWrite, id = this.#wrote?.id;
    if (!lent || !id || !this.#send('undo')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    this.#layer.setAttribute('data-mode', 'writing');
    this.#say('Taking it back…', 'sky');
    this.#arm();
    const scope = this.#scope, run = this.#run;
    const got = await scope.wait(Promise.resolve(lent({ undo: id })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) {
      if (!this.#send('failed')) return;
      this.#fresh(); this.#layer.setAttribute('data-mode', 'written'); this.#sayWritten(null, `Not taken back · ${got?.error ?? 'the command did not answer'}`); this.#arm(); return;
    }
    if (!this.#send('undone')) return;
    this.#fresh();
    this.#wrote = null;
    const back = (ways) => { this.#say('Taken back · your code is as it was', 'mint'); if (ways != null) this.#note(`Text is drawn ${ways} ${ways === 1 ? 'way' : 'ways'} again`); };
    this.#layer.removeAttribute('data-mode'); this.#light(); back(null); this.#arm();
    this.#afterUpdate(() => { this.#reread(); back(this.#ways()); });
  }

  // how many ways text is drawn on the page now
  #ways() { return new Set([...this.#roles.values()].map((x) => x.look)).size; }

  // The line for a write: what was written and what was not, and why not (the commonest reasons, in the bar's grown
  // part). `ways`: how many ways text is drawn now, once the page has been read again after the update.
  #sayWritten(ways, error = null) {
    const w = this.#wrote ?? { edits: 0, files: 0, skipped: [] }, n = (k, one, many) => `${k} ${k === 1 ? one : many}`, skipped = w.skipped ?? [];
    const one = this.#one; one.open.replaceChildren(); one.el.removeAttribute('data-open');
    // what was not written, by reason, the commonest first: the command's own grouping when it gives one
    const why = new Map();
    if (Array.isArray(w.reasons) && w.reasons.length) for (const r of w.reasons) why.set(String(r.reason), Number(r.n) || r.pieces?.length || 1);
    else for (const r of skipped) { const gist = String(r).replace(/^[\w-]+ \S+ → \S+: /, '').replace(/^[^:]*\.(?:tsx|jsx|ts|js|css):\d+: /, ''); why.set(gist, (why.get(gist) ?? 0) + 1); }
    for (const [gist, k] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 3)) { const e = this.#win.document.createElement('span'); e.className = 'note'; e.textContent = `${k > 1 ? `${k} not written: ` : 'Not written: '}${gist}`; one.open.append(e); }
    if (one.open.children.length) one.el.setAttribute('data-open', '');
    this.#offer(w.id ? 'undo' : null);
    if (error) { this.#say(error, 'coral'); return; }
    if (!w.edits) { this.#say(`Nothing written · ${skipped.length ? `${n(skipped.length, 'piece', 'pieces')} could not be` : 'the tidy changes nothing in the code'}`, 'butter'); return; }
    this.#say(`Written · ${n(w.edits, 'edit', 'edits')} in ${n(w.files, 'file', 'files')}${skipped.length ? ` · ${skipped.length} not written` : ''}`, ways == null ? 'sky' : 'mint');
    this.#note(ways == null ? 'Waiting for your dev server to show it' : `Text is now drawn ${n(ways, 'way', 'ways')}, ${ways === this.#before?.ways ? 'as before' : `was ${this.#before?.ways}`} · what changed is outlined`);
  }

  // After the dev server's update: the page read again, and every piece whose look changed outlined in mint
  #landed() {
    if (!this.#send('settled')) return;
    this.#fresh();
    // a layout: the preview held through the write goes, and the page is what the code now draws
    if (this.#wrote?.layout) { this.#dropHeld(); this.#draw(); this.#layLanded(); return; }
    // an edit: the same, and what the code now draws held to what the preview showed
    if (this.#wrote?.edit) { this.#dropHeld(); this.#draw(); this.#editLanded(); return; }
    this.#draw();
    const layer = this.#layer, doc = this.#win.document, before = this.#before?.looks ?? new Map();
    layer.setAttribute('data-mode', 'written');
    for (const x of [...this.#roles.values()].filter((x) => before.has(x.el) && before.get(x.el) !== x.look).slice(0, 300)) {
      if (!this.#shown(x.el)) continue;
      const b = this.#box(x.el), e = doc.createElement('div'); e.className = 'done'; e.style.cssText = `left:${px(b.x - 3)};top:${px(b.y - 3)};width:${px(b.w + 6)};height:${px(b.h + 6)}`; layer.append(e);
    }
    this.#sayWritten(this.#ways());
    this.#arm();
  }

  // `done` once the page has stopped changing after a write: a hot update changes classes and styles, and the page is
  // read when nothing has changed for 400ms; at once when nothing changes in four seconds, and at ten at most
  #afterUpdate(done) {
    const scope = this.#scope, win = this.#win; let n = 0, over = false;
    const end = () => { if (over) return; over = true; watch.disconnect(); done(); };
    const watch = new win.MutationObserver(() => { const k = ++n; scope.timeout(() => { if (k === n) end(); }, 400); });
    watch.observe(win.document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    scope.onEnd(() => watch.disconnect());
    scope.timeout(() => { if (!n) end(); }, 4000);
    scope.timeout(end, 10000);
  }

  // the bar's one thing to do in a mode: Write in tidy and fix first, Take back once written; none elsewhere
  #offer(kind) {
    const b = this.#one?.do; if (!b) return;
    b.hidden = !kind; b.dataset.do = kind ?? '';
    if (kind) b.innerHTML = kind === 'write' ? '<span>Write</span><kbd aria-hidden="true">W</kbd>' : '<span>Take back</span><kbd aria-hidden="true">U</kbd>';
    if (kind) b.setAttribute('aria-keyshortcuts', kind === 'write' ? 'W' : 'U');
  }

  // a quiet line at the top of the bar's grown part: what goes with the line, said once (what a finding saves, where
  // you are in the list, what the update changed)
  #note(text) {
    const one = this.#one; if (!one || !text) return;
    const e = this.#win.document.createElement('span'); e.className = 'note'; e.textContent = text;
    one.open.prepend(e); one.el.setAttribute('data-open', '');
  }

  /** The page drawn with the tidier sheet, as a preview; again, to put it back. */
  tidy() {
    if (!this.#send('tidy')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase === 'tidied') this.#tidied(); else this.#light();
  }

  /** Where the eye goes on the first screen, numbered, and the page's main action; again, to put it away. */
  eye() {
    if (!this.#send('eye')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase === 'eyed') this.#eyed(); else this.#light();
  }

  /** Every piece of text outlined in the hue of the role it plays, the six that carry most text each in its own, and
   *  a legend at the foot; the page's system seen at once. Again, to put it away. */
  roles() {
    if (!this.#send('roles')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'roled') { this.#light(); return; }
    const layer = this.#layer, doc = this.#win.document; layer.setAttribute('data-mode', 'roles'); this.#pressed('roles');
    // A role takes its hue from what it is (visual-language.md, the hue table): headings are type, sky; other text is
    // words, lilac; links and controls are what you press, pink. Within a kind the first role is drawn solid and the
    // rest dashed, so Body and smaller text are told apart without a hue that means something else.
    const list = this.#last?.roles?.list ?? [], order = list.map((r) => r.name), kindOf = new Map(list.map((r) => [r.name, r.kind])), by = new Map();
    for (const x of this.#roles.values()) (by.get(x.role) ?? by.set(x.role, []).get(x.role)).push(x.el);
    const names = [...by.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b)), HUE = { heading: 'sky', text: 'lilac', link: 'pink', control: 'pink' }, seen = new Set();
    const legend = this.#one.open; this.#one.el.setAttribute('data-open', '');
    for (const name of names) {
      const kind = kindOf.get(name) ?? 'text', hue = HUE[kind] ?? 'lilac', first = !seen.has(hue); seen.add(hue);
      for (const el of by.get(name).slice(0, 400)) { const b = this.#box(el); if (!b.w || !this.#shown(el)) continue; const e = doc.createElement('div'); e.className = first ? 'rl' : 'rl dash'; e.style.cssText = `left:${px(b.x - 2)};top:${px(b.y - 2)};width:${px(b.w + 4)};height:${px(b.h + 4)};--c:var(--pl-${hue})`; layer.append(e); }
      // the role said as a designer says it: the name most of its pieces get (names.js), the reason on hover
      const said = new Map(); for (const el of by.get(name).slice(0, 24)) { const c = this.#called(el); const k = said.get(c.name) ?? said.set(c.name, { n: 0, because: c.because }).get(c.name); k.n++; }
      const top = [...said].sort((a, b) => b[1].n - a[1].n).slice(0, 2);
      const chip = doc.createElement('span'); chip.className = 'pl-pill'; chip.dataset.hue = hue; chip.textContent = `${top.map(([w]) => w).join(' / ') || name} · ${by.get(name).length}${first ? '' : ' · dashed'}`; chip.title = top[0]?.[1].because ?? ''; legend.append(chip);
    }
    this.#note('Hold Shift over any part to name it, with the component it belongs to');
    this.#say(`${names.length} roles its text plays, each in the hue of what it is`, 'sky');
    this.#arm();
  }

  /** The elements whose code writes a space off the page's spacing step, ringed, with the property on pointing. */
  spaces() {
    if (!this.#send('spaces')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'spaced') { this.#light(); return; }
    const layer = this.#layer, doc = this.#win.document, S = this.#last?.spacing, sc = S?.scale; layer.setAttribute('data-mode', 'spaces'); this.#pressed('spaces');
    if (!sc) { this.#say('No spacing step the page keeps to · so no space is off one · S to go back', 'butter'); this.#arm(); return; }
    const off = sc.off.flatMap((v) => (S.where?.get(v) ?? []).map((w) => ({ ...w, v })));
    this.#spaceOf = new Map(off.map((w) => [w.el, `${w.property}: ${w.v}px, off the ${Math.round(sc.step * 100) / 100}px step`]));
    for (const w of off) { const b = this.#box(w.el); if ((!b.w && !b.h) || !this.#shown(w.el)) continue; const e = doc.createElement('div'); e.className = 'left'; e.style.cssText = `left:${px(b.x - 2)};top:${px(b.y - 2)};width:${px(b.w + 4)};height:${px(b.h + 4)}`; layer.append(e); }
    const first = off.map((w) => this.#box(w.el)).sort((a, b) => a.y - b.y)[0]; if (first && (first.y < this.#win.scrollY || first.y > this.#win.scrollY + this.#win.innerHeight)) { this.#modeScroll(); this.#win.scrollTo({ top: Math.max(0, first.y - this.#win.innerHeight / 3), behavior: this.#calm() ? 'auto' : 'smooth' }); }
    this.#say(sc.kind === 'steps' ? `Spaces in whole steps of ${Math.round(sc.step * 100) / 100}px · ${off.length ? `${off.length} written off the step (${sc.off.map((v) => `${v}px`).join(', ')})` : 'every space on the step'} · S to go back` : `Spaces step by ${Math.round(sc.step * 100) / 100} · ${off.length} off it · S to go back`, off.length ? 'coral' : 'mint');
    this.#arm();
  }

  /** The text drawn fainter than WCAG 1.4.3 asks, ringed in coral; switched-off parts quietly. Again, to put it away. */
  contrast() {
    if (!this.#send('faint')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'faint') { this.#light(); return; }
    const layer = this.#layer, doc = this.#win.document; layer.setAttribute('data-mode', 'faint'); this.#pressed('contrast');
    const need = (x) => (x.size >= 24 || (x.size >= 18.66 && x.weight >= 700) ? 3 : 4.5);
    const under = [...this.#roles.values()].filter((x) => x.contrast != null && x.contrast < need(x)), off = under.filter((x) => x.inactive), on = under.filter((x) => !x.inactive);
    for (const x of under) { if (!this.#shown(x.el)) continue; const b = this.#box(x.el), e = doc.createElement('div'); e.className = x.inactive ? 'off' : 'left'; e.style.cssText = `left:${px(b.x - 4)};top:${px(b.y - 4)};width:${px(b.w + 8)};height:${px(b.h + 8)}`; layer.append(e); }
    this.#say(on.length ? `${on.length} ${on.length === 1 ? 'piece' : 'pieces'} of text under the contrast WCAG 1.4.3 asks${off.length ? ` · ${off.length} more in parts that are switched off` : ''} · C to go back` : `All text has the contrast WCAG 1.4.3 asks${off.length ? ` · ${off.length} faint pieces are in parts that are switched off` : ''} · C to go back`, on.length ? 'coral' : 'mint');
    this.#arm();
  }

  /** The page with the browser's text size set larger (24px), and the headings that stop reading as headings. Needs
   *  the command's window, which lends `__plumberWindow` (a page cannot set its own browser's text size). */
  async larger() { return this.#change('larger', { text: 24 }, () => this.#largerMarks()); }

  /** The page at a phone's width (390), read again there. Needs the command's window, as `larger` does. */
  async narrow() { return this.#change('narrow', { width: 390 }, () => this.#narrowMarks()); }

  // Into a mode that changes the window, and back out of it: out puts the window back and the page is read again.
  async #change(event, ask, marks) {
    const set = this.#win.__plumberWindow, back = this.#phase === event;
    if (!back && !set) { this.#clearModes(); this.#say(`${event === 'larger' ? 'Larger text' : 'A phone\'s width'} needs the window plumber shape --live opens`, 'butter'); return; }
    if (!this.#send(event === 'larger' ? 'larger' : 'narrow')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    const scope = this.#scope, run = this.#run;
    if (back) {
      await scope.wait(set?.({}) ?? Promise.resolve());
      if (run !== this.#run) return;
      this.#draw(); this.#light(); return;
    }
    this.#layer.setAttribute('data-mode', event); this.#pressed(event === 'larger' ? 'larger' : 'narrow');
    await scope.wait(set(ask).then(() => new Promise((done) => scope.timeout(done, 400))));
    if (run !== this.#run) return;
    if (!this.#send('changed')) return;
    this.#fresh();
    marks();
    this.#arm();
  }

  // With larger text: the page read again, each role's size now, and the headings drawn no larger than the body
  // ringed in coral (section 24's reading, made visible)
  #largerMarks() {
    const win = this.#win, doc = win.document, was = [win.scrollX, win.scrollY];
    win.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    let r; try { r = survey(win, win.location.host, { live: true }); } finally { win.scrollTo({ left: was[0], top: was[1], behavior: 'instant' }); }
    const list = r.roles?.list ?? [], body = list.find((x) => /^(Body|Main text)$/.test(x.name));
    const under = list.filter((x) => x.kind === 'heading' && body && x.size <= body.size * (1 + 1 / 60));
    const stuck = list.filter((x) => x.kind !== 'box' && x.kind !== 'picture' && this.#sizes.get(x.name) && Math.abs(x.size / this.#sizes.get(x.name) - 1) < 1 / 60);
    const names = new Set(under.map((x) => x.name)), rung = [];
    for (const x of r.roleEls ?? []) { if (!names.has(x.role)) continue; const b = this.#box(x.el), e = doc.createElement('div'); e.className = 'left'; e.style.cssText = `left:${px(b.x - 4)};top:${px(b.y - 4)};width:${px(b.w + 8)};height:${px(b.h + 8)}`; this.#layer.append(e); rung.push(b); }
    // the first heading that no longer reads as one is brought into view, with the text it heads below it
    const first = rung.sort((a, b) => a.y - b.y)[0], seen = first && first.y >= win.scrollY && first.y + first.h <= win.scrollY + win.innerHeight;
    if (first && !seen) { this.#modeScroll(); win.scrollTo({ top: Math.max(0, first.y - win.innerHeight / 3), behavior: this.#calm() ? 'auto' : 'smooth' }); }
    this.#say(`Text set to 24px${under.length ? ` · ${under.map((x) => `${x.name} is ${x.size}px, ${x.size < body.size ? 'smaller than' : 'the size of'} the body at ${body.size}px`).join(' · ')}` : ' · every heading is still larger than the body'}${stuck.length ? ` · ${stuck.length} ${stuck.length === 1 ? 'role does' : 'roles do'} not grow` : ''} · L to go back`, under.length ? 'coral' : 'mint');
  }

  // At a phone's width: the page read again and drawn as on opening, its first miss lit, and what of the wide page's
  // text is not drawn here
  #narrowMarks() {
    // the narrow page from its top: where the wide page was scrolled to is somewhere else once it has reflowed
    this.#modeScroll(); this.#win.scrollTo({ top: 0, behavior: 'instant' });
    this.#draw(); this.#layer.setAttribute('data-mode', 'narrow'); this.#pressed('narrow'); this.#light(); this.#layer.setAttribute('data-mode', 'narrow'); this.#pressed('narrow');
    const now = new Set((this.#last?.shape?.texts ?? []).filter(Boolean)), gone = [...this.#texts].filter((t) => !now.has(t));
    this.#say(`390 wide · ${this.#misses.length} ${this.#misses.length === 1 ? 'miss' : 'misses'} here${gone.length ? ` · ${gone.length} ${gone.length === 1 ? 'block' : 'blocks'} of text from the wide page not drawn` : ' · every block of text is still drawn'} · N to go back`, gone.length ? 'butter' : 'sky');
  }

  close() {
    if (['growing', 'larger', 'narrowing', 'narrow'].includes(this.#phase)) this.#win.__plumberWindow?.({});
    if (this.#phase === 'held') this.#holdQueue(() => HOLDS?.clearChange(this.#win));
    if (!this.#send('close')) return;
    this.#run++;
    this.#fresh();
    this.#restore(); this.#dropHeld(); this.#lay = null;
    if (this.#returnTo != null) { this.#win.scrollTo({ top: this.#returnTo, behavior: 'instant' }); this.#returnTo = null; }
    this.#host?.remove(); this.#host = this.#layer = null; this.#misses = []; this.#at = 0; this.#seenTo = 0;
    this.#onClose?.();
  }

  // The page has drawn more than was read: a list that shows its rows as they come into view, a window made
  // narrower. Read it again and keep the same miss lit when it is still there. Not while a fix is being shown.
  #reread() {
    const lit = this.#misses[this.#at]?.words;
    if (!this.#send('reread')) return;
    this.#fresh();
    const pointed = this.#pointed;
    this.#draw();
    this.#at = Math.max(0, this.#misses.findIndex((m) => m.words === lit));
    this.#light();
    // what was pointed at stays lit
    if (pointed && this.#roles.has(pointed)) this.#point(this.#roles.get(pointed));
  }

  get current() {
    const m = this.#misses[this.#at]; if (!m) return null;
    const c = m.code?.found ? { property: m.code.property, from: m.code.from, to: m.code.to, on: m.code.on, written: m.code.written } : null;
    return { words: m.words, value: m.value, sure: Math.round(m.likely * 100), code: c, at: m.at, seen: this.#seen(m), moved: this.#phase === 'moved', of: this.#misses.length, index: this.#at };
  }

  #seen(m) { const w = this.#win, a = m.at; return a.y >= w.scrollY && a.y + Math.min(a.h, w.innerHeight) <= w.scrollY + w.innerHeight; }
  #reveal() {
    const m = this.#misses[this.#at], w = this.#win; if (!m || this.#seen(m)) return;
    w.scrollTo({ top: Math.max(0, m.at.y + m.at.h / 2 - w.innerHeight / 2), behavior: w.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  // whether anything stands in a vertical line's way at `x` between `from` and `to`: words or a picture it runs through
  #blocked(x, from, to) { return to > from && this.#solid.some((u) => x > u.x + 1 && x < u.x + u.w - 1 && u.y < to && u.y + u.h > from); }
  // The stretches of a line that cross no words: a vertical line ('y') at `at` from `lo` down to `hi`,
  // or a level one ('x'). Nothing plumber draws runs across text. A thing whose own edge the line is, is not crossed.
  #clear(axis, at, lo, hi) {
    const y = axis === 'y', cuts = [];
    for (const u of this.#solid) {
      if (!u.words) continue;
      const [s, e] = y ? [u.x, u.x + u.w] : [u.y, u.y + u.h], [from, to] = y ? [u.y, u.y + u.h] : [u.x, u.x + u.w];
      if (at > s + 1 && at < e - 1 && to > lo && from < hi) cuts.push([from - 2, to + 2]);
    }
    // and every line of words it would run through, where it is drawn now: never through a sentence, even between two
    // of its words (the words whose own edge the line is stay beside it: the line is drawn just outside them)
    for (const q of this.#words) {
      const [s, e] = y ? [q.x, q.x + q.w] : [q.y, q.y + q.h], [from, to] = y ? [q.y, q.y + q.h] : [q.x, q.x + q.w];
      if (at > s + 1.5 && at < e - 1.5 && to > lo && from < hi) cuts.push([from - 3, to + 3]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const out = []; let from = lo;
    for (const [s, e] of cuts) { if (s - from >= 4) out.push([from, s]); from = Math.max(from, e); }
    if (hi - from >= 4) out.push([from, hi]);
    return out;
  }

  // the role of what is pointed at: a sky pill beside it and its kin outlined; null takes them away
  #point(hit) {
    const layer = this.#layer; this.#pointed = hit?.el ?? null; if (!layer) return;
    for (const e of [...layer.querySelectorAll('.kin, .role')]) e.remove();
    if (!hit) return;
    const doc = this.#win.document, at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + this.#win.scrollX, y: r.top + this.#win.scrollY, w: r.width, h: r.height }; };
    const kin = this.#byRole.get(hit.look) ?? [];
    for (const el of kin.slice(0, 300)) { const b = at(el); if (!b.w) continue; const e = doc.createElement('div'); e.className = 'kin'; e.style.cssText = `left:${px(b.x - 2)};top:${px(b.y - 2)};width:${px(b.w + 4)};height:${px(b.h + 4)}`; layer.append(e); }
    const b = at(hit.el), pill = doc.createElement('span'), wide = doc.documentElement.scrollWidth;
    // in the tidied page, a piece that took a style says what that is in its code: each property, the value it takes,
    // and the rule that sets it now
    const code = this.#phase === 'tidied' && this.#code.get(hit.el);
    // in the faint view, a piece says its contrast and what its size needs
    const need = hit.size >= 24 || (hit.size >= 18.66 && hit.weight >= 700) ? 3 : 4.5, faint = this.#phase === 'faint' && hit.contrast != null;
    pill.className = 'pl-pill role'; pill.dataset.hue = hit.spaces || (faint && hit.contrast < need && !hit.inactive) ? 'coral' : 'sky'; pill.textContent = hit.spaces ? hit.spaces : faint ? `${hit.contrast}:1 · needs ${need}:1${hit.inactive ? ' · switched off' : ''}` : code?.length ? code.map((c) => `${c.property}: ${c.to}${c.written?.selector ? ` (now ${c.written.selector})` : c.written?.inline ? ' (now on its style)' : ''}`).join(' · ') : `${this.#called(hit.el).name} · ${Math.round(hit.size * 10) / 10}px${kin.length > 1 ? ` · ${kin.length} drawn alike` : ''}`;
    pill.style.cssText = `${b.x + b.w + 10 + 160 <= wide ? `left:${px(b.x + b.w + 10)}` : `right:${px(wide - b.x + 10)}`};top:${px(b.y + Math.min(b.h, 24) / 2 - 10)};opacity:1`;
    layer.append(pill);
  }

  // what a designer calls an element (names.js), or the plain word when it cannot be read
  #called(el) { try { return NAMES.partAt(this.#win, el, this.#names); } catch { return { name: 'Text', because: '' }; } }

  // The page explains itself: the part under the pointer named in the bar, with its component, how many alike and the
  // component's parts; why, on the bar's hover. The part is ringed and its component's copies outlined quietly.
  #explain(el) {
    if (!el || el.nodeType !== 1 || !this.#one || !this.#layer || ['picking', 'laying', 'laid', 'kept', 'editing'].includes(this.#phase)) return;
    if (el === this.#host || this.#host?.contains(el) || el === this.#explained) return;
    let comp = null, got = null;
    try { const c = LAYOUTS?.componentAt(this.#win, el); if (c && c.root.contains(el)) comp = { root: c.copies.find((x) => x.root.contains(el))?.root ?? c.root, copies: c.copies.length, all: c.copies.map((x) => x.root) }; } catch { comp = null; }
    try { got = NAMES.explain(this.#win, el, this.#names, comp); } catch { got = null; }
    if (!got) return;
    this.#explained = el;
    const head = this.#one.head, doc = this.#win.document;
    head.title = got.because; this.#one.dot.dataset.hue = 'sky';
    head.replaceChildren(...got.line.split(' · ').map((p, k) => Object.assign(doc.createElement('span'), { textContent: !k ? p : this.#surface ? ` ${p}` : ` · ${p}` })));
    this.#fit();
    for (const e of [...this.#layer.querySelectorAll('.named')]) e.remove();
    const ring = (target, quiet) => { const b = this.#box(target); if (!b.w) return; const e = doc.createElement('div'); e.className = quiet ? 'named copy' : 'named'; e.style.cssText = `left:${px(b.x - 3)};top:${px(b.y - 3)};width:${px(b.w + 6)};height:${px(b.h + 6)}`; this.#layer.append(e); };
    for (const c of (comp?.all ?? (got.component ? [got.component.root] : [])).slice(0, 60)) ring(c, true);
    ring(el, false);
  }
  #unexplain() {
    if (!this.#explained) return;
    this.#explained = null;
    for (const e of [...(this.#layer?.querySelectorAll('.named') ?? [])]) e.remove();
    this.#say(...this.#said);
  }

  // every miss in one order: the bits it adds times how likely it is a slip (section 21.23)
  // the lit miss: its mark, the thing to point at and press, and its pill
  #light() {
    const layer = this.#layer, doc = this.#win.document;
    for (const e of [...layer.querySelectorAll('.own, .to, .ring, .like, .hit, .pl-pill:not(.keys)')]) e.remove();
    layer.removeAttribute('data-landed'); layer.removeAttribute('data-point');
    const m = this.#misses[this.#at]; if (!m) { this.#arm(); return; }
    const a = m.at, mk = (cls, css) => { const e = doc.createElement('div'); e.className = cls; e.style.cssText = css; layer.append(e); return e; };
    if (m.kind === 'edge') {
      const g = m.among, col = m.in === 'column';
      // The line its row or column keeps, drawn where it can be seen with the thing (a screen's reach either side) and
      // never across words. The thing's own edge beside it: along the edge for a left or right edge, and as two
      // short ticks outside the thing for a middle, which would otherwise run through whatever is in it.
      const reach = col ? this.#win.innerHeight / 2 : this.#win.innerWidth / 2, lo = col ? Math.max(g.y, a.y - reach) : Math.max(g.x, a.x - reach), hi = col ? Math.min(g.y + g.h, a.y + a.h + reach) : Math.min(g.x + g.w, a.x + a.w + reach);
      const out = OUT[m.edge] ?? 0;
      for (const [from, to] of this.#clear(col ? 'y' : 'x', m.line, lo, hi)) mk('to', col ? `left:${px(m.line + out)};top:${px(from)};width:1px;height:${px(to - from)}` : `left:${px(from)};top:${px(m.line + out)};height:1px;width:${px(to - from)}`);
      const at = m.line + m.by + out, mid = m.edge === 'middle', span = col ? [a.y, a.y + a.h] : [a.x, a.x + a.w];
      for (const [from, to] of mid ? [[span[0] - 18, span[0] - 2], [span[1] + 2, span[1] + 18]] : [span]) mk('own', col ? `left:${px(at)};top:${px(from)};width:1px;height:${px(to - from)}` : `left:${px(from)};top:${px(at)};height:1px;width:${px(to - from)}`);
    } else {
      // the things it is drawn like, quietly, so the odd one is read against them; then the odd one, in coral
      for (const b of m.like ?? []) mk('like', `left:${px(b.x - 3)};top:${px(b.y - 3)};width:${px(b.w + 6)};height:${px(b.h + 6)}`);
      mk('ring', `left:${px(a.x - 4)};top:${px(a.y - 4)};width:${px(a.w + 8)};height:${px(a.h + 8)}`);
    }
    const hit = doc.createElement('button'); hit.className = 'hit'; hit.type = 'button'; hit.setAttribute('aria-label', m.kind === 'edge' || m.kind === 'size' ? `${m.words} Press to see it put right.` : m.words);
    hit.style.cssText = `left:${px(a.x)};top:${px(a.y)};width:${px(a.w)};height:${px(a.h)}`;
    const pill = doc.createElement('span'); pill.className = 'pl-pill'; pill.dataset.hue = 'coral'; pill.textContent = m.value;
    // Beside what it is about and never over the thing. For an edge that is the mark: above the thing, next to the
    // tick, for a column; left of it for a row. For the rest, right of the thing, or left when the page ends there.
    const wide = doc.documentElement.scrollWidth, right = a.x + a.w + 10 + 90 <= wide;
    if (m.kind === 'edge') pill.style.cssText = m.in === 'column' ? `left:${px(Math.min(m.line + m.by + 8, wide - 96))};top:${px(Math.max(0, a.y - 28))}` : `left:${px(Math.max(0, a.x - 96))};top:${px(m.line + m.by - 10)}`;
    else {
      // beside the thing, at the first place clear of every block of words: right, left, above, below. The pill's
      // width is guessed from its letters (about 7px each in the overlay's small type) until it is drawn.
      const w = 16 + m.value.length * 7, h = 20, clear = (x, y) => x >= 0 && x + w <= wide && y >= 0 && !this.#solid.some((u) => u.words && x + w > u.x && x < u.x + u.w && y + h > u.y && y < u.y + u.h && !(u.x >= a.x - 1 && u.y >= a.y - 1 && u.x + u.w <= a.x + a.w + 1 && u.y + u.h <= a.y + a.h + 1));
      const tries = [[a.x + a.w + 10, a.y + a.h / 2 - 10], [a.x - w - 10, a.y + a.h / 2 - 10], [a.x, a.y - h - 10], [a.x, a.y + a.h + 10]];
      const [x, y] = tries.find(([x, y]) => clear(x, y)) ?? (right ? tries[0] : tries[1]);
      pill.style.cssText = `left:${px(x)};top:${px(y)}`;
    }
    layer.append(hit, pill);
    this.#arm();
  }

  // what the state on screen listens for: gone the moment the state is left
  #arm() {
    const layer = this.#layer, hit = layer?.querySelector('.hit'), scope = this.#scope; if (!layer) return;
    if (hit) {
      scope.listen(hit, 'pointerenter', () => layer.setAttribute('data-point', ''));
      scope.listen(hit, 'pointerleave', () => { if (this.#phase === 'shown' && layer.getRootNode().activeElement !== hit) layer.removeAttribute('data-point'); });
      scope.listen(hit, 'focus', () => layer.setAttribute('data-point', ''));
      scope.listen(hit, 'click', (e) => { e.preventDefault(); this.press(); });
    }
    // the bar's Actions do what their keys do, and Close closes
    if (this.#one) {
      const go = { holds: () => this.holds(), edit: () => this.edit(), layouts: () => this.layouts(), roles: () => this.roles(), tidy: () => this.tidy(), eye: () => this.eye(), first: () => this.first(), contrast: () => this.contrast(), spaces: () => this.spaces(), larger: () => this.larger(), narrow: () => this.narrow() };
      for (const [id, b] of this.#one.modes) scope.listen(b, 'click', (e) => { e.preventDefault(); go[id](); });
      if (this.#surface) scope.listen(this.#one.el, 'click', (e) => { if (this.#surface.press(e)) e.preventDefault(); });
      scope.listen(this.#one.close, 'click', (e) => { e.preventDefault(); this.close(); });
      scope.listen(this.#one.do, 'click', (e) => { e.preventDefault(); if (this.#one.do.dataset.do === 'undo') this.undo(); else this.write(); });
      // Pointing at a key says in the line what it does, before the click; leaving puts the line back. A key's own
      // name shows only on the mode that is on.
      const peek = (b) => { const [name, does] = MODE_WORDS[b.dataset.mode] ?? []; if (!name) return; this.#one.head.title = `${name} · ${does}`; this.#one.head.replaceChildren(Object.assign(this.#win.document.createElement('span'), { textContent: `${name}: ${does}${this.#surface && b.getAttribute('aria-keyshortcuts') ? ` · ${b.getAttribute('aria-keyshortcuts').replace('Escape', 'Esc')}` : ''}` })); this.#fit(); };
      const unpeek = () => this.#say(...this.#said);
      // (on a move of the pointer, not on its entering: a key that widens when its mode comes on slides under a pointer
      // that is still, and the line must say the mode, not the key now under it)
      let peeked = null;
      for (const b of [...this.#one.modes.values(), this.#one.close]) {
        scope.listen(b, 'pointermove', () => { if (peeked !== b) { peeked = b; peek(b); } });
        scope.listen(b, 'focus', () => { peeked = b; peek(b); });
        const leave = () => { if (peeked === b) { peeked = null; unpeek(); } };
        scope.listen(b, 'pointerleave', leave); scope.listen(b, 'blur', leave);
      }
      // the line is fitted again whenever its room changes (the bar settling, the window narrowing)
      const watch = new this.#win.ResizeObserver(() => this.#fit()); watch.observe(this.#one.head); scope.onEnd(() => watch.disconnect());
    }
    // Ground that comes on screen for the first time, or a window that changes size, is read again once the
    // movement stops. Scrolling back over ground already read costs nothing.
    const settle = (must) => () => { const n = ++this.#moves; scope.timeout(() => { if (n === this.#moves && (must || this.#win.scrollY + this.#win.innerHeight > this.#seenTo + 1)) this.#reread(); }, 250); };
    scope.listen(this.#win, 'scroll', settle(false), { passive: true });
    scope.listen(this.#win, 'scroll', () => this.#clip(), { passive: true });
    scope.listen(this.#win, 'resize', settle(true));
    // In what to fix first, a window that reflows is read and ranked again, once it rests, and the same finding stays
    // lit: where a finding is, and whether it is one, belong to a width
    scope.listen(this.#win, 'resize', () => { const n = ++this.#moves; scope.timeout(() => { if (n === this.#moves && this.#phase === 'first') this.#rerank(); }, 250); });
    // A page that was opened on while it was still loading draws the rest later. Twice a second the number of its
    // elements is looked at; when it has changed and held for one look, the page is read again. (The count is the
    // test the command uses for a page gone quiet. A page that changes all the time, a clock or a ticker, would
    // never let a wait for stillness end, so this looks on a beat instead.)
    const count = () => this.#win.document.querySelectorAll('body *').length;
    let last = count();
    // A change of a few elements is the page answering the pointer (a hover effect), not a page that has drawn more:
    // it is read again only when it has grown or shrunk by a fiftieth. *The fiftieth is ours.*
    const look = () => { const n = count(); if (n === last && Math.abs(n - this.#count) * 50 > this.#count && this.#phase === 'shown') this.#reread(); else { last = n; scope.timeout(look, 500); } };
    scope.timeout(look, 500);
    // Pointing at any piece of text shows the role it plays: one pill beside it, and a quiet outline on every other
    // piece that plays the same role, so the page's system can be seen by moving the pointer (section 26).
    scope.listen(this.#win, 'pointermove', (e) => {
      // in the layouts, pointing picks a component, not a piece of text; in edit, a part
      if (['picking', 'laying', 'laid', 'kept', 'editing'].includes(this.#phase)) return;
      this.#over = e.target;
      if (e.shiftKey) this.#explain(e.target); else if (this.#explained) this.#unexplain();
      // in the spaces view, an element that writes a space off the step says which, wherever it is pointed at
      if (this.#phase === 'spaced') { let s = e.target; while (s && s.nodeType === 1 && !this.#spaceOf.has(s)) s = s.parentElement; const said = s && this.#spaceOf.get(s); if ((said ? s : null) !== this.#pointed) this.#point(said ? { el: s, role: said, size: 0, look: null, spaces: said } : null); return; }
      let el = e.target; while (el && el.nodeType === 1 && !this.#roles.has(el)) el = el.parentElement;
      const hit = el && this.#roles.get(el);
      if ((hit?.el ?? null) !== this.#pointed) this.#point(hit ?? null);
    }, { passive: true, capture: true }); // before the page's own handlers, which may keep a move to themselves
    scope.onEnd(() => this.#point(null));
    scope.listen(this.#win, 'keydown', (e) => {
      // in edit, its own keys first: Alt, ↑ ↓, and Esc while a handle is held
      if (this.#phase === 'editing' && this.#ed?.key(e)) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      // a letter typed into the page's own field is the field's: only Esc is the view's there
      const into = e.composedPath?.()[0]; if (e.key !== 'Escape' && into && (into.isContentEditable || /^(?:input|textarea|select)$/i.test(into.localName ?? ''))) return;
      // in the layouts and in edit, Esc puts the page back and returns to it; a second Esc closes
      if (e.key === 'Escape') { e.preventDefault(); if (['picking', 'laid', 'kept'].includes(this.#phase)) this.layouts(); else if (this.#phase === 'editing') this.edit(); else if (this.#phase === 'held') this.holds(); else this.close(); }
      else if (e.key === 'g' || e.key === 'G') { e.preventDefault(); this.layouts(); }
      else if ((e.key === 'm' || e.key === 'M') && EDIT && !this.#surface) { e.preventDefault(); this.edit(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); this.step(e.key === 'ArrowRight' ? 1 : -1); }
      else if (e.key === 'Enter' && layer.getRootNode().activeElement !== hit) { e.preventDefault(); this.press(); }
      else if (e.key === 't' || e.key === 'T') { e.preventDefault(); this.tidy(); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); this.eye(); }
      else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); this.larger(); }
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); this.narrow(); }
      else if (!this.#surface && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); this.holds(); }
      else if (!this.#surface && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); this.contrast(); }
      else if (e.key === 's' || e.key === 'S') { e.preventDefault(); this.spaces(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); this.roles(); }
      else if (!this.#surface && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); this.first(); }
      else if ((e.key === 'w' || e.key === 'W') && ['tidied', 'first', 'laid', 'kept', 'editing'].includes(this.#phase)) { e.preventDefault(); this.write(); }
      else if ((e.key === 'u' || e.key === 'U') && this.#wrote?.id) { e.preventDefault(); this.undo(); }
      else if (e.key === 'Shift' && !e.repeat) this.#explain(this.#over);
    }, true);
    // Shift let go: the bar says again what it said
    scope.listen(this.#win, 'keyup', (e) => { if (e.key === 'Shift') this.#unexplain(); }, true);
    scope.onEnd(() => { for (const e of [...(this.#layer?.querySelectorAll('.named') ?? [])]) e.remove(); this.#explained = null; });
    if (this.#phase === 'editing') scope.listen(this.#win, 'keyup', (e) => { if (e.key === 'Alt') this.#ed?.key(e); }, true);
  }

  // what the two modes drew, taken away
  // A mode that scrolls the page to show something remembers where the page was, and leaving the mode goes back there:
  // Esc and a second press put everything back, the place you were reading included
  #returnTo = null;
  #modeScroll() { if (this.#returnTo == null) this.#returnTo = this.#win.scrollY; }
  #clearModes() {
    if (this.#returnTo != null) { this.#win.scrollTo({ top: this.#returnTo, behavior: 'instant' }); this.#returnTo = null; }
    this.#layer?.removeAttribute('data-mode'); for (const e of [...(this.#layer?.querySelectorAll('.fold, .left, .off, .stop, .act, .rl, .done, .pick, .pick-pill') ?? [])]) e.remove();
    this.#piece = null;
    if (this.#one) { this.#one.open.replaceChildren(); this.#one.el.removeAttribute('data-open'); for (const b of this.#one.modes.values()) { b.setAttribute('aria-pressed', 'false'); b.classList.add('quiet'); } this.#offer(null); this.#rest(); }
  }

  // The one bar's parts. Each mode is an Action you can press or click; L and N only where the window is lent.
  #makeBar(doc) {
    const S = this.#surface, el = doc.createElement('div'); el.className = S ? 'bar one' : 'bar'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'The page\'s shape');
    el.innerHTML = '<div class="open"></div><div class="line"><span class="status"><i class="dot" aria-hidden="true"></i><span class="head" aria-live="polite"></span></span><span class="modes"></span></div>';
    if (S) el.innerHTML = `<div class="words"><span class="status"><i class="dot" aria-hidden="true"></i><span class="head" aria-live="polite"></span></span></div><div class="open"></div><div class="line">${S.tabs('shape')}<span class="modes"></span></div>`;
    const modes = new Map(), wrap = el.querySelector('.modes');
    // Eye needs the screen's pixels, which only the command takes (shape --live); without them it is not offered
    const MODES = [['first', 'F'], ['tidy', 'T'], ...(LAYOUTS ? [['layouts', 'G']] : []), ...(EDIT ? [['edit', 'M']] : []), ['roles', 'R'], ...(this.#eye ? [['eye', 'E']] : []), ['contrast', 'C'], ['spaces', 'S'], ...(this.#win.__plumberWindow ? [['larger', 'L'], ['narrow', 'N']] : []), ['holds', 'H']].filter(([id]) => !S || MODE_TOY[id]);
    for (const [id, key] of MODES) {
      const [label, does] = MODE_WORDS[id], b = doc.createElement('button'); b.type = 'button'; b.className = 'pl-act quiet key'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-keyshortcuts', key); b.setAttribute('aria-label', `${label}: ${does}`);
      b.innerHTML = S ? `<i>${S.toy(MODE_TOY[id])}</i><span>${label}</span>` : `<span>${label}</span><kbd aria-hidden="true">${key}</kbd>`; b.dataset.mode = id; wrap.append(b); modes.set(id, b);
    }
    // the one thing to do in a mode, the pink action, there only while it can be done (#offer)
    const act = doc.createElement('button'); act.type = 'button'; act.className = 'pl-act do'; act.hidden = true;
    const close = doc.createElement('button'); close.type = 'button'; close.className = 'pl-act quiet key close'; close.dataset.mode = 'close'; close.setAttribute('aria-keyshortcuts', 'Escape'); close.setAttribute('aria-label', 'Close'); close.innerHTML = '<span>Close</span><kbd aria-hidden="true">Esc</kbd>';
    if (S) { close.className = 'pclose'; }
    el.querySelector('.line').append(act, close);
    // A bar the page keeps at the foot of the window (a cookie banner, a tab bar) is not covered: the bar sits above it
    const foot = Math.max(0, ...[...doc.querySelectorAll('body *')].filter((e) => { const s = this.#win.getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') return false; const r = e.getBoundingClientRect(); return r.bottom >= this.#win.innerHeight - 2 && r.height > 0 && r.height < this.#win.innerHeight / 3 && r.width > this.#win.innerWidth / 2; }).map((e) => this.#win.innerHeight - e.getBoundingClientRect().top));
    if (foot + 16 > (S ? 24 : 72)) el.style.setProperty('--lift', `${Math.round(foot + 16)}px`);
    this.#hud.append(el);
    const bar = { el, head: el.querySelector('.head'), dot: el.querySelector('.dot'), open: el.querySelector('.open'), modes, close, do: act };
    return bar;
  }
  // the bar's line at rest: what the reading found, and how to walk it
  #rest() { const n = this.#misses.length; if (this.#surface) { this.#surface.found?.(n); const m = this.current; this.#say(n ? `${m?.words ? m.words.replace(/^./, (c) => c.toUpperCase()) : `${n} things miss a line your page keeps`}${n > 1 ? ` · ${(m?.index ?? 0) + 1} of ${n}, ← → for the others` : ''}${!m ? '' : /^(?:edge|size)$/.test(this.#misses[this.#at].kind) ? ' · ↵ shows it put right' : m.seen ? '' : ' · ↵ goes to it'}` : 'Everything sits on a line your page keeps', n ? 'coral' : 'mint'); return; } this.#say(`${this.#lines} ${this.#lines === 1 ? 'line' : 'lines'} kept · ${n ? `${n} ${n === 1 ? 'miss' : 'misses'} · ← → to walk them` : 'nothing misses them'}`, n ? 'coral' : 'mint'); }
  // the mode that is on is the bar's one pink Action (pink is what is current); the rest stay quiet
  #pressed(id) { const b = this.#one?.modes.get(id); if (b) { b.setAttribute('aria-pressed', 'true'); b.classList.remove('quiet'); } }
  // a fixed line of words at the foot of the window, for a mode
  // a mode's line, in the bar: what is happening; the key that ends the mode is its own pressed Action, not a word
  // The line says its parts in order, the finding first; on a narrow bar the last parts step out whole rather than
  // a part being cut off mid-word (found by the empirical run, at 720 to 860px). All of it is there on hover.
  #say(words, hue = 'sky') {
    if (!this.#one) return;
    this.#said = [words, hue];
    const head = this.#one.head, text = words.replace(/ · [A-Z] to go back$/, ''), doc = head.ownerDocument;
    head.title = text; this.#one.dot.dataset.hue = hue;
    head.replaceChildren(...text.split(' · ').map((p, k) => Object.assign(doc.createElement('span'), { textContent: !k ? p : this.#surface ? ` ${p}` : ` · ${p}` })));
    this.#fit();
  }
  #fit() {
    const head = this.#one?.head; if (!head || this.#surface) return; // in the one bar the words have a line of their own and wrap
    const parts = [...head.children], bar = this.#one.el; for (const p of parts) p.hidden = false;
    bar.classList.remove('tight'); if (head.scrollWidth > head.clientWidth) bar.classList.add('tight');
    for (let k = parts.length - 1; k > 0 && head.scrollWidth > head.clientWidth; k--) parts[k].hidden = true;
  }
  // whether a thing can be seen at all: not scrolled out of a box that clips what it holds (a row that scrolls sideways)
  #shown(el) { const r = el.getBoundingClientRect(); for (let e = el.parentElement; e && e !== this.#win.document.body; e = e.parentElement) { const s = this.#win.getComputedStyle(e); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const c = e.getBoundingClientRect(); if (r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom) return false; } return true; }
  #box(el) { const r = el.getBoundingClientRect(); return { x: r.left + this.#win.scrollX, y: r.top + this.#win.scrollY, w: r.width, h: r.height }; }

  // The page drawn with the tidier sheet (section 34): each look drawn once or twice takes the style of its role it is
  // nearest to, copied from an element the page already draws in that style, so nothing is invented. What took a
  // style is outlined; what the sheet leaves (drawn its own way, or on a ground no style is on) is ringed in coral.
  #tidied() {
    const layer = this.#layer, doc = this.#win.document, undo = [], calm = this.#calm();
    layer.setAttribute('data-mode', 'tidy'); this.#pressed('tidy');
    // (the letters' fill too: a page can paint them apart from their colour, as Framer does, and the fill is what shows)
    const PROPS = ['font-family', 'font-size', 'font-weight', 'color', '-webkit-text-fill-color', 'text-decoration-line', 'text-transform', 'font-style', 'letter-spacing'];
    const took = [], left = [];
    for (const f of this.#folds) {
      const els = this.#byRole.get(f.from) ?? [];
      if (!f.to) { left.push(...els); continue; }
      const model = this.#byRole.get(f.to)?.[0]; if (!model) continue;
      const ms = this.#win.getComputedStyle(model);
      for (const el of els) {
        const es = this.#win.getComputedStyle(el), change = PROPS.filter((p) => es.getPropertyValue(p) !== ms.getPropertyValue(p));
        for (const p of change) this.#set(undo, el, p, ms.getPropertyValue(p), 'color, font-size, letter-spacing', calm);
        if (change.length) took.push(el);
      }
    }
    this.#undo = undo;
    const mark = () => {
      for (const el of took) { const b = this.#box(el), e = doc.createElement('div'); e.className = 'fold'; e.style.cssText = `left:${px(b.x - 3)};top:${px(b.y - 3)};width:${px(b.w + 6)};height:${px(b.h + 6)}`; layer.append(e); }
      for (const el of left) { const b = this.#box(el), e = doc.createElement('div'); e.className = 'left'; e.style.cssText = `left:${px(b.x - 4)};top:${px(b.y - 4)};width:${px(b.w + 8)};height:${px(b.h + 8)}`; layer.append(e); }
    };
    // the outlines are drawn where the pieces land, once the change has played
    if (calm) mark(); else this.#scope.timeout(mark, BEAT.move);
    // Write only when the sheet changes something: nothing to write is not a thing to press
    this.#offer(this.#win.__plumberWrite && took.length ? 'write' : null);
    this.#say(took.length || left.length ? `Tidier sheet · ${took.length} ${took.length === 1 ? 'piece takes' : 'pieces take'} a style${left.length ? ` · ${left.length} left as drawn` : ''} · T puts it back` : 'Every piece of text is already drawn in a style of its role · T to go back');
    this.#arm();
  }

  // Where the eye goes on the first screen (section 34), from the command's reading of its pixels (21.20): each stop
  // numbered at its strongest point, and the page's main action (section 30) outlined in mint, with the stop it is.
  #eyed() {
    const layer = this.#layer, doc = this.#win.document, e = this.#eye;
    layer.setAttribute('data-mode', 'eye'); this.#pressed('eye');
    if (!e?.stops?.length) { this.#say('No reading of where the eye goes on this page · E to go back', 'butter'); this.#arm(); return; }
    this.#modeScroll(); this.#win.scrollTo({ top: 0, behavior: this.#calm() ? 'auto' : 'smooth' });
    // Each number sits just outside its thing and never on a word: left of its first line, else right, above or
    // below, the first place clear of every block of words and every number already placed. A thing inside an
    // earlier stop's thing (the words in a button) is placed against that thing, so the two numbers do not meet.
    const R = 11, things = [], dots = [], wide = doc.documentElement.scrollWidth;
    const hits = (x, y) => x - R < 0 || x + R > wide || y - R < 0 || this.#solid.some((u) => u.words && x + R > u.x && x - R < u.x + u.w && y + R > u.y && y - R < u.y + u.h) || dots.some((d) => Math.hypot(d.x - x, d.y - y) < 2 * R + 4);
    e.stops.forEach((s, k) => {
      const own = s.box, b = things.find((p) => own.x >= p.x - 1 && own.x + own.w <= p.x + p.w + 1 && own.y >= p.y - 1 && own.y + own.h <= p.y + p.h + 1) ?? own, mid = b.y + Math.min(b.h, 28) / 2;
      const tries = [[b.x - R - 5, mid], [b.x + b.w + R + 5, mid], [b.x + Math.min(b.w, 40) / 2, b.y - R - 5], [b.x + Math.min(b.w, 40) / 2, b.y + b.h + R + 5]];
      const [x, y] = tries.find(([x, y]) => !hits(x, y)) ?? tries[0];
      const d = doc.createElement('div'); d.className = 'stop'; d.textContent = String(k + 1); d.style.cssText = `left:${px(x)};top:${px(y)}`; layer.append(d);
      things.push(own); dots.push({ x, y });
    });
    const A = e.action;
    if (A) { const b = A.box, o = doc.createElement('div'); o.className = 'act'; o.style.cssText = `left:${px(b.x - 4)};top:${px(b.y - 4)};width:${px(b.w + 8)};height:${px(b.h + 8)}`; layer.append(o); }
    const said = A ? (A.what ? `"${A.what.slice(0, 28)}"` : 'its main action') : null;
    this.#say(!A ? 'Where the eye goes first · no button here is drawn as the main action · E to go back'
      : A.louder?.length ? `Where the eye goes first · the main action ${said} is ${A.stop ? `stop ${A.stop}` : 'not in the first five'}, and ${A.louder.length} pressable ${A.louder.length === 1 ? 'thing pulls' : 'things pull'} harder · E to go back`
      : `Where the eye goes first · the main action ${said} is ${A.stop ? `stop ${A.stop}` : 'not in the first five'}, and pulls hardest of what can be pressed · E to go back`, A && !A.louder?.length ? 'mint' : A ? 'coral' : 'sky');
    this.#arm();
  }

  // the marks cut off under the page's top bar, while the page is scrolled (at the top, the bar is the page's own)
  #clip() { if (this.#layer) { const y = px(this.#win.scrollY + this.#bar), far = '1000000px'; this.#layer.style.clipPath = this.#bar && this.#win.scrollY > 0 ? `polygon(-${far} ${y}, ${far} ${y}, ${far} ${far}, -${far} ${far})` : ''; } }

  #calm() { return this.#win.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  // A declaration set on the page's own element, remembered so it can be put back to the letter
  #set(undo, el, prop, value, moving, calm) { const s = el.style, was = [s.getPropertyValue(prop), s.getPropertyValue('transition')]; undo.push({ back: () => s.setProperty(prop, was[0]), tidy: () => { s.setProperty('transition', was[1]); if (el.getAttribute('style') === '') el.removeAttribute('style'); } }); if (!calm) s.setProperty('transition', `${moving} ${BEAT.move}ms ${SPRING}`); s.setProperty(prop, value); }

  // the fix as a move: the thing goes where the page keeps such things, on the overlay's spring, and the mark lands
  #move(m) {
    const layer = this.#layer, calm = this.#calm(), undo = [];
    const shift = this.#apply(m, undo, calm);
    if (shift) for (const own of layer.querySelectorAll('.own')) own.style.translate = shift;
    this.#undo = undo;
    layer.setAttribute('data-point', '');
    const pill = layer.querySelector('.pl-pill'), land = () => { layer.setAttribute('data-landed', ''); if (pill && m.landed) { pill.dataset.hue = 'sky'; pill.textContent = m.landed; } };
    if (calm) land(); else this.#scope.timeout(land, BEAT.move);
  }

  // A miss's fix set on the page, as it would be written (section 23): the one declaration that puts the thing on its
  // line, set to a value the page already has; where the reading found none, the thing is only carried there. For
  // an edge, the shift it travels, so its mark can travel with it.
  #apply(m, undo, calm) {
    const set = (el, prop, value, moving) => this.#set(undo, el, prop, value, moving, calm);
    if (m.kind === 'edge') {
      const shift = m.in === 'column' ? `${px(-m.by)} 0px` : `0px ${px(-m.by)}`;
      if (m.code?.found && m.code.el) set(m.code.el, m.code.property, m.code.to, m.code.property);
      else for (const el of m.els ?? []) set(el, 'translate', shift, 'translate');
      return shift;
    }
    if (m.kind === 'size') for (const el of m.els ?? []) set(el, 'font-size', `${m.near}px`, 'font-size');
    return null;
  }

  // ── three layouts for this (layouts.js) ─────────────────────────────────────
  #lay = null;  // the component picked and its three layouts: { comp, picks, all, k, snap }
  #held = null; // a layout's preview kept on the page while it is written, until the dev server's update lands

  /** Three layouts for a part of the page (layouts.js): point at a card, a row or a header and click it; the three play
   *  in place, ← → between them, Enter keeps one, W writes it, Esc puts the page back. Again, to go back. */
  layouts() {
    if (!this.#send('layouts')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    this.#lay = null;
    if (this.#phase !== 'picking') { this.#light(); return; }
    this.#picking();
  }

  // Pointing outlines the component under the pointer and every copy of it; a click picks it. The page's own click is
  // kept from it, so a card that is a link is picked, not followed.
  #picking(said = null) {
    const layer = this.#layer, scope = this.#scope, win = this.#win;
    layer.setAttribute('data-mode', 'layouts'); this.#pressed('layouts');
    this.#say(said ?? (LAYOUTS ? 'Point at a card, a row or a header, and click it' : 'Layouts could not be loaded'), said || !LAYOUTS ? 'butter' : 'sky');
    this.#arm();
    if (!LAYOUTS) return;
    let over = null, comp = null;
    const ours = (t) => t === this.#host || this.#host?.contains(t);
    scope.listen(win, 'pointermove', (e) => { if (e.target === over || ours(e.target)) return; over = e.target; comp = LAYOUTS.componentAt(win, e.target); this.#outline(comp); }, { passive: true, capture: true });
    // (a press is kept from the page too: a link pressed would take the focus, and draw its focus ring on the layouts)
    scope.listen(win, 'pointerdown', (e) => { if (!ours(e.target)) e.preventDefault(); }, true);
    scope.listen(win, 'mousedown', (e) => { if (!ours(e.target)) e.preventDefault(); }, true);
    scope.listen(win, 'click', (e) => { if (ours(e.target)) return; const c = (over === e.target && comp) || LAYOUTS.componentAt(win, e.target); e.preventDefault(); e.stopPropagation(); if (c) this.#pick(c, c.copies.find((x) => x.root.contains(e.target))?.root ?? null); else this.#say('No card, row or header here: nothing round it is drawn more than once, or as one box of parts · point at another part', 'butter'); }, true);
    scope.onEnd(() => { for (const e of [...(this.#layer?.querySelectorAll('.pick, .pick-pill') ?? [])]) e.remove(); });
  }

  // the component and its copies outlined: the one in hand in the instrument's hue, its copies quietly; a pill says
  // how many the page draws alike
  #outline(comp, quiet = false) {
    const layer = this.#layer, doc = this.#win.document; if (!layer) return;
    for (const e of [...layer.querySelectorAll('.pick, .pick-pill')]) e.remove();
    if (!comp) return;
    // outlined 4px out, or half the space between two copies where they sit closer: copies that touch (a list's rows)
    // share a seam, not two outlines drawn over each other
    const boxes = comp.copies.slice(0, 80).map((c) => this.#box(c.root));
    let room = 8; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], c = boxes[j], dx = Math.max(a.x, c.x) - Math.min(a.x + a.w, c.x + c.w), dy = Math.max(a.y, c.y) - Math.min(a.y + a.h, c.y + c.h); const apart = Math.max(dx, dy); if (apart < -1) continue; room = Math.min(room, Math.max(0, apart)); }
    const out = Math.max(0, Math.min(4, Math.floor(room / 2) - 1));
    boxes.forEach((b, k) => { const e = doc.createElement('div'); e.className = `pick${k && !quiet ? ' copy' : ''}${quiet ? ' copy' : ''}`; e.style.cssText = `left:${px(b.x - out)};top:${px(b.y - out)};width:${px(b.w + 2 * out)};height:${px(b.h + 2 * out)}`; layer.append(e); });
    if (quiet) return;
    const b = this.#box(comp.copies[0]?.root ?? comp.root), pill = doc.createElement('span'), n = comp.copies.length, wide = doc.documentElement.scrollWidth;
    pill.className = 'pl-pill role pick-pill'; pill.dataset.hue = 'sky';
    pill.textContent = `${this.#compName(comp) ?? (comp.kind === 'media' ? 'A picture and its words' : comp.kind === 'row' ? 'A row' : 'A card')} · ${n > 1 ? `${n} alike` : 'drawn once'}`;
    pill.style.cssText = `left:${px(Math.min(b.x, wide - 220))};top:${px(Math.max(0, b.y - 32))};opacity:1`;
    layer.append(pill);
  }

  // what a designer calls the component (names.js), the same name its pill, the bar and its layouts' words say
  #compName(comp) {
    if (comp.called !== undefined) return comp.called;
    try { comp.called = NAMES.componentName(NAMES.componentFacts(this.#win, comp.copies[0]?.root ?? comp.root, comp.copies.length, this.#names), this.#names)?.name ?? null; } catch { comp.called = null; }
    return comp.called;
  }

  // The arrangements made and judged (layouts.js), after the bar has had a frame to say so
  async #pick(comp, anchor = null) {
    if (!this.#send('picked')) return;
    this.#fresh();
    // `anchor`: the copy that was clicked, kept where it is on the screen while the layouts change round it
    this.#lay = { comp, picks: [], all: [], k: 0, snap: null, anchor: anchor ?? comp.copies[0]?.root ?? comp.root };
    this.#outline(comp);
    this.#say('Finding three layouts in this page\'s own spaces and lines…', 'sky');
    this.#arm();
    const scope = this.#scope, run = this.#run, win = this.#win;
    await scope.wait(new Promise((done) => scope.frame(() => scope.timeout(done, 30))));
    if (run !== this.#run) return;
    // every element a layout could touch (the copies, all inside them, and what holds them), kept to the letter before
    // anything is tried, so the page goes back exactly as it was drawn (found by a test: style="" was left on 17)
    const reach = comp.copies.flatMap((c) => [c.root, c.root.parentElement, ...c.root.querySelectorAll('*')]).filter(Boolean);
    const kept = LAYOUTS.snapshot(reach);
    let got = null;
    this.#compName(comp);
    try { got = LAYOUTS.threeLayouts(win, comp, LAYOUTS.systemOf(win, this.#last)); } catch { got = null; }
    LAYOUTS.putBack(kept);
    if (!got) { if (!this.#send('failed')) return; this.#fresh(); this.#lay = null; this.#picking('These layouts could not be made · point at another part'); return; }
    if (!this.#send('laid')) return;
    this.#fresh();
    Object.assign(this.#lay, { picks: got.picks, all: got.all, snap: kept });
    this.#showLayout(0);
  }

  // One of the three on every copy, played from what is on the page now; the bar says what it does and why it fits
  #showLayout(k, play = true) {
    const L = this.#lay, one = this.#one, doc = this.#win.document;
    this.#layer.setAttribute('data-mode', 'layouts'); this.#pressed('layouts');
    one.open.replaceChildren(); one.el.removeAttribute('data-open');
    const note = (text, cls = 'note') => one.open.append(Object.assign(doc.createElement('span'), { className: cls, textContent: text }));
    if (!L.picks.length) {
      // none kept to the page: why, as a designer would say it, and what stopped them, the commonest first
      const none = LAYOUTS.whyNone(this.#win, L.comp, L.all);
      this.#outline(L.comp, true);
      this.#say(none.head, 'butter');
      for (const r of none.notes) note(r);
      if (one.open.children.length) one.el.setAttribute('data-open', '');
      this.#offer(null); this.#arm(); return;
    }
    L.k = ((k % L.picks.length) + L.picks.length) % L.picks.length;
    const pick = L.picks[L.k], kept = this.#phase === 'kept';
    if (play) this.#play(pick);
    this.#say(kept ? 'Kept · W writes it into your code · Esc puts the page back' : `Layout ${L.k + 1} of ${L.picks.length}${L.picks.length > 1 ? ' · ← → for the others' : ''} · Enter keeps it`, kept ? 'mint' : 'sky');
    note(pick.words, 'title'); note(pick.fits);
    one.el.setAttribute('data-open', '');
    this.#offer(this.#win.__plumberWrite ? 'write' : null);
    this.#arm();
  }

  // The layout set on every copy, moved there as one body on the overlay's spring (each part from where it was drawn
  // to where it lands); the page as it was is kept, to be put back to the letter
  #play(pick) {
    const L = this.#lay, win = this.#win, calm = this.#calm(), scope = this.#scope, layer = this.#layer;
    for (const e of [...layer.querySelectorAll('.pick, .pick-pill')]) e.remove();
    const copies = L.comp.copies, parts = copies.flatMap((c) => c.slots.map((el) => ({ el, root: c.root }))), roots = copies.map((c) => c.root);
    const rect = (el) => el.getBoundingClientRect(), before = new Map([...roots, ...parts.map((x) => x.el)].map((el) => [el, rect(el)]));
    // what every one of the three touches, kept once with the page as it was
    if (!L.snap) L.snap = LAYOUTS.snapshot(L.picks.flatMap((p) => p.sets.map((s) => s[0])));
    const held = L.anchor.getBoundingClientRect().top;
    LAYOUTS.putBack(L.snap);
    for (const [el, p, v] of pick.sets) el.style.setProperty(p, v);
    // the copy that was clicked stays where the eye is: the page scrolls by as much as the layout moved it (and goes
    // back to where it was when the layouts are left)
    const moved = L.anchor.getBoundingClientRect().top - held;
    if (Math.abs(moved) > 0.5) { this.#modeScroll(); win.scrollBy({ top: moved, behavior: 'instant' }); for (const [el, r] of before) before.set(el, new DOMRect(r.x, r.y - moved, r.width, r.height)); }
    this.#undo = [{ back: () => LAYOUTS.putBack(L.snap), tidy: () => {} }];
    const land = () => this.#outline(L.comp, true);
    if (calm) { land(); return; }
    const after = new Map([...before.keys()].map((el) => [el, rect(el)])), anims = [];
    const go = (el, frames) => { try { anims.push(el.animate(frames, { duration: BEAT.move, easing: SPRING })); } catch { /* an element that cannot move */ } };
    for (const el of roots) { const a = before.get(el), b = after.get(el), dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) + Math.abs(dy) > 0.5) go(el, [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }]); }
    for (const { el, root } of parts) {
      const a = before.get(el), b = after.get(el), ra = before.get(root), rb = after.get(root);
      const dx = (a.left - ra.left) - (b.left - rb.left), dy = (a.top - ra.top) - (b.top - rb.top), sx = b.width ? a.width / b.width : 1, sy = b.height ? a.height / b.height : 1;
      // a picture changes size as it moves; words only move (scaled, they would stretch)
      const grows = el.matches?.('img,video,picture,canvas') || el.querySelector?.('img,video,picture,canvas') && (Math.abs(sx - 1) > 0.02 || Math.abs(sy - 1) > 0.02);
      if (Math.abs(dx) + Math.abs(dy) > 0.5 || grows) go(el, grows ? [{ translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}`, transformOrigin: '0 0' }, { translate: '0px 0px', scale: '1 1', transformOrigin: '0 0' }] : [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }]);
    }
    scope.onEnd(() => { for (const a of anims) a.cancel(); });
    scope.timeout(land, BEAT.move);
  }

  // The layout written into the code: the classes on the lines that draw it (src/shape-layout-write.ts), through the
  // function the command lends. The preview stays on the page until the dev server's update has landed.
  async #writeLayout() {
    const lent = this.#win.__plumberWrite, L = this.#lay, pick = L?.picks[L.k], win = this.#win;
    if (!lent) { this.#say('Writing needs the window plumber shape --live opens', 'butter'); return; }
    if (!pick) return;
    // read with the page as it was: which class sets each property now, and which class takes its place
    LAYOUTS.putBack(L.snap);
    let ask; try { ask = LAYOUTS.writeAsk(win, L.comp, pick); } finally { for (const [el, p, v] of pick.sets) el.style.setProperty(p, v); }
    if (!this.#send('write')) return;
    this.#held = this.#undo; this.#undo = null;
    this.#fresh(); this.#clearModes();
    this.#layer.setAttribute('data-mode', 'writing');
    this.#say('Writing the layout into your code…', 'sky');
    this.#arm();
    const scope = this.#scope, run = this.#run;
    const got = await scope.wait(Promise.resolve(lent({ address: win.location.href, width: win.innerWidth, layout: { words: ask.words, els: ask.els, drawn: ask.drawn, skipped: ask.skipped } })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) {
      if (!this.#send('failed')) return;
      this.#fresh(); this.#dropHeld(); this.#lay = null; this.#light(); this.#say(`Nothing written · ${got?.error ?? 'the command did not answer'}`, 'coral'); this.#arm(); return;
    }
    if (!this.#send('wrote')) return;
    this.#fresh();
    this.#wrote = { ...got, layout: true };
    this.#layer.setAttribute('data-mode', 'written');
    this.#sayWritten(null);
    this.#arm();
    if (got.files) this.#afterUpdate(() => this.#landed()); else this.#landed();
  }

  // the preview held through a write, put back: the page is what its code draws
  #dropHeld() { const h = this.#held; this.#held = null; if (h) for (const u of [...h].reverse()) { u.back(); u.tidy(); } }

  // after a layout's write has landed: the copies outlined in mint where the code now draws them
  #layLanded() {
    const layer = this.#layer, doc = this.#win.document, comp = this.#lay?.comp;
    layer.setAttribute('data-mode', 'written');
    for (const c of comp?.copies ?? []) { if (!c.root.isConnected || !this.#shown(c.root)) continue; const b = this.#box(c.root), e = doc.createElement('div'); e.className = 'done'; e.style.cssText = `left:${px(b.x - 4)};top:${px(b.y - 4)};width:${px(b.w + 8)};height:${px(b.h + 8)}`; layer.append(e); }
    this.#sayWritten(null);
    const w = this.#wrote;
    if (w?.edits) { for (const e of [...this.#one.open.querySelectorAll('.note')].filter((x) => /^Waiting for your dev server/.test(x.textContent))) e.remove(); this.#say(`Written · ${w.edits} ${w.edits === 1 ? 'edit' : 'edits'} in ${w.files} ${w.files === 1 ? 'file' : 'files'}${w.skipped?.length ? ` · ${w.skipped.length} not written` : ''}`, 'mint'); this.#note('The layout is now drawn from your code · U takes it back'); }
    this.#arm();
  }

  /** Where the layouts stand, as plain data, for a caller driving the view. */
  get layout() {
    const L = this.#lay; if (!L) return { phase: this.#phase };
    return { phase: this.#phase, k: L.k, of: L.picks.length, picks: L.picks.map((p) => ({ key: p.key, words: p.words, fits: p.fits, score: p.score })), tried: L.all.length, ok: L.all.filter((x) => x.ok).map((x) => [x.key, x.score]), lost: L.all.filter((x) => !x.ok).map((x) => [x.key, x.lost]), copies: L.comp.copies.length, kind: L.comp.kind, words: L.comp.words };
  }

  // ── what each part does when things change (holds.js) ───────────────────────
  #hd = null;       // the reading and where the walk is: { r, items: [{ name, words, holds, of }], k }
  #holdChain = Promise.resolve(); // holds.js's window changes, one after another (a clear never overtakes a show)
  #holdQueue(f) { this.#holdChain = this.#holdChain.then(f).catch(() => null); return this.#holdChain; }

  /** What each part does when things change (holds.js): every component pushed by a phone's width and the larger
   *  text a reader can set (with the command's window), its own content longer, its lists at none, one and many; then
   *  ← → walk what broke, each shown on the page under the condition that broke it. Again (or Esc), the page back. */
  holds() {
    if (!this.#send('holds')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'holding') { this.#hd = null; this.#light(); return; }
    this.#hold();
  }
  async #hold() {
    const scope = this.#scope, run = this.#run, win = this.#win, layer = this.#layer;
    layer.setAttribute('data-mode', 'holds'); this.#pressed('holds');
    this.#say(`Pushing each part: ${win.__plumberWindow ? 'a phone\'s width, larger text, ' : ''}longer words, lists at none, one and many…`, 'sky');
    this.#arm();
    let got;
    let H = null;
    try { H = await scope.wait(loadHolds()); } catch (e) { got = { error: String(e?.message ?? e) }; }
    if (run !== this.#run) return;
    if (H) { try { got = await scope.wait(this.#holdQueue(() => H.changesOf(win, { window: win.__plumberWindow, reading: this.#last }))); } catch (e) { got = { error: String(e?.message ?? e) }; } }
    if (run !== this.#run) return;
    if (!got || got.error) {
      if (!this.#send('failed')) return;
      this.#fresh(); this.#light(); this.#say(`The parts could not be pushed · ${got?.error ?? 'nothing came back'}`, 'coral'); this.#arm(); return;
    }
    if (!this.#send('heard')) return;
    this.#fresh();
    const items = [];
    for (const c of got.components ?? []) for (const g of c.said ?? []) items.push({ name: c.name, copies: c.copies, holds: c.holds ?? [], words: g.words, of: g.of });
    this.#hd = { r: got, items, k: 0 };
    this.#showHold(0);
  }
  // One break on the page under its condition, ringed, and said in the bar; with nothing broken, what held
  async #showHold(k) {
    const H = this.#hd, scope = this.#scope, run = this.#run, win = this.#win, doc = win.document, one = this.#one;
    this.#layer.setAttribute('data-mode', 'holds'); this.#pressed('holds');
    one.open.replaceChildren(); one.el.removeAttribute('data-open');
    for (const e of [...this.#layer.querySelectorAll('.brk')]) e.remove();
    // leaving the walk (not stepping along it) takes the condition off the page and puts the window back
    scope.onEnd(() => { for (const e of [...(this.#layer?.querySelectorAll('.brk') ?? [])]) e.remove(); if (this.#phase !== 'held') this.#holdQueue(() => HOLDS?.clearChange(win)); });
    const tried = (H.r.components ?? []).filter((c) => c.tried?.length).length;
    if (!H.items.length) {
      this.#say(`Every part holds · ${tried} tried${H.r.narrow ? ` at ${H.r.narrow} wide and at ${H.r.text}px text` : ''}, with longer words and lists at none, one and many`, 'mint');
      this.#arm(); return;
    }
    H.k = ((k % H.items.length) + H.items.length) % H.items.length;
    const it = H.items[H.k], note = (text, cls = 'note') => one.open.append(Object.assign(doc.createElement('span'), { className: cls, textContent: text }));
    // what it is and what held, then the break, in the part's own name
    // (the bar's line keeps its first part whole and drops the rest when short of room: the break is the title above it)
    note(it.words, 'title');
    note(`${it.name}${it.copies > 1 ? `, ${it.copies} alike` : ''}${it.holds.length ? ` · holds ${it.holds.slice(0, 4).join(', ')}${it.holds.length > 4 ? ` and ${it.holds.length - 4} more` : ''}` : ''}`);
    one.el.setAttribute('data-open', '');
    this.#say(`${H.k + 1} of ${H.items.length} breaks${H.items.length > 1 ? ' · ← → the others' : ''} · H puts the page back`, 'coral');
    this.#arm();
    const at = await scope.wait(this.#holdQueue(() => HOLDS.showChange(win, it.of[0])));
    if (run !== this.#run || !at) return;
    // the page's own ring from holds.js gives way to the view's: one mark, in the overlay's colour for "wrong"
    for (const e of [...doc.querySelectorAll('.__holds__')]) e.style.display = 'none';
    const b = doc.createElement('div'); b.className = 'brk';
    b.style.cssText = `left:${px(at.ring.x + win.scrollX - 4)};top:${px(at.ring.y + win.scrollY - 4)};width:${px(at.ring.w + 8)};height:${px(at.ring.h + 8)}`;
    this.#layer.append(b);
  }
  /** Where the walk of what holds stands, as plain data, for a caller driving the view. */
  get holding() { const H = this.#hd; return { phase: this.#phase, k: H?.k ?? null, of: H?.items.length ?? 0, words: H?.items[H.k]?.words ?? null, tried: (H?.r.components ?? []).filter((c) => c.tried?.length).length }; }

  // ── edit on the page (edit.js) ──────────────────────────────────────────────
  #ed = null; // the edit in hand, while the view is in edit

  /** Edit on the page (edit.js): point at a part and click it, drag its padding, gaps or edge, ↑ ↓ its type; W writes the
   *  changes, U takes them back. Again (or Esc), to put the page back. */
  edit() {
    if (!this.#send('edit')) return;
    this.#fresh(); this.#restore(); this.#clearModes();
    if (this.#phase !== 'editing') { this.#light(); return; }
    const layer = this.#layer, one = this.#one;
    layer.setAttribute('data-mode', 'edit'); this.#pressed('edit');
    if (!EDIT) { this.#say('Edit could not be loaded', 'butter'); this.#arm(); return; }
    const doc = this.#win.document;
    const ed = this.#ed = EDIT.editMode(this.#win, {
      root: layer.getRootNode(), layer, reading: this.#last, calm: this.#calm(),
      say: (words, hue) => this.#say(words, hue),
      // the changes in hand, one quiet pill each, in the bar's grown part
      list: (lines) => { one.open.replaceChildren(...lines.slice(0, 6).map((t) => Object.assign(doc.createElement('span'), { className: 'pl-pill change', textContent: t, title: t }))); for (const c of one.open.children) c.dataset.hue = 'sky'; if (lines.length > 6) one.open.append(Object.assign(doc.createElement('span'), { className: 'note', textContent: `and ${lines.length - 6} more` })); if (lines.length) one.el.setAttribute('data-open', ''); else one.el.removeAttribute('data-open'); },
      offer: (kind) => this.#offer(kind && this.#win.__plumberWrite ? kind : null),
    });
    // leaving edit, by any key, puts the page back to the letter (unless the write holds the preview)
    this.#scope.onEnd(() => { ed.close(); if (this.#ed === ed) this.#ed = null; });
    this.#say('Reading this page\'s tokens…', 'sky');
    this.#arm();
    ed.open();
  }

  // The edit written into the code: each change as the page's own class, on the lines that draw it
  // (src/shape-edit-write.ts), through the function the command lends. The preview stays on the page until the dev
  // server's update has landed.
  async #writeEdit() {
    const lent = this.#win.__plumberWrite, ed = this.#ed, win = this.#win;
    if (!lent) { this.#say('Writing needs the window plumber shape --live opens', 'butter'); return; }
    if (!ed?.count) { this.#say('Nothing changed yet · drag a side or a gap, or ↑ ↓ on words', 'butter'); return; }
    const ask = ed.ask(), checks = ed.checks;
    if (!this.#send('write')) return;
    // what the preview showed, kept in the tab: a dev server that reloads the page for the write (a token's change)
    // takes the view with it, and the view that opens again holds the code to it
    keepHeld(win, checks);
    this.#held = ed.hold();
    this.#fresh(); this.#clearModes();
    this.#layer.setAttribute('data-mode', 'writing');
    this.#say(`Writing ${ask.changes.length} ${ask.changes.length === 1 ? 'change' : 'changes'} into your code…`, 'sky');
    this.#arm();
    const scope = this.#scope, run = this.#run;
    const got = await scope.wait(Promise.resolve(lent({ address: win.location.href, width: win.innerWidth, edit: ask })).catch((e) => ({ error: String(e?.message ?? e) })));
    if (run !== this.#run) return;
    if (!got || got.error) {
      if (!this.#send('failed')) return;
      this.#fresh(); this.#dropHeld(); this.#light(); this.#say(`Nothing written · ${got?.error ?? 'the command did not answer'}`, 'coral'); this.#arm(); return;
    }
    if (!this.#send('wrote')) return;
    this.#fresh();
    // a token's write with the site read for it: where the before and after of its pages is being made (a line of the
    // writer's answer, not something left unwritten)
    const proof = got.proof ?? (got.skipped ?? []).map(String).find((x) => x.startsWith('proof: '))?.slice(7) ?? null;
    this.#wrote = { ...got, skipped: (got.skipped ?? []).filter((x) => !String(x).startsWith('proof: ')), edit: true, checks, proof };
    this.#layer.setAttribute('data-mode', 'written');
    this.#sayWritten(null);
    this.#arm();
    // nothing written: the preview goes now, and the page is as its code draws it
    if (got.files) this.#afterUpdate(() => this.#landed()); else this.#landed();
  }

  // After an edit's write has landed: the parts outlined in mint where the code now draws them, and the code held to
  // the preview: each value it draws against the value that was shown
  #editLanded() {
    const w = this.#wrote;
    takeHeld(this.#win); // landed without a reload: nothing to carry over
    this.#layer.setAttribute('data-mode', 'written');
    const held = this.#heldTo(w?.checks ?? []);
    this.#sayWritten(null);
    if (w?.edits) {
      for (const e of [...this.#one.open.querySelectorAll('.note')].filter((x) => /^Waiting for your dev server/.test(x.textContent))) e.remove();
      this.#say(`Written · ${w.edits} ${w.edits === 1 ? 'edit' : 'edits'} in ${w.files} ${w.files === 1 ? 'file' : 'files'}${w.skipped?.length ? ` · ${w.skipped.length} not written` : ''}`, 'mint');
      this.#note(this.#heldWords(held, w));
      if (w.proof) this.#note(`Your other pages, before and after, in a moment: ${w.proof}`);
    }
    this.#arm();
  }
  // The written code held to the preview: each value it draws now against the value that was shown, and every part it
  // changed outlined in mint where the code now draws it
  #heldTo(checks) {
    const layer = this.#layer, doc = this.#win.document, win = this.#win, off = [], outlined = new Set();
    let same = 0, all = 0;
    for (const c of checks) {
      for (const el of c.els) {
        if (!el?.isConnected) continue;
        const s = win.getComputedStyle(el);
        for (const [p, v] of c.to) { all++; const now = s.getPropertyValue(p).trim(); if (Math.abs(parseFloat(now) - parseFloat(v)) < 0.51 || now === v) same++; else if (off.length < 3) off.push(`its ${p} is ${now}, the preview showed ${v}`); }
        if (outlined.has(el) || !this.#shown(el)) continue; outlined.add(el);
        const b = this.#box(el), e = doc.createElement('div'); e.className = 'done'; e.style.cssText = `left:${px(b.x - 3)};top:${px(b.y - 3)};width:${px(b.w + 6)};height:${px(b.h + 6)}`; layer.append(e);
      }
    }
    return { same, all, off };
  }
  // what the bar says of it: only what was written is held to the preview (a change not written draws as before)
  #heldWords({ same, all, off }, w) {
    if (w?.skipped?.length || !all) return 'What was written is outlined · U takes it back';
    return same === all ? 'Your code now draws what you previewed · U takes it back' : `${all - same} of ${all} values draw differently from the preview: ${off.join('; ')} · U takes it back`;
  }

  /** After the dev server reloaded the page for a write (a change it could not hot-update): the view opened again on the
   *  new page says what was written, and U takes it back, as it would have before the reload. */
  resume(wrote) {
    if (!wrote?.id || !this.#send('resume')) return;
    this.#fresh();
    // (an edit's token proof comes back as a line of the answer: where it is, not something left unwritten)
    const proof = wrote.proof ?? (wrote.skipped ?? []).map(String).find((x) => x.startsWith('proof: '))?.slice(7) ?? null;
    wrote = { ...wrote, skipped: (wrote.skipped ?? []).filter((x) => !String(x).startsWith('proof: ')) };
    this.#wrote = { ...wrote };
    this.#layer.setAttribute('data-mode', 'written');
    this.#sayWritten(null);
    for (const e of [...this.#one.open.querySelectorAll('.note')].filter((x) => /^Waiting for your dev server/.test(x.textContent))) e.remove();
    this.#say(`Written · ${wrote.edits} ${wrote.edits === 1 ? 'edit' : 'edits'} in ${wrote.files} ${wrote.files === 1 ? 'file' : 'files'}${wrote.skipped?.length ? ` · ${wrote.skipped.length} not written` : ''}`, 'mint');
    // the page the dev server loaded, held to what the preview showed before the reload: the values kept in the tab,
    // on the elements that draw them now (the same line of code, the same copy of it)
    const held = takeHeld(this.#win);
    if (held) { const got = this.#heldTo(held); this.#heldLast = { ...got, found: held.map((c) => c.els.length), skipped: wrote.skipped?.length ?? 0 }; this.#note(`Your dev server reloaded the page · ${this.#heldWords(got, wrote)}`); }
    else this.#note('Your dev server reloaded the page with it · U takes it back');
    if (proof) this.#note(`Your other pages, before and after, in a moment: ${proof}`);
    this.#arm();
  }

  #heldLast = null;
  /** The written code held to the preview after a dev server's reload, as plain data: { same, all, off, found }. */
  get held() { return this.#heldLast; }

  /** Where the edit stands, as plain data, for a caller driving the view. */
  get editing() { return this.#ed?.state ?? { phase: this.#phase }; }

  // Put the page back as it was. `again`: the thing travels back on the spring, and (`relight`) the same miss stays
  // lit; the transition that carries it is taken off when it has landed, or at once if the state is left before that
  // (the state's scope sees to both). Without `again` everything is put back at once.
  #restore(again = false, relight = again) {
    const undo = this.#undo; this.#undo = null;
    if (undo) {
      // last set, first put back: an element given several declarations remembers, for each, what the one before left
      const back = [...undo].reverse();
      for (const u of back) u.back();
      let done = false; const tidy = () => { if (!done) { done = true; for (const u of back) u.tidy(); } };
      if (again) { this.#scope.timeout(tidy, BEAT.move + 40); this.#scope.onEnd(tidy); } else tidy();
    }
    if (relight && this.#layer) { this.#light(); this.#layer.setAttribute('data-point', ''); }
  }
}

// Every line of words on the page, where it is drawn now, in page coordinates: one box a line of each text node (the
// overlay's own left out)
function wordLines(win, skip = null) {
  const doc = win.document, out = [], r = doc.createRange(), walk = doc.createTreeWalker(doc.body, 4), sx = win.scrollX, sy = win.scrollY;
  for (let n = walk.nextNode(), k = 0; n && k < 20000; n = walk.nextNode(), k++) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement; if (!e || (skip && (e === skip || skip.contains(e)))) continue;
    r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 0.5 && q.height > 0.5) out.push({ x: q.left + sx, y: q.top + sy, w: q.width, h: q.height });
    if (out.length > 8000) break;
  }
  return out;
}

// ── what a write was held to, across a dev server's reload ───────────────────
// The values the preview showed, kept in the tab (sessionStorage) while the write goes out: each element by the line of
// code that draws it and which of that line's copies it is (or, with no stamp, its place under the body), so the page
// the dev server loads again can be held to them. Taken once; a minute old, it is no one's. (A stamp ends in the hash
// of its file, which the write itself changes: the line is matched by its file, line and column.)
const HELD = 'plumber-shape-held';
const placeOf = (win, el) => {
  if (el === win.document.documentElement) return { root: true };
  const at = el.getAttribute?.('data-plumb-source');
  if (at) { const line = at.replace(/#.*$/, ''); return { at: line, k: [...win.document.querySelectorAll(`[data-plumb-source^="${win.CSS.escape(line)}#"], [data-plumb-source="${win.CSS.escape(line)}"]`)].filter((e) => e.getClientRects().length).indexOf(el) }; }
  const path = []; for (let e = el; e && e !== win.document.body; e = e.parentElement) path.unshift([...(e.parentElement?.children ?? [])].indexOf(e));
  return { path };
};
const elAt = (win, p) => {
  if (p.root) return win.document.documentElement;
  if (p.at) return [...win.document.querySelectorAll(`[data-plumb-source^="${win.CSS.escape(p.at)}#"], [data-plumb-source="${win.CSS.escape(p.at)}"]`)].filter((e) => e.getClientRects().length)[p.k] ?? null;
  let e = win.document.body; for (const k of p.path ?? []) { e = e?.children[k]; if (!e) return null; } return e;
};
function keepHeld(win, checks) {
  try { win.sessionStorage.setItem(HELD, JSON.stringify({ t: Date.now(), path: win.location.pathname, checks: checks.map((c) => ({ els: c.els.map((el) => placeOf(win, el)), to: c.to })) })); } catch { /* a page that keeps no storage: the reload says only that it was written */ }
}
function takeHeld(win) {
  let got = null;
  try { got = JSON.parse(win.sessionStorage.getItem(HELD) ?? 'null'); win.sessionStorage.removeItem(HELD); } catch { return null; }
  if (!got || Date.now() - got.t > 60000 || got.path !== win.location.pathname) return null;
  return got.checks.map((c) => ({ els: c.els.map((p) => elAt(win, p)).filter(Boolean), to: c.to }));
}

/** The view for one window. It fetches the overlay's tokens once (or takes them), and reads nothing until opened. */
/** The view, for a caller that already has the overlay's tokens (the installed overlay): nothing to wait for. */
/** What misses the page's shape, worst first, read from its top as the view reads it, with nothing drawn (ahead.js). */
export function missesOf(win) {
  const was = [win.scrollX, win.scrollY], moved = was[0] || was[1];
  if (moved) win.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  try { return weigh(survey(win, win.location.host, { live: true })); } finally { if (moved) win.scrollTo({ left: was[0], top: was[1], behavior: 'instant' }); }
}
// every miss in words, with how likely it is a slip, the likeliest and costliest first. `brief` is one line of Start here
function weigh(reading) {
  const m = reading.misses, n = (v) => Math.abs(v);
  // a thing by its words, or by what it is when it has none ("a picture or a box")
  const it = (w) => (/^a (?:text|picture|box|line|thing|picture or a box)$/.test(w) ? w : `“${w}”`), up = (w) => w.replace(/^a /, 'A ');
  const all = [
    ...m.edges.filter(offLine).map((e) => ({ kind: 'edge', ...e, value: `${n(e.by)}px off`, landed: 'on its line', brief: up(`${it(e.what)} sits ${n(e.by)}px off its ${e.in}’s line`), words: up(`${it(e.what)} sits ${n(e.by)}px off the ${e.edge} that ${e.keep} of the ${e.of} things in its ${e.in} share.`) })),
    ...m.spaces.filter(offStep).map((s) => ({ kind: 'space', ...s, value: `${s.is}px`, landed: `${s.step}px`, brief: `The space after ${it(s.between[0])} is ${s.is}px, the others ${s.step}px`, words: `The space between ${it(s.between[0])} and ${it(s.between[1])} is ${s.is}px where ${s.keep} of ${s.of} spaces beside it are ${s.step}px.` })),
    ...m.sizes.map((f) => ({ kind: 'size', ...f, value: `${f.size}px`, landed: `${f.near}px`, brief: up(`${it(f.what)} is ${f.size}px, the text like it ${f.near}px`), words: up(`${it(f.what)} is ${f.size}px where ${f.kept} ${f.kept === 1 ? 'piece' : 'pieces'} of text drawn the same in everything else ${f.kept === 1 ? 'is' : 'are'} ${f.near}px.`) })),
    ...m.shapes.map((s) => ({ kind: 'shape', ...s, value: `${n(s.by)}%`, landed: '', brief: `A picture is ${n(s.by)}% ${s.by > 0 ? 'wider' : 'taller'} than the others`, words: `A picture ${s.wide} by ${s.tall} is ${n(s.by)}% ${s.by > 0 ? 'wider' : 'taller'} than the shape the page keeps.` })),
    ...m.copies.map((c) => ({ kind: 'copy', ...c, value: typeof c.by === 'number' ? `${n(c.by)}px` : 'differs', landed: '', brief: up(`${it(c.what)} differs from the ${c.of - 1} built like it`), words: `One of ${c.of} things built the same way (${it(c.what)}) differs from the rest.` })),
  ];
  // labels off the line their list keeps (rows.js)
  for (const x of reading.rows ?? []) all.push({ kind: 'copy', at: x.at, value: `${n(x.by)}px`, landed: '', adds: 4, saved: 4, brief: `${it(x.what)} starts ${n(x.by)}px off its list’s line`, words: `${rowLine(x).replace(/^"([^"]*)"/, '“$1”')}.` });
  // the page's own odds for each kind of slip (survey.js `prior`): what share of its values land on values it keeps
  const PRIOR = { size: 'type' };
  for (const x of all) { x.likely = slip(x.saved, reading.prior?.[PRIOR[x.kind] ?? x.kind]?.bits); x.weighs = (x.adds ?? 0) * x.likely; }
  return all.sort((a, b) => b.weighs - a.weighs);
}

export function shapeViewWith(win, { tokensCss, eye = null, onClose = null, surface = null }) { loadStory(); loadLayouts(); loadEdit(); return new ShapeView(win, tokensCss, eye, onClose, surface); }

export async function shapeView(win = window, { tokensCss, eye = null, onClose = null } = {}) {
  const tokens = tokensCss ?? await win.fetch(new URL('../tokens.css', import.meta.url)).then((r) => r.text());
  await loadStory(); await loadLayouts(); await loadEdit();
  return new ShapeView(win, tokens, eye, onClose);
}
