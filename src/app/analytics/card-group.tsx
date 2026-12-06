import { useId, type ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface CardGroupProps {
  /** The group's heading: "Balances and categories", "Per interval". */
  title: string;
  /** Its Cards, each a section titled one level under it. */
  children: ReactNode;
}

/** The Cards of each group, two abreast from `md` up. */
const GROUP_GRID_CLASS = 'grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2';

/**
 * A group of Analytics' Cards under its heading (GLOSSARY: Card), so the six read as two kinds:
 * where money stands and went, then each read per Interval. The heading is the page's h2; the
 * Cards under it title themselves as h3.
 */
export function CardGroup({ title, children }: CardGroupProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <h2 id={titleId} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      <div className={GROUP_GRID_CLASS}>{children}</div>
    </section>
  );
}
