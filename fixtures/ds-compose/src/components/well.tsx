export function Well({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <div className={`p-3 rounded-well bg-paper border border-line ${className}`}>{children}</div>;
}
