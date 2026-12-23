import type { PeriodPreset } from '@/lib/analytics/period';
import { readIntervalTotals, type IntervalTotal } from '../analytics/interval-totals';
import type { ServiceContext } from '../context';

/** One Tag's total (GLOSSARY: Tag total) over the Period, for its lane on the Tags page's timeline. */
export interface TagTotal extends IntervalTotal {
  tagId: string;
}

/**
 * Every Tag's total over `preset` on `today` (a Swiss calendar day), in no particular order, read
 * as `readIntervalTotals` reads them, by month whatever the Period's length. A Tag with nothing in the Period comes back with a null
 * total. They are never added together: one Transaction may carry several Tags.
 */
export async function listTagTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<TagTotal[]> {
  const tags = await ctx.db.query<{ id: string }>('SELECT id::text AS id FROM tag');
  const ids = tags.rows.map(({ id }) => id);
  const totals = await readIntervalTotals(ctx, today, preset, 'tag', ids, 'month');
  return totals.map((total, i) => ({ tagId: ids[i]!, ...total }));
}
