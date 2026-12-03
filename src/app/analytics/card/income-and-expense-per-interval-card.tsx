import type { ReactNode } from 'react';
import type { IncomeAndExpensePerIntervalCard as Card } from '@/lib/analytics/cards';
import { CardTile } from './card-tile';
import { GroupedBars } from './grouped-bars';

/**
 * Income and expense per interval (ADR-0022): its grouped bars on a value axis, the average
 * Profit a line across them. Every figure reads from the chart, so it has no lead or facts.
 */
export function IncomeAndExpensePerIntervalCard({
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
      <GroupedBars intervals={card.intervals} average={card.averageProfit} />
    </CardTile>
  );
}
