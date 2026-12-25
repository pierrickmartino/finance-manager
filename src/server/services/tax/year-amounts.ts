import { z } from 'zod';
import { BASE_CURRENCY } from '@/lib/currency';
import { taxYearDates, yearOf, type TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { isoDate } from '../fx/constants';
import {
  loadCategorisedAmounts,
  partitionMortgageInterest,
  toTaxAmount,
  type TaxAmount,
} from './amounts';
import { loadTaxRates } from './rates';

/** The first year a Tax file can be read for: no earlier date is in any Bank's file. */
const FIRST_YEAR = 1900;

const taxYearInput = z
  .object({ year: z.int().min(FIRST_YEAR), today: isoDate })
  .refine(({ year, today }) => year <= yearOf(today), {
    path: ['year'],
    error: 'This Tax year has not begun',
  });

export type TaxYearInput = z.input<typeof taxYearInput>;

/** Every amount with a Category in one Tax year, each in the section that counts it. */
export interface TaxYearAmounts {
  year: number;
  dates: TaxYearDates;
  /** What the Tax groups, and the Categories with none, add up. */
  underCategories: TaxAmount[];
  /** Currencies of the amounts other than CHF. */
  foreignCurrencies: string[];
}

/** Reads the year's amounts once for a whole Tax file, or for one total's Drill-down. */
export async function loadTaxYearAmounts(
  ctx: ServiceContext,
  input: TaxYearInput,
): Promise<TaxYearAmounts> {
  const { year, today } = parseInput(taxYearInput, input);
  const dates = taxYearDates(year, today);
  const native = await loadCategorisedAmounts(ctx, dates);
  const foreignCurrencies = [...new Set(native.map(({ currency }) => currency))]
    .filter((currency) => currency !== BASE_CURRENCY)
    .toSorted();
  const rates = await loadTaxRates(ctx, { ...dates, currencies: foreignCurrencies });
  const { mortgageInterest, others } = partitionMortgageInterest(
    native.map((amount) => toTaxAmount(amount, rates)),
  );
  return {
    year,
    dates,
    // Mortgage interest leaves the Tax groups with the section that will list it instead.
    underCategories: [...others, ...mortgageInterest],
    foreignCurrencies,
  };
}
