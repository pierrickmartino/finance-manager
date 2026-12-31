import path from 'node:path';
import { openEditDrawer, openMergeMenu } from './support/edit-drawer';
import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/dates';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createPayee } from '../src/server/services/payees';
import { editClassification, splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { ROLLING_MONTHS } from './support/analytics';
import { hydrated } from './support/hydration';
import { seedLogo } from './support/logos';
import { withServices } from './support/services';
import { addPayee, addPayeeDrawer } from './support/payees';
import { openMoreFilters, openTransaction } from './support/transactions';
import { chooseOption, openAccountManage, openAddAccount } from './support/accounts';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

/** Payees of their own Account, each with one Transaction ten days ago. */
async function seedPayees(
  suffix: string,
  charges: readonly (readonly [name: string, amountMinor: number])[],
): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Map bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Map account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    for (const [name, amountMinor] of charges) {
      const payee = await createPayee(ctx, name);
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: addDays(swissToday(), -10),
        amountMinor,
        description: `${name} charge`,
      });
      await editClassification(ctx, transaction.id, { payeeId: payee.id });
    }
  });
}

test('manages Payees from the map, with each Payee’s latest Transactions', async ({ page }) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now().toString(36);
  const bankName = `Payees bank ${suffix}`;
  const accountName = `Payees account ${suffix}`;
  const telecom = `Telco ${suffix}`;
  const swisscom = `Swisscom ${suffix}`;
  const unused = `Unused ${suffix}`;
  page.on('dialog', (dialog) => dialog.accept());

  // An imported Transaction gets a new Payee from its detail view
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: bankName }),
  ).toBeVisible();
  const accountForm = await openAddAccount(page);
  await chooseOption(accountForm.getByLabel('Bank'), bankName);
  await accountForm.getByLabel('Account name').fill(accountName);
  await chooseOption(accountForm.getByLabel('Import format'), 'UBS CSV');
  await accountForm.getByRole('button', { name: 'Add Account' }).click();
  await openAccountManage(page, accountName);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_OCTOBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await page.getByRole('button', { name: 'Commit import (14 new)' }).click();
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();

  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await chooseOption(search.getByLabel('Account', { exact: true }), accountName);
  await search.getByLabel('Search').fill('telecom');
  await search.getByRole('button', { name: 'Search' }).click();
  await openTransaction(
    page,
    page.getByRole('table', { name: 'Transactions' }).locator('tbody tr').first(),
  );
  const classification = page.getByRole('form', { name: 'Classification' });
  await classification.getByLabel('Payee').fill(telecom);
  await classification.getByRole('button', { name: 'Save classification' }).click();
  await expect(page.getByRole('list', { name: 'Locked fields' })).toBeVisible();

  // The filter narrows the map as it is typed; picking a Payee shows its latest Transactions
  await page.goto('/payees');
  const list = page.getByRole('navigation', { name: 'Payees' });
  await list.getByLabel('Filter Payees').fill(suffix);
  await expect(page).toHaveURL(/q=/);
  await list.getByRole('link', { name: new RegExp(telecom) }).click();
  const telecomPane = page.getByRole('region', { name: `Payee ${telecom}` });
  await expect(
    telecomPane
      .getByRole('list', { name: `Recent Transactions of ${telecom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);

  // A new Payee opens straight away; it has no Transactions yet
  await addPayee(page, swisscom);
  await expect(page).toHaveURL(/\?payee=/);
  await expect(page.getByRole('region', { name: `Payee ${swisscom}` })).toContainText('Unused');

  // Merging moves the Transactions and opens the Payee merged into
  await page.goto('/payees?q=' + suffix);
  await list.getByRole('link', { name: new RegExp(telecom) }).click();
  await openMergeMenu(telecomPane);
  await chooseOption(telecomPane.getByLabel(`Merge ${telecom} into`), swisscom);
  await telecomPane.getByRole('button', { name: 'Merge' }).click();
  const swisscomPane = page.getByRole('region', { name: `Payee ${swisscom}` });
  await expect(
    swisscomPane
      .getByRole('list', { name: `Recent Transactions of ${swisscom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);

  // Rename in the Edit drawer
  const edit = await openEditDrawer(page, swisscomPane, 'Payee');
  await edit.getByLabel('Payee name').fill(`${swisscom} AG`);
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('region', { name: `Payee ${swisscom} AG` })).toBeVisible();

  // The merged Payee is gone from the map
  await page.goto('/payees?q=' + suffix);
  await expect(list.getByRole('link', { name: new RegExp(swisscom) })).toBeVisible();
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toHaveCount(0);

  // Only an unused Payee can be deleted
  await addPayee(page, unused);
  const unusedPane = page.getByRole('region', { name: `Payee ${unused}` });
  await openEditDrawer(page, unusedPane, 'Payee');
  await edit.getByRole('button', { name: 'Delete Payee' }).click();
  await expect(page.getByRole('region', { name: `Payee ${unused}` })).toHaveCount(0);
  await expect(list.getByRole('link', { name: new RegExp(unused) })).toHaveCount(0);
  // The map shows again, without the deleted Payee in the URL
  await expect(page).toHaveURL(/\/payees$/);
});

