import type { ReactElement } from 'react';
import type { Formatter } from '@/lib/format';

interface TransactionAmountProps {
  /** Signed, in minor units: money in above zero. */
  minor: number;
  currency: string;
  fmt: Formatter;
  /** False where the Currency is said once, above the amounts. */
  hasCurrencyCode?: boolean;
  /** In its row's own quiet colour, for a row that asks for no reading (one already imported). */
  isQuiet?: boolean;
}

/**
 * The amount of a Transaction, or of a Split line or an Import's row, written one way everywhere
 * (ADR-0059): money in with a plus, in `positive` ("CHF +8'500.00"); money out with its minus, in
 * the text's own colour, as expenses are most rows. In a sentence, `fmt.amount` with `hasPlus`.
 */
export function TransactionAmount({
  minor,
  currency,
  fmt,
  hasCurrencyCode = true,
  isQuiet = false,
}: TransactionAmountProps): ReactElement {
  return (
    <span className={`tabular-nums ${minor > 0 && !isQuiet ? 'text-positive' : ''}`}>
      {fmt.amount(minor, { currency, hasCurrencyCode, hasPlus: true })}
    </span>
  );
}
