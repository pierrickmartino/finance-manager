import type { ReactElement } from 'react';
import { INFO_NOTICE_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { TaxFileRates } from '@/server/services/tax';

/** Says that foreign amounts take the app's own FX rates, when the year has any. */
export function FxRateNotice({ rates }: { rates: TaxFileRates }): ReactElement | null {
  if (rates.fxRateCurrencies.length === 0) return null;
  return (
    <p role="status" className={INFO_NOTICE_CLASS}>
      Amounts in {rates.fxRateCurrencies.join(', ')} are converted to {BASE_CURRENCY} at the app’s
      FX rate of their own date, not at the tax authority’s rates.
    </p>
  );
}