test('Add Payee sits at the right of the title row; the old New Payee menu is gone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/payees');

  const title = (await page.getByRole('heading', { name: 'Payees', level: 1 }).boundingBox())!;
  const button = (await page.getByRole('link', { name: 'Add Payee' }).boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  expect(button.x + button.width, 'at the right edge').toBeGreaterThan(1280 * 0.6);
  expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
    title.height,
  );
  await expect(page.getByText('+ New Payee')).toHaveCount(0);
  await expect(page.getByRole('form', { name: 'New Payee' })).toHaveCount(0);
});

test('creates a Payee from the Add drawer, announces it and opens it', async ({ page }) => {
  const name = `Galaxus ${Date.now()}`;
  await page.goto('/payees');

  await page.getByRole('link', { name: 'Add Payee' }).click();
  await expect(page).toHaveURL(/\/payees\?add=payee$/);
  const drawer = addPayeeDrawer(page);
  await drawer.getByLabel('Payee name').fill(name);
  await drawer.getByRole('button', { name: 'Add Payee' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Payee ${name} added.` })).toHaveCount(1);
  await expect(page).toHaveURL(/\/payees\?payee=[0-9a-f-]+$/);
  await expect(page.getByRole('region', { name: `Payee ${name}` })).toBeVisible();
});

test('keeps the drawer open with the reason a Payee could not be created', async ({ page }) => {
  const name = `Migros ${Date.now()}`;
  await addPayee(page, name);

  await page.goto('/payees?add=payee');
  const drawer = addPayeeDrawer(page);
  await drawer.getByLabel('Payee name').fill(name);
  await drawer.getByRole('button', { name: 'Add Payee' }).click();

  await expect(drawer.getByText(`A Payee named "${name}" already exists`)).toHaveRole('alert');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Payee name')).toHaveValue(name);
});

test('a link opens the drawer directly; Esc and Cancel close it, keeping the map as it stands', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  await page.goto(`/payees?q=${suffix}&add=payee`);
  const drawer = addPayeeDrawer(page);
  await expect(drawer).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}$`));
  await expect(page.getByRole('link', { name: 'Add Payee' })).toBeFocused();

  await page.getByRole('link', { name: 'Add Payee' }).click();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}&add=payee$`));
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}$`));
});

