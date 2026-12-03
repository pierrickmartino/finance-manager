import type { ReactNode } from 'react';
import type { ProfitPerIntervalCard as Card } from '@/lib/analytics/cards';
import { CardTile } from './card-tile';
import { RankedHeatmapGrid } from './heatmap-grid';

/** Profit per interval: its heatmap alone; its title and rows say what it shows. */
export function ProfitPerIntervalCard({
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
      <RankedHeatmapGrid map={card.heatmap} />
    </CardTile>
  );
}
