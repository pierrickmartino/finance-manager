import { lookup as dnsLookup } from 'node:dns/promises';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { isWebsiteHost } from '@/lib/website';
import type { SiteFetcher, SiteFetchFailure, SiteFetchResult } from '@/server/services/logos';
import { isPublicAddress } from './public-address';

export interface SiteFetcherOptions {
  /** Every address a host name resolves to. Defaults to the system resolver. */
  lookup?: (host: string) => Promise<string[]>;
  /** Whether an address may be connected to. Defaults to public addresses only. */
  isAllowedAddress?: (address: string) => boolean;
  /** The only port each scheme may use. Defaults to 80 and 443. */
  defaultPorts?: Readonly<Record<'http:' | 'https:', number>>;
  /** How long each request, its body included, may take. Defaults to REQUEST_TIMEOUT_MS. */
  timeoutMs?: number;
}

const DEFAULT_PORTS = { 'http:': 80, 'https:': 443 } as const;

/** Redirects followed before giving up. */
export const MAX_REDIRECTS = 3;

/** How long each request (one redirect hop), its body included, may take. */
export const REQUEST_TIMEOUT_MS = 5_000;

/** The most of a homepage read: its head, where icon links are, comes first. */
export const PAGE_MAX_BYTES = 512 * 1024;

/** The most of an icon read; a larger one is not kept. */
export const ICON_MAX_BYTES = 128 * 1024;

/** The image types an icon may have. SVG is left out: it can carry script. */
export const ICON_CONTENT_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

const ICON_ACCEPT = [...ICON_CONTENT_TYPES].join(', ');

/** Says nothing about the app or the household. */
const USER_AGENT = 'Mozilla/5.0 (compatible)';

const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
const isSuccess = (status: number) => status >= 200 && status < 300;

/** Why a fetch stopped; turned into a failure result at the edge. */
class SiteFetchError extends Error {
  constructor(
    readonly reason: SiteFetchFailure['reason'],
    detail: string,
  ) {
    super(detail);
  }
}

const refuse = (detail: string) => new SiteFetchError('refused', detail);
const fail = (detail: string) => new SiteFetchError('failed', detail);

interface Answer {
  status: number;
  url: URL;
  contentType: string;
  response: IncomingMessage;
}

async function systemLookup(host: string): Promise<string[]> {
  const addresses = await dnsLookup(host, { all: true, verbatim: true });
  return addresses.map(({ address }) => address);
}

function mediaType(header: string | undefined): string {
  return (header ?? '').split(';')[0]!.trim().toLowerCase();
}

/** A socket lookup that always answers the address already checked, whatever the host. */
function pinnedLookup(address: string): LookupFunction {
  const family = isIP(address);
  return (_host, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
}

/** One request to a checked address. */
function request(url: URL, address: string, accept: string, signal: AbortSignal): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const outgoing = client.get(
      url,
      {
        agent: false,
        lookup: pinnedLookup(address),
        headers: { Accept: accept, 'User-Agent': USER_AGENT },
        signal,
      },
      (response) =>
        resolve({
          status: response.statusCode ?? 0,
          url,
          contentType: mediaType(response.headers['content-type']),
          response,
        }),
    );
    outgoing.on('error', (error) => reject(fail(`request failed: ${error.message}`)));
  });
}

interface Body {
  bytes: Buffer;
  /** Whether the body went past the limit and was cut there. */
  isCut: boolean;
}

