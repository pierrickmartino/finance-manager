import type { SpendingByCategoryCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardChange, EmptyCardChange } from './card-change';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';
import { SpendingVariants } from './prototype/spending-variants';
import { UnclassifiedNote } from './unclassified-note';

/**
 * Spending by Category: a large ring, half the Card beside its list, each Category by its own
 * name, amount and share. Its title and ring say what it shows, so it has no lead or facts. Its
 * amounts read as spending, positive, as the Profit and loss's Expense does; the money out
 * still Unclassified counts in its total, so a line under the ring says how much, and the total
 * reconciles with Expense: Spent = Expense + Unclassified money out. Unclassified money in is no
 * spending: it is left out, and said so (ADR-0047).
 */
export function SpendingByCategoryCard({ card, className, titleAside }: CardProps<Card>) {
  const { changes, note } = card.comparison;
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={<CardChange change={changes?.total ?? null} note={note} />}
    >
      {/* PROTOTYPE: `?variant=` swaps the ring for another drawing. */}
      <SpendingVariants card={card}>
        <MoneyRing
          slices={card.slices}
          changes={changes}
          total={card.total}
          totalLabel="Spent"
          isOutflow
          isLarge
        />
      </SpendingVariants>
      <UnclassifiedNote
        slices={card.slices}
        leftOut={{ value: card.unclassifiedIn, direction: 'in' }}
        isOutflow
      />
    </CardTile>
  );
}

/** SpendingByCategory's declaration: its empty line and how it is drawn. */
export const SPENDING_BY_CATEGORY_CARD: CardDeclaration<Card> = {
  empty: (when) => `No spending ${when} to break down by Category.`,
  notice: ({ comparison }) => <EmptyCardChange change={comparison.changes?.total ?? null} />,
  draw: (props) => <SpendingByCategoryCard {...props} />,
};
