import { useId, type ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface CardGroupProps {
  /** The group's heading: "Balances and categories", "Per interval". */
  title: string;
  /**
   * How its Cards stand: two abreast from `md` up (`pairs`, the default), or each the group's
   * full width (`stacked`), for Cards that read across many Intervals.
   */
  layout?: 'pairs' | 'stacked';
  /** Its Cards, each a section titled one level under it. */
  children: ReactNode;
}

const GROUP_GRID_CLASS = {
  pairs: 'grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2',
  stacked: 'grid min-w-0 grid-cols-1 gap-5',
} as const;

/**
 * A group of Analytics' Cards under its heading (GLOSSARY: Card), so the four read as two kinds:
 * where money stands and went, then each read per Interval. The heading is the page's h2; the
 * Cards under it title themselves as h3.
 */
export function CardGroup({ title, layout = 'pairs', children }: CardGroupProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <h2 id={titleId} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      <div className={GROUP_GRID_CLASS[layout]}>{children}</div>
    </section>
  );
}
