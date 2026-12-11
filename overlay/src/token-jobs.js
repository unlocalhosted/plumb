/* ─────────────────────────────────────────────────────────────────────────
 * Token jobs: what each token in a theme is for (docs/briefs/token-jobs.md).
 *
 * A colour token is for words (`text`), for filling a box (`fill`), for drawing an edge (`edge`), or for anything
 * (`any`: a brand colour, a status). A spacing or z token is a step on the shared scale (`scale`), a page measure
 * (`layout`: a sidebar's width), or one component's private tweak (`component`).
 *
 * Shared by the engine (src/decisions/jobs.ts reads every token once per analysis) and the overlay. Plain ESM, no Node
 * and no DOM. The tables only read names; the engine adds what the code does with each token and what was declared.
 * ───────────────────────────────────────────────────────────────────────── */

/** @typedef {'text' | 'fill' | 'edge' | 'any'} ColourJob */
/** @typedef {'strong' | 'moderate' | 'none'} NameStrength */

const words = (short) => short.toLowerCase().split(/[-_.]/).filter(Boolean);

// A category path names its job first: `text-primary`, `bg-surface`, `border-default`.
const CATEGORY = [
  [/^(?:text|fg|foreground|content|copy|type)$/, 'text', 'fg'],
  [/^(?:bg|background|backdrop|surface|canvas|paper|layer|fill|ground|base)$/, 'fill', 'surface'],
  [/^(?:border|line|lines|divider|separator|outline|stroke|edge|rule|hairline|ring|focus)$/, 'edge', 'line'],
];
// One word with one job, wherever it appears: `--color-line`, `--color-line-strong`, `--color-ring`.
// `lip`: a 1px highlight line along an edge (MetalUI's `--mu-lip`, `--mu-toolstrip-sep-lip`)
const EDGE = /^(?:border|line|lines|divider|separator|outline|stroke|edge|rule|hairline|ring|focus-ring|lip)$/;
const FILL = /^(?:bg|background|ground|page|paper|canvas|surface|sunken|raised|elevated|well|scrim|backdrop|overlay|shade|wash)$/;
const TEXT = /^(?:fg|foreground|text|body-text|heading|placeholder)$/;
// Words whose job depends on the library: in shadcn `muted` is a fill with a `muted-foreground`; in a flat theme it is
// grey words. Read as moderate, confirmed or overruled by the code.
const MODERATE_TEXT = /^(?:muted|subtle|faint|dim|quiet|secondary|tertiary|soft|weak|disabled|caption|label|meta|hint)$/;
const MODERATE_FILL = /^(?:card|panel|popover|sheet|tile|well|chip|sidebar|header|footer|nav|toolbar|menu|tooltip|dialog|modal|hover|selected|highlight|input)$/;
// A brand or status colour paints anything: words, a fill, an edge.
const ANY = /^(?:primary|accent|brand|link|destructive|danger|error|warning|warn|caution|success|ok|positive|info|notice|negative|critical|highlight|chart|focus)$/;

/**
 * The job a colour token's name says, and how sure the name is.
 * @param {string} short the name after `--color-` (and after a project's own prefix: `mu-`, `pl-`)
 * @param {Set<string>} [all] every short name in the theme, to see pairs (`primary` with `primary-foreground`)
 * @returns {{ jobs: ColourJob[], strength: NameStrength, role?: string, pairOf?: string, why: string }}
 */
