/* ─────────────────────────────────────────────────────────
 * EARLY · React Plumber (docs/briefs/every-state.md, network states)
 *
 * Runs before the app's own scripts (the dev server puts it first in the page's head). Two things, both for the states
 * row:
 *  - every request the page makes is noted with where in the code it was asked for (its stack), so a component's
 *    requests are the ones its own files asked for
 *  - a state asked for before a reload (`plumb:states` in session storage, with `net`) holds, fails, answers empty or
 *    slows the component's requests from the very first, which is when a component that loads on mount asks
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
  const ruleFor = (p) => { const r = net.rule; return r && r.mode !== 'through' && (!r.paths || r.paths.includes(p)) ? r.mode : null; };
  const note = (p, method) => {
    const req = { path: p, method, stack: new Error().stack ?? '', at: performance.now(), done: null, status: null, type: null };
    if (net.requests.length < 300) net.requests.push(req);
    return req;
  };
  const failed = () => new Response('{"error":"plumber failed this request"}', { status: 500, headers: { 'content-type': 'application/json' } });
  const emptied = (text) => (String(text).trim().startsWith('[') ? '[]' : '{}');

  const realFetch = w.fetch.bind(w);
  w.fetch = function fetch(input, init) {
    const p = pathOf(typeof input === 'string' || input instanceof URL ? input : input?.url);
    if (ours(p)) return realFetch(input, init);
    const req = note(p, String(init?.method ?? input?.method ?? 'GET').toUpperCase());
    const mode = ruleFor(p);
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
      const req = note(at.p, at.method), mode = ruleFor(at.p);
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
