/* NET · how the overlay asks for anything.
 *
 * Never through the page's fetch. That is the app's, and whatever wraps it (an extension, a mock, a reporter) makes
 * promises of its own from each request: one of ours that failed or was withdrawn rejected theirs, and Next's dialog
 * showed it as the app's error. It can't be caught afterwards: errors at the window reach listeners in the order they
 * were added, and the framework's were added first. An XMLHttpRequest reports by callback, so the only promise there
 * is is the one returned here, and every caller holds that.
 *
 * It answers as fetch does: a Response, a TypeError when the network fails, an AbortError when withdrawn. Every
 * request of the overlay goes through `send`; a bare fetch( in overlay/src is this bug again.
 *
 * Two places use fetch: a worker or Node, where there is no page to share one with, and the recorded demo, whose
 * replay stands in for the server by replacing fetch (hosts/vite.ts says so before the client loads).
 */
import { Scope } from './scope.js';

const NO_BODY = new Set([204, 205, 304]);
const withdrawn = () => new DOMException('The request was withdrawn.', 'AbortError');

// Questions to the page's own server or to Plumber's that got no answer at all, after every retry and fallback (a
// dropped connection; an error status is an answer), counted so a read can tell it came back short: with the dev
// server gone mid-read (a laptop that slept), the page check read 0 of 7 elements and called the page complete
// (2026-12-12). Callers count the question once it has failed for good (api.js, sourcemap.js, locate.js); a request that
// failed and then got its answer another way is not counted. Other origins don't count: a CDN script's map that the
// browser blocks as a cross-origin read fails the same way on every visit. The source-map worker counts in its own
// realm and reports its total with each answer (noteWorker).
let unanswered = 0, worker = 0;
export const unansweredCount = () => unanswered + worker;
export const noteWorker = (count) => { if (typeof count === 'number') worker = count; };
const ours = (url) => {
  try {
    const to = new URL(String(url), typeof location === 'undefined' ? undefined : location.href);
    return /^https?:$/.test(to.protocol) && ((typeof location !== 'undefined' && to.origin === location.origin) || to.pathname.includes('/__plumb/'));
  } catch { return false; }
};
export function noAnswer(url, error) { if (error?.name !== 'AbortError' && ours(url)) unanswered++; }

export function send(url, init = {}) {
  if (typeof document === 'undefined' || typeof XMLHttpRequest === 'undefined' || globalThis.__plumbReplay) return fetch(url, init);
  return new Promise((resolve, reject) => {
    const { method = 'GET', headers = {}, body = null, signal, cache } = init;
    if (signal?.aborted) { reject(withdrawn()); return; }
    const xhr = new XMLHttpRequest(), out = new Scope();
    xhr.__plumbOwn = true; // the early script (overlay/early.js) lets plumber's own through, whatever their address
    const done = (settle, value) => { out.end(); settle(value); };
    xhr.open(method, String(url));
    xhr.responseType = 'arraybuffer';
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    // fetch's `cache: 'no-store'`: a source map read again after an edit must be the new one, on a host that lets the
    // browser keep files too. Only to the page's own origin, where the header needs no preflight (the sidecar's
    // answers say no-store themselves)
    if (cache === 'no-store') {
      const to = new URL(url, location.href);
      if (to.origin === location.origin && /^https?:$/.test(to.protocol)) xhr.setRequestHeader('Cache-Control', 'no-cache');
    }
    xhr.onerror = () => done(reject, new TypeError('Failed to fetch'));
    xhr.onabort = () => done(reject, withdrawn());
    xhr.onload = () => {
      try {
        const given = new Headers();
        for (const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)) {
          const at = line.indexOf(':');
          if (at > 0) given.append(line.slice(0, at).trim(), line.slice(at + 1).trim());
        }
        const response = new Response(NO_BODY.has(xhr.status) ? null : xhr.response, { status: xhr.status, headers: given });
        Object.defineProperty(response, 'url', { value: xhr.responseURL });
        done(resolve, response);
      } catch (error) { done(reject, error); } // a status or header a Response won't take
    };
    if (signal) out.listen(signal, 'abort', () => xhr.abort());
    xhr.send(body);
  });
}
