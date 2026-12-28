import type { CritiqueInput } from '.';
import { categoryRingSection } from './category-ring';

/** The Critique prompt's Income by Category (`categoryRingSection`). */
export async function incomeByCategorySection({
  sections,
  earlier,
}: CritiqueInput): Promise<string> {
  const [card, compared] = await Promise.all([sections.incomeByCategory, earlier.incomeByCategory]);
  return categoryRingSection(card, compared, {
    empty: 'No income to break down by Category.',
    amounts: 'Money received',
    total: 'Received',
    leftOut: { value: (ring) => 0 - ring.unclassifiedOut, direction: 'out' },
  });
}
