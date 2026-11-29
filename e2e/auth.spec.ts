import { expect, test } from '@playwright/test';
import { enterCode, enterPassword, loadOwnerCredentials, SIGNED_OUT, signIn } from './support/auth';

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT });

  test('protected pages send you to the login page', async ({ page }) => {
    for (const path of ['/', '/banks', '/settings']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test('a made-up session cookie is not accepted', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'fm_session', value: 'made-up', url: baseURL! }]);

    await page.goto('/banks');

    await expect(page).toHaveURL(/\/login$/);
  });

  test('the setup screen is gone once setup is complete', async ({ page }) => {
    await page.goto('/setup');

    await expect(page).toHaveURL(/\/login$/);
  });

  test('a wrong code is refused', async ({ page }) => {
    await enterPassword(page, loadOwnerCredentials().password);
    await enterCode(page, '000000');

    await expect(page.getByText('Wrong password or code')).toHaveRole('alert');
  });

  test('Sign in waits for every digit, and the boxes move as you type', async ({ page }) => {
    await enterPassword(page, 'any password');

    await page.keyboard.type('12345');
    await expect(page.getByLabel('Digit 6 of 6')).toBeFocused();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();

    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(page.getByLabel('Digit 4 of 6')).toBeFocused();
    await expect(page.getByLabel('Digit 5 of 6')).toHaveValue('');

    await page.getByLabel('Digit 1 of 6').fill('123 456');
    await expect(page.getByLabel('Digit 6 of 6')).toHaveValue('6');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  test('Back returns to the password, still filled in', async ({ page }) => {
    await enterPassword(page, 'any password');

    await page.getByRole('button', { name: 'Back' }).click();

    await expect(page.getByLabel('Password')).toHaveValue('any password');
  });

  test('a recovery code signs you in', async ({ page }, testInfo) => {
    // One code per attempt: a retry must not reuse a code the first attempt spent.
    const code = loadOwnerCredentials().recoveryCodes[testInfo.retry]!;

    await signIn(page, code);

    // The landing page is Analytics.
    await expect(page).toHaveURL(/\/analytics/);
  });
});

test('an operation submitted after the session ended is rejected', async ({ page, context }) => {
  const name = `Expired ${Date.now()}`;
  await page.goto('/banks?bank=new');
  // The session ends (as after 30 idle minutes) while the form is open.
  const session = (await context.cookies()).find((cookie) => cookie.name === 'fm_session')!;
  await context.addCookies([{ ...session, value: 'expired' }]);

  await page.getByLabel('Bank name').fill(name);
  await page.getByRole('button', { name: 'Add Bank' }).click();

  await expect(page).toHaveURL(/\/login$/);
  await signIn(page);
  await page.goto('/banks');
  await expect(page.getByRole('heading', { name: 'Banks' })).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
});
