import type { ProfitPerIntervalCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { RankedHeatmapGrid } from './heatmap-grid';

/** Profit per interval: its heatmap alone; its title and rows say what it shows. */
export function ProfitPerIntervalCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <RankedHeatmapGrid map={card.heatmap} />
    </CardTile>
  );
}

/** ProfitPerInterval's declaration: its empty line and how it is drawn. */
export const PROFIT_PER_INTERVAL_CARD: CardDeclaration<Card> = {
  empty: (when) => `No income, expense or Capital ${when}, so no profit to chart.`,
  draw: (props) => <ProfitPerIntervalCard {...props} />,
};
