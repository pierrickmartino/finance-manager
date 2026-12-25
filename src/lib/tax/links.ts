import { singleParam, type PageParams } from '@/lib/list-location';
import { withQuery } from '@/lib/transactions/links';

/** The Tax file's page. */
export const TAX_PATH = '/tax';

/** The parts of the Tax file whose totals open their Transactions; a section adds its own. */
export const TAX_DRILL_SECTIONS = ['tax-group', 'category'] as const;
export type TaxDrillSection = (typeof TAX_DRILL_SECTIONS)[number];

/** One total of the Tax file, as the URL of its Drill-down names it. */
export interface TaxDrillTarget {
  year: number;
  section: TaxDrillSection;
  /** What the total is of, in its section: a Tax group's or a Category's id. */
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

/** The Transactions and Split lines behind one total of the Tax file. */
export function taxDrillHref({ year, section, id, accountId }: TaxDrillTarget): string {
  const params = new URLSearchParams({ year: String(year), section, id });
  if (accountId !== undefined) params.set('account', accountId);
  return withQuery(`${TAX_PATH}/drill`, params);
}

const isDrillSection = (value: string | undefined): value is TaxDrillSection =>
  TAX_DRILL_SECTIONS.some((section) => section === value);

/** The total a Drill-down's URL names; null when it names none, as an edited one may. */
export function taxDrillOf(params: PageParams): TaxDrillTarget | null {
  const year = singleParam(params.year);
  const section = singleParam(params.section);
  const id = singleParam(params.id);
  const accountId = singleParam(params.account);
  if (!year || !/^\d{4}$/.test(year) || !isDrillSection(section) || !id) return null;
  if (params.account !== undefined && !accountId) return null;
  return { year: Number(year), section, id, ...(accountId && { accountId }) };
}
