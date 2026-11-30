/* ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 * EVERY STATE · React Plumber overlay (docs/briefs/every-state.md)
 *
 * Every state a component can be in, played in the person's own page. sm reads the states and the way into each from
 * the code (the session's `states`, from @unlocalhosted/sm); this plays that way here: the element used as a hand would
 * (a click, a press and hold, a pointer over it, typing), the clipboard made to answer or refuse, a request held, failed
 * or answered empty, the app's long timers held while the state is looked at. Nothing is faked on the page: the
 * component itself goes there.
 *
 *  statesOf(el)          the machines of the component `el` is in, each with its states and the steps into each
 *  go(machine, state)    puts the component in that state: from the start, the steps are played here; from anywhere
 *                        else the page is loaded again and the steps played after it (the one honest way back)
 *  back()                the page as it was: holds let go, the page loaded again
 *  resume()              after a reload asked by go(), plays the steps it asked for
 *
 * A component's state is read back from React itself where it is a word (a phase): the hook that holds it. A state
 * held in booleans is played and not read back: `reached` says which.
 * ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
import { request } from './api.js';
import { mapFrame } from './sourcemap.js';

const KEY = 'plumb:states';
// what the patches below do: the clipboard answers or refuses, a request is held, failed or answered empty, long
// timers wait. Set by a step before it uses its element, read by the patches when the app calls them
const control = { clipboard: 'answer', hold: false };
// the page's requests and the rule that holds, fails or empties them live in overlay/early.js, which the dev server runs
// before the app; where a host could not put it first, it is loaded here (requests made before that are not seen)
const net = () => window.__plumbNet ?? null;
const setNet = (rule) => { const n = net(); if (n) n.rule = rule; };
const held = []; // { id, run, ms }: the app's timers waiting while a state is looked at
const letGo = new Map(); // a held timer's id → the real timer it became when let go
let heldId = 2 ** 30, realTimers = null;
let installed = false;
// a file's states, asked once a page: sm drafting a file takes a moment, and the row asks again as the pointer moves
const asked = new Map();
const statesIn = (file) => { if (!asked.has(file)) asked.set(file, request('states', { source: file }).catch((e) => { asked.delete(file); throw e; })); return asked.get(file); };
// what resume() plays after a reload, for the row: it may ask before client.js has called resume(), so it waits for it
let started;
const resumed = new Promise((r) => { started = r; });

/** The clipboard, the network and long timers, put under plumber's hand. Once per page. */
export async function install() {
  if (!window.__plumbNet) await import('../early.js').catch(() => {});
  if (installed) return;
  installed = true;
  const w = window;
  const realTimeout = w.setTimeout.bind(w);
  // only the app's timers wait: plumber's own (served from /__plumb/) keep running, or the overlay would stop while a
  // state is held
  const ours = () => /\/__plumb\//.test(new Error().stack?.split('\n').slice(3, 4).join('') ?? '');
  // a held timer keeps an id of its own, so the app can still clear it, before it runs or after it is let go
  const realClear = w.clearTimeout.bind(w);
  realTimers = { set: realTimeout, clear: realClear };
  w.setTimeout = (fn, ms, ...rest) => {
    if (!(control.hold && ms >= 300 && typeof fn === 'function' && !ours())) return realTimeout(fn, ms, ...rest);
    const id = ++heldId;
    held.push({ id, run: () => fn(...rest), ms });
    return id;
  };
  w.clearTimeout = (id) => {
    const i = held.findIndex((h) => h.id === id);
    if (i >= 0) { held.splice(i, 1); return; }
    if (letGo.has(id)) { realClear(letGo.get(id)); letGo.delete(id); return; }
    realClear(id);
  };
  const clip = navigator.clipboard;
  const write = (text) => (control.clipboard === 'failure' ? Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')) : Promise.resolve(text));
  try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { ...clip, writeText: write, write, readText: () => clip?.readText?.() ?? Promise.resolve('') } }); } catch { /* left as it is */ }
}

/** The timers held while a state was looked at run now, each with what was left of its delay. */
function release() {
  control.hold = false;
  for (const h of held.splice(0)) letGo.set(h.id, (realTimers?.set ?? setTimeout)(() => { letGo.delete(h.id); h.run(); }, h.ms));
}

