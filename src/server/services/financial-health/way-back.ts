import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import { PENSION_PATH } from '@/lib/pension/links';
import { withOrigin, type DrillOrigin } from '@/lib/reporting/drill-origin';

/**
 * Financial health's way back from the pages its figures open (spec 572, story 10). A Drill-down
 * and the Accounts on a date already carry it (`analyticsDrillOrigin`); the links to the Mortgages
 * and Pension pages, some of them made by other services, are given it here, in one place.
 */

/** The pages that lead back to where they were opened from, with every page under them. */
const SECTIONS: readonly string[] = [MORTGAGES_PATH, PENSION_PATH];
/** The Accounts lead back too, but an Account's own page does not. */
const ACCOUNTS_PATH = '/accounts';

function leadsBack(href: string): boolean {
  const { pathname, searchParams } = new URL(href, 'http://page');
  if (searchParams.has('origin')) return false;
  return (
    pathname === ACCOUNTS_PATH ||
    SECTIONS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  );
}

/** Whether a property holds a link: `href` itself, or a named one (`rateStressHref`). */
const isLink = (key: string): boolean => /^href$|Href$/.test(key);

/** `value` with `origin` on every link in it, however deep, that leads to a page reading one. */
export function leadingBackTo<T>(value: T, origin: DrillOrigin): T {
  const visit = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(visit);
    if (item === null || typeof item !== 'object') return item;
    return Object.fromEntries(
      Object.entries(item).map(([key, inner]: [string, unknown]) =>
        isLink(key) && typeof inner === 'string'
          ? [key, leadsBack(inner) ? withOrigin(inner, origin) : inner]
          : [key, visit(inner)],
      ),
    );
  };
  // Same shape: only links are rewritten, each to a link.
  return visit(value) as T;
}
