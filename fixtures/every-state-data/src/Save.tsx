import { useState } from 'react';

// a save button that answers the hand: lit under the pointer, pressed in while held
export function Save() {
  const [over, setOver] = useState(false);
  const [down, setDown] = useState(false);
  const look = down && over ? 'pressed' : over ? 'lit' : 'rest';
  return (
    <button type="button" className={`save ${look}`} onPointerEnter={() => setOver(true)} onPointerLeave={() => { setOver(false); setDown(false); }}
      onPointerDown={() => setDown(true)} onPointerUp={() => setDown(false)}>
      Save for later
    </button>
  );
}
