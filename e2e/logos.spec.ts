import { expect, test } from '@playwright/test';
import { createPayee, updatePayeeWebsite } from '../src/server/services/payees';
import { SIGNED_OUT } from './support/auth';
import { ONE_PIXEL_PNG, seedLogo } from './support/logos';
import { withServices } from './support/services';

/** What every page sends (ADR-0026): images only from the app itself, or inline data images. */
const PAGE_CSP = "img-src 'self' data:";

test("serves a stored logo from the app's own origin, as an image only", async ({ request }) => {
  await seedLogo('logo-served.example', 'png');

  const response = await request.get('/api/logos/logo-served.example');

  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  expect(response.headers()['content-security-policy']).toBe(
    "default-src 'none'; sandbox; frame-ancestors 'none'",
  );
  expect(response.headers()['cache-control']).toMatch(/^private, max-age=\d+$/);
  expect(Buffer.from(await response.body())).toEqual(ONE_PIXEL_PNG);
});

test('answers 404 when there is no logo to serve', async ({ request }) => {
  // A remembered failure: the app shows the monogram without asking the site again.
  await seedLogo('logo-failed.example', 'failure');
  expect((await request.get('/api/logos/logo-failed.example')).status()).toBe(404);
  // Not a website: nothing is fetched.
  expect((await request.get('/api/logos/localhost')).status()).toBe(404);
});

test('refuses a logo without a valid session', async ({ playwright, baseURL }) => {
  await seedLogo('logo-private.example', 'png');

  const anonymous = await playwright.request.newContext({ baseURL, storageState: SIGNED_OUT });
  expect((await anonymous.get('/api/logos/logo-private.example')).status()).toBe(401);
  await anonymous.dispose();

  const forged = await playwright.request.newContext({
    baseURL,
    storageState: SIGNED_OUT,
    extraHTTPHeaders: { cookie: 'fm_session=not-a-real-session' },
  });
  const response = await forged.get('/api/logos/logo-private.example', { maxRedirects: 0 });
  expect(response.status()).toBe(401);
  await forged.dispose();
});

test('limits every page’s images to the app’s own origin and inline data images', async ({
  page,
}) => {
  const name = `Logo policy ${Date.now().toString(36)}`;
  await seedLogo('logo-policy.example', 'png');
  const payee = await withServices(async (ctx) => {
    const created = await createPayee(ctx, name);
    return updatePayeeWebsite(ctx, created.id, { website: 'logo-policy.example' });
  });
  // The policy must not stop the app itself: Next.js's inline scripts and styles included.
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text());
  });

  const response = await page.goto(`/payees?payee=${payee.id}`);

  expect(response?.headers()['content-security-policy']).toBe(PAGE_CSP);
  const logo = page.getByRole('region', { name: `Payee ${name}` }).locator('img');
  await expect(logo).toHaveAttribute('src', '/api/logos/logo-policy.example');
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  expect(violations).toEqual([]);

  // A third-party image host is refused by the browser itself.
  const blocked = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (event) =>
          resolve(`${event.effectiveDirective} ${event.blockedURI}`),
        );
        const img = document.createElement('img');
        img.src = 'https://images.example/logo.png';
        document.body.append(img);
      }),
  );
  expect(blocked).toBe('img-src https://images.example/logo.png');
});
