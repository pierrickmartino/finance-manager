import type { IncomeAndExpensePerIntervalCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { GroupedBars } from './grouped-bars';

/**
 * Income and expense per interval (ADR-0022): its grouped bars on a value axis, the average
 * Profit a line across them. Every figure reads from the chart, so it has no lead or facts.
 */
export function IncomeAndExpensePerIntervalCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <GroupedBars intervals={card.intervals} average={card.averageProfit} />
    </CardTile>
  );
}

/** IncomeAndExpensePerInterval's declaration: its empty line and how it is drawn. */
export const INCOME_AND_EXPENSE_PER_INTERVAL_CARD: CardDeclaration<Card> = {
  empty: (when) => `No income or expense ${when} to split by interval.`,
  draw: (props) => <IncomeAndExpensePerIntervalCard {...props} />,
};
