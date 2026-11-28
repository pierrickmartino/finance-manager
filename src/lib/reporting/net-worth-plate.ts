import type { NetWorthBand } from './net-worth-card';
import type { PeriodValue } from './period-values';

/**
 * What the Net worth card's plate says of one picked point (docs/design-system.md, "Charts";
 * drawn by `overview/net-worth-mark.tsx`): when it stands, Net worth then, and what each
 * Account kind held (loans below zero). Every figure opens its Accounts as of that date, never
 * a Drill-down: balances aren't Transactions.
 */

type Money = (minor: number) => string;

/** One figure on the plate, opening its Accounts as of the point's date. */
export interface NetWorthPlateRow {
  label: string;
  value: string;
  href: string;
}

export interface NetWorthPlate {
  /** "Today" for the running point, its month-end otherwise. */
  heading: string;
  /** Net worth, then each kind with a balance at the point, in band order. */
  rows: NetWorthPlateRow[];
  /** The heading and rows in one sentence, for the plot's live region. */
  sentence: string;
}

/** The plate of point `index` of the Net worth line `points`, over its `bands`. */
export function netWorthPlate(
  points: readonly PeriodValue[],
  bands: readonly NetWorthBand[],
  index: number,
  money: Money,
): NetWorthPlate {
  const point = points[index]!;
  const heading = point.isPartial ? 'Today' : point.label;
  const kinds = bands.flatMap((band) => {
    const at = band.points[index];
    return at && at.value !== 0
      ? [{ label: band.label, value: money(at.value), href: at.href }]
      : [];
  });
  const rows = [{ label: 'Net worth', value: money(point.value), href: point.href }, ...kinds];
  const sentence = `${heading}: ${rows.map((row) => `${row.label} ${row.value}`).join('; ')}`;
  return { heading, rows, sentence };
}
