import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** From this width the findings and details stand next to the message instead of below it. */
const WIDE = '(min-width: 1100px)';

type Slot = 'findings' | 'details';
const Slots = createContext<Record<Slot, HTMLElement | null> | null>(null);

function subscribe(onChange: () => void) {
  const query = matchMedia(WIDE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * Main column with a narrower one on the right that stays in view while scrolling. On a small
 * screen there is one column, and each `Side` part stays where it is written.
 */
export function Columns({ children, empty }: { children: ReactNode; empty?: ReactNode }) {
  const wide = useSyncExternalStore(
    subscribe,
    () => matchMedia(WIDE).matches,
    () => false,
  );
  const [findings, setFindings] = useState<HTMLElement | null>(null);
  const [details, setDetails] = useState<HTMLElement | null>(null);
  if (!wide) return <div className="space-y-4">{children}</div>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_clamp(22rem,30%,28rem)] gap-4">
      <div className="min-w-0 space-y-4">
        <Slots value={{ findings, details }}>{children}</Slots>
      </div>
      <div className="min-w-0">
        <div className="sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col gap-4">
          {empty}
          <div ref={setFindings} className="shrink-0 empty:hidden" />
          <div ref={setDetails} className="flex min-h-0 flex-col empty:hidden" />
        </div>
      </div>
    </div>
  );
}

/** Part of an inspector that belongs in the right column when there is one. */
export function Side({ slot, children }: { slot: Slot; children: ReactNode }) {
  const slots = useContext(Slots);
  if (!slots) return children;
  const target = slots[slot];
  return target && createPortal(children, target);
}
