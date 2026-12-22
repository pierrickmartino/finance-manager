import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { parseListOrder, type ListOrder } from '@/lib/spend-order';

/**
 * Where the Tags page stands, as its URL names it: the Tag the detail pane opens, the list's
 * filter and order, and the page's own Period.
 */

export interface TagsLocation {
  /** The Tag the detail pane opens. */
  tagId?: string;
  /** The list's filter (`?q=`). */
  query?: string;
  /** The list's order (`?sort=`); A-Z when absent. */
  sort?: ListOrder;
  /** The page's own Period (`?period=`), apart from Analytics'; All time when absent. */
  period?: PeriodPreset;
}

/** The Period the Tags page opens on: All time, so a whole project shows (GLOSSARY: Tag total). */
export const DEFAULT_TAGS_PERIOD: PeriodPreset = 'all-time';

/** The URL parameters of this Tag, filter, order and Period; the defaults are left out. */
export function tagsSearchParams({ tagId, query, sort, period }: TagsLocation): URLSearchParams {
  const params = new URLSearchParams();
  if (tagId) params.set('tag', tagId);
  if (query) params.set('q', query);
  if (sort === 'spend') params.set('sort', sort);
  if (period && period !== DEFAULT_TAGS_PERIOD) params.set('period', period);
  return params;
}

/** The Tags page with this Tag, filter, order and Period; the defaults stay out of the URL. */
export function tagsHref(location: TagsLocation): string {
  const search = tagsSearchParams(location).toString();
  return search ? `/tags?${search}` : '/tags';
}

/** Where the Tags page stands, every part read: the Tag if any, the filter, order and Period. */
export interface TagsPageLocation extends TagsLocation {
  query: string;
  sort: ListOrder;
  period: PeriodPreset;
}

/** The Tags page's search parameters, as Next gives them. */
export type TagsParams = Readonly<Record<string, string | string[] | undefined>>;

/**
 * The location the Tags page's URL names: a missing, unknown or repeated part reads as its
 * default (no Tag, no filter, A-Z, All time).
 */
export function tagsLocationOf({ tag, q, sort, period }: TagsParams): TagsPageLocation {
  return {
    tagId: typeof tag === 'string' ? tag : undefined,
    query: typeof q === 'string' ? q : '',
    sort: parseListOrder(sort),
    period: isPeriodPreset(period) ? period : DEFAULT_TAGS_PERIOD,
  };
}
