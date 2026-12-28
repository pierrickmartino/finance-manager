import type { AnalyticsView } from '..';
import { categoryRingSection } from './category-ring';

/** The Critique prompt's Income by Category (`categoryRingSection`). */
export async function incomeByCategorySection({ sections }: AnalyticsView): Promise<string> {
  const card = await sections.incomeByCategory;
  return categoryRingSection(card, {
    empty: 'No income to break down by Category.',
    amounts: 'Money received',
    total: 'Received',
    leftOut: { value: 0 - card.unclassifiedOut, direction: 'out' },
  });
}
