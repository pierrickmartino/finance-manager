import type { ReactElement } from 'react';
import { CARD_TILE_CLASS, PLACEHOLDER_CLASS } from '@/components/surface';
import { CATEGORIES_PER_INTERVAL } from '@/server/services/analytics';

/**
 * The table's tile while its figures load: shaped as the loaded tile is (no title of its own, the
 * page's names it), its block as tall as the table may grow (`TreeHeatmapGrid`'s sticky figure),
 * so nothing moves when the table streams in where it stood.
 */
export function TablePlaceholder(): ReactElement {
  return (
    <section
      aria-label={CATEGORIES_PER_INTERVAL}
      aria-busy="true"
      className={`${CARD_TILE_CLASS} flex min-w-0 flex-col`}
    >
      <span className="sr-only">Loading</span>
      <div
        className={`${PLACEHOLDER_CLASS} h-[calc(100dvh-14.5rem)] min-h-64 md:h-[calc(100dvh-12rem)] lg:h-[calc(100dvh-9rem)]`}
      />
    </section>
  );
}
