import { isWebsiteHost } from '@/lib/website';
import type { ServiceContext } from '../context';
import { websiteInUseSql } from './cleanup';
import { findIcon } from './discover';
import type { SiteFetcher } from './site';

/** A logo as served: the icon's bytes and its image type. */
export interface LogoImage {
  contentType: string;
  bytes: Uint8Array;
}

/** How long a stored logo is served before it is fetched again. */
export const LOGO_REFRESH_AFTER_DAYS = 30;

/** How long a failed fetch is remembered (the monogram shown, the site left alone). */
export const LOGO_RETRY_FAILURE_AFTER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

interface StoredLogo {
  logo: LogoImage | null;
  fetchedAt: Date;
}

async function readStoredLogo(ctx: ServiceContext, host: string): Promise<StoredLogo | null> {
  const result = await ctx.db.query<{
    image: Buffer | null;
    content_type: string | null;
    fetched_at: Date;
  }>(`SELECT image, content_type, fetched_at FROM logo WHERE host = $1`, [host]);
  const row = result.rows[0];
  if (!row) return null;
  const logo =
    row.image && row.content_type
      ? { contentType: row.content_type, bytes: new Uint8Array(row.image) }
      : null;
  return { logo, fetchedAt: row.fetched_at };
}

function isFresh(stored: StoredLogo, now: Date): boolean {
  const days = stored.logo ? LOGO_REFRESH_AFTER_DAYS : LOGO_RETRY_FAILURE_AFTER_DAYS;
  return now.getTime() - stored.fetchedAt.getTime() < days * DAY_MS;
}

async function isWebsiteInUse(ctx: ServiceContext, host: string): Promise<boolean> {
  const result = await ctx.db.query<{ in_use: boolean }>(
    `SELECT ${websiteInUseSql('$1::text')} AS in_use`,
    [host],
  );
  return result.rows[0]?.in_use === true;
}

/**
 * The icon of a website at the time it was fetched; null when the fetch failed. Stored only
 * while some Bank or Payee still has that website: one dropped during the fetch has had its logo
 * forgotten already (forgetUnusedLogos), and storing it now would bring it back for good.
 */
async function storeLogo(
  ctx: ServiceContext,
  host: string,
  logo: LogoImage | null,
  now: Date,
): Promise<void> {
  await ctx.db.query(
    `INSERT INTO logo (host, image, content_type, fetched_at)
     SELECT $1::text, $2::bytea, $3::text, $4::timestamptz WHERE ${websiteInUseSql('$1::text')}
     ON CONFLICT (host) DO UPDATE
       SET image = EXCLUDED.image, content_type = EXCLUDED.content_type,
           fetched_at = EXCLUDED.fetched_at`,
    [host, logo ? Buffer.from(logo.bytes) : null, logo?.contentType ?? null, now],
  );
}

/**
 * The logo of the website `host` as of `now` (ADR-0026), or null: show the monogram.
 *
 * Only for a website some Bank or Payee has: any other host is never fetched, so a request
 * can't make the server contact an arbitrary site.
 * Fetched from the site the first time it is asked for and kept, one per host (so shared by
 * every Bank and Payee with that website); refreshed after LOGO_REFRESH_AFTER_DAYS. A failure is
 * kept too, and for LOGO_RETRY_FAILURE_AFTER_DAYS the answer is null without fetching. A refresh
 * that fails drops the older logo: fail closed to the monogram, as for any doubtful site.
 * Concurrent requests for the same host share one lookup.
 */
export async function getLogo(
  ctx: ServiceContext,
  sites: SiteFetcher,
  host: string,
  now: Date,
): Promise<LogoImage | null> {
  if (!isWebsiteHost(host)) return null;
  const inFlight = logosInFlight.get(host);
  if (inFlight) return inFlight;
  const loading = loadLogo(ctx, sites, host, now).finally(() => logosInFlight.delete(host));
  logosInFlight.set(host, loading);
  return loading;
}

/**
 * The logo being looked up for each host right now, so concurrent requests for a host (a page
 * listing many Payees with one website) share one fetch rather than each fetching the site.
 */
const logosInFlight = new Map<string, Promise<LogoImage | null>>();

async function loadLogo(
  ctx: ServiceContext,
  sites: SiteFetcher,
  host: string,
  now: Date,
): Promise<LogoImage | null> {
  if (!(await isWebsiteInUse(ctx, host))) return null;
  const stored = await readStoredLogo(ctx, host);
  if (stored && isFresh(stored, now)) return stored.logo;
  const logo = await findIcon(sites, host);
  await storeLogo(ctx, host, logo, now);
  return logo;
}
