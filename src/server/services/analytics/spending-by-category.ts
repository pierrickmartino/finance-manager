import type { SpendingByCategoryCard } from '@/lib/analytics/cards';
import type { ServiceContext } from '../context';
import { categoryRing } from './category-ring';
import type { AnalyticsReading } from './reading';

export const SPENDING_BY_CATEGORY = 'Spending by Category';

/**
 * Analytics' Spending by Category: a ring of the Expense Categories, then the money out still
 * Unclassified (`categoryRing`), so Spent = Expense + Unclassified money out (GLOSSARY, ADR-0047).
 * Unclassified money in is no spending: the Card says how much is left out. Spending is negative,
 * as booked, and a refund nets within its Category.
 */
export async function spendingByCategory(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<Omit<SpendingByCategoryCard, 'comparison'>> {
  const { unclassifiedLeftOut, ...ring } = await categoryRing(ctx, reading, 'expense');
  return {
    id: 'spending-by-category',
    name: SPENDING_BY_CATEGORY,
    ...ring,
    unclassifiedIn: unclassifiedLeftOut,
  };
}
