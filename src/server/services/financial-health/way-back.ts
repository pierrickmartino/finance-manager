import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import { withOrigin, type DrillOrigin } from '@/lib/reporting/drill-origin';

/**
 * Financial health's way back from the pages its figures open (spec 572, story 10). A Drill-down
 * and the Accounts on a date already carry it (`analyticsDrillOrigin`); the links to an Account, the
 * Pension and Mortgages pages and the Transactions list, some of them made by other services, are
 * given it here, in one place.
 */

/** The pages that lead back to where they were opened from, with every page under them. */
const SECTIONS: readonly string[] = ['/accounts', MORTGAGES_PATH];
/** The list leads back too, but a Transaction's own page does not. */
const TRANSACTIONS_PATH = '/transactions';

function leadsBack(href: string): boolean {
  const { pathname, searchParams } = new URL(href, 'http://page');
  if (searchParams.has('origin')) return false;
  return (
    pathname === TRANSACTIONS_PATH ||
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
