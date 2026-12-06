'use client';

import type { LinkedTotal } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import { useMoney } from './marks';
import { DonutRing } from './ring';

interface MoneyRingProps {
  slices: RingSlice[];
  total: LinkedTotal;
  isLarge?: boolean;
  /** What the hole names its total: "Total" unless said. */
  totalLabel?: string;
  /**
   * Its amounts are money out, booked negative: shown the other way round, spending positive
   * as the Profit and loss's Expense reads, so a refund outweighing its spending reads negative.
   */
  isOutflow?: boolean;
}

/** The ring with its amounts formatted in the whole Base currency, as every Card's figures are. */
export function MoneyRing({ isOutflow = false, ...props }: MoneyRingProps) {
  const money = useMoney();
  return <DonutRing {...props} money={isOutflow ? (minor) => money(-minor) : money} />;
}
