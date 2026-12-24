import { TEXT_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { StaleRatesNotice } from '@/components/stale-rates-notice';
import { EUR_FX_RATE_SUBTITLE, type EurFxRateCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CardTile } from './card-tile';
import { RateFigures, RateLine } from './rate-line';

/** Where FX rates are fetched and their status shown: the Accounts page. */
function AccountsLink() {
  return (
    <Link href="/accounts" className={`touch-target font-medium ${TEXT_LINK_CLASS}`}>
      Go to Accounts
    </Link>
  );
}

/**
 * Why the FX rates are Stale, when they are, in the Accounts page's words, linking there: above
 * the figures, or above the empty line when there are none. A quiet line: Net worth, which the rates
 * convert, says it at the top of the page.
 */
function RateStaleNotice({ card, className = '' }: { card: Card; className?: string }) {
  if (!card.staleReason) return null;
  return (
    <StaleRatesNotice reason={card.staleReason} isQuiet className={`text-sm ${className}`}>
      <AccountsLink />
    </StaleRatesNotice>
  );
}

/**
 * The EUR FX rate (GLOSSARY: EUR FX rate Card): its quote under its title, why the rates are Stale
 * when they are (the Accounts page's notice's reason, linking there), its start, end and change,
 * then its line by publication day. The page's full width: its figures beside its line, over it on a narrow Card.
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
      <RateStaleNotice card={card} />
      <div className="flex flex-col gap-4 @3xl:flex-row @3xl:gap-8">
        <RateFigures card={card} />
        <RateLine card={card} />
      </div>
    </CardTile>
  );
}

/**
 * EurFxRate's declaration: its empty line over its Period, linking to the Accounts page, under its
 * Stale notice, and how it is drawn.
 */
export const EUR_FX_RATE_CARD: CardDeclaration<Card> = {
  empty: (when) => (
    <>
      No FX rate stored {when}. <AccountsLink />
    </>
  ),
  notice: (card) => <RateStaleNotice card={card} className="mt-4" />,
  draw: (props) => <EurFxRateCard {...props} />,
};
