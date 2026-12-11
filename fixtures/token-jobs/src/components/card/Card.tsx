import { CardHeader } from './CardHeader';
export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-4 text-fg">
      <CardHeader title={title} />
      <div className="pl-(--spacing-card-icon-nudge) text-muted">{children}</div>
    </section>
  );
}
