import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectPeriod,
  pickPeriod,
  region,
  restoreTransactions,
  seedGrocery,
  seedOldPurchase,
  seedSalary,
  setAsideTransactions,
} from './support/analytics';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import { addTranche, createMortgage } from '../src/server/services/mortgages';
import { createRealEstate, recordValuation } from '../src/server/services/real-estate';
import { editClassification } from '../src/server/services/transactions';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import {
  createManualTransaction,
  deleteManualTransaction,
} from '../src/server/services/transactions/manual';
import { seedStatement } from '../test/support/tax';
import { chooseOption } from './support/accounts';
import { hydrated } from './support/hydration';
import { withServices } from './support/services';
import { seedUbsAccount } from './support/transactions';

/**
 * Financial health (GLOSSARY, ADR-0062): its one Period control, its key indicators, and its
 * dimensions' tables, whose rows open in place and whose values open their data and lead back.
 * What each indicator says is tested at its service (src/server/services/financial-health).
 */

const NAME = 'Financial health';

/** An indicator's row in its dimension's table, by the button that opens it, Partial or not. */
const indicatorButton = (page: Page, dimension: string, name: string) =>
  region(page, dimension).getByRole('button', {
    name: new RegExp(`^${name} (Partial )?(Over|On|Last)`),
  });

/** An Account opened today with money on it, which Net worth gains all at once; its id. */
async function seedOpenedToday(name: string, openingBalanceMinor: number): Promise<string> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bank ${name}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'savings',
      importFormat: null,
      name,
      currency: 'CHF',
      openingBalanceMinor,
      openingDate: swissToday(),
    });
    return account.id;
  });
}

test('opens from the Pages menu right after Analytics, and reads the Period picked', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);

  await page.goto('/analytics');
  await page.getByRole('button', { name: /, switch page$/ }).click();
  const overview = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('list', { name: 'Overview' });
  await expect(overview.getByRole('link').nth(1)).toHaveText(NAME);
  await overview.getByRole('link', { name: NAME }).click();

  await expect(page).toHaveURL(/\/financial-health$/);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
  const rate = region(page, 'Key indicators').getByRole('group', { name: 'Profit rate' });
  await expect(rate.getByRole('link').first()).toHaveText(/%$/);

  await pickPeriod(page, 'rolling-24-months');
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
  await expectPeriod(page, 'rolling-24-months');
});

test('says when the URL names an unknown Period, and reads Last 12 months', async ({ page }) => {
  await page.goto('/financial-health?period=30d');

  await expect(page.getByText('Unknown Period “30d”: showing Last 12 months.')).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
});

test('a row opens by keyboard to how its indicator is worked out', async ({ page }) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-24-months');
  const button = indicatorButton(page, 'Profitability', 'Profit rate');
  await hydrated(button);
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await button.focus();
  await page.keyboard.press('Enter');

  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const details = page.getByRole('group', { name: 'How Profit rate is worked out' });
  await expect(details.getByText('Profit ÷ Income')).toBeVisible();
  for (const part of ['Income', 'Formula', 'Dates', 'Data confidence', 'Limits']) {
    await expect(details.getByText(part, { exact: true })).toBeVisible();
  }

  await page.keyboard.press('Space');
  await expect(details).toHaveCount(0);
});

