// A small page with a backend of its own (backend.mjs, on another port), for breaking requests on:
//  - the list and the name load when the page opens
//  - Add sends a POST and waits for it; when the POST fails the button is never given back (the bug to find)
//  - Like sends a POST each time it is pressed, with nothing to stop a second press (the other bug)
//  - Refresh asks for the list again
import { useEffect, useState } from 'react';

const API = __API__;

export function Errands() {
  const [errands, setErrands] = useState(null);
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);
  const [likes, setLikes] = useState(0);
  const load = () => fetch(`${API}/api/errands`).then((r) => r.json()).then(setErrands);
  useEffect(() => { load(); fetch(`${API}/api/me`).then((r) => r.json()).then(setMe); }, []);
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
      <p className="me">{me ? `Signed in as ${me.name}` : 'Signing in…'}</p>
      {errands ? <ul>{errands.map((e) => <li key={e.id}>{e.title}</li>)}</ul> : <p>Loading errands…</p>}
      <div className="row">
        <button id="add" disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add “Buy milk”'}</button>
        <button id="refresh" className="quiet" onClick={load}>Refresh</button>
        <button id="like" className="quiet" onClick={like}>Like · {likes}</button>
      </div>
    </main>
  );
}
