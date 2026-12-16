import type { Formatter } from '@/lib/format';
import { BASE_CURRENCY } from '@/server/services/fx/constants';

/** Whole CHF, as every Real Estate amount is shown (ADR-0045): "CHF 1'250'000". */
export function wholeChf(minor: number, fmt: Formatter): string {
  return fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
}
