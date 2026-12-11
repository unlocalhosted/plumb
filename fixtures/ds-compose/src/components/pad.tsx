// a part whose own stylesheet class sets its corners
export function Pad({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return <div className={`mu-pad ${className}`}>{children}</div>;
}