test('a Partial indicator says so while closed, and why with the way to fix it once open', async ({
  page,
}) => {
  await seedSalary(Date.now());
  const { id, name } = await seedUbsAccount('Partial');
  await page.goto('/financial-health?period=rolling-24-months');
  const button = indicatorButton(page, 'Profitability', 'Profit');
  await hydrated(button);
  await expect(button).toHaveAccessibleName(/^Profit Partial /);

  await button.click();

  const reason = page
    .getByRole('group', { name: 'How Profit is worked out' })
    .getByRole('paragraph')
    .filter({ hasText: `${name} is Stale: its data ends ` });
  await reason.getByRole('link', { name: 'Import a file' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/accounts/${id}\\?tab=manage&origin=financialHealth.*#import-file$`),
  );
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

test('a doubt about the Comparison period alone stands beside the change, and is told once open', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const { id, name } = await seedUbsAccount('Earlier Gap');
  const daysAgo = (days: number) => addDays(swissToday(), -days);
  await withServices(async (ctx) => {
    await seedStatement(ctx.db, id, { from: daysAgo(900), to: daysAgo(550) });
    await seedStatement(ctx.db, id, { from: daysAgo(540), to: daysAgo(0) });
  });
  // The Gap, some 545 days ago, falls in the 12 months before the last 12.
  await page.goto('/financial-health?period=rolling-12-months');
  const button = indicatorButton(page, 'Profitability', 'Profit');
  await hydrated(button);
  await expect(
    region(page, 'Profitability')
      .getByRole('row', { name: /^Profit / })
      .first()
      .getByRole('cell')
      .last(),
  ).toContainText(/vs .* Partial change$/);

  await button.click();

  const details = page.getByRole('group', { name: 'How Profit is worked out' });
  await expect(details.getByText('Data confidence of the change', { exact: true })).toBeVisible();
  await expect(details.getByText(`${name} has a Gap: no Import covers `)).toBeVisible();
});

test('a key indicator says the days it reads, and that its data is Partial', async ({ page }) => {
  await seedSalary(Date.now());
  await seedUbsAccount('Never imported');
  await page.goto('/financial-health?period=rolling-24-months');
  const key = region(page, 'Key indicators');
  const date = String.raw`\d{2}\.\d{2}\.\d{4}`;

  const rate = key.getByRole('group', { name: 'Profit rate' });
  await expect(rate).toContainText(new RegExp(`Over the Period, ${date} – ${date}`));
  await expect(rate.getByText('Partial data', { exact: true })).toBeVisible();
  await expect(key.getByRole('group', { name: 'Debt-to-asset ratio' })).toContainText(
    new RegExp(`On ${date}`),
  );
  await expect(key.getByRole('group', { name: 'Liquid asset coverage' })).toContainText(
    new RegExp(`complete months, ${date} – ${date}`),
  );
});

test('Unclassified money opens the Transactions list, which leads back', async ({ page }) => {
  const { id: accountId } = await seedUbsAccount('Unclassified');
  const id = await withServices(async (ctx) => {
    const { id } = await createManualTransaction(ctx, {
      accountId,
      bookingDate: swissToday(),
      amountMinor: -5_000_000_00,
      description: 'To classify',
    });
    return id;
  });
  try {
    await page.goto('/financial-health?period=rolling-24-months');
    const button = indicatorButton(page, 'Profitability', 'Profit');
    await hydrated(button);
    await button.click();
    await page
      .getByRole('group', { name: 'How Profit is worked out' })
      .getByRole('link', { name: 'Classify it' })
      .click();

    await expect(page).toHaveURL(/\/transactions\?.*origin=financialHealth/);
    await page.getByRole('link', { name: `Back to ${NAME}` }).click();
    await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);

    await page.goto('/transactions');
    await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Back to/ })).toHaveCount(0);
  } finally {
    await withServices((ctx) => deleteManualTransaction(ctx, id));
  }
});

/** Books an Expense past any Income of the run's, so Profit is negative; how to take it back. */
async function seedDeficit(): Promise<() => Promise<void>> {
  const { id: accountId } = await seedUbsAccount('Deficit');
  const id = await withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, { name: `Works ${Date.now()}`, type: 'expense' });
    const { id: categoryId } = await createCategory(ctx, { groupId: group.id, name: 'Roof' });
    const { id } = await createManualTransaction(ctx, {
      accountId,
      bookingDate: swissToday(),
      amountMinor: -9_000_000_00,
      description: 'New roof',
    });
    await editClassification(ctx, id, { categoryId });
    return id;
  });
  return () => withServices((ctx) => deleteManualTransaction(ctx, id));
}

test('Financial insights lead with what to watch, its figures, condition and data', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const takeBack = await seedDeficit();
  try {
    await page.goto('/financial-health?period=rolling-24-months');
    const insights = region(page, 'Financial insights');
    const first = insights
      .getByRole('list', { name: 'Financial insights' })
      .getByRole('listitem')
      .first();

    await expect(first.getByRole('heading', { name: 'Operating deficit' })).toBeVisible();
    await expect(first.getByText('To watch', { exact: true }).first()).toBeVisible();
    await expect(first.getByText(/leaves a Profit of CHF.-/)).toBeVisible();
    await expect(first.getByText('Rule FH-001. Profit is negative.')).toBeVisible();
    await expect(insights.getByText(/thresholds, version 1, are heuristics/)).toBeVisible();

    await first.getByText('What it rests on').first().click();
    await expect(first.getByRole('heading', { name: 'Assumptions' }).first()).toBeVisible();

    await first.getByRole('link', { name: 'See the data behind Profit', exact: true }).click();
    await expect(page).toHaveURL(/\/drill\?.*origin=financialHealth/);
  } finally {
    await takeBack();
  }
});

