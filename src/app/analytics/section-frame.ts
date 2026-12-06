import { TILE_CLASS, CARD_TILE_CLASS } from '@/components/surface';
import type { SectionTitleLevel } from './section-title';

/**
 * How a section of Analytics is framed, loaded, loading or failed: `tile` a plain tile, `card` a
 * Card's tile (an inline-size container, so it lays out from its own width), `ledger` no tile at
 * all, the section standing on the page between rules (Profit and loss, the page's spine).
 */
export type SectionFrame = 'tile' | 'card' | 'ledger';

/** What every frame shares: a column that never widens the page (wide content scrolls inside). */
const COLUMN_CLASS = 'flex min-w-0 flex-col';

const FRAME_CLASS: Record<SectionFrame, string> = {
  tile: `${TILE_CLASS} ${COLUMN_CLASS} gap-4`,
  card: `${CARD_TILE_CLASS} ${COLUMN_CLASS} gap-4`,
  // No fill and no edge: its own rules draw it. The title sits close to the figures it heads.
  ledger: `${COLUMN_CLASS} gap-3`,
};

/**
 * The level of the section's title: a Card's is h3, under its group's heading (./card-group), the
 * other sections' h2.
 */
export function sectionHeading(frame: SectionFrame): SectionTitleLevel {
  return frame === 'card' ? 'h3' : 'h2';
}

/** The frame's classes, shared by the section, its placeholder and its error boundary. */
export function sectionFrameClass(frame: SectionFrame): string {
  return FRAME_CLASS[frame];
}
