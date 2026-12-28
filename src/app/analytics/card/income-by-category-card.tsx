import type { IncomeByCategoryCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { MoneyRing } from './money-ring';
import { UnclassifiedNote } from './unclassified-note';

/**
 * Income by Category: Spending by Category's twin, drawn as it is so the two compare side by
 * side. The money in still Unclassified counts in its total, and a line under the ring says how
 * much: Received = Income + Unclassified money in. Unclassified money out is left out, and said so.
 */
export function IncomeByCategoryCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <MoneyRing slices={card.slices} total={card.total} totalLabel="Received" isLarge />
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
  draw: (props) => <IncomeByCategoryCard {...props} />,
};
