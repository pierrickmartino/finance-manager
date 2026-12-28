'use client';

import type { LinkedTotal, RingChanges } from '@/lib/analytics/cards';
import { earlierRing } from '@/lib/analytics/ring-comparison';
import type { RingSlice } from '@/lib/reporting/ring';
import { DonutRing } from './ring';
import { ringParts } from './ring-parts';

interface MoneyRingProps {
  slices: RingSlice[];
  total: LinkedTotal;
  /** Its changes against the Comparison period, whose ring they draw; null when not compared. */
  changes: RingChanges | null;
  /** What the hole names its total. */
  totalLabel: string;
  /**
   * Its amounts are money out, booked negative: shown the other way round, spending positive
   * as the Profit and loss's Expense reads, so a refund outweighing its spending reads negative.
   */
  isOutflow?: boolean;
}

/** A breakdown's rings, its amounts turned the way its Card shows them. */
export function MoneyRing({
  slices,
  total,
  changes,
  totalLabel,
  isOutflow = false,
}: MoneyRingProps) {
  const shown = (minor: number) => (isOutflow ? 0 - minor : minor);
  const shownSlices = slices.map((slice) => ({ ...slice, value: shown(slice.value) }));
  const earlier = changes && earlierRing(shownSlices, changes);
  return (
    <DonutRing
      parts={ringParts(shownSlices, changes, earlier)}
      total={{ label: totalLabel, href: total.href, now: shown(total.value ?? 0) }}
      earlierTotal={earlier && earlier.total}
    />
  );
}
