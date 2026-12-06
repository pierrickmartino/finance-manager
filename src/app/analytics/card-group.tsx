import { useId, type ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface CardGroupProps {
  /** The group's heading: "Over the Period". */
  title: string;
  /** Its Cards, each a section titled one level under it, or a pair of them. */
  children: ReactNode;
}

/**
 * A group of Analytics' Cards under its heading (GLOSSARY: Card): the page's h2, the Cards under
 * it titling themselves h3, one under another (a pair stands as one).
 */
export function CardGroup({ title, children }: CardGroupProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <h2 id={titleId} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}
