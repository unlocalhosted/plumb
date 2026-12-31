import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// bippy (MIT, react-grab's fiber and source layer) ships ES modules that only import each other, so they are served as is.
const vendor: Record<string, string> = { 'vendor/bippy/source.js': 'source.js', 'vendor/bippy/core.js': 'core.js', 'vendor/bippy/rdt-hook.js': 'rdt-hook.js' };
const bippy = () => dirname(createRequire(import.meta.url).resolve('bippy/source'));

export const overlayModules = [...Object.keys(vendor), 'THIRD_PARTY_NOTICES', 'client.js', 'early.js', 'src/api.js', 'src/errors.js', 'src/stamp.js', 'src/locate.js', 'src/sourcemap.js', 'src/sourcemap-worker.js', 'src/model.js', 'src/geometry.js', 'src/glyphs.js', 'src/choices.js', 'src/value.js', 'src/blueprint.js', 'src/blueprint-reader.js', 'src/blueprint-marks.js', 'src/blueprint-glass.js', 'src/blueprint-panel.js', 'src/craft.js', 'src/craft-rules.js', 'src/craft-rows.js', 'src/craft-ranks.js', 'src/live.js', 'src/preview.js', 'src/proof.js', 'src/craft-headless.js', 'src/craft-facets.js', 'src/craft-read.js', 'src/craft-spec.js', 'src/craft-recommend.js', 'src/packs.js', 'src/pack-a11y.js', 'src/pack-security.js', 'src/pack-list.js', 'src/a11y-rules.js', 'src/kinds.js', 'src/pack-forms.js', 'src/forms-rules.js', 'src/pack-components.js', 'src/components-rules.js', 'src/pack-html.js', 'src/html-rules.js', 'src/pack-experience.js', 'src/experience-rules.js', 'src/pack-tells.js', 'src/tells-rules.js', 'src/fixpanel.js', 'src/surface.js', 'src/ahead.js', 'src/concerns.js', 'src/field.js', 'src/burst.js', 'src/variants.js', 'src/style-systems.js', 'src/xray.js', 'src/xray-live.js', 'src/xray-recipes.js', 'src/nametag.js', 'src/typesystem.js', 'src/texteditor.js', 'src/layoutcard.js', 'src/hierarchy.js', 'src/laws.js', 'src/cleanup.js', 'src/show.js', 'src/show-motion.js', 'src/motion-beats.js', 'src/stacks.js', 'src/colours.js', 'src/colour-pass.js', 'src/icon-pass.js', 'src/icons.js', 'src/scale.js', 'src/spacing-pass.js', 'src/words.js', 'src/verdict.js', 'src/select.js', 'src/inplace.js', 'src/editor-primitives.js', 'src/craft-run.js', 'src/text-edit.js', 'src/text-run.js', 'src/net.js', 'src/help.js', 'src/history.js', 'src/language.js', 'src/boxmodel.js', 'src/scrub.js', 'src/changes.js', 'src/readiness.js', 'src/widget.js', 'src/project-page.js', 'src/gravity.js', 'src/scale-marks.js', 'src/motion.js', 'src/specimen.js', 'src/cause-list.js', 'src/hydration.js', 'src/tokens.css', 'src/colour-system.js', 'src/ramp.js', 'src/apca.js', 'src/rule-docs.js', 'src/roles.js', 'src/theme-source.js', 'src/speeds.js', 'src/speeds-pass.js', 'src/states.js', 'src/states-pass.js', 'src/radius.js', 'src/radius-pass.js', 'src/control-size.js', 'src/control-size-pass.js', 'src/elevation.js', 'src/elevation-pass.js', 'src/insets.js', 'src/picker.js', 'src/toys.js', 'src/kit.js', 'src/soft.js', 'src/colourpick.js', 'src/scope.js', 'src/claims.js', 'src/history-style.js', 'src/system-review.js', 'src/lesson.js', 'src/mark.js', 'src/breakit.js', 'src/every-state.js', 'src/states-row.js', 'src/faults.js', 'src/fault-rank.js', 'src/fault-oracle.js', 'src/fault-pieces.js',
  // the page's shape (Alt+D), fetched when it is asked for: the view and everything it imports, and what to fix
  // first (story.js and where the eye goes, pull.js), which the view loads when F is first asked for
  'src/shape/onpage.js', 'src/shape/survey.js', 'src/shape/read.js', 'src/shape/seen.js', 'src/shape/chance.js', 'src/shape/roles.js', 'src/shape/maps.js', 'src/shape/copies.js', 'src/shape/mend.js', 'src/shape/busy.js', 'src/shape/code.js', 'src/shape/group.js', 'src/shape/regular.js', 'src/shape/story.js', 'src/shape/pull.js', 'src/shape/layouts.js', 'src/shape/edit.js', 'src/shape/level.js', 'src/shape/names.js', 'src/shape/pixels.js', 'src/shape/holds.js', 'src/shape/alike.js', 'src/shape/hierarchy.js', 'src/shape/balance.js', 'src/shape/rows.js', 'src/shape/drift.js'];

