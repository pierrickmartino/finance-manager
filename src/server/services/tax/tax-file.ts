import type { TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { loadAccountsAndStatements } from './accounts-in-year';
import { readTaxBalances, type TaxBalances } from './balances';
import { readContributions, type Contributions } from './contributions';
import { readMortgageInterest, type MortgageInterestTotal } from './mortgage-interest';
import { readTaxGroupTotals, type TaxGroupTotals } from './group-totals';
import { findTaxProblems, type TaxProblem } from './problems';
import { loadTaxYearAmounts, type TaxYearInput } from './year-amounts';

/**
 * The Tax file of one Tax year (GLOSSARY, ADR-0057), worked out from the current data. The page,
 * its print view and its exports all read this.
 *
 * Its sections stand in the page's order: problems, Tax groups, Mortgage interest, 3a
 * contributions, balances, debts, Real Estate, then Categories with no Tax group and the rates used.
 */
export interface TaxFile extends TaxYearDates, TaxGroupTotals, TaxBalances {
  year: number;
  /** What is incomplete in the year's data, in `KIND_ORDER`; none of it hides any figure. */
  problems: TaxProblem[];
  /** By Mortgage, those with none left out. */
  mortgageInterest: MortgageInterestTotal[];
  contributions: Contributions;
  rates: TaxFileRates;
}

/** What the reader is told about the rates used. */
export interface TaxFileRates {
  /** Currencies of the year's amounts and balances with no Tax FX rate: these take the app's FX rates. */
  fxRateCurrencies: string[];
}

/** Reads the whole Tax file of a Tax year as `today` sees it. */
export async function readTaxFile(ctx: ServiceContext, input: TaxYearInput): Promise<TaxFile> {
  const { year, dates, underCategories, mortgageInterest, into3a, foreignCurrencies } =
    await loadTaxYearAmounts(ctx, input);
  const held = await loadAccountsAndStatements(ctx, dates);
  const { foreignCurrencies: heldCurrencies, ...balances } = await readTaxBalances(
    ctx,
    dates,
    held,
  );
  return {
    year,
    ...dates,
    problems: await findTaxProblems(ctx, dates, held),
    ...(await readTaxGroupTotals(ctx, { underCategories, mortgageInterest })),
    mortgageInterest: await readMortgageInterest(ctx, mortgageInterest),
    contributions: await readContributions(ctx, dates, into3a),
    ...balances,
    rates: {
      fxRateCurrencies: [...new Set([...foreignCurrencies, ...heldCurrencies])].toSorted(),
    },
  };
}
