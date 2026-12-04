/**
 * Fetching from a Bank's or Payee's website (ADR-0026), behind an interface so the Logos
 * service's tests can serve canned answers. The real adapter, which guards every request
 * against reaching the household's own network, is `src/server/logos/site-fetcher.ts`.
 */

/** The image types an icon may have. SVG is left out: it can carry script. */
export const ICON_CONTENT_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

/**
 * Why nothing came back. `refused`: the request was not made because it could reach somewhere
 * it must not (a host that is not a website, a private address, another scheme or port).
 * `failed`: the site did not give a usable answer (unreachable, timed out, an error status,
 * too many redirects, too large, not an image). Either way the caller shows no logo.
 */
export interface SiteFetchFailure {
  ok: false;
  reason: 'refused' | 'failed';
  /** What went wrong, for logs only. */
  detail: string;
}

export interface SiteFetchSuccess<Body> {
  ok: true;
  /** Where the answer came from after redirects: relative links in a page resolve against it. */
  url: string;
  /** The answer's media type, lower-case and without parameters (`text/html`, `image/png`). */
  contentType: string;
  body: Body;
}

export type SiteFetchResult<Body> = SiteFetchSuccess<Body> | SiteFetchFailure;

/** Each method stops, as a failure, once `signal` aborts: a logo fetch has an overall budget. */
export interface SiteFetcher {
  /** A site's page (its homepage) as text. A page longer than the limit is cut at the limit. */
  fetchPage(url: string, signal?: AbortSignal): Promise<SiteFetchResult<string>>;
  /** An icon's bytes; anything but a png, ico, jpeg, gif or webp image is a failure. */
  fetchIcon(url: string, signal?: AbortSignal): Promise<SiteFetchResult<Uint8Array>>;
}
