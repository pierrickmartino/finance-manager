/**
 * What the Transactions toolbar shows, worked out from the list's search values: the date
 * presets, a chip per active filter (each a link to the list without it) and the page numbers.
 */
import { addDays, dateParts, monthIndex, monthStart } from '@/lib/dates';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  type CategoryGroupType,
} from '@/server/services/categories/model';
import { transactionsHref, type SearchValues } from './search';

interface Named {
  id: string;
  name: string;
}

/** The lists the filters pick from, by id; the toolbar names a picked one from them. */
export interface FilterLists {
  accounts: Named[];
  payees: Named[];
  groups: (Named & { categories: Named[] })[];
  tags: Named[];
}

export interface DatePreset {
  label: string;
  /** Blank for no bound, as in the search values. */
  from: string;
  to: string;
}

/** Days in "Last 90 days", today included. */
const RECENT_DAYS = 90;

function monthSpan(index: number): { from: string; to: string } {
  return { from: monthStart(index), to: addDays(monthStart(index + 1), -1) };
}

/** The date ranges one click away, from `today` (an ISO date). */
export function datePresets(today: string): DatePreset[] {
  const month = monthIndex(today);
  const { year } = dateParts(today);
  return [
    { label: 'This month', ...monthSpan(month) },
    { label: 'Last month', ...monthSpan(month - 1) },
    { label: 'Last 90 days', from: addDays(today, 1 - RECENT_DAYS), to: today },
    { label: 'This year', from: `${year}-01-01`, to: `${year}-12-31` },
    { label: 'All time', from: '', to: '' },
  ];
}

/** The direction filter's choices in words, as the Ledger names them. */
export const DIRECTION_LABELS: Record<string, string> = { out: 'Money out', in: 'Money in' };

export interface FilterChip {
  label: string;
  /** The list without this filter. */
  href: string;
}

type Field = keyof SearchValues;

const nameIn = (items: Named[], id: string, kind: string): string =>
  items.find((item) => item.id === id)?.name ?? `Unknown ${kind}`;

function dateLabel(values: SearchValues, formatDate: (iso: string) => string): string {
  if (values.from && values.to) return `${formatDate(values.from)} – ${formatDate(values.to)}`;
  return values.from ? `From ${formatDate(values.from)}` : `Until ${formatDate(values.to)}`;
}

/** Each set filter's label, with the fields its chip clears, in the toolbar's order. */
function chipSpecs(
  values: SearchValues,
  lists: FilterLists,
  formatDate: (iso: string) => string,
): [label: string, fields: Field[]][] {
  const categories = lists.groups.flatMap((group) => group.categories);
  const specs: [string | false, Field[]][] = [
    [values.text !== '' && `“${values.text}”`, ['text']],
    [(values.from !== '' || values.to !== '') && dateLabel(values, formatDate), ['from', 'to']],
    [values.accountId !== '' && nameIn(lists.accounts, values.accountId, 'Account'), ['accountId']],
    [values.payeeId !== '' && nameIn(lists.payees, values.payeeId, 'Payee'), ['payeeId']],
    [values.categoryId !== '' && nameIn(categories, values.categoryId, 'Category'), ['categoryId']],
    [values.groupId !== '' && nameIn(lists.groups, values.groupId, 'Category group'), ['groupId']],
    [values.tagId !== '' && `#${nameIn(lists.tags, values.tagId, 'Tag')}`, ['tagId']],
    [
      values.groupType !== '' &&
        (CATEGORY_GROUP_TYPE_LABELS[values.groupType as CategoryGroupType] ?? values.groupType),
      ['groupType'],
    ],
    [values.status !== '' && (values.status === 'manual' ? 'Manual' : 'Imported'), ['status']],
    [
      values.direction !== '' && (DIRECTION_LABELS[values.direction] ?? values.direction),
      ['direction'],
    ],
    [values.amountMin !== '' && `Amount ≥ ${values.amountMin}`, ['amountMin']],
    [values.amountMax !== '' && `Amount ≤ ${values.amountMax}`, ['amountMax']],
    [
      values.transfer !== '' && (values.transfer === 'only' ? 'Transfers only' : 'No Transfers'),
      ['transfer'],
    ],
    [values.unclassified !== '' && 'Unclassified', ['unclassified']],
    [values.fxRate !== '' && 'No FX rate yet', ['fxRate']],
  ];
  return specs.filter((spec): spec is [string, Field[]] => spec[0] !== false);
}

/**
 * A chip per active filter, labelled in words (an Account by its name, dates in the user's
 * format through `formatDate`), linking to the list without it. The dates make one chip, and
 * none when they are one of the `presets`: its lit pill shows them already, and "All time"
 * drops them.
 */
export function filterChips(
  values: SearchValues,
  lists: FilterLists,
  formatDate: (iso: string) => string,
  presets: readonly DatePreset[] = [],
): FilterChip[] {
  const isPreset = presets.some((preset) => preset.from === values.from && preset.to === values.to);
  const specs = chipSpecs(values, lists, formatDate).filter(
    ([, fields]) => !(isPreset && fields.includes('from')),
  );
  return specs.map(([label, fields]) => ({
    label,
    href: transactionsHref({ ...values, ...Object.fromEntries(fields.map((f) => [f, ''])) }),
  }));
}

/**
 * Fields with a control of their own outside "More filters": the search box, the presets, and the
 * Category group, which only a link sets (the Categories page) and only its chip shows.
 */
const OUTSIDE_MORE_FILTERS: readonly Field[] = ['text', 'from', 'to', 'groupId'];

/**
 * How many filters "More filters" holds that show nowhere else, for its button's count: the
 * dates are left out, their presets and chip show them already.
 */
export function moreFiltersCount(values: SearchValues): number {
  return (Object.keys(values) as Field[]).filter(
    (field) => !OUTSIDE_MORE_FILTERS.includes(field) && values[field] !== '',
  ).length;
}

/** A run of pages left out of the page numbers. */
export type PageGap = 'gap';

/** Pages either side of the current one that are always listed. */
const NEIGHBOURS = 1;

/**
 * The page numbers to offer: the first, the last and the current with its neighbours, a gap
 * for each run left out. A run of one page is listed instead, a gap would take its place.
 * Nothing for a single page.
 */
export function pageNumbers(current: number, count: number): (number | PageGap)[] {
  if (count <= 1) return [];
  const isListed = (page: number) =>
    page === 1 || page === count || Math.abs(page - current) <= NEIGHBOURS;
  const listed = Array.from({ length: count }, (_, i) => i + 1).filter(
    (page) => isListed(page) || (isListed(page - 1) && isListed(page + 1)),
  );
  return listed.flatMap((page, i) =>
    i > 0 && page - listed[i - 1]! > 1 ? (['gap', page] as const) : [page],
  );
}
