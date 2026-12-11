'use client';
// The changelog's one question: what changed, and does it matter to me? So the page leads with the newest release,
// every change one line you can scan by its name and kind, and three ways to narrow it down: by kind, by words,
// by release. A change opens in place; its address can be shared and opens it again.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NPM_URL } from '../project.js';

const PACKAGE = '@unlocalhosted/react-plumber';
const when = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const anchor = (version) => `v${version.replaceAll('.', '-')}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// the changelog's own markdown inside a line: **bold**, `code` and [words](link); found words are marked
function Inline({ text, find }) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) parts.push(<strong key={m.index}><Marked text={t.slice(2, -2)} find={find} /></strong>);
    else if (t.startsWith('`')) parts.push(<code key={m.index}><Marked text={t.slice(1, -1)} find={find} /></code>);
    else { const [, words, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/); parts.push(<a key={m.index} href={href}><Marked text={words} find={find} /></a>); }
    last = m.index + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((p, i) => (typeof p === 'string' ? <Marked key={`t${i}`} text={p} find={find} /> : p));
}
function Marked({ text, find }) {
  if (!find) return text;
  const at = [];
  const low = text.toLowerCase(), q = find.toLowerCase();
  for (let i = low.indexOf(q); i !== -1; i = low.indexOf(q, i + q.length)) at.push(i);
  if (!at.length) return text;
  const out = [];
  let last = 0;
  for (const i of at) { out.push(text.slice(last, i), <mark key={i}>{text.slice(i, i + q.length)}</mark>); last = i + q.length; }
  out.push(text.slice(last));
  return out;
}

// a number that counts up to itself once, when the page opens (numbers roll, they don't swap)
function Count({ to, format }) {
  const [n, setN] = useState(to);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf, start;
    const step = (t) => { start ??= t; const k = Math.min(1, (t - start) / 900); setN(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step); };
    // the browser stops drawing frames when the tab or pane is out of sight, which left 116 of 121 on screen: the true
    // number is put back once the roll's time is up, whatever happened to the frames
    setN(0); raf = requestAnimationFrame(step);
    const done = setTimeout(() => { cancelAnimationFrame(raf); setN(to); }, 1000);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [to]);
  return <span className="n">{format ? n.toLocaleString('en-GB') : n}</span>;
}

function Copy({ text, label }) {
  const [done, setDone] = useState(false);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { return; }
    setDone(true); clearTimeout(timer.current); timer.current = setTimeout(() => setDone(false), 1600);
  };
  return (
    <button type="button" className="s-btn get" onClick={copy} data-done={done} aria-label={done ? 'Copied' : label}>
      <span><code>{text}</code><b className="say" aria-live="polite">{done ? 'Copied' : 'Copy'}</b></span>
    </button>
  );
}

function Change({ item, kind, toy, open, onToggle, find, version }) {
  const href = `#${anchor(version)}/${item.id}`;
  const [linked, setLinked] = useState(false);
  const share = async (e) => {
    e.preventDefault();
    history.replaceState(null, '', href);
    try { await navigator.clipboard.writeText(location.href); setLinked(true); setTimeout(() => setLinked(false), 1400); } catch {}
  };
  return (
    <li className="change" data-open={open} data-kind={kind.id} id={`${anchor(version)}/${item.id}`}>
      <button type="button" className="head" aria-expanded={open} onClick={onToggle}>
        <span className="plate" data-hue={kind.hue} title={kind.label}>{toy}</span>
        <span className="name"><Inline text={item.name} find={find} /></span>
        <span className="kind" data-hue={kind.hue}>{kind.label}</span>
        <i className="chev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 10l4 4 4-4" /></svg></i>
      </button>
      <div className="more" aria-hidden={!open}>
        <div className="in">
          <p><Inline text={item.text} find={find} /></p>
          <a className="link" href={href} onClick={share} tabIndex={open ? 0 : -1}>{linked ? 'Link copied' : 'Copy link'}</a>
        </div>
      </div>
    </li>
  );
}

