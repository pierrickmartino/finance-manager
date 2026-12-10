import type { EurFxRateCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { RateFigures, RateLine } from './rate-line';

/** What the rate is quoted in, under its title. */
export const EUR_FX_RATE_SUBTITLE = 'CHF per 1 EUR';

/**
 * The EUR FX rate (GLOSSARY: EUR FX rate Card): its quote under its title, its start, end and
 * change, then its line by publication day. Half width, so its figures sit in one row.
 */
export function EurFxRateCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={<p className="mt-0.5 text-sm text-muted">{EUR_FX_RATE_SUBTITLE}</p>}
    >
      <RateFigures card={card} />
      <RateLine card={card} />
    </CardTile>
  );
}

/** EurFxRate's declaration: its empty line and how it is drawn. */
export const EUR_FX_RATE_CARD: CardDeclaration<Card> = {
  empty: () => 'No FX rate stored for this Period.',
  draw: (props) => <EurFxRateCard {...props} />,
};
