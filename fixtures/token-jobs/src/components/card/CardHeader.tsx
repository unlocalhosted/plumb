export function CardHeader({ title }: { title: string }) {
  return (
    <header className="relative flex gap-2 border-b border-line pb-2">
      <h3 className="font-semibold text-fg">{title}</h3>
      <span className="absolute z-(--z-card-badge) size-2 rounded-full bg-accent" />
      <span className="ml-(--spacing-card-icon-nudge) z-[30] p-[13px]" />
    </header>
  );
}
