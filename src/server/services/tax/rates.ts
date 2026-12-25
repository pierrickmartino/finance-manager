import { BASE_CURRENCY } from '@/lib/currency';
import type { TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx/lookup';

/** The rate one amount was converted at. */
export interface UsedRate {
  /** CHF for one unit of the Currency, as exact decimal text. */
  rateToChf: string;
  /** `base` for CHF itself, `fx` for the app's own FX rate, used until a Tax FX rate is entered. */
  source: 'base' | 'fx';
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

/** Loads what converting the year's amounts and balances takes, at the FX rate of their own date. */
export async function loadTaxRates(
  ctx: ServiceContext,
  { from, to, currencies }: Pick<TaxYearDates, 'from' | 'to'> & { currencies: string[] },
): Promise<TaxRates> {
  const fxRates = await loadRateTable(ctx, { currencies, from, to });
  const convertOn = (amountMinor: number, currency: string, date: string): Conversion => {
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
    convertFlow: convertOn,
    convertBalance(balanceMinor, currency) {
      const conversion = convertOn(balanceMinor, currency, to);
      return balanceMinor === 0 ? { ...conversion, chfMinor: 0 } : conversion;
    },
  };
}
