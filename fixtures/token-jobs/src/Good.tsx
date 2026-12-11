// Every element here is correct and must stay silent.
export function Good({ active }: { active: boolean }) {
  return (
    <main className="pl-(--spacing-sidebar) pt-(--spacing-header)">
      <svg className="text-line" viewBox="0 0 4 4"><circle cx="2" cy="2" r="2" fill="currentColor" /></svg>
      <span aria-hidden="true" className="text-line">/</span>
      <span className="text-line"><svg viewBox="0 0 4 4" /></span>
      <footer className="bg-fg text-bg">Inverted footer</footer>
      <div className="bg-fg"><h2 className="text-bg">Title inside an inverted parent</h2></div>
      <button className="bg-on-accent text-accent">Inverted pill</button>
      <span className="size-3 rounded-full bg-fg" />
      <div className="h-2 rounded-full bg-line" />
      <div className="h-px bg-line"></div>
      <button className="hover:bg-fg/5 text-fg">Tint on hover</button>
      <span className="bg-accent/10 text-accent">Tinted badge</span>
      <div className="bg-surface text-muted">Muted words on a surface</div>
      <div className={active ? 'bg-accent text-on-accent' : 'bg-surface text-fg'}>Branches</div>
      <button className="bg-accent text-on-accent hover:bg-surface hover:text-fg">State swaps both</button>
      <div className="border border-fg text-fg">Text colour as an edge</div>
      <div className="mt-(--spacing-header)">Offset past a sticky header</div>
    </main>
  );
}