const placeOf = (el) => (el.closest('[data-plumb-source]')?.getAttribute('data-plumb-source') ?? '').replace(/#.*$/, '');
const atPlace = (p) => `[data-plumb-source^="${CSS.escape(p.file).replace(/\\\//g, '/')}:${p.line}:"]`;
const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
export const shown = (place) => [...document.querySelectorAll(atPlace(place))].find(visible) ?? null;

/** The machines of the component an element is in: those whose component draws it (its root holds it). */
export async function statesOf(el) {
  const place = placeOf(el);
  if (!place) return [];
  const file = place.replace(/:\d+:\d+$/, '');
  const answer = await statesIn(file);
  const machines = answer?.machines ?? [];
  return machines.filter((m) => {
    if (m.error) return false;
    const roots = m.root ? [...document.querySelectorAll(atPlace(m.root))] : [];
    const triggers = m.states.flatMap((s) => s.path ?? []).flatMap((st) => st.how?.triggers ?? []).flatMap((t) => [...document.querySelectorAll(atPlace(t.element))]);
    return [...roots, ...triggers].some((r) => r === el || r.contains(el) || el.contains(r));
  });
}

// ── using an element the way a hand would ──
function centre(el) { const r = el.getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; }
function pointer(el, type, extra = {}) {
  const at = centre(el);
  const init = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...at, ...extra };
  el.dispatchEvent(new PointerEvent(type, init));
  const mouse = { pointerdown: 'mousedown', pointerup: 'mouseup', pointerover: 'mouseover', pointerout: 'mouseout', pointermove: 'mousemove' }[type];
  if (mouse) el.dispatchEvent(new MouseEvent(mouse, init));
}
async function use(el, attribute) {
  el.scrollIntoView({ block: 'center', inline: 'nearest' });
  await new Promise((r) => requestAnimationFrame(r));
  const a = attribute;
  if (a === 'onClick') el.click();
  else if (/^on(Pointer|Mouse)Down$|^onTouchStart$/.test(a)) pointer(el, 'pointerdown');
  else if (/^on(Pointer|Mouse)Move$/.test(a)) pointer(el, 'pointermove', { clientX: centre(el).clientX + 30 });
  else if (/^on(Pointer|Mouse)Up$|^onPointerCancel$|^onLostPointerCapture$/.test(a)) pointer(el, 'pointerup');
  else if (/^on(Pointer|Mouse)(Enter|Over)$/.test(a)) pointer(el, 'pointerover', { relatedTarget: document.body });
  else if (/^on(Pointer|Mouse)(Leave|Out)$/.test(a)) pointer(el, 'pointerout', { relatedTarget: document.body });
  else if (a === 'onFocus') el.focus();
  else if (a === 'onBlur') { el.focus(); el.blur(); }
  else if (a === 'onKeyDown') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  else if (/^on(Change|Input|BeforeInput)$/.test(a)) {
    // typing: the value set the way the browser sets it, so React sees an input event with a new value
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, `${el.value ?? ''} x`);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (/^on(Transition|Animation)End$/.test(a)) { release(); await new Promise((r) => setTimeout(r, 800)); control.hold = true; return; }
  else throw new Error(`${a} is not played yet`);
  await new Promise((r) => setTimeout(r, 120));
}

/** One step: its await's outcome set up, its element (the one on the page now) used, or its timer let run. */
async function take(step, vocabulary) {
  const how = step.how;
  if (!how) throw new Error(`\`${step.event}\` is not tied to anything in the code`);
  if (how.wait) {
    if (/clipboard/.test(how.wait.await)) control.clipboard = how.wait.outcome;
    else setNet(how.wait.outcome === 'failure' ? { mode: 'fail' } : null);
  }
  if (!how.triggers.length && how.timer !== null) { release(); await new Promise((r) => setTimeout(r, how.timer + 150)); control.hold = true; return `let its ${how.timer} ms timer run`; }
  let t = how.triggers.find((x) => shown(x.element));
  // not on the page: an action of the component that writes what the element's conditions read, first
  if (!t) {
    const reads = new Set(how.triggers.flatMap((x) => (x.needs ?? []).flatMap((n) => n.reads)));
    for (const action of vocabulary.filter((a) => !reads.size || a.writes.some((w) => reads.has(w))).slice(0, 8)) {
      const at = action.triggers.find((x) => shown(x.element));
      if (!at) continue;
      await use(shown(at.element), at.attribute);
      t = how.triggers.find((x) => shown(x.element));
      if (t) break;
    }
  }
  if (!t) throw new Error(`none of the elements that set off \`${how.handler}\` is on the page`);
  await use(shown(t.element), t.attribute);
  return `${t.attribute.replace(/^on/, '').toLowerCase()} <${t.tag}>`;
}