test('says when no rule found anything, and which were not checked', async ({ page }) => {
  // Some rules read a year whatever the Period, and earlier specs may have booked one that fires
  // them: this reads a household whose first Transaction is today's.
  const { id: accountId } = await seedUbsAccount('Nothing to report');
  await setAsideTransactions();
  try {
    await withServices((ctx) =>
      createManualTransaction(ctx, {
        accountId,
        bookingDate: swissToday(),
        amountMinor: 10_00,
        description: 'The first Transaction',
      }),
    );
    await page.goto('/financial-health?period=year-to-date');
    const insights = region(page, 'Financial insights');

    await expect(
      insights.getByText('No rule found anything to report over this Period.'),
    ).toBeVisible();
    await expect(
      insights
        .getByRole('list', { name: 'Rules not checked' })
        .getByText(/It needs a Period of at least 90 days: this one has \d+\./),
    ).toBeVisible();
  } finally {
    await restoreTransactions();
  }
});

/**
 * Two years of money far above any other spec's, on which six rules fire on their own over the
 * last 12 months; how to take it back.
 */
async function seedEventfulYear(suffix: number): Promise<() => Promise<void>> {
  const { id: accountId } = await seedUbsAccount('Eventful');
  const ids = await withServices(async (ctx) => {
    const categoryOf = async (type: 'income' | 'expense' | 'capital') => {
      const group = await createCategoryGroup(ctx, { name: `Eventful ${type} ${suffix}`, type });
      return (await createCategory(ctx, { groupId: group.id, name: 'All of it' })).id;
    };
    const income = await categoryOf('income');
    const expense = await categoryOf('expense');
    const capital = await categoryOf('capital');
    const rows = [
      { daysAgo: 400, categoryId: income, amountMinor: 10_000_000_00 },
      { daysAgo: 400, categoryId: expense, amountMinor: -1_000_000_00 },
      { daysAgo: 100, categoryId: income, amountMinor: 10_000_000_00 },
      { daysAgo: 70, categoryId: expense, amountMinor: -2_000_000_00 },
      { daysAgo: 60, categoryId: capital, amountMinor: -8_500_000_00 },
    ];
    const booked: string[] = [];
    for (const { daysAgo, categoryId, amountMinor } of rows) {
      const { id } = await createManualTransaction(ctx, {
        accountId,
        bookingDate: addDays(swissToday(), -daysAgo),
        amountMinor,
        description: `Eventful year ${suffix}`,
      });
      await editClassification(ctx, id, { categoryId });
      booked.push(id);
    }
    return booked;
  });
  return () =>
    withServices(async (ctx) => {
      for (const id of ids) await deleteManualTransaction(ctx, id);
    });
}

/** Each insight `seedEventfulYear` gives, with the dimension it stands in past the first five. */
const EVENTFUL_INSIGHTS = [
  { title: 'Deteriorating profitability', dimension: 'Profitability' },
  { title: 'Irregular monthly Profit', dimension: 'Profitability' },
  { title: 'Income Category concentration', dimension: 'Income stability' },
  { title: 'Capital-driven negative cash flow', dimension: 'Wealth accumulation' },
  { title: 'High liquid asset coverage', dimension: 'Liquidity and resilience' },
  { title: 'Significant Category increase', dimension: 'Spending structure' },
];

test('leads with five Financial insights, and tells the others in their dimension', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const takeBack = await seedEventfulYear(suffix);
  try {
    await page.goto('/financial-health');
    const leading = region(page, 'Financial insights');
    const itemsIn = (section: Locator) =>
      section.getByRole('list', { name: 'Financial insights', exact: true }).locator('> li');
    await expect(itemsIn(leading)).toHaveCount(5);

    // Which comes last depends on the Data confidence earlier specs leave: each has one place.
    const overflowing: string[] = [];
    for (const { title, dimension } of EVENTFUL_INSIGHTS) {
      const heading = page.getByRole('heading', { name: title, exact: true, level: 3 });
      const isLeading = (await itemsIn(leading).filter({ has: heading }).count()) === 1;
      await expect(itemsIn(region(page, dimension)).filter({ has: heading })).toHaveCount(
        isLeading ? 0 : 1,
      );
      if (!isLeading) overflowing.push(title);
    }
    expect(overflowing.length).toBeGreaterThan(0);
    await expect(
      leading.getByText(/^\d+ more stands? in (its|their) dimension below\.$/),
    ).toBeVisible();
  } finally {
    await takeBack();
  }
});

