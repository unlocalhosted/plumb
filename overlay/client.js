// Plumb's dev client: the overlay, plus the locate/site pair the integration tests drive directly.
import { locate, pageFiles } from './src/locate.js';
import { request, post } from './src/api.js';
import { mountOverlay } from './src/widget.js';
import { craftRun } from './src/craft-run.js';
import { hostSynced, whenHydrated } from './src/hydration.js';
import { readBreaks, showBreakIt, hideBreakIt, toggleBreakIt } from './src/breakit.js';
import { statesOf, go as goToState, back as backFromState, resume as resumeState } from './src/every-state.js';

window.__plumb = {
  locate,
  async site(element) {
    const location = await locate(element);
    if (!location) return null;
    return request('site', { file: location.file, line: location.line, column: location.column });
  },
  overlay: mountOverlay(),
  // The craft engine over the whole page, as plain JSON (plumber craft).
  craft: options => craftRun(window.__plumb.overlay, options),
  // Break the screen on purpose (Alt+S): longer words, and what breaks under them.
  breakIt: { read: readBreaks, show: showBreakIt, hide: hideBreakIt, toggle: toggleBreakIt },
  // Every state of a component (docs/briefs/every-state.md): its machines, a state played in this page, and back.
  states: { of: statesOf, go: goToState, back: backFromState },
  // Resolves once Plumb has finished its first read of the project (the dev server never waits for it) and the page is
  // one that can be read: React has hydrated it, and on Next the host's client has had its first sync (a reload on a
  // changed bundle hash restarts the overlay with the page). Both bounded, so a page without React still resolves.
  async ready(interval = 100) {
    for (;;) {
      const health = await request('health', {}).catch(() => null);
      if (health?.status === 'ready') {
        const hydrated = await whenHydrated({ timeout: 30000 });
        await hostSynced();
        return { ...health, hydrated };
      }
      if (health?.status === 'failed') throw new Error(health.diagnostic ?? 'Plumb failed to start.');
      // read and stopped on the project (it waits for a file to be saved): not ready, and waiting would never end
      if (health?.status === 'invalid') throw new Error(health.diagnostic ?? health.failure?.message ?? 'Plumb cannot read this project until a file is saved.');
      await new Promise(r => setTimeout(r, interval));
    }
  },
};

// still reading (503) or out of reach is a state the dock shows, never an uncaught error in the app
const health = await request('health', {}).catch(error => ({ status: error.starting ? 'starting' : 'unreachable', message: error.message }));
console.debug('[plumb] overlay connected', health);
// what this page uses, sent once the server answers: a page-first server reads it before the page's first questions
if (health?.status === 'ready') post('focus', pageFiles()).catch(() => {});

// a state asked for before a reload (every-state.js go()) is played once the page is ready again
resumeState(() => window.__plumb.ready()).then((r) => { if (r) window.__plumb.states.last = r; }).catch((error) => console.warn('[plumb] the state could not be played again:', error.message));
