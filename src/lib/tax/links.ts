import { singleParam, type PageParams } from '@/lib/list-location';
import { withQuery } from '@/lib/transactions/links';

/** The Tax file's page. */
export const TAX_PATH = '/tax';

/** The parts of the Tax file whose totals open their Transactions; a section adds its own. */
export const TAX_DRILL_SECTIONS = ['tax-group', 'category', 'mortgage', 'contribution'] as const;
export type TaxDrillSection = (typeof TAX_DRILL_SECTIONS)[number];

/** Stands for the 3a Accounts with no Holder where a Drill-down's URL names a Holder. */
export const NO_HOLDER_ID = 'none';

/** How the Tax file names these Accounts where a Holder's name stands. */
export const NO_HOLDER_NAME = 'No Holder';

/** One total of the Tax file, as the URL of its Drill-down names it. */
export interface TaxDrillTarget {
  year: number;
  section: TaxDrillSection;
  /** What the total is of, in its section: the id of a Tax group, a Category, a Mortgage or a Holder. */
  id: string;
  /** Only this Account's part of it. */
  accountId?: string;
}

/**
 * The Tax file for one Tax year. The year is always written, the default one too: the default
 * moves on at New Year, and a link has to keep showing the year it was made for.
 */
export function taxHref(year: number): string {
  return withQuery(TAX_PATH, new URLSearchParams({ year: String(year) }));
}

/** The download of a Tax year's Tax file as CSV. */
export const taxExportHref = (year: number): string =>
  withQuery('/api/tax/export', new URLSearchParams({ year: String(year) }));

/** The id of the Tax file's section where the Tax FX rates are entered. */
export const TAX_FX_RATES_ID = 'tax-fx-rates';

/** Where the Tax FX rates of a Tax year are entered. */
export const taxFxRatesHref = (year: number): string => `${taxHref(year)}#${TAX_FX_RATES_ID}`;

/** The Transactions and Split lines behind one total of the Tax file. */
export function taxDrillHref({ year, section, id, accountId }: TaxDrillTarget): string {
  const params = new URLSearchParams({ year: String(year), section, id });
  if (accountId !== undefined) params.set('account', accountId);
  return withQuery(`${TAX_PATH}/drill`, params);
}

const isDrillSection = (value: string | undefined): value is TaxDrillSection =>
  TAX_DRILL_SECTIONS.some((section) => section === value);

/**
 * The total a Drill-down's URL names, its Tax year aside (`taxYearOf` reads that one); null when it
 * names none, as an edited one may.
 */
export function taxDrillOf(params: PageParams): Omit<TaxDrillTarget, 'year'> | null {
  const section = singleParam(params.section);
  const id = singleParam(params.id);
  const accountId = singleParam(params.account);
  if (!isDrillSection(section) || !id) return null;
  if (params.account !== undefined && !accountId) return null;
  return { section, id, ...(accountId && { accountId }) };
}