test('Liquidity says its Liquid assets are not necessarily available at once, and opens its Accounts', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-24-months');
  const liquidity = region(page, 'Liquidity and resilience');

  await expect(
    liquidity.getByText(/^Liquid assets are not necessarily available at once/),
  ).toBeVisible();
  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Liquid asset coverage' }),
  ).toBeVisible();

  await liquidity
    .getByRole('row', { name: /^Liquid assets/ })
    .getByRole('link')
    .first()
    .click();
  await expect(page).toHaveURL(/\/accounts\?date=.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

/** A Mortgage in a SARON Tranche, on a valued Real Estate: the pages of both. */
async function seedMortgage(): Promise<{ mortgagePage: string; realEstatePage: string }> {
  const home = `Health chalet ${Date.now()}`;
  return withServices(async (ctx) => {
    const realEstate = await createRealEstate(ctx, { name: home });
    await recordValuation(ctx, realEstate.id, { date: '2024-01-01', amountMinor: 900_000_00 });
    const bank = await createBank(ctx, { name: `${home} bank` });
    const loan = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name: `${home} loan`,
      currency: 'CHF',
      openingBalanceMinor: -600_000_00,
      openingDate: '2024-01-01',
    });
    const { id } = await createMortgage(ctx, {
      name: `${home} Mortgage`,
      realEstateId: realEstate.id,
    });
    await addTranche(ctx, id, {
      accountId: loan.id,
      rateType: 'saron',
      rateBasisPoints: 110,
      startDate: '2024-01-01',
      maturityDate: null,
      amountBorrowedMinor: 600_000_00,
    });
    return {
      mortgagePage: `/mortgages/${id}`,
      realEstatePage: `/mortgages/real-estate/${realEstate.id}`,
    };
  });
}

test('Debt and financing says when there is no Mortgage, the Debt-to-asset ratio staying', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-24-months');
  const debt = region(page, 'Debt and financing');

  await expect(debt.getByRole('row', { name: /^Debt-to-asset ratio/ })).toBeVisible();
  await expect(debt.getByText(/^No Mortgage, so there is no Outstanding balance/)).toBeVisible();
  await expect(debt.getByRole('row', { name: /^Rate headroom/ })).toHaveCount(0);
});

