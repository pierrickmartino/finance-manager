import { BASE_CURRENCY } from '@/lib/currency';
import type { TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { toChfMinor } from '../fx/convert';
import { loadRateTable } from '../fx/lookup';
import type { TaxFxRates } from './tax-fx-rates';

/** The rate one amount was converted at. */
export interface UsedRate {
  /** CHF for one unit of the Currency, as exact decimal text. */
  rateToChf: string;
  /**
   * `tax` for the Tax FX rate entered for the year, `fx` for the app's own FX rate, used where there
   * is none, `base` for CHF itself.
   */
  source: 'base' | 'fx' | 'tax';
}

/** An amount's value in CHF minor units and the rate used, both null when there is no rate. */
export interface Conversion {
  chfMinor: number | null;
  rate: UsedRate | null;
}

/** How the Tax file converts to CHF for one Tax year (ADR-0057). */
export interface TaxRates {
  /** Converts what moved on `date`, rounded to the centime. */
  convertFlow(amountMinor: number, currency: string, date: string): Conversion;
  /** Converts a balance at the end of the last day read. A zero balance needs no rate. */
  convertBalance(balanceMinor: number, currency: string): Conversion;
}

interface TaxRatesScope extends Pick<TaxYearDates, 'from' | 'to' | 'isToDate'> {
  /** Those to convert from. */
  currencies: string[];
  /** The Tax FX rates entered for the year. */
  taxFxRates: ReadonlyMap<string, TaxFxRates>;
}

/**
 * Loads what converting the year's amounts and balances takes: the average rate for what moved, the
 * 31 December rate for balances, and for want of either the FX rate of the amount's own date. While
 * the year is running its balances are today's, so they always take today's FX rate.
 */
export async function loadTaxRates(
  ctx: ServiceContext,
  { from, to, isToDate, currencies, taxFxRates }: TaxRatesScope,
): Promise<TaxRates> {
  const fxRates = await loadRateTable(ctx, { currencies, from, to });
  const convertAt = (
    taxFxRate: string | null | undefined,
    amountMinor: number,
    currency: string,
    date: string,
  ): Conversion => {
    if (taxFxRate) {
      return {
        chfMinor: toChfMinor(amountMinor, currency, taxFxRate),
        rate: { rateToChf: taxFxRate, source: 'tax' },
      };
    }
    const value = fxRates.toChf(amountMinor, currency, date);
    if (!value) return { chfMinor: null, rate: null };
    return {
      chfMinor: value.amountMinor,
      rate: {
        rateToChf: value.rate.rateToChf,
        source: currency === BASE_CURRENCY ? 'base' : 'fx',
      },
    };
  };
  return {
    convertFlow: (amountMinor, currency, date) =>
      convertAt(taxFxRates.get(currency)?.average, amountMinor, currency, date),
    convertBalance(balanceMinor, currency) {
      const yearEnd = isToDate ? null : taxFxRates.get(currency)?.yearEnd;
      const conversion = convertAt(yearEnd, balanceMinor, currency, to);
      return balanceMinor === 0 ? { ...conversion, chfMinor: 0 } : conversion;
    },
  };
}
