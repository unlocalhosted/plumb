// A helper that only holds what it is given and reads its size (what a larger app calls NodeDimension or Measure).
// The div is this file's; the button inside it is not: it was made where `<Measure>` is used.
import { useLayoutEffect, useRef } from 'react';

export function Measure({ children, onSize }) {
  const box = useRef(null);
  useLayoutEffect(() => { onSize?.(box.current.getBoundingClientRect()); });
  return (
    <div className="measure" ref={box}>
      {children}
    </div>
  );
}