/** The value a component's hook holds, read from React: for a phase, whether one of its hooks holds `state`. */
function holds(m, state) {
  const el = m.root ? shown(m.root) : null;
  if (!el) return null;
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
  for (let f = key ? el[key] : null; f; f = f.return) {
    if (typeof f.type !== 'function' || (f.type.displayName ?? f.type.name) !== m.function) continue;
    // a node's fiber may be the copy from before the last render (its alternate holds the current one): both are read
    for (const g of [f, f.alternate].filter(Boolean)) for (let h = g.memoizedState; h; h = h.next) if (h.memoizedState === state) return true;
    return false;
  }
  return null;
}

/** Plays a machine's way into `state` on this page, from where the page is now (the start). */
async function play(m, state) {
  await install();
  const s = m.states.find((x) => x.state === state);
  if (!s?.reachable) throw new Error(`\`${state}\` cannot be reached`);
  control.hold = true;
  const steps = [];
  for (const step of s.path ?? []) steps.push(await take(step, m.actions ?? []));
  await settle(m.root ? shown(m.root) : null);
  // a phase is a value one hook holds (`'copied'`): read back. A state made of flags (`down over`) is no hook's value: it
  // is played, not read back
  const phase = m.states.some((s) => holds(m, s.state) === true);
  const reached = phase ? holds(m, state) : null;
  return { machine: m.machine, state, steps, reached };
}

/** Puts the component in `state`. From its start, here and now; from anywhere else, after loading the page again. */
export async function go(m, state, { fresh = false } = {}) {
  const now = sessionStorage.getItem(KEY);
  if (!now && !fresh && (m.states.find((x) => x.state === state)?.path ?? []).length === 0) return { machine: m.machine, state, steps: [], reached: true };
  ask({ file: m.file, machine: m.machine, state });
  if (now || fresh) { location.reload(); return null; }
  return play(m, state);
}
// what is asked for is kept for the page it was asked on: another page opened in the tab plays nothing
const page = () => location.pathname + location.search;
const ask = (want) => sessionStorage.setItem(KEY, JSON.stringify({ ...want, page: page() }));
/** Nothing asked for any more, without loading the page again (the component it named is not on this page). */
export function forget() { sessionStorage.removeItem(KEY); release(); setNet(null); control.clipboard = 'answer'; }

// a moment for the page to draw, then the component's own motion into the state (a crossfade, a morph), a second at most
async function settle(root) {
  await new Promise((r) => setTimeout(r, 200));
  const moving = root?.getAnimations?.({ subtree: true }).filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity) ?? [];
  if (moving.length) await Promise.race([Promise.all(moving.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1000))]);
}

// ── network states: what a component looks like while its data loads, when it fails, when it comes back empty ──

/** The component's outermost elements on the page: those its file draws that no other element of that file holds. */
export function drawnBy(file) {
  const all = [...document.querySelectorAll(`[data-plumb-source^="${CSS.escape(file).replace(/\\\//g, '/')}:"]`)].filter((e) => !e.closest('plumb-overlay'));
  return all.filter((e) => !all.some((o) => o !== e && o.contains(e)) && visible(e));
}

/**
 * The requests the component `el` is in asked for since the page started: those whose stack runs through its own file
 * or a file it imports (a hook of its own, a client). Reads (GET) only: what a component shows comes from them.
 */
export async function requestsOf(el) {
  const place = placeOf(el);
  return place ? requestsIn(place.replace(/:\d+:\d+$/, '')) : null;
}
/** The same, for a component's file. */
export async function requestsIn(file) {
  const n = net();
  if (!n) return null;
  const answer = await statesIn(file).catch(() => null);
  // its own file and the files it imports that draw nothing on the page (its hooks, its client): a component it draws
  // inside it has its own requests
  const draws = (f) => !!document.querySelector(`[data-plumb-source^="${CSS.escape(f).replace(/\\\//g, '/')}:"]`);
  const files = [file, ...(answer?.imports ?? []).filter((f) => !draws(f))];
  // a file as the page's scripts name it: from the project root, or from the served root when the app is served from a
  // folder of the project (its last two parts at least)
  const tails = files.flatMap((f) => { const parts = f.split('/'); return parts.slice(0, -1).map((_, i) => `/${parts.slice(i).join('/')}`).filter((t) => t.split('/').length > 2); });
  const paths = [];
  // data, the kind a person waits for and reads: an answer in JSON or text, not a font, a picture or a sound the code
  // fetched to draw with
  const asset = /\.(woff2?|ttf|otf|png|jpe?g|gif|webp|avif|svg|ico|mp3|mp4|webm|wav|ogg|wasm|glb|gltf)$/i;
  const data = (r) => !asset.test(r.path) && (!r.type || /json|text\/plain|xml|graphql|csv|ndjson|event-stream/i.test(r.type));
  for (const r of n.requests.filter((x) => x.method === 'GET' && data(x))) {
    r.owner ??= outermost(r.stack);
    const src = await r.owner;
    if (src && tails.some((t) => src.includes(t)) && !paths.includes(r.path)) paths.push(r.path);
  }
  return paths.length ? { file, paths, name: file.split('/').pop().replace(/\.[jt]sx?$/, '') } : null;
}

