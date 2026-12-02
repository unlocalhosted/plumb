/* ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 * EVERY STATE · React Plumber overlay (docs/briefs/every-state.md)
 *
 * Every state a component can be in, played in the person's own page. sm reads the states and the way into each from
 * the code (the session's `states`, from @unlocalhosted/sm); this plays that way here: the element used as a hand would
 * (a click, a press and hold, a pointer over it, typing), the clipboard made to answer or refuse, a request held, failed,
 * answered empty or answered late, the app's long timers held while the state is looked at. Nothing is faked on the page: the
 * component itself goes there.
 *
 *  statesOf(el)          the machines of the component `el` is in, each with its states and the steps into each
 *  go(machine, state)    puts the component in that state: from the start, the steps are played here; from anywhere
 *                        else the page is loaded again and the steps played after it (the one honest way back)
 *  back()                the page as it was: holds let go, the page loaded again
 *  resume()              after a reload asked by go(), plays the steps it asked for
 *
 * A component's state is read back from React itself: where it is a word (a phase), the hook that holds it; where it is
 * made of flags (`down` and `over`), the hooks that hold what the table says each flag is in it. `reached` says whether
 * it got there (null: there was nothing to read it by).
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
/**
 * The component's root on the page: the element its table names, or, when that one isn't drawn (a placeholder the
 * component draws only before it mounts, as a theme toggle that reads storage first), the outermost element its file
 * draws inside the component's own function.
 */
