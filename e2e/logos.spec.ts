import { expect, test } from '@playwright/test';
import { SIGNED_OUT } from './support/auth';
import { ONE_PIXEL_PNG, seedLogo } from './support/logos';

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
