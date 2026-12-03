import type { ReactNode } from 'react';
import type { SpendingByCategoryCard as Card } from '@/lib/analytics/cards';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';

/**
 * Spending by Category: a large ring, half the Card beside its list, each Category by its own
 * name and share alone. Its title and ring say what it shows, so it has no lead or facts.
 */
export function SpendingByCategoryCard({
  card,
  className,
  titleAside,
}: {
  card: Card;
  className?: string;
  titleAside?: ReactNode;
}) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <MoneyRing slices={card.slices} total={card.total} isLarge />
    </CardTile>
  );
}
