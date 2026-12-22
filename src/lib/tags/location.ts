import type { PeriodPreset } from '@/lib/analytics/period';
import {
  listLocationOf,
  listSearchParams,
  singleParam,
  type ListLocation,
  type ListPageLocation,
  type PageParams,
} from '@/lib/list-location';
import { withQuery } from '@/lib/transactions/links';

/**
 * Where the Tags page stands, as its URL names it: the Tag the detail pane opens, the list's
 * filter and order, and the page's own Period (All time when absent).
 */
export interface TagsLocation extends ListLocation {
  /** The Tag the detail pane opens. */
  tagId?: string;
}

/** Where the Tags page stands, every part read: the Tag if any, the filter, order and Period. */
export interface TagsPageLocation extends ListPageLocation {
  tagId?: string;
}

/** The URL parameters of the Tags page's location. */
export const TAGS_FIELDS = ['tag', 'q', 'sort', 'period'] as const;
export type TagsLocationField = (typeof TAGS_FIELDS)[number];

/** The Period the Tags page opens on: All time, so all of a Tag shows (GLOSSARY: Tag total). */
export const DEFAULT_TAGS_PERIOD: PeriodPreset = 'all-time';

/** The URL parameters of this Tag, filter, order and Period; the defaults are left out. */
export function tagsSearchParams({ tagId, ...list }: TagsLocation): URLSearchParams {
  return listSearchParams(['tag', tagId], list, DEFAULT_TAGS_PERIOD);
}

/** The Tags page with this Tag, filter, order and Period; the defaults stay out of the URL. */
export function tagsHref(location: TagsLocation): string {
  return withQuery('/tags', tagsSearchParams(location));
}

/**
 * The location the Tags page's URL names: a missing, unknown or repeated part reads as its
 * default (no Tag, no filter, A-Z, All time).
 */
export function tagsLocationOf(params: PageParams): TagsPageLocation {
  return { tagId: singleParam(params.tag), ...listLocationOf(params, DEFAULT_TAGS_PERIOD) };
}
