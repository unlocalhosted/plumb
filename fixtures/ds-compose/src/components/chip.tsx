export function Chip({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <span className={`inline-flex px-2 rounded-key border border-line outline-none ${className}`}>{children}</span>;
}
