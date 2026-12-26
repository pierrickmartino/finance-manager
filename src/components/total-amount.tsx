import type { ReactElement } from 'react';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { RollingAmount } from './rolling-amount';

interface TotalAmountProps {
  /** In minor units; null when there is nothing to add up. */
  minor: number | null;
  currency?: string;
  /** False where the Currency is said once, above the figures. */
  hasCurrencyCode?: boolean;
  fmt: Formatter;
  /** Rolls its digits to a new value: a figure that changes in place. */
  isRolling?: boolean;
}

/**
 * A total (docs/design-system.md, Figures): in whole units, its cents a hover away. A single
 * balance and a Transaction keep theirs in sight, so they use `fmt.amount`.
 */
export function TotalAmount({
  minor,
  currency = BASE_CURRENCY,
  hasCurrencyCode = true,
  fmt,
  isRolling = false,
}: TotalAmountProps): ReactElement {
  if (minor === null) return <span>—</span>;
  const text = fmt.amount(minor, { currency, hasCurrencyCode, isWhole: true });
  return (
    <span title={fmt.amount(minor, { currency })}>
      {isRolling ? <RollingAmount text={text} /> : text}
    </span>
  );
}
