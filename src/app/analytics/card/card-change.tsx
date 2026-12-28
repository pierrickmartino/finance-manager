'use client';

import { useFormatter } from '@/components/formatter-provider';
import type { AmountChange, GoneChanges, TotalChange } from '@/lib/analytics/cards';
import type { Formatter } from '@/lib/format';
import { ChangeLine, toneOf } from '../key-figure-change';

/**
 * How a breakdown by Category (Income by Category, Spending by Category, Capital movements) says
 * its changes against the Comparison period (docs/design-system/charts.md, "Changes in a breakdown").
 */

interface CardChangeProps {
  /** The Card's own change; null when not compared. */
  change: TotalChange | null;
  /** Why it is not compared, when there is something to say. */
  note: string | null;
  /** What the change is of, when the Card's title doesn't say: "Net". */
  name?: string;
}

/** Under the Card's title: its own change and the dates compared with, or why there is none. */
export function CardChange({ change, note, name }: CardChangeProps) {
  const fmt = useFormatter();
  if (!change) return note && <p className="text-sm text-muted">{note}</p>;
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
      {name && <span className="text-muted">{name}</span>}
      <ChangeLine change={change} fmt={fmt} />
    </p>
  );
}

/** The same above an empty Card's quiet line: said only when it had money then. */
export function EmptyCardChange({ change, name }: Pick<CardChangeProps, 'change' | 'name'>) {
  return change && change.amount !== 0 ? (
    <CardChange change={change} note={null} name={name} />
  ) : null;
}

/** A row's change as text: signed, whole, without the Currency its Card names. */
export function rowChangeText(change: AmountChange, fmt: Formatter): string {
  return change.amount === 0 ? '±0' : fmt.amount(change.amount, { isWhole: true, hasPlus: true });
}

/** The change as a row's accessible name ends with it: ", change +500"; nothing when not compared. */
export const spokenChange = (change: AmountChange | undefined, fmt: Formatter): string =>
  change ? `, change ${rowChangeText(change, fmt)}` : '';

/** A row's change beside its amount. */
export function RowChange({ change }: { change: AmountChange }) {
  const fmt = useFormatter();
  return (
    <span className={`min-w-14 text-right text-xs tabular-nums ${toneOf(change.isGood)}`}>
      {rowChangeText(change, fmt)}
    </span>
  );
}

/**
 * The last row of a list: what had money over the Comparison period and has none now, together, so
 * the rows' changes add up to the total's. Its tooltip names each.
 */
export function GoneRow({ gone }: { gone: GoneChanges }) {
  const fmt = useFormatter();
  const { parts, change } = gone;
  if (parts.length === 0) return null;
  const names = parts.map((part) => `${part.label} ${rowChangeText(part.change, fmt)}`);
  return (
    <li
      title={names.join('\n')}
      className="grid grid-cols-[1fr_auto_auto] items-baseline gap-2 px-2 py-1.5 text-sm text-muted pointer-coarse:py-3"
    >
      <span>
        None now ({parts.length})<span className="sr-only">: {names.join(', ')}</span>
      </span>
      <RowChange change={change} />
      {/* The shares' column, left blank: the changes stay under each other. */}
      <span aria-hidden className="w-9" />
    </li>
  );
}
