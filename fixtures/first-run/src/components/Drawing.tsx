import { Popover } from '@base-ui/react/popover';

// a drawing primitive: each use picks its own fill, the component has no look of its own
export function Shape({ d, className = 'fill-bg' }: { d: string; className?: string }) {
  return <path d={d} className={className} />;
}

// a popover whose focus moves to the first button inside when it opens
export function Share() {
  return (
    <Popover.Root>
      <Popover.Trigger className="rounded px-3 py-2">Share</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner>
          <Popover.Popup className="rounded bg-surface p-2 outline-none"><button className="rounded px-2">Copy link</button></Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}


// control: a tile with a look of its own, which it adds the caller's className to: a caller's fill is an override
export function Tile({ className }: { className?: string }) {
  className = `fill-bg stroke-fg ${className ?? ''}`;
  return <rect width={4} height={4} className={className} />;
}
