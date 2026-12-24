import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CARD_TILE_CLASS, GO_LINK_CLASS } from '@/components/surface';
import { categoriesPerIntervalHref, presetPeriod, type PresetPeriod } from '@/lib/analytics/period';
import type { CategoriesPerIntervalTable } from '@/server/services/analytics';
import { TreeHeatmapGrid } from '../card/heatmap-grid';
import { UnconvertedNote } from '../section';

const ALL_TIME = presetPeriod('all-time');

/**
 * Categories per interval's table, once its figures arrive: the tree heatmap with its Total and
 * Average columns, its head row and first column held in view as it scrolls. The page's title
 * names it, so it has none of its own. With nothing in the Period, a quiet line says so and
 * offers the next step: All time, or, when All time is what is empty, an Account to import into.
 */
export async function CategoriesTable({
  table,
  period,
  controls,
}: {
  table: Promise<CategoriesPerIntervalTable>;
  period: PresetPeriod;
  /** The table's own controls (the Interval toggle), beside its key. */
  controls?: ReactNode;
}) {
  const loaded = await table;
  const isAllTime = period.preset === ALL_TIME.preset;
  return (
    <section aria-label={loaded.name} className={`${CARD_TILE_CLASS} flex min-w-0 flex-col gap-4`}>
      {loaded.unconvertedCount > 0 && <UnconvertedNote count={loaded.unconvertedCount} />}
      {loaded.isEmpty ? (
        <div className="flex flex-col items-start gap-2 py-8">
          <p className="text-sm text-muted">
            No Transactions in this Period to lay out by Category.
          </p>
          <Link
            href={isAllTime ? '/accounts' : categoriesPerIntervalHref(ALL_TIME)}
            className={GO_LINK_CLASS}
          >
            {isAllTime ? 'Import a statement into an Account' : 'See All time'}
            <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
          </Link>
        </div>
      ) : (
        <TreeHeatmapGrid map={loaded.heatmap} label={loaded.name} isSticky controls={controls} />
      )}
    </section>
  );
}
