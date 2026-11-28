import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import {
  addWidget,
  createDashboard as createDashboardRecord,
} from '../src/server/services/dashboards';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { withServices } from './support/services';

/**
 * A Widget's card on the board. Not `widgetCard`: on a Dashboard without Account balances the
 * overview's headline is labelled with this Widget's name too.
 */
function boardCard(page: Page, name: string): Locator {
  return page.locator('section[aria-labelledby^="card-"]', {
    has: page.getByRole('heading', { name, exact: true }),
  });
}

// The e2e database is shared by every spec, so totals include other specs' Accounts: these
// tests check the wording, the dates and the links, not the amounts.

/** A Dashboard with one Net worth Widget over Jan – Mar 2025, on a savings and a loan Account. */
async function seedNetWorthByKind(suffix: number, name: string) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Plot bank ${suffix}` });
    const base = { bankId: bank.id, importFormat: null, currency: 'CHF' } as const;
    const savings = await createAccount(ctx, {
      ...base,
      kind: 'savings',
      name: `Plot savings ${suffix}`,
      openingBalanceMinor: 5000_00,
      openingDate: '2025-01-05',
    });
    const loan = await createAccount(ctx, {
      ...base,
      kind: 'loan',
      name: `Plot debt ${suffix}`,
      openingBalanceMinor: -3000_00,
      openingDate: '2025-01-05',
    });
    const dashboard = await createDashboardRecord(ctx, { name: `${name} ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name,
      source: 'account_balances',
      visualisation: 'line',
      query: {
        dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' },
        rows: 'month',
      },
    });
    return { dashboardId: dashboard.id, savingsName: savings.name, loanName: loan.name };
  });
}

/** The Net worth card's plot, and what it says of its picked month-end. */
function netWorthPlot(card: Locator) {
  return {
    plot: card.getByRole('group', { name: /^Net worth, \d+ points from / }),
    picked: card.locator('p[aria-live="polite"]'),
    latestLabel: card.getByTestId('net-worth-latest'),
  };
}

test('a Net worth Widget tells its change, and its plot picks a month-end that opens the Accounts as of that date', async ({
  page,
}) => {
  const suffix = Date.now();
  const { dashboardId } = await seedNetWorthByKind(suffix, 'Wealth over time');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth over time');
  const { plot, picked, latestLabel } = netWorthPlot(card);
  await expect(card).toContainText(
    /Net worth was CHF [^,]+ at the end of Mar 2025, (up CHF [^ ]+|down CHF [^ ]+|unchanged) over Jan 2025 – Mar 2025\./,
  );
  await expect(plot).toHaveAccessibleName(
    /^Net worth, 3 points from Jan 2025 to Mar 2025\. Arrow keys pick a point, Enter moves to its Accounts\./,
  );
  // One plot, not a link per point or per band: no figure is a link until a month is picked,
  // and no native tooltip.
  await expect(card.locator('figure').getByRole('link')).toHaveCount(0);
  await expect(card.locator('figure [title]')).toHaveCount(0);
  await expect(latestLabel).toBeVisible();

  await card.getByText('Change over Jan 2025 – Mar 2025').locator('..').getByRole('link').click();
  await expect(page).toHaveURL(/\/accounts\?date=2025-03-31$/);

  // Hovering the middle of the plot picks February: its plate, announced, and the latest
  // point's label hidden while it shows.
  await page.goBack();
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 4);
  await expect(picked).toHaveText(/^Feb 2025: Net worth CHF .+; Savings CHF .+; Loan CHF -.+$/);
  await expect(card.getByText('Feb 2025', { exact: true })).toBeVisible();
  await expect(card.getByRole('link', { name: /^Net worth, Feb 2025: CHF/ })).toBeVisible();
  await expect(latestLabel).toBeHidden();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 40);
  await expect(latestLabel).toBeVisible();
});

