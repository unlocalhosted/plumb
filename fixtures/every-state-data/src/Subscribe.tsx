import { useState } from 'react';

// Sends when pressed and says so: it can't be pressed twice, it says it is working, and it says when it failed.
export function Subscribe() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'failed'>('idle');
  const subscribe = async () => {
    setStatus('sending');
    try {
      const r = await fetch('/api/subscribe', { method: 'POST' });
      setStatus(r.ok ? 'done' : 'failed');
    } catch { setStatus('failed'); }
  };
  return (
    <section className="subscribe">
      <button type="button" onClick={subscribe} disabled={status === 'sending'}>{status === 'sending' ? 'Subscribing…' : 'Tell me when it’s back'}</button>
      {status === 'failed' && <p role="alert">Couldn’t subscribe. Try again.</p>}
      {status === 'done' && <p>We’ll write when it’s back.</p>}
    </section>
  );
}
