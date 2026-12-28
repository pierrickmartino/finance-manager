'use client';

import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { CapitalChanges, CapitalMovementsCard } from '@/lib/analytics/cards';
import { CapitalBars } from '../capital-bars';
import { CardChange } from '../card-change';
import type { CardProps } from '../card-declaration';
import { CardTile } from '../card-tile';
import { useMoney } from '../marks';
import { RowFrame } from './row-frame';
import { DIRECTION_NAMES, rowsOf, type MovementRow } from './rows';

/**
 * PROTOTYPE B, "Track": each Category is a line from where it stood (hollow) to where it stands
 * (filled), all on one scale, so the change is a length and a direction. No change figure in the row.
 */
export function VariantB({
  card,
  changes,
  ...frame
}: CardProps<CapitalMovementsCard> & { changes: CapitalChanges }) {
  const money = useMoney();
  const lists = (['out', 'in'] as const).map((direction) => ({
    direction,
    rows: rowsOf(card, changes, direction),
  }));
  const top = Math.max(1, ...lists.flatMap(({ rows }) => rows.flatMap((r) => [r.now, r.then])));
  return (
    <CardTile
      {...frame}
      id={card.id}
      card={card}
      header={<CardChange change={changes.net} note={null} name="Net" />}
    >
      <CapitalBars intervals={card.intervals} series={card.series} />
      <div className="flex flex-col gap-4">
        <p aria-hidden className="flex items-center gap-4 px-2 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-muted" /> Then
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-muted" /> Now
          </span>
          <span className="ml-auto tabular-nums">Scale 0 – {money(top)}</span>
        </p>
        {lists.map(({ direction, rows }) => {
          if (rows.length === 0) return null;
          const now = card[direction].value ?? 0;
          return (
            <div key={direction}>
              <p className="flex items-baseline justify-between px-2 pb-1">
                <span className={GROUP_LABEL_CLASS}>{DIRECTION_NAMES[direction]}</span>
                <span className="text-sm tabular-nums">
                  <span className="text-xs text-muted">
                    then {money(now - changes[direction].total.amount)}, now{' '}
                  </span>
                  <span className="font-medium">{money(now)}</span>
                </span>
              </p>
              {rows.map((row) => (
                <TrackRow key={row.id} row={row} top={top} />
              ))}
            </div>
          );
        })}
        <p className="flex items-baseline justify-between border-t border-rule-strong px-2 pt-2 text-sm font-semibold tabular-nums">
          <span>Net</span>
          <span>{money(card.net.value ?? 0)}</span>
        </p>
      </div>
    </CardTile>
  );
}

function TrackRow({ row, top }: { row: MovementRow; top: number }) {
  const fmt = useFormatter();
  const whole = (minor: number) => fmt.amount(minor, { isWhole: true });
  const at = (minor: number) => (minor / top) * 100;
  const start = Math.min(at(row.now), at(row.then));
  return (
    <RowFrame
      href={row.href}
      label={`${row.fullName}: then ${whole(row.then)}, now ${whole(row.now)}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md px-2 py-2 text-sm @lg:grid-cols-[9.5rem_minmax(0,1fr)_4.5rem]"
    >
      <span className="truncate">{row.name}</span>
      {/* Half a dot's room at each end, so 0 and the largest stay inside. */}
      <span
        aria-hidden
        className="relative order-last col-span-full mx-1.5 h-3 @lg:order-none @lg:col-span-1"
      >
        <span className="absolute inset-x-0 top-1/2 h-px bg-rule" />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2"
          style={{
            left: `${start}%`,
            width: `${Math.abs(at(row.now) - at(row.then))}%`,
            backgroundColor: row.color,
            opacity: 0.55,
          }}
        />
        <span
          className="absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 bg-surface"
          style={{ left: `${at(row.then)}%`, borderColor: 'var(--color-muted)' }}
        />
        <span
          className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full"
          style={{ left: `${at(row.now)}%`, backgroundColor: row.color }}
        />
      </span>
      <span className="text-right tabular-nums">{row.now === 0 ? 'none' : whole(row.now)}</span>
    </RowFrame>
  );
}
