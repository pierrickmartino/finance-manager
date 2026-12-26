import { z } from 'zod';
import { BASE_CURRENCY } from '@/lib/currency';
import { FIRST_TAX_YEAR, taxYearDates, yearOf, type TaxYearDates } from '@/lib/tax/year';
import { listAccounts } from '../accounts';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { isoDate } from '../fx/constants';
import { loadCategorisedAmounts, toTaxAmount, type NativeTaxAmount } from './amounts';
import { loadMoneyInto3a, type MoneyInto3a } from './contributions';
import { countAmounts, type CountedAmounts, type CountingNames } from './counted-in';
import { loadMortgagesWithTranches } from './mortgage-interest';
import { loadTaxRates } from './rates';
import { loadTaxFxRates, type TaxFxRates } from './tax-fx-rates';
import { listCategoryMarks } from './tax-groups';

const taxYearInput = z
  .object({ year: z.int().min(FIRST_TAX_YEAR), today: isoDate })
  .refine(({ year, today }) => year <= yearOf(today), {
    path: ['year'],
    error: 'This Tax year has not begun',
  });

export type TaxYearInput = z.input<typeof taxYearInput>;

/** Every amount the Tax file counts in one Tax year, under the totals that count it. */
export interface TaxYearAmounts {
  year: number;
  dates: TaxYearDates;
  counted: CountedAmounts;
  /** What they are counted in: every Category, Account and Mortgage. */
  names: CountingNames;
  /** The money into a 3a that is no 3a contribution, and counts nowhere. */
  notCounted: MoneyInto3a['others'];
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
  const [categorised, into3a, names, taxFxRates] = await Promise.all([
    loadCategorisedAmounts(ctx, dates),
    loadMoneyInto3a(ctx, dates),
    loadCountingNames(ctx),
    loadTaxFxRates(ctx, year),
  ]);
  const converted = [...categorised, ...into3a.contributions];
  const foreignCurrencies = [...new Set(converted.map(({ currency }) => currency))]
    .filter((currency) => currency !== BASE_CURRENCY)
    .toSorted();
  const rates = await loadTaxRates(ctx, { ...dates, currencies: foreignCurrencies, taxFxRates });
  const inChf = (amounts: readonly NativeTaxAmount[]) =>
    amounts.map((amount) => toTaxAmount(amount, rates));
  return {
    year,
    dates,
    counted: countAmounts(
      { categorised: inChf(categorised), contributions: inChf(into3a.contributions) },
      names,
    ),
    names,
    notCounted: into3a.others,
    foreignCurrencies,
    taxFxRates,
  };
}

async function loadCountingNames(ctx: ServiceContext): Promise<CountingNames> {
  const [categories, accounts, mortgages] = await Promise.all([
    listCategoryMarks(ctx),
    listAccounts(ctx),
    loadMortgagesWithTranches(ctx),
  ]);
  return { categories, accounts, mortgages };
}
