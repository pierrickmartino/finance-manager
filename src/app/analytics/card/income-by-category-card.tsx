import type { IncomeByCategoryCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardChange, EmptyCardChange } from './card-change';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';
import { UnclassifiedNote } from './unclassified-note';

/**
 * Income by Category: Spending by Category's twin, drawn as it is so the two compare side by
 * side. The money in still Unclassified counts in its total, and a line under the ring says how
 * much: Received = Income + Unclassified money in. Unclassified money out is left out, and said so.
 */
export function IncomeByCategoryCard({ card, className, titleAside }: CardProps<Card>) {
  const { changes, note } = card.comparison;
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={<CardChange change={changes?.total ?? null} note={note} />}
    >
      <MoneyRing
        slices={card.slices}
        changes={changes}
        total={card.total}
        totalLabel="Received"
        isLarge
      />
      <UnclassifiedNote
        slices={card.slices}
        leftOut={{ value: -card.unclassifiedOut, direction: 'out' }}
      />
    </CardTile>
  );
}

/** IncomeByCategory's declaration: its empty line and how it is drawn. */
export const INCOME_BY_CATEGORY_CARD: CardDeclaration<Card> = {
  empty: (when) => `No income ${when} to break down by Category.`,
  notice: ({ comparison }) => <EmptyCardChange change={comparison.changes?.total ?? null} />,
  draw: (props) => <IncomeByCategoryCard {...props} />,
};
