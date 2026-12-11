import { Popover } from '@base-ui/react/popover';

function Spinner() {
  return <svg viewBox="0 0 16 16" className="size-4 animate-spin" aria-hidden><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="20 20" /></svg>;
}

export function Templates() {
  return (
    <main className="mx-auto max-w-3xl p-6 font-sans text-fg">
      <p className="flex items-center gap-2 text-sm">
        <Spinner />
        <span className="sr-only">Loading</span>
        <span>Saving your draft</span>
      </p>
      <h2 className="mt-8 text-xl">
        Styles with{' '}
        <span className="inline-block rounded-sm border-2 border-white shadow-lg"><img alt="" width="24" height="24" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Crect width='24' height='24' fill='%23c84'/%3E%3C/svg%3E" /></span>{' '}
        prints
      </h2>
      <Popover.Root>
        <Popover.Trigger aria-label="Style: Paper" className="group/st mt-6 inline cursor-pointer text-left outline-none">
          <span className="inline-block group-focus-visible/st:outline-2">Paper</span>
        </Popover.Trigger>
        <Popover.Portal><Popover.Positioner><Popover.Popup className="rounded bg-surface p-3">Paper style</Popover.Popup></Popover.Positioner></Popover.Portal>
      </Popover.Root>
      <p className="mt-6 text-sm">
        <button className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">copy</button> trim paths before export
      </p>
    </main>
  );
}
