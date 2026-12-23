import { expect, test, type Page } from '@playwright/test';
import {
  accountListEntry,
  addAccountDrawer,
  chooseOption,
  openAccountPage,
  openAddAccount,
} from './support/accounts';
import { openPage } from './support/app-bar';
import { WIDE } from './support/transactions';
import {
  viewTransitionMotionDuring,
  type ViewTransitionAnimation,
} from './support/view-transitions';

/*
 * Directional slides between a list and its detail pages (ADR-0012), on the Accounts list and an
 * Account's page: going deeper slides the page left, going back slides it right, and the app bar
 * holds still above them. Any other navigation swaps instantly.
 */

/** Adds a Bank and an Account under it, both unique to the test; returns the Account's name. */
async function addAccount(page: Page, label: string): Promise<string> {
  const suffix = Date.now();
  const bankName = `${label} bank ${suffix}`;
  const accountName = `${label} account ${suffix}`;
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: bankName }),
  ).toBeVisible();

  const drawer = await openAddAccount(page);
  await chooseOption(drawer.getByLabel('Bank'), bankName);
  await drawer.getByLabel('Account name').fill(accountName);
  await chooseOption(drawer.getByLabel('Kind'), 'Savings');
  await chooseOption(drawer.getByLabel('Import format'), 'UBS CSV');
  await drawer.getByRole('button', { name: 'Add Account' }).click();
  await expect(addAccountDrawer(page)).toBeHidden();
  return accountName;
}

/** Shows the Account in the list on /accounts. */
async function showAccounts(page: Page, name: string): Promise<void> {
  await page.goto('/accounts');
  await expect(accountListEntry(page, name)).toBeVisible();
}

async function backToAccounts(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Accounts' })
    .click();
  await expect(page).toHaveURL(/\/accounts$/);
}

/** The slide's own animations: the leaving and the arriving page's snapshots. */
function slides(animations: ViewTransitionAnimation[]): ViewTransitionAnimation[] {
  return animations.filter((animation) =>
    /^::view-transition-(old|new)\(/.test(animation.pseudoElement),
  );
}

test('opening an Account slides its page in, going back slides the list in, the app bar holds still', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  const name = await addAccount(page, 'Slide');
  await showAccounts(page, name);

  const opening = await viewTransitionMotionDuring(page, () => openAccountPage(page, name));
  expect(slides(opening).length).toBeGreaterThanOrEqual(2);
  for (const animation of opening) {
    expect(animation.duration, animation.pseudoElement).toBe(250);
    expect(animation.pseudoElement).not.toContain('app-bar');
  }

  const back = await viewTransitionMotionDuring(page, () => backToAccounts(page));
  expect(slides(back).length).toBeGreaterThanOrEqual(2);
  for (const animation of back) {
    expect(animation.pseudoElement).not.toContain('app-bar');
  }
});

test('the browser back button and the Pages menu swap pages instantly', async ({ page }) => {
  await page.setViewportSize(WIDE);
  const name = await addAccount(page, 'Slide instant');
  await showAccounts(page, name);
  await openAccountPage(page, name);

  const browserBack = await viewTransitionMotionDuring(page, async () => {
    await page.goBack();
    await expect(accountListEntry(page, name)).toBeVisible();
  });
  expect(browserBack).toEqual([]);

  const across = await viewTransitionMotionDuring(page, async () => {
    await openPage(page, 'Rules');
    await expect(page).toHaveURL(/\/rules$/);
  });
  expect(across).toEqual([]);
});

test('under reduced motion, opening an Account and going back swap instantly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(WIDE);
  const name = await addAccount(page, 'Slide reduced');
  await showAccounts(page, name);

  const motion = await viewTransitionMotionDuring(page, async () => {
    await openAccountPage(page, name);
    await backToAccounts(page);
  });
  expect(motion).toEqual([]);
});