/** Reads a body up to a byte limit, hanging up as soon as it goes past it. */
async function readBody(response: IncomingMessage, maxBytes: number): Promise<Body> {
  const chunks: Buffer[] = [];
  let length = 0;
  try {
    for await (const chunk of response) {
      chunks.push(chunk as Buffer);
      length += (chunk as Buffer).length;
      if (length > maxBytes) {
        response.destroy();
        return { bytes: Buffer.concat(chunks).subarray(0, maxBytes), isCut: true };
      }
    }
  } catch (error) {
    throw fail(`reading failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { bytes: Buffer.concat(chunks), isCut: false };
}

function toFailure(error: unknown): SiteFetchFailure {
  if (error instanceof SiteFetchError) {
    return { ok: false, reason: error.reason, detail: error.message };
  }
  return { ok: false, reason: 'failed', detail: error instanceof Error ? error.message : 'error' };
}

export function createSiteFetcher(options: SiteFetcherOptions = {}): SiteFetcher {
  const lookup = options.lookup ?? systemLookup;
  const isAllowedAddress = options.isAllowedAddress ?? isPublicAddress;
  const defaultPorts = options.defaultPorts ?? DEFAULT_PORTS;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  /** The URL to fetch, once its scheme and port are allowed. */
  function checkedUrl(url: string, base?: URL): URL {
    let target: URL;
    try {
      target = new URL(url, base);
    } catch {
      throw refuse(`not a URL: ${url}`);
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      throw refuse(`scheme not allowed: ${target.protocol}`);
    }
    const port = target.port === '' ? DEFAULT_PORTS[target.protocol] : Number(target.port);
    if (port !== defaultPorts[target.protocol]) throw refuse(`port not allowed: ${port}`);
    return target;
  }

  /** The address to connect to for a URL, once the URL and every address are allowed. */
  async function checkedAddress(url: URL): Promise<string> {
    if (!isWebsiteHost(url.hostname)) throw refuse(`not a website host: ${url.hostname}`);
    const addresses = await lookup(url.hostname).catch((error: unknown) => {
      throw fail(`lookup failed: ${error instanceof Error ? error.message : String(error)}`);
    });
    if (addresses.length === 0) throw fail(`no address for ${url.hostname}`);
    const blocked = addresses.find((address) => !isAllowedAddress(address));
    if (blocked !== undefined) throw refuse(`${url.hostname} resolves to ${blocked}`);
    return addresses[0]!;
  }

  /** The final answer for a URL, following redirects and checking every hop. */
  async function fetchFrom(url: string, accept: string): Promise<Answer> {
    let target = checkedUrl(url);
    for (let redirects = 0; ; redirects += 1) {
      const signal = AbortSignal.timeout(timeoutMs);
      const answer = await request(target, await checkedAddress(target), accept, signal);
      const location = answer.response.headers.location;
      if (!REDIRECT_STATUSES.has(answer.status) || location === undefined) {
        if (!isSuccess(answer.status)) {
          answer.response.destroy();
          throw fail(`${target.toString()} answered ${answer.status}`);
        }
        return answer;
      }
      answer.response.destroy();
      if (redirects === MAX_REDIRECTS) throw fail(`more than ${MAX_REDIRECTS} redirects`);
      target = checkedUrl(location, target);
    }
  }

  return {
    async fetchPage(url): Promise<SiteFetchResult<string>> {
      try {
        const answer = await fetchFrom(url, 'text/html');
        const { bytes } = await readBody(answer.response, PAGE_MAX_BYTES);
        return {
          ok: true,
          url: answer.url.toString(),
          contentType: answer.contentType,
          body: bytes.toString('utf8'),
        };
      } catch (error) {
        return toFailure(error);
      }
    },
    async fetchIcon(url): Promise<SiteFetchResult<Uint8Array>> {
      try {
        const answer = await fetchFrom(url, ICON_ACCEPT);
        if (!ICON_CONTENT_TYPES.has(answer.contentType)) {
          answer.response.destroy();
          throw fail(`not an icon: ${answer.contentType || 'no content type'}`);
        }
        const { bytes, isCut } = await readBody(answer.response, ICON_MAX_BYTES);
        if (isCut) throw fail(`icon larger than ${ICON_MAX_BYTES} bytes`);
        return {
          ok: true,
          url: answer.url.toString(),
          contentType: answer.contentType,
          body: new Uint8Array(bytes),
        };
      } catch (error) {
        return toFailure(error);
      }
    },
  };
}
