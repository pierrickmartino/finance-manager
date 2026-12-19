import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { addAccountButton, addAccountDrawer, chooseOption } from './support/accounts';
import { withServices } from './support/services';

/** The Accounts page on a phone (ADR-0034): a tap opens the Account, every control is 44px. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function seedAccount(suffix: number): Promise<string> {
  const name = `Touch current ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Touch Bank ${suffix}` });
    await createAccount(ctx, {
      bankId: bank.id,
      name,
      kind: 'current',
      currency: 'CHF',
      importFormat: null,
      openingBalanceMinor: 120_000,
      openingDate: '2024-01-01',
    });
  });
  return name;
}

test('tapping an Account in the list opens its page', async ({ page }) => {
  const name = await seedAccount(Date.now());
  await page.goto('/accounts');

  await page.getByRole('navigation', { name: 'Account list' }).getByRole('link', { name }).tap();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
});

test("the page's controls offer a 44px target", async ({ page }) => {
  await seedAccount(Date.now());
  // With a date chosen, so the Today link shows too.
  await page.goto('/accounts?date=2025-06-30');
  await expect(page.getByRole('link', { name: 'Today' })).toBeVisible();

  // What a finger hits: the control's box, or its larger invisible hit area (`touch-target`). A
  // link inside a sentence is exempt, as WCAG's target size allows.
  const targets = await page.evaluate(() =>
    [...document.querySelectorAll('main a[href], main button, main select, main input')]
      .filter((element) => element.getClientRects().length > 0)
      // Not a control a finger can reach: the hidden native select a shadcn Select submits through.
      .filter((element) => element.getAttribute('aria-hidden') !== 'true')
      .filter((element) => {
        const isInline = getComputedStyle(element).display === 'inline';
        const sentence = element.parentElement?.textContent?.trim() ?? '';
        return !(isInline && sentence.length > (element.textContent?.trim().length ?? 0));
      })
      .map((element) => {
        const box = element.getBoundingClientRect();
        const after = getComputedStyle(element, '::after');
        const hasArea = after.content !== 'none' && after.position === 'absolute';
        return {
          name: (
            element.getAttribute('aria-label') ??
            element.textContent ??
            element.getAttribute('name') ??
            ''
          ).trim(),
          width: Math.max(box.width, hasArea ? parseFloat(after.width) : 0),
          height: Math.max(box.height, hasArea ? parseFloat(after.height) : 0),
        };
      }),
  );
  expect(targets.length).toBeGreaterThan(3);
  for (const target of targets) {
    expect(Math.round(target.width), target.name).toBeGreaterThanOrEqual(44);
    expect(Math.round(target.height), target.name).toBeGreaterThanOrEqual(44);
  }
});

test('Add Account sits in the title row and adds an Account from the bottom drawer', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedAccount(suffix);
  const name = `Touch added ${suffix}`;
  await page.goto('/accounts');

  const title = (await page.getByRole('heading', { name: 'Accounts', level: 1 }).boundingBox())!;
  const button = (await addAccountButton(page).boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
    title.height,
  );

  await addAccountButton(page).tap();
  const drawer = addAccountDrawer(page);
  await expect(drawer).toBeVisible();
  await chooseOption(drawer.getByLabel('Bank'), `Touch Bank ${suffix}`);
  await drawer.getByLabel('Account name').fill(name);
  await drawer.getByRole('button', { name: 'Add Account' }).tap();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Account ${name} added.` })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole('navigation', { name: 'Account list' }).getByRole('link', { name }),
  ).toBeVisible();
});
