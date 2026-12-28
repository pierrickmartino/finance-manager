import type { CritiqueInput } from '.';
import { categoryRingSection } from './category-ring';

/**
 * The Critique prompt's Spending by Category (`categoryRingSection`). Its amounts read as
 * spending, positive, as the Card's do, so a Category whose refunds outweigh its spending reads
 * negative.
 */
export async function spendingByCategorySection({
  sections,
  earlier,
}: CritiqueInput): Promise<string> {
  const [card, compared] = await Promise.all([
    sections.spendingByCategory,
    earlier.spendingByCategory,
  ]);
  return categoryRingSection(card, compared, {
    empty: 'No spending to break down by Category.',
    amounts: 'Money spent, shown positive',
    total: 'Spent',
    leftOut: { value: (ring) => ring.unclassifiedIn, direction: 'in' },
    isOutflow: true,
  });
}
