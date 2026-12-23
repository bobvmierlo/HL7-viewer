import type { MouseEvent, ReactNode } from 'react';

/** Building blocks shared by the references of all standards. */
export const linkClass = 'font-mono text-teal-700 hover:underline dark:text-teal-400';
export const cell = 'px-2 py-0.5 align-top';

export function Toggle({
  open,
  onClick,
  label,
}: {
  open: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={label}
      className="inline-block w-4 shrink-0 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
    >
      {open ? '▾' : '▸'}
    </button>
  );
}

export function Spacer() {
  return <span className="inline-block w-4 shrink-0" />;
}

export function indent(depth: number) {
  return { paddingLeft: `${0.5 + depth * 1.1}rem` };
}

/**
 * A link to a place in the reference: a real link where the site has addresses (new tab, search
 * engines), a button in the offline file. A plain click navigates inside the app.
 */
export function NavLink({
  href,
  onGo,
  className,
  testId,
  current,
  children,
}: {
  href: string | undefined;
  onGo: () => void;
  className: string;
  testId: string;
  current?: boolean;
  children: ReactNode;
}) {
  const aria = current ? { 'aria-current': 'page' as const } : {};
  if (!href) {
    return (
      <button type="button" className={className} onClick={onGo} data-testid={testId} {...aria}>
        {children}
      </button>
    );
  }
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onGo();
  };
  return (
    <a href={href} className={className} onClick={onClick} data-testid={testId} {...aria}>
      {children}
    </a>
  );
}