// A file of the overlay's own sources, by name, that exists now: one added after the dev server started is served too
// (a fixed list read at start refused it, and the whole overlay failed to load until a restart). Only a plain name
// directly in overlay/src, or in its shape folder (the page's shape reader): no path can leave either folder
const OWN = /^src\/(?:shape\/)?[a-z0-9][a-z0-9-]*\.(?:js|css)$/;
export const isOverlayModule = (module: string): boolean => overlayModules.includes(module) || (OWN.test(module) && existsSync(new URL('../../overlay/' + module, import.meta.url)));

/** Plain ES modules, served identically by every development host. */
export async function overlayClient(module = 'client.js'): Promise<string> {
  if (!isOverlayModule(module)) throw new Error('Unknown overlay module.');
  if (module === 'THIRD_PARTY_NOTICES') return readFile(new URL('../../THIRD_PARTY_NOTICES', import.meta.url), 'utf8');
  if (vendor[module]) {
    const [code, notices] = await Promise.all([readFile(join(bippy(), vendor[module]), 'utf8'), overlayClient('THIRD_PARTY_NOTICES')]);
    // bippy retains its own header but flattens embedded dependencies. Keep
    // every copyright and permission notice in a bundler-preserved banner.
    return `/*!\n${notices.replaceAll('*/', '* /')}*/\n${code}`;
  }
  // Ship the audited ES modules; an old, untracked overlay/dist bundle must
  // never replace them or silently discard dependency license headers.
  const code = await readFile(new URL('../../overlay/' + module, import.meta.url), 'utf8');
  if (process.env.PLUMBER_SM_TRACE) await loaded('overlay/' + module);
  return process.env.PLUMBER_SM_TRACE && module.endsWith('.js') ? recorded(module, code) : code;
}

// With PLUMBER_SM_TEST (scripts/test.mjs), each overlay module a test's page loads is written once to
// <PLUMBER_SM_TRACE>/loads.jsonl, so `sm affected` knows which tests reach a changed module that holds no machine.
const loads = new Set<string>();
async function loaded(file: string): Promise<void> {
  const test = process.env.PLUMBER_SM_TEST;
  const dir = process.env.PLUMBER_SM_TRACE;
  if (!test || !dir || loads.has(file)) return;
  loads.add(file);
  try { await mkdir(dir, { recursive: true }); await appendFile(join(dir, 'loads.jsonl'), JSON.stringify({ file, test }) + '\n'); } catch { /* a load record is a hint for test selection, never a reason to fail serving */ }
}

// PLUMBER_SM_TRACE=<folder>: every step the overlay's machines take is recorded and posted back (sm spec 17), to be
// checked against their tables with `sm conform <folder>/*.jsonl`. For plumber's own tests and development only. sm is
// plumber's dependency (@unlocalhosted/sm); PLUMBER_SM names another copy (a checkout being worked on), and the checkout
// beside this repository is used when neither is there. A file sm cannot read is served as it is.
let instrument: ((file: string, text: string, options: { endpoint: string }) => Promise<{ text: string }>) | null | undefined;
async function recorded(module: string, code: string): Promise<string> {
  if (instrument === undefined) {
    const from = [
      ...(process.env.PLUMBER_SM ? [pathToFileURL(join(process.env.PLUMBER_SM, 'src', 'api', 'trace.mjs')).href] : []),
      '@unlocalhosted/sm/trace',
      pathToFileURL(join(new URL('../../../sm', import.meta.url).pathname, 'src', 'api', 'trace.mjs')).href,
    ];
    for (const at of from) {
      try { instrument = (await import(at)).instrument; break; } catch { /* the next place */ }
    }
    if (!instrument) { instrument = null; console.warn(`[plumber] PLUMBER_SM_TRACE is set, but sm could not be loaded (${from.join(', ')})`); }
  }
  if (!instrument) return code;
  try { return (await instrument('overlay/' + module, code, { endpoint: '/__plumb/sm-trace' })).text; } catch { return code; }
}
