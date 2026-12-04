/**
 * Stores logos before a page asks for them, so the app serves them without fetching: the E2E
 * suite never reaches a real site.
 */
import type { ServiceContext } from '../../src/server/services/context';
import { getLogo, type SiteFetcher } from '../../src/server/services/logos';
import { createPayee, updatePayeeWebsite } from '../../src/server/services/payees';
import { withServices } from './services';

/** A transparent 1×1 PNG. */
export const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/**
 * Makes sure some Payee has `host` as its website, as the app keeps logos only for websites the
 * household has: a Payee named after it ("Website netflix.com") when none does yet.
 */
async function ensureWebsiteInUse(ctx: ServiceContext, host: string): Promise<void> {
  const used = await ctx.db.query(
    `SELECT 1 FROM bank WHERE website = $1 UNION ALL SELECT 1 FROM payee WHERE website = $1`,
    [host],
  );
  if (used.rows.length > 0) return;
  const payee = await createPayee(ctx, `Website ${host}`);
  await updatePayeeWebsite(ctx, payee.id, { website: host });
}

/**
 * Stores `host`'s logo as fetched now: the PNG above, or a remembered failure. A Payee has that
 * website afterwards (see ensureWebsiteInUse).
 */
export async function seedLogo(host: string, logo: 'png' | 'failure'): Promise<void> {
  const sites: SiteFetcher = {
    fetchPage: async () => ({ ok: false, reason: 'failed', detail: 'seeded' }),
    fetchIcon: async (url) =>
      logo === 'png'
        ? { ok: true, url, contentType: 'image/png', body: new Uint8Array(ONE_PIXEL_PNG) }
        : { ok: false, reason: 'failed', detail: 'seeded failure' },
  };
  await withServices(async (ctx) => {
    await ensureWebsiteInUse(ctx, host);
    await getLogo(ctx, sites, host, new Date());
  });
}
