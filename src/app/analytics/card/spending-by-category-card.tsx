import type { SpendingByCategoryCard as Card } from '@/lib/analytics/cards';
import { Amount } from './amount';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';

/**
 * Spending by Category: a large ring, half the Card beside its list, each Category by its own
 * name, amount and share. Its title and ring say what it shows, so it has no lead or facts. Its
 * amounts read as spending, positive, as the Profit and loss's Expense does; the money out
 * still Unclassified counts in its total, so a line under the ring says how much, and the total
 * reconciles with Expense: Spent = Expense + Unclassified money out. Unclassified money in is no
 * spending: it is left out, and said so (ADR-0047).
 */
export function SpendingByCategoryCard({ card, className, titleAside }: CardProps<Card>) {
  const unclassified = card.slices.find((slice) => slice.isUnclassified && slice.value !== 0);
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <MoneyRing slices={card.slices} total={card.total} totalLabel="Spent" isOutflow isLarge />
      {(unclassified || card.unclassifiedIn > 0) && (
        <p className="text-xs text-muted">
          {unclassified && (
            <>
              Includes <Amount value={-unclassified.value} /> still Unclassified.{' '}
            </>
          )}
          {card.unclassifiedIn > 0 && (
            <>
              Leaves out <Amount value={card.unclassifiedIn} /> of Unclassified money in.
            </>
          )}
        </p>
      )}
    </CardTile>
  );
}

/** SpendingByCategory's declaration: its empty line and how it is drawn. */
export const SPENDING_BY_CATEGORY_CARD: CardDeclaration<Card> = {
  empty: (when) => `No spending ${when} to break down by Category.`,
  draw: (props) => <SpendingByCategoryCard {...props} />,
};