test('Debt and financing says what a rise in rates assumes, and its Mortgages lead back', async ({
  page,
}) => {
  await seedSalary(Date.now());
  const { mortgagePage, realEstatePage } = await seedMortgage();
  await page.goto('/financial-health?period=rolling-24-months');
  const debt = region(page, 'Debt and financing');
  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Debt-to-asset ratio' }),
  ).toBeVisible();
  await expect(debt.getByText(/^Interest sensitivity and Rate headroom both assume/)).toContainText(
    /repriced at once\. .* in SARON Tranches today\. Neither is an affordability check\.$/,
  );

  await debt.getByRole('link', { name: 'Try a rate in the Rate stress test' }).last().click();
  await expect(page).toHaveURL(/\/mortgages\?origin=financialHealth.*#rate-stress$/);
  await expect(page.getByRole('region', { name: 'Rate stress test' })).toBeInViewport();
  const back = page.getByRole('link', { name: `Back to ${NAME}` });
  await expect(back).toHaveAttribute('href', '/financial-health?period=rolling-24-months');

  const origin = 'origin=financialHealth&originPeriod=rolling-24-months';
  await page.goto(`${mortgagePage}?${origin}`);
  await page.getByRole('form', { name: 'Mortgage Period' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/period=year-to-date/);
  await expect(back).toBeVisible();
  await page.goto(`${realEstatePage}?${origin}`);
  await page.getByRole('button', { name: 'Show value' }).click();
  await expect(page).toHaveURL(/date=.*origin=financialHealth|origin=financialHealth.*date=/);
  await back.click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

test('the Pension page leads back to Financial health, and says nothing of it otherwise', async ({
  page,
}) => {
  await page.goto('/accounts/pension');
  await expect(page.getByRole('heading', { level: 1, name: 'Pension' })).toBeVisible();
  await expect(page.getByRole('link', { name: `Back to ${NAME}` })).toHaveCount(0);

  await page.goto('/accounts/pension?origin=financialHealth&originPeriod=rolling-24-months');
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

const ORIGIN = 'origin=financialHealth&originPeriod=rolling-24-months';

/** Follows the way back, which must still lead to the page over the Period it was left on. */
async function expectWayBack(page: Page): Promise<void> {
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
}

test('the Accounts list keeps the way back through a kind, a date and Today', async ({ page }) => {
  await seedSalary(Date.now());
  await page.goto(`/accounts?date=${addDays(swissToday(), -10)}&${ORIGIN}`);
  const filters = page.getByRole('form', { name: 'Balance date' });
  await hydrated(filters.getByRole('button', { name: 'Show balances' }));

  await chooseOption(filters.getByLabel('Kind'), 'Current');
  await expect(page).toHaveURL(/kind=current.*origin=financialHealth/);
  await expect(filters.getByRole('link', { name: 'Today' })).toHaveAttribute(
    'href',
    `/accounts?kind=current&${ORIGIN}`,
  );
  await filters.getByRole('link', { name: 'Today' }).click();
  await expect(page).not.toHaveURL(/date=/);

  await expectWayBack(page);
});

test("an Account's page keeps the way back through its Period, tabs and a Transaction", async ({
  page,
}) => {
  const { id: accountId } = await seedUbsAccount('Way back');
  const description = `Way back ${Date.now()}`;
  await withServices((ctx) =>
    createManualTransaction(ctx, {
      accountId,
      bookingDate: swissToday(),
      amountMinor: -12_00,
      description,
    }),
  );
  await page.goto(`/accounts/${accountId}?${ORIGIN}`);

  await page.getByRole('form', { name: 'Ledger Period' }).getByRole('link').last().click();
  await expect(page).toHaveURL(/period=all-time.*origin=financialHealth/);
  const tabs = page.getByRole('navigation', { name: 'Account', exact: true });
  await tabs.getByRole('link', { name: 'Manage' }).click();
  await expect(page).toHaveURL(/tab=manage.*origin=financialHealth/);
  await tabs.getByRole('link', { name: 'Ledger' }).click();

  await page.goto(`/accounts/${accountId}?tile=ledger&${ORIGIN}`);
  await page.getByRole('link', { name: description }).click();
  const drawer = page.getByRole('dialog', { name: description });
  await drawer.getByRole('link', { name: 'Full page' }).click();
  await page.getByRole('link', { name: 'Back to Ledger' }).click();
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Close' }).click();

  await expectWayBack(page);
});

test('the Transactions list keeps the way back through its filters and a Transaction', async ({
  page,
}) => {
  const { description } = await seedSalary(Date.now());
  await page.goto(`/transactions?${ORIGIN}`);
  const search = page.getByRole('form', { name: 'Search Transactions' });

  await search.getByRole('textbox', { name: 'Search' }).fill(description);
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/text=.*/);
  await search.getByRole('link', { name: 'Last 90 days' }).click();
  await expect(page).toHaveURL(/from=.*origin=financialHealth/);

  await page.locator('[data-transaction-row]').first().click();
  const drawer = page.getByRole('dialog', { name: description });
  await drawer.getByRole('link', { name: 'Full page' }).click();
  await expect(page).toHaveURL(/\/transactions\/.*origin=financialHealth/);
  await page.getByRole('link', { name: 'Back to Transactions' }).click();
  await drawer.getByRole('link', { name: 'Close' }).click();
  await search.getByRole('link', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(new RegExp(`/transactions\\?${ORIGIN}$`));

  await expectWayBack(page);
});

test('Wealth accumulation bridges Net worth over the Period and splits gross assets', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-24-months');
  const wealth = region(page, 'Wealth accumulation');

  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Change in Net worth' }),
  ).toBeVisible();
  const steps = wealth.getByRole('list', { name: 'What moved Net worth' }).getByRole('listitem');
  await expect(steps).toHaveText([
    /^Net worth at the end of /,
    /^Net cash flow/,
    /^FX effect/,
    /^Valuation effect/,
    /^Other balance changes/,
    /^Net worth today/,
  ]);
  await expect(
    wealth.getByRole('list', { name: 'Where gross assets sit' }).getByRole('listitem').first(),
  ).toHaveText(/^Liquid assets/);

  await steps.last().getByRole('link').click();
  await expect(page).toHaveURL(/\/accounts\?date=.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

test('Profit per month says each month in words, walks by arrow keys and opens a month', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-24-months');
  const chart = region(page, 'Profitability').getByRole('figure', { name: 'Profit per month' });
  const months = chart.getByRole('link');

  await expect(months.last()).toHaveAccessibleName(/^\w{3} \d{4} to date: .*CHF/);
  await hydrated(months.first());
  await months.first().focus();
  await page.keyboard.press('End');
  await expect(months.last()).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/drill\?.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

test('Income per month marks its lowest and highest months, and leads to Income by Category', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await page.goto('/financial-health?period=rolling-12-months');
  const section = region(page, 'Income stability');
  const chart = section.getByRole('figure', { name: 'Income per month' });

  for (const mark of ['Lowest complete month', 'Highest complete month']) {
    await expect(chart.getByRole('link', { name: mark })).toHaveCount(1);
    await expect(chart.getByText(mark, { exact: true })).toBeVisible();
  }

  await section.getByRole('link', { name: 'Income by Category on Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months#/);
  await expect(page.getByRole('heading', { name: 'Income by Category' })).toBeInViewport();
});

test('Spending structure tells which Categories rose and fell, each opening its Transactions', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await seedGrocery(suffix);
  await page.goto('/financial-health?period=rolling-24-months');
  const spending = region(page, 'Spending structure');

  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Expense growth' }),
  ).toBeVisible();
  // Earlier specs' larger Expense may outrank this test's: any increase reads the same.
  const largest = spending
    .getByRole('list', { name: 'Largest increases' })
    .getByRole('listitem')
    .first();
  await expect(largest).toHaveText(/ › .*CHF.\+[\d'’]+.*from CHF.-?[\d'’]+ to CHF.-?[\d'’]+$/);

  await largest.getByRole('link').click();
  await expect(page).toHaveURL(/\/drill\?.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
});

test('Wealth accumulation traces Other balance changes to an Account opened within the Period', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  const name = `Newly opened ${suffix}`;
  const id = await seedOpenedToday(name, 2_500_00);
  await page.goto('/financial-health?period=rolling-24-months');
  const causes = region(page, 'Wealth accumulation')
    .getByRole('list', { name: 'What is behind Other balance changes' })
    .getByRole('listitem')
    .filter({ hasText: name });

  await expect(causes).toHaveText(/Opening balance.*2'500\.00/);
  await causes.getByRole('link').click();
  await expect(page).toHaveURL(
    new RegExp(`/accounts/${id}\\?period=rolling-24-months&origin=financialHealth`),
  );
});

test('a value opens its Drill-down, which leads back to the page over its Period', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await page.goto('/financial-health?period=rolling-24-months');

  await region(page, 'Profitability')
    .getByRole('row', { name: /^Profit rate/ })
    .getByRole('link')
    .first()
    .click();

  await expect(page).toHaveURL(/\/drill\?.*origin=financialHealth/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-24-months$/);
  await expectPeriod(page, 'rolling-24-months');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a row opens by touch, and nothing scrolls sideways', async ({ page }) => {
    await seedSalary(Date.now());
    await page.goto('/financial-health?period=rolling-24-months');
    const button = indicatorButton(page, 'Profitability', 'Profit');
    await hydrated(button);

    await button.tap();

    await expect(page.getByRole('group', { name: 'How Profit is worked out' })).toBeVisible();
    const widths = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      tables: [...document.querySelectorAll('table')].map(
        ({ parentElement }) => parentElement!.scrollWidth - parentElement!.clientWidth,
      ),
    }));
    expect(widths.page).toBeLessThanOrEqual(390);
    expect(widths.tables.every((overflow) => overflow <= 0)).toBe(true);
  });
});

test('says there are no Transactions yet', async ({ page }) => {
  await setAsideTransactions();
  try {
    await page.goto('/financial-health');

    await expect(page.getByText(/^No Transactions yet\./)).toBeVisible();
    await expect(region(page, 'Profitability')).toHaveCount(0);
  } finally {
    await restoreTransactions();
  }
});