test('shows each Payee’s total over the last 12 months, and its Transaction count in the detail pane', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const netflix = `Netflix ${suffix}`;
  const idle = `Idle ${suffix}`;
  const today = swissToday();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Totals bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Totals account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const payee = await createPayee(ctx, netflix);
    await createPayee(ctx, idle);
    // Two charges in the window, one refund in it, and one charge long before it.
    for (const [bookingDate, amountMinor] of [
      [today, -2099],
      [addDays(today, -60), -1899],
      [addDays(today, -59), 500],
      [addDays(today, -800), -1599],
    ] as const) {
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description: `NETFLIX.COM ${suffix} ${bookingDate}`,
      });
      await editClassification(ctx, transaction.id, { payeeId: payee.id });
    }
  });

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  // -20.99 - 18.99 + 5.00: the charge before the window is left out.
  const netflixRow = list.getByRole('link', { name: new RegExp(netflix) });
  // The tile: its name, then its total. An idle one has no tile, and is named under the map.
  await expect(netflixRow).toHaveText(new RegExp(`${netflix}\\s*CHF 35$`));
  await expect(list.locator('section', { hasText: 'Nothing in the Period' })).toContainText(idle);

  // The tile draws its months as bars; a screen reader hears its Transactions in the window
  // (3: the charge before it is left out) and the months as text.
  await expect(list.locator('[data-tile-bars]')).toBeVisible();
  await expect(netflixRow).toHaveAccessibleDescription(
    /^3 Transactions in the Period\. By month: .* to date CHF -20\.99$/,
  );

  await netflixRow.click();
  const pane = page.getByRole('region', { name: `Payee ${netflix}` });
  await expect(pane.getByText('CHF -35 · 3 Transactions · Last 12 months')).toBeVisible();
  // All its Transactions stay one link away, the one before the window included, though the
  // pane already lists every one of them
  await expect(pane.getByRole('link', { name: 'All 4 Transactions' })).toHaveAttribute(
    'href',
    /^\/transactions\?payeeId=[^&]+$/,
  );

  // A bar per month of the window, each naming its month and amount; the current one "to date"
  const chart = pane.getByRole('figure', { name: `${netflix} by month` });
  await expect(chart.getByRole('link')).toHaveCount(ROLLING_MONTHS);
  const toDate = chart.getByRole('link', { name: /to date: CHF -20\.99$/ });
  await expect(toDate).toBeVisible();

  // The chart sits between the total line and Recent Transactions
  const order = await pane.evaluate((section) =>
    [...section.querySelectorAll('[data-pane-part]')].map((part) =>
      part.getAttribute('data-pane-part'),
    ),
  );
  expect(order).toEqual(['total', 'chart', 'recent']);

  // A month's bar opens the Transactions list filtered to the Payee and that month
  await toDate.click();
  await expect(page).toHaveURL(
    new RegExp(`/transactions\\?from=${today.slice(0, 8)}01&to=${today}&payeeId=`),
  );
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('-20.99');
});

