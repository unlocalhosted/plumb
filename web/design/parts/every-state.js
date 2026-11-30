// The design site's page for every state of a component (docs/briefs/every-state.md). The question the part answers:
// "what can this component look like, and is each of those designed?" sm knows each state and the way into it; the
// overlay plays that way on your own page (a click, a refused clipboard, a held request) so the real component shows
// it. Three ways to put that in a person's hand, differing in kind, each live on the same piece of someone's app:
//   A  the row beside it      point at a component; its states sit beside it as names; drag along them or press ← →
//   B  scroll through it      point at a component and scroll over it; its states flip; a tag above it names the one
//   C  in the name tag        plumber's hover tag for the component carries its state, with ‹ › to step
// Every piece is the overlay's own: tokens, pills, tags and cards (language.js), the toys (toys.js).
import { LANGUAGE_CSS } from '../../../overlay/src/language.js';
import { TOY_DEFS } from '../../../overlay/src/toys.js';

// What sm found in this card, as the overlay would receive it: each component, its states in the order a person meets
// them, the way in (the steps plumber plays) and what plumber thinks of the state, in plain words.
const PARTS = [
  { id: 'copy', name: 'CopyButton', sel: '.copy', states: [
    { id: 'idle', name: 'Copy link', way: 'As it is.' },
    { id: 'copied', name: 'Copied', way: 'Pressed Copy link; the clipboard took it.' },
    { id: 'failed', name: 'Couldn’t copy', way: 'Pressed Copy link; the clipboard refused it.',
      problem: 'When it fails, it looks like it worked: “Couldn’t copy” is the same indigo as “Copied”.' },
  ] },
  { id: 'list', name: 'SharedWith', sel: '.shared', states: [
    { id: 'list', name: 'Three people', way: 'As it is: the request answered.' },
    { id: 'loading', name: 'Loading', way: 'The request to /api/shares is held open.' },
    { id: 'empty', name: 'Nobody yet', way: 'The request answered with an empty list.' },
    { id: 'failed', name: 'Couldn’t load', way: 'The request to /api/shares failed (500).',
      problem: 'When the request fails, the list is simply gone: nothing says it could not load, or what to do.' },
  ] },
];
const partOf = (id) => PARTS.find((p) => p.id === id);

// someone's share card, in its own look
const site = () => `
  <div class="site">
    <h3>Share this report</h3>
    <p class="sub">Anyone with the link can view it.</p>
    <div class="link"><span class="url">acme.app/r/q4-revenue</span><button type="button" class="copy" data-part="copy"></button></div>
    <div class="shared" data-part="list"></div>
  </div>`;

const PEOPLE = [['Maya Chen', 'Can edit', '#c084fc'], ['Tom Okafor', 'Can view', '#38bdf8'], ['Ines Duarte', 'Can view', '#f59e0b']];
// each component drawn in one of its states, as the app itself would draw it
function draw(el, part, state) {
  el.dataset[part] = state;
  if (part === 'copy') {
    const b = el.querySelector('.copy');
    b.textContent = { idle: 'Copy link', copied: 'Copied', failed: 'Couldn’t copy' }[state];
    b.classList.toggle('done', state !== 'idle');   // the app's own slip: one look for both answers
  } else {
    const s = el.querySelector('.shared');
    if (state === 'failed') { s.innerHTML = ''; return; }   // the app's own slip: a failure draws nothing
    s.innerHTML = `<h4>Shared with</h4>${state === 'loading' ? [0, 1, 2].map(() => '<div class="row"><i class="av sk"></i><span class="sk w1"></span><span class="sk w2"></span></div>').join('')
      : state === 'empty' ? '<p class="none">Not shared with anyone yet.</p>'
      : PEOPLE.map(([n, r, c]) => `<div class="row"><i class="av" style="background:${c}">${n[0]}</i><span>${n}</span><em>${r}</em></div>`).join('')}`;
  }
}
const start = (el) => { draw(el, 'copy', 'idle'); draw(el, 'list', 'list'); };

