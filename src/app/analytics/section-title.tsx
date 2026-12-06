import type { ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';

export type SectionTitleLevel = 'h2' | 'h3';

interface SectionTitleProps {
  /** h2 for a section of the page, h3 for a Card under its group's heading (./card-group). */
  level: SectionTitleLevel;
  /** For a section labelled by its title (`aria-labelledby`). */
  id?: string;
  children: ReactNode;
}

/**
 * A tile's title at its level, in the section title's look: every tile of Analytics, loaded,
 * loading or failed, titles itself with this, so none reads louder or quieter than its neighbour.
 */
export function SectionTitle({ level, id, children }: SectionTitleProps) {
  const Heading = level;
  return (
    <Heading id={id} className={SECTION_TITLE_CLASS}>
      {children}
    </Heading>
  );
}
