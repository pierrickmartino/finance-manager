'use client';

import type { LinkedTotal } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import { useMoney } from './marks';
import { DonutRing } from './ring';

/** The ring with its amounts formatted in the whole Base currency, as every Card's figures are. */
export function MoneyRing(props: { slices: RingSlice[]; total: LinkedTotal; isLarge?: boolean }) {
  const money = useMoney();
  return <DonutRing {...props} money={money} />;
}