export function colourName(short, all = new Set()) {
  const w = words(short);
  if (!w.length) return { jobs: [], strength: 'none', why: '' };
  const last = w[w.length - 1], first = w[0], name = w.join('-');
  // a line number is words (a code gutter's), not a line: `line-number`, `code-line-numbers`; and a syntax tint is words
  // whatever it tints (`code-card-tint-line` colours the line numbers beside `tint-keyword`)
  const at = w.indexOf('line');
  if (w.some(x => /^(?:tint|syntax|syn|token)$/.test(x)) && w.length > 1) return { jobs: ['text'], strength: 'moderate', role: 'muted', why: `named ${name}: a syntax colour, for words` };
  if (at >= 0 && /^(?:number|numbers|num|no|nr)$/.test(w[at + 1] ?? '')) return { jobs: ['text'], strength: 'moderate', role: 'muted', why: `named ${name}: the words of line numbers` };
  // ink: the colour of marks drawn (words, icons, pen strokes) in an ink-and-paper theme; `ink-2`, `ink-3` are quieter
  // levels and `red-ink` a coloured pen. Never a fill by name. Moderate: a theme that fills with its ink says so in use
  if (first === 'ink' && (w.length === 1 || /^\d+$/.test(w[1]) && w.length === 2) || /^ink\d$/.test(name) || last === 'ink' && w.length > 1) {
    const level = Number(/^ink-?(\d)$/.exec(name)?.[1] ?? (w.length === 1 ? 1 : 0));
    return { jobs: ['text'], strength: 'moderate', ...(level ? { role: level === 1 ? 'fg' : level === 2 ? 'muted' : 'faint' } : {}), why: `named ${name}: the colour of words and marks` };
  }
  // a palette step (`gray-3`, `blue-500`, `white`) serves every job
  if (/^\d+$/.test(last) && w.length <= 2 && !CATEGORY.some(([re]) => re.test(first))) return { jobs: [], strength: 'none', why: 'a palette step' };
  if (/^(?:white|black|transparent|current)$/.test(name)) return { jobs: [], strength: 'none', why: 'a plain colour' };
  // words on a fill: `on-accent`, `primary-foreground`, `accent-on`, `on-primary-container`
  const foregroundOf = last === 'foreground' && w.length > 1 ? w.slice(0, -1).join('-')
    : first === 'on' && w.length > 1 ? w.slice(1).join('-')
    : last === 'on' && w.length > 1 ? w.slice(0, -1).join('-') : undefined;
  if (foregroundOf !== undefined) return { jobs: ['text'], strength: 'strong', role: 'on-accent', pairOf: foregroundOf, why: `named as the words on ${foregroundOf}` };
  // shadcn's page pair: `background` with `foreground`
  if (name === 'foreground') return { jobs: ['text'], strength: 'strong', role: 'fg', ...(all.has('background') ? { pairOf: 'background' } : {}), why: 'named as words' };
  for (const [re, job, role] of CATEGORY) if (w.length > 1 && re.test(first)) {
    // `state-danger-text`, `bg-danger`: a status written for one job
    return { jobs: [job], strength: 'strong', role, why: `named as ${job === 'text' ? 'words' : job === 'fill' ? 'a fill' : 'an edge'} (${first}-)` };
  }
  // the suffix form: `danger-bg`, `danger-text`, `accent-border`
  for (const [re, job, role] of CATEGORY) if (w.length > 1 && re.test(last) && !(last === 'focus')) {
    return { jobs: [job], strength: 'strong', role, why: `named as ${job === 'text' ? 'words' : job === 'fill' ? 'a fill' : 'an edge'} (-${last})` };
  }
  if (EDGE.test(name) || (EDGE.test(first) && w.length <= 2 && /^(?:strong|subtle|soft|weak|muted|hover|focus|\d+)$/.test(last))) {
    return { jobs: ['edge'], strength: 'strong', role: /strong/.test(name) ? 'line-strong' : first === 'ring' || first === 'focus' ? 'ring' : 'line', why: 'named as an edge' };
  }
  if (/^(?:scrim|backdrop|overlay)$/.test(first)) return { jobs: ['fill'], strength: 'strong', role: 'scrim', why: 'named as a scrim' };
  // a colourway's version keeps the job: `page-dark` is the page, `surface-light` a surface
  if (w.length > 1 && /^(?:dark|light|dim|night|day|inverse|inverted)$/.test(last)) {
    const base = colourName(w.slice(0, -1).join('-'), all);
    if (base.jobs.length) return { ...base, why: `${base.why} (${last})` };
  }
  // a part's edge: `toolstrip-sep-lip`, `card-border`, `menu-divider`
  if (w.length > 1 && EDGE.test(last) && last !== 'ring') return { jobs: ['edge'], strength: 'moderate', role: 'line', why: `named as an edge (-${last})` };
  // a pair stem: `muted` with `muted-foreground`, `accent` with `on-accent`
  const paired = all.has(`${name}-foreground`) ? `${name}-foreground` : all.has(`on-${name}`) ? `on-${name}` : all.has(`${name}-on`) ? `${name}-on` : undefined;
  if (FILL.test(name)) return { jobs: ['fill'], strength: 'strong', role: /sunken|well/.test(name) ? 'sunken' : /scrim|backdrop|overlay|shade/.test(name) ? 'scrim' : /^(?:bg|background|ground|paper|canvas)$/.test(name) ? 'ground' : 'surface', ...(paired ? { pairOf: paired, stem: true } : {}), why: 'named as a fill' };
  if (TEXT.test(name)) return { jobs: ['text'], strength: 'strong', role: 'fg', why: 'named as words' };
  if (ANY.test(first) || ANY.test(name)) return { jobs: ['any'], strength: 'moderate', role: /destructive|danger|error|warning|warn|caution|success|ok|positive|info|notice|negative|critical/.test(first) ? 'status' : /chart/.test(first) ? 'chart' : 'accent', ...(paired ? { pairOf: paired, stem: true } : {}), why: 'named as a brand or status colour' };
  if (paired) return { jobs: ['fill'], strength: 'strong', role: 'surface', pairOf: paired, stem: true, why: `named with its words (${paired})` };
  if (MODERATE_TEXT.test(name) || (w.length === 2 && MODERATE_TEXT.test(last) && TEXT.test(first))) return { jobs: ['text'], strength: 'moderate', role: /faint|dim|disabled|hint|tertiary/.test(name) ? 'faint' : 'muted', why: `named ${name}, which is words in some themes and a fill in others` };
  if (MODERATE_FILL.test(first)) return { jobs: ['fill'], strength: 'moderate', role: 'surface', why: `named ${name}, usually a fill` };
  return { jobs: [], strength: 'none', why: '' };
}

