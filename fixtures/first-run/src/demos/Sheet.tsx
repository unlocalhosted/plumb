import type { CSSProperties } from 'react';

// a demo page: its scrim and title use the theme, and it sets the stagger's extra delay inline
export function Sheet() {
  return (
    <div className="relative">
      <div className="absolute inset-0 bg-scrim" />
      <h2 className="text-4xl">A sheet</h2>
      <p className="text-[#e5484d]">Low</p>
      <p style={{ color: '#c4c4c4', fontSize: 13 }}>Demo caption</p>
      <ul>{[0, 1].map(i => <li key={i} className="enter" style={{ '--i': i, '--extra-delay': '250ms' } as CSSProperties}>Row</li>)}</ul>
    </div>
  );
}
