/* ─────────────────────────────────────────────────────────
 * EARLY · React Plumber (docs/briefs/every-state.md, network states; docs/research/plumber-intercept-server.md)
 *
 * Runs before the app's own scripts (the dev server puts it first in the page's head). It is the one place the page's
 * fetch and XMLHttpRequest are replaced; everything of plumber's that holds, fails, slows or reads a request asks here:
 *  - every request the page makes is noted with where in the code it was asked for (its stack), so a component's
 *    requests are the ones its own files asked for
 *  - a state asked for before a reload (`plumb:states` in session storage, with `net`) holds, fails, answers empty or
 *    slows the component's requests from the very first, which is when a component that loads on mount asks
 *  - what was pressed just before a request was sent, so a request a click sends (a save) is known by its button
 *  - Break it's pressed action (`net.action`, set by breakit.js while its toy is armed) fails or slows what a press sends
 *  - one name for the requests of one endpoint (`net.keyOf`): `METHOD /path`, and for GraphQL the operation after it
 *    (`POST /graphql CreateOneTask`). The operation is read from the request's body in the page and nothing else of the
 *    body is kept. `net.endpoints` holds one line per name: how often, how long, which control's press sent it
 *  - a fault the person armed (`net.arm`, overlay/src/faults.js): fail the next, answer it late, answer two out of
 *    order, or press twice with the second never sent. It is aimed at one name, at what one control's next press
 *    sends, or at both. One is armed at a time; `net.clear()` lets go of everything held
 *  - what was touched last (`net.touch`: a real pointer press or key, anywhere on the page): a fault that waits for
 *    "whatever your next press saves" takes the first request that changes data after it, from a menu's row or after
 *    typing has settled
 *  - the last answer to each name since the page opened (`net.memo`, in memory only: nothing written, nothing sent
 *    until Record is turned on). A recording begun after the page loaded starts with the page's first answers
 *    (`net.addEarly()`), so they are kept even when the page is loaded again and does not ask for them twice
 *  - plumber's own presses stay plumber's: a press on the overlay never reaches a listener the page put on the
 *    window, the document or the body (a click-outside that would close the page's menu or drop its selection)
 *  - recording, when asked for (`net.record(true)`): the address, status, type, body and GraphQL operation of each
 *    answer the page reads, queued for faults.js to send to the dev server. No header but the content type is read
 * Plumber's own requests pass untouched. With `globalThis.__plumbInterceptOff` set before this runs (sm fault sets it:
 * Playwright answers the requests there), nothing is replaced. Faults and recording work on this machine's own
 * addresses only (localhost, 127.0.0.1, *.localhost). Loaded again as a module by every-state.js where a host can't
 * put it first.
 * ───────────────────────────────────────────────────────── */
