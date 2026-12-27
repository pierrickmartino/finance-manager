import type { ReactElement } from 'react';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { TAX_FX_RATES_ID } from '@/lib/tax/links';
import type { TaxFile } from '@/server/services/tax';
import { TaxFxRatesForm } from './fx-rates-form';

/** Where the Tax FX rates of the year's foreign Currencies are entered; nothing when it has none. */
export function FxRatesSection({
  file: { year, isToDate, rates },
  fmt,
}: {
  file: TaxFile;
  fmt: Formatter;
}): ReactElement | null {
  if (rates.currencies.length === 0) return null;
  const typed = (rate: string | null) => (rate === null ? '' : fmt.exactRate(rate));
  return (
    <section aria-labelledby={TAX_FX_RATES_ID} className="flex flex-col gap-3">
      <h2 id={TAX_FX_RATES_ID} className={`scroll-mt-4 ${SECTION_TITLE_CLASS}`}>
        Tax FX rates
      </h2>
      <p className="max-w-3xl text-xs text-muted">
        The tax authority’s rates for {year}, in {BASE_CURRENCY} for one unit of the Currency. The
        average rate converts what moved in the year
        {isToDate
          ? '. Balances and debts take today’s FX rate until the year ends.'
          : ', the 31 December rate balances and debts.'}{' '}
        Without a rate, the app’s FX rate is used.
      </p>
      <ul aria-label="Tax FX rates by Currency" className={`${CARD_CLASS} divide-y divide-rule`}>
        {rates.currencies.map(({ currency, average, yearEnd }) => (
          <li key={currency} className="flex flex-col gap-2 px-4 py-3">
            <h3 className="text-sm font-medium">{currency}</h3>
            <TaxFxRatesForm
              // Fields left as typed would otherwise carry over to another Tax year
              key={year}
              year={year}
              currency={currency}
              average={typed(average)}
              yearEnd={isToDate ? null : typed(yearEnd)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
