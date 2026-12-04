/**
 * Stores logos before a page asks for them, so the app serves them without fetching: the E2E
 * suite never reaches a real site.
 */
import { getLogo, type SiteFetcher } from '../../src/server/services/logos';
import { withServices } from './services';

/** A transparent 1×1 PNG. */
export const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/** Stores `host`'s logo as fetched now: the PNG above, or a remembered failure. */
export async function seedLogo(host: string, logo: 'png' | 'failure'): Promise<void> {
  const sites: SiteFetcher = {
    fetchPage: async () => ({ ok: false, reason: 'failed', detail: 'seeded' }),
    fetchIcon: async (url) =>
      logo === 'png'
        ? { ok: true, url, contentType: 'image/png', body: new Uint8Array(ONE_PIXEL_PNG) }
        : { ok: false, reason: 'failed', detail: 'seeded failure' },
  };
  await withServices((ctx) => getLogo(ctx, sites, host, new Date()));
}
