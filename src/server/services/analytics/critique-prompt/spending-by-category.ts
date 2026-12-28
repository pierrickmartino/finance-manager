import type { AnalyticsView } from '..';
import { categoryRingSection } from './category-ring';

/**
 * The Critique prompt's Spending by Category (`categoryRingSection`). Its amounts read as
 * spending, positive, as the Card's do, so a Category whose refunds outweigh its spending reads
 * negative.
 */
export async function spendingByCategorySection({ sections }: AnalyticsView): Promise<string> {
  const card = await sections.spendingByCategory;
  return categoryRingSection(card, {
    empty: 'No spending to break down by Category.',
    amounts: 'Money spent, shown positive',
    total: 'Spent',
    leftOut: { value: card.unclassifiedIn, direction: 'in' },
    isOutflow: true,
  });
}
