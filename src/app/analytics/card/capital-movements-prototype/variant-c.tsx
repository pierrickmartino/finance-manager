'use client';

import { useFormatter } from '@/components/formatter-provider';
import type { CapitalChanges, CapitalMovementsCard } from '@/lib/analytics/cards';
import { ChangeLine } from '../../key-figure-change';
import { CapitalBars } from '../capital-bars';
import type { CardProps } from '../card-declaration';
import { CardTile } from '../card-tile';
import { useMoney } from '../marks';
import { RowFrame } from './row-frame';
import { DIRECTION_NAMES, rowsOf, type MovementRow } from './rows';

interface Step {
  row: MovementRow;
  /** What it does to the net: more money out lowers it. */
  effect: number;
  from: number;
  to: number;
}

/** The rows, the largest effect first, each starting where the one before ended. */
function stepsOf(rows: MovementRow[], start: number): Step[] {
  const effects = rows
    .map((row) => ({ row, effect: row.direction === 'out' ? 0 - row.change : row.change }))
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return effects.map(({ row, effect }, i) => {
    const from = effects.slice(0, i).reduce((sum, step) => sum + step.effect, start);
    return { row, effect, from, to: from + effect };
  });
}

/**
 * PROTOTYPE C, "Bridge": the list is the comparison itself. It walks from the net then to the net
 * now, one floating step per Category, the largest first.
 */
export function VariantC({
  card,
  changes,
  ...frame
}: CardProps<CapitalMovementsCard> & { changes: CapitalChanges }) {
  const fmt = useFormatter();
  const net = card.net.value ?? 0;
  const netThen = net - changes.net.amount;
  const steps = stepsOf([...rowsOf(card, changes, 'out'), ...rowsOf(card, changes, 'in')], netThen);
  const reached = [0, net, netThen, ...steps.map(({ to }) => to)];
  const low = Math.min(...reached);
  const span = Math.max(...reached) - low || 1;
  const at = (minor: number) => ((minor - low) / span) * 100;
  return (
    <CardTile
      {...frame}
      id={card.id}
      card={card}
      header={<p className="text-sm text-muted">What moved the net, {changes.net.label}</p>}
    >
      <CapitalBars intervals={card.intervals} series={card.series} />
      <div className="flex flex-col text-sm">
        <NetRow name="Net then" value={netThen} at={at} color="var(--color-faint)" />
        {steps.map(({ row, effect, from, to }) => (
          <RowFrame
            key={row.id}
            href={row.href}
            label={row.fullName}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md px-2 py-1.5 @lg:grid-cols-[12rem_minmax(0,1fr)_6.5rem]"
          >
            <span className="min-w-0">
              <span className="block truncate">{row.name}</span>
              <span className="block truncate text-xs text-muted tabular-nums">
                {DIRECTION_NAMES[row.direction]} {fmt.amount(row.then, { isWhole: true })} →{' '}
                {fmt.amount(row.now, { isWhole: true })}
              </span>
            </span>
            <Span from={at(from)} to={at(to)} zero={at(0)} color={row.color} />
            <span className="text-right tabular-nums">
              {effect === 0 ? '±0' : fmt.amount(effect, { isWhole: true, hasPlus: true })}
            </span>
          </RowFrame>
        ))}
        <div className="mt-1 border-t border-rule-strong pt-1">
          <NetRow
            name="Net now"
            value={net}
            at={at}
            color="var(--color-ink-soft)"
            href={card.net.href}
          />
          <p className="px-2 text-right">
            <ChangeLine change={changes.net} fmt={fmt} isLabelHidden />
          </p>
        </div>
      </div>
    </CardTile>
  );
}

interface NetRowProps {
  name: string;
  value: number;
  at: (minor: number) => number;
  color: string;
  href?: string;
}

function NetRow({ name, value, at, color, href }: NetRowProps) {
  const money = useMoney();
  return (
    <RowFrame
      href={href ?? null}
      label={`${name} ${money(value)}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md px-2 py-1.5 font-semibold @lg:grid-cols-[12rem_minmax(0,1fr)_6.5rem]"
    >
      <span>{name}</span>
      <Span from={at(0)} to={at(value)} zero={at(0)} color={color} />
      <span className="text-right tabular-nums">{money(value)}</span>
    </RowFrame>
  );
}

interface SpanProps {
  from: number;
  to: number;
  zero: number;
  color: string;
}

/** A bar between two places of the walk, over the zero line. */
function Span({ from, to, zero, color }: SpanProps) {
  return (
    <span
      aria-hidden
      className="relative order-last col-span-full h-4 @lg:order-none @lg:col-span-1"
    >
      <span className="absolute -inset-y-1.5 w-px bg-rule-strong" style={{ left: `${zero}%` }} />
      <span
        className="absolute inset-y-0.5 min-w-0.5"
        style={{
          left: `${Math.min(from, to)}%`,
          width: `${Math.abs(to - from)}%`,
          backgroundColor: color,
        }}
      />
    </span>
  );
}
