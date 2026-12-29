import { SEARCH_FIELDS, transactionsHref, type ListValues } from './search';
import { clearedFiltersHref } from './toolbar';

/** What the matching Transactions would be without the date filter: how many, the latest when. */
export interface WithoutDates {
  total: number;
  /** The latest one's booking date (ISO); null when none match. */
  latest: string | null;
}

export interface EmptyStateInput {
  values: ListValues;
  /** How many Transactions match the search, on every page. */
  total: number;
  page: number;
  formatDate: (iso: string) => string;
  /** Only when the search has dates: the same search without them. */
  withoutDates: WithoutDates | null;
}

export interface EmptyState {
  message: string;
  /** The next step: a link to the list that would show something. */
  action: { label: string; href: string } | null;
}

const hasFilter = (values: ListValues) => SEARCH_FIELDS.some((field) => values[field] !== '');

function dateRange({ from, to }: ListValues, formatDate: (iso: string) => string): string {
  if (from && to) return `between ${formatDate(from)} and ${formatDate(to)}`;
  return from ? `from ${formatDate(from)} on` : `until ${formatDate(to)}`;
}

/**
 * Why the list is empty and what to do about it, by cause: a page past the end, nothing imported
 * yet, dates that leave out what the other filters match (with when the latest is), a
 * search that matches nothing, or other filters that do.
 */
export function emptyState({
  values,
  total,
  page,
  formatDate,
  withoutDates,
}: EmptyStateInput): EmptyState {
  if (total > 0 && page > 1) {
    return {
      message: 'This page is past the end of the list.',
      action: { label: 'Go to page 1', href: transactionsHref(values) },
    };
  }
  if (!hasFilter(values)) {
    return {
      message: 'No Transactions yet. Import a bank file into an Account to see them here.',
      action: { label: 'Go to Accounts', href: '/accounts' },
    };
  }
  if (withoutDates?.latest) {
    const count = `${withoutDates.total} ${withoutDates.total === 1 ? 'matches' : 'match'}`;
    return {
      message: `No Transactions ${dateRange(values, formatDate)}. Without these dates, ${count}, the latest on ${formatDate(withoutDates.latest)}.`,
      action: { label: 'Show every date', href: transactionsHref({ ...values, from: '', to: '' }) },
    };
  }
  if (values.text) {
    return {
      message: `Nothing matches “${values.text}”.`,
      action: { label: 'Remove the search', href: transactionsHref({ ...values, text: '' }) },
    };
  }
  return {
    message: 'No Transactions match these filters.',
    action: { label: 'Clear all filters', href: clearedFiltersHref(values) },
  };
}
