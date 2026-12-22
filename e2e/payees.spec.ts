import path from 'node:path';
import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/dates';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createPayee } from '../src/server/services/payees';
import { editClassification, splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { seedLogo } from './support/logos';
import { withServices } from './support/services';
import { addPayee, addPayeeDrawer } from './support/payees';
import { openMoreFilters, openTransaction } from './support/transactions';
import { chooseOption, openAccountManage, openAddAccount } from './support/accounts';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

test('manages Payees as master / detail, with each Payee’s latest Transactions', async ({
  page,
}) => {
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
  await expect(page.getByRole('listitem').filter({ hasText: bankName })).toBeVisible();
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

  // The filter narrows the list; picking a Payee shows its latest Transactions
  await page.goto('/payees');
  const list = page.getByRole('navigation', { name: 'Payees' });
  await list.getByLabel('Filter Payees').fill(suffix);
  await list.getByLabel('Filter Payees').press('Enter');
  await expect(page).toHaveURL(/q=/);
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toBeVisible();
  await list.getByRole('link', { name: new RegExp(telecom) }).click();
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toHaveAttribute(
    'aria-current',
    'page',
  );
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
  await telecomPane.getByText('Edit Payee', { exact: true }).click();
  await chooseOption(telecomPane.getByLabel(`Merge ${telecom} into`), swisscom);
  await telecomPane.getByRole('button', { name: 'Merge' }).click();
  const swisscomPane = page.getByRole('region', { name: `Payee ${swisscom}` });
  await expect(
    swisscomPane
      .getByRole('list', { name: `Recent Transactions of ${swisscom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toHaveCount(0);

  // Rename from the menu
  await swisscomPane.getByText('Edit Payee', { exact: true }).click();
  await swisscomPane.getByLabel(`Name of ${swisscom}`).fill(`${swisscom} AG`);
  await swisscomPane.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByRole('region', { name: `Payee ${swisscom} AG` })).toBeVisible();
  await page.keyboard.press('Escape');

  // Only an unused Payee can be deleted
  await addPayee(page, unused);
  const unusedPane = page.getByRole('region', { name: `Payee ${unused}` });
  await unusedPane.getByText('Edit Payee', { exact: true }).click();
  await unusedPane.getByRole('button', { name: 'Delete Payee' }).click();
  await expect(page.getByRole('region', { name: `Payee ${unused}` })).toHaveCount(0);
  await expect(list.getByRole('link', { name: new RegExp(unused) })).toHaveCount(0);
  // The list stays as it was, without the deleted Payee in the URL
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
  await expect(
    page.getByRole('navigation', { name: 'Payees' }).getByRole('link', { name: new RegExp(name) }),
  ).toHaveAttribute('aria-current', 'page');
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

test('a link opens the drawer directly; Esc and Cancel close it, keeping the list as it stands', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  await page.goto(`/payees?q=${suffix}&sort=spend&add=payee`);
  const drawer = addPayeeDrawer(page);
  await expect(drawer).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}&sort=spend$`));
  await expect(page.getByRole('link', { name: 'Add Payee' })).toBeFocused();

  await page.getByRole('link', { name: 'Add Payee' }).click();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}&sort=spend&add=payee$`));
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/payees\\?q=${suffix}&sort=spend$`));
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
  // The row: its name, then its total. An idle one shows a dash.
  await expect(netflixRow).toHaveText(new RegExp(`${netflix}\\s*CHF -34\\.98$`));
  await expect(list.getByRole('link', { name: new RegExp(idle) })).toHaveText(
    new RegExp(`${idle}\\s*—$`),
  );

  // An active Payee's row draws its months as a sparkline; a screen reader hears its
  // Transactions in the window (3: the charge before it is left out) and the months as text. An inactive one has none.
  await expect(netflixRow.locator('[data-sparkline]')).toBeVisible();
  await expect(netflixRow).toHaveAccessibleDescription(
    /^3 Transactions in the Period\. By month: .* to date CHF -20\.99$/,
  );
  await expect(
    list.getByRole('link', { name: new RegExp(idle) }).locator('[data-sparkline]'),
  ).toHaveCount(0);

  await netflixRow.click();
  const pane = page.getByRole('region', { name: `Payee ${netflix}` });
  await expect(pane.getByText('CHF -34.98 · 3 Transactions · Last 12 months')).toBeVisible();
  // All its Transactions stay one link away, the one before the window included, though the
  // pane already lists every one of them
  await expect(pane.getByRole('link', { name: 'All 4 Transactions →' })).toHaveAttribute(
    'href',
    /^\/transactions\?payeeId=[^&]+$/,
  );

  // A bar per month of the window, each naming its month and amount; the current one "to date"
  const chart = pane.getByRole('figure', { name: `${netflix} by month` });
  await expect(chart.getByRole('link')).toHaveCount(13);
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
  await expect(twintPane.getByRole('link', { name: 'All 2 Transactions →' })).toBeVisible();

  // In use without a listed Transaction: neither unused nor offered for deletion.
  await list.getByRole('link', { name: new RegExp(bundler) }).click();
  const bundlerPane = page.getByRole('region', { name: `Payee ${bundler}` });
  await expect(bundlerPane.getByText(/^No Transactions listed under it/)).toBeVisible();
  await expect(bundlerPane.getByRole('link', { name: /^All .* →$/ })).toHaveCount(0);
  await expect(bundlerPane.getByText('Unused')).toHaveCount(0);

  // The list states the matching part of a row only where it isn't the whole row.
  await list.getByRole('link', { name: new RegExp(coop) }).click();
  const coopPane = page.getByRole('region', { name: `Payee ${coop}` });
  await coopPane.getByRole('link', { name: 'All 3 Transactions →' }).click();
  await expect(page).toHaveURL(/\/transactions\?payeeId=/);
  await expect(page.locator('tr[data-row-id]')).toHaveCount(3);
  await expect(page.getByText('of which CHF -300.00 matches the filter')).toHaveCount(1);
  await expect(page.getByText(/of which/)).toHaveCount(1);
});

