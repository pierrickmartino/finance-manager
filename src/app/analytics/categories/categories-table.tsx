import { CARD_TILE_CLASS } from '@/components/surface';
import type { AnalyticsCard } from '@/server/services/analytics';
import { HeatmapGrid } from '../card/heatmap-grid';
import { SectionEmpty, UnconvertedNote } from '../section';

/**
 * Categories per interval's table, once its figures arrive: the tree heatmap with its Total and
 * Average columns, its head row and first column held in view as it scrolls. The page's title
 * names it, so it has none of its own. With nothing in the Period, a quiet line says so.
 */
export async function CategoriesTable({ card }: { card: Promise<AnalyticsCard> }) {
  const loaded = await card;
  return (
    <section aria-label={loaded.name} className={`${CARD_TILE_CLASS} flex min-w-0 flex-col gap-4`}>
      {loaded.unconvertedCount > 0 && <UnconvertedNote count={loaded.unconvertedCount} />}
      {loaded.isEmpty || !loaded.data ? (
        <SectionEmpty>Nothing to show yet: no classified Transactions in this Period.</SectionEmpty>
      ) : (
        <HeatmapGrid data={loaded.data} isSticky />
      )}
    </section>
  );
}
