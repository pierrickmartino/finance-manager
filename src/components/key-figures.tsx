import type { ReactNode } from 'react';
import { FIGURE_LABEL_CLASS, HEADLINE_AMOUNT_CLASS } from './surface';

/**
 * A page's key figures in one ruled row (docs/design-system.md, Figures): a rule above and below,
 * hairlines between them from `lg`, two by two below it. Each child is a `KeyFigure`.
 */
export function KeyFigures({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-rule py-4 lg:py-0 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-x-0 lg:divide-x lg:divide-rule">
      {children}
    </div>
  );
}

interface KeyFigureProps {
  id: string;
  label: ReactNode;
  /** Said under the figure. */
  note?: string | null;
  /** Said under the figure in full, where a line of words is not enough: its change, as a link. */
  detail?: ReactNode;
  children: ReactNode;
}

/** One of them: a group, not a landmark, its label over its amount. */
export function KeyFigure({ id, label, note, detail, children }: KeyFigureProps) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-1 lg:px-4 lg:py-4 lg:first:pl-0"
    >
      <span id={id} className={FIGURE_LABEL_CLASS}>
        {label}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>{children}</span>
      {note && (
        <span title={note} className="truncate text-xs text-muted">
          {note}
        </span>
      )}
      {detail && <span className="text-xs">{detail}</span>}
    </div>
  );
}
