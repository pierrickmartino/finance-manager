import type { TaxFxRateKind } from '@/lib/tax/fx-rates';
import type { TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { loadAccountsAndStatements } from './accounts-in-year';
import { readTaxBalances, type TaxBalances } from './balances';
import { readContributions, type Contributions } from './contributions';
import { readMortgageInterest, type MortgageInterestTotal } from './mortgage-interest';
import { readTaxGroupTotals, type TaxGroupTotals } from './group-totals';
import { findTaxProblems, type TaxMissingRateProblem, type TaxProblem } from './problems';
import type { TaxFxRates } from './tax-fx-rates';
import { loadTaxYearAmounts, type TaxYearAmounts, type TaxYearInput } from './year-amounts';

/**
 * The Tax file of one Tax year (GLOSSARY, ADR-0057), worked out from the current data. The page,
 * its print view and its exports all read this.
 *
 * Its sections stand in the page's order: problems, Tax groups, Mortgage interest, 3a
 * contributions, balances, debts, Real Estate, the Tax FX rates, then Categories with no Tax group.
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

/** The Tax FX rates of the year, for the foreign Currencies its amounts and balances are in. */
export interface TaxFileRates {
  /** By code. Each amount and balance also carries the rate it was converted at (`UsedRate`). */
  currencies: TaxFxRates[];
}

/** Reads the whole Tax file of a Tax year as `today` sees it. */
export async function readTaxFile(ctx: ServiceContext, input: TaxYearInput): Promise<TaxFile> {
  return buildTaxFile(ctx, await loadTaxYearAmounts(ctx, input));
}

/** Works the Tax file out from the year's amounts, for an export that also lists these amounts. */
export async function buildTaxFile(
  ctx: ServiceContext,
  yearAmounts: TaxYearAmounts,
): Promise<TaxFile> {
  const { year, dates, underCategories, mortgageInterest, into3a, foreignCurrencies, taxFxRates } =
    yearAmounts;
  const held = await loadAccountsAndStatements(ctx, dates);
  const { foreignCurrencies: heldCurrencies, ...balances } = await readTaxBalances(
    ctx,
    dates,
    held,
    taxFxRates,
  );
  const usedRates = [...new Set([...foreignCurrencies, ...heldCurrencies])]
    .toSorted()
    .map((currency) => taxFxRates.get(currency) ?? { currency, average: null, yearEnd: null });
  const missingRates = findMissingRates(
    { year, moved: foreignCurrencies, held: dates.isToDate ? [] : heldCurrencies },
    usedRates,
  );
  return {
    year,
    ...dates,
    problems: await findTaxProblems(ctx, dates, held, missingRates),
    ...(await readTaxGroupTotals(ctx, { underCategories, mortgageInterest })),
    mortgageInterest: await readMortgageInterest(ctx, mortgageInterest),
    contributions: await readContributions(ctx, dates, into3a),
    ...balances,
    rates: { currencies: usedRates },
  };
}

/** What one Tax year converts, by the Tax FX rate each takes. */
interface UsedCurrencies {
  year: number;
  /** Currencies of what moved in the year. */
  moved: readonly string[];
  /** Currencies of the balances the 31 December rate converts: none while the year is running. */
  held: readonly string[];
}

/** Names the rates something takes and has not: those it fell back to the FX rate for. */
function findMissingRates(
  { year, moved, held }: UsedCurrencies,
  usedRates: readonly TaxFxRates[],
): TaxMissingRateProblem[] {
  return usedRates.flatMap(({ currency, average, yearEnd }) => {
    const missing: TaxFxRateKind[] = [
      ...(moved.includes(currency) && average === null ? (['average'] as const) : []),
      ...(held.includes(currency) && yearEnd === null ? (['yearEnd'] as const) : []),
    ];
    return missing.length === 0 ? [] : [{ kind: 'missing_tax_fx_rate', year, currency, missing }];
  });
}
