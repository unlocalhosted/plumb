export function Button({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <button className={`inline-flex items-center px-4 py-2 rounded-key bg-ink text-paper shadow-key ${className}`}>{children}</button>;
}