/** The colour job a CSS property paints, or undefined when it isn't a colour property or takes any colour. */
export function propertyJob(prop) {
  const p = prop.toLowerCase();
  if (p === 'color' || p === '-webkit-text-fill-color' || p === 'caret-color' || p === 'text-decoration-color' || p === 'text-emphasis-color') return 'text';
  // a gradient's stops paint a background (a scrim fading to black over a picture), never words
  if (p === 'background-color' || p === 'background' || /^--tw-gradient-(?:from|via|to)$/.test(p)) return 'fill';
  if (/^border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?-color$/.test(p) || p === 'border-color' || p === 'outline-color' || p === 'column-rule-color' || p === '--tw-ring-color' || p === '--tw-inset-ring-color' || p === '--tw-ring-offset-color') return 'edge';
}

/** The CSS property a Tailwind colour utility's prefix sets. */
export function prefixProperty(prefix) {
  return { bg: 'background-color', text: 'color', border: 'border-color', 'border-t': 'border-top-color', 'border-b': 'border-bottom-color', 'border-l': 'border-left-color', 'border-r': 'border-right-color', 'border-x': 'border-color', 'border-y': 'border-color', divide: 'border-color', outline: 'outline-color', ring: '--tw-ring-color', 'ring-offset': '--tw-ring-offset-color', caret: 'caret-color', decoration: 'text-decoration-color', placeholder: 'color', fill: 'fill', stroke: 'stroke', accent: 'accent-color', shadow: '--tw-shadow-color', from: '--tw-gradient-from', via: '--tw-gradient-via', to: '--tw-gradient-to',
    p: 'padding', px: 'padding-inline', py: 'padding-block', pt: 'padding-top', pr: 'padding-right', pb: 'padding-bottom', pl: 'padding-left', ps: 'padding-inline-start', pe: 'padding-inline-end',
    m: 'margin', mx: 'margin-inline', my: 'margin-block', mt: 'margin-top', mr: 'margin-right', mb: 'margin-bottom', ml: 'margin-left', ms: 'margin-inline-start', me: 'margin-inline-end',
    gap: 'gap', 'gap-x': 'column-gap', 'gap-y': 'row-gap', 'space-x': 'margin-inline-start', 'space-y': 'margin-block-start',
    w: 'width', h: 'height', size: 'width', 'min-w': 'min-width', 'min-h': 'min-height', 'max-w': 'max-width', 'max-h': 'max-height', inset: 'inset', top: 'top', right: 'right', bottom: 'bottom', left: 'left', z: 'z-index' }[prefix];
}

