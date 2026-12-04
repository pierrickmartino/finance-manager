import type { LogoImage } from './logos';
import { ICON_CONTENT_TYPES, type SiteFetcher } from './site';

/**
 * Finds a website's icon: for now its `/favicon.ico`. Null when the site has no usable icon.
 */
export async function findIcon(sites: SiteFetcher, host: string): Promise<LogoImage | null> {
  const answer = await sites.fetchIcon(`https://${host}/favicon.ico`);
  // The fetcher checks too; a logo is served from the app's origin, so never trust one check.
  if (!answer.ok || !ICON_CONTENT_TYPES.has(answer.contentType) || answer.body.length === 0) {
    return null;
  }
  return { contentType: answer.contentType, bytes: answer.body };
}
