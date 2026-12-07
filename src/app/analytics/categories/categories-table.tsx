import { CARD_TILE_CLASS } from '@/components/surface';
import type { CategoriesPerIntervalTable } from '@/server/services/analytics';
import { TreeHeatmapGrid } from '../card/heatmap-grid';
import { SectionEmpty, UnconvertedNote } from '../section';

/**
 * Categories per interval's table, once its figures arrive: the tree heatmap with its Total and
 * Average columns, its head row and first column held in view as it scrolls. The page's title
 * names it, so it has none of its own. With nothing in the Period, a quiet line says so.
 */
export async function CategoriesTable({ table }: { table: Promise<CategoriesPerIntervalTable> }) {
  const loaded = await table;
  return (
    <section aria-label={loaded.name} className={`${CARD_TILE_CLASS} flex min-w-0 flex-col gap-4`}>
      {loaded.unconvertedCount > 0 && <UnconvertedNote count={loaded.unconvertedCount} />}
      {loaded.isEmpty ? (
        <SectionEmpty>No Transactions in this Period to lay out by Category.</SectionEmpty>
      ) : (
        <TreeHeatmapGrid map={loaded.heatmap} label={loaded.name} isSticky />
      )}
    </section>
  );
}