export function mount(host, root, css) {
  const scene = (id, title, note, body) => `<section class="scene" id="${id}"><h2>${title}</h2><p>${note}</p><div class="stage" tabindex="0">${body}</div></section>`;
  root.innerHTML = `<style>${css}${LANGUAGE_CSS}
    :host { display: block; font-family: var(--pl-sans); color: var(--pl-ink); }
    .scene { margin: 0 0 56px; } .scene > h2 { margin: 0 0 4px; } .scene > p { margin: 0 0 16px; max-width: 680px; }
    .stage { position: relative; padding: 40px 26px 96px; border-radius: 22px; background: var(--pl-paper-2); outline: none; min-height: 330px; }
    .stage:focus-visible { box-shadow: 0 0 0 2.5px var(--pl-sky); }

    /* ── someone's app, its own look ── */
    .site { position: relative; width: 400px; max-width: 100%; box-sizing: border-box; margin: 0 auto; padding: 22px 22px 18px; border-radius: 14px; background: #fff; color: #101828; font: 400 15px/1.5 system-ui, -apple-system, sans-serif;
      box-shadow: 0 1px 2px rgb(16 24 40 / .06), 0 10px 30px -16px rgb(16 24 40 / .25); }
    .stage .site h3 { margin: 0; font: 650 18px/1.3 system-ui, sans-serif; color: #101828; }
    .stage .site .sub { margin: 2px 0 14px; font-size: 13.5px; color: #475467; }
    .site .link { display: flex; align-items: center; gap: 8px; padding: 5px 5px 5px 12px; border: 1px solid #d0d5dd; border-radius: 9px; }
    .site .url { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; color: #344054; }
    .site .copy { height: 30px; padding: 0 12px; border: 0; border-radius: 6px; background: #4f46e5; color: #fff; font: 600 13px/1 system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
    .site .copy.done { background: #eef2ff; color: #4338ca; }
    .site .shared { margin-top: 16px; min-height: 0; }
    .stage .site h4 { margin: 0 0 6px; font: 600 12px/1 system-ui, sans-serif; letter-spacing: .04em; text-transform: uppercase; color: #667085; }
    .site .row { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid #f2f4f7; font-size: 14px; }
    .site .row em { margin-left: auto; font-style: normal; font-size: 13px; color: #667085; }
    .site .av { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; color: #fff; font: 600 12px/1 system-ui, sans-serif; font-style: normal; }
    .site .sk { display: block; height: 10px; border-radius: 5px; background: #eaecf0; } .site .av.sk { background: #eaecf0; height: 26px; }
    .site .sk.w1 { width: 120px; } .site .sk.w2 { width: 60px; margin-left: auto; }
    .stage .site .none { margin: 4px 0 0; font-size: 13.5px; color: #667085; }
    /* the component in hand: plumber's soft mark round it */
    .site [data-part].held { outline: 2px solid color-mix(in oklab, var(--pl-pink) 55%, transparent); outline-offset: 4px; border-radius: 8px; }

    /* ── the state names: the toy face; pink is the one you are on; coral only for a state with a problem ── */
    .st { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border: 0; border-radius: 12px; background: transparent; color: var(--pl-ink-2); font: var(--pl-round-w, 600) 13px/1 var(--pl-round); white-space: nowrap; cursor: pointer; transition: background 160ms, color 160ms; }
    .st:hover { color: var(--pl-ink); }
    .st[aria-current="true"] { background: var(--pl-pink-block); color: var(--pl-pink-block-on); }
    .st .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--pl-coral); }
    .st[aria-current="true"] .dot { box-shadow: 0 0 0 1.5px var(--pl-pink-block-on); }
    .line { font: 500 12.5px/17px var(--pl-sans); color: var(--pl-ink-2); }
    .line.wrong { color: var(--pl-coral-ink); }

    /* ── A: the row beside it ── */
    .row-a { position: absolute; display: none; align-items: center; gap: 2px; padding: 4px; border-radius: 16px; touch-action: none; user-select: none; }
    .row-a.on { display: inline-flex; animation: pop 220ms var(--pl-spring-pop); }
    .a-line { position: absolute; left: 50%; bottom: 22px; translate: -50% 0; max-width: 560px; text-align: center; }
    .a-line b { display: block; font: var(--pl-round-w2, 700) 14px/18px var(--pl-round); color: var(--pl-ink); }

    /* ── B: a tag above the component, nothing else ── */
    .tag-b { position: absolute; display: none; padding: 4px 9px; border-radius: 9px; background: var(--pl-ink); color: var(--pl-paper); font: var(--pl-round-w, 600) 12.5px/1 var(--pl-round); white-space: nowrap; pointer-events: none; }
    .tag-b.on { display: block; } .tag-b.wrong { background: var(--pl-coral); color: var(--pl-coral-on); }
    .tag-b small { font: 500 11px/1 var(--pl-sans); opacity: .75; margin-left: 6px; }
    .b-line { position: absolute; left: 50%; bottom: 22px; translate: -50% 0; max-width: 560px; text-align: center; }

    /* ── C: plumber's name tag, carrying the state ── */
    .tag-c { position: absolute; display: none; align-items: center; gap: 2px; height: 26px; padding: 0 3px 0 9px; border-radius: 9px; background: var(--pl-ink); color: var(--pl-paper); font: var(--pl-round-w, 600) 12.5px/1 var(--pl-round); white-space: nowrap; }
    .tag-c.on { display: inline-flex; } .tag-c.wrong .nm { color: var(--pl-coral-soft); }
    .tag-c .who { opacity: .7; margin-right: 6px; }
    .tag-c button { width: 22px; height: 22px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: 700 14px/1 var(--pl-round); cursor: pointer; }
    .tag-c button:hover { background: color-mix(in oklab, var(--pl-paper) 16%, transparent); }
    .c-line { position: absolute; left: 50%; bottom: 22px; translate: -50% 0; max-width: 560px; text-align: center; }

    @keyframes pop { from { scale: .92; opacity: 0; } }
    .pick { margin: 0 0 56px; } .pick li { margin: 0 0 8px; max-width: 680px; font: 500 16px/25px var(--pl-sans); color: var(--pl-ink-2); } .pick b { color: var(--pl-ink); }
    @media (prefers-reduced-motion: reduce) { .row-a.on { animation: none; } .st { transition: none; } }
  </style>${TOY_DEFS}

  ${scene('a', 'A. The row beside it', 'Point at a component and its states sit beside it, by name. Drag along them, press one, or use ← and →: the real component moves into each, the way plumber found in. Esc puts it back. A state with a problem carries a coral dot, and on it the line says what is wrong.',
    `${site()}<div class="row-a pl-card" role="toolbar" aria-label="States"></div><p class="line a-line"></p>`)}

  ${scene('b', 'B. Scroll through it', 'No row. Point at a component and scroll over it: its states flip, one per notch. A tag above it names the one you are on, coral when it has a problem. Move away and it goes back.',
    `${site()}<div class="tag-b"></div><p class="line b-line">Point at the copy button or the list, and scroll.</p>`)}

  ${scene('c', 'C. In the name tag', 'plumber already names what you point at in a small tag. Here the tag also says the state and steps through them with ‹ and ›. Nothing new appears on the page.',
    `${site()}<div class="tag-c"><span class="who"></span><span class="nm"></span><button type="button" data-d="-1" aria-label="Previous state">‹</button><button type="button" data-d="1" aria-label="Next state">›</button></div><p class="line c-line">Point at the copy button or the list.</p>`)}

  <h2>Which one</h2>
  <ul class="pick">
    <li><b>A.</b> It answers the question in full: every state is in view by name before you go to any of them, the ones with a problem are marked before you ask, and the real component is the picture. The row is small, beside the component, never over it, and the same model takes a drag, a press and the arrow keys.</li>
    <li><b>B is not picked.</b> It is the lightest, and it hides the answer: you learn how many states there are and which one is wrong only by scrolling through them all, and scrolling over a page already means scroll. Its tag, sitting above the component, also lands on the app’s own content (here, over the link).</li>
    <li><b>C is not picked alone.</b> It adds nothing to the page, and it shows one state at a time, so a problem in the third state is found only by stepping there. From C, A takes its words: the component’s name goes with its states.</li>
  </ul>`;

  const parts = (sc) => [...sc.querySelectorAll('[data-part]')];
  const placeAbove = (stage, el, box) => { const S = stage.getBoundingClientRect(), b = el.getBoundingClientRect(); box.style.left = `${b.left - S.left}px`; box.style.top = `${b.top - S.top - box.offsetHeight - 8}px`; };
  const say = (lineEl, s) => { lineEl.classList.toggle('wrong', !!s.problem); lineEl.innerHTML = s.problem ? `<b>${s.name}</b>${s.problem}` : `<b>${s.name}</b>${s.way}`; };

  // ── A: the row beside it ──
  {
    const A = root.querySelector('#a'), stage = A.querySelector('.stage'), aSite = A.querySelector('.site'), row = A.querySelector('.row-a'), line = A.querySelector('.a-line');
    start(aSite);
    let part = null, at = 0;
    // beside it, outside the app's own card, level with the component: never over it, nor over any other part of the
    // app. Where the side has no room, under the card. Placed again after each state: the component changes size
    const place = () => {
      const el = aSite.querySelector(`[data-part="${part}"]`);
      const S = stage.getBoundingClientRect(), b = el.getBoundingClientRect(), c = aSite.getBoundingClientRect();
      const right = c.right - S.left + 14;
      if (right + row.offsetWidth <= S.width - 8) { row.style.left = `${right}px`; row.style.top = `${b.top - S.top + Math.max(b.height, 2) / 2 - row.offsetHeight / 2}px`; }
      else { row.style.left = `${Math.max(8, c.left - S.left)}px`; row.style.top = `${c.bottom - S.top + 10}px`; }
    };
    const go = (i) => {
      const p = partOf(part); at = Math.max(0, Math.min(p.states.length - 1, i));
      const s = p.states[at];
      draw(aSite, p.id, s.id);
      [...row.children].forEach((b, k) => b.setAttribute('aria-current', String(k === at)));
      say(line, s);
      place();
    };
    const open = (el) => {
      if (part === el.dataset.part) return;
      parts(aSite).forEach((x) => x.classList.toggle('held', x === el));
      part = el.dataset.part; const p = partOf(part);
      row.innerHTML = p.states.map((s, k) => `<button type="button" class="st" data-i="${k}">${s.name}${s.problem ? '<i class="dot" aria-hidden="true"></i>' : ''}</button>`).join('');
      row.classList.add('on');
      const now = p.states.findIndex((s) => s.id === aSite.dataset[part]);
      go(now < 0 ? 0 : now);
      // the arrows work as soon as you point: the keys come to the row without a click
      stage.focus({ preventScroll: true });
    };
    const close = () => { part = null; row.classList.remove('on'); parts(aSite).forEach((x) => x.classList.remove('held')); start(aSite); line.textContent = ''; };
    parts(aSite).forEach((el) => el.addEventListener('pointerenter', () => open(el)));
    row.addEventListener('click', (e) => { const b = e.target.closest('.st'); if (b) go(Number(b.dataset.i)); });
    // a drag along the row passes through the states, the component following
    row.addEventListener('pointerdown', (e) => { row.setPointerCapture(e.pointerId); row.dataset.drag = '1'; });
    row.addEventListener('pointermove', (e) => { if (!row.dataset.drag) return; const b = [...row.children].find((x) => { const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right; }); if (b && Number(b.dataset.i) !== at) go(Number(b.dataset.i)); });
    row.addEventListener('pointerup', () => { delete row.dataset.drag; }); row.addEventListener('pointercancel', () => { delete row.dataset.drag; });
    stage.addEventListener('keydown', (e) => {
      if (!part && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { open(parts(aSite)[0]); e.preventDefault(); return; }
      if (e.key === 'ArrowRight') { go(at + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(at - 1); e.preventDefault(); }
      if (e.key === 'Escape') close();
    });
    stage.addEventListener('pointerleave', close);
  }

  // ── B: scroll through it ──
  {
    const B = root.querySelector('#b'), stage = B.querySelector('.stage'), bSite = B.querySelector('.site'), tag = B.querySelector('.tag-b'), line = B.querySelector('.b-line');
    start(bSite);
    const idx = { copy: 0, list: 0 };
    parts(bSite).forEach((el) => {
      const p = partOf(el.dataset.part);
      const show = () => { const s = p.states[idx[p.id]]; draw(bSite, p.id, s.id); tag.className = `tag-b on${s.problem ? ' wrong' : ''}`; tag.innerHTML = `${s.name}<small>${idx[p.id] + 1} of ${p.states.length}</small>`; placeAbove(stage, el, tag); line.classList.toggle('wrong', !!s.problem); line.textContent = s.problem ?? s.way; };
      el.addEventListener('pointerenter', show);
      el.addEventListener('wheel', (e) => { e.preventDefault(); idx[p.id] = (idx[p.id] + (e.deltaY > 0 ? 1 : -1) + p.states.length) % p.states.length; show(); }, { passive: false });
      el.addEventListener('pointerleave', () => { idx[p.id] = 0; draw(bSite, p.id, p.states[0].id); tag.className = 'tag-b'; line.classList.remove('wrong'); line.textContent = 'Point at the copy button or the list, and scroll.'; });
    });
  }

  // ── C: in the name tag ──
  {
    const C = root.querySelector('#c'), stage = C.querySelector('.stage'), cSite = C.querySelector('.site'), tag = C.querySelector('.tag-c'), line = C.querySelector('.c-line');
    start(cSite);
    let part = null, at = 0, hideTimer = 0;
    const show = () => { const p = partOf(part), s = p.states[at]; draw(cSite, p.id, s.id); tag.classList.toggle('wrong', !!s.problem); tag.querySelector('.who').textContent = p.name; tag.querySelector('.nm').textContent = s.name; line.classList.toggle('wrong', !!s.problem); line.textContent = s.problem ?? s.way; };
    parts(cSite).forEach((el) => el.addEventListener('pointerenter', () => {
      clearTimeout(hideTimer);
      if (part !== el.dataset.part) { if (part) start(cSite); part = el.dataset.part; at = 0; }
      tag.classList.add('on'); show(); placeAbove(stage, el, tag);
    }));
    tag.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    tag.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !part) return; const p = partOf(part); at = (at + Number(b.dataset.d) + p.states.length) % p.states.length; show(); });
    stage.addEventListener('pointerleave', () => { hideTimer = setTimeout(() => { tag.classList.remove('on'); if (part) start(cSite); part = null; line.classList.remove('wrong'); line.textContent = 'Point at the copy button or the list.'; }, 250); });
  }
}
