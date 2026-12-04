/**
 * A Bank's or a Payee's website (GLOSSARY: Bank, Payee): kept as its bare host name, and where
 * its logo comes from. The logo is the site's favicon, fetched by the viewer's browser from a
 * public favicon service, so that service learns which Banks' and Payees' logos are shown.
 */

/** A host name of dot-separated labels: letters, digits and inner hyphens, a dot at least. */
const HOST_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** The longest host name DNS allows. */
const MAX_HOST_LENGTH = 253;

/** The favicon size asked for: twice the 32px a logo is drawn at, for sharp high-DPI screens. */
const LOGO_SIZE_PX = 64;

/**
 * What a website as typed stands for: its bare host name (`https://www.UBS.com/ch/en` →
 * `ubs.com`), null when left blank, and undefined when it is not a website.
 */
export function normalizeWebsite(input: string): string | null | undefined {
  const typed = input.trim().toLowerCase();
  if (typed === '') return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(typed) ? typed : `https://${typed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  const host = url.hostname.replace(/^www\./, '');
  return isWebsiteHost(host) ? host : undefined;
}

/** Whether a host name is one a website may have (lower-case, dot-separated labels). */
export function isWebsiteHost(host: string): boolean {
  return host.length <= MAX_HOST_LENGTH && HOST_PATTERN.test(host);
}

/** Where a logo is fetched from: its website's favicon; null with no website. */
export function logoUrl(website: string | null): string | null {
  if (website === null) return null;
  const params = new URLSearchParams({ domain: website, sz: String(LOGO_SIZE_PX) });
  return `https://www.google.com/s2/favicons?${params.toString()}`;
}

/**
 * What stands in for a logo: the first letters of its first two words ("Crédit Agricole"
 * → "CA"), or the first two letters of a one-word name ("UBS" → "UB").
 */
export function monogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => Array.from(word));
  const letters = words.length > 1 ? [words[0]![0], words[1]![0]] : (words[0] ?? []).slice(0, 2);
  return letters.join('').toUpperCase();
}
