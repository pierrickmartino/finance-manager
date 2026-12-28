'use client';

import type { CapitalMovementsCard as Card } from '@/lib/analytics/cards';
import { CapitalBars } from './capital-bars';
import { CapitalList } from './capital-list';
import { CardChange } from './card-change';
import type { CardProps } from './card-declaration';
import { CardTile } from './card-tile';

/**
 * Capital movements (GLOSSARY): its bars by Interval, then money out by Category, money in (when
 * there is any) and the net, each opening its Drill-down. Amounts are positive under their
 * direction's name; only the net is signed, as the Profit and loss's Capital is, and is neither
 * good nor bad, so it takes no colour.
 */
export function CapitalMovementsCard({ card, className, titleAside }: CardProps<Card>) {
  const { changes, note } = card.comparison;
  return (
    <CardTile
      id={card.id}
      card={card}
      className={className}
      titleAside={titleAside}
      header={<CardChange change={changes?.net ?? null} note={note} name="Net" />}
    >
      <CapitalBars intervals={card.intervals} series={card.series} />
      <CapitalList card={card} />
    </CardTile>
  );
}
