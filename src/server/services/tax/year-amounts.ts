import { z } from 'zod';
import { BASE_CURRENCY } from '@/lib/currency';
import { FIRST_TAX_YEAR, taxYearDates, yearOf, type TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { isoDate } from '../fx/constants';
import {
  loadCategorisedAmounts,
  partitionMortgageInterest,
  toTaxAmount,
  type TaxAmount,
} from './amounts';
import { loadMoneyInto3a, type MoneyInto3a } from './contributions';
import { loadTaxRates } from './rates';
import { loadTaxFxRates, type TaxFxRates } from './tax-fx-rates';

const taxYearInput = z
  .object({ year: z.int().min(FIRST_TAX_YEAR), today: isoDate })
  .refine(({ year, today }) => year <= yearOf(today), {
    path: ['year'],
    error: 'This Tax year has not begun',
  });

export type TaxYearInput = z.input<typeof taxYearInput>;

/** Every amount the Tax file counts in one Tax year, each in the section that counts it. */
export interface TaxYearAmounts {
  year: number;
  dates: TaxYearDates;
  /** What the Tax groups, and the Categories with none, add up. */
  underCategories: TaxAmount[];
  /** The Expense amounts naming a Tranche: in no Tax group, whatever their Category's mark. */
  mortgageInterest: TaxAmount[];
  /** The 3a contributions, and the other money into a 3a, which counts nowhere. */
  into3a: { contributions: TaxAmount[]; others: MoneyInto3a['others'] };
  /** Currencies of the amounts other than CHF. */
  foreignCurrencies: string[];
  /** The Tax FX rates entered for the year, by Currency. */
  taxFxRates: ReadonlyMap<string, TaxFxRates>;
}

/** Reads the year's amounts once for a whole Tax file, or for one total's Drill-down. */
export async function loadTaxYearAmounts(
  ctx: ServiceContext,
  input: TaxYearInput,
): Promise<TaxYearAmounts> {
  const { year, today } = parseInput(taxYearInput, input);
  const dates = taxYearDates(year, today);
  const [native, into3a, taxFxRates] = await Promise.all([
    loadCategorisedAmounts(ctx, dates),
    loadMoneyInto3a(ctx, dates),
    loadTaxFxRates(ctx, year),
  ]);
  const converted = [...native, ...into3a.contributions];
  const foreignCurrencies = [...new Set(converted.map(({ currency }) => currency))]
    .filter((currency) => currency !== BASE_CURRENCY)
    .toSorted();
  const rates = await loadTaxRates(ctx, {
    ...dates,
    currencies: foreignCurrencies,
    taxFxRates,
  });
  const { mortgageInterest, others } = partitionMortgageInterest(
    native.map((amount) => toTaxAmount(amount, rates)),
  );
  return {
    year,
    dates,
    underCategories: others,
    mortgageInterest,
    into3a: {
      contributions: into3a.contributions.map((amount) => toTaxAmount(amount, rates)),
      others: into3a.others,
    },
    foreignCurrencies,
    taxFxRates,
  };
}