// Spacing: words that name a page measure, not a step between things.
const LAYOUT = /^(?:sidebar|side-?bar|header|footer|nav|navbar|topbar|toolbar|rail|drawer|container|page|content|shell|main|aside|panel-width|max|gutter-max|viewport|hero|column|col)$/;
// Words that name one part of one component: a nudge, a knob, a badge's layer.
export const PART = /^(?:nudge|offset|optical|tweak|knob|thumb|track|arrow|caret|spinner|badge|chip|icon|dot|pin|handle|indicator|notch|tick|marker)$/;
// The names every design system uses for public archetypes: never private from use alone.
export const ARCHETYPE = /^(?:card|button|btn|control|input|field|tag|badge|chip|overlay|modal|dialog|popover|tooltip|menu|toast|sheet|drawer|panel|tile|pill|avatar|surface)$/;
// The page's stacking ladder.
const Z_LADDER = /^(?:base|below|raised|content|sticky|header|nav|navbar|dropdown|popover|overlay|scrim|backdrop|drawer|sheet|modal|dialog|toast|notification|tooltip|top|max|auto|hide|hidden|banner|fixed|float|floating|menu|skip-?link)$/;

/**
 * The layer a spacing or z token's name says: a step on the shared scale, a page measure, or a component's part.
 * @returns {{ layer: 'scale' | 'layout' | 'component' | undefined, part?: string, why: string }}
 */
export function layerName(family, short) {
  const w = words(short), name = w.join('-');
  if (!w.length) return { layer: undefined, why: '' };
  if (family === 'spacing') {
    // a measure: a part of the page by itself (`sidebar`, `content`), or any part's width or height (`tab-width`).
    // A part's padding or gap (`toolbar-x`, `sidebar-gap`) is a space inside it, not a measure of it
    const last = w[w.length - 1];
    if (LAYOUT.test(name) || w.length > 1 && /^(?:width|height|size|w|h|max|min|measure|length)$/.test(last)) return { layer: 'layout', why: `named as a measure (${name})` };
    if (LAYOUT.test(w[0]) && /^(?:x|y|px|py|pt|pb|pl|pr|pad|padding|inset|gap|gutter|space|spacing)$/.test(last)) return { layer: undefined, why: `named as the space inside ${w[0]}` };
    const part = w.slice(1).find(x => PART.test(x));
    if (part) return { layer: 'component', part, why: `named as one part of ${w[0]} (-${part})` };
    return { layer: 'scale', why: '' };
  }
  if (family === 'z') {
    if (Z_LADDER.test(name) || /^\d+$/.test(name) || (w.length === 1 && !PART.test(name))) return { layer: 'scale', why: '' };
    const part = w.find(x => PART.test(x));
    if (part && w.length > 1) return { layer: 'component', part, why: `named as one part of ${w.find(x => !PART.test(x) && x !== 'z') ?? w[0]} (${part})` };
    if (Z_LADDER.test(w[w.length - 1])) return { layer: 'scale', why: '' };
    return { layer: undefined, why: '' };
  }
  return { layer: undefined, why: '' };
}

/** A file's component unit: its name in kebab case, or its folder's for `index` and `styles` files. */
/** A token named for a status (`--color-button-destructive-ink`, `--success-bg`): its white or grey is the words or
 * ground of that status, never the answer for a plain white or grey elsewhere (MetalUI rc.6: #fff → a delete
 * button's words, offered as a one-key Apply). */
