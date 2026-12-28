'use client';

import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { CapitalChanges, CapitalMovementsCard } from '@/lib/analytics/cards';
import { CapitalBars } from '../capital-bars';
import { CardChange } from '../card-change';
import type { CardProps } from '../card-declaration';
import { CardTile } from '../card-tile';
import { RowFrame } from './row-frame';
import { DIRECTION_NAMES, rowsOf, type MovementRow } from './rows';

const SUBGRID = 'col-span-full grid grid-cols-subgrid items-baseline';

/**
 * PROTOTYPE A, "Statement": the list becomes one table, Now | Then | Change, so the earlier amount
 * is stated rather than worked out. The share gives up its column.
 */
export function VariantA({
  card,
  changes,
  ...frame
}: CardProps<CapitalMovementsCard> & { changes: CapitalChanges }) {
  const net = { now: card.net.value ?? 0, change: changes.net.amount };
  return (
    <CardTile
      {...frame}
      id={card.id}
      card={card}
      header={<CardChange change={changes.net} note={null} name="Net" />}
    >
      <CapitalBars intervals={card.intervals} series={card.series} />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] gap-x-3 text-sm @lg:gap-x-5">
        <div aria-hidden className={`${SUBGRID} px-2 pb-1 text-right ${GROUP_LABEL_CLASS}`}>
          <span className="col-start-3">Now</span>
          <span>Then</span>
          <span>Change</span>
        </div>
        {(['out', 'in'] as const).map((direction) => {
          const rows = rowsOf(card, changes, direction);
          if (rows.length === 0) return null;
          const now = card[direction].value ?? 0;
          const change = changes[direction].total.amount;
          return (
            <div key={direction} className={`${SUBGRID} mb-2 border-t border-rule pt-1`}>
              <RowFrame
                href={card[direction].href}
                label={DIRECTION_NAMES[direction]}
                className={`${SUBGRID} rounded-md px-2 py-1.5 font-medium`}
              >
                <span className="col-span-2">{DIRECTION_NAMES[direction]}</span>
                <Figures now={now} change={change} />
              </RowFrame>
              {rows.map((row) => (
                <StatementRow key={row.id} row={row} />
              ))}
            </div>
          );
        })}
        <RowFrame
          href={card.net.href}
          label="Net"
          className={`${SUBGRID} border-t border-rule-strong px-2 pt-2 font-semibold`}
        >
          <span className="col-span-2">Net</span>
          <Figures now={net.now} change={net.change} />
        </RowFrame>
      </div>
    </CardTile>
  );
}

function StatementRow({ row }: { row: MovementRow }) {
  return (
    <RowFrame
      href={row.href}
      label={row.fullName}
      className={`${SUBGRID} rounded-md px-2 py-1.5 pointer-coarse:py-3`}
    >
      <span
        aria-hidden
        className="-mr-1 size-2.5 rounded-full @lg:-mr-3"
        style={{ backgroundColor: row.color }}
      />
      <span className="truncate">{row.name}</span>
      <Figures now={row.now} change={row.change} />
    </RowFrame>
  );
}

function Figures({ now, change }: { now: number; change: number }) {
  const fmt = useFormatter();
  const whole = (minor: number) => (minor === 0 ? '–' : fmt.amount(minor, { isWhole: true }));
  return (
    <>
      <span className="text-right tabular-nums">{whole(now)}</span>
      <span className="text-right font-normal text-muted tabular-nums">{whole(now - change)}</span>
      <span className="text-right font-normal tabular-nums">
        {change === 0 ? '±0' : fmt.amount(change, { isWhole: true, hasPlus: true })}
      </span>
    </>
  );
}
