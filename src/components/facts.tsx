import type { ReactNode } from 'react';
import { GROUP_LABEL_CLASS } from './surface';

interface FactsProps {
  /** Names the list where no title over it does. */
  label?: string;
  children: ReactNode;
}

/**
 * The small facts of an item or a file (docs/design-system.md, Figures): in a row that wraps, two
 * by two on a phone, with no box around them. Each child is a `Fact`. The figures a page is about
 * are `KeyFigures` instead.
 */
export function Facts({ label, children }: FactsProps) {
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-8"
    >
      {children}
    </dl>
  );
}

interface FactProps {
  label: string;
  /** Its value in full, where what shows is cut short. */
  title?: string;
  /** Left out on a phone, where the page says it elsewhere. */
  isWideOnly?: boolean;
  /** The value's colour, for money in. */
  tone?: string;
  children: ReactNode;
}

/** One of them: its label over its value, in the text's own size. */
export function Fact({ label, title, isWideOnly = false, tone = '', children }: FactProps) {
  return (
    <div className={`min-w-0 flex-col gap-0.5 ${isWideOnly ? 'hidden sm:flex' : 'flex'}`}>
      <dt className={GROUP_LABEL_CLASS}>{label}</dt>
      <dd title={title} className={`text-sm font-medium wrap-anywhere tabular-nums ${tone}`}>
        {children}
      </dd>
    </div>
  );
}
