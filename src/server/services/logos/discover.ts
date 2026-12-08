import { type DeclaredIcon, declaredBase, declaredIcons } from './head';
import type { LogoImage } from './logos';
import { ICON_CONTENT_TYPES, type SiteFetcher, type SiteFetchFailure } from './site';

/** How long one logo fetch may take in all: the homepage, its icons and /favicon.ico. */
export const LOGO_FETCH_BUDGET_MS = 15_000;

/** A page may declare any number of icons; only the best few are fetched. */
const MAX_DECLARED_ICONS_TRIED = 5;

const HTML_CONTENT_TYPES: ReadonlySet<string> = new Set(['text/html', 'application/xhtml+xml']);

/** The size a logo is shown at, at most: an icon at least this big stays sharp. */
const WANTED_SIZE = 64;

/**
 * Finds a website's icon (ADR-0026): the best one its homepage declares, then its
 * `/favicon.ico`. The first that is a valid image wins. A bare domain with no usable icon is
 * tried again as its `www.` host: some sites serve nothing on the bare domain over HTTPS
 * (clubmed.ch resets the connection; www.clubmed.ch answers). Null when neither has a usable
 * icon, or when none is found within LOGO_FETCH_BUDGET_MS.
 */
export async function findIcon(sites: SiteFetcher, host: string): Promise<LogoImage | null> {
  const budget = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const outOfTime = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      budget.abort();
      logFailure(host, `https://${host}/`, {
        reason: 'failed',
        detail: `no icon within ${LOGO_FETCH_BUDGET_MS} ms`,
      });
      resolve(null);
    }, LOGO_FETCH_BUDGET_MS);
  });
  try {
    return await Promise.race([searchIcon(sites, host, budget.signal), outOfTime]);
  } finally {
    clearTimeout(timer);
  }
}

async function searchIcon(
  sites: SiteFetcher,
  host: string,
  signal: AbortSignal,
): Promise<LogoImage | null> {
  // A website is stored without its `www.` (normalizeWebsite), so the `www.` host is always another.
  for (const candidate of [host, `www.${host}`]) {
    if (signal.aborted) return null;
    const logo = await searchHostIcon(sites, host, candidate, signal);
    if (logo) return logo;
  }
  return null;
}

/** The icon one candidate host serves; failures are logged under the website's `host`. */
async function searchHostIcon(
  sites: SiteFetcher,
  host: string,
  candidate: string,
  signal: AbortSignal,
): Promise<LogoImage | null> {
  const urls = [
    ...(await homepageIconUrls(sites, host, candidate, signal)),
    `https://${candidate}/favicon.ico`,
  ];
  for (const url of urls) {
    if (signal.aborted) return null;
    const logo = await fetchLogo(sites, host, url, signal);
    if (logo) return logo;
  }
  return null;
}

/** The icons the homepage declares, best first, as absolute URLs. */
async function homepageIconUrls(
  sites: SiteFetcher,
  host: string,
  candidate: string,
  signal: AbortSignal,
): Promise<string[]> {
  const url = `https://${candidate}/`;
  const page = await sites.fetchPage(url, signal);
  if (!page.ok) logFailure(host, url, page);
  if (!page.ok || !HTML_CONTENT_TYPES.has(page.contentType)) return [];
  const icons = declaredIcons(page.body);
  const written = declaredBase(page.body);
  const base = (written && webUrl(written, page.url)) ?? page.url;
  return [
    ...bySize(icons.filter((icon) => icon.rel === 'apple-touch-icon')),
    ...bySize(icons.filter((icon) => icon.rel === 'icon')),
  ]
    .flatMap((icon) => webUrl(icon.href, base) ?? [])
    .slice(0, MAX_DECLARED_ICONS_TRIED);
}

/** `href` resolved against `base`, if it is a web address; any other link is not an icon. */
function webUrl(href: string, base: string): string | null {
  const url = URL.parse(href, base);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : null;
}

type SizedIcon = DeclaredIcon & { size: number };

const isSized = (icon: DeclaredIcon): icon is SizedIcon => icon.size !== null;

/**
 * Best first: declared sizes of at least WANTED_SIZE, smallest first; then smaller declared
 * sizes, largest first; then icons of no declared size. Stable, so equal icons keep the page's
 * order.
 */
function bySize(icons: DeclaredIcon[]): DeclaredIcon[] {
  const sized = icons.filter(isSized);
  return [
    ...sized.filter((icon) => icon.size >= WANTED_SIZE).sort((a, b) => a.size - b.size),
    ...sized.filter((icon) => icon.size < WANTED_SIZE).sort((a, b) => b.size - a.size),
    ...icons.filter((icon) => !isSized(icon)),
  ];
}

async function fetchLogo(
  sites: SiteFetcher,
  host: string,
  url: string,
  signal: AbortSignal,
): Promise<LogoImage | null> {
  const answer = await sites.fetchIcon(url, signal);
  if (!answer.ok) {
    logFailure(host, url, answer);
    return null;
  }
  // The fetcher checks too; a logo is served from the app's origin, so never trust one check.
  if (!ICON_CONTENT_TYPES.has(answer.contentType) || answer.body.length === 0) return null;
  return { contentType: answer.contentType, bytes: answer.body };
}

/** One line per failed request, so an operator can see why a site shows no logo. */
function logFailure(
  host: string,
  url: string,
  { reason, detail }: Pick<SiteFetchFailure, 'reason' | 'detail'>,
): void {
  console.warn('Logo fetch failed', { host, url, reason, detail });
}