// Whose request it is: the outermost frame of the app's own code in its stack (the component, or the hook it called),
// never a file every component shares (one client that sends every request) or a library's. A bundled frame (Next's
// chunks) is read through its source map.
// an address may hold brackets of its own (webpack's `webpack-internal:///(app-pages-browser)/./app/x.jsx`)
const FRAME = /((?:https?|webpack-internal|file):\/\/\S+?):(\d+):(\d+)\)?\s*$/;
const DEP = /\/node_modules\/|\/\.vite\/deps\/|\/@vite\/|\/@react-refresh|\/__plumb\//;
const mapped = new Map();
async function sourceOf(f) {
  if (DEP.test(f.url)) return null;
  let p = f.url;
  try { p = new URL(f.url).pathname; } catch { /* as it is */ }
  if (!p.startsWith('/_next/')) return /\.(m?[jt]sx?)$/.test(p) ? p : null; // a source file, or the page itself (the early script)
  const key = `${f.url}:${f.line}:${f.column}`;
  if (!mapped.has(key)) mapped.set(key, mapFrame(f.url, f.line, f.column).then((at) => at?.source ?? null, () => null));
  const s = await mapped.get(key);
  return s && !/node_modules/.test(s) ? s : null;
}
async function outermost(stack) {
  let last = null;
  for (const line of stack.split('\n').slice(1, 24)) {
    const m = FRAME.exec(line.trim());
    if (!m) continue;
    const s = await sourceOf({ url: m[1], line: Number(m[2]), column: Number(m[3]) });
    if (s) last = s;
  }
  return last;
}

/** Puts the component's requests in `mode` (hold, fail, empty, through) from the page's start: the page loads again. */
export function goNet(c, mode, at) {
  ask({ file: c.file, name: c.name, machine: c.machine ?? null, state: `net:${mode}`, net: { mode, paths: c.paths }, at });
  location.reload();
  return null;
}

// after the reload: the component's requests asked for and answered as the rule says (a held one only asked), then drawn
async function playNet(want) {
  const n = net(), paths = want.net.paths ?? [];
  for (let i = 0; i < 100; i++) {
    const reqs = (n?.requests ?? []).filter((r) => paths.includes(r.path));
    if (reqs.length && (want.net.mode === 'hold' || reqs.every((r) => r.done != null))) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await settle(drawnBy(want.file)[0] ?? null);
  return { state: want.state, net: want.net, steps: [`${want.net.mode} ${paths.join(', ')}`], reached: true, drawn: drawnBy(want.file).length };
}

/** The page as it was: the holds let go, nothing asked for after the reload. */
export function back() {
  sessionStorage.removeItem(KEY);
  release(); setNet(null); control.clipboard = 'answer';
  location.reload();
}

/** After a reload go() asked for: the steps it asked for, played once the page is ready. */
export function resume(ready) { const run = playAgain(ready); started(run); return run; }
/** What resume() is playing, for the row that comes back with the page: null when nothing was asked for. */
export const resuming = () => resumed;
/** The state go() last asked for, until back(): { file, machine, state }. */
export const wanted = () => {
  let want = null;
  try { want = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { /* none */ }
  if (want && want.page !== page()) { forget(); return null; }
  return want;
};
/** The file's contents as the session read them, short: a state's look is kept for these contents only. */
export const versionOf = async (file) => (await statesIn(file).catch(() => null))?.hash ?? '';
/** The machines of a file, as the session reads them. */
export const machinesIn = async (file) => (await statesIn(file))?.machines ?? [];
async function playAgain(ready) {
  const want = wanted();
  if (!want) return null;
  await install();
  await ready();
  if (want.net) return playNet(want);
  const answer = await statesIn(want.file);
  const m = (answer?.machines ?? []).find((x) => x.machine === want.machine);
  return m ? play(m, want.state) : null;
}