test('counts a split Transaction under the Payees its Split lines report, not the one they replace', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const [twint, bundler, coop] = [`Twint ${suffix}`, `Bundler ${suffix}`, `Coop ${suffix}`];
  const today = swissToday();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Split bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Split account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Shops ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: `Food ${suffix}` });
    const coopId = (await createPayee(ctx, coop)).id;
    const pay = async (payeeId: string, description: string): Promise<string> => {
      const { id } = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: today,
        amountMinor: -40000,
        description: `${description} ${suffix}`,
      });
      await editClassification(ctx, id, { payeeId });
      return id;
    };
    const twintId = (await createPayee(ctx, twint)).id;
    const bundlerId = (await createPayee(ctx, bundler)).id;
    await pay(twintId, 'PLAIN');
    // Every line of both split payments names Coop, so neither is listed under its own Payee.
    for (const id of [await pay(twintId, 'BUNDLE A'), await pay(bundlerId, 'BUNDLE B')]) {
      await splitTransaction(ctx, id, [
        { amountMinor: -30000, categoryId: category.id, payeeId: coopId },
        { amountMinor: -10000, categoryId: category.id, payeeId: coopId },
      ]);
    }
    // Only a part of this one is Coop's.
    await splitTransaction(ctx, await pay(twintId, 'BUNDLE C'), [
      { amountMinor: -30000, categoryId: category.id, payeeId: coopId },
      { amountMinor: -10000, categoryId: category.id },
    ]);
  });

  // Three Transactions use Twint; the bundle whose lines all name Coop isn't listed under it.
  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  await list.getByRole('link', { name: new RegExp(twint) }).click();
  const twintPane = page.getByRole('region', { name: `Payee ${twint}` });
  await expect(twintPane.getByRole('link', { name: 'All 2 Transactions' })).toBeVisible();

  // In use without a listed Transaction: neither unused nor offered for deletion.
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await list.getByRole('link', { name: new RegExp(bundler) }).click();
  const bundlerPane = page.getByRole('region', { name: `Payee ${bundler}` });
  await expect(bundlerPane.getByText(/^No Transactions listed under it/)).toBeVisible();
  await expect(bundlerPane.getByRole('link', { name: /^All .* Transactions?$/ })).toHaveCount(0);
  // Its badge exactly: the pane's merge list holds other Payees, whatever their names.
  await expect(bundlerPane.getByText('Unused', { exact: true })).toHaveCount(0);

  // The list states the matching part of a row only where it isn't the whole row.
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await list.getByRole('link', { name: new RegExp(coop) }).click();
  const coopPane = page.getByRole('region', { name: `Payee ${coop}` });
  await coopPane.getByRole('link', { name: 'All 3 Transactions' }).click();
  await expect(page).toHaveURL(/\/transactions\?payeeId=/);
  await expect(page.locator('tr[data-row-id]')).toHaveCount(3);
  await expect(page.getByText('of which CHF -300.00 matches the filter')).toHaveCount(1);
  await expect(page.getByText(/of which/)).toHaveCount(1);
});

test('draws the Payees by what they cost, and grows a tile into its Payee and back', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const names = {
    small: `Aaa small ${suffix}`,
    large: `Zzz large ${suffix}`,
    earner: `Bbb employer ${suffix}`,
  };
  await seedPayees(suffix, [
    [names.small, -1000],
    [names.large, -9000],
    [names.earner, 500000],
  ]);

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  const tileOf = (name: string) => list.getByRole('link', { name: new RegExp(name) });
  await expect(list.getByText('CHF 100', { exact: true })).toBeAttached();

  // Nine times the cost, nine times the area (less the air between tiles). Money in has no tile.
  const areaOf = async (name: string) => {
    const { width, height } = (await tileOf(name).boundingBox())!;
    return width * height;
  };
  const ratio = (await areaOf(names.large)) / (await areaOf(names.small));
  expect(ratio).toBeGreaterThan(8.5);
  expect(ratio).toBeLessThan(9.8);
  await expect(list.locator('section', { hasText: 'Money in' })).toContainText(names.earner);

  // A tile opens its Payee in the map's place, focus on the way back.
  await tileOf(names.small).click();
  const smallPane = page.getByRole('region', { name: `Payee ${names.small}` });
  await expect(smallPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}$`));
  await expect(page.getByRole('link', { name: 'Back to the map' })).toBeFocused();
  await expect(tileOf(names.large)).toHaveCount(0);

  // Escape closes an open menu first, then the Payee; focus returns to its tile.
  const mergeInto = smallPane.getByLabel(`Merge ${names.small} into`);
  await openMergeMenu(smallPane);
  await expect(mergeInto).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(mergeInto).toBeHidden();
  await expect(smallPane).toBeVisible();
  // So does its Edit drawer, focus going back to its button.
  const edit = await openEditDrawer(page, smallPane, 'Payee');
  await expect(edit.getByLabel('Payee name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await expect(smallPane).toBeVisible();
  await expect(smallPane.getByRole('link', { name: 'Edit Payee' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(smallPane).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}$`));
  await expect(tileOf(names.small)).toBeFocused();

  // The back button opens it again.
  await page.goBack();
  await expect(smallPane).toBeVisible();
  await page.getByRole('link', { name: 'Back to the map' }).click();

  // Filtering acts as it is typed; clearing it leaves the URL bare.
  await list.getByLabel('Filter Payees').fill(names.large);
  await expect(tileOf(names.small)).toHaveCount(0);
  await expect(tileOf(names.large)).toBeVisible();
  await list.getByRole('button', { name: 'Clear' }).click();
  await expect(page).toHaveURL(/\/payees$/);
  await list.getByLabel('Filter Payees').fill(suffix);
  await expect(page).toHaveURL(new RegExp(`q=${suffix}$`));

  // A new Payee opens over the map as it stands, and so does the Payee a merge opens.
  const added = `Ccc added ${suffix}`;
  await page.getByRole('link', { name: 'Add Payee' }).click();
  const drawer = addPayeeDrawer(page);
  await drawer.getByLabel('Payee name').fill(added);
  await drawer.getByRole('button', { name: 'Add Payee' }).click();
  await expect(drawer).toBeHidden();
  const addedPane = page.getByRole('region', { name: `Payee ${added}` });
  await expect(addedPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]q=${suffix}(&|$)`));
  await expect(page).not.toHaveURL(/add=/);
  page.on('dialog', (dialog) => dialog.accept());
  await openMergeMenu(addedPane);
  await chooseOption(addedPane.getByLabel(`Merge ${added} into`), names.small);
  await addedPane.getByRole('button', { name: 'Merge' }).click();
  await expect(smallPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}$`));
});

