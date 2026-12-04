import { getCurrentSession, getServiceContext } from '@/server/app-context';
import { createSiteFetcher } from '@/server/logos/site-fetcher';
import { getLogo } from '@/server/services/logos';

/** How long the browser may keep a logo: a day, so a refreshed one shows the next day. */
const BROWSER_CACHE_SECONDS = 24 * 60 * 60;

/** The logo is an image and nothing else: if a browser opens it as a page, it may do nothing. */
const LOGO_CSP = "default-src 'none'; sandbox; frame-ancestors 'none'";

/**
 * A Bank's or Payee's logo (ADR-0026), served from the app's own origin so the browser never
 * asks a third party for it. Signed in only, so no one else can use the server to fetch sites.
 * 404 when there is nothing to serve (not a website, no usable icon): the Logo component then
 * shows the monogram.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ host: string }> },
): Promise<Response> {
  if (!(await getCurrentSession())) {
    return Response.json({ error: 'Not signed in' }, { status: 401 });
  }
  const { host } = await params;
  const logo = await getLogo(await getServiceContext(), createSiteFetcher(), host, new Date());
  if (!logo) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(Buffer.from(logo.bytes), {
    headers: {
      'Content-Type': logo.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': LOGO_CSP,
      'Cache-Control': `private, max-age=${BROWSER_CACHE_SECONDS}`,
    },
  });
}
