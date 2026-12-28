import { expect, test, type Page } from '@playwright/test';
import { chooseCategory, seedUbsAccount } from './support/transactions';
import { archiveAccount, createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { formatDate } from '../src/lib/format';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import { addMonths } from '../src/server/services/recurring-payments/dates';
import { listImports } from '../src/server/services/imports';
import { getDisplaySettings } from '../src/server/services/settings';
import { editClassification } from '../src/server/services/transactions';
import {
  createManualTransaction,
  deleteManualTransaction,
} from '../src/server/services/transactions/manual';
import { SIGNED_OUT } from './support/auth';
import {
  classifyEverything,
  freshenFxRates,
  restoreAccounts,
  setAsideCheckedAccounts,
} from './support/attention';
import { openPage } from './support/app-bar';
import { hydrated } from './support/hydration';
import { withServices } from './support/services';

/** An Account with one Import, and that Import's page. */
async function seedImport(label: string) {
  const { id, name } = await seedUbsAccount(label);
  const [found] = await withServices((ctx) => listImports(ctx, id));
  return { accountId: id, accountName: name, path: `/accounts/${id}/imports/${found!.id}` };
}

/** The trail in the app bar, and the menu of every page its first crumb opens. */
function trail(page: Page) {
  return page.getByRole('navigation', { name: 'Breadcrumb' });
}
function pagesMenu(page: Page) {
  return page.getByRole('navigation', { name: 'Main' });
}

test('the first crumb opens every page in its group and marks the current one', async ({
  page,
}) => {
  await page.goto('/transactions');
  await trail(page).getByRole('button', { name: 'Transactions, switch page' }).click();

  const groups = {
    Overview: ['Analytics', 'Financial health', 'Categories per interval'],
    Money: [
      'Transactions',
      'Recurring payments',
      'Unclassified',
      'Accounts',
      'Mortgages',
      'Tax file',
    ],
    Organize: ['Categories', 'Payees', 'Tags', 'Rules', 'Banks'],
  };
  for (const [group, links] of Object.entries(groups)) {
    const list = pagesMenu(page).getByRole('list', { name: group });
    for (const name of links) {
      await expect(list.getByRole('link', { name, exact: true })).toBeVisible();
    }
  }
  await expect(pagesMenu(page).locator('[aria-current="page"]')).toHaveText('Transactions');

  await pagesMenu(page).getByRole('link', { name: 'Accounts' }).click();

  await expect(page).toHaveURL(/\/accounts$/);
  await expect(pagesMenu(page)).toBeHidden();
  await expect(trail(page).locator('[aria-current="page"]')).toHaveAccessibleName(
    'Money Accounts, switch page',
  );
});

test('History, Settings and sign out sit in the bar beside the bell', async ({ page }) => {
  await page.goto('/transactions');
  const bar = page.getByRole('banner');
  await expect(bar.getByRole('button', { name: 'Notifications' })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Sign out' })).toBeVisible();

  await bar.getByRole('link', { name: 'History' }).click();
  await expect(page).toHaveURL(/\/history$/);
  await expect(bar.getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page');

  await bar.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

/** Two Accounts at one Bank and a Payee with one Transaction, all named by a suffix of their own. */
async function addNamed() {
  const suffix = `${Date.now()}`;
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Trail bank ${suffix}` });
    const account = (name: string) =>
      createAccount(ctx, {
        bankId: bank.id,
        name: `${name} ${suffix}`,
        currency: 'CHF',
        kind: 'current',
        importFormat: null,
        openingBalanceMinor: 0,
        openingDate: '2025-01-01',
      });
    const [first, second] = [await account('Trail one'), await account('Trail two')];
    const payeeName = `Trail payée ${suffix}`;
    const { id } = await createManualTransaction(ctx, {
      accountId: first.id,
      bookingDate: '2025-04-02',
      amountMinor: -7_311_37,
      description: `Trail till ${suffix}`,
    });
    await editClassification(ctx, id, { payeeName });
    return { suffix, first, second, payeeName, transactionId: id };
  });
}

test('an open Account is the last crumb: across to its siblings, or back up to the list', async ({
  page,
}) => {
  const { first, second } = await addNamed();
  await page.goto(`/accounts/${first.id}`);

  await trail(page)
    .getByRole('button', { name: `${first.name}, switch to another` })
    .click();
  await page.getByRole('combobox', { name: 'Filter Accounts' }).fill(second.name);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/accounts/${second.id}$`));
  await expect(page.getByRole('heading', { name: second.name, level: 1 })).toBeVisible();

  await trail(page).getByRole('link', { name: 'Accounts' }).click();
  await expect(page).toHaveURL(/\/accounts$/);

  // One level deeper, the Account's crumb goes back to the tab that lists what was open
  const imported = await seedImport('Trail');
  await page.goto(imported.path);
  await expect(trail(page).locator('[aria-current="page"]')).toHaveText('Import');
  await trail(page).getByRole('link', { name: imported.accountName }).click();
  await expect(page).toHaveURL(new RegExp(`/accounts/${imported.accountId}\\?tab=manage$`));
});

test('the trail names an item created without a reload', async ({ page }) => {
  const name = `Trail tag ${Date.now()}`;
  await page.goto('/tags?add=tag');
  const drawer = page.getByRole('dialog', { name: 'Add Tag' });
  await drawer.getByRole('textbox').first().fill(name);
  await drawer.getByRole('button', { name: 'Add Tag' }).click();

  await expect(trail(page).getByRole('button', { name: `${name}, switch` })).toBeVisible();
});

test.describe('the search', () => {
  const palette = (page: Page) => page.getByRole('dialog', { name: 'Search' });

  test('opens from the keyboard, finds an item whatever its accents, and opens it', async ({
    page,
  }) => {
    const { suffix, payeeName } = await addNamed();
    await page.goto('/categories');
    await hydrated(page.getByRole('button', { name: 'Search everything' }));
    await page.keyboard.press('Control+k');
    await expect(palette(page).getByRole('combobox')).toBeFocused();
    await page.keyboard.type(`payee ${suffix}`);
    await expect(palette(page).getByRole('option', { name: payeeName })).toBeVisible();
    // What it holds, before it is opened
    await expect(palette(page).getByRole('complementary', { name: 'Preview' })).toContainText(
      '1 Transaction, latest first',
    );

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/payees\?payee=/);
    await expect(palette(page)).toBeHidden();
  });

  test('finds a Transaction by its bank text and by its amount', async ({ page }) => {
    const { suffix, payeeName, transactionId } = await addNamed();
    await page.goto('/categories');
    await page.getByRole('button', { name: 'Search everything' }).click();
    const box = palette(page).getByRole('combobox');

    await box.fill(`till ${suffix}`);
    await expect(palette(page).getByRole('option', { name: payeeName })).toBeVisible();

    await box.fill("7'311.37");
    await palette(page).getByRole('option', { name: 'See them in the Transactions list' }).click();
    await expect(page).toHaveURL(/\/transactions\?amountMin=/);
    await expect(page.locator(`[href*="${transactionId}"]`).first()).toBeVisible();
  });

  test('says when nothing matches, and Escape gives focus back', async ({ page }) => {
    await page.goto('/categories');
    const opener = page.getByRole('button', { name: 'Search everything' });
    await opener.click();
    await palette(page).getByRole('combobox').fill('no such thing anywhere');
    await expect(palette(page).getByRole('status')).toHaveText(
      'Nothing matches “no such thing anywhere”',
    );

    await page.keyboard.press('Escape');
    await expect(palette(page)).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('opens an Add drawer from an action, and waits while one is open', async ({ page }) => {
    await page.goto('/categories');
    await page.getByRole('button', { name: 'Search everything' }).click();
    await palette(page).getByRole('combobox').fill('add bank');
    await palette(page).getByRole('option', { name: 'Add Bank' }).click();
    await expect(page.getByRole('dialog', { name: 'Add Bank' })).toBeVisible();

    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeHidden();
  });

  test('answers no one signed out', async ({ playwright, baseURL }) => {
    const anonymous = await playwright.request.newContext({ baseURL, storageState: SIGNED_OUT });
    for (const path of ['/api/search?q=a', '/api/search/preview?kind=payee&id=x']) {
      expect((await anonymous.get(path)).status()).toBe(401);
    }
    await anonymous.dispose();
  });
});

test("the bell's popover opens under the bar within the window", async ({ page }) => {
  await page.goto('/categories');
  await bell(page).click();

  const box = (await bellPopover(page).boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
});

/** The bell in the app bar, and the popover it opens. */
function bell(page: Page) {
  return page.getByRole('button', { name: 'Notifications' });
}
function bellPopover(page: Page) {
  return page.getByRole('dialog', { name: /Needs attention/ });
}
function unreadDot(page: Page) {
  return bell(page).getByTestId('unread-dot');
}

/** Adds one Unclassified Transaction, on an Account of its own: the bell has news. */
async function addUnclassified(label: string): Promise<string> {
  const suffix = `${label} ${Date.now()}`;
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bell bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Bell account ${suffix}`,
      currency: 'CHF',
      kind: 'current',
      importFormat: null,
      openingBalanceMinor: 0,
      openingDate: '2025-01-01',
    });
    const transaction = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: '2025-04-02',
      amountMinor: -4_50,
      description: `Bell kiosk ${suffix}`,
    });
    return transaction.id;
  });
}

test('the bell lists the Unclassified Transactions and leads to Unclassified', async ({ page }) => {
  await addUnclassified('list');

  await page.goto('/categories');
  await bell(page).click();
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true');
  const item = bellPopover(page).getByRole('link', {
    name: /^\d+ Transactions? (is|are) Unclassified(, unread)?$/,
  });
  await expect(item).toBeVisible();
  // Other kinds (the E2E database's FX rates are Stale) may be listed too.
  const count = await bellPopover(page).getByRole('link').count();
  await expect(bellPopover(page)).toHaveAccessibleName(`Needs attention ${count}`);

  await item.click();
  await expect(page).toHaveURL(/\/unclassified$/);
  await expect(bellPopover(page)).toBeHidden();
});

/**
 * Adds a monthly Recurring payment charged 100, 70 and 40 days ago, on an Account entered by
 * hand: its next charge, due a month after the last, is past its grace, so it is Missed. Returns
 * its Payee, its expected date as the bell words it, and a cleanup that deletes its charges.
 */
async function addMissed(): Promise<{
  payeeName: string;
  expected: string;
  remove: () => Promise<void>;
}> {
  const suffix = Date.now();
  const payeeName = `Bell gym ${suffix}`;
  const today = swissToday();
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bell bank missed ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Bell account missed ${suffix}`,
      currency: 'CHF',
      kind: 'current',
      importFormat: null,
      openingBalanceMinor: 0,
      openingDate: addDays(today, -365),
    });
    const group = await createCategoryGroup(ctx, { name: `Bell ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: 'Gym' });
    const dates = [100, 70, 40].map((days) => addDays(today, -days));
    const ids: string[] = [];
    for (const bookingDate of dates) {
      const { id } = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor: -50_00,
        description: payeeName,
      });
      await editClassification(ctx, id, { categoryId: category.id, payeeName });
      ids.push(id);
    }
    const { dateFormat } = await getDisplaySettings(ctx);
    return {
      payeeName,
      expected: formatDate(addMonths(dates.at(-1)!, 1), dateFormat),
      remove: () =>
        withServices(async (cleanup) => {
          for (const id of ids) await deleteManualTransaction(cleanup, id);
        }),
    };
  });
}

test('the bell lists a Missed Recurring payment and leads to Recurring payments', async ({
  page,
}) => {
  const { payeeName, expected, remove } = await addMissed();
  try {
    await page.goto('/categories');
    await bell(page).click();
    const item = bellPopover(page).getByRole('link', {
      name: `${payeeName} was Missed: expected ${expected}, unread`,
    });
    await expect(item).toBeVisible();

    await item.click();
    await expect(page).toHaveURL(/\/recurring-payments$/);
  } finally {
    // Gone again, so the other bell tests see only what they add.
    await remove();
  }
});

test('a dot shows what is unread until the bell is opened, and stays gone after a reload', async ({
  page,
}) => {
  await addUnclassified('dot');

  await page.goto('/categories');
  await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
  await expect(unreadDot(page)).toBeVisible();

  await bell(page).click();
  await expect(
    bellPopover(page).getByRole('link', { name: /Unclassified, unread$/ }),
  ).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Notifications');
  await expect(unreadDot(page)).toHaveCount(0);

  await page.reload();
  await expect(bell(page)).toHaveAccessibleName('Notifications');
  await expect(unreadDot(page)).toHaveCount(0);
  await bell(page).click();
  await expect(bellPopover(page).getByRole('link', { name: /Unclassified$/ })).toBeVisible();
});

test('the bell catches up on navigation, without a reload', async ({ page }) => {
  await page.goto('/categories');
  await bell(page).click();
  await page.keyboard.press('Escape');
  await expect(unreadDot(page)).toHaveCount(0);

  await addUnclassified('navigation');
  await openPage(page, 'Accounts');

  await expect(page).toHaveURL(/\/accounts$/);
  await expect(bell(page)).toHaveAccessibleName('Notifications, 1 unread');
  await expect(unreadDot(page)).toBeVisible();
});

test('classifying a Transaction updates the dot, without a reload', async ({ page }) => {
  const categoryName = `Bell snacks ${Date.now()}`;
  await withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, {
      name: `${categoryName} group`,
      type: 'expense',
    });
    await createCategory(ctx, { groupId: group.id, name: categoryName });
  });
  await page.goto('/categories');
  await bell(page).click();
  await page.keyboard.press('Escape');
  const transactionId = await addUnclassified('classify');

  await page.goto(`/transactions/${transactionId}`);
  await expect(unreadDot(page)).toBeVisible();
  const form = page.getByRole('form', { name: 'Classification' });
  await chooseCategory(form, categoryName);
  await form.getByRole('button', { name: 'Save classification' }).click();

  // Back to as many Unclassified as the bell showed: nothing is unread.
  await expect(unreadDot(page)).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName('Notifications');
});

test('the bell works from the keyboard, and Escape gives focus back to it', async ({ page }) => {
  await page.goto('/categories');
  await bell(page).focus();
  await page.keyboard.press('Enter');
  await expect(bellPopover(page)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(bellPopover(page).getByRole('link').first()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(bellPopover(page)).toBeHidden();
  await expect(bell(page)).toBeFocused();
});

test('the bell lists Stale FX rates first and leads to Accounts', async ({ page }) => {
  // The E2E database has no fresh FX rates: none, or only those a spec seeds for past dates.
  await page.goto('/categories');
  await bell(page).click();

  const first = bellPopover(page).getByRole('link').first();
  await expect(first).toHaveAccessibleName(
    /^FX rates are Stale: .+\. CHF values may be out of date\.(, unread)?$/,
  );

  await first.click();
  await expect(page).toHaveURL(/\/accounts$/);
  await expect(page.getByRole('status').filter({ hasText: 'FX rates are stale' })).toBeVisible();
});

test('an Account failing the Completeness check has its line, linking to the Account', async ({
  page,
}) => {
  const name = `Bell import ${Date.now()}`;
  const accountId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `${name} bank` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: 'current',
      importFormat: 'camt053',
      openingBalanceMinor: 0,
    });
    return account.id;
  });
  try {
    await page.goto('/categories');
    await bell(page).click();

    await bellPopover(page)
      .getByRole('link', { name: new RegExp(`^${name} has no Import yet`) })
      .click();

    await expect(page).toHaveURL(new RegExp(`/accounts/${accountId}\\?tab=manage$`));
  } finally {
    // Archived, it is no longer checked: later specs never see it.
    await withServices((ctx) => archiveAccount(ctx, accountId));
  }
});

test('with nothing to act on, the bell says Nothing needs attention', async ({ page }) => {
  // The E2E database is shared by the whole run: classify whatever earlier specs left, set
  // aside the Accounts the Completeness check lists and fetch today's FX rates, all put back
  // once the test is done.
  const { setAside, restoreFxRates } = await withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, { name: `Bell ${Date.now()}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: 'Everything' });
    await classifyEverything(ctx, category.id);
    return {
      setAside: await setAsideCheckedAccounts(ctx),
      restoreFxRates: await freshenFxRates(ctx),
    };
  });
  try {
    await page.goto('/categories');
    await bell(page).click();

    await expect(bellPopover(page)).toHaveAccessibleName('Needs attention 0');
    await expect(bellPopover(page)).toContainText('Nothing needs attention');
    await expect(bellPopover(page).getByRole('link')).toHaveCount(0);
  } finally {
    await withServices(async (ctx) => {
      await restoreAccounts(ctx, setAside);
      await restoreFxRates(ctx);
    });
  }
});

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT });

  test('there is no bell', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Notifications' })).toHaveCount(0);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the bell sits in the bar and its popover stays within the gutters', async ({ page }) => {
    await page.goto('/transactions');
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'Notifications' }),
    ).toBeVisible();

    await bell(page).click();
    const box = (await bellPopover(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
  });

  test('the Pages menu also holds History, Settings and sign out', async ({ page }) => {
    await page.goto('/transactions');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Settings' })).toBeHidden();

    await trail(page).getByRole('button', { name: 'Transactions, switch page' }).click();
    const menu = page.getByRole('dialog', { name: 'Pages' });
    await expect(menu.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await menu.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(menu).toBeHidden();
  });

  test('a long trail and the search stay within the screen', async ({ page }) => {
    const imported = await seedImport('A long trail');
    await page.goto(imported.path);
    await expect(trail(page).getByRole('link', { name: imported.accountName })).toBeVisible();
    const sideways = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await sideways()).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'Search everything' }).click();
    const box = (await page.getByRole('dialog', { name: 'Search' }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
  });
});
