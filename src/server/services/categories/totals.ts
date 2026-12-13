import type { PeriodPreset } from '@/lib/analytics/period';
import {
  readIntervalTotals,
  type IntervalTotal,
  type TotalInterval,
} from '../analytics/interval-totals';
import type { ServiceContext } from '../context';

/**
 * Category totals (GLOSSARY): each Category's net signed amount in CHF over the Categories page's
 * Period, per Interval of it, read as `readIntervalTotals` reads them: a Split line under its own
 * Category (ADR-0004), Transfer sides left out (ADR-0005).
 */

/** One Interval of a Category total's Period, oldest first. */
export type CategoryTotalInterval = TotalInterval;

/** One Category's total over the Period. */
export interface CategoryTotal extends IntervalTotal {
  categoryId: string;
}

/**
 * Every Category's total over `preset` on `today` (a Swiss calendar day), in no particular order.
 * A Category with nothing in the Period comes back with a null total, every Interval at 0 and no
 * Transactions.
 */
export async function listCategoryTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<CategoryTotal[]> {
  const categories = await ctx.db.query<{ id: string }>('SELECT id::text AS id FROM category');
  const ids = categories.rows.map(({ id }) => id);
  const totals = await readIntervalTotals(ctx, today, preset, 'category', ids);
  return totals.map((total, i) => ({ categoryId: ids[i]!, ...total }));
}

/** One Category group's total over the Period: its Categories' together, a Transaction counted once. */
export interface CategoryGroupTotal extends IntervalTotal {
  groupId: string;
}

/**
 * Every Category group's total over `preset` on `today`, in no particular order: the sum of its
 * Categories' totals, a Transaction split between several of them counted once.
 */
export async function listCategoryGroupTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<CategoryGroupTotal[]> {
  const groups = await ctx.db.query<{ id: string }>('SELECT id::text AS id FROM category_group');
  const ids = groups.rows.map(({ id }) => id);
  const totals = await readIntervalTotals(ctx, today, preset, 'categoryGroup', ids);
  return totals.map((total, i) => ({ groupId: ids[i]!, ...total }));
}
