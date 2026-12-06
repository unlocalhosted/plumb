/* ─────────────────────────────────────────────────────────
 * FAULT RANK · React Plumber (docs/research/plumber-fault-ux.md, section 6)
 *
 * Which requests on this page are worth breaking, and how. The card used to list every request and leave the choice
 * to the person; a page that sends forty gives a list nobody reads. This picks up to three, each with the fault that
 * is most likely to show something and one sentence saying why.
 *
 * It only sorts what it is given: the lines overlay/early.js keeps for each request name (`net.endpoints`), the
 * control the person pointed at, what has already been tried on this page, and the controls that have sent nothing
 * yet. Nothing here touches the page, so the same input always gives the same three.
 *
 *   rank({ endpoints, pinned, controls, tested, findings, now }) -> [{ key, endpoint, control, lead, kinds, why, score, tier }]
 *
 * `findings` is where sm's static findings go once the dev server serves them (a double submit, a wait that can
 * stay stuck, two answers that can cross): each is { rule, level, key?, control? }. It is empty today, and the tiers
 * that read it (T2, T5) are written, so they light up when the list is filled.
 * ───────────────────────────────────────────────────────── */

export const KIND_ORDER = ['fail-once', 'slow', 'reverse-order', 'double-trigger'];
const AUTH = /\/(?:me|session|sessions|auth|whoami|user|client-config|config)$|(?:CurrentUser|Viewer|Session|WhoAmI|ClientConfig)/i;
const HEAVY = /delete|remove|destroy|archive|pay|charge|checkout|cancel|send|invite|publish/i;
const PRIMARY = /^[^a-z]*(?:add|save|create|delete|remove|submit|send|post|new|update|pay|invite|publish)\b/i;
// a link takes the person somewhere: what its press sends is the next page's, or a tracker's, never a save to press twice
const isLink = (control) => /^role=link\b/.test(control?.sel ?? '') || control?.el?.localName === 'a';

