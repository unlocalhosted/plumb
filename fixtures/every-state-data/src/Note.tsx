import { useRef } from 'react';

// Sends when pressed and says nothing: no sign it is working, no word when it fails, and it can be pressed again.
export function Note() {
  const text = useRef<HTMLTextAreaElement>(null);
  const post = () => { void fetch('/api/notes', { method: 'POST', body: text.current?.value ?? '' }).catch(() => {}); };
  return (
    <section className="note">
      <h2>Ask about sizing</h2>
      <textarea ref={text} defaultValue="Does it fit a 19 mm lug?" />
      <button type="button" onClick={post}>Post</button>
    </section>
  );
}
