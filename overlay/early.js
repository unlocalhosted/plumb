/* ─────────────────────────────────────────────────────────
 * EARLY · React Plumber (docs/briefs/every-state.md, network states)
 *
 * Runs before the app's own scripts (the dev server puts it first in the page's head). Two things, both for the states
 * row:
 *  - every request the page makes is noted with where in the code it was asked for (its stack), so a component's
 *    requests are the ones its own files asked for
 *  - a state asked for before a reload (`plumb:states` in session storage, with `net`) holds, fails, answers empty or
 *    slows the component's requests from the very first, which is when a component that loads on mount asks
 *  - what was pressed just before a request was sent, so a request a click sends (a save) is known by its button
 * Plumber's own requests pass untouched. Loaded again as a module by every-state.js where a host can't put it first.
 * ───────────────────────────────────────────────────────── */
(() => {
  const w = window;
  if (w.__plumbNet) return;
  const net = (w.__plumbNet = { requests: [], rule: null, slow: 3000 });
  // the page's own timer, taken before the states row holds the app's long ones: a slowed request still arrives
  const later = w.setTimeout.bind(w);
  // only on the page it was asked on: another page opened in the tab is left alone
  try { const want = JSON.parse(sessionStorage.getItem('plumb:states') ?? 'null'); if (want?.page === location.pathname + location.search) net.rule = want.net ?? null; } catch { /* none */ }
  const pathOf = (u) => { try { return new URL(String(u), location.href).pathname; } catch { return String(u); } };
  const ours = (p) => p.startsWith('/__plumb/') || p.startsWith('/@') || p.startsWith('/node_modules/');
  // the rule for this request: { mode: 'hold' | 'fail' | 'empty' | 'slow' | 'through', paths?: [...] } (no paths: every
  // request). Slow sends it `net.slow` ms late, so its answer comes no sooner than that
  // `methods`, when the rule has them: only requests sent that way (a held POST leaves the GET of the same address alone)
  const ruleFor = (p, method) => { const r = net.rule; return r && r.mode !== 'through' && (!r.paths || r.paths.includes(p)) && (!r.methods || r.methods.includes(method)) ? r.mode : null; };
  // what was pressed last: a request sent within a moment of a press was sent by it (its place in the code, stamped)
  const pressed = (e) => { const el = e.target?.closest?.('[data-plumb-source]'); if (el && !el.closest('plumb-overlay')) net.press = { source: el.getAttribute('data-plumb-source'), at: performance.now() }; };
  for (const type of ['click', 'submit', 'keydown']) w.addEventListener(type, (e) => { if (type !== 'keydown' || e.key === 'Enter') pressed(e); }, true);
  const note = (p, method) => {
    const press = net.press && performance.now() - net.press.at < 1500 ? net.press.source : null;
    const req = { path: p, method, stack: new Error().stack ?? '', at: performance.now(), done: null, status: null, type: null, press };
    if (net.requests.length < 300) net.requests.push(req);
    // a request a press sent is kept for the tab: the row learns it from the person's own press, and playing states
    // loads the page again
    if (press && method !== 'GET') try {
      const kept = JSON.parse(sessionStorage.getItem('plumb:states-pressed') ?? '[]');
      if (!kept.some((k) => k.method === method && k.path === p && k.press === press)) sessionStorage.setItem('plumb:states-pressed', JSON.stringify([...kept, { method, path: p, press, stack: req.stack }].slice(-30)));
    } catch { /* this page only */ }
    return req;
  };
  const failed = () => new Response('{"error":"plumber failed this request"}', { status: 500, headers: { 'content-type': 'application/json' } });
  const emptied = (text) => (String(text).trim().startsWith('[') ? '[]' : '{}');

  const realFetch = w.fetch.bind(w);
  w.fetch = function fetch(input, init) {
    const p = pathOf(typeof input === 'string' || input instanceof URL ? input : input?.url);
    if (ours(p)) return realFetch(input, init);
    const method = String(init?.method ?? input?.method ?? 'GET').toUpperCase();
    const req = note(p, method);
    const mode = ruleFor(p, method);
    const done = (status, type = null) => { req.done = performance.now(); req.status = status; req.type = type; };
    if (mode === 'hold') return new Promise(() => {});
    if (mode === 'fail') { done(500); return Promise.resolve(failed()); }
    const sent = mode === 'slow' ? new Promise((r) => later(r, net.slow)).then(() => realFetch(input, init)) : realFetch(input, init);
    const real = sent.then((r) => { done(r.status, r.headers.get('content-type')); return r; }, (e) => { done(0); throw e; });
    if (mode === 'empty') return real.then(async (r) => new Response(emptied(await r.text().catch(() => '')), { status: 200, headers: { 'content-type': 'application/json' } }));
    return real;
  };

  const XHR = w.XMLHttpRequest?.prototype;
  if (XHR) {
    const open = XHR.open, send = XHR.send;
    XHR.open = function (method, url, ...rest) { this.__plumb = { p: pathOf(url), method: String(method).toUpperCase() }; return open.call(this, method, url, ...rest); };
    XHR.send = function (...args) {
      const at = this.__plumb;
      if (!at || ours(at.p)) return send.apply(this, args);
      const req = note(at.p, at.method), mode = ruleFor(at.p, at.method);
      this.addEventListener('loadend', () => { req.done = performance.now(); req.status = this.status; req.type = this.getResponseHeader('content-type'); });
      if (mode === 'hold') return undefined;
      if (mode === 'slow') { later(() => send.apply(this, args), net.slow); return undefined; }
      if (mode === 'fail') { setTimeout(() => { req.done = performance.now(); req.status = 0; this.dispatchEvent(new ProgressEvent('error')); this.dispatchEvent(new ProgressEvent('loadend')); }, 0); return undefined; }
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
})();
