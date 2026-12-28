'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import type {
  CapitalDirection,
  CapitalDirectionChanges,
  CapitalMovementsCard as Card,
  CapitalSeries,
  LinkedTotal,
} from '@/lib/analytics/cards';
import { CapitalBars } from './capital-bars';
import type { CardProps } from './card-declaration';
import { CardChange, GoneRow, RowChange, spokenChange } from './card-change';
import { CardTile } from './card-tile';
import { flowTone } from './flow-tones';
import { useMoney } from './marks';
import { ownName, percent } from './part-words';

/**
 * Capital movements (GLOSSARY): its bars by Interval, then money out by Category, money in (when
 * there is any) and the net, each opening its Drill-down. Amounts are positive under their
 * direction's name; only the net is signed, as the Profit and loss's Capital is, and is neither
 * good nor bad, so it takes no colour.
 */
export function CapitalMovementsCard({ card, className, titleAside }: CardProps<Card>) {
  const money = useMoney();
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
      <div className="flex flex-col gap-3">
        <DirectionList
          name="Money out"
          direction="out"
          total={card.out}
          changes={changes?.out}
          series={card.series}
        />
        <DirectionList
          name="Money in"
          direction="in"
          total={card.in}
          changes={changes?.in}
          series={card.series}
        />
        <Link
          href={card.net.href}
          className={`flex items-baseline justify-between gap-3 border-t border-rule-strong px-2 pt-2 text-sm font-semibold pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
        >
          <span>Net</span>
          <span className="tabular-nums">{money(card.net.value ?? 0)}</span>
        </Link>
      </div>
    </CardTile>
  );
}

interface DirectionListProps {
  name: string;
  direction: CapitalDirection;
  total: LinkedTotal;
  series: readonly CapitalSeries[];
  /** Against the Comparison period; undefined when not compared. */
  changes: CapitalDirectionChanges | undefined;
}

/** One direction: its total beside its name, then a row per Category with its amount, change and share. */
function DirectionList({ name, direction, total, series, changes }: DirectionListProps) {
  const money = useMoney();
  const fmt = useFormatter();
  if (!total.value && !changes?.total.amount) return null;
  return (
    <div>
      <Link
        href={total.href}
        className={`flex items-baseline justify-between gap-3 px-2 py-1 pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
      >
        <span className={GROUP_LABEL_CLASS}>{name}</span>
        <span className="flex items-baseline gap-2">
          <span className="text-sm font-medium tabular-nums">{money(total.value ?? 0)}</span>
          {changes && <RowChange change={changes.total} />}
        </span>
      </Link>
      <ul aria-label={name}>
        {series.map((item) => {
          const flow = item[direction];
          if (!flow) return null;
          const change = changes?.parts[item.key];
          const amount = fmt.amount(flow.total, { isWhole: true });
          return (
            <li key={item.key}>
              <Link
                href={flow.href}
                title={item.label}
                aria-label={`${item.label} ${amount} ${percent(flow.share)}${spokenChange(change, fmt)}`}
                className={`grid ${change ? 'grid-cols-[auto_1fr_auto_auto_auto]' : 'grid-cols-[auto_1fr_auto_auto]'} items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sunken pointer-coarse:py-3`}
              >
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: flowTone(direction, item.slot) }}
                />
                <span className="truncate">{ownName(item.label)}</span>
                <span className="tabular-nums">{amount}</span>
                {change && <RowChange change={change} />}
                <span className="w-9 text-right text-muted tabular-nums">
                  {percent(flow.share)}
                </span>
              </Link>
            </li>
          );
        })}
        {changes && <GoneRow gone={changes.gone} />}
      </ul>
    </div>
  );
}