test("a click on a Net worth band opens that kind's Accounts as of the picked date, and elsewhere all Accounts", async ({
  page,
}) => {
  const suffix = Date.now();
  // Filtered to its own Accounts, so other specs' don't move the bands: savings of 5,000 until
  // a deposit of 3,000 in March, and a loan of -3,000. The plot runs from 8,000 at its top to
  // -3,000 at its foot, so in February savings spans 27% to 73% of its height, the loan 73% to
  // its foot, and nothing is above 27%.
  const dashboardId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Band bank ${suffix}` });
    const base = { bankId: bank.id, importFormat: null, currency: 'CHF' } as const;
    const savings = await createAccount(ctx, {
      ...base,
      kind: 'savings',
      name: `Band savings ${suffix}`,
      openingBalanceMinor: 5000_00,
      openingDate: '2025-01-05',
    });
    const loan = await createAccount(ctx, {
      ...base,
      kind: 'loan',
      name: `Band debt ${suffix}`,
      openingBalanceMinor: -3000_00,
      openingDate: '2025-01-05',
    });
    await createManualTransaction(ctx, {
      accountId: savings.id,
      bookingDate: '2025-03-10',
      amountMinor: 3000_00,
      description: `Band deposit ${suffix}`,
    });
    const dashboard = await createDashboardRecord(ctx, { name: `Wealth bands ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: 'Wealth by band',
      source: 'account_balances',
      visualisation: 'line',
      query: {
        dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' },
        rows: 'month',
        filters: { accountIds: [savings.id, loan.id] },
      },
    });
    return dashboard.id;
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/dashboards/${dashboardId}`);
  const { plot, picked } = netWorthPlot(boardCard(page, 'Wealth by band'));
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  /** A click in February, `height` (a fraction) down the plot. */
  const clickFebruaryAt = async (height: number) => {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * height);
    await expect(picked).toHaveText(/^Feb 2025: /);
    await page.mouse.down();
    await page.mouse.up();
  };

  await clickFebruaryAt(0.5);
  await expect(page).toHaveURL(/\/accounts\?date=2025-02-28&kind=savings/);
  await expect(page.getByLabel('Balances on')).toHaveValue('2025-02-28');
  await expect(page.getByLabel('Kind')).toHaveValue('savings');

  await page.goBack();
  await clickFebruaryAt(0.9);
  await expect(page).toHaveURL(/\/accounts\?date=2025-02-28&kind=loan/);

  await page.goBack();
  await clickFebruaryAt(0.1);
  await expect(page).toHaveURL(/\/accounts\?date=2025-02-28$/);
  await expect(page.getByLabel('Balances on')).toHaveValue('2025-02-28');
});

test("the Net worth plot steps by month from the keyboard, and Enter reaches each kind's Accounts as of that date", async ({
  page,
}) => {
  const suffix = Date.now();
  const { dashboardId, savingsName, loanName } = await seedNetWorthByKind(suffix, 'Wealth by kind');

  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth by kind');
  const { plot, picked } = netWorthPlot(card);
  // Each kind's share at the latest point, as an amount and a percentage.
  const share = (kind: string) =>
    card
      .locator('dt', { hasText: new RegExp(`^${kind}$`) })
      .locator('..')
      .getByRole('link');
  await expect(share('Savings')).toHaveText(/^CHF .+ · \d+%$/);
  await expect(share('Loan')).toHaveText(/^CHF .+ · \d+%$/);

  // The keyboard picks the latest month-end, then steps back a month.
  await plot.focus();
  await plot.press('End');
  await expect(picked).toHaveText(/^Mar 2025: Net worth CHF /);
  // Its plate stands in for the latest point's label, even on the latest point.
  await expect(card.getByTestId('net-worth-latest')).toBeHidden();
  await plot.press('ArrowLeft');
  await expect(picked).toHaveText(/^Feb 2025: Net worth CHF .+; Savings CHF .+; Loan CHF -.+$/);

  // Tab moves into the plate's figures, and Shift+Tab back to the plot, still on February.
  const netWorthLink = card.getByRole('link', { name: /^Net worth, Feb 2025: CHF/ });
  await page.keyboard.press('Tab');
  await expect(netWorthLink).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(plot).toBeFocused();
  await expect(picked).toHaveText(/^Feb 2025: /);

  // Enter moves into the plate's figures too, Tab through them; the loan's opens the loans then.
  await plot.press('Enter');
  await expect(netWorthLink).toBeFocused();
  // (Other specs' Accounts may add kinds between them.)
  const figures = card.getByRole('link', { name: /, Feb 2025: CHF/ });
  await page.keyboard.press('Tab');
  await expect(figures.nth(1)).toBeFocused();
  const loanLink = card.getByRole('link', { name: /^Loan, Feb 2025: CHF -/ });
  await loanLink.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/accounts\?date=2025-02-28&kind=loan$/);
  await expect(page.getByLabel('Balances on')).toHaveValue('2025-02-28');
  await expect(page.getByLabel('Kind')).toHaveValue('loan');
  const list = page.getByRole('navigation', { name: 'Account list' });
  await expect(list.getByText(loanName)).toBeVisible();
  await expect(list.getByText(savingsName)).toHaveCount(0);

  await page.goBack();
  await share('Savings').click();
  await expect(page).toHaveURL(/\/accounts\?date=2025-03-31&kind=savings$/);
  await expect(list.getByText(savingsName)).toBeVisible();
  await expect(list.getByText(loanName)).toHaveCount(0);
});

test('the Net worth plot is a single tab stop', async ({ page }) => {
  const suffix = Date.now();
  const { dashboardId } = await seedNetWorthByKind(suffix, 'Wealth in one stop');

  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth in one stop');
  const { plot } = netWorthPlot(card);
  // Everything in the figure that takes focus at rest: the plot alone.
  const stops = await card
    .locator('figure')
    .evaluate(
      (figure) =>
        figure.querySelectorAll('a[href], [tabindex]:not([tabindex="-1"]), button').length,
    );
  expect(stops).toBe(1);
  await expect(plot).toHaveAttribute('tabindex', '0');
});

/** Today in Swiss time, as the Accounts page's date. */
const swissToday = (): string =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });

test('the Net worth plate of the running month is headed "Today" and opens the Accounts as of today', async ({
  page,
}) => {
  const suffix = Date.now();
  const dashboardId = await withServices(async (ctx) => {
    const dashboard = await createDashboardRecord(ctx, { name: `Wealth today ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: 'Wealth up to today',
      source: 'account_balances',
      visualisation: 'line',
      query: {
        dateRange: {
          kind: 'fixed',
          from: monthBefore(2).tenth.replace(/10$/, '01'),
          to: swissToday(),
        },
        rows: 'month',
      },
    });
    return dashboard.id;
  });

  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth up to today');
  const { plot, picked } = netWorthPlot(card);
  await plot.focus();
  await plot.press('End');
  await expect(picked).toHaveText(/^Today: Net worth CHF /);
  await expect(card.getByText('Today', { exact: true })).toBeVisible();
  await plot.press('Enter');
  const today = card.getByRole('link', { name: /^Net worth, Today: CHF/ });
  await expect(today).toBeFocused();
  await expect(today).toHaveAttribute('href', `/accounts?date=${swissToday()}`);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test("the Net worth plot's first tap shows the plate, whose figures take taps", async ({
    page,
  }) => {
    const suffix = Date.now();
    const { dashboardId } = await seedNetWorthByKind(suffix, 'Wealth by touch');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/dashboards/${dashboardId}`);
    const card = boardCard(page, 'Wealth by touch');
    const { plot, picked } = netWorthPlot(card);
    await plot.scrollIntoViewIfNeeded();
    const box = (await plot.boundingBox())!;

    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 4);
    await expect(picked).toHaveText(/^Feb 2025: Net worth /);
    await expect(page).toHaveURL(new RegExp(`/dashboards/${dashboardId}$`));

    await card.getByRole('link', { name: /^Savings, Feb 2025: CHF/ }).tap();
    await expect(page).toHaveURL(/\/accounts\?date=2025-02-28&kind=savings$/);
  });
});

test('a new balances Widget in the editor is Net worth by month over the last 24 months', async ({
  page,
}) => {
  await page.goto('/widgets/new');
  await page
    .getByRole('navigation', { name: 'Widget source' })
    .getByText('Account balances')
    .click();

  await expect(page).toHaveURL(/source=account_balances/);
  await expect(page.getByRole('combobox', { name: 'Time axis' })).toHaveValue('month');
  await expect(page.getByRole('spinbutton', { name: 'Number of periods' })).toHaveValue('24');
  await expect(page.getByText('as Net worth').first()).toBeVisible();
});

test('a balances Widget filters by Account, Bank and Account kind, and says when none is left', async ({
  page,
}) => {
  const suffix = Date.now();
  const bankName = `Filtered bank ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: bankName });
    await createAccount(ctx, {
      bankId: bank.id,
      kind: 'savings',
      importFormat: null,
      name: `Filtered savings ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 1000_00,
      openingDate: '2025-02-10',
    });
  });

  await page.goto('/widgets/new?source=account_balances');
  const form = page.getByRole('form', { name: 'Widget query' });
  await form.locator('summary', { hasText: 'Filters' }).click();
  for (const filter of ['Accounts', 'Banks', 'Account kinds']) {
    await expect(form.locator('summary', { hasText: filter })).toBeVisible();
  }
  for (const filter of ['Categories', 'Payees', 'Tags', 'Currencies']) {
    await expect(form.locator('summary', { hasText: filter })).toHaveCount(0);
  }

  // Only this Bank's Accounts count: its savings Account alone.
  await form.locator('summary', { hasText: 'Banks' }).click();
  await form.getByRole('checkbox', { name: bankName }).check();
  await expect(page).toHaveURL(/[?&]bank=/);
  await expect(page.getByText(/Net worth was CHF 1\D?000 at the end of/)).toBeVisible();

  // The Bank holds no loan: no Account is left.
  await form.locator('summary', { hasText: 'Account kinds' }).click();
  await form.getByRole('checkbox', { name: 'Loan' }).check();
  await expect(page).toHaveURL(/[?&]kind=loan/);
  await expect(page.getByText("No Account matches this Widget's filters.")).toBeVisible();
});

/** The calendar month `back` months before this one (Swiss time): its 10th, last day and label. */
function monthBefore(back: number): { tenth: string; end: string; label: string } {
  const [year, month] = new Date()
    .toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' })
    .split('-')
    .map(Number) as [number, number];
  const start = new Date(Date.UTC(year, month - 1 - back, 1));
  const end = new Date(Date.UTC(year, month - back, 0));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const label = `${MONTHS[start.getUTCMonth()]} ${start.getUTCFullYear()}`;
  return { tenth: iso(start).replace(/-01$/, '-10'), end: iso(end), label };
}

test("the headline's Net worth sparkline and its 1M, 1Y and 2Y changes open the Accounts as of their date", async ({
  page,
}) => {
  const suffix = Date.now();
  const lastMonth = monthBefore(1);
  const dashboardId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Headline bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Headline current ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 80_000_00,
      openingDate: '2023-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Assets ${suffix}`, type: 'capital' });
    const shares = await createCategory(ctx, { groupId: group.id, name: 'Shares' });
    const purchase = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: lastMonth.tenth,
      amountMinor: -20_000_00,
      description: `Share purchase ${suffix}`,
    });
    await editClassification(ctx, purchase.id, {
      categoryId: shares.id,
      payeeName: `Broker ${suffix}`,
    });
    const dashboard = await createDashboardRecord(ctx, { name: `Headline ${suffix}` });
    // Filtered to one Bank: the headline's trend ignores it and counts every Account.
    await addWidget(ctx, dashboard.id, {
      name: 'Balances',
      source: 'account_balances',
      visualisation: 'table',
      query: {
        dateRange: { kind: 'last', count: 12, unit: 'month' },
        rows: 'account',
        filters: { bankIds: [bank.id] },
      },
    });
    return dashboard.id;
  });

  await page.goto(`/dashboards/${dashboardId}`);
  const headline = page.locator('section[aria-labelledby="overview-headline"]');
  await expect(headline.getByRole('heading')).toHaveText('Your net worth today');
  const sparkline = headline.getByRole('group', { name: 'Net worth over the last 24 months' });
  // Today and the 24 month-ends before it.
  await expect(sparkline.getByRole('link', { name: /^\w{3} \d{4}: CHF/ })).toHaveCount(25);
  // Capital movements stay on the Net worth over time card, not in the headline.
  await expect(headline.getByRole('link', { name: /^Capital movement/ })).toHaveCount(0);

  const changes = headline.getByRole('list', { name: 'Change in Net worth' });
  for (const [label, back] of [
    ['1M', 1],
    ['1Y', 12],
    ['2Y', 24],
  ] as const) {
    const since = monthBefore(back);
    await expect(
      changes.getByRole('link', {
        name: new RegExp(`^${label}: (up|down) CHF [\\d']+ since the end of ${since.label}$`),
      }),
    ).toHaveAttribute('href', `/accounts?date=${since.end}`);
  }

  await changes.getByRole('link', { name: /^1Y: / }).click();
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${monthBefore(12).end}$`));

  await page.goBack();
  await page
    .locator('section[aria-labelledby="overview-headline"]')
    .getByRole('group', { name: 'Net worth over the last 24 months' })
    .getByRole('link', { name: new RegExp(`^${lastMonth.label}: CHF`) })
    .click();
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${lastMonth.end}$`));
});