test('orders the Payees by largest spend, keeping the order through filter and selection', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const names = {
    small: `Aaa small ${suffix}`,
    large: `Zzz large ${suffix}`,
    earner: `Bbb employer ${suffix}`,
  };
  const today = swissToday();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Spend bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Spend account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    for (const [name, amountMinor] of [
      [names.small, -1000],
      [names.large, -90000],
      [names.earner, 500000],
    ] as const) {
      const payee = await createPayee(ctx, name);
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: addDays(today, -10),
        amountMinor,
        description: `${name} charge`,
      });
      await editClassification(ctx, transaction.id, { payeeId: payee.id });
    }
  });

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  const rows = list.getByRole('listitem');
  // A-Z by default, under initial headings.
  await expect(rows).toHaveText([
    new RegExp(names.small),
    new RegExp(names.earner),
    new RegExp(names.large),
  ]);

  await list.getByRole('link', { name: 'Largest spend' }).click();
  await expect(page).toHaveURL(/sort=spend/);
  await expect(page).toHaveURL(/q=/);
  // The largest spender first, then the smaller one, then the earner; no initial headings.
  await expect(rows).toHaveText([
    new RegExp(names.large),
    new RegExp(names.small),
    new RegExp(names.earner),
  ]);
  await expect(list.getByRole('heading')).toHaveCount(0);

  // Selecting a Payee keeps the order and the filter.
  await list.getByRole('link', { name: new RegExp(names.small) }).click();
  await expect(page).toHaveURL(/payee=.*sort=spend/);
  await expect(page).toHaveURL(/q=/);

  // Clearing the filter keeps the order and the Payee.
  await list.getByRole('link', { name: 'Clear' }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page).toHaveURL(/payee=.*sort=spend/);

  // Filtering keeps the order.
  await list.getByLabel('Filter Payees').fill(suffix);
  await list.getByLabel('Filter Payees').press('Enter');
  await expect(page).toHaveURL(/q=/);
  await expect(page).toHaveURL(/sort=spend/);
  await expect(rows.first()).toHaveText(new RegExp(names.large));

  // A new Payee opens in the list as it stands: filtered and by spend.
  const added = `Ccc added ${suffix}`;
  await page.getByRole('link', { name: 'Add Payee' }).click();
  const drawer = addPayeeDrawer(page);
  await drawer.getByLabel('Payee name').fill(added);
  await drawer.getByRole('button', { name: 'Add Payee' }).click();
  await expect(drawer).toBeHidden();
  const addedPane = page.getByRole('region', { name: `Payee ${added}` });
  await expect(addedPane).toBeVisible();
  await expect(page).toHaveURL(/[?&]payee=/);
  await expect(page).toHaveURL(new RegExp(`[?&]q=${suffix}(&|$)`));
  await expect(page).toHaveURL(/[?&]sort=spend(&|$)/);
  await expect(page).not.toHaveURL(/add=/);

  // So does the Payee a merge opens.
  page.on('dialog', (dialog) => dialog.accept());
  await addedPane.getByText('Edit Payee', { exact: true }).click();
  await chooseOption(addedPane.getByLabel(`Merge ${added} into`), names.small);
  await addedPane.getByRole('button', { name: 'Merge' }).click();
  await expect(page.getByRole('region', { name: `Payee ${names.small}` })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=.*&q=${suffix}&sort=spend`));
  await expect(rows.first()).toHaveText(new RegExp(names.large));

  // Back to A-Z.
  await list.getByRole('link', { name: 'A–Z' }).click();
  await expect(page).not.toHaveURL(/sort=/);
  await expect(rows.first()).toHaveText(new RegExp(names.small));
});

test('reads the Payees page over the Period picked in its header, keeping it as the page moves', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const recent = `Recent ${suffix}`;
  const former = `Former ${suffix}`;
  const today = swissToday();
  const longAgo = addDays(today, -800);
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

  await page.goto(`/payees?q=${suffix}&sort=spend`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  const rows = list.getByRole('listitem');
  const recentRow = list.getByRole('link', { name: new RegExp(recent) });
  const formerRow = list.getByRole('link', { name: new RegExp(former) });
  const periodControl = page.getByRole('form', { name: 'Payees Period' });

  // Without a Period, Last 12 months: Former has nothing in it, so no total, and sorts last.
  await expect(periodControl.getByRole('link', { name: /^12M,/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(recentRow).toHaveText(/CHF -60\.00$/);
  await expect(formerRow).toHaveText(/—$/);
  await expect(rows).toHaveText([new RegExp(recent), new RegExp(former)]);

  // Selecting Former shows no total and no chart.
  await formerRow.click();
  await expect(page).toHaveURL(/payee=/);
  const formerPane = page.getByRole('region', { name: `Payee ${former}` });
  await expect(formerPane.getByText('— · 0 Transactions · Last 12 months')).toBeVisible();
  await expect(formerPane.getByRole('figure')).toHaveCount(0);

  // Picking All time reads the whole page over it, keeping the Payee, the filter and the order.
  await periodControl.getByRole('link', { name: /^All,/ }).click();
  await expect(page).toHaveURL(/period=all-time/);
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}&sort=spend`));
  await expect(recentRow).toHaveText(/CHF -130\.00$/);
  await expect(formerRow).toHaveText(/CHF -200\.00$/);
  // Former now spent the most.
  await expect(rows).toHaveText([new RegExp(former), new RegExp(recent)]);
  await expect(formerPane.getByText('CHF -200.00 · 1 Transaction · All time')).toBeVisible();
  // The count opens Former's Transactions up to today.
  await expect(
    formerPane.getByRole('link', { name: '1 Transaction', exact: true }),
  ).toHaveAttribute('href', new RegExp(`^/transactions\\?from=[0-9-]+&to=${today}&payeeId=`));
  // Over two years and more, the chart goes by year, its running year set apart, to date.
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

  // Selecting another Payee keeps the Period.
  await recentRow.click();
  const recentPane = page.getByRole('region', { name: `Payee ${recent}` });
  await expect(recentPane.getByText('CHF -130.00 · 3 Transactions · All time')).toBeVisible();
  await expect(page).toHaveURL(/period=all-time/);
  // Recent Transactions and "All N Transactions" ignore the Period.
  await expect(recentPane.getByRole('link', { name: 'All 3 Transactions →' })).toHaveAttribute(
    'href',
    /^\/transactions\?payeeId=[^&]+$/,
  );

  // A Period under More keeps the Payee, the filter and the order too.
  await periodControl.getByLabel('More Periods').selectOption('rolling-6-months');
  await expect(page).toHaveURL(/period=rolling-6-months/);
  await expect(page).toHaveURL(/payee=/);
  await expect(page).toHaveURL(new RegExp(`q=${suffix}`));
  await expect(page).toHaveURL(/sort=spend/);
  await expect(recentPane.getByText('CHF -60.00 · 2 Transactions · Last 6 months')).toBeVisible();

  // A short Period goes by month.
  await periodControl.getByRole('link', { name: /^30D,/ }).click();
  await expect(page).toHaveURL(/period=rolling-30-days/);
  await expect(recentRow).toHaveText(/CHF -10\.00$/);
  await expect(recentPane.getByRole('figure', { name: `${recent} by month` })).toBeVisible();

  // Searching and sorting keep the Period.
  await list.getByLabel('Filter Payees').fill(suffix);
  await list.getByLabel('Filter Payees').press('Enter');
  await expect(page).toHaveURL(/period=rolling-30-days/);
  await list.getByRole('link', { name: 'A–Z' }).click();
  await expect(page).not.toHaveURL(/sort=/);
  await expect(page).toHaveURL(/period=rolling-30-days/);

  // Renaming keeps the Period.
  const renamed = `Renamed ${suffix}`;
  await recentPane.getByText('Edit Payee', { exact: true }).click();
  await recentPane.getByLabel(`Name of ${recent}`).fill(renamed);
  await recentPane.getByRole('button', { name: 'Rename' }).click();
  const renamedPane = page.getByRole('region', { name: `Payee ${renamed}` });
  await expect(renamedPane).toBeVisible();
  await expect(page).toHaveURL(/period=rolling-30-days/);

  // A merge opens the Payee merged into over the same Period.
  // The rename closed its menu: open it again.
  page.on('dialog', (dialog) => dialog.accept());
  await expect(renamedPane.getByLabel(`Merge ${renamed} into`)).toBeHidden();
  await renamedPane.getByText('Edit Payee', { exact: true }).click();
  await chooseOption(renamedPane.getByLabel(`Merge ${renamed} into`), former);
  await renamedPane.getByRole('button', { name: 'Merge' }).click();
  await expect(formerPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=[^&]+&q=${suffix}&period=rolling-30-days$`));
  await expect(formerPane.getByText('CHF -10.00 · 1 Transaction · Last 30 days')).toBeVisible();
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
  await pane.getByText('Edit Payee', { exact: true }).click();
  await pane
    .getByRole('textbox', { name: `Website of ${name}` })
    .fill('https://www.Netflix.com/ch-en/');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByTestId('logo-monogram')).toHaveCount(0);
  const logo = pane.locator('img');
  await expect(logo).toHaveAttribute('src', '/api/logos/netflix.com');
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  expect([...origins]).toEqual([new URL(baseURL!).origin]);

  // The menu stays open; what is not a web address is refused
  await expect(pane.getByRole('textbox', { name: `Website of ${name}` })).toHaveValue(
    'netflix.com',
  );
  await pane.getByRole('textbox', { name: `Website of ${name}` }).fill('not a site');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByText('Website must be a web address, like ubs.com')).toBeVisible();

  // Cleared, the initials come back
  await pane.getByRole('textbox', { name: `Website of ${name}` }).fill('');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByTestId('logo-monogram')).toHaveText('SM');
});
