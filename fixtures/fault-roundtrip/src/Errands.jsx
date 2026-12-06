// A small page with a backend of its own (backend.mjs, on another port), for breaking requests on:
//  - the list and the name load when the page opens
//  - Add sends a POST and waits for it; when the POST fails the button is never given back (the bug to find)
//  - Like sends a POST each time it is pressed, with nothing to stop a second press (the other bug)
//  - Refresh asks for the list again, and tries once more when that fails (an app that handles a failure by itself)
//  - the count and Star go through GraphQL, one address for two operations: `ListStats` (a query, when the page opens
//    and after a star) and `StarList` (a mutation, which says so on the page when it fails: handled well)
import { useEffect, useState } from 'react';

const API = __API__;

export function Errands() {
  const [errands, setErrands] = useState(null);
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);
  const [likes, setLikes] = useState(0);
  const [stats, setStats] = useState(null);
  const [starred, setStarred] = useState(false);
  const [error, setError] = useState(null);
  const load = async () => {
    for (let tries = 0; tries < 2; tries++) { const r = await fetch(`${API}/api/errands`); if (r.ok) { setErrands(await r.json()); return; } }
    setError('The list could not be loaded.');
  };
  const gql = (operationName, query, variables = {}) => fetch(`${API}/graphql`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operationName, query, variables }) })
    .then(async (r) => { const answer = await r.json().catch(() => null); if (!r.ok || answer?.errors) throw new Error('GraphQL failed'); return answer.data; });
  const loadStats = () => gql('ListStats', 'query ListStats { stats { open } }').then((d) => setStats(d.stats), () => {});
  useEffect(() => { load(); loadStats(); fetch(`${API}/api/me`).then((r) => r.json()).then(setMe); }, []);
  const star = async () => {
    setError(null);
    try { const d = await gql('StarList', 'mutation StarList($list: ID!, $starred: Boolean!) { starList(list: $list, starred: $starred) { starred } }', { list: 'errands', starred: !starred }); setStarred(d.starList.starred); loadStats(); }
    catch { setError('Couldn’t star this list. Try again.'); }
  };
  const add = async () => {
    setBusy(true);
    const r = await fetch(`${API}/api/errands`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Buy milk' }) });
    if (!r.ok) throw new Error('The errand was not saved.');
    const errand = await r.json();
    setErrands((list) => [...list, errand]);
    setBusy(false);
  };
  const like = async () => {
    const r = await fetch(`${API}/api/likes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list: 'errands' }) });
    setLikes((await r.json()).likes);
  };
  return (
    <main>
      <h1>Errands</h1>
      <p className="me">{me ? `Signed in as ${me.name}` : 'Signing in…'}{stats ? ` · ${stats.open} open` : ''}</p>
      {errands ? <ul>{errands.map((e) => <li key={e.id}>{e.title}</li>)}</ul> : <p>Loading errands…</p>}
      <div className="row">
        <button id="add" disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add “Buy milk”'}</button>
        <button id="refresh" className="quiet" onClick={load}>Refresh</button>
        <button id="like" className="quiet" onClick={like}>Like · {likes}</button>
        <button id="star" className="quiet" aria-pressed={starred} onClick={star}>{starred ? 'Starred' : 'Star'}</button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </main>
  );
}
