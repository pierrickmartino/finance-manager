import type { ReactNode } from 'react';

interface ToolbarProps {
  /** The filter box first, then the page's other choices. */
  children?: ReactNode;
  /** The list's order, or what is done with the whole list (Export CSV): last, on the right. */
  end?: ReactNode;
}

/**
 * The one row of controls over a list or a drawing (docs/design-system.md, The toolbar): the filter
 * box at the left, the choices beside it, the order at the right. It has no card of its own.
 */
export function Toolbar({ children, end }: ToolbarProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {children}
      {end && <div className="flex max-w-full sm:ml-auto">{end}</div>}
    </div>
  );
}

/** The filter box's width: the phone's own, else 288px on every page. */
export const FILTER_BOX_CLASS = 'w-full sm:w-72';
