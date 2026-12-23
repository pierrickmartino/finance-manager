import type { PeriodPreset } from '@/lib/analytics/period';
import {
  listLocationOf,
  listSearchParams,
  singleParam,
  type ListLocation,
  type PageParams,
} from '@/lib/list-location';
import type { ListOrder } from '@/lib/spend-order';
import { withQuery } from '@/lib/transactions/links';

/** The order of the timeline's lanes: the Tag last booked first, else as any list's. */
export type TagOrder = 'latest' | ListOrder;

/**
 * Where the Tags page stands, as its URL names it: the Tag open on the timeline, the lanes'
 * filter and order, and the page's own Period (All time when absent).
 */
export interface TagsLocation extends Omit<ListLocation, 'sort'> {
  /** The open Tag. */
  tagId?: string;
  /** The lanes' order (`?sort=`); latest first when absent. */
  sort?: TagOrder;
}

/** Where the Tags page stands, every part read: the Tag if any, the filter, order and Period. */
export interface TagsPageLocation extends Required<Omit<TagsLocation, 'tagId'>> {
  tagId?: string;
}

/** The URL parameters of the Tags page's location. */
export const TAGS_FIELDS = ['tag', 'q', 'sort', 'period'] as const;
export type TagsLocationField = (typeof TAGS_FIELDS)[number];

/** The Period the Tags page opens on: All time, so all of a Tag shows (GLOSSARY: Tag total). */
export const DEFAULT_TAGS_PERIOD: PeriodPreset = 'all-time';

/** The order the Tags page opens in: what is going on now first. */
export const DEFAULT_TAG_ORDER: TagOrder = 'latest';

/** The order a `?sort=` value names; latest first for anything else. */
const parseTagOrder = (value: unknown): TagOrder =>
  value === 'spend' || value === 'name' ? value : DEFAULT_TAG_ORDER;

/** The URL parameters of this Tag, filter, order and Period; the defaults are left out. */
export function tagsSearchParams({ tagId, ...list }: TagsLocation): URLSearchParams {
  return listSearchParams(['tag', tagId], list, {
    sort: DEFAULT_TAG_ORDER,
    period: DEFAULT_TAGS_PERIOD,
  });
}

/** The Tags page with this Tag, filter, order and Period; the defaults stay out of the URL. */
export function tagsHref(location: TagsLocation): string {
  return withQuery('/tags', tagsSearchParams(location));
}

/**
 * The location the Tags page's URL names: a missing, unknown or repeated part reads as its
 * default (no Tag, no filter, latest first, All time).
 */
export function tagsLocationOf(params: PageParams): TagsPageLocation {
  return {
    ...listLocationOf(params, DEFAULT_TAGS_PERIOD),
    tagId: singleParam(params.tag),
    sort: parseTagOrder(params.sort),
  };
}
