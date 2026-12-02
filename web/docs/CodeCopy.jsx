'use client';
// Copy for a code block in the docs (prose.jsx Pre): the hero's CopyCommand, quiet, since a page has many blocks and
// the page's one loud action is elsewhere. States: rest, hover (lifts), focus (ring), pressed (down), copied
// ("Copied", 1.6s), couldn't copy (the block's text is selected and the button says so).
import { useEffect, useRef, useState } from 'react';

export function CodeCopy({ text }) {
  const [state, setState] = useState('rest');
  const button = useRef(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    clearTimeout(timer.current);
    let next = 'copied';
    try { await navigator.clipboard.writeText(text); }
    catch {
      const pre = button.current?.closest('figure')?.querySelector('pre');
      if (pre) { const range = document.createRange(); range.selectNodeContents(pre); getSelection().removeAllRanges(); getSelection().addRange(range); }
      next = 'failed';
    }
    setState(next);
    timer.current = setTimeout(() => setState('rest'), next === 'failed' ? 4000 : 1600);
  }
  return (
    <>
      <button ref={button} type="button" className="s-btn q code-copy" onClick={copy} data-state={state}>
        <span>{state === 'copied' ? 'Copied' : state === 'failed' ? 'Press ⌘C' : 'Copy'}</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Couldn’t copy. The code is selected.' : ''}</span>
    </>
  );
}
