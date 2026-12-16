import type { ReactNode } from 'react';
import { GROUP_LABEL_CLASS, KEY_FIGURE_AMOUNT_CLASS } from '@/components/surface';

interface KeyFigureProps {
  id: string;
  label: string;
  /** Said under the figure. */
  note: string | null;
  children: ReactNode;
}

/**
 * One key figure of the Mortgages page or a Mortgage page, in their ruled row: a group, not a
 * landmark, as Analytics' are.
 */
export function KeyFigure({ id, label, note, children }: KeyFigureProps) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-1 lg:px-5 lg:first:pl-0"
    >
      <span id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </span>
      <span className={KEY_FIGURE_AMOUNT_CLASS}>{children}</span>
      {note && (
        <span title={note} className="truncate text-xs text-muted">
          {note}
        </span>
      )}
    </div>
  );
}