test('a Net worth over time Widget never becomes the headline', async ({ page }) => {
  const suffix = Date.now();
  const dashboardId = await withServices(async (ctx) => {
    const dashboard = await createDashboardRecord(ctx, { name: `No headline ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: `Only over time ${suffix}`,
      source: 'account_balances',
      visualisation: 'line',
      query: { dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' }, rows: 'month' },
    });
    return dashboard.id;
  });

  await page.goto(`/dashboards/${dashboardId}`);
  await expect(boardCard(page, `Only over time ${suffix}`)).toBeVisible();
  await expect(page.locator('section[aria-labelledby="overview-headline"]')).toHaveCount(0);
});

test('a Capital movement is a marker on the Net worth line that opens its Transaction', async ({
  page,
}) => {
  const suffix = Date.now();
  const payee = `Notary ${suffix}`;
  const { dashboardId, transactionId } = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Capital bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Capital current ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 500_000_00,
      openingDate: '2025-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Capital ${suffix}`, type: 'capital' });
    const property = await createCategory(ctx, { groupId: group.id, name: 'Property' });
    const purchase = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: '2025-02-20',
      amountMinor: -300_000_00,
      description: `Flat deposit ${suffix}`,
    });
    await editClassification(ctx, purchase.id, { categoryId: property.id, payeeName: payee });
    const dashboard = await createDashboardRecord(ctx, { name: `Capital ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: 'Wealth and capital',
      source: 'account_balances',
      visualisation: 'line',
      query: {
        dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' },
        rows: 'month',
        filters: { accountIds: [account.id] },
      },
    });
    return { dashboardId: dashboard.id, transactionId: purchase.id };
  });

  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth and capital');
  // Filtered to its own Account, so the count isn't touched by other specs' Transactions.
  await expect(card.getByText('Capital movements', { exact: true }).locator('..')).toHaveText(
    'Capital movements1',
  );
  const marker = card.getByRole('link', {
    name: new RegExp(`^Capital movement on 2025-02-20: ${payee}: CHF`),
  });
  await expect(marker).toHaveCount(1);
  // Its plate is the only tooltip: no native one.
  await expect(card.locator('figure [title]')).toHaveCount(0);
  const plate = card.getByRole('tooltip').filter({ hasText: payee });
  await expect(plate).toBeHidden();

  // Hovering the diamond shows its plate: its date and title, inside the plot.
  await marker.hover();
  await expect(plate).toBeVisible();
  await expect(plate).toContainText(/2025/);
  await expect(plate).toContainText(`${payee}: CHF`);
  const plotBox = (await netWorthPlot(card).plot.boundingBox())!;
  const plateBox = (await plate.boundingBox())!;
  expect(plateBox.x).toBeGreaterThanOrEqual(plotBox.x);
  expect(plateBox.x + plateBox.width).toBeLessThanOrEqual(plotBox.x + plotBox.width);
  await page.mouse.move(0, 0);
  await expect(plate).toBeHidden();

  // At rest the figure's tab stops are the plot, then the diamond; focusing it shows its plate.
  const { plot, picked } = netWorthPlot(card);
  const stops = await card
    .locator('figure')
    .evaluate((figure) =>
      [...figure.querySelectorAll('a[href], [tabindex]:not([tabindex="-1"]), button')].map(
        (stop) => stop.getAttribute('aria-label')?.split(' ')[0],
      ),
    );
  expect(stops).toEqual(['Net', 'Capital']);
  // A press of the mouse focuses the diamond without showing its plate once the mouse leaves.
  const markerBox = (await marker.boundingBox())!;
  await page.mouse.move(markerBox.x + markerBox.width / 2, markerBox.y + markerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(0, 0);
  await expect(marker).toBeFocused();
  await expect(plate).toBeHidden();
  await page.mouse.up();
  // From the keyboard, focusing it shows its plate: the plot, its plate's figures (Net worth
  // and the one current Account), then the diamond.
  await plot.focus();
  await plot.press('End');
  await page.keyboard.press('Tab');
  await expect(card.getByRole('link', { name: /^Net worth, Mar 2025: CHF/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('link', { name: /^Current, Mar 2025: CHF/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(marker).toBeFocused();
  await expect(plate).toBeVisible();

  // While a month is picked, the diamond sits above the crosshair and plate and still opens
  // its Transaction.
  await plot.focus();
  await plot.press('ArrowRight');
  await expect(picked).toHaveText(/: Net worth CHF /);
  await marker.click({ trial: true });
  await marker.click();
  await expect(page).toHaveURL(new RegExp(`/transactions/${transactionId}$`));

  // The count opens the Capital Transactions of the range, on the Widget's Account.
  await page.goBack();
  await boardCard(page, 'Wealth and capital').getByRole('link', { name: '1', exact: true }).click();
  await expect(page).toHaveURL(
    /\/transactions\?from=2025-01-01&to=2025-03-31&accountId=[^&]+&groupType=capital$/,
  );
  await expect(page.getByRole('link', { name: payee, exact: true })).toBeVisible();
});

test("a Capital diamond's plate sits above its neighbouring diamonds", async ({ page }) => {
  const suffix = Date.now();
  const payee = `Close notary ${suffix}`;
  const dashboardId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Close bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Close current ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 500_000_00,
      openingDate: '2025-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Close ${suffix}`, type: 'capital' });
    const property = await createCategory(ctx, { groupId: group.id, name: 'Property' });
    // Two movements a day apart: their diamonds touch, the later one drawn over the earlier.
    for (const [day, amount] of [
      ['2025-02-10', -100_00],
      ['2025-02-11', -50_00],
    ] as const) {
      const movement = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: day,
        amountMinor: amount,
        description: `Deposit ${day} ${suffix}`,
      });
      await editClassification(ctx, movement.id, { categoryId: property.id, payeeName: payee });
    }
    const dashboard = await createDashboardRecord(ctx, { name: `Close capital ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: 'Wealth and close capital',
      source: 'account_balances',
      visualisation: 'line',
      query: {
        dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' },
        rows: 'month',
        filters: { accountIds: [account.id] },
      },
    });
    return dashboard.id;
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/dashboards/${dashboardId}`);
  const card = boardCard(page, 'Wealth and close capital');
  const earlier = card.getByRole('link', { name: /^Capital movement on 2025-02-10: / });
  const later = card.getByRole('link', { name: /^Capital movement on 2025-02-11: / });
  await expect(earlier).toBeVisible();

  // On the plot's left half, the earlier diamond's plate hangs right of it, over the later one.
  // Hovered at its left edge, clear of the later diamond drawn over the rest of it.
  await earlier.scrollIntoViewIfNeeded();
  await earlier.hover({ position: { x: 1, y: 8 }, force: true });
  const plate = card.getByRole('tooltip').filter({ hasText: /-100/ });
  await expect(plate).toBeVisible();
  const plateBox = (await plate.boundingBox())!;
  const laterBox = (await later.boundingBox())!;
  const left = Math.max(plateBox.x, laterBox.x);
  const right = Math.min(plateBox.x + plateBox.width, laterBox.x + laterBox.width);
  expect(right).toBeGreaterThan(left);
  // What is drawn on top where the plate and the later diamond overlap: the plate. It lets the
  // pointer through, so it is hit-tested as if it took the pointer, for this one look only.
  const isOnTop = await plate.evaluate(
    (element, [x, y]) => {
      const layers = [element, element.parentElement!];
      layers.forEach((layer) => (layer.style.pointerEvents = 'auto'));
      const hit = document.elementFromPoint(x!, y!);
      layers.forEach((layer) => (layer.style.pointerEvents = ''));
      return element.contains(hit);
    },
    [(left + right) / 2, plateBox.y + plateBox.height / 2],
  );
  expect(isOnTop).toBe(true);
});