(() => {
  const w = window;
  if (w.__plumbNet) return;
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(location.hostname);
  const listeners = new Set();
  const net = (w.__plumbNet = { requests: [], endpoints: new Map(), pending: new Set(), open: 0, rule: null, slow: 3000, action: null, actionSlow: 4000, faults: [], control: null, listeners,
    rec: { on: false, queue: [], seen: 0, bytes: 0, skipped: 0, full: false, wake: null }, memo: new Map(), touch: null, off: !!w.__plumbInterceptOff, local,
    arm: () => null, clear() {}, choose() {}, record() {}, spend() {}, addEarly: () => 0, keyOf: (method, p) => `${method} ${p}`, opOf: () => null, find: () => null });
  // something else answers this page's requests (sm fault): plumber replaces nothing and arms nothing
  if (net.off) return;
  // the page's own timer, taken before the states row holds the app's long ones: a slowed request still arrives
  const later = w.setTimeout.bind(w);
  // only on the page it was asked on: another page opened in the tab is left alone
  const here = location.pathname + location.search;
  try { const want = JSON.parse(sessionStorage.getItem('plumb:states') ?? 'null'); if (want?.page === here) net.rule = want.net ?? null; } catch { /* none */ }
  const pathOf = (u) => { try { return new URL(String(u), location.href).pathname; } catch { return String(u); } };
  const ours = (p) => p.startsWith('/__plumb/') || p.startsWith('/@') || p.startsWith('/node_modules/');
  // one name for the requests of one endpoint, the same as sm fault's (sm spec 23.2): numbers and ids are `:id`
  // and a GraphQL request carries its operation, so forty operations sent to one address are forty names
  const keyOf = (net.keyOf = (method, p, op) => `${method} ${String(p).split('/').map((s) => (/^\d+$/.test(s) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(s) ? ':id' : s)).join('/')}${op ? ` ${op}` : ''}`);
  // A GraphQL request's operation: { name, mutation }. Its name is `operationName`, else the first named operation in
  // `query`; it changes data only when that operation is a `mutation`. Read here, in the page; the body goes no further
  const opOf = (net.opOf = (method, p, body) => {
    if (method !== 'POST' || typeof body !== 'string' || body.length > 400000 || !/^\s*[[{]/.test(body) || !(/graphql/i.test(p) || /"(?:query|operationName)"\s*:/.test(body.slice(0, 2000)))) return null;
    let b; try { b = JSON.parse(body); } catch { return null; }
    const batched = Array.isArray(b);
    if (batched) b = b[0];
    if (!b || typeof b !== 'object' || (typeof b.query !== 'string' && typeof b.operationName !== 'string')) return null;
    const q = typeof b.query === 'string' ? b.query.replace(/#[^\n]*/g, ' ') : '';
    const given = typeof b.operationName === 'string' && /^[A-Za-z_]\w*$/.test(b.operationName) ? b.operationName : null;
    const first = /(?:^|[\s}])(query|mutation|subscription)\s+([A-Za-z_]\w*)/.exec(q);
    const name = given ?? first?.[2] ?? null;
    const kind = (name && new RegExp(`(?:^|[\\s}])(query|mutation|subscription)\\s+${name}\\b`).exec(q)?.[1]) ?? (/^\s*mutation\b/.test(q) ? 'mutation' : 'query');
    return { name, mutation: kind === 'mutation', batched };
  });
  // the rule for this request: { mode: 'hold' | 'fail' | 'empty' | 'slow' | 'through', paths?: [...] } (no paths: every
  // request). Slow sends it `net.slow` ms late, so its answer comes no sooner than that
  // `methods`, when the rule has them: only requests sent that way (a held POST leaves the GET of the same address alone)
  const ruleFor = (p, method) => { const r = net.rule; return r && r.mode !== 'through' && (!r.paths || r.paths.includes(p)) && (!r.methods || r.methods.includes(method)) ? r.mode : null; };
  // what was pressed last: a request sent within a moment of a press was sent by it (its place in the code, stamped).
  // `net.control` is the control itself, for pressing it a second time and for saying where a saved probe presses
  const CONTROL = 'button, [role="button"], a[href], input[type="submit"], input[type="button"], summary, [role="menuitem"], [role="option"]';
  const selectorOf = (el) => {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    for (let n = el; n && n !== document.body && parts.length < 6; n = n.parentElement) {
      if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
      const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [n];
      parts.unshift(n.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''));
    }
    return parts.join(' > ');
  };
  // What a control is called, and how a test would find it again: by its role and name (Playwright's `role=` words,
  // which sm fault's steps take), else by its words, else its id, else its stamp. A path of tags is the last resort:
  // `div > div > button` finds another button the next day
  const ROLE = { BUTTON: 'button', A: 'link', SUMMARY: 'button', INPUT: 'button' };
  const nameOf = (el) => String(el.getAttribute('aria-label') || el.innerText || el.value || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
  const quoted = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  // where the control itself is written: its own stamp, else the first stamped thing inside it. Never the nearest
  // thing around it, which is whatever wraps it (a measuring helper, a layout)
  const stampOf = (el) => el.getAttribute('data-plumb-source') ?? el.querySelector('[data-plumb-source]')?.getAttribute('data-plumb-source') ?? null;
  // where it is in the code, for an issue and a saved probe: its own stamp, else the nearest stamped thing around it
  // that was written by a component which made the control. A control drawn by a styled or library component
  // (`<Button>`, `styled.button`) has no tag of its own in the project's files to stamp, and the nearest stamp around
  // it is often a wrapper that only holds it (a measuring helper, a layout: the control came to it as `children`).
  // React knows who made what: each element keeps the component that created it (its owner), and that one its own.
  // A wrapper's tag was made by the wrapper, which is nowhere in the control's line of makers, so it is passed over
  // for the first tag around it that one of those makers wrote. With no React to ask, the nearest stamp is used
  const fiberOf = (el) => { for (const k in el) if (k.startsWith('__reactFiber\u0024')) return el[k]; return null; };
  const nameOfType = (type) => (typeof type === 'function' ? type.displayName || type.name : type?.displayName || type?.render?.displayName || type?.render?.name || type?.type?.displayName || type?.type?.name) || null;
  // React 18's dev build also keeps where each element was written (`_debugSource`: file and line). An app drawn with
  // styled components all the way up (Twenty) has no tag of the control's makers to carry a stamp, so the stamps
  // around its button are only wrappers'. There the control's place is the first element in its line of makers that
  // was written in the project's own files (`<Button>` in CommandMenuButton.tsx:36), and its component is the one
  // that wrote that line. The project's folder is read off any stamped element: its stamp is the same file, from
  // the project's root. React 19 keeps no such line, and the stamps are asked as before
  let projectRoot = null;
  const rootOf = () => {
    if (projectRoot) return projectRoot;
    let tried = 0;
    for (const n of document.querySelectorAll('[data-plumb-source]')) {
      const file = fiberOf(n)?._debugSource?.fileName?.replace(/\\/g, '/');
      if (!file) { if (++tried > 200) break; continue; }
      const rel = n.getAttribute('data-plumb-source').replace(/:\d+:\d+(?:#.*)?$/, '');
      if (file.endsWith(`/${rel}`)) return (projectRoot = file.slice(0, file.length - rel.length));
      if (++tried > 200) break;
    }
    return null;
  };
  const writtenAt = (el) => {
    const first = fiberOf(el);
    if (!first || !('_debugSource' in first)) return null;
    const root = rootOf();
    if (!root) return null;
    for (let f = first, i = 0; f && i < 12; f = f._debugOwner, i++) {
      const at = f._debugSource, file = at?.fileName?.replace(/\\/g, '/');
      if (!file || !file.startsWith(root) || file.includes('/node_modules/')) continue;
      return { source: `${file.slice(root.length)}:${at.lineNumber}:${at.columnNumber ?? 1}`, component: nameOfType(f._debugOwner?.type) };
    }
    return null;
  };
  const madeBy = (el) => {
    const stamp = (n) => n.getAttribute('data-plumb-source');
    const own = el.getAttribute('data-plumb-source') ? el : el.querySelector('[data-plumb-source]');
    const makers = new Set();
    for (let f = fiberOf(el)?._debugOwner, i = 0; f && i < 40; f = f._debugOwner, i++) { makers.add(f); if (f.alternate) makers.add(f.alternate); }
    const makerOf = (n) => { const f = fiberOf(n)?._debugOwner; return f && makers.has(f) ? f : null; };
    if (own) return { source: stamp(own), component: nameOfType((own === el ? fiberOf(el)?._debugOwner : makerOf(own))?.type) };
    const written = writtenAt(el);
    if (written) return written;
    let nearest = null;
    for (let n = el.parentElement?.closest('[data-plumb-source]'); n; n = n.parentElement?.closest('[data-plumb-source]')) {
      nearest ??= n;
      if (!makers.size) break;
      const maker = makerOf(n);
      if (maker) return { source: stamp(n), component: nameOfType(maker.type) };
    }
    // React says who made the control and none of them wrote a stamped tag around it: every stamp there is a
    // wrapper's. No place is said, which is better than a wrapper's. With no React to ask, the nearest stamp is used
    return { source: nearest && !makers.size ? stamp(nearest) : null, component: null };
  };
  const locatorOf = (el) => {
    const name = nameOf(el), role = el.getAttribute('role') || ROLE[el.tagName];
    if (role && name && name.length <= 80) return `role=${role}[name=${quoted(name)}]`;
    if (name && name.length <= 80) return `text=${quoted(name)}`;
    if (el.id) return `#${CSS.escape(el.id)}`;
    const stamp = stampOf(el);
    return stamp ? `[data-plumb-source=${quoted(stamp)}]` : selectorOf(el);
  };
  const controlOf = (net.controlOf = (el) => ({ el, sel: locatorOf(el), label: nameOf(el), ...madeBy(el), at: performance.now() }));
  // the control a locator of ours names, on the page now
  // An app may draw a control twice: once off screen to measure it, once to be pressed (Twenty's page header). The
  // one on screen is the control; the first in the document is only taken when none is
  const inView = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; };
  net.find = (sel) => { let first = null; for (const el of document.querySelectorAll(CONTROL)) if (!el.closest('plumb-overlay') && locatorOf(el) === sel) { if (inView(el)) return el; first ??= el; } return first; };
  const pressed = (e) => {
    const el = e.target?.closest?.('[data-plumb-source]');
    if (el && !el.closest('plumb-overlay')) net.press = { source: el.getAttribute('data-plumb-source'), at: performance.now() };
    const control = e.target?.closest?.(CONTROL);
    // told before the app's own handler runs: what the page looked like when it was pressed is read here (faults.js)
    if (control && !control.closest('plumb-overlay')) { net.control = controlOf(control); say('press', null, net.control); }
  };
  for (const type of ['click', 'submit', 'keydown']) w.addEventListener(type, (e) => { if (type !== 'keydown' || e.key === 'Enter') pressed(e); }, true);
  // What was touched last: a real pointer press or key anywhere on the page, never one on plumber's own pieces. A
  // press on something that is no button to the browser (a row of a command menu drawn with divs) still has a
  // control: the thing under the pointer that shows a hand, by its words
  const handOf = (el) => {
    let found = null;
    for (let n = el, i = 0; n && n !== document.body && i < 6; n = n.parentElement, i++) {
      const text = nameOf(n);
      if (text.length > 80 || getComputedStyle(n).cursor !== 'pointer') break;
      if (text) found = n;
    }
    return found;
  };
  const touched = (e) => {
    if (!e.isTrusted || !(e.target instanceof Element) || e.target.closest('plumb-overlay')) return;
    if (e.type === 'keydown' && /^(?:Shift|Control|Alt|Meta|CapsLock|Tab|Escape)$/.test(e.key)) return;
    const press = e.type === 'pointerdown' || e.key === 'Enter' || e.key === ' ';
    const el = press ? e.target.closest(CONTROL) ?? (e.type === 'pointerdown' ? handOf(e.target) : null) : null;
    net.touch = { at: performance.now(), kind: e.type === 'pointerdown' ? 'pointer' : 'key', control: el ? controlOf(el) : null };
  };
  for (const type of ['pointerdown', 'keydown']) w.addEventListener(type, touched, true);
  const ASSET = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot|mp[34]|webm|ogg|wav|css|m?[jt]sx?|map|wasm|html?)$|^\/_next\/|hot-update|^\/@|^\/__/i;
  // a request that reports on the person and changes nothing they can see: never suggested, never taken by "whatever
  // your next press saves"
  const TELEMETRY = /analytics|telemetry|track(?:event|pageview)|eventstream|event-stream|event_stream|heartbeat|beacon|pageview|\/(?:track|collect|ping)$/i;
  const NOISE = /(?:^|\.)(?:sentry\.io|google-analytics\.com|googletagmanager\.com|doubleclick\.net|segment\.(?:io|com)|posthog\.com|datadoghq\.com|mixpanel\.com|amplitude\.com|hotjar\.com|fullstory\.com|intercom\.io|clarity\.ms|fonts\.(?:googleapis|gstatic)\.com)$/i;
  const loaded = performance.now();
  // one line per name, for the card to choose from: the last 200 names, however many requests the page has sent
  const summed = (req, url, pressedBy) => {
    let e = net.endpoints.get(req.key);
    if (!e) {
      if (net.endpoints.size >= 200) net.endpoints.delete(net.endpoints.keys().next().value);
      let host = ''; try { host = new URL(String(url), location.href).hostname; } catch { /* as written */ }
      e = { key: req.key, method: req.method, path: req.path, op: req.op, graphql: req.graphql, mutation: req.mutation, noise: ASSET.test(req.path) || NOISE.test(host) || req.method === 'OPTIONS', telemetry: TELEMETRY.test(req.op ?? req.path),
        count: 0, out: 0, lastAt: 0, lastStatus: null, lastMs: null, overlapped: false, rapid: false, onLoad: false, control: null, guarded: null };
      net.endpoints.set(req.key, e);
    }
    if (e.out > 0) e.overlapped = true;
    if (e.count && req.at - e.lastAt < 2000) e.rapid = true;
    e.count++; e.out++; e.lastAt = req.at;
    if (pressedBy) {
      e.control = pressedBy;
      // whether the control turned itself off while its request was out: looked at a moment after the press
      const look = () => { e.guarded = !pressable(pressedBy.el); };
      // (after the app's own update to the page, which a framework draws before the next task: two turns, then a task)
      Promise.resolve().then(() => Promise.resolve().then(look)); later(look, 0);
    } else if (req.at - loaded < 4000) e.onLoad = true;
    return e;
  };
  const note = (p, method, body, url) => {
    const press = net.press && performance.now() - net.press.at < 1500 ? net.press.source : null;
    const gql = opOf(method, p, body);
    const req = { path: p, method, stack: new Error().stack ?? '', at: performance.now(), done: null, status: null, type: null, press,
      op: gql?.name ?? null, graphql: !!gql, mutation: gql ? gql.mutation : !/^(?:GET|HEAD|OPTIONS)$/.test(method), key: keyOf(method, p, gql?.name) };
    req.by = net.control && req.at - net.control.at < 1500 ? net.control : null;
    req.endpoint = summed(req, url, req.by);
    net.open++; net.pending.add(req);
    // the list is for the states row, which reads it by place: it stops at 1000; the names above never stop
    if (net.requests.length < 1000) net.requests.push(req);
    say('sent', null, req);
    // a request a press sent is kept for the tab: the row learns it from the person's own press, and playing states
    // loads the page again
    if (press && method !== 'GET') try {
      const kept = JSON.parse(sessionStorage.getItem('plumb:states-pressed') ?? '[]');
      if (!kept.some((k) => k.method === method && k.path === p && k.press === press)) sessionStorage.setItem('plumb:states-pressed', JSON.stringify([...kept, { method, path: p, press, stack: req.stack }].slice(-30)));
    } catch { /* this page only */ }
    return req;
  };
  // a request answered, failed or let go: its line is brought up to date and whoever watches is told (the verdict
  // waits for the page's requests to end, and sees an app's own second try)
  const ended = (req, status, type = null) => {
    if (req.done !== null) return;
    req.done = performance.now(); req.status = status; req.type = type;
    net.open = Math.max(0, net.open - 1); net.pending.delete(req);
    const e = req.endpoint; e.out = Math.max(0, e.out - 1); e.lastStatus = status; e.lastMs = Math.round(req.done - req.at);
    say('done', null, req);
  };
  const failed = () => new Response('{"error":"plumber failed this request"}', { status: 500, headers: { 'content-type': 'application/json' } });
  const emptied = (text) => (String(text).trim().startsWith('[') ? '[]' : '{}');
  const stopped = (signal) => signal?.reason ?? new DOMException('The request was stopped.', 'AbortError');
  // `promise`, unless the app stops the request first: then it is rejected as fetch rejects it, and what `promise`
  // would have let through is never sent
  const unlessStopped = (promise, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(stopped(signal)); return; }
    signal?.addEventListener('abort', () => reject(stopped(signal)), { once: true });
    promise.then((v) => { if (!signal?.aborted) resolve(v); }, reject);
  });
  const wait = (ms) => new Promise((r) => later(r, ms));

  // ── a fault the person armed (overlay/src/faults.js) ────────────────────────────────────────────────────────────
  // { id, kind: 'fail-once' | 'slow' | 'reverse-order' | 'double-trigger', endpoint, left, delayMs, status, transport,
  //   spent, held: [...], result, trigger (the control whose press sent it), source }
  const say = (event, fault, detail) => { for (const l of listeners) try { l(event, fault, detail); } catch { /* a listener of ours */ } };
  // an armed fault is kept across a reload (a request the page sends as it opens), for ten minutes: a tab opened
  // again an hour later starts clean
  const keep = () => { try { const armed = net.faults.filter((f) => !f.spent && !f.held.length).map(({ kind, endpoint, left, delayMs, status, transport, format, mutating, press }) => ({ kind, endpoint, left, delayMs, status, transport, format, mutating, press: press ? { sel: press.sel, label: press.label, any: press.any, source: press.source } : null })); if (armed.length) sessionStorage.setItem('plumb:faults', JSON.stringify({ page: here, until: Date.now() + 600000, faults: armed })); else sessionStorage.removeItem('plumb:faults'); } catch { /* this page only */ } };
  const fired = (fault, result) => { fault.spent = true; fault.result = result; keep(); console.info(`[plumb] ${result.said}`); say('fired', fault); };
  let ids = 0;
  net.arm = (want) => {
    if (!local) return null;
    net.clear();
    // `endpoint`: the one name it is aimed at. `press`: { el, sel, label } the control whose next press it waits for,
    // or { any: true } for the next press of anything; with no endpoint it takes the first request that press sends
    // (`mutating`: the first that changes data), and from then on that request's name is its endpoint
    if (!want.endpoint && !want.press) return null;
    const fault = { id: ++ids, kind: want.kind, endpoint: want.endpoint ?? null, press: want.press ?? null, mutating: !!want.mutating, left: want.left ?? 1, times: want.left ?? 1, delayMs: want.delayMs ?? 3000, status: want.status ?? 500,
      transport: want.transport ?? 'http', format: want.format ?? 'http', spent: false, held: [], result: null, trigger: null, source: null, label: want.press?.label ?? null, control: want.press?.el ?? null, mutation: null, answers: {}, armedAt: performance.now() };
    net.faults.push(fault); keep(); say('armed', fault);
    return fault;
  };
  // Esc: every request held is sent once, as the page sent it; a second copy of one is never sent
  net.clear = () => {
    const had = net.faults.splice(0);
    // a button that sent its request twice is the one case where letting go sends neither: Esc on a warning must not write
    for (const f of had) { f.spent = true; for (const h of f.held.splice(0)) h.release(f.twice ? 'drop' : h.twin ? 'twin' : 'send'); }
    keep();
    if (had.length) say('cleared', null);
  };
  // a fault that fails more than once and has been judged: what is left of it is let go
  net.spend = (fault) => { if (fault && !fault.spent) { fault.spent = true; keep(); } };
  // the person's answer once a second press sent the request again: 'first' sends the first only, 'drop' sends neither
  net.choose = (id, what) => {
    const f = net.faults.find((x) => x.id === id);
    if (!f) return;
    for (const h of f.held.splice(0)) h.release(what === 'drop' ? 'drop' : h.twin ? 'twin' : 'send');
    say('chosen', f, what);
  };
  try { const kept = JSON.parse(sessionStorage.getItem('plumb:faults') ?? 'null'); if (local && kept?.page === here && kept.until > Date.now()) for (const f of kept.faults) net.arm(f); else if (kept) sessionStorage.removeItem('plumb:faults'); } catch { /* none */ }
  const by = (f, pressedBy) => !!pressedBy && (pressedBy.el === f.press.el || pressedBy.sel === f.press.sel);
  // "whatever your next press saves": the first request that changes data after a real press or key since it was
  // armed, for as long as ten seconds after (a field that saves a while after the typing stops)
  const afterTouch = (f, req) => !!net.touch && net.touch.at > f.armedAt && req.at - net.touch.at < 10000 && !req.endpoint.telemetry;
  // the fault this request meets: one aimed at its name (and, where it waits for a control, sent by that control's
  // press), or one waiting for a press, which takes the first request that press sends and keeps its name
  const faultFor = (req) => {
    if (!local) return null;
    const f = net.faults.find((x) => !x.spent && (x.endpoint ? x.endpoint === req.key && (!x.press || x.met || by(x, req.by)) : !req.endpoint.noise && (x.press.any ? afterTouch(x, req) : by(x, req.by)) && (!x.mutating || req.mutation))) ?? null;
    // (for "whatever your next press saves" the control is the one that press was on, never one pressed a moment before it)
    if (f && !f.met) { f.met = true; f.endpoint = req.key; f.mutation = req.mutation; f.graphql = req.graphql; if (f.press?.any) req.by = net.touch?.control ?? null; }
    return f;
  };
  const holdIn = (fault, twin = false) => { let release; const verdict = new Promise((r) => { release = r; }); const h = { twin, release: (v) => { const i = fault.held.indexOf(h); if (i >= 0) fault.held.splice(i, 1); release(v); } }; fault.held.push(h); keep(); return { h, verdict }; };
  const pressable = (el) => el?.isConnected && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && getComputedStyle(el).pointerEvents !== 'none' && el.getClientRects().length > 0;
  // What this request does under the fault: { verdict } resolves to 'send' (let it go now), 'fail' (answer it 500, or
  // as a dead connection), 'drop' (a dead connection) or 'twin' (the first one's answer, nothing sent). `sent(promise)`
  // is told when a request let through has been answered
  // two bodies one button's two presses would send: keys in order, random ids and clock times taken out (sm's bodyHash)
  const canon = (body) => {
    let text = body ?? '';
    try { const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v); text = JSON.stringify(sort(JSON.parse(text))); } catch { /* as written */ }
    return text.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>').replace(/\b\d{13}\b/g, '<TS>');
  };
  const gate = (fault, body, pressedBy, idem) => {
    if (!fault.trigger && pressedBy) { fault.trigger = pressedBy.sel; fault.source = pressedBy.source; fault.component = pressedBy.component ?? null; fault.label = pressedBy.label; fault.control = pressedBy.el; }
    if (fault.kind === 'fail-once') {
      const how = fault.transport === 'abort' ? 'as a dead connection' : `with a ${fault.status}`;
      fault.failedAt = performance.now();
      // each failure is said, so the page is watched from the first: an app that gives up after two of four has still
      // been failed, and is judged when it comes to rest (`net.spend` then lets the fault go)
      fault.failed = (fault.failed ?? 0) + 1;
      const result = { code: 'failed', said: `failed ${fault.endpoint} ${how}; it was not sent` };
      if (--fault.left <= 0) fired(fault, result); else { fault.result = result; keep(); console.info(`[plumb] ${result.said}`); say('fired', fault); }
      return { verdict: Promise.resolve('fail') };
    }
    if (fault.kind === 'slow') {
      const { h, verdict } = holdIn(fault);
      fault.spent = true; say('holding', fault);
      later(() => { if (fault.held.includes(h)) { h.release('send'); fired(fault, { code: 'late', said: `sent ${fault.endpoint} ${fault.delayMs / 1000} s late` }); } }, fault.delayMs);
      return { verdict };
    }
    if (fault.kind === 'reverse-order') {
      if (!fault.first) {
        fault.first = holdIn(fault); say('holding', fault);
        // a second one that never comes: the first is sent after two minutes, and the fault is let go
        later(() => { if (!fault.spent && !fault.second && net.faults.includes(fault)) { console.info('[plumb] sent the held request after 120 s'); net.clear(); } }, 120000);
        return { verdict: fault.first.verdict, slot: 'first' };
      }
      return { verdict: Promise.resolve('send'), slot: 'second', sent: (answered) => {
        if (fault.second) return;
        fault.second = true;
        // the second answer is on the page for two frames and a beat before the first is sent; `mid` is that moment
        answered.finally(() => requestAnimationFrame(() => requestAnimationFrame(() => later(() => { if (fault.spent) return; say('mid', fault); fault.first.h.release('send'); fired(fault, { code: 'reversed', said: `answered the second ${fault.endpoint} before the first` }); }, 150))));
      } };
    }
    // double-trigger: the first is held before it leaves; the control is pressed again 50 ms later, as a person's
    // double press would; a second copy is never sent
    if (!fault.first) {
      fault.first = holdIn(fault); fault.body = body; fault.idem = idem; say('holding', fault);
      later(() => { if (fault.spent || fault.twice) return; fault.again = pressable(pressedBy?.el); if (fault.again) pressedBy.el.click(); }, 50);
      later(() => { if (fault.spent || fault.twice) return; fault.first.h.release('send'); fired(fault, { code: fault.again ? 'once' : 'blocked', said: fault.again ? `pressed twice: ${fault.endpoint} was sent once` : `could not press a second time: ${fault.endpoint} was sent once` }); }, 700);
      return { verdict: fault.first.verdict, sent: (answered, response) => { fault.answer = response; } };
    }
    // the same request again: the same body once ids and times are out, and no key of its own that tells the server
    // it is a copy (a different Idempotency-Key on each press is the app guarding itself)
    const same = (typeof body !== 'string' || typeof fault.body !== 'string' || canon(body) === canon(fault.body)) && !(idem && fault.idem && idem !== fault.idem);
    if (!same) return { verdict: Promise.resolve('send') };
    fault.twice = true;
    const twin = holdIn(fault, true);
    fired(fault, { code: 'twice', said: `a second press sent ${fault.endpoint} again; neither has been sent` });
    return { verdict: twin.verdict };
  };
  // what a failed request is answered with: the status asked for, or, for GraphQL asked to fail the way GraphQL does, a 200 that carries `errors`
  const injected = (fault) => (fault.format === 'graphql'
    ? new Response(JSON.stringify({ data: null, errors: [{ message: 'plumber fault injected', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }), { status: 200, headers: { 'content-type': 'application/json', 'x-plumb-fault': fault.kind } })
    : new Response(JSON.stringify({ error: 'plumber_fault_injected', message: `Injected ${fault.status}` }), { status: fault.status, headers: { 'content-type': 'application/json', 'x-plumb-fault': fault.kind } }));
  // the key a request carries so a server can drop a copy of it; only ever compared, never kept
  const idemOf = (headers) => { try { const h = headers instanceof Headers ? headers : new Headers(headers ?? {}); return h.get('idempotency-key') ?? h.get('x-idempotency-key') ?? null; } catch { return null; } };
  // an answer's words, for telling two answers apart on the page (out of order): JSON or text, up to 200 KB
  const wordsOf = (response) => (/json|^text\//i.test(response.headers.get('content-type') ?? '') ? response.clone().text().then((t) => t.slice(0, 200000), () => null) : Promise.resolve(null));

  // ── recording (asked for; overlay/src/faults.js sends the queue to the dev server) ──────────────────────────────
  const REC = { entries: 400, bytes: 10 * 1024 * 1024, body: 512 * 1024, perKey: 5 };
  const READABLE = /json|^text\/(?:plain|csv|xml)|^application\/xml/i;
  try { net.rec.on = local && sessionStorage.getItem('plumb:rec') === '1'; } catch { /* off */ }
  net.record = (on) => { if (on && !net.rec.on) { perKey.clear(); net.rec.seen = 0; net.rec.bytes = 0; net.rec.full = false; } net.rec.on = !!on && local; try { if (net.rec.on) sessionStorage.setItem('plumb:rec', '1'); else sessionStorage.removeItem('plumb:rec'); } catch { /* this page only */ } say('record', null); };
  // whether this answer is one to keep: an API's answer the page can read as text, not a file, a stream or a tracker's
  const wanted = (url, type) => {
    if (!net.rec.on || net.rec.full) return null;
    let at; try { at = new URL(String(url), location.href); } catch { return null; }
    if (!/^https?:$/.test(at.protocol) || ASSET.test(at.pathname) || NOISE.test(at.hostname) || !READABLE.test(type ?? '')) { net.rec.skipped++; return null; }
    return at;
  };
  // up to five answers are kept for one name, in the order they came: a list read again after a save is its second
  // answer, not a replacement for the first
  const perKey = new Map();
  const kept = (at, method, status, type, body, req) => {
    const r = net.rec;
    const n = perKey.get(req.key) ?? 0;
    if (n >= REC.perKey) { r.skipped++; return; }
    if (r.seen >= REC.entries || r.bytes + body.length > REC.bytes) { r.full = true; say('record', null); return; }
    perKey.set(req.key, n + 1);
    r.seen++; r.bytes += body.length;
    r.queue.push({ method, url: at.href, status, type, body, ...(req.op ? { op: req.op } : {}) });
    r.wake?.();
  };
  // the answer's words, read from a copy the app never sees; a body past the limit (or one that never ends) is let go
  const readCopy = async (response, most = REC.body) => {
    const length = Number(response.headers.get('content-length') ?? 0);
    if (length > most) return null;
    const reader = response.clone().body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder(); let text = '', size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > most) { reader.cancel().catch(() => {}); return null; }
      text += decoder.decode(value, { stream: true });
    }
  };
  // The last answer to each name since the page opened, in memory only: nothing of it is written or sent anywhere
  // unless the person turns Record on: then they go with the recording (scrubbed by the dev server, in plumber's
  // cache), and into the plan on Save. A page asks for its setup once, as it opens, before anyone could have pressed
  // Record; a plan without those answers replays a page that cannot start. They go when Record is turned on and not
  // at Save, because an app that keeps its setup for itself (Twenty's 483 KB ObjectMetadataItems, held in local
  // storage) does not ask for it when the page is loaded again, and what was remembered is gone with the old page
  // an answer is remembered up to the size a recording keeps (REC.body): Twenty's two biggest setup answers are 279 KB
  // and 483 KB, and a plan saved without them replayed a page that never drew
  const MEMO = { keys: 150, bytes: 6 * 1024 * 1024, body: REC.body };
  let memoBytes = 0;
  const remember = (url, method, status, type, body, req) => {
    if (!local || net.rec.on || typeof body !== 'string' || body.length > MEMO.body || status === 0) return;
    let at; try { at = new URL(String(url), location.href); } catch { return; }
    if (!/^https?:$/.test(at.protocol) || ASSET.test(at.pathname) || NOISE.test(at.hostname) || !READABLE.test(type ?? '') || req.fault) return;
    const old = net.memo.get(req.key);
    if (!old && (net.memo.size >= MEMO.keys || memoBytes + body.length > MEMO.bytes)) return;
    memoBytes += body.length - (old?.body.length ?? 0);
    net.memo.set(req.key, { method, url: at.href, status, type, body, ...(req.op ? { op: req.op } : {}) });
  };
  // Record turned on, and Save: the remembered answers to names the recording has none for are queued with it. How many
  net.addEarly = () => {
    if (!net.rec.on && !perKey.size) return 0;
    let n = 0;
    for (const [key, entry] of net.memo) if (!perKey.has(key)) { perKey.set(key, 1); net.rec.queue.push(entry); n++; }
    return n;
  };
  const recordFetch = (url, method, response, req) => {
    if (response.type === 'opaque' || response.type === 'opaqueredirect') { if (net.rec.on) net.rec.skipped++; return; }
    const type = response.headers.get('content-type');
    if (!net.rec.on) { if (local && READABLE.test(type ?? '')) readCopy(response, MEMO.body).then((body) => remember(url, method, response.status, type, body, req), () => {}); return; }
    const at = wanted(url, type);
    if (at) readCopy(response).then((body) => { if (body === null) net.rec.skipped++; else kept(at, method, response.status, type, body, req); }, () => {});
  };

  const realFetch = w.fetch.bind(w);
  w.fetch = function fetch(input, init) {
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input?.url;
    const p = pathOf(url);
    if (ours(p)) return realFetch(input, init);
    const method = String(init?.method ?? input?.method ?? 'GET').toUpperCase();
    const signal = init?.signal ?? input?.signal ?? null;
    const body = typeof init?.body === 'string' ? init.body : null;
    const req = note(p, method, body, url);
    const done = (status, type = null) => ended(req, status, type);
    const send = () => realFetch(input, init).then((r) => { done(r.status, r.headers.get('content-type')); recordFetch(url, method, r, req); return r; }, (e) => { done(0); throw e; });
    // Break it's action toy: what the pressed button sends fails as a server that fell over, or is held and then sent
    const toy = net.action?.(url) ?? null;
    if (toy === 'slow') return unlessStopped(wait(net.actionSlow), signal).then(send);
    // what a server that fell over sends: a 500 with a plain-text page, not the JSON the app hoped for
    if (toy === 'fail') { done(500); return Promise.resolve(new Response('Internal Server Error', { status: 500, statusText: 'Internal Server Error', headers: { 'Content-Type': 'text/plain' } })); }
    const fault = faultFor(req);
    if (fault) {
      req.fault = fault.kind;
      const g = gate(fault, body, req.by, idemOf(init?.headers ?? input?.headers));
      return unlessStopped(g.verdict, signal).then((v) => {
        if (v === 'fail' && fault.transport !== 'abort') { done(fault.status); return injected(fault); }
        if (v === 'fail' || v === 'drop') { done(0); throw new TypeError('Failed to fetch'); }
        if (v === 'twin') return fault.answer ? fault.answer.then((r) => { done(r.status); return r.clone(); }) : Promise.reject(new TypeError('Failed to fetch'));
        const sent = send();
        // a copy of the first answer is kept for the second press, which is answered with it and never sent
        const copy = fault.kind === 'double-trigger' ? sent.then((r) => r.clone()) : null;
        copy?.catch(() => {});
        g.sent?.(sent.then(() => {}, () => {}), copy);
        if (g.slot) sent.then((r) => wordsOf(r)).then((words) => { fault.answers[g.slot] = words; }, () => {});
        return sent;
      }, (e) => { done(0); throw e; });
    }
    const mode = ruleFor(p, method);
    // held for good, as a request that never answers is; the app stopping it still rejects as fetch does
    if (mode === 'hold') return unlessStopped(new Promise(() => {}), signal);
    if (mode === 'fail') { done(500); return Promise.resolve(failed()); }
    const real = mode === 'slow' ? unlessStopped(wait(net.slow), signal).then(send) : send();
    if (mode === 'empty') return real.then(async (r) => new Response(emptied(await r.text().catch(() => '')), { status: 200, headers: { 'content-type': 'application/json' } }));
    return real;
  };

  const XHR = w.XMLHttpRequest?.prototype;
  if (XHR) {
    const open = XHR.open, send = XHR.send;
    XHR.open = function (method, url, ...rest) { this.__plumb = { p: pathOf(url), url, method: String(method).toUpperCase(), args: [method, url, ...rest] }; return open.call(this, method, url, ...rest); };
    XHR.send = function (...args) {
      const at = this.__plumb;
      // `__plumbOwn`: one of plumber's own (overlay/src/net.js), whatever its address
      if (!at || this.__plumbOwn || ours(at.p)) return send.apply(this, args);
      const req = note(at.p, at.method, typeof args[0] === 'string' ? args[0] : null, at.url);
      this.addEventListener('loadend', () => {
        ended(req, this.status, this.getResponseHeader('content-type'));
        const to = this.status && (this.responseType === '' || this.responseType === 'text' || this.responseType === 'json') ? wanted(at.url, req.type) : null;
        if (to) { let body = null; try { body = this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText; } catch { /* not readable */ } if (typeof body === 'string' && body.length <= REC.body) kept(to, at.method, this.status, req.type, body, req); else net.rec.skipped++; }
        else if (!net.rec.on && this.status && (this.responseType === '' || this.responseType === 'text' || this.responseType === 'json')) { try { remember(at.url, at.method, this.status, req.type, this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText, req); } catch { /* not readable */ } }
      });
      // an XHR cannot be answered by hand: its failure is the one a dead connection gives
      const dead = () => later(() => { ended(req, 0); this.dispatchEvent(new ProgressEvent('error')); this.dispatchEvent(new ProgressEvent('loadend')); }, 0);
      const toy = net.action?.(at.url) ?? null;
      if (toy === 'slow') { later(() => send.apply(this, args), net.actionSlow); return undefined; }
      // sent to a closed port, it fails as a network error does
      if (toy === 'fail') { const to = at.args.slice(); to[1] = 'http://127.0.0.1:9/plumber-failed-this'; open.apply(this, to); return send.call(this); }
      const fault = faultFor(req);
      if (fault) {
        req.fault = fault.kind; fault.xhr = true;
        const g = gate(fault, typeof args[0] === 'string' ? args[0] : null, req.by, null);
        g.verdict.then((v) => {
          if (v !== 'send') { dead(); return; }
          g.sent?.(new Promise((r) => this.addEventListener('loadend', r, { once: true })), null);
          send.apply(this, args);
        });
        return undefined;
      }
      const mode = ruleFor(at.p, at.method);
      if (mode === 'hold') return undefined;
      if (mode === 'slow') { later(() => send.apply(this, args), net.slow); return undefined; }
      if (mode === 'fail') { setTimeout(() => { ended(req, 0); this.dispatchEvent(new ProgressEvent('error')); this.dispatchEvent(new ProgressEvent('loadend')); }, 0); return undefined; }
      if (mode === 'empty') {
        // what the app reads, once the answer is in: the empty shape of it
        const text = Object.getOwnPropertyDescriptor(XHR, 'responseText').get, resp = Object.getOwnPropertyDescriptor(XHR, 'response').get;
        const body = () => emptied(this.responseType === 'json' ? JSON.stringify(resp.call(this)) : text.call(this));
        Object.defineProperty(this, 'responseText', { configurable: true, get: () => (this.readyState === 4 ? body() : text.call(this)) });
        Object.defineProperty(this, 'response', { configurable: true, get: () => (this.readyState !== 4 ? resp.call(this) : this.responseType === 'json' ? JSON.parse(body()) : body()) });
      }
      return send.apply(this, args);
    };
  }

  // ── plumber's own presses stay plumber's ────────────────────────────────────────────────────────────────────────
  // A page listens for a press "outside" on the window, the document or the body (a menu that closes, a row that
  // loses its selection). A press on plumber's bar is outside to it, so arming a fault closed the very menu the
  // person had walked to. A listener the page puts there for a press is skipped when the press was on the overlay.
  // Plumber's own listeners (its files are served from /__plumb/) are left as they are; so is everything not a press
  if (local) {
    const PRESS = new Set(['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'touchstart', 'touchend']);
    const OURS = /\/__plumb\/|\/overlay\/(?:src|dist)\//;
    const outer = (t) => t === w || t === document || (!!t && (t === document.documentElement || t === document.body));
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
    const wraps = new WeakMap(); // the page's listener → its wrapper, by event and phase
    const slot = (type, options) => `${type}|${typeof options === 'boolean' ? options : !!options?.capture}`;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (!listener || !PRESS.has(type) || !outer(this) || OURS.test(new Error().stack ?? '')) return add.call(this, type, listener, options);
      const key = slot(type, options), of = wraps.get(listener) ?? new Map();
      if (of.has(key)) return add.call(this, type, of.get(key), options); // the same listener twice is one listener
      const target = this, once = typeof options === 'object' && !!options?.once;
      const wrapper = function (e) {
        if (e.target instanceof Element && e.target.localName === 'plumb-overlay') return undefined;
        if (once) { remove.call(target, type, wrapper, options); of.delete(key); }
        return typeof listener === 'function' ? listener.call(this, e) : listener.handleEvent(e);
      };
      of.set(key, wrapper); wraps.set(listener, of);
      return add.call(this, type, wrapper, once ? { ...options, once: false } : options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const wrapper = listener && wraps.get(listener)?.get(slot(type, options));
      return remove.call(this, type, wrapper && outer(this) ? wrapper : listener, options);
    };
  }
})();
