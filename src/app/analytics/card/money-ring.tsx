'use client';

import { useFormatter } from '@/components/formatter-provider';
import type { LinkedTotal, RingChanges } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import { useMoney } from './marks';
import { DonutRing } from './ring';

interface MoneyRingProps {
  slices: RingSlice[];
  total: LinkedTotal;
  /** Its parts' changes against the Comparison period; null when not compared. */
  changes: RingChanges | null;
  isLarge?: boolean;
  /** What the hole names its total: "Total" unless said. */
  totalLabel?: string;
  /**
   * Its amounts are money out, booked negative: shown the other way round, spending positive
   * as the Profit and loss's Expense reads, so a refund outweighing its spending reads negative.
   * Its parts are drawn in money out's reds.
   */
  isOutflow?: boolean;
}

/** The ring with its amounts formatted in the whole Base currency, as every Card's figures are. */
export function MoneyRing({ isOutflow = false, ...props }: MoneyRingProps) {
  const money = useMoney();
  const fmt = useFormatter();
  const signed = (minor: number) => (isOutflow ? 0 - minor : minor);
  return (
    <DonutRing
      {...props}
      direction={isOutflow ? 'out' : 'in'}
      money={(minor) => money(signed(minor))}
      bareMoney={(minor) => fmt.amount(signed(minor), { isWhole: true })}
    />
  );
}
