// drawn on every route
export function Nav() {
  return (
    <nav className="mb-8 flex gap-6 border-b border-gray-200 pb-3 text-sm font-medium text-gray-700">
      <a href="/">Home</a>
      <a href="/pricing">Pricing</a>
      <a href="/changelog">Changelog</a>
    </nav>
  );
}
