/**
 * What the Transactions toolbar shows, worked out from the list's search values: the date
 * presets, a chip per active filter (each a link to the list without it) and the page numbers.
 */
import { addDays, dateParts, monthIndex, monthStart } from '@/lib/dates';
import { CATEGORY_GROUP_TYPE_LABELS, type CategoryGroupType } from '@/lib/categories';
import { SEARCH_FIELDS, searchValues, transactionsHref, type ListValues } from './search';
import type { SearchField as Field } from '@/lib/transactions/links';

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

const nameIn = (items: Named[], id: string, kind: string): string =>
  items.find((item) => item.id === id)?.name ?? `Unknown ${kind}`;

function dateLabel(values: ListValues, formatDate: (iso: string) => string): string {
  if (values.from && values.to) return `${formatDate(values.from)} – ${formatDate(values.to)}`;
  return values.from ? `From ${formatDate(values.from)}` : `Until ${formatDate(values.to)}`;
}

/** Each set filter's label, with the fields its chip clears, in the toolbar's order. */
function chipSpecs(
  values: ListValues,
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
  values: ListValues,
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
export function moreFiltersCount(values: ListValues): number {
  return SEARCH_FIELDS.filter(
    (field) => !OUTSIDE_MORE_FILTERS.includes(field) && values[field] !== '',
  ).length;
}

/** The list with every filter cleared, the way back to the page that opened it kept. */
export const clearedFiltersHref = ({ origin }: ListValues): string =>
  transactionsHref({ ...searchValues({}), origin });