/** A control's name as a sentence would say it: “Add ‘Buy milk’”, never longer than a short phrase. */
export function said(label) {
  const text = String(label ?? '').replace(/\s+/g, ' ').trim().replace(/[“”"]/g, (q) => (q === '“' ? '‘' : q === '”' ? '’' : '\'')).replace(/(?:…|\.\.\.)$/, '');
  if (!text) return 'this control';
  return `“${text.length > 24 ? `${text.slice(0, 23).trimEnd()}…` : text}”`;
}
/** A request's short name for a headline: the GraphQL operation, else the last word of its path. The full name is one hover away. */
export function shortName(e) {
  if (e.op) return e.op;
  const parts = e.path.split('/').filter((s) => s && s !== ':id' && !/^\d+$/.test(s) && !/^[0-9a-f]{8}-/i.test(s));
  return parts.at(-1) ?? e.path;
}
/** The faults that make sense for a request: pressing twice only where the request changes data. */
export function kindsFor(e, lead) {
  const kinds = e ? (e.mutation ? ['fail-once', 'slow', 'double-trigger'] : ['fail-once', 'slow', 'reverse-order']) : ['fail-once', 'slow', 'double-trigger'];
  return lead ? [lead, ...kinds.filter((k) => k !== lead)] : kinds;
}

const RULES = {
  'sm/double-submit': { error: 100, advice: 68, lead: 'double-trigger', why: (who) => `sm flagged a double submit on ${who}.` },
  'sm/stuck-wait': { error: 98, advice: 68, lead: 'fail-once', why: (who) => `${who} may stay stuck if this fails.` },
  'sm/effect-race': { error: 95, advice: 68, lead: 'reverse-order', why: () => 'Two answers here can land out of order.' },
  'sm/late-answer': { error: 95, advice: 68, lead: 'reverse-order', why: () => 'Two answers here can land out of order.' },
};

/** One request's line as a candidate: its score, the fault to lead with, and why. */
function candidate(e, now) {
  const name = shortName(e);
  // a request no control on screen sent (the page's own, a link's, a control that has gone) is still in the list of
  // every request; as a suggestion it goes under anything with a button to press
  if (!e.control || isLink(e.control) || e.control.shown === false) {
    if (e.mutation) return { score: 30 + (HEAVY.test(e.key) ? 2 : 0), tier: 'T8', lead: 'fail-once', loose: true, why: `${name} changes data. Try failing it.` };
    if (AUTH.test(e.op ?? e.path)) return { score: 15, tier: 'T9', lead: 'fail-once', loose: true, why: `${name} checks who is signed in. Try a 500.` };
    return { score: 25 + (e.lastMs >= 300 ? 3 : 0), tier: 'T8', lead: 'fail-once', loose: true, why: `${name} loads this view. Check what it shows when that fails.` };
  }
  const who = said(e.control.label);
  const pressed = now - e.control.at < 60000;
  if (e.mutation && pressed && e.guarded === false) return { score: 85, tier: 'T3', lead: 'double-trigger', why: `${who} stayed on while it saved. Try pressing it twice.` };
  if (e.mutation && pressed && e.guarded) return { score: 82, tier: 'T3', lead: 'fail-once', why: `${who} turns off while it saves. Check it comes back when the save fails.` };
  if (e.mutation && pressed) return { score: 80, tier: 'T3', lead: 'fail-once', why: `${who} just changed data. Try failing it.` };
  if (!e.mutation && (e.overlapped || e.rapid) && (e.control || !e.onLoad)) return { score: 75, tier: 'T4', lead: 'reverse-order', why: `${name} was asked for twice close together. Swap the order of the answers.` };
  if (e.mutation) return { score: 50 + (HEAVY.test(e.key) || HEAVY.test(e.control?.label ?? '') ? 4 : 0), tier: 'T7', lead: 'fail-once', why: `${who ?? name} changes data. Try failing it.` };
  if (AUTH.test(e.op ?? e.path)) return { score: 15, tier: 'T9', lead: 'fail-once', why: `${name} checks who is signed in. Try a 500.` };
  return { score: 35 + (e.lastMs >= 300 ? 3 : 0), tier: 'T8', lead: 'fail-once', why: `${name} loads this view. Check what it shows when that fails.` };
}

/**
 * @param {{ endpoints: object[], pinned?: { el: Element, sel: string, label: string } | null, controls?: object[], tested?: Map<string, string>, findings?: object[], now?: number, limit?: number }} input
 */
export function rank({ endpoints = [], pinned = null, controls = [], tested = new Map(), findings = [], now = performance.now(), limit = 3 } = {}) {
  const lines = endpoints.filter((e) => !e.noise && !e.telemetry);
  const sameControl = (a, b) => !!a && !!b && (a.el === b.el || a.sel === b.sel);
  const out = [];
  for (const e of lines) {
    const c = candidate(e, now);
    // sm's static findings, when there are any: the stronger of the two readings leads
    for (const f of findings) {
      const rule = RULES[f.rule];
      if (!rule || !(f.key === e.key || sameControl(f.control, e.control))) continue;
      const score = rule[f.level === 'error' ? 'error' : 'advice'];
      if (score > c.score) Object.assign(c, { score, tier: f.level === 'error' ? 'T2' : 'T5', lead: rule.lead === 'double-trigger' && !e.mutation ? 'fail-once' : rule.lead, why: rule.why(e.control ? said(e.control.label) : shortName(e)), finding: f.rule });
    }
    // handled well already on this page: still there, never first again
    if (tested.get(e.key) === 'ok') c.score -= 40;
    out.push({ key: e.key, endpoint: e, control: c.loose ? null : e.control, kinds: kindsFor(e, c.lead).filter((k) => !(c.loose && k === 'double-trigger')), ...c });
  }
  // the control the person pointed at: its own request if it has sent one, else a fault that waits for its press
  if (pinned) {
    const mine = out.filter((s) => sameControl(s.control, pinned)).sort((a, b) => b.score - a.score);
    if (mine.length) return [{ ...mine[0], tier: 'T1' }];
    return [{ key: null, endpoint: null, control: pinned, lead: 'fail-once', kinds: kindsFor(null), score: 200, tier: 'T1', unseen: true, why: `No request seen from ${said(pinned.label)} yet. Arm it, then press it.` }];
  }
  // the page's main actions that have not been pressed yet (New, Add, Create, Save, Delete, Submit, Invite), each
  // armed for its own next press: above anything no control sent, under what a press has already shown
  const mains = controls.filter((c) => !isLink(c) && c.label.length <= 40 && PRIMARY.test(c.label) && !out.some((s) => sameControl(s.control, c)));
  // the page's own (in its content or its header) before the app's (a side bar's "New chat", a top bar's "New
  // workspace"): `chrome` is set by whoever read the page (faults.js). The app's are still above what no control sent
  const own = mains.filter((c, i) => mains.findIndex((m) => sameControl(m, c)) === i);
  [...own.filter((c) => !c.chrome), ...own.filter((c) => c.chrome)].slice(0, limit).forEach((main, i) => out.push({ key: null, endpoint: null, control: main, lead: 'fail-once', kinds: kindsFor(null), score: (main.chrome ? 45 : 60) - i, tier: 'T7', unseen: true,
    why: `No request seen from ${said(main.label)} yet. Arm it, then press it.` }));
  out.sort((a, b) => b.score - a.score || Number(!!b.control?.el?.isConnected) - Number(!!a.control?.el?.isConnected) || (b.endpoint?.lastAt ?? 0) - (a.endpoint?.lastAt ?? 0) || String(a.key).localeCompare(String(b.key)));
  // one mark on one control: its best suggestion, never three stacked on a button
  const picks = out.filter((s, i) => !s.control || out.findIndex((o) => sameControl(o.control, s.control)) === i);
  // every suggestion has its mark: with a control to mark, what no control sent stays in the list of every request,
  // so the count on the bar is the count of marks on the page
  const marked = picks.filter((s) => s.control);
  return (marked.length ? marked : picks).slice(0, limit);
}

/** Every request of the page in the three groups the list shows, each newest first. */
export function grouped(endpoints, filter = '') {
  const want = filter.trim().toLowerCase();
  const lines = endpoints.filter((e) => !e.noise && (!want || e.key.toLowerCase().includes(want) || (e.control?.label ?? '').toLowerCase().includes(want))).sort((a, b) => b.lastAt - a.lastAt);
  return {
    changes: lines.filter((e) => e.mutation),
    twice: lines.filter((e) => !e.mutation && (e.overlapped || e.rapid || e.count > 1)),
    reads: lines.filter((e) => !e.mutation && !(e.overlapped || e.rapid || e.count > 1)),
    skipped: endpoints.filter((e) => e.noise).length,
  };
}
