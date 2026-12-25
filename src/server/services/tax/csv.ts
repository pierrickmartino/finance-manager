import { BASE_CURRENCY } from '@/lib/currency';
import { fractionDigits, type Formatter } from '@/lib/format';
import { describeTaxProblem } from '@/lib/tax/problems';
import type { ServiceContext } from '../context';
import { BOM, csvLine, decimalCell, textCell } from '../export/csv';
import type { TaxAmount } from './amounts';
import { withTransactions, type TaxDrillAmount } from './drill';
import { amountsForTranches, loadMortgagesWithTranches } from './mortgage-interest';
import { listCategoryMarks, type CategoryMark } from './tax-groups';
import { buildTaxFile, type TaxFile } from './tax-file';
import { loadTaxYearAmounts, type TaxYearAmounts, type TaxYearInput } from './year-amounts';

const COLUMNS = [
  'Section',
  'Tax group',
  'Mortgage',
  'Holder',
  'Category',
  'Account',
  'Booking date',
  'Description',
  'Amount',
  'Currency',
  'Rate to CHF',
  'CHF value',
] as const;

export interface TaxCsvInput extends TaxYearInput {
  /** Words the year's problems as the page does; the amounts never depend on it. */
  fmt: Formatter;
}

/** What a row is counted in: its section, and the total of that section it is part of. */
interface CountedIn {
  section: string;
  taxGroup?: string;
  mortgage?: string;
  holder?: string;
}

/** One total of the page, with the amounts it adds up. */
interface CountedAmounts extends CountedIn {
  amounts: TaxAmount[];
}

/** A file to download. */
export interface TaxCsv {
  fileName: string;
  text: string;
}

/**
 * The Tax file as CSV, written as the Transactions export is (UTF-8 with BOM, RFC 4180): one row
 * per Transaction or Split line counted, in the page's order, so that the rows of each total add
 * up to it. What is incomplete in the year follows, a blank line below the amounts.
 */
export async function exportTaxCsv(
  ctx: ServiceContext,
  { fmt, ...input }: TaxCsvInput,
): Promise<TaxCsv> {
  const yearAmounts = await loadTaxYearAmounts(ctx, input);
  const [file, categories, mortgages] = await Promise.all([
    buildTaxFile(ctx, yearAmounts),
    listCategoryMarks(ctx),
    loadMortgagesWithTranches(ctx),
  ]);
  const counted = [
    ...amountsByTaxGroup(file, yearAmounts, categories),
    ...amountsByMortgage(mortgages, yearAmounts),
    ...amountsByHolder(file, yearAmounts),
  ].flatMap(({ amounts, ...countedIn }) => amounts.map((amount) => ({ ...amount, countedIn })));
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  const rows = (await withTransactions(ctx, counted)).map((row) => rowCells(row, categoryNames));
  return {
    fileName: `tax-file-${file.year}${file.isToDate ? '-to-date' : ''}.csv`,
    text: BOM + [[...COLUMNS], ...rows, [], ...problemLines(file, fmt)].map(csvLine).join(''),
  };
}

function problemLines({ problems }: TaxFile, fmt: Formatter): string[][] {
  const texts =
    problems.length === 0
      ? ['Nothing is incomplete in this Tax year.']
      : problems.map((problem) => describeTaxProblem(problem, fmt).text);
  return ['What is incomplete', ...texts].map((text) => [textCell(text)]);
}

function amountsByTaxGroup(
  { taxGroups }: TaxFile,
  { underCategories }: TaxYearAmounts,
  categories: readonly CategoryMark[],
): CountedAmounts[] {
  const taxGroupOf = new Map(categories.map(({ id, taxGroupId }) => [id, taxGroupId]));
  return taxGroups.map(({ id, name }) => ({
    section: 'Tax groups',
    taxGroup: name,
    amounts: underCategories.filter(
      ({ categoryId }) => categoryId !== null && taxGroupOf.get(categoryId) === id,
    ),
  }));
}

/** Its Category's Tax group is left empty: that group does not count it. */
function amountsByMortgage(
  mortgages: Awaited<ReturnType<typeof loadMortgagesWithTranches>>,
  { mortgageInterest }: TaxYearAmounts,
): CountedAmounts[] {
  return mortgages.map(({ name, trancheIds }) => ({
    section: 'Mortgage interest',
    mortgage: name,
    amounts: amountsForTranches(mortgageInterest, trancheIds),
  }));
}

function amountsByHolder({ contributions }: TaxFile, { into3a }: TaxYearAmounts): CountedAmounts[] {
  return contributions.byHolder.map(({ holder, accounts }) => {
    const held = new Set(accounts.map(({ id }) => id));
    return {
      section: '3a contributions',
      holder: holder?.name ?? 'No Holder',
      amounts: into3a.contributions.filter(({ accountId }) => held.has(accountId)),
    };
  });
}

function rowCells(
  { countedIn, transaction, ...amount }: TaxDrillAmount & { countedIn: CountedIn },
  categoryNames: ReadonlyMap<string, string>,
): string[] {
  const { section, taxGroup, mortgage, holder } = countedIn;
  const { categoryId, bookingDate, amountMinor, currency, rate, chfMinor } = amount;
  return [
    section,
    textCell(taxGroup ?? null),
    textCell(mortgage ?? null),
    textCell(holder ?? null),
    textCell(categoryId === null ? null : (categoryNames.get(categoryId) ?? null)),
    textCell(transaction.accountName),
    bookingDate,
    textCell(transaction.rawDescription),
    decimalCell(amountMinor, fractionDigits(currency)),
    currency,
    rate?.rateToChf ?? '',
    chfMinor === null ? '' : decimalCell(chfMinor, fractionDigits(BASE_CURRENCY)),
  ];
}