export function Changelog({ releases, kinds, toys, diffs = {} }) {
  const byId = useMemo(() => Object.fromEntries(kinds.map((k) => [k.id, k])), [kinds]);
  const [find, setFind] = useState('');
  const [only, setOnly] = useState(() => new Set());
  // what is open: nothing at first, so every release reads as a list of names; then what a person opens or a link names
  const [open, setOpen] = useState(() => new Set());
  const [here, setHere] = useState(releases[0].version);
  const search = useRef(null);
  const q = find.trim();

  const shown = useMemo(() => releases.map((r) => ({
    ...r,
    items: r.items.filter((i) => (!only.size || only.has(i.kind)) && (!q || `${i.name} ${i.text}`.toLowerCase().includes(q.toLowerCase()))),
  })), [releases, only, q]);
  const total = shown.reduce((n, r) => n + r.items.length, 0);
  const counts = useMemo(() => {
    const c = Object.fromEntries(kinds.map((k) => [k.id, 0]));
    for (const r of releases) for (const i of r.items) if (!q || `${i.name} ${i.text}`.toLowerCase().includes(q.toLowerCase())) c[i.kind]++;
    return c;
  }, [releases, kinds, q]);
  const all = releases.reduce((n, r) => n + r.items.length, 0);
  const first = releases.at(-1);
  const span = Math.round((Date.parse(releases[0].date) - Date.parse(first.date)) / 86400000);
  const written = releases.reduce((n, r) => n + (diffs[r.version]?.added ?? 0), 0);

  const key = (r, i) => `${r.version}/${i.id}`;
  const toggle = (k) => setOpen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const narrowed = only.size > 0 || q.length > 0;
  const visibleKeys = shown.flatMap((r) => r.items.map((i) => key(r, i)));
  const allOpen = visibleKeys.length > 0 && visibleKeys.every((k) => open.has(k));
  const setAll = () => setOpen((s) => { const n = new Set(s); for (const k of visibleKeys) allOpen ? n.delete(k) : n.add(k); return n; });

  // a link to a release or a change opens it and brings it into view
  const follow = useCallback(() => {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (!hash) return;
    const [v, id] = hash.split('/');
    const r = releases.find((x) => anchor(x.version) === v);
    if (!r) return;
    if (id) setOpen((s) => new Set(s).add(`${r.version}/${id}`));
    requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: id ? 'center' : 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }, [releases]);
  useEffect(() => { follow(); addEventListener('hashchange', follow); return () => removeEventListener('hashchange', follow); }, [follow]);

  // `/` finds, Esc lets go of what was typed
  useEffect(() => {
    const key = (e) => {
      if (e.key === '/' && !/input|textarea/i.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); search.current?.focus(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // the release in view is the current one on the rail
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) setHere(top.target.dataset.version);
    }, { rootMargin: '-140px 0px -55% 0px' });
    for (const el of document.querySelectorAll('.release')) seen.observe(el);
    return () => seen.disconnect();
  }, [shown]);

  const go = (version) => (e) => {
    e.preventDefault();
    history.replaceState(null, '', `#${anchor(version)}`);
    document.getElementById(anchor(version))?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return (
    <>
      <dl className="tally">
        <div><dt>releases</dt><dd><Count to={releases.length} /></dd></div>
        <div><dt>changes</dt><dd><Count to={all} /></dd></div>
        <div><dt>days since 0.1.0</dt><dd><Count to={span} /></dd></div>
        {written ? <div><dt>lines written</dt><dd><Count to={written} format /></dd></div> : null}
      </dl>

      <Sizes releases={releases} diffs={diffs} here={here} go={go} />

      <div className="tools" role="search">
        <label className="find">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>
          <input ref={search} type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setFind(''); e.currentTarget.blur(); } }}
            placeholder="Find a change" aria-label="Find a change" />
          {find ? <button type="button" className="clear" onClick={() => { setFind(''); search.current?.focus(); }} aria-label="Clear">×</button> : <kbd aria-hidden="true">/</kbd>}
        </label>
        <div className="kinds" role="group" aria-label="Show only">
          {kinds.map((k) => (
            <button key={k.id} type="button" className="chip" data-hue={k.hue} aria-pressed={only.has(k.id)} title={k.says} disabled={!counts[k.id] && !only.has(k.id)}
              onClick={() => setOnly((s) => { const n = new Set(s); n.has(k.id) ? n.delete(k.id) : n.add(k.id); return n; })}>
              <i className="dot" />{k.label}<span className="c">{counts[k.id]}</span>
            </button>
          ))}
        </div>
        <button type="button" className="s-btn bare all" onClick={setAll} disabled={!visibleKeys.length}><span>{allOpen ? 'Close all' : 'Open all'}</span></button>
      </div>
      <p className="found" aria-live="polite">{narrowed ? (total ? `${plural(total, 'change')} found` : '') : ''}</p>

      <div className="log-body">
        <nav className="rail" aria-label="Releases">
          <ol>
            {shown.map((r) => (
              <li key={r.version} data-here={here === r.version} data-empty={!r.items.length}>
                <a href={`#${anchor(r.version)}`} onClick={go(r.version)} aria-current={here === r.version ? 'true' : undefined}>
                  <b>{r.version}</b><small>{when(r.date)}</small>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="releases">
          {total === 0 ? (
            <div className="none">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg>
              <p>No change says “{q}”{only.size ? ' in the kinds you picked' : ''}.</p>
              <button type="button" className="s-btn bare" onClick={() => { setFind(''); setOnly(new Set()); }}><span>Show every change</span></button>
            </div>
          ) : shown.map((r, ri) => r.items.length ? (
            <section key={r.version} className="release" id={anchor(r.version)} data-version={r.version}>
              <header>
                <h2><a href={`#${anchor(r.version)}`} onClick={go(r.version)}>{r.version}</a></h2>
                {ri === 0 && !narrowed ? <span className="latest">Latest</span> : null}
                <p className="meta">{when(r.date)} · {plural(r.items.length, 'change')}{r.after ? ` · ${plural(r.after, 'day')} after ${releases[ri + 1]?.version}` : ''}</p>
              </header>
              {diffs[r.version] && !narrowed ? <DiffLine diff={diffs[r.version]} /> : null}
              {r.intro && !narrowed ? <p className="intro"><Inline text={r.intro} /></p> : null}
              {ri === 0 && !narrowed ? (
                <div className="install">
                  <Copy text={`npm i -D ${PACKAGE}@${r.version}`} label={`Copy the install command for ${r.version}`} />
                  <a className="npm" href={`${NPM_URL}/v/${r.version}`}>On npm</a>
                </div>
              ) : null}
              <KindsBar items={r.items} byId={byId} />
              {groups(r.items).map(([group, items]) => (
                <div key={group ?? 'main'}>
                  {group ? <h3>{group}</h3> : null}
                  <ul className="changes">
                    {items.map((i) => <Change key={i.id} item={i} kind={byId[i.kind]} toy={toys[i.kind]} open={open.has(key(r, i))} onToggle={() => toggle(key(r, i))} find={q} version={r.version} />)}
                  </ul>
                </div>
              ))}
            </section>
          ) : null)}
        </div>
      </div>
    </>
  );
}

// what a release is made of, as one bar: each kind's share, in its hue
function KindsBar({ items, byId }) {
  const c = {};
  for (const i of items) c[i.kind] = (c[i.kind] ?? 0) + 1;
  const parts = Object.entries(c).sort((a, b) => b[1] - a[1]);
  return (
    <div className="mix" role="img" aria-label={parts.map(([k, n]) => `${n} ${byId[k].label.toLowerCase()}`).join(', ')}>
      {parts.map(([k, n]) => <i key={k} data-hue={byId[k].hue} style={{ flexGrow: n }} data-say={`${n} ${byId[k].label.toLowerCase()}`} />)}
    </div>
  );
}

function groups(items) {
  const out = [];
  for (const i of items) {
    const last = out.at(-1);
    if (last && last[0] === i.group) last[1].push(i); else out.push([i.group, [i]]);
  }
  return out;
}

// ---- how much each release changed (diffs.json, measured from git between release tags) ----

const AREAS = [
  { id: 'engine', label: 'Engine', says: 'The checks, the CLI and the dev-server plugin (src/)' },
  { id: 'overlay', label: 'Overlay', says: 'What draws on your page (overlay/)' },
  { id: 'tests', label: 'Tests', says: 'Tests, test apps and benchmarks' },
  { id: 'docs', label: 'Docs', says: 'This site, the docs and the journey' },
];
const num = (n) => n.toLocaleString('en-GB');
const sizeOf = (d, on) => {
  let added = 0, removed = 0, files = 0;
  for (const [k, x] of Object.entries(d.areas)) if (on.has(k)) { added += x.added; removed += x.removed; files += x.files ?? 0; }
  return { added, removed, files };
};
const areaWords = (d) => AREAS.filter((a) => d.areas[a.id]).map((a) => `${a.label.toLowerCase()} +${num(d.areas[a.id].added)} −${num(d.areas[a.id].removed)}`).join(' · ');

// Every release side by side, by how many lines it added (up) and took away (down). A bar's height grows with the
// square root of its lines, so a patch release still shows beside a first release of sixty thousand; the numbers
// on hover are the real ones. Pink is the release you're reading; a bar takes you to its release.
function Sizes({ releases, diffs, here, go }) {
  const [on, setOn] = useState(() => new Set(AREAS.map((a) => a.id)));
  const [point, setPoint] = useState(null);
  const row = useRef(null);
  const list = useMemo(() => [...releases].reverse().filter((r) => diffs[r.version]), [releases, diffs]);
  const sizes = list.map((r) => sizeOf(diffs[r.version], on));
  const top = Math.max(1, ...sizes.map((s) => s.added)), bottom = Math.max(1, ...sizes.map((s) => s.removed));
  const UP = 150, k = UP / Math.sqrt(top), DOWN = Math.max(24, Math.sqrt(bottom) * k);
  if (!list.length) return null;
  const shown = point ?? list.findIndex((r) => r.version === here);
  const say = shown >= 0 ? list[shown] : null, d = say && diffs[say.version], s = say && sizes[shown];
  const move = (e, i) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null;
    if (to === null || to < 0 || to >= list.length) return;
    e.preventDefault();
    row.current?.querySelectorAll('button.col')[to]?.focus();
  };
  return (
    <section className="sizes" aria-label="How much each release changed">
      <div className="sizes-head">
        <h2>How much each release changed</h2>
        <div className="areas" role="group" aria-label="Count lines in">
          {AREAS.map((a) => (
            <button key={a.id} type="button" className="chip" aria-pressed={on.has(a.id)} title={a.says}
              onClick={() => setOn((x) => { const n = new Set(x); if (n.has(a.id) && n.size === 1) return n; n.has(a.id) ? n.delete(a.id) : n.add(a.id); return n; })}>
              <i className="tick" aria-hidden="true" />{a.label}
            </button>
          ))}
        </div>
      </div>
      <p className="readout" aria-live="polite">
        {say ? (<>
          <b>{say.version}</b>
          <span className="plus">+{num(s.added)}</span><span className="minus">−{num(s.removed)}</span>
          <span>lines · {plural(s.files, 'file')} · {plural(d.commits, 'commit')}</span>
          {d.data.added + d.data.removed > 20000 ? <span className="aside">and {num(d.data.added + d.data.removed)} lines of data not counted</span> : null}
        </>) : <span>Point at a release</span>}
      </p>
      <div className="chart" ref={row} style={{ '--up': `${UP}px`, '--down': `${DOWN}px` }} onMouseLeave={() => setPoint(null)}>
        {list.map((r, i) => {
          const z = sizes[i];
          return (
            <button key={r.version} type="button" className="col" data-here={here === r.version} data-pointed={shown === i}
              style={{ '--i': i, '--a': `${Math.max(z.added ? 3 : 0, Math.sqrt(z.added) * k)}px`, '--r': `${Math.max(z.removed ? 2 : 0, Math.sqrt(z.removed) * k)}px` }}
              aria-label={`${r.version}: ${num(z.added)} lines added, ${num(z.removed)} taken away, ${plural(z.files, 'file')}, ${plural(diffs[r.version].commits, 'commit')}`}
              onMouseEnter={() => setPoint(i)} onFocus={() => setPoint(i)} onBlur={() => setPoint(null)} onKeyDown={(e) => move(e, i)} onClick={go(r.version)}>
              <span className="up"><i /></span>
              <span className="down"><i /></span>
              <small>{r.version}</small>
            </button>
          );
        })}
      </div>
      <p className="key"><span><i className="k-up" />added</span><span><i className="k-down" />taken away</span><span>Heights grow with the square root of lines, so the small releases still show.</span></p>
    </section>
  );
}

// a release's size, under its date: lines added and taken away, files, commits, and where the lines went on hover
function DiffLine({ diff }) {
  const total = diff.added + diff.removed || 1;
  return (
    <div className="diff" title={areaWords(diff)}>
      <span className="plus">+{num(diff.added)}</span>
      <span className="minus">−{num(diff.removed)}</span>
      <span className="blocks" aria-hidden="true">{[0, 1, 2, 3, 4].map((b) => <i key={b} data-on={b < Math.round((diff.added / total) * 5) ? 'add' : 'remove'} />)}</span>
      <span className="rest">{plural(diff.files, 'file')} · {plural(diff.commits, 'commit')}</span>
    </div>
  );
}
