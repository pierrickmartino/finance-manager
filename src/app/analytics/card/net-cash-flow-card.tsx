import type { NetCashFlowCard as Card } from '@/lib/analytics/cards';
import type { CardDeclaration, CardProps } from './card-declaration';
import { CARD_LEAD_SIZE_CLASS } from './card-layout';
import { CardTile } from './card-tile';
import { FigureLink } from './figure-link';
import { Amount } from './amount';
import { MonthBars } from './marks';

/**
 * Net cash flow: its best Interval as the lead, a bar per Interval, then its weakest and the
 * average of the complete ones, each opening its Drill-down.
 */
export function NetCashFlowCard({ card, className, titleAside }: CardProps<Card>) {
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={
        <>
          <p className="mt-1 text-sm text-muted">{card.lead.label}</p>
          <p
            data-testid="card-lead"
            className={`font-display tracking-tight tabular-nums ${CARD_LEAD_SIZE_CLASS}`}
          >
            <FigureLink href={card.lead.href}>
              <Amount value={card.lead.value} />
            </FigureLink>
          </p>
        </>
      }
    >
      <MonthBars periods={card.periods} />
      <dl className="grid grid-cols-1 gap-3 border-t border-rule pt-3 @2xs:grid-cols-2 @2xl:grid-cols-3">
        {card.facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs text-muted">{fact.label}</dt>
            <dd className="text-sm tabular-nums">
              <FigureLink href={fact.href}>
                <Amount value={fact.value} />
              </FigureLink>
            </dd>
          </div>
        ))}
      </dl>
    </CardTile>
  );
}

/** NetCashFlow's declaration: its empty line and how it is drawn. */
export const NET_CASH_FLOW_CARD: CardDeclaration<Card> = {
  empty: (when) => `No money came in or went out ${when}.`,
  draw: (props) => <NetCashFlowCard {...props} />,
};
