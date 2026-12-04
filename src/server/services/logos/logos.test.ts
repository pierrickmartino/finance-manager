import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createPayee, updatePayeeWebsite } from '../payees';
import { getLogo, type SiteFetcher, type SiteFetchResult } from '.';

const t = setupTestDatabase();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);

type IconAnswer = SiteFetchResult<Uint8Array>;

const image = (bytes: Uint8Array, contentType = 'image/png'): IconAnswer => ({
  ok: true,
  url: 'https://ignored.example/favicon.ico',
  contentType,
  body: bytes,
});
const failure: IconAnswer = { ok: false, reason: 'failed', detail: 'unreachable' };

/** The only test double: a site fetcher whose icons are set per URL. Records each request. */
function fakeSites(icons: Record<string, IconAnswer> = {}) {
  const requests: string[] = [];
  const fetcher: SiteFetcher = {
    fetchPage: async (url) => {
      requests.push(url);
      return { ok: false, reason: 'failed', detail: 'no homepage in this fake' };
    },
    fetchIcon: async (url) => {
      requests.push(url);
      return icons[url] ?? { ok: false, reason: 'failed', detail: 'not found' };
    },
  };
  return { fetcher, requests, icons };
}

const at = (iso: string) => new Date(iso);

describe('getLogo', () => {
  it("fetches a site's /favicon.ico the first time and serves it", async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG, 'image/x-icon') });

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));

    expect(logo).toEqual({ contentType: 'image/x-icon', bytes: PNG });
    expect(sites.requests).toEqual(['https://ubs.com/favicon.ico']);
  });

  it('serves the stored logo for 30 days without fetching again', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });
    await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));
    sites.icons['https://ubs.com/favicon.ico'] = image(new Uint8Array([9]), 'image/gif');

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-31T09:59:00Z'));

    expect(logo).toEqual({ contentType: 'image/png', bytes: PNG });
    expect(sites.requests).toHaveLength(1);
  });

  it('fetches the logo again after 30 days', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });
    await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));
    const rebranded = new Uint8Array([9]);
    sites.icons['https://ubs.com/favicon.ico'] = image(rebranded, 'image/gif');

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-31T10:00:00Z'));
    const later = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2027-01-15T10:00:00Z'));

    expect(logo).toEqual({ contentType: 'image/gif', bytes: rebranded });
    expect(later).toEqual(logo);
    expect(sites.requests).toHaveLength(2);
  });

  it('remembers a failure for 7 days, then tries again', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': failure });

    const first = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));
    sites.icons['https://ubs.com/favicon.ico'] = image(PNG);
    const withinAWeek = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-08T09:59:00Z'));
    const afterAWeek = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-08T10:00:00Z'));

    expect(first).toBeNull();
    expect(withinAWeek).toBeNull();
    expect(afterAWeek).toEqual({ contentType: 'image/png', bytes: PNG });
    expect(sites.requests).toHaveLength(2);
  });

  it.each([
    ['a page', 'text/html'],
    ['an SVG, which can carry script', 'image/svg+xml'],
  ])('shows no logo when the site answers %s', async (_what, contentType) => {
    const sites = fakeSites({
      'https://ubs.com/favicon.ico': image(new TextEncoder().encode('<svg/>'), contentType),
    });

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));

    expect(logo).toBeNull();
  });

  it('shares one stored logo between two Payees with the same website', async () => {
    const sites = fakeSites({ 'https://netflix.com/favicon.ico': image(PNG) });
    const payees = [await createPayee(t.ctx, 'Netflix'), await createPayee(t.ctx, 'Netflix CH')];
    const websites = await Promise.all(
      payees.map(async (payee) => {
        const updated = await updatePayeeWebsite(t.ctx, payee.id, { website: 'www.netflix.com' });
        return updated.website!;
      }),
    );

    const logos = [];
    for (const website of websites) {
      logos.push(await getLogo(t.ctx, sites.fetcher, website, at('2026-12-01T10:00:00Z')));
    }

    expect(logos).toEqual([
      { contentType: 'image/png', bytes: PNG },
      { contentType: 'image/png', bytes: PNG },
    ]);
    expect(sites.requests).toEqual(['https://netflix.com/favicon.ico']);
  });

  it('drops a stored logo whose refresh fails, and shows none for 7 days', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });
    await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));
    sites.icons['https://ubs.com/favicon.ico'] = failure;

    const refreshed = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-31T10:00:00Z'));
    sites.icons['https://ubs.com/favicon.ico'] = image(PNG);
    const withinAWeek = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2027-01-07T09:59:00Z'));

    expect(refreshed).toBeNull();
    expect(withinAWeek).toBeNull();
    expect(sites.requests).toHaveLength(2);
  });

  it.each(['localhost', 'UBS.com', 'ubs.com/admin', 'ubs.com:8080'])(
    'fetches nothing for %s, which is not a website',
    async (host) => {
      const sites = fakeSites();

      const logo = await getLogo(t.ctx, sites.fetcher, host, at('2026-12-01T10:00:00Z'));

      expect(logo).toBeNull();
      expect(sites.requests).toEqual([]);
    },
  );
});