test('zooms into the Payees too small to read on the first map', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const large = Array.from({ length: 6 }, (_, i) => `Large ${i} ${suffix}`);
  const tiny = Array.from({ length: 4 }, (_, i) => `Tiny ${i} ${suffix}`);
  await seedPayees(suffix, [
    ...large.map((name): [string, number] => [name, -100_000]),
    ...tiny.map((name): [string, number] => [name, -100]),
  ]);

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  await expect(list.getByRole('link', { name: /^Large/ })).toHaveCount(6);
  await expect(list.getByRole('link', { name: /^Tiny/ })).toHaveCount(0);

  await list.getByRole('button', { name: /^4 smaller Payees/ }).click();
  await expect(list.getByRole('link', { name: /^Tiny/ })).toHaveCount(4);
  await expect(list.getByRole('link', { name: /^Large/ })).toHaveCount(0);

  await list.getByRole('button', { name: /Larger Payees/ }).click();
  await expect(list.getByRole('link', { name: /^Large/ })).toHaveCount(6);

  // Linked to directly, a small Payee closes onto the map it is drawn on.
  await list.getByRole('button', { name: /^4 smaller Payees/ }).click();
  await list.getByRole('link', { name: /^Tiny 0/ }).click();
  await expect(page.getByRole('region', { name: /^Payee Tiny 0/ })).toBeVisible();
  await page.reload();
  // Before that it is a plain link, to the first map.
  const back = page.getByRole('link', { name: 'Back to the map' });
  await hydrated(back);
  await back.click();
  // Told by the map's own button: tiles leaving the map stay on the page while they move.
  await expect(list.getByRole('button', { name: /Larger Payees/ })).toBeVisible();
  await expect(list.getByRole('link', { name: /^Large/ })).toHaveCount(0);
  await expect(list.getByRole('link', { name: /^Tiny/ })).toHaveCount(4);
});

test('a Payee’s Merge menu stays on a phone’s screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = `Phone ${Date.now().toString(36)}`;
  await addPayee(page, name);
  const pane = page.getByRole('region', { name: `Payee ${name}` });
  await openMergeMenu(pane);
  const field = (await pane.getByLabel(`Merge ${name} into`).boundingBox())!;
  expect(field.x).toBeGreaterThanOrEqual(0);
  expect(field.x + field.width).toBeLessThanOrEqual(390);
});

