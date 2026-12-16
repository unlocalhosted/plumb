import { createContext, useContext, type ReactNode } from 'react';

export const Go = createContext<(to: string) => void>(() => {});
export function Link({ to, children }: { to: string; children: ReactNode }) {
  const go = useContext(Go);
  return <a href={to} onClick={event => { event.preventDefault(); go(to); }}>{children}</a>;
}
