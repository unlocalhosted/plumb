// a part that says where it sits and nothing about its corners: whoever places it gives it the shape of its track
export function Indicator({ className = '' }: { className?: string }) {
  return <span className={`absolute left-0 top-0 z-0 pointer-events-none mu-indicator ${className}`} />;
}