test('reads the Payees page over the Period picked in its header, keeping it as the page moves', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const recent = `Recent ${suffix}`;
  const former = `Former ${suffix}`;
  const today = swissToday();
  const longAgo = addDays(today, -1200);
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Period bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Period account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    // Recent spends a little often; Former spent a lot, but only long before Last 12 months.
    for (const [name, charges] of [
      [
        recent,
        [
          [today, -1000],
          [addDays(today, -100), -5000],
          [longAgo, -7000],
        ],
      ],
      [former, [[longAgo, -20000]]],
    ] as const) {
      const payee = await createPayee(ctx, name);
      for (const [bookingDate, amountMinor] of charges) {
        const transaction = await createManualTransaction(ctx, {
          accountId: account.id,
          bookingDate,
          amountMinor,
          description: `${name} ${bookingDate}`,
        });
        await editClassification(ctx, transaction.id, { payeeId: payee.id });
      }
    }
  });

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  const recentRow = list.getByRole('link', { name: new RegExp(recent) });
  const formerRow = list.getByRole('link', { name: new RegExp(former) });
  const periodControl = page.getByRole('form', { name: 'Payees Period' });

  // Without a Period, Last 12 months: Former has nothing in it, so no total and no tile.
  await expect(periodControl.getByRole('link', { name: /^12M,/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(recentRow).toHaveText(/CHF 60$/);
  await expect(formerRow).toHaveText(/—$/);

  // Selecting Former shows no total and no chart.
  await formerRow.click();
  await expect(page).toHaveURL(/payee=/);
  const formerPane = page.getByRole('region', { name: `Payee ${former}` });
  await expect(formerPane.getByText('— · 0 Transactions · Last 12 months')).toBeVisible();
  await expect(formerPane.getByRole('figure')).toHaveCount(0);

  // Picking All time reads the whole page over it, keeping the Payee and the filter.
  await periodControl.getByRole('link', { name: /^All,/ }).click();
  await expect(page).toHaveURL(/period=all-time/);
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}`));
  await expect(formerPane.getByText('CHF -200 · 1 Transaction · All time')).toBeVisible();
  // The count opens Former's Transactions up to today.
  await expect(
    formerPane.getByRole('link', { name: '1 Transaction', exact: true }),
  ).toHaveAttribute('href', new RegExp(`^/transactions\\?from=[0-9-]+&to=${today}&payeeId=`));
  // Over three years and more, the chart goes by year, its running year set apart, to date.
  const chart = formerPane.getByRole('figure', { name: `${former} by year` });
  const thisYear = today.slice(0, 4);
  await expect(
    chart.getByRole('link', { name: new RegExp(`^${thisYear} to date:`) }),
  ).toHaveAttribute(
    'href',
    new RegExp(`^/transactions\\?from=${thisYear}-01-01&to=${today}&payeeId=`),
  );
  const formerYear = longAgo.slice(0, 4);
  await expect(
    chart.getByRole('link', {
      name: new RegExp(`^${formerYear}( \\(partial\\))?: CHF -200\\.00$`),
    }),
  ).toHaveAttribute(
    'href',
    new RegExp(`^/transactions\\?from=${formerYear}-\\d\\d-\\d\\d&to=${formerYear}-12-31&payeeId=`),
  );

  // Back on the map, Former now has a tile. Selecting another Payee keeps the Period.
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await expect(formerRow).toHaveText(/CHF 200$/);
  await expect(recentRow).toHaveText(/CHF 130$/);
  await recentRow.click();
  const recentPane = page.getByRole('region', { name: `Payee ${recent}` });
  await expect(recentPane.getByText('CHF -130 · 3 Transactions · All time')).toBeVisible();
  await expect(page).toHaveURL(/period=all-time/);
  // Recent Transactions and "All N Transactions" ignore the Period.
  await expect(recentPane.getByRole('link', { name: 'All 3 Transactions' })).toHaveAttribute(
    'href',
    /^\/transactions\?payeeId=[^&]+$/,
  );

  // A Period under More keeps the Payee and the filter too.
  await periodControl.getByLabel('More Periods').selectOption('this-year-and-last-1');
  await expect(page).toHaveURL(/period=this-year-and-last-1/);
  await expect(page).toHaveURL(/payee=/);
  await expect(page).toHaveURL(new RegExp(`q=${suffix}`));
  await expect(
    recentPane.getByText(`CHF -60 · 2 Transactions · Since ${Number(thisYear) - 1}`),
  ).toBeVisible();

  // About two years go by quarter.
  await periodControl.getByRole('link', { name: /^24M,/ }).click();
  await expect(page).toHaveURL(/period=rolling-24-months/);
  await expect(recentPane.getByRole('figure', { name: `${recent} by quarter` })).toBeVisible();

  // Filtering keeps the Period.
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await list.getByLabel('Filter Payees').fill(recent);
  await expect(page).toHaveURL(/q=Recent.*&period=rolling-24-months$/);
  await list.getByLabel('Filter Payees').fill(suffix);
  await expect(page).toHaveURL(new RegExp(`q=${suffix}&period=rolling-24-months$`));
  await expect(recentRow).toHaveText(/CHF 60$/);
  await recentRow.click();

  // Renaming keeps the Period.
  const renamed = `Renamed ${suffix}`;
  const edit = await openEditDrawer(page, recentPane, 'Payee');
  await edit.getByLabel('Payee name').fill(renamed);
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  const renamedPane = page.getByRole('region', { name: `Payee ${renamed}` });
  await expect(renamedPane).toBeVisible();
  await expect(page).toHaveURL(/period=rolling-24-months/);

  // A merge opens the Payee merged into over the same Period.
  page.on('dialog', (dialog) => dialog.accept());
  await openMergeMenu(renamedPane);
  await chooseOption(renamedPane.getByLabel(`Merge ${renamed} into`), former);
  await renamedPane.getByRole('button', { name: 'Merge' }).click();
  await expect(formerPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}&period=rolling-24-months$`));
  await expect(formerPane.getByText('CHF -60 · 2 Transactions · Last 24 months')).toBeVisible();
});

