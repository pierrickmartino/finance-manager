import { withQuery } from '@/lib/transactions/links';

/** The Tax file's page. */
export const TAX_PATH = '/tax';

/** The parts of the Tax file whose totals open their Transactions; a section adds its own. */
export type TaxDrillSection = 'tax-group';

/** One total of the Tax file, as the URL of its Drill-down names it. */
export interface TaxDrillTarget {
  year: number;
  section: TaxDrillSection;
  /** What the total is of, in its section: a Tax group's id. */
  id: string;
}

/**
 * The Tax file for one Tax year. The year is always written, the default one too: the default
 * moves on at New Year, and a link has to keep showing the year it was made for.
 */
export function taxHref(year: number): string {
  return withQuery(TAX_PATH, new URLSearchParams({ year: String(year) }));
}

/** The Transactions and Split lines behind one total of the Tax file. */
export function taxDrillHref({ year, section, id }: TaxDrillTarget): string {
  return withQuery(`${TAX_PATH}/drill`, new URLSearchParams({ year: String(year), section, id }));
}
