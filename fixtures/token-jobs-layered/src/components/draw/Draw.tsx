export function Draw({ ink }: { ink: 'red' | 'blue' }) { return <svg><path stroke={`var(--mu-r-draw-ink-${ink})`} /><path className="stroke-draw-ink-red stroke-draw-ink-blue" /></svg>; }
