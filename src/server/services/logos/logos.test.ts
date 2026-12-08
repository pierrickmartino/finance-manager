import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createPayee, updatePayeeWebsite } from '../payees';
import { getLogo, LOGO_FETCH_BUDGET_MS, type SiteFetcher, type SiteFetchResult } from '.';

const t = setupTestDatabase();

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  // A logo is only looked up for a website the household has: ubs.com is a Payee's.
  await payeeWithWebsite('UBS card fees', 'ubs.com');
});
afterEach(() => {
  vi.useRealTimers();
  warn.mockRestore();
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);

type IconAnswer = SiteFetchResult<Uint8Array>;

const image = (bytes: Uint8Array, contentType = 'image/png'): IconAnswer => ({
  ok: true,
  url: 'https://ignored.example/favicon.ico',
  contentType,
  body: bytes,
});
const failure: IconAnswer = { ok: false, reason: 'failed', detail: 'unreachable' };

type PageAnswer = SiteFetchResult<string>;

/** A homepage whose answer came from `url` (after any redirects). */
const page = (html: string, url = 'https://ubs.com/', contentType = 'text/html'): PageAnswer => ({
  ok: true,
  url,
  contentType,
  body: html,
});

/** A homepage whose head declares these links. */
const homepage = (links: string, url?: string) =>
  page(`<!doctype html><html><head><title>Site</title>${links}</head><body>Hi</body></html>`, url);

/**
 * The only test double: a site fetcher whose icons and pages are set per URL. Records each
 * request, pages and icons alike.
 */
function fakeSites(icons: Record<string, IconAnswer> = {}, pages: Record<string, PageAnswer> = {}) {
  const requests: string[] = [];
  const fetcher: SiteFetcher = {
    fetchPage: async (url) => {
      requests.push(url);
      return pages[url] ?? { ok: false, reason: 'failed', detail: 'not found' };
    },
    fetchIcon: async (url) => {
      requests.push(url);
      return icons[url] ?? { ok: false, reason: 'failed', detail: 'not found' };
    },
  };
  return { fetcher, requests, icons };
}

async function payeeWithWebsite(name: string, website: string) {
  const payee = await createPayee(t.ctx, name);
  return updatePayeeWebsite(t.ctx, payee.id, { website });
}

async function isStored(host: string): Promise<boolean> {
  const result = await t.ctx.db.query(`SELECT 1 FROM logo WHERE host = $1`, [host]);
  return result.rows.length > 0;
}

const at = (iso: string) => new Date(iso);
const NOW = at('2026-12-01T10:00:00Z');
const icon = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, n]);