test('shows a Payee’s logo from its website, and its initials without one', async ({
  page,
  baseURL,
}) => {
  const name = `Streamflix ${Date.now().toString(36)}`;
  // The logo is stored before it is asked for, so the app never fetches from the real site.
  await seedLogo('netflix.com', 'png');
  // Every request the browser makes, to prove none leaves the app's own origin.
  const origins = new Set<string>();
  page.on('request', (request) => origins.add(new URL(request.url()).origin));
  await addPayee(page, name);
  const pane = page.getByRole('region', { name: `Payee ${name}` });
  await expect(pane.getByTestId('logo-monogram')).toHaveText('SM');

  // A website as typed is kept as its bare host name, and its logo is served by the app
  const edit = await openEditDrawer(page, pane, 'Payee');
  const website = edit.getByLabel('Website (optional)');
  const save = edit.getByRole('button', { name: 'Save' });
  await website.fill('https://www.Netflix.com/ch-en/');
  await save.click();
  await expect(edit).toBeHidden();
  await expect(pane.getByTestId('logo-monogram')).toHaveCount(0);
  const logo = pane.locator('img');
  await expect(logo).toHaveAttribute('src', '/api/logos/netflix.com');
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  expect([...origins]).toEqual([new URL(baseURL!).origin]);

  // Opened again it shows the website as kept; what is not a web address is refused
  await openEditDrawer(page, pane, 'Payee');
  await expect(website).toHaveValue('netflix.com');
  await website.fill('not a site');
  await save.click();
  await expect(edit.getByText('Website must be a web address, like ubs.com')).toBeVisible();

  // Cleared, the initials come back
  await website.fill('');
  await save.click();
  await expect(edit).toBeHidden();
  await expect(pane.getByTestId('logo-monogram')).toHaveText('SM');
});
