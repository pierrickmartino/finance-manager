import { DEFAULT_PERIOD, isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';

/**
 * Where the Categories page stands, as its URL names it: the group the detail pane opens, the
 * Category its chart and Recent Transactions narrow to, and the page's own Period.
 */

export interface CategoriesLocation {
  /** The group the detail pane opens (`?group=`). */
  groupId?: string;
  /** The Category of that group the pane narrows to (`?category=`). */
  categoryId?: string;
  /** The page's own Period (`?period=`), apart from Analytics'; Last 12 months when absent. */
  period?: PeriodPreset;
}

/** The Period the Categories page opens on: Last 12 months, as Analytics. */
export const DEFAULT_CATEGORIES_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The URL parameters of this group, Category and Period; the defaults are left out. */
export function categoriesSearchParams({
  groupId,
  categoryId,
  period,
}: CategoriesLocation): URLSearchParams {
  const params = new URLSearchParams();
  if (groupId) params.set('group', groupId);
  if (categoryId) params.set('category', categoryId);
  if (period && period !== DEFAULT_CATEGORIES_PERIOD) params.set('period', period);
  return params;
}

/** The Categories page with this group, Category and Period; the defaults stay out of the URL. */
export function categoriesHref(location: CategoriesLocation): string {
  const search = categoriesSearchParams(location).toString();
  return search ? `/categories?${search}` : '/categories';
}

/** Where the Categories page stands, every part read. */
export interface CategoriesPageLocation extends CategoriesLocation {
  period: PeriodPreset;
}

/** The Categories page's search parameters, as Next gives them. */
export type CategoriesParams = Readonly<Record<string, string | string[] | undefined>>;

/**
 * The location the Categories page's URL names: a missing, unknown or repeated part reads as its
 * default (no group, no Category, Last 12 months).
 */
export function categoriesLocationOf(params: CategoriesParams): CategoriesPageLocation {
  const { group, category, period } = params;
  return {
    groupId: typeof group === 'string' ? group : undefined,
    categoryId: typeof category === 'string' ? category : undefined,
    period: isPeriodPreset(period) ? period : DEFAULT_CATEGORIES_PERIOD,
  };
}
