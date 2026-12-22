import type { ProfitPerIntervalCard as Card } from '@/lib/analytics/cards';
import type { IntervalFact } from '@/lib/reporting/interval-facts';
import { Amount } from './amount';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { FigureLink } from './figure-link';
import { HeatmapGrid } from './heatmap-grid';

/**
 * Profit read across the complete Intervals, under the table: the best and the weakest, each
 * opening its cell's Drill-down, then their average. Ruled off from the table, one line on a wide
 * Card and stacked on a narrow one.
 */
function ProfitFacts({ facts }: { facts: IntervalFact[] }) {
  return (
    <dl
      aria-label="Profit across the complete intervals"
      className="grid grid-cols-1 gap-3 border-t border-rule pt-3 @md:grid-cols-3"
    >
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt className="text-xs text-muted">{fact.label}</dt>
          <dd className={`text-sm tabular-nums ${fact.value < 0 ? 'text-negative' : ''}`}>
            <FigureLink href={fact.href}>
              <Amount value={fact.value} />
            </FigureLink>
          </dd>
          {/* It could change the ranking once classified, so the claim carries it. */}
          {fact.leftOut !== 0 && (
            <dd className="text-xs text-warning tabular-nums">
              Leaves out <Amount value={fact.leftOut} /> Unclassified
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/**
 * Profit per interval: its heatmap, then its Profit across the complete Intervals; its title and
 * rows say what it shows.
 */
export function ProfitPerIntervalCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile id={card.id} card={card} className={className} titleAside={titleAside}>
      <HeatmapGrid map={card.heatmap} label={card.name} />
      {card.facts.length > 0 && <ProfitFacts facts={card.facts} />}
    </CardTile>
  );
}

/** ProfitPerInterval's declaration: its empty line and how it is drawn. */
export const PROFIT_PER_INTERVAL_CARD: CardDeclaration<Card> = {
  empty: (when) => `No income, expense or Capital ${when}, so no profit to chart.`,
  draw: (props) => <ProfitPerIntervalCard {...props} />,
};
