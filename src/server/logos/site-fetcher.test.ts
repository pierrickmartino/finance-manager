import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isPublicAddress } from './public-address';
import {
  createSiteFetcher,
  MAX_REDIRECTS,
  ICON_MAX_BYTES,
  PAGE_MAX_BYTES,
  type SiteFetcherOptions,
} from './site-fetcher';

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

let server: Server;
let port: number;
let handle: Handler;
let requests: IncomingMessage[];

beforeEach(async () => {
  requests = [];
  handle = (_request, response) => response.writeHead(404).end();
  server = createServer((request, response) => {
    requests.push(request);
    handle(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** A fetcher that reaches the local server for every host, as if the server were the site. */
function localFetcher(options: SiteFetcherOptions = {}) {
  return createSiteFetcher({
    lookup: async () => ['127.0.0.1'],
    isAllowedAddress: () => true,
    allowedPorts: { 'http:': port, 'https:': 443 },
    ...options,
  });
}

const site = (path = '/', host = 'shop.example') => `http://${host}:${port}${path}`;

describe('site fetcher', () => {
  it('fetches a page as text with its media type', async () => {
    handle = (_request, response) =>
      response
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end('<link rel="icon" href="/i.png">');

    const result = await localFetcher().fetchPage(site());

    expect(result).toEqual({
      ok: true,
      url: site(),
      contentType: 'text/html',
      body: '<link rel="icon" href="/i.png">',
    });
    expect(requests[0]!.headers.host).toBe(`shop.example:${port}`);
  });

  it.each(['localhost', 'intranet', 'shop_1.example', '-shop.example'])(
    'refuses the host %s, which is not a website',
    async (host) => {
      const result = await localFetcher().fetchPage(site('/', host));

      expect(result).toMatchObject({ ok: false, reason: 'refused' });
      expect(requests).toHaveLength(0);
    },
  );

  it.each(['ftp://shop.example/', 'file:///etc/passwd', 'data:text/html,hi'])(
    'refuses the scheme of %s',
    async (url) => {
      expect(await localFetcher().fetchPage(url)).toMatchObject({ ok: false, reason: 'refused' });
    },
  );

  it('refuses a port other than the scheme’s default', async () => {
    const result = await localFetcher().fetchPage(`http://shop.example:${port + 1}/`);

    expect(result).toMatchObject({ ok: false, reason: 'refused' });
  });

  it('connects to the address it checked, even if the host resolves elsewhere later', async () => {
    const answers = [['127.0.0.1'], ['10.0.0.1']];
    handle = (_request, response) => response.writeHead(200).end('ok');
    const fetcher = localFetcher({
      lookup: async () => answers.shift() ?? ['10.0.0.1'],
      isAllowedAddress: (address) => address === '127.0.0.1',
    });

    expect(await fetcher.fetchPage(site())).toMatchObject({ ok: true, body: 'ok' });
  });

  it('sends no cookies and a generic User-Agent', async () => {
    handle = (request, response) =>
      request.url === '/'
        ? response.writeHead(302, { Location: '/home', 'Set-Cookie': 'session=1' }).end()
        : response.writeHead(200).end('home');

    await localFetcher().fetchPage(site());

    expect(requests.map((request) => request.headers.cookie)).toEqual([undefined, undefined]);
    expect(requests[0]!.headers['user-agent']).toBe('Mozilla/5.0 (compatible)');
  });

  it('follows redirects and reports where the answer came from', async () => {
    handle = (request, response) =>
      request.url === '/'
        ? response.writeHead(301, { Location: site('/en/', 'www.shop.example') }).end()
        : response.writeHead(200, { 'Content-Type': 'text/html' }).end('home');

    const result = await localFetcher().fetchPage(site());

    expect(result).toMatchObject({ ok: true, url: site('/en/', 'www.shop.example'), body: 'home' });
    expect(requests[1]!.headers.host).toBe(`www.shop.example:${port}`);
  });

  it(`gives up after ${MAX_REDIRECTS} redirects`, async () => {
    handle = (request, response) => response.writeHead(302, { Location: `${request.url}x` }).end();

    const result = await localFetcher().fetchPage(site());

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
    expect(requests).toHaveLength(MAX_REDIRECTS + 1);
  });

  it.each([
    ['another scheme', () => 'ftp://shop.example/'],
    ['another port', () => `http://shop.example:${port + 1}/`],
    ['a host that is not a website', () => site('/', 'intranet')],
  ])('refuses a redirect to %s', async (_kind, location) => {
    handle = (_request, response) => response.writeHead(302, { Location: location() }).end();

    expect(await localFetcher().fetchPage(site())).toMatchObject({ ok: false, reason: 'refused' });
    expect(requests).toHaveLength(1);
  });

  it('fails when a site does not answer in time', async () => {
    handle = () => {};

    const result = await localFetcher({ timeoutMs: 100 }).fetchPage(site());

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
  });

  it('fails when the host name does not resolve in time', async () => {
    const fetcher = localFetcher({ lookup: () => new Promise(() => {}), timeoutMs: 100 });

    expect(await fetcher.fetchPage(site())).toMatchObject({ ok: false, reason: 'failed' });
    expect(requests).toHaveLength(0);
  });

  it('fails without a request once the caller has run out of time', async () => {
    const result = await localFetcher().fetchIcon(site('/favicon.ico'), AbortSignal.abort());

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
    expect(requests).toHaveLength(0);
  });

  it('stops a request when the caller runs out of time', async () => {
    handle = () => {};
    const budget = new AbortController();
    setTimeout(() => budget.abort(), 100);

    const result = await localFetcher().fetchPage(site(), budget.signal);

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
  });

  it('fails when a site stops sending its body', async () => {
    handle = (_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html' });
      response.write('<html>');
    };

    const result = await localFetcher({ timeoutMs: 100 }).fetchPage(site());

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
  });

  it('cuts a page at the byte limit and stops reading', async () => {
    let sent = 0;
    handle = (_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html' });
      const chunk = 'a'.repeat(64 * 1024);
      const send = () => {
        // An endless page: only the fetcher hanging up ends it.
        while (response.write(chunk)) sent += chunk.length;
        sent += chunk.length;
        if (sent < 100 * PAGE_MAX_BYTES) response.once('drain', send);
      };
      send();
    };

    const result = await localFetcher().fetchPage(site());

    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.body).toBe('a'.repeat(PAGE_MAX_BYTES));
    expect(sent).toBeLessThan(100 * PAGE_MAX_BYTES);
  });

  it('fails on an error status', async () => {
    handle = (_request, response) => response.writeHead(500).end('oops');

    expect(await localFetcher().fetchPage(site())).toMatchObject({ ok: false, reason: 'failed' });
  });
});

describe('site fetcher, for icons', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

  it.each([
    'image/png',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'IMAGE/PNG; charset=binary',
  ])('fetches an icon served as %s, as bytes', async (type) => {
    handle = (_request, response) => response.writeHead(200, { 'Content-Type': type }).end(PNG);

    const result = await localFetcher().fetchIcon(site('/favicon.ico'));

    expect(result).toEqual({
      ok: true,
      url: site('/favicon.ico'),
      contentType: type.split(';')[0]!.toLowerCase(),
      body: new Uint8Array(PNG),
    });
  });

  it.each(['image/svg+xml', 'text/html', 'application/octet-stream', undefined])(
    'fails for an icon served as %s',
    async (type) => {
      handle = (_request, response) =>
        response.writeHead(200, type ? { 'Content-Type': type } : {}).end('<svg/>');

      const result = await localFetcher().fetchIcon(site('/favicon.ico'));

      expect(result).toMatchObject({ ok: false, reason: 'failed' });
    },
  );

  it('fails for an icon larger than the limit', async () => {
    handle = (_request, response) =>
      response
        .writeHead(200, { 'Content-Type': 'image/png' })
        .end(Buffer.alloc(ICON_MAX_BYTES + 1));

    const result = await localFetcher().fetchIcon(site('/favicon.ico'));

    expect(result).toMatchObject({ ok: false, reason: 'failed' });
  });

  it('accepts an icon of exactly the limit', async () => {
    handle = (_request, response) =>
      response.writeHead(200, { 'Content-Type': 'image/png' }).end(Buffer.alloc(ICON_MAX_BYTES));

    const result = await localFetcher().fetchIcon(site('/favicon.ico'));

    expect(result.ok && result.body.length).toBe(ICON_MAX_BYTES);
  });

  it('refuses an icon on a private address, as a page is', async () => {
    const fetcher = createSiteFetcher({
      lookup: async () => ['10.0.0.1'],
      allowedPorts: { 'http:': port, 'https:': 443 },
    });

    expect(await fetcher.fetchIcon(site('/favicon.ico'))).toMatchObject({
      ok: false,
      reason: 'refused',
    });
  });
});

describe('site fetcher with the real address policy', () => {
  it.each([
    ['loopback', '127.0.0.1'],
    ['private', '192.168.1.10'],
    ['link-local', '169.254.169.254'],
    ['IPv4-mapped loopback', '::ffff:127.0.0.1'],
  ])('refuses a host that resolves to a %s address', async (_kind, address) => {
    const fetcher = createSiteFetcher({
      lookup: async () => [address],
      allowedPorts: { 'http:': port, 'https:': 443 },
    });

    const result = await fetcher.fetchPage(site());

    expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(requests).toHaveLength(0);
  });

  it('refuses a host when any one of its addresses is not public', async () => {
    const fetcher = createSiteFetcher({
      lookup: async () => ['93.184.215.14', '127.0.0.1'],
      allowedPorts: { 'http:': port, 'https:': 443 },
    });

    expect(await fetcher.fetchPage(site())).toMatchObject({ ok: false, reason: 'refused' });
    expect(requests).toHaveLength(0);
  });

  it('refuses a redirect from a public site to a private address', async () => {
    // The local server stands in for the public site; the redirect target is checked for real.
    handle = (_request, response) =>
      response.writeHead(302, { Location: site('/admin', 'router.example') }).end();
    const fetcher = createSiteFetcher({
      lookup: async (host) => (host === 'shop.example' ? ['127.0.0.1'] : ['192.168.1.1']),
      isAllowedAddress: (address) => address === '127.0.0.1' || isPublicAddress(address),
      allowedPorts: { 'http:': port, 'https:': 443 },
    });

    const result = await fetcher.fetchPage(site());

    expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(requests.map((request) => request.url)).toEqual(['/']);
  });

  it('refuses a loopback address with the real lookup too', async () => {
    const result = await createSiteFetcher().fetchPage('http://127.0.0.1/');

    expect(result).toMatchObject({ ok: false, reason: 'refused' });
  });

  it('fails, without throwing, for a host that does not resolve', async () => {
    const fetcher = createSiteFetcher({
      lookup: () => Promise.reject(new Error('ENOTFOUND')),
    });

    expect(await fetcher.fetchPage('https://shop.example/')).toMatchObject({
      ok: false,
      reason: 'failed',
    });
  });
});