export function rootOf(m) {
  const at = m?.root ? shown(m.root) : null;
  if (at || !m?.file || !m.function) return at;
  return drawnBy(m.file).find((e) => {
    const k = Object.keys(e).find((x) => x.startsWith('__reactFiber$'));
    for (let f = k ? e[k] : null; f; f = f.return) if (typeof f.type === 'function') return (f.type.displayName ?? f.type.name) === m.function;
    return false;
  }) ?? null;
}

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
async function take(step, vocabulary, { errorAnswer = false } = {}) {
  const how = step.how;
  if (!how) throw new Error(`\`${step.event}\` is not tied to anything in the code`);
  if (how.wait) {
    if (/clipboard/.test(how.wait.await)) control.clipboard = how.wait.outcome;
    // an answer that is an error (a 500): the state the code reaches by reading the answer's status (`r.ok`)
    else setNet(how.wait.outcome === 'failure' || (errorAnswer && how.wait.outcome === 'answer') ? { mode: 'fail' } : null);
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
  const el = rootOf(m);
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

/**
 * The phase the component is in now, as React last drew it (a hook's queue holds that, shared by both copies of the
 * component): one of the machine's state names, or null when none of its hooks holds one or it is not drawn. A theme
 * read from storage on mount starts wherever the person left it, not at the table's initial state.
 */
export function heldNow(m) {
  const el = rootOf(m);
  const key = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
  const names = new Set((m?.states ?? []).map((x) => x.state));
  for (let f = key ? el[key] : null; f; f = f.return) {
    if (typeof f.type !== 'function' || (f.type.displayName ?? f.type.name) !== m.function) continue;
    for (let h = f.memoizedState; h; h = h.next) {
      const v = h.queue && 'lastRenderedState' in h.queue ? h.queue.lastRenderedState : null;
      if (typeof v === 'string' && names.has(v)) return v;
    }
    return null;
  }
  return null;
}

/** Plays a machine's way into `state` on this page, from where the page is now (the start). */
async function play(m, state, { errorAnswer = false } = {}) {
  await install();
  const s = m.states.find((x) => x.state === state);
  if (!s?.reachable) throw new Error(`\`${state}\` cannot be reached`);
  control.hold = true;
  const steps = [];
  // a state made of flags is read back by them: their values now, at the start, and after each step
  // (two frames first: the person's own pointer, just moved from the component to the row, leaves it a frame late)
  if (s.is) await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const seen = s.is ? [[flagValues(m), m.initial]] : null;
  for (const step of s.path ?? []) {
    steps.push(await take(step, m.actions ?? [], { errorAnswer }));
    if (seen) { await new Promise((r) => requestAnimationFrame(r)); seen.push([flagValues(m), step.to]); }
  }
  await settle(rootOf(m));
  if (seen) seen.push([flagValues(m), state]);
  // a phase is a value one hook holds (`'copied'`): read back. A state made of flags (`down over`) is read back by them
  const phase = m.states.some((s) => holds(m, s.state) === true);
  const reached = phase ? holds(m, state) : seen ? flagsHeld(m, seen) : null;
  // missed after a wait that the table says ends in an answer: the code may read the answer's status (`r.ok ?
  // 'done' : 'failed'`), and an honest answer only reaches one side. Played once more, with the answer an error
  const retry = reached === false && !errorAnswer && (s.path ?? []).some((p) => p.how?.wait?.outcome === 'answer' && !/clipboard/.test(p.how.wait.await));
  return { machine: m.machine, state, steps, reached, ...(retry ? { retry: 'error-answer' } : {}) };
}

// The component's state values now, by hook: a useState's value, a ref's `current`. Only what a flag can hold is kept
// (a word, a number, true or false, nothing). null when the component is not drawn.
function flagValues(m) {
  const el = rootOf(m);
  const k = el && Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
  let f = k ? el[k] : null;
  for (; f; f = f.return) if ((f.type?.displayName ?? f.type?.name) === m.function && typeof f.type === 'function') break;
  if (!f) return null;
  // React keeps two copies of a component and the page's element may point at the older one; a hook's queue (and a
  // ref's box) is shared by both, and the queue holds the value last drawn
  const out = new Map(), plain = (v) => v == null || ['string', 'number', 'boolean'].includes(typeof v);
  let i = 0;
  for (let h = f.memoizedState; h && i < 200; h = h.next, i++) {
    const v = h.queue && 'lastRenderedState' in h.queue ? h.queue.lastRenderedState : h.memoizedState;
    if (h.queue) { if (plain(v)) out.set(i, v); } else if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && 'current' in v && plain(v.current)) out.set(i, v.current);
  }
  return out;
}

// Whether the flags hold what the table says, all along the way: each flag is its own hook of the component, one that
// held the flag's value in every state passed through (the start, after each step, now). A flag whose value changed on
// the way is pinned to the hook that changed with it; when no hook can be, the state wasn't reached. The start may not
// be the table's (the person's pointer was on the component, a field had focus): then the steps alone decide. null
// when the component wasn't there to read.
function flagsHeld(m, seen) {
  if (seen.some(([v]) => !v)) return null;
  const isOf = (name) => m.states.find((x) => x.state === name)?.is ?? null;
  const flags = Object.keys(isOf(seen.at(-1)[1]) ?? {}), hooks = [...seen.at(-1)[0].keys()];
  const fits = (readings) => {
    const holds = (flag, i) => readings.every(([v, name]) => { const is = isOf(name); return !is || !(flag in is) || (v.has(i) && v.get(i) === is[flag]); });
    const pick = (k, used) => k === flags.length || hooks.some((i) => !used.has(i) && holds(flags[k], i) && pick(k + 1, new Set([...used, i])));
    return pick(0, new Set());
  };
  return fits(seen) || (seen.length > 2 && fits(seen.slice(1)));
}

/** Puts the component in `state`. From its start, here and now; from anywhere else, after loading the page again. */
export async function go(m, state, { fresh = false, at = null, errorAnswer = false } = {}) {
  const now = sessionStorage.getItem(KEY);
  if (!now && !fresh && (m.states.find((x) => x.state === state)?.path ?? []).length === 0) return { machine: m.machine, state, steps: [], reached: true };
  ask({ file: m.file, machine: m.machine, state, at, ...(errorAnswer ? { errorAnswer } : {}) });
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
  // motion a library runs in script (springs on values, set each frame) is not in the browser's list: the component is
  // read once nothing in it has moved for three frames, a second and a half at most
  if (!root?.isConnected) return;
  const pose = () => [root, ...root.querySelectorAll('*')].slice(0, 300).map((e) => { const c = getComputedStyle(e); return `${c.transform}|${c.opacity}|${e.getAttribute?.('transform') ?? ''}|${e.getAttribute?.('d')?.length ?? ''}`; }).join(';');
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  let last = pose(), still = 0;
  for (const end = performance.now() + 1500; still < 3 && performance.now() < end;) { await frame(); const now = pose(); still = now === last ? still + 1 : 0; last = now; }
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
  const tails = await tailsOf(file);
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

// The files a component's requests are asked from, as the page's scripts name them: its own file and the files it
// imports that draw nothing on the page (its hooks, its client); a component it draws inside it has its own requests.
// From the project root, or from the served root when the app is served from a folder of the project (its last two
// parts at least)
async function tailsOf(file) {
  const answer = await statesIn(file).catch(() => null);
  const draws = (f) => !!document.querySelector(`[data-plumb-source^="${CSS.escape(f).replace(/\\\//g, '/')}:"]`);
  const files = [file, ...(answer?.imports ?? []).filter((f) => !draws(f))];
  return files.flatMap((f) => { const parts = f.split('/'); return parts.slice(0, -1).map((_, i) => `/${parts.slice(i).join('/')}`).filter((t) => t.split('/').length > 2); });
}

// ── a request a press sends (a save, a post): what the person sees while it is on its way, and when it fails ──
// Known only once it has been sent: plumber never presses anything to find out. The person's own press in this tab is
// noted by the early script with the element pressed, and kept for the tab across the reloads playing asks for.
const SENDS = 'plumb:states-sends';
const sendsKept = () => { try { return JSON.parse(sessionStorage.getItem(SENDS) ?? '{}'); } catch { return {}; } };
/** The requests that pressing something of the component sends: [{ method, path, press }] (press: the stamped place). */
export async function sendsOf(el) {
  const place = placeOf(el);
  return place ? sendsIn(place.replace(/:\d+:\d+$/, '')) : [];
}
export async function sendsIn(file) {
  const n = net(), kept = sendsKept(), out = [...(kept[file] ?? [])];
  if (!n) return out;
  const tails = await tailsOf(file);
  // this page's requests, and those pressed earlier in the tab (the early script keeps them across reloads)
  let pressed = []; try { pressed = JSON.parse(sessionStorage.getItem('plumb:states-pressed') ?? '[]'); } catch { /* none */ }
  for (const r of [...n.requests.filter((x) => x.method !== 'GET' && x.press), ...pressed]) {
    r.owner ??= outermost(r.stack);
    const src = await r.owner;
    // pressed on an element its own file draws, or sent from its own code
    const mine = r.press.startsWith(`${file}:`) || (src && tails.some((t) => src.includes(t)));
    if (mine && !out.some((x) => x.method === r.method && x.path === r.path)) out.push({ method: r.method, path: r.path, press: r.press.replace(/#.*$/, '') });
  }
  kept[file] = out;
  try { sessionStorage.setItem(SENDS, JSON.stringify(kept)); } catch { /* kept for this page only */ }
  return out;
}

/**
 * Presses what sends `send` with that request held ('hold': it never leaves the page) or failed ('fail': it never
 * leaves, and an error comes back), then reads what the person sees: whether anything on the page changed, and whether
 * what was pressed can be pressed again while it sends. Nothing reaches the app's server either way.
 */
export async function playSend(c, send, mode) {
  const n = net();
  const el = [...document.querySelectorAll('[data-plumb-source]')].find((e) => e.getAttribute('data-plumb-source').replace(/#.*$/, '') === send.press && visible(e) && !e.closest('plumb-overlay'));
  if (!n || !el) return { state: `send:${mode}`, reached: false, steps: [{ done: false, why: 'what sends it is not on the page' }] };
  const root = drawnBy(c.file)[0];
  const now = () => `${document.body.innerText}\u0000${root?.isConnected ? root.outerHTML : ''}`;
  const before = now(), from = n.requests.length;
  setNet({ mode, paths: [send.path], methods: [send.method] });
  el.click();
  let req = null;
  for (const end = performance.now() + 2000; !req && performance.now() < end; await new Promise((r) => requestAnimationFrame(r))) req = n.requests.slice(from).find((r) => r.method === send.method && r.path === send.path) ?? null;
  if (!req) return { state: `send:${mode}`, reached: false, steps: [{ done: false, why: 'pressing it sent nothing' }] };
  // a held request: a moment for the page to say it is working; a failed one: the error's answer, and a moment to say so
  await new Promise((r) => setTimeout(r, mode === 'fail' ? 800 : 400));
  await settle(root?.isConnected ? root : null);
  const cs = el.isConnected ? getComputedStyle(el) : null;
  const again = !!cs && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('[inert]') && cs.pointerEvents !== 'none';
  return { state: `send:${mode}`, reached: true, steps: ['pressed'], send: { shows: now() !== before, again } };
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

/** Puts the component's requests in `mode` (hold, fail, empty, slow, through) from the page's start: the page loads again. */
export function goNet(c, mode, at) {
  // `paths`: the requests the rule answers (one of them, for one failing alone); `all`: every one the component asks
  // for, so the row comes back with all its chips; `chip`: the chip it was asked from
  ask({ file: c.file, name: c.name, fn: c.fn ?? null, path: c.path ?? null, machine: c.machine ?? null, state: `net:${mode}`, net: { mode, paths: c.paths, all: c.all ?? c.paths, chip: c.chip ?? null }, at });
  location.reload();
  return null;
}

// after the reload: the component's requests asked for and answered as the rule says (a held one only asked), then drawn
async function playNet(want) {
  const n = net(), paths = want.net.paths ?? [];
  if (want.net.mode === 'slow') return playSlow(want);
  for (let i = 0; i < 100; i++) {
    const reqs = (n?.requests ?? []).filter((r) => paths.includes(r.path));
    if (reqs.length && (want.net.mode === 'hold' || reqs.every((r) => r.done != null))) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await settle(drawnBy(want.file)[0] ?? null);
  return { state: want.state, net: want.net, steps: [`${want.net.mode} ${paths.join(', ')}`], reached: true, drawn: drawnBy(want.file).length };
}

// Slow: the component's requests answered late (overlay/early.js sends them 3 s late). The state is the component one
// second into the wait, when a person starts to wonder whether anything is happening; then the answer lands, and what
// it moves is measured: `landing` says how far the elements in the window after the component moved, in px
async function playSlow(want) {
  const n = net(), paths = want.net.paths ?? [], file = want.file;
  const mine = () => (n?.requests ?? []).filter((r) => paths.includes(r.path));
  for (let i = 0; i < 100 && !mine().length; i++) await new Promise((r) => setTimeout(r, 100));
  const asked = Math.min(...mine().map((r) => r.at), performance.now());
  const wait = asked + 1000 - performance.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const before = after(file);
  const landing = (async () => {
    const end = performance.now() + (n?.slow ?? 3000) + 15000;
    while (performance.now() < end && !(mine().length && mine().every((r) => r.done != null))) await new Promise((r) => setTimeout(r, 100));
    await settle(drawnBy(file)[0] ?? null);
    return { moved: moved(before), ms: Math.round(Math.max(0, ...mine().map((r) => (r.done ?? 0) - r.at))) };
  })();
  return { state: want.state, net: want.net, steps: [`slow ${paths.join(', ')}`], reached: true, drawn: drawnBy(file).length, landing };
}
// what comes after the component in the page and is in the window now, where each is on the page: an answer that
// pushes these is a jump a person sees (an unexpected layout shift, web.dev/articles/cls). 40 at most
function after(file) {
  const mine = drawnBy(file), last = mine.at(-1);
  if (!last) return [];
  const out = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (out.length >= 40) break;
    if (!(last.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) || mine.some((r) => r.contains(e)) || e.closest('plumb-overlay')) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    out.push([e, r.top + scrollY, r.left + scrollX]);
  }
  return out;
}
// the farthest any of them moved, in px (gone from the page: not counted)
const moved = (before) => Math.round(Math.max(0, ...before.filter(([e]) => e.isConnected).map(([e, y, x]) => {
  const r = e.getBoundingClientRect();
  return Math.max(Math.abs(r.top + scrollY - y), Math.abs(r.left + scrollX - x));
})));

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
  // a page loads again at its top: the component is brought back into view where it was, so its elements can be used
  if (want.at) { scrollTo({ top: Math.max(0, want.at.y - innerHeight / 3), behavior: 'instant' }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
  if (want.net) return playNet(want);
  const answer = await statesIn(want.file);
  const m = (answer?.machines ?? []).find((x) => x.machine === want.machine);
  return m ? play(m, want.state, { errorAnswer: !!want.errorAnswer }) : null;
}

// ── instant: a state set in place, the way the component's own setters set it ──
//
// A component's state is its hooks' values. Set them with the hook's own setter (what the app's \`setState\` calls) and
// React draws the state in a frame, with no reload and no steps played. A reducer's hook is set through React's dev
// hooks for React DevTools instead, since its setter takes an action, not a value. Two ways to know the values of a state:
//  - a state held as one named value (`'copied'`): the hook that holds one of the machine's state names is set to it,
//    from the first time
//  - any other (flags, a list loaded or not): the values recorded the first time the state was played the honest way
//    (learn), kept for the file's contents as they are
// What a state's click would also have started (a timer, a request) is not started: the state is shown and held.
const LEARNED = 'plumb:states-learned';
const SKIP = '\u0000skip'; // a value that can't be kept across a reload (a function, an element): left as it is
const rdt = () => [...(window.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers?.values?.() ?? [])].find((r) => typeof r.overrideHookState === 'function') ?? null;
// a fiber and its other copy: the one drawn last is the one on the page
const latest = (f) => (!f?.alternate ? f : (f.actualStartTime ?? 0) >= (f.alternate.actualStartTime ?? 0) ? f : f.alternate);
const component = (f) => { for (; f; f = f._debugOwner ?? f.return) if (typeof f.type === 'function' || typeof f.type?.render === 'function') return f; return null; };
const nameOf = (f) => f?.type?.displayName ?? f?.type?.name ?? f?.type?.render?.name ?? null;

/** The component's fiber on the page now: the machine's function above its root, else the component that drew its file's outermost element. */
export function fiberOf(c) {
  const el = rootOf(c.m) ?? drawnBy(c.file)[0];
  const k = el && Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
  let f = k ? el[k] : null;
  // it draws nothing in this state: found in React's tree by its name, and by its place there when two share the name
  if (!f) return byName(c.m?.function ?? c.fn ?? c.name, c.path);
  if (c.m?.function) { for (; f; f = f.return) if (nameOf(f) === c.m.function) { c.path ??= pathOf(f); return latest(f); } return null; }
  const found = latest(component(f?._debugOwner ?? f?.return));
  if (found && !c.fn) c.fn = nameOf(found); // its name, for when it draws nothing
  if (found) c.path ??= pathOf(found); // its place in React's tree, for the same
  return found;
}
// where a component sits in React's tree: each parent's kind and its place among its siblings, from the root down. Both
// copies of a fiber give the same path, and it holds across a reload of the same page
const pathOf = (f) => { const out = []; for (let n = f; n; n = n.return) out.push(`${typeof n.type === 'string' ? n.type : nameOf(n) ?? n.tag}:${n.index}`); return out.reverse().join('/'); };
// every copy of this component on the page: the same function drawn more than once
function twinsOf(f) {
  let root = f; while (root?.return) root = root.return;
  const out = [];
  for (let stack = root ? [root.stateNode?.current ?? root] : [], n = 0; stack.length && n < 50000; n++) {
    const g = stack.pop();
    if (g.type === f.type) out.push(g);
    if (g.sibling) stack.push(g.sibling);
    if (g.child) stack.push(g.child);
  }
  return out;
}
// a component that draws nothing has no element to start from: React's tree is walked from its root for the one name
function byName(name, path) {
  if (!name) return null;
  const any = [...document.querySelectorAll('[data-plumb-source]')].find((e) => !e.closest('plumb-overlay'));
  const k = any && Object.keys(any).find((x) => x.startsWith('__reactFiber$'));
  let f = k ? any[k] : null;
  while (f?.return) f = f.return;
  const found = [];
  for (let stack = f ? [f.stateNode?.current ?? f] : [], n = 0; stack.length && n < 50000; n++) {
    const g = stack.pop();
    if (nameOf(g) === name && (typeof g.type === 'function' || typeof g.type?.render === 'function')) found.push(g);
    if (g.sibling) stack.push(g.sibling);
    if (g.child) stack.push(g.child);
  }
  if (found.length === 1) return latest(found[0]);
  // two of the same name: the one at the place it was seen while it was drawn
  const at = path ? found.find((g) => pathOf(g) === path) : null;
  return at ? latest(at) : null;
}
const hooksOf = (f) => { const out = []; let i = 0; for (let h = f?.memoizedState; h && i < 200; h = h.next, i++) if (h.queue) out.push([i, h.memoizedState]); return out; };
// one change to a component at a time: a look around, a state shown, the start put back each wait for the one before
let turn = Promise.resolve();
const inTurn = (run) => { const next = turn.then(run, run); turn = next.catch(() => {}); return next; };
const keepable = (v) => { if (v === undefined) return true; if (typeof v === 'function') return false; try { return JSON.stringify(v) !== undefined && !(v instanceof Node); } catch { return false; } };
const same = (a, b) => a === b || (a !== SKIP && b !== SKIP && JSON.stringify(a) === JSON.stringify(b));
// one hook set to a value: its own setter for useState; React DevTools' override for a reducer
function setHook(f, i, v) {
  let h = f?.memoizedState;
  for (let j = 0; h && j < i; j++) h = h.next;
  if (!h?.queue) return false;
  const plain = /basicStateReducer/.test(h.queue.lastRenderedReducer?.name ?? '');
  if (plain && typeof h.queue.dispatch === 'function') { h.queue.dispatch(typeof v === 'function' ? () => v : v); return true; }
  const r = rdt();
  if (!r) return false;
  r.overrideHookState(f, i, [], v);
  return true;
}

/** The values of the component's state hooks now: { at: [[index, value]…] }. */
export function snapshot(c) {
  const f = fiberOf(c);
  return f ? { name: nameOf(f), at: hooksOf(f).map(([i, v]) => [i, keepable(v) ? v : SKIP]) } : null;
}
const store = () => { try { return JSON.parse(sessionStorage.getItem(LEARNED) ?? '{}'); } catch { return {}; } };
/** Keeps a state's values, for this file's contents. */
export function learn(key, chip, snap) {
  if (!snap) return;
  const all = store();
  all[key] = { ...all[key], [chip]: snap };
  try { sessionStorage.setItem(LEARNED, JSON.stringify(all)); } catch { /* not kept */ }
}
export const learned = (key) => store()[key] ?? {};

// the hook that holds the machine's phase: the one whose value is one of its state names
function phaseHook(c) {
  if (!c.m) return null;
  const names = new Set(c.m.states.map((s) => s.state));
  return hooksOf(fiberOf(c)).find(([, v]) => typeof v === 'string' && names.has(v))?.[0] ?? null;
}

/** Can `chip` be shown in place: its values known, or a phase's name to set. */
export function instant(c, key, chip) {
  // the bench's switch (bench/states/row-check.mjs): every state played the honest way, to compare with shown in place
  if (sessionStorage.getItem('plumb:states-mode') === 'played') return false;
  if (!fiberOf(c)) return false;
  // a data state reaches every copy of the component that asks for that data; set in place it would reach one. Where
  // the component is drawn more than once, the state is played the honest way each time
  if (chip.startsWith('net:') && twinsOf(fiberOf(c)).length > 1) return false;
  const known = learned(key)[chip];
  if (known) return known.name === nameOf(fiberOf(c)) && hooksOf(fiberOf(c)).length === known.at.length;
  return chip.startsWith('m:') && phaseHook(c) != null;
}

/** Shows `chip` in place: its hooks set, the app's long timers held, the component's own motion let finish. */
export function setState(c, key, chip) { return inTurn(() => showState(c, key, chip)); }
async function showState(c, key, chip) {
  await install();
  const f = fiberOf(c);
  if (!f) throw new Error('the component is not on the page');
  const known = learned(key)[chip];
  const want = known ? known.at : [[phaseHook(c), chip.slice(2)]];
  control.hold = true;
  const now = new Map(hooksOf(f));
  for (const [i, v] of want) if (v !== SKIP && i != null && !same(now.get(i), v)) setHook(f, i, v);
  await settle(fiberOf(c) ? rootOf(c.m) ?? drawnBy(c.file)[0] : null);
  return { state: chip, steps: ['set in place'], reached: true, instant: true };
}

/**
 * Each of `chips` shown in place for a moment and how it looks read with `look(root)`, then the component put back as
 * it was. Always put back, whatever the caller does meanwhile; the timers a state started while it was shown are let
 * go of, not run: they belong to states that are no longer there.
 */
export function lookAll(c, key, chips, look) { return inTurn(() => lookAround(c, key, chips, look)); }
async function lookAround(c, key, chips, look) {
  await install();
  const f = fiberOf(c);
  if (!f) return {};
  const start = new Map(hooksOf(f)), out = {};
  const wasHeld = control.hold;
  control.hold = true;
  try {
    for (const chip of chips) {
      if (!instant(c, key, chip)) continue;
      await showState(c, key, chip);
      const root = rootOf(c.m) ?? drawnBy(c.file)[0];
      out[chip] = root ? look(root) : 'gone';
    }
  } finally {
    const g = fiberOf(c), now = new Map(hooksOf(g));
    for (const [i, v] of start) if (now.has(i) && now.get(i) !== v) setHook(g, i, v);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    held.splice(0);
    control.hold = wasHeld;
  }
  return out;
}

/** The component back to `snap` (its start), in place. */
export function restore(c, snap) { return inTurn(() => putBack(c, snap)); }
async function putBack(c, snap) {
  const f = fiberOf(c);
  if (!f || !snap) return false;
  const now = new Map(hooksOf(f));
  for (const [i, v] of snap.at) if (v !== SKIP && !same(now.get(i), v)) setHook(f, i, v);
  // the timers the shown state started belong to it: let go of, not run
  held.splice(0); control.hold = false;
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  return true;
}