export const statusToken = (name) => /(?:^|-)(?:destructive|danger|error|warning|warn|caution|success|positive|negative|critical|info|notice)(?:-|$)/.test(String(name).replace(/^--/, '').toLowerCase());
/** One component's own token, named after it or declared private: never a headline or a scale step for others. */
export const privateToken = (decision) => !!(decision.namedFor || decision.scope);
export function unitOf(file) {
  const parts = file.split(/[\\/]/), base = parts[parts.length - 1] ?? '', dir = parts[parts.length - 2] ?? '';
  const stem = base.replace(/\..*$/, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  return { stem: /^(?:index|styles?|main)$/.test(stem) ? dir.toLowerCase() : stem, dir: dir.toLowerCase() };
}
const SHOWCASE = /(?:^|-)(?:workbench|demos?|docs?|examples?|stories|story|specimens?|playground|page|preview|tests?|spec|sandbox|gallery|showcase)$/;
/** Whether a file belongs to a component unit named `owner`: `card/CardHeader.tsx` and `Card.tsx` belong to `card`. */
export function inUnit(file, owner) {
  const { stem, dir } = unitOf(file);
  // `ToolStrip.tsx` is the toolstrip's, written either way (MetalUI's `--mu-toolstrip-*` group)
  const flat = (s) => s.replace(/-/g, '');
  // a file named after the unit and a part of it is the unit's (`card-header.tsx`); one that shows it off is not
  // (`button-workbench.css`, `card-demo.tsx`, `field.stories.tsx`): a docs page took the button's tokens (MetalUI rc.6)
  const part = stem.startsWith(`${owner}-`) && !SHOWCASE.test(stem.slice(owner.length + 1));
  return stem === owner || part || dir === owner || flat(stem) === flat(owner) || flat(dir) === flat(owner);
}

/**
 * Whether a token may be offered for, or written at, a place. Only what is known not to fit is turned away: a token
 * whose job isn't known stays offered.
 * @param {{ family: string, name: string, job?: { jobs: string[], confidence: string }, scope?: { owner: string }, layer?: string }} decision
 * @param {{ prop: string, file?: string }} place
 */
export function compatible(decision, place) {
  if (decision.scope && place.file && !inUnit(place.file, decision.scope.owner)) return false;
  // one component's own value (`--color-cue-chip-ink`) is never another place's answer
  if (decision.namedFor && place.file && !inUnit(place.file, decision.namedFor) && !decision.sharedWith?.includes(place.file)) return false;
  const prop = place.prop.toLowerCase();
  if (decision.family === 'color') {
    // a keyword (`transparent`, `currentColor`) is not a colour of the theme: never an answer for a painted value
    if (/^(?:transparent|currentcolor|inherit|initial|unset)$/i.test(String(decision.resolved ?? decision.value).trim())) return false;
    // a custom property's value has the job its own name says: `--mu-lip` is an edge, so the page colour is no answer
    // (`--mu-lip-shadow` is the lip's: a shadow or glow word at the end says how it is drawn, not what it is)
    const named = prop.startsWith('--') ? colourName(prop.replace(/^--(?:[a-z]{1,2}-)*(?:color-)?/, '').replace(/-(?:shadow|glow|highlight)$/, '')) : undefined;
    const byName = named?.jobs.length === 1 && named.jobs[0] !== 'any' ? named.jobs[0] : undefined;
    const want = propertyJob(prop) ?? byName;
    // two names against each other: a token used for both words and fills has no job from use (MetalUI's page
    // colour), but its name still says it is a fill, and `--mu-lip` says it is an edge
    const own = !decision.job?.jobs?.length && !propertyJob(prop) && byName ? colourName(decision.name.replace(/^--(?:[a-z]{1,2}-)*(?:color-)?/, '')) : undefined;
    const jobs = decision.job?.jobs ?? (own?.strength === 'strong' ? own.jobs : undefined);
    if (!want || !jobs?.length || jobs.includes('any') || jobs.includes(want)) return true;
    // a divider is often drawn as a 1px fill: an edge colour may paint a background, never words
    if (want === 'fill' && jobs.includes('edge') && decision.role !== 'ring') return true;
    return false;
  }
  if (decision.family === 'spacing') {
    if (/^(?:padding|margin|gap|row-gap|column-gap)/.test(prop) && decision.layer === 'layout') return false;
    if (decision.layer === 'component' && !decision.scope && /^(?:padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left)/.test(prop)) return false;
    // a height or width answers a size, not a position: `--spacing-folder-flap-height` is no answer for `top: 110px`
    // because it is near. The same value is kept (a sticky bar's `top` is the header's height) (MetalUI, 2026-12-11)
    if (!place.exact && /^(?:inset|top|right|bottom|left|translate)/.test(prop) && /-(?:height|width|size|h|w)$/.test(decision.name.toLowerCase())) return false;
    return true;
  }
  if (decision.family === 'z') return !(decision.layer === 'component' && !decision.scope);
  // a wait (how long "Copied" stays, the pause before a scrollbar hides) is a delay, never how long a motion lasts
  if (/(?:^|-)(?:hold|idle|delay|wait|pause|dwell|linger|timeout|stay|ttl|debounce|throttle|copied|shown|visible)(?:-|$)/.test(decision.name.slice(2).toLowerCase())
    && /^(?:transition|animation)(?:-duration)?$|^--.*-d$/.test(prop)) return false;
  // A Tailwind companion (`--text-2xl--line-height`) is part of its step, offered only for its own property
  if (decision.family === 'type' && /^--.+--/.test(decision.name)) return decision.name.endsWith(`--${prop}`);
  return true;
}
