'use client';

import type { ReactNode } from 'react';
import type { NetCashFlowCard as Card } from '@/lib/analytics/cards';
import { CARD_LEAD_SIZE_CLASS } from './card-layout';
import { CardTile } from './card-tile';
import { FigureLink } from './figure-link';
import { MonthBars, useMoney } from './marks';

/** What an average reads when there is nothing to average (GLOSSARY: Period, ADR-0016). */
const NO_AVERAGE = '—';

/**
 * Net cash flow: its best Interval as the lead, a bar per Interval, then its weakest and the
 * average of the complete ones, each opening its Drill-down.
 */
export function NetCashFlowCard({
  card,
  className,
  titleAside,
}: {
  card: Card;
  className?: string;
  titleAside?: ReactNode;
}) {
  const money = useMoney();
  const amount = (value: number | null) => (value === null ? NO_AVERAGE : money(value));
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
            <FigureLink href={card.lead.href}>{amount(card.lead.value)}</FigureLink>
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
              <FigureLink href={fact.href}>{amount(fact.value)}</FigureLink>
            </dd>
          </div>
        ))}
      </dl>
    </CardTile>
  );
}
