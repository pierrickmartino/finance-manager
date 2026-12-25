import type { Formatter } from '@/lib/format';
import type { UsedRate } from '@/server/services/tax';

/**
 * The rate one amount was converted at and whose it is, as every view of the Tax file words it:
 * "at 0.9512, Tax FX rate". Null for an amount in CHF, which took none.
 */
export function describeUsedRate({ rateToChf, source }: UsedRate, fmt: Formatter): string | null {
  switch (source) {
    case 'base':
      return null;
    case 'tax':
      return `at ${fmt.exactRate(rateToChf)}, Tax FX rate`;
    case 'fx':
      return `at ${fmt.rate(rateToChf)}, FX rate`;
  }
}
