// A second page of the fixture, built the way a larger app is (what a second real-app run met, journey 249):
//  - Save note tries again by itself: up to three times, 3.5 s apart, with the button off while it waits. When all three
//    fail it says so in a toast that goes away again, and never gives the button back (the bug to find)
//  - the buttons are drawn by a component of the page's own with no tag of its own in this file (`Press`, made with
//    createElement), so the stamp a probe is placed by is on the row around them
//  - More opens a menu drawn with divs; its Delete note row is no button to the browser. A press outside the menu
//    closes it and drops the selected note, as a click-outside on the document does
//  - Details opens a side panel that Esc closes: Esc is the page's own key here
//  - the title saves by itself a moment after the typing stops
//  - every visit and every press of the All notes link reports to a tracker (`POST /api/track`)
// and what a third real-app run met (journey 250):
//  - Save note sits in a measuring wrapper from another file (`Measure`), which only holds it: the place a probe is
//    given is still this file's, where the button is used
//  - a side bar drawn with a plain div holds the app's own New chat, before the page's buttons in the document
//  - the menu's Archive note row fails without a word: the menu closes and nothing says the archive failed
//  - the page's setup (`GET /api/setup`) is asked for once and kept in local storage: loading the page again does
//    not ask for it
// and what a fourth real-app run met (journey 251):
//  - the menu's Pin note row tries again by itself 4 s after a failure, with nothing on the page busy or said while
//    it waits (a retry inside the app's client, as Apollo's on Twenty): the menu has closed and that is all
//  - with `?late` in the address the page's own buttons are drawn late, after a `notes:late` event (a page still
//    loading when Alt+R is pressed draws its main button after its first requests)
import { createElement, useEffect, useRef, useState } from 'react';
import { Measure } from './Measure.jsx';

const API = __API__;
const send = (method, path, body) => fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// a button of the page's own: nothing in this file writes the tag
const Press = ({ children, ...rest }) => createElement('button', { type: 'button', ...rest }, children);

export function Notes() {
  const [notes, setNotes] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(null);
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState(false);
  const [title, setTitle] = useState('');
  const timer = useRef(null);
  const [top, setTop] = useState(() => !new URLSearchParams(location.search).has('late'));
  useEffect(() => { const draw = () => setTop(true); window.addEventListener('notes:late', draw); return () => window.removeEventListener('notes:late', draw); }, []);
  const load = () => send('GET', '/api/notes').then((r) => r.json()).then(setNotes);
  const track = (what) => send('POST', '/api/track', { what }).catch(() => {});
  // the setup is kept: asked for once, never again while the browser remembers it
  const setup = async () => { if (localStorage.getItem('notes:setup')) return; const r = await send('GET', '/api/setup'); localStorage.setItem('notes:setup', await r.text()); };
  useEffect(() => { setup().then(load); track('visit'); }, []);
  // a press outside the menu and the list closes the menu and drops the selection
  useEffect(() => {
    const outside = (e) => { if (!e.target.closest?.('.menu, #more, li')) { setMenu(false); setPicked(null); } };
    document.addEventListener('mousedown', outside, true);
    return () => document.removeEventListener('mousedown', outside, true);
  }, []);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') setPanel(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const save = async () => {
    setSaving(true); setError(null);
    for (let tries = 0; tries < 3; tries++) {
      if (tries) await wait(3500);
      const r = await send('POST', '/api/notes', { title: 'A new note' }).catch(() => null);
      if (r?.ok) { await load(); setSaving(false); return; }
    }
    // it says so, and the toast goes away again; the button is never given back
    setToast('Couldn’t save the note. Try again later.');
    setTimeout(() => setToast(null), 2500);
  };
  const remove = async () => {
    setMenu(false); setError(null);
    const r = await send('DELETE', `/api/notes/${picked ?? notes[0].id}`).catch(() => null);
    if (r?.ok) { setPicked(null); await load(); } else setError('Couldn’t delete the note.');
  };
  // it fails without a word: the menu has closed, and that is all
  const archive = async () => { setMenu(false); await send('POST', `/api/notes/${picked ?? notes[0].id}/archive`).catch(() => null); };
  // a second try by the client, seconds later: nothing is busy and nothing is said in between
  const pin = async () => {
    setMenu(false);
    for (let tries = 0; tries < 2; tries++) {
      if (tries) await wait(4000);
      const r = await send('POST', `/api/notes/${picked ?? notes[0].id}/pin`).catch(() => null);
      if (r?.ok) return;
    }
  };
  const rename = (value) => {
    setTitle(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await send('PATCH', `/api/notes/${notes[0].id}`, { title: value }).catch(() => null);
      if (r?.ok) await load(); else setError('Couldn’t rename the note.');
    }, 800);
  };
  return (
    <>
    <div className="side"><Press id="chat" className="quiet">New chat</Press></div>
    <main className="notes">
      <nav><a href="#all" onClick={() => track('all')}>All notes</a></nav>
      {top ? <div className="top">
        <Measure><Press id="save" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save note'}</Press></Measure>
        <Press id="more" className="quiet" onClick={() => setMenu((on) => !on)}>More</Press>
        <Press id="details" className="quiet" onClick={() => setPanel(true)}>Details</Press>
      </div> : null}
      <h1>Notes</h1>
      <p className="me">{notes ? `${notes.length} notes` : 'Loading notes…'}</p>
      <input id="title" aria-label="Title of the first note" value={title} placeholder="Rename the first note" onChange={(e) => rename(e.target.value)} />
      {notes ? <ul>{notes.map((n) => <li key={n.id} data-picked={picked === n.id || undefined} onClick={() => setPicked(n.id)}>{n.title}</li>)}</ul> : null}
      {menu ? <div className="menu"><div className="item" onClick={remove}>Delete note</div><div className="item" onClick={archive}>Archive note</div><div className="item" onClick={pin}>Pin note</div></div> : null}
      {panel ? <aside className="panel">Details of the note. Esc closes this.</aside> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      {toast ? <div className="notice">{toast}</div> : null}
    </main>
    </>
  );
}