describe('getLogo', () => {
  it("fetches a site's /favicon.ico the first time and serves it", async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG, 'image/x-icon') });

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));

    expect(logo).toEqual({ contentType: 'image/x-icon', bytes: PNG });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/favicon.ico']);
  });

  it('serves the stored logo for 30 days without fetching again', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });
    await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-01T10:00:00Z'));
    sites.icons['https://ubs.com/favicon.ico'] = image(new Uint8Array([9]), 'image/gif');

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-31T09:59:00Z'));

    expect(logo).toEqual({ contentType: 'image/png', bytes: PNG });
    expect(sites.requests).toHaveLength(2);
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
    expect(sites.requests).toHaveLength(4);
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
    // The failure tried ubs.com and www.ubs.com, two requests each.
    expect(sites.requests).toHaveLength(6);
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
    expect(sites.requests).toEqual(['https://netflix.com/', 'https://netflix.com/favicon.ico']);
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
    // The failed refresh tried ubs.com and www.ubs.com, two requests each.
    expect(sites.requests).toHaveLength(6);
  });

  it('fetches once for concurrent first requests of the same website', async () => {
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });

    const logos = await Promise.all([
      getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW),
      getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW),
      getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW),
    ]);

    expect(logos).toEqual(Array(3).fill({ contentType: 'image/png', bytes: PNG }));
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/favicon.ico']);
  });

  it('gives up and remembers the failure when the site takes longer than the budget', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let started!: () => void;
    const isStarted = new Promise<void>((resolve) => (started = resolve));
    const sites = fakeSites({ 'https://ubs.com/favicon.ico': image(PNG) });
    sites.fetcher.fetchPage = (url) => {
      sites.requests.push(url);
      started();
      return new Promise(() => {}); // never answers
    };

    const pending = getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);
    await isStarted;
    await vi.advanceTimersByTimeAsync(LOGO_FETCH_BUDGET_MS);
    const logo = await pending;
    vi.useRealTimers();
    const withinAWeek = await getLogo(t.ctx, sites.fetcher, 'ubs.com', at('2026-12-02T10:00:00Z'));

    expect(logo).toBeNull();
    expect(withinAWeek).toBeNull();
    expect(sites.requests).toEqual(['https://ubs.com/']);
  });

  it('logs why a fetch failed, with the host', async () => {
    const sites = fakeSites({
      'https://ubs.com/favicon.ico': {
        ok: false,
        reason: 'refused',
        detail: 'ubs.com resolves to 10.0.0.1',
      },
    });

    await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(warn).toHaveBeenCalledWith(
      'Logo fetch failed',
      expect.objectContaining({
        host: 'ubs.com',
        reason: 'refused',
        detail: 'ubs.com resolves to 10.0.0.1',
      }),
    );
  });

  it('fetches nothing for a website no Bank or Payee has', async () => {
    const sites = fakeSites({ 'https://credit-suisse.com/favicon.ico': image(PNG) });

    const logo = await getLogo(t.ctx, sites.fetcher, 'credit-suisse.com', NOW);

    expect(logo).toBeNull();
    expect(sites.requests).toEqual([]);
    expect(await isStored('credit-suisse.com')).toBe(false);
  });

  it('keeps no logo of a website its last Payee dropped while it was being fetched', async () => {
    const payee = await payeeWithWebsite('Netflix', 'netflix.com');
    const sites = fakeSites();
    sites.fetcher.fetchIcon = async (url) => {
      sites.requests.push(url);
      await updatePayeeWebsite(t.ctx, payee.id, { website: null });
      return image(PNG);
    };

    await getLogo(t.ctx, sites.fetcher, 'netflix.com', NOW);

    expect(await isStored('netflix.com')).toBe(false);
  });

  it('tries the www. host when the bare domain has no icon, as clubmed.ch does', async () => {
    await payeeWithWebsite('Club Med', 'clubmed.ch');
    const sites = fakeSites(
      { 'https://www.clubmed.ch/favicon-light.ico': image(PNG, 'image/x-icon') },
      {
        'https://www.clubmed.ch/': homepage(
          '<link rel="icon" href="/favicon-light.ico">',
          'https://www.clubmed.ch/',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'clubmed.ch', NOW);

    expect(logo).toEqual({ contentType: 'image/x-icon', bytes: PNG });
    expect(sites.requests).toEqual([
      'https://clubmed.ch/',
      'https://clubmed.ch/favicon.ico',
      'https://www.clubmed.ch/',
      'https://www.clubmed.ch/favicon-light.ico',
    ]);
    expect(await isStored('clubmed.ch')).toBe(true);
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

describe('getLogo, finding the icon a homepage declares', () => {
  it("uses the homepage's apple-touch-icon before /favicon.ico", async () => {
    const sites = fakeSites(
      {
        'https://ubs.com/touch.png': image(icon(1)),
        'https://ubs.com/favicon.ico': image(icon(2)),
      },
      { 'https://ubs.com/': homepage('<link rel="apple-touch-icon" href="/touch.png">') },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(1) });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/touch.png']);
  });

  it('tries the icon links when the touch icon is no image, before /favicon.ico', async () => {
    const sites = fakeSites(
      {
        'https://ubs.com/touch.png': image(new TextEncoder().encode('<svg/>'), 'image/svg+xml'),
        'https://ubs.com/icon.png': image(icon(1)),
        'https://ubs.com/favicon.ico': image(icon(2)),
      },
      {
        'https://ubs.com/': homepage(
          '<link rel="icon" href="/icon.png"><link rel="apple-touch-icon" href="/touch.png">',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(1) });
    expect(sites.requests).toEqual([
      'https://ubs.com/',
      'https://ubs.com/touch.png',
      'https://ubs.com/icon.png',
    ]);
  });

  it('picks the smallest declared size that is at least 64px', async () => {
    const sites = fakeSites(
      Object.fromEntries(
        [16, 192, 96, 32].map((size) => [`https://ubs.com/${size}.png`, image(icon(size))]),
      ),
      {
        'https://ubs.com/': homepage(`
          <link rel="icon" sizes="16x16" href="/16.png">
          <link rel="icon" sizes="192x192" href="/192.png">
          <link rel="icon" sizes="96x96" href="/96.png">
          <link rel="icon" sizes="32x32" href="/32.png">`),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(96) });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/96.png']);
  });

  it('picks the largest declared size when none is 64px', async () => {
    const sites = fakeSites(
      Object.fromEntries(
        [16, 48, 32].map((size) => [`https://ubs.com/${size}.png`, image(icon(size))]),
      ),
      {
        'https://ubs.com/': homepage(`
          <link rel="icon" sizes="16x16" href="/16.png">
          <link rel="icon" sizes="48x48" href="/48.png">
          <link rel="icon" sizes="32x32" href="/32.png">`),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(48) });
  });

  it('tries declared sizes below 64px, largest first, before icons of no declared size', async () => {
    const sites = fakeSites(
      {},
      {
        'https://ubs.com/': homepage(`
          <link rel="icon" href="/unsized.png">
          <link rel="icon" sizes="16x16" href="/16.png">
          <link rel="icon" sizes="128x128" href="/128.png">
          <link rel="icon" sizes="32x32" href="/32.png">
          <link rel="icon" sizes="64x64" href="/64.png">`),
      },
    );

    await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(sites.requests.slice(1, 6)).toEqual(
      ['64', '128', '32', '16', 'unsized'].map((name) => `https://ubs.com/${name}.png`),
    );
  });

  it('treats apple-touch-icon-precomposed as a touch icon', async () => {
    const sites = fakeSites(
      { 'https://ubs.com/touch.png': image(icon(1)), 'https://ubs.com/icon.png': image(icon(2)) },
      {
        'https://ubs.com/': homepage(
          '<link rel="icon" href="/icon.png"><link rel="apple-touch-icon-precomposed" href="/touch.png">',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(1) });
  });

  it('resolves icon links against the homepage it was redirected to', async () => {
    const sites = fakeSites(
      {
        'https://www.ubs.com/ch/assets/touch.png': failure,
        'https://cdn.ubs.net/icon.png': image(icon(2)),
      },
      {
        'https://ubs.com/': homepage(
          `<link rel="apple-touch-icon" href="assets/touch.png">
           <link rel="icon" href="//cdn.ubs.net/icon.png">`,
          'https://www.ubs.com/ch/en.html',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(2) });
    expect(sites.requests).toEqual([
      'https://ubs.com/',
      'https://www.ubs.com/ch/assets/touch.png',
      'https://cdn.ubs.net/icon.png',
    ]);
  });

  it("resolves icon links against the page's <base href>, when it declares one", async () => {
    const sites = fakeSites(
      { 'https://www.ubs.com/assets/logo.png': image(icon(3)) },
      {
        'https://ubs.com/': homepage(
          `<base href="/assets/"><link rel="icon" href="logo.png">`,
          'https://www.ubs.com/ch/en.html',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(3) });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://www.ubs.com/assets/logo.png']);
  });

  it('ignores tags inside HTML comments', async () => {
    const sites = fakeSites(
      { 'https://ubs.com/logo.png': image(icon(5)) },
      {
        'https://ubs.com/': homepage(
          `<!-- <base href="/old/"> <link rel="apple-touch-icon" href="old.png"> -->
           <link rel="icon" href="logo.png">`,
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(5) });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/logo.png']);
  });

  it('ignores a <base href> that is not a web address', async () => {
    const sites = fakeSites(
      { 'https://ubs.com/logo.png': image(icon(4)) },
      {
        'https://ubs.com/': homepage(
          `<base href="javascript:alert(1)//"><link rel="icon" href="logo.png">`,
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(4) });
  });

  const DECLARES_ICON = '<link rel="icon" href="/icon.png">';

  it.each<[string, PageAnswer]>([
    ['cannot be fetched', failure as PageAnswer],
    ['is not HTML', page(DECLARES_ICON, 'https://ubs.com/', 'application/json')],
    ['declares no icon', homepage('<link rel="stylesheet" href="/icon.png">')],
    ['is not markup at all', page('\u0000\u0001<<<>>>"\'=<link', 'https://ubs.com/')],
    ['declares icons at URLs that do not parse', homepage('<link rel=icon href="https://[::">')],
    ['declares icons that are not on the web', homepage('<link rel=icon href="data:image/png,x">')],
    [
      'was cut at the size limit inside a tag',
      page(`<html><head>${'<meta name="x">'.repeat(100)}<link rel="icon" href="/icon`),
    ],
  ])('falls back to /favicon.ico when the homepage %s', async (_what, answer) => {
    const sites = fakeSites(
      { 'https://ubs.com/icon.png': image(icon(1)), 'https://ubs.com/favicon.ico': image(icon(2)) },
      { 'https://ubs.com/': answer },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(2) });
    expect(sites.requests).toEqual(['https://ubs.com/', 'https://ubs.com/favicon.ico']);
  });

  it('falls back to /favicon.ico when no declared icon is a valid image', async () => {
    const sites = fakeSites(
      {
        'https://ubs.com/touch.png': failure,
        'https://ubs.com/icon.png': image(new Uint8Array([]), 'image/png'),
        'https://ubs.com/favicon.ico': image(icon(2)),
      },
      {
        'https://ubs.com/': homepage(
          '<link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="/icon.png">',
        ),
      },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(2) });
    expect(sites.requests).toHaveLength(4);
  });

  it('tries at most 5 declared icons, so a page cannot make it fetch without end', async () => {
    const links = Array.from({ length: 50 }, (_, i) => `<link rel="icon" href="/${i}.png">`);
    const sites = fakeSites(
      { 'https://ubs.com/favicon.ico': image(icon(2)) },
      { 'https://ubs.com/': homepage(links.join('')) },
    );

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toEqual({ contentType: 'image/png', bytes: icon(2) });
    expect(sites.requests).toEqual([
      'https://ubs.com/',
      ...[0, 1, 2, 3, 4].map((i) => `https://ubs.com/${i}.png`),
      'https://ubs.com/favicon.ico',
    ]);
  });

  it('shows no logo when neither the declared icons nor /favicon.ico are images', async () => {
    const sites = fakeSites({}, { 'https://ubs.com/': homepage(DECLARES_ICON) });

    const logo = await getLogo(t.ctx, sites.fetcher, 'ubs.com', NOW);

    expect(logo).toBeNull();
    expect(sites.requests).toEqual([
      'https://ubs.com/',
      'https://ubs.com/icon.png',
      'https://ubs.com/favicon.ico',
      'https://www.ubs.com/',
      'https://www.ubs.com/favicon.ico',
    ]);
  });
});
