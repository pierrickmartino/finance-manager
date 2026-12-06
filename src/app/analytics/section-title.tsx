import type { ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';

export type SectionTitleLevel = 'h2' | 'h3';

interface SectionTitleProps {
  /** h2 for a section of the page, h3 for a Card under its group's heading (./card-group). */
  level: SectionTitleLevel;
  children: ReactNode;
}

/** A section's title at its level, in the section title's look. */
export function SectionTitle({ level, children }: SectionTitleProps) {
  return level === 'h3' ? (
    <h3 className={SECTION_TITLE_CLASS}>{children}</h3>
  ) : (
    <h2 className={SECTION_TITLE_CLASS}>{children}</h2>
  );
}
