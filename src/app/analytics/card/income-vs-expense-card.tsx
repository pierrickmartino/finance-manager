import type { CSSProperties } from 'react';
import { CARD_TILE_CLASS, PLACEHOLDER_CLASS } from '@/components/surface';
import type { IncomeVsExpenseCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { SectionTitle } from '../section-title';
import { CardTile } from './card-tile';
import { FlowAreas, FlowSwatches } from './flow-areas';

/**
 * Income vs. expense (ADR-0020): its two areas alone, its legend at the right under its Period,
 * each series with its total over the stretch (where its line ends), with no lead or facts.
 */
export function IncomeVsExpenseCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={<FlowSwatches className="mt-1 justify-end" last={card.points.at(-1)} />}
    >
      <FlowAreas points={card.points} hasLegendElsewhere />
    </CardTile>
  );
}

/** The two areas its placeholder hints at: income behind, expense in front. */
const AREA_HILLS = [
  {
    clipPath: 'polygon(0 70%, 20% 45%, 40% 50%, 60% 25%, 80% 30%, 100% 10%, 100% 100%, 0 100%)',
    className: 'opacity-60',
  },
  {
    clipPath: 'polygon(0 85%, 20% 65%, 40% 72%, 60% 50%, 80% 58%, 100% 40%, 100% 100%, 0 100%)',
    className: '',
  },
];

/** Its height while loading, in px, where Cards read as one column: about a chart Card's. */
const PLACEHOLDER_HEIGHT_PX = 340;

/**
 * Income vs. expense while its query runs: its real name, the legend's line, and two quiet
 * overlapping hills, as tall as the Card will be, so the page doesn't jump when it arrives.
 */
export function IncomeVsExpensePlaceholder({ name }: { name: string }) {
  return (
    <section
      aria-label={name}
      aria-busy="true"
      className={`${CARD_TILE_CLASS} flex h-(--placeholder-height) flex-col gap-4 overflow-hidden lg:h-full`}
      style={{ '--placeholder-height': `${PLACEHOLDER_HEIGHT_PX}px` } as CSSProperties}
    >
      <div>
        <SectionTitle level="h3">{name}</SectionTitle>
        <div className={`${PLACEHOLDER_CLASS} mt-1.5 mb-0.5 ml-auto h-4 w-1/3`} />
        <span className="sr-only">Loading</span>
      </div>
      <div className="relative h-24" data-testid="areas">
        {AREA_HILLS.map((hill) => (
          <div
            key={hill.clipPath}
            className={`${PLACEHOLDER_CLASS} absolute inset-0 rounded-none ${hill.className}`}
            style={{ clipPath: hill.clipPath }}
          />
        ))}
      </div>
    </section>
  );
}

/** IncomeVsExpense's declaration: its empty line and how it is drawn. */
export const INCOME_VS_EXPENSE_CARD: CardDeclaration<Card> = {
  empty: (when) => `No income or expense ${when} to compare.`,
  draw: (props) => <IncomeVsExpenseCard {...props} />,
};
