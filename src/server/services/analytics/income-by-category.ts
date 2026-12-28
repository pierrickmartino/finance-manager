import type { IncomeByCategoryCard } from '@/lib/analytics/cards';
import type { ServiceContext } from '../context';
import { categoryRing } from './category-ring';
import type { AnalyticsReading } from './reading';

export const INCOME_BY_CATEGORY = 'Income by Category';

/**
 * Analytics' Income by Category, Spending by Category's twin: a ring of the Income Categories,
 * then the money in still Unclassified (`categoryRing`), so Received = Income + Unclassified money
 * in (GLOSSARY). Unclassified money out is no income: the Card says how much is left out. Neither
 * Capital nor an expense's refund counts.
 */
export async function incomeByCategory(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<Omit<IncomeByCategoryCard, 'comparison'>> {
  const { unclassifiedLeftOut, ...ring } = await categoryRing(ctx, reading, 'income');
  return {
    id: 'income-by-category',
    name: INCOME_BY_CATEGORY,
    ...ring,
    unclassifiedOut: unclassifiedLeftOut,
  };
}
