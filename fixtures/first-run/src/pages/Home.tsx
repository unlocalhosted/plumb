import { Link } from '../lib/router';

export function Home() {
  return (
    <main className="mx-auto max-w-3xl p-6 font-sans text-fg">
      <nav aria-label="Breadcrumb" className="flex gap-6 text-sm">
        <Link to="/" className="text-muted">Home</Link>
        <Link to="/templates" className="text-muted">Templates</Link>
      </nav>
      <h1 className="mt-8 text-xl leading-tight">9:41</h1>
      <p className="mt-2 text-sm uppercase tracking-wide">Primitives · Patterns · Motion</p>
      <div className="mt-6 flex items-center gap-2 rounded-lg border border-line p-2">
        <code className="min-w-0 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">npm install -D @unlocalhosted/react-plumber</code>
        <button className="shrink-0 rounded bg-fg px-3 py-1 text-bg">Copy</button>
      </div>
      <footer className="mt-12 flex gap-6 text-sm">
        <Link to="/standards">Standards</Link>
        <Link to="/film">Film</Link>
      </footer>
    </main>
  );
}
