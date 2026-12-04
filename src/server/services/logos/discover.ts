import { type DeclaredIcon, declaredIcons } from './head';
import type { LogoImage } from './logos';
import { ICON_CONTENT_TYPES, type SiteFetcher } from './site';

/**
 * Finds a website's icon (ADR-0026): the best one its homepage declares, then its
 * `/favicon.ico`. The first that is a valid image wins. Null when the site has no usable icon.
 */
export async function findIcon(sites: SiteFetcher, host: string): Promise<LogoImage | null> {
  for (const url of await homepageIconUrls(sites, host)) {
    const logo = await fetchLogo(sites, url);
    if (logo) return logo;
  }
  return fetchLogo(sites, `https://${host}/favicon.ico`);
}

/** The icons the homepage declares, best first, as absolute URLs. */
async function homepageIconUrls(sites: SiteFetcher, host: string): Promise<string[]> {
  const page = await sites.fetchPage(`https://${host}/`);
  if (!page.ok || !HTML_CONTENT_TYPES.has(page.contentType)) return [];
  const icons = declaredIcons(page.body);
  return [
    ...bySize(icons.filter((icon) => icon.rel === 'apple-touch-icon')),
    ...bySize(icons.filter((icon) => icon.rel === 'icon')),
  ]
    .flatMap((icon) => webUrl(icon.href, page.url) ?? [])
    .slice(0, MAX_DECLARED_ICONS_TRIED);
}

/** A page may declare any number of icons; only the best few are fetched. */
const MAX_DECLARED_ICONS_TRIED = 5;

const HTML_CONTENT_TYPES: ReadonlySet<string> = new Set(['text/html', 'application/xhtml+xml']);

/** `href` resolved against `base`, if it is a web address; any other link is not an icon. */
function webUrl(href: string, base: string): string | null {
  const url = URL.parse(href, base);
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : null;
}

/** The size a logo is shown at, at most: an icon at least this big stays sharp. */
const WANTED_SIZE = 64;

/**
 * Best first: the smallest size at least WANTED_SIZE, then larger ones; then icons of no
 * declared size (they may well be big enough); then smaller ones, largest first. Stable, so
 * equal icons keep the page's order.
 */
function bySize(icons: DeclaredIcon[]): DeclaredIcon[] {
  const rank = ({ size }: DeclaredIcon): number => {
    if (size === null) return 0;
    return size >= WANTED_SIZE ? size - Number.MAX_SAFE_INTEGER : WANTED_SIZE - size;
  };
  return [...icons].sort((a, b) => rank(a) - rank(b));
}

async function fetchLogo(sites: SiteFetcher, url: string): Promise<LogoImage | null> {
  const answer = await sites.fetchIcon(url);
  // The fetcher checks too; a logo is served from the app's origin, so never trust one check.
  if (!answer.ok || !ICON_CONTENT_TYPES.has(answer.contentType) || answer.body.length === 0) {
    return null;
  }
  return { contentType: answer.contentType, bytes: answer.body };
}
