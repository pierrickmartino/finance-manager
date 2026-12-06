import type { SpendingByCategoryCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';

/**
 * Spending by Category: a large ring, half the Card beside its list, each Category by its own
 * name and share alone. Its title and ring say what it shows, so it has no lead or facts.
 */
export function SpendingByCategoryCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <MoneyRing slices={card.slices} total={card.total} isLarge />
    </CardTile>
  );
}

/** SpendingByCategory's declaration: its empty line and how it is drawn. */
export const SPENDING_BY_CATEGORY_CARD: CardDeclaration<Card> = {
  empty: (when) => `No spending ${when} to break down by Category.`,
  draw: (props) => <SpendingByCategoryCard {...props} />,
};
