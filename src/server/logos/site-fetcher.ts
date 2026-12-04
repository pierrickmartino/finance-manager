import { lookup as dnsLookup } from 'node:dns/promises';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { isWebsiteHost } from '@/lib/website';
import {
  ICON_CONTENT_TYPES,
  type SiteFetcher,
  type SiteFetchFailure,
  type SiteFetchSuccess,
} from '@/server/services/logos';
import { isPublicAddress } from './public-address';

export interface SiteFetcherOptions {
  /** Every address a host name resolves to. Defaults to the system resolver. */
  lookup?: (host: string) => Promise<string[]>;
  /** Whether an address may be connected to. Defaults to public addresses only. */
  isAllowedAddress?: (address: string) => boolean;
  /** The only port each scheme may use. Defaults to each scheme's standard port, 80 and 443. */
  allowedPorts?: AllowedPorts;
  /** How long each request, its lookup and body included, may take. Defaults to REQUEST_TIMEOUT_MS. */
  timeoutMs?: number;
}

type WebScheme = 'http:' | 'https:';
type AllowedPorts = Readonly<Record<WebScheme, number>>;

/** The port a URL of each scheme uses when it names none. */
const STANDARD_PORTS: AllowedPorts = { 'http:': 80, 'https:': 443 };

/** The only ports a site is fetched on: the standard ones, so no other service is reached. */
const ALLOWED_PORTS: AllowedPorts = STANDARD_PORTS;

/** The options with every default filled in. */
type Policy = Required<SiteFetcherOptions>;

/** Redirects followed before giving up. */
export const MAX_REDIRECTS = 3;

/** How long each request (one redirect hop), its lookup and body included, may take. */
export const REQUEST_TIMEOUT_MS = 5_000;

/** The most of a homepage read: its head, where icon links are, comes first. */
export const PAGE_MAX_BYTES = 512 * 1024;

/** The most of an icon read; a larger one is not kept. */
export const ICON_MAX_BYTES = 128 * 1024;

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

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
    throw fail(`reading failed: ${errorMessage(error)}`);
  }
  return { bytes: Buffer.concat(chunks), isCut: false };
}

function toFailure(error: unknown): SiteFetchFailure {
  if (error instanceof SiteFetchError) {
    return { ok: false, reason: error.reason, detail: error.message };
  }
  return { ok: false, reason: 'failed', detail: errorMessage(error) };
}

/** `promise`, or a failure as soon as `signal` aborts: for work that can't be stopped itself. */
function abortable<T>(promise: Promise<T>, signal: AbortSignal, detail: string): Promise<T> {
  if (signal.aborted) return Promise.reject(fail(detail));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(fail(detail));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/** The URL to fetch, once its scheme and port are allowed. */
function checkedUrl(policy: Policy, url: string, base?: URL): URL {
  const target = URL.parse(url, base);
  if (!target) throw refuse(`not a URL: ${url}`);
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw refuse(`scheme not allowed: ${target.protocol}`);
  }
  const scheme = target.protocol;
  // URL leaves `port` empty when it is the scheme's standard one.
  const port = target.port === '' ? STANDARD_PORTS[scheme] : Number(target.port);
  const isAllowedPort = port === policy.allowedPorts[scheme];
  if (!isAllowedPort) throw refuse(`port not allowed: ${port}`);
  return target;
}

/** The address to connect to for a URL, once the URL and every address are allowed. */
async function checkedAddress(policy: Policy, url: URL, signal: AbortSignal): Promise<string> {
  const host = url.hostname;
  if (!isWebsiteHost(host)) throw refuse(`not a website host: ${host}`);
  const lookup = policy.lookup(host).catch((error: unknown) => {
    throw fail(`lookup failed: ${errorMessage(error)}`);
  });
  const addresses = await abortable(lookup, signal, `lookup of ${host} ran out of time`);
  if (addresses.length === 0) throw fail(`no address for ${host}`);
  const blocked = addresses.find((address) => !policy.isAllowedAddress(address));
  if (blocked !== undefined) throw refuse(`${host} resolves to ${blocked}`);
  return addresses[0]!;
}

/** One hop: its lookup and request, within the hop's timeout and the caller's budget. */
async function fetchHop(
  policy: Policy,
  target: URL,
  accept: string,
  budget?: AbortSignal,
): Promise<Answer> {
  const timeout = AbortSignal.timeout(policy.timeoutMs);
  const signal = budget ? AbortSignal.any([timeout, budget]) : timeout;
  return request(target, await checkedAddress(policy, target, signal), accept, signal);
}

/** The final answer for a URL, following redirects and checking every hop. */
async function fetchFrom(
  policy: Policy,
  url: string,
  accept: string,
  budget?: AbortSignal,
): Promise<Answer> {
  let target = checkedUrl(policy, url);
  for (let redirects = 0; ; redirects += 1) {
    const answer = await fetchHop(policy, target, accept, budget);
    const location = answer.response.headers.location;
    if (!REDIRECT_STATUSES.has(answer.status) || location === undefined) {
      if (isSuccess(answer.status)) return answer;
      answer.response.destroy();
      throw fail(`${target.toString()} answered ${answer.status}`);
    }
    answer.response.destroy();
    if (redirects === MAX_REDIRECTS) throw fail(`more than ${MAX_REDIRECTS} redirects`);
    target = checkedUrl(policy, location, target);
  }
}

/** A fetch's result: whatever stopped it, thrown or not, becomes a failure. */
async function attempt<Body>(fetch: () => Promise<SiteFetchSuccess<Body>>) {
  try {
    return await fetch();
  } catch (error) {
    return toFailure(error);
  }
}

async function readPage(answer: Answer): Promise<SiteFetchSuccess<string>> {
  const { bytes } = await readBody(answer.response, PAGE_MAX_BYTES);
  return {
    ok: true,
    url: answer.url.toString(),
    contentType: answer.contentType,
    body: bytes.toString('utf8'),
  };
}

async function readIcon(answer: Answer): Promise<SiteFetchSuccess<Uint8Array>> {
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
}

export function createSiteFetcher(options: SiteFetcherOptions = {}): SiteFetcher {
  const policy: Policy = {
    lookup: options.lookup ?? systemLookup,
    isAllowedAddress: options.isAllowedAddress ?? isPublicAddress,
    allowedPorts: options.allowedPorts ?? ALLOWED_PORTS,
    timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
  };
  return {
    fetchPage: (url, budget) =>
      attempt(async () => readPage(await fetchFrom(policy, url, 'text/html', budget))),
    fetchIcon: (url, budget) =>
      attempt(async () => readIcon(await fetchFrom(policy, url, ICON_ACCEPT, budget))),
  };
}
