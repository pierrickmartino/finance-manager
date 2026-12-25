import { z } from 'zod';
import { BASE_CURRENCY } from '@/lib/currency';
import { FIRST_TAX_YEAR, taxYearDates, yearOf, type TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { isoDate } from '../fx/constants';
import { loadCategorisedAmounts, partitionMortgageInterest, toTaxAmount } from './amounts';
import { checkStatementBalances, listAccountsInYear } from './accounts-in-year';
import {
  balanceCurrencies,
  readTaxBalances,
  readTaxHoldings,
  type TaxBalances,
  type TaxHoldings,
} from './balances';
import { loadMoneyInto3a, readContributions, type Contributions } from './contributions';
import { readTaxGroupTotals, type TaxGroupTotal } from './group-totals';
import { loadTaxRates } from './rates';

/**
 * The Tax file of one Tax year (GLOSSARY, ADR-0057), worked out from the current data. The page,
 * its print view and its exports all read this.
 *
 * Its sections stand in the page's order: problems, Tax groups, Categories with no Tax group,
 * Mortgage interest, 3a contributions, balances, debts, Real Estate, then the rates used.
 */
export interface TaxFile extends TaxYearDates, TaxBalances, TaxHoldings {
  year: number;
  /** Every Tax group, by name, also one with nothing in the year. */
  taxGroups: TaxGroupTotal[];
  contributions: Contributions;
  rates: TaxFileRates;
}

/** What the reader is told about the rates used. */
export interface TaxFileRates {
  /** Currencies of the year's amounts and balances with no Tax FX rate: these take the app's FX rates. */
  fxRateCurrencies: string[];
}

const taxFileInput = z
  .object({ year: z.int().min(FIRST_TAX_YEAR), today: isoDate })
  .refine(({ year, today }) => year <= yearOf(today), {
    path: ['year'],
    error: 'This Tax year has not begun',
  });

export type TaxFileInput = z.input<typeof taxFileInput>;

/** Reads the whole Tax file of a Tax year as `today` sees it. */
export async function readTaxFile(ctx: ServiceContext, input: TaxFileInput): Promise<TaxFile> {
  const { year, today } = parseInput(taxFileInput, input);
  const dates = taxYearDates(year, today);
  const [native, into3a, accounts] = await Promise.all([
    loadCategorisedAmounts(ctx, dates),
    loadMoneyInto3a(ctx, dates),
    listAccountsInYear(ctx, dates),
  ]);
  const converted = [...native, ...into3a.contributions];
  const currencies = [
    ...new Set([...converted.map(({ currency }) => currency), ...balanceCurrencies(accounts)]),
  ]
    .filter((currency) => currency !== BASE_CURRENCY)
    .toSorted();
  const [rates, statements, holdings] = await Promise.all([
    loadTaxRates(ctx, { ...dates, currencies }),
    checkStatementBalances(ctx, accounts, dates),
    readTaxHoldings(ctx, dates.to),
  ]);
  const { mortgageInterest, others } = partitionMortgageInterest(
    native.map((amount) => toTaxAmount(amount, rates)),
  );

  return {
    year,
    ...dates,
    // Mortgage interest leaves the Tax groups with the section that will list it instead.
    taxGroups: await readTaxGroupTotals(ctx, [...others, ...mortgageInterest]),
    contributions: await readContributions(ctx, dates, {
      contributions: into3a.contributions.map((amount) => toTaxAmount(amount, rates)),
      others: into3a.others,
    }),
    ...readTaxBalances(accounts, statements, { to: dates.to, rates }),
    ...holdings,
    rates: { fxRateCurrencies: currencies },
  };
}
